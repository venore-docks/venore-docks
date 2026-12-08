import { getCache, setCache } from "../../../../infrastructure/cache/memory-cache";
import { EXTENSION_STATES_PREFIX, syncExtensionsCache } from "../../cache";
import { findExtensionStatesByKind } from "./store";
import type { ExtensionStateEntry, ListExtensionStatesQuery, ListExtensionStatesResult } from "./types";

// Lido a cada página (register-plugins.ts, theme-enabled-check.ts): em memória, limpo por quem grava
// em todas as instâncias (../../cache.ts). O TTL só cobre escrita feita por fora do sistema.
const EXTENSION_STATES_TTL_SECONDS = 300;

export async function listExtensionStates(query: ListExtensionStatesQuery): Promise<ListExtensionStatesResult> {
  await syncExtensionsCache();
  const cacheKey = `${EXTENSION_STATES_PREFIX}${query.kind}`;
  const cached = getCache<Record<string, ExtensionStateEntry>>(cacheKey);
  if (cached) return { success: true, data: cached };

  const rows = await findExtensionStatesByKind(query.kind);
  const map = Object.fromEntries(
    rows.map((row) => [row.key, { installed: row.installedAt !== null, enabled: row.enabled }]),
  );
  setCache(cacheKey, map, EXTENSION_STATES_TTL_SECONDS);

  return { success: true, data: map };
}
