import { isWebPushEnabled, sendPushToActor } from "@/contexts/web-push";
import type { OperationResult } from "@/shared/types";
import { isPluginActive } from "@/platform/plugin-engine/is-plugin-active";
import { isNotificationsEnabled, isPluginNotificationAllowed } from "./notification-settings";

// `core` é a origem de notificações da própria plataforma (ex: teste do admin); qualquer outro
// valor é a key de um plugin e passa pelos gates de plugin ativo / não silenciado pelo admin.
export const CORE_NOTIFICATION_SOURCE = "core";

export type NotificationInput = {
  source: string;
  actorId: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
};

export type NotificationDiscardReason = "disabled_global" | "plugin_inactive" | "disabled_plugin" | "no_vapid";

export type NotificationOutcome =
  | { delivered: true; sent: number; pruned: number }
  | { delivered: false; reason: NotificationDiscardReason };

export type NotifyResult = OperationResult<NotificationOutcome>;

// Único ponto de entrada de notificação. Ordem dos gates: global → plugin ativo → plugin não
// silenciado → VAPID → envio. Descarte não é erro (success: true, delivered: false); nunca lança.
export async function notify(input: NotificationInput): Promise<NotifyResult> {
  try {
    if (!(await isNotificationsEnabled())) return discard("disabled_global");

    if (input.source !== CORE_NOTIFICATION_SOURCE) {
      if (!(await isPluginActive(input.source))) return discard("plugin_inactive");
      if (!(await isPluginNotificationAllowed(input.source))) return discard("disabled_plugin");
    }

    if (!isWebPushEnabled()) return discard("no_vapid");

    const result = await sendPushToActor(input.actorId, {
      title: input.title,
      body: input.body,
      url: input.url,
      tag: input.tag,
      icon: input.icon,
      source: input.source,
    });
    if (!result.success) return result;
    return { success: true, data: { delivered: true, ...result.data } };
  } catch {
    return { success: false, error: { code: "notifications.dispatch_failed", message: "Não foi possível enviar a notificação." } };
  }
}

function discard(reason: NotificationDiscardReason): NotifyResult {
  return { success: true, data: { delivered: false, reason } };
}
