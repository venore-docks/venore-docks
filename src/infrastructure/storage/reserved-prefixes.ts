// Prefixos de key do storage que NÃO são da biblioteca de mídia (contexts/media): quem grava ali guarda a key no
// próprio dado, não em `media.assets`. A limpeza de upload órfão (contexts/media/reconciliation.ts) pula estes
// prefixos — sem isso, apagaria o objeto 24 h depois do envio.
export const INSTALLABLE_APPS_STORAGE_PREFIX = "installable-apps/";

const RESERVED_STORAGE_PREFIXES = [INSTALLABLE_APPS_STORAGE_PREFIX];

export function isReservedStorageKey(key: string): boolean {
  return RESERVED_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix));
}
