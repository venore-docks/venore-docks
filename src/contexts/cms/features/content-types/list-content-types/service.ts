import { getCache, setCache } from "../../../../../infrastructure/cache/memory-cache";
import { syncCmsCache } from "../../../cache";
import { findAllContentTypesWithEntryCount } from "./store";
import type { ContentTypeRecord } from "../../../contracts/types";
import type { ListContentTypesResult } from "./types";

const CONTENT_TYPES_CACHE_KEY = "cms:content-types";
// 30s: a contagem de entradas por tipo muda a cada entrada criada/excluída. A invalidação por
// escrita já atravessa instâncias (contexts/cms/cache.ts, até ~5 s nas outras); o TTL curto é só
// rede de segurança, mantido do tempo em que a invalidação era local (sintoma antigo: tag recém
// criada sumida das outras instâncias no seletor de tags dos formulários de entrada).
const CONTENT_TYPES_CACHE_TTL_SECONDS = 30;

export async function listContentTypes(): Promise<ListContentTypesResult> {
  await syncCmsCache();
  const cached = getCache<Array<ContentTypeRecord & { entryCount: number }>>(CONTENT_TYPES_CACHE_KEY);
  if (cached) {
    return { success: true, data: cached };
  }

  const contentTypes = await findAllContentTypesWithEntryCount();
  setCache(CONTENT_TYPES_CACHE_KEY, contentTypes, CONTENT_TYPES_CACHE_TTL_SECONDS);

  return { success: true, data: contentTypes };
}
