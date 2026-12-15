import { postInboxNotification, type InboxNotificationInput, type PostInboxResult } from "@/contexts/inbox";
import type { OperationResult } from "@/shared/types";
import { isPluginActive } from "@/platform/plugin-engine/is-plugin-active";
import { isPluginNotificationAllowed } from "./notification-settings";
import { CORE_NOTIFICATION_SOURCE } from "./send-notification";

export type InboxDiscardReason = "plugin_inactive" | "disabled_plugin";
export type InboxOutcome = { stored: true; id: string; grouped: boolean } | { stored: false; reason: InboxDiscardReason };
export type NotifyInboxResult = OperationResult<InboxOutcome>;

// Aviso DENTRO do site (caixa de avisos, /avisos): não é push nem e-mail. Único caminho de plugin para gravar na
// caixa. Gates: plugin ativo → plugin não silenciado pelo admin (o mesmo mapa do push). O liga/desliga GLOBAL de
// notificações é do push e não vale aqui: a caixa não sai do site. Descarte não é erro; nunca lança.
// Quem chama responde pelo TEXTO: o core entrega a `actorId` exatamente o que recebeu.
export async function notifyInbox(input: InboxNotificationInput): Promise<NotifyInboxResult> {
  try {
    if (input.source !== CORE_NOTIFICATION_SOURCE) {
      if (!(await isPluginActive(input.source))) return { success: true, data: { stored: false, reason: "plugin_inactive" } };
      if (!(await isPluginNotificationAllowed(input.source))) return { success: true, data: { stored: false, reason: "disabled_plugin" } };
    }
    const result: PostInboxResult = await postInboxNotification(input);
    if (!result.success) return result;
    return { success: true, data: { stored: true, ...result.data } };
  } catch {
    return { success: false, error: { code: "notifications.inbox_failed", message: "Não foi possível gravar o aviso." } };
  }
}
