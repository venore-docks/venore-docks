import {
  invalidateSharedCache,
  registerSharedCacheNamespaces,
  syncSharedCache,
  type SharedCacheNamespace,
} from "@/infrastructure/cache/shared-cache";

// Listagens e estatísticas da biblioteca de mídia (chaves "media:assets:<escopo>:..."). Toda escrita
// que muda o que aparece na biblioteca invalida esta área, em todas as instâncias
// (infrastructure/cache/shared-cache.ts).
const MEDIA_LIBRARY_CACHE: SharedCacheNamespace = { namespace: "media.library", prefixes: ["media:assets:"] };

registerSharedCacheNamespaces([MEDIA_LIBRARY_CACHE]);

// Leitores chamam antes de getCache.
export function syncMediaCache(): Promise<void> {
  return syncSharedCache();
}

// Escritores chamam depois de gravar.
export function invalidateMediaLibraryCache(): Promise<void> {
  return invalidateSharedCache([MEDIA_LIBRARY_CACHE]);
}
