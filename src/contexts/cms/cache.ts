import {
  invalidateSharedCache,
  registerSharedCacheNamespaces,
  syncSharedCache,
  type SharedCacheNamespace,
} from "@/infrastructure/cache/shared-cache";

// Catálogo das áreas de cache do CMS. Toda chave em memória do CMS começa com um destes prefixos;
// escrita invalida pela área (aqui), nunca por string solta no service. Vale em todas as instâncias
// (infrastructure/cache/shared-cache.ts).
const CMS_CACHE_AREAS = {
  // Entradas publicadas: por slug, listagens e contagens por tipo.
  entries: { namespace: "cms.entries", prefixes: ["cms:entries:published"] },
  // Menus por local e menus contextuais (a árvore depende de título/slug/estado das entradas).
  navigation: { namespace: "cms.navigation", prefixes: ["cms:navigation"] },
  // Tipos de conteúdo com contagem de entradas.
  contentTypes: { namespace: "cms.content-types", prefixes: ["cms:content-types"] },
  categories: { namespace: "cms.categories", prefixes: ["cms:categories"] },
} as const satisfies Record<string, SharedCacheNamespace>;

export type CmsCacheArea = keyof typeof CMS_CACHE_AREAS;

registerSharedCacheNamespaces(Object.values(CMS_CACHE_AREAS));

// Leitores chamam antes de getCache: descarta o que outra instância invalidou.
export function syncCmsCache(): Promise<void> {
  return syncSharedCache();
}

// Escritores chamam depois de gravar.
export function invalidateCmsCache(...areas: CmsCacheArea[]): Promise<void> {
  return invalidateSharedCache(areas.map((area) => CMS_CACHE_AREAS[area]));
}
