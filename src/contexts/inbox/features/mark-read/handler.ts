import { getCurrentUser } from "@/contexts/auth";
import type { MarkInboxReadResult } from "../../contracts/types";
import { markAllRead, markRead } from "../../shared/store";

const UNAUTHENTICATED = { success: false as const, error: { code: "inbox.unauthenticated", message: "É necessário estar autenticado." } };

// Marca como lido um aviso (ou todos) de quem está logado. Id de outra pessoa não casa com nada.
export async function markInboxReadHandler(input: { id?: unknown; all?: boolean }): Promise<MarkInboxReadResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) return UNAUTHENTICATED;
  if (input.all) return { success: true, data: { marked: await markAllRead(currentUser.data.id), url: null } };
  if (typeof input.id !== "string" || input.id.length === 0 || input.id.length > 64) {
    return { success: false, error: { code: "inbox.invalid", message: "Aviso inválido." } };
  }
  return { success: true, data: await markRead(currentUser.data.id, input.id) };
}
