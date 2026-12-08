import { bumpCacheVersions, readCacheVersions } from "./cache-version";
import { purgeEdgePages } from "./edge-page-cache";
import { invalidateCacheByPrefix } from "./memory-cache";

// Invalidação do cache em memória que atravessa instâncias (serverless/réplicas), para qualquer
// context. Antes só settings e RBAC tinham isso; entradas, menus, categorias, tipos de conteúdo e
// mídia limpavam só a instância que atendeu a escrita, e as outras serviam o valor antigo até o TTL.
//
// Como funciona: cada área de cache é um namespace em platform.cache_versions com os prefixos de
// chave que ele cobre. Quem escreve chama invalidateSharedCache (limpa local + incrementa a versão).
// Quem lê chama syncSharedCache antes de ler: no máximo a cada SYNC_INTERVAL_MS faz UMA consulta
// para todos os namespaces registrados e limpa os prefixos dos que mudaram.
// Desenho completo: docs/cache-redesign.md (camada C1).

export type SharedCacheNamespace = { readonly namespace: string; readonly prefixes: readonly string[] };

// Atraso máximo para uma escrita valer nas OUTRAS instâncias (na que escreveu é imediato).
// Mesmo intervalo de settings-cache-version.ts e rbac/user-context-cache.ts.
const SYNC_INTERVAL_MS = 5 * 1000;

type SharedCacheState = {
  registry: Map<string, readonly string[]>;
  // undefined = nunca lido (a primeira leitura só grava a linha de base); null = leitura falhou.
  versions: Map<string, number | null>;
  checkedAt: number;
  inFlight: Promise<void> | null;
};

// globalThis pelo mesmo motivo de memory-cache.ts: cada camada de bundle do Next pode avaliar sua
// própria cópia deste módulo.
type SharedCacheGlobal = typeof globalThis & { __venoreSharedCacheState?: SharedCacheState };

function state(): SharedCacheState {
  const globalWithState = globalThis as SharedCacheGlobal;
  if (!globalWithState.__venoreSharedCacheState) {
    globalWithState.__venoreSharedCacheState = { registry: new Map(), versions: new Map(), checkedAt: 0, inFlight: null };
  }
  return globalWithState.__venoreSharedCacheState;
}

// Chamado no carregamento do módulo de cache de cada context (ex.: contexts/cms/cache.ts).
// Registrar de novo o mesmo namespace (outra cópia do módulo) só substitui os prefixos.
export function registerSharedCacheNamespaces(namespaces: readonly SharedCacheNamespace[]): void {
  const { registry } = state();
  for (const { namespace, prefixes } of namespaces) registry.set(namespace, prefixes);
}

function dropLocal(namespace: string): void {
  for (const prefix of state().registry.get(namespace) ?? []) invalidateCacheByPrefix(prefix);
}

// Chamado antes de ler do cache. Barato fora do intervalo (não vai ao banco). Leituras
// concorrentes com o intervalo vencido compartilham a mesma consulta.
export async function syncSharedCache(): Promise<void> {
  const current = state();
  if (current.registry.size === 0) return;
  if (Date.now() - current.checkedAt < SYNC_INTERVAL_MS) return;
  if (!current.inFlight) {
    current.inFlight = checkVersions(current).finally(() => {
      current.inFlight = null;
    });
  }
  return current.inFlight;
}

async function checkVersions(current: SharedCacheState): Promise<void> {
  const namespaces = [...current.registry.keys()];
  let remote: Map<string, number> | null;
  try {
    remote = await readCacheVersions(namespaces);
  } catch {
    // Sem como confirmar que o cache está fresco: descarta (a leitura seguinte vai ao banco).
    remote = null;
  }

  for (const namespace of namespaces) {
    const seen = current.versions.get(namespace);
    const next = remote ? (remote.get(namespace) ?? 0) : null;
    // Primeira leitura do processo só grava a linha de base: o cache local desse namespace foi
    // preenchido depois de um sync (todo leitor sincroniza antes), então não tem como estar velho.
    const changed = seen !== undefined && (next === null || seen === null || next !== seen);
    if (changed || next === null) dropLocal(namespace);
    current.versions.set(namespace, next);
  }
  current.checkedAt = Date.now();
}

// Chamado por quem grava, DEPOIS de gravar. Limpa os prefixos na instância atual na hora e avisa
// as outras. Falha ao publicar não derruba a escrita já feita: as outras instâncias pegam a
// mudança pelo TTL nesse caso.
export async function invalidateSharedCache(namespaces: readonly SharedCacheNamespace[]): Promise<void> {
  if (namespaces.length === 0) return;
  for (const { prefixes } of namespaces) {
    for (const prefix of prefixes) invalidateCacheByPrefix(prefix);
  }
  try {
    await bumpCacheVersions(namespaces.map(({ namespace }) => namespace));
  } catch {
    // ver comentário acima
  }
  // Páginas anônimas na CDN (experimental, desligado por padrão): toda escrita de dado público as
  // marca como velhas.
  await purgeEdgePages();
}
