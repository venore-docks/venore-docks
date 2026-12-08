import { cache } from "react";
import { getCache, setCache } from "../../infrastructure/cache/memory-cache";
import { invalidateSharedCache, registerSharedCacheNamespaces, syncSharedCache } from "../../infrastructure/cache/shared-cache";
import { findSessionState, type SessionState } from "./features/session/revoke-sessions/store";

// Ficha do usuário logado (status, versão de sessão, nome, avatar) em memória, em vez de ler
// `users` a cada página. Era 3 leituras por página logada: o callback session de auth.config.ts
// (status/versão/nome), o status de cadastro do layout e o avatar do getCurrentUser.
//
// Segurança: bloquear, remover, revogar sessões ou trocar senha passa por um service deste context,
// que chama invalidateUserSessionCache DEPOIS de gravar — vale na hora nesta instância e em até 5 s
// nas outras (shared-cache.ts). O TTL só cobre escrita feita por fora do sistema (direto no banco).
// user-session-cache.test.ts confere que todo store que altera `users` tem o gatilho no service.
const USER_SESSION_PREFIX = "auth:user-session:";
const USER_SESSION_TTL_SECONDS = 30;

const AUTH_USERS = { namespace: "auth.users", prefixes: [USER_SESSION_PREFIX] } as const;
registerSharedCacheNamespaces([AUTH_USERS]);

export type UserSessionSnapshot = SessionState;

// React cache: vários pontos do mesmo render (sessão, layout, getCurrentUser) leem a mesma ficha.
export const getUserSessionSnapshot = cache(async (userId: string): Promise<UserSessionSnapshot | null> => {
  await syncSharedCache();
  const key = `${USER_SESSION_PREFIX}${userId}`;
  const cached = getCache<UserSessionSnapshot>(key);
  if (cached) return cached;

  const state = await findSessionState(userId);
  // Usuário inexistente não é guardado: nada a reaproveitar e nada que possa ficar velho.
  if (state) setCache(key, state, USER_SESSION_TTL_SECONDS);
  return state;
});

// Chamado por todo service que altera status, versão de sessão, nome ou avatar de um usuário.
// As outras instâncias descartam as fichas de todos (área única); refazer custa uma leitura por
// pessoa ativa, e escrita em `users` é rara.
export async function invalidateUserSessionCache(): Promise<void> {
  await invalidateSharedCache([AUTH_USERS]);
}
