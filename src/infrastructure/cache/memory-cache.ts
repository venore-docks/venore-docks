type CacheEntry<T> = { value: T; expiresAt: number };

export type CacheStats = { size: number; maxEntries: number; hits: number; misses: number; evictions: number };

type CacheState = { store: Map<string, CacheEntry<unknown>>; stats: Omit<CacheStats, "size" | "maxEntries"> };

// Guardado em globalThis, não numa variável de módulo comum — mesmo bug real já encontrado em
// broadcast/runtime/output-bus.ts: uma Server Action e uma Route Handler (ou um Server Component)
// ficam em "camadas" de bundle diferentes no Next.js, e cada camada pode acabar com sua PRÓPRIA
// cópia avaliada deste módulo — um `const store = new Map()` de escopo de módulo então nunca é
// realmente compartilhado entre todos os ~27 chamadores deste cache (menu de navegação, registro
// de plugins, listagem de mídia, etc.), fazendo `getCache` praticamente nunca acertar e todo
// `setCache` ser desperdiçado. Isso explica lentidão geral crescente à medida que mais rotas (API
// route handlers, plugins) são adicionadas — mais camadas de bundle, mais cópias órfãs do cache.
// globalThis é o único objeto garantidamente compartilhado entre todas as camadas dentro do mesmo
// processo Node.
type MemoryCacheGlobal = typeof globalThis & {
  __venoreMemoryCacheState?: CacheState;
};

// Limite de entradas (LRU). Sem ele, chaves por ator (listagem de mídia por usuário) e por busca
// crescem sem fim num processo longo (self-host). VENORE_CACHE_MAX_ENTRIES ajusta; 0 desliga o limite.
const DEFAULT_MAX_ENTRIES = 5000;

function maxEntries(): number {
  const value = Number(process.env.VENORE_CACHE_MAX_ENTRIES);
  return Number.isInteger(value) && value >= 0 ? value : DEFAULT_MAX_ENTRIES;
}

function getState(): CacheState {
  const globalWithStore = globalThis as MemoryCacheGlobal;
  if (!globalWithStore.__venoreMemoryCacheState) {
    globalWithStore.__venoreMemoryCacheState = { store: new Map(), stats: { hits: 0, misses: 0, evictions: 0 } };
  }
  return globalWithStore.__venoreMemoryCacheState;
}

export function getCache<T>(key: string): T | null {
  const { store, stats } = getState();
  const entry = store.get(key);
  if (!entry) {
    stats.misses += 1;
    return null;
  }

  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    stats.misses += 1;
    return null;
  }

  // Map guarda ordem de inserção: reinserir marca a chave como usada mais recentemente.
  store.delete(key);
  store.set(key, entry);
  stats.hits += 1;
  return entry.value as T;
}

export function setCache<T>(key: string, value: T, ttlSeconds: number): void {
  const { store, stats } = getState();
  store.delete(key);
  store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });

  const limit = maxEntries();
  if (limit === 0) return;
  while (store.size > limit) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
    stats.evictions += 1;
  }
}

export function invalidateCache(key: string): void {
  getState().store.delete(key);
}

export function invalidateCacheByPrefix(prefix: string): void {
  const { store } = getState();
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

// Contadores do processo atual (não somam instâncias). Para diagnóstico e testes.
export function getCacheStats(): CacheStats {
  const { store, stats } = getState();
  return { size: store.size, maxEntries: maxEntries(), ...stats };
}
