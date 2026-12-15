import type { InboxNotificationInput, PostInboxResult } from "../../contracts/types";
import { cleanInboxNotification } from "../../shared/clean";
import { deleteReadOlderThan, insertOrGroup } from "../../shared/store";

// Grava um aviso na caixa de alguém. Chamada de servidor (core ou plugin, via platform/notifications/post-inbox.ts,
// que aplica os gates de plugin): quem chama já decidiu que a pessoa pode receber este texto. Nunca lança.
export async function postInboxNotification(input: InboxNotificationInput): Promise<PostInboxResult> {
  const clean = cleanInboxNotification(input);
  if (!clean) return { success: false, error: { code: "inbox.invalid", message: "Aviso inválido." } };
  try {
    return { success: true, data: await insertOrGroup(clean) };
  } catch {
    return { success: false, error: { code: "inbox.store_failed", message: "Não foi possível gravar o aviso." } };
  }
}

export const INBOX_RETENTION_DAYS = 90;

/** Tarefa agendada do core: apaga avisos lidos há mais de 90 dias. */
export async function sweepReadInboxNotifications(): Promise<{ deleted: number }> {
  return { deleted: await deleteReadOlderThan(INBOX_RETENTION_DAYS) };
}
