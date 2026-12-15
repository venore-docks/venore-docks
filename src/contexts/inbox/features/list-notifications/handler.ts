import { getCurrentUser } from "@/contexts/auth";
import type { ListInboxResult } from "../../contracts/types";
import { countUnread, listByActor } from "../../shared/store";

const UNAUTHENTICATED = { success: false as const, error: { code: "inbox.unauthenticated", message: "É necessário estar autenticado." } };

// A caixa de quem está logado: só os avisos dela.
export async function listInboxHandler(input: { limit?: number } = {}): Promise<ListInboxResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) return UNAUTHENTICATED;
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 100)), 200);
  const [rows, unread] = await Promise.all([listByActor(currentUser.data.id, limit), countUnread(currentUser.data.id)]);
  return {
    success: true,
    data: {
      unread,
      items: rows.map((row) => ({
        id: row.id,
        source: row.source,
        title: row.title,
        body: row.body,
        url: row.url,
        count: row.count,
        read: row.readAt !== null,
        at: row.updatedAt.toISOString(),
      })),
    },
  };
}

/** Quantos avisos não lidos quem está logado tem (0 sem sessão). Para o alerta do cabeçalho. */
export async function countUnreadInboxHandler(): Promise<number> {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) return 0;
  return countUnread(currentUser.data.id);
}
