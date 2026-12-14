import { isNativePushEnabled, sendNativePushToActor } from "@/contexts/native-push";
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

export type NotificationDiscardReason = "disabled_global" | "plugin_inactive" | "disabled_plugin" | "no_channel";

export type NotificationOutcome =
  | { delivered: true; sent: number; pruned: number }
  | { delivered: false; reason: NotificationDiscardReason };

export type NotifyResult = OperationResult<NotificationOutcome>;

// Único ponto de entrada de notificação. Ordem dos gates: global → plugin ativo → plugin não
// silenciado → algum canal configurado (VAPID e/ou FCM) → envio nos canais disponíveis. Descarte não é erro (success: true, delivered: false); nunca lança.
export async function notify(input: NotificationInput): Promise<NotifyResult> {
  try {
    if (!(await isNotificationsEnabled())) return discard("disabled_global");

    if (input.source !== CORE_NOTIFICATION_SOURCE) {
      if (!(await isPluginActive(input.source))) return discard("plugin_inactive");
      if (!(await isPluginNotificationAllowed(input.source))) return discard("disabled_plugin");
    }

    const web = isWebPushEnabled();
    const native = isNativePushEnabled();
    if (!web && !native) return discard("no_channel");

    // Push nativo (app Android via FCM) PRIMEIRO, depois Web Push (navegador/PWA); cada canal falha sozinho, sem
    // derrubar o outro. Se o app nativo entregou em algum aparelho, o Web Push pula as inscrições de navegador
    // Android: quem tem o app e também ativou os avisos no navegador do celular recebia tudo em dobro. Se o nativo
    // não entregou (app desinstalado, token morto, falha de rede), o Android volta a receber pelo navegador.
    const nativeResult = native
      ? await sendNativePushToActor(input.actorId, {
          title: input.title,
          body: input.body,
          url: input.url,
          tag: input.tag,
          source: input.source,
        })
      : null;
    const nativeDelivered = nativeResult?.success === true && nativeResult.data.sent > 0;
    const webResult = web
      ? await sendPushToActor(
          input.actorId,
          {
            title: input.title,
            body: input.body,
            url: input.url,
            tag: input.tag,
            icon: input.icon,
            source: input.source,
          },
          { skipAndroid: nativeDelivered },
        )
      : null;
    const results = [webResult, nativeResult].filter((r): r is NonNullable<typeof r> => r !== null);
    const okResults = results.filter((r) => r.success);
    // Só é erro se TODOS os canais ativos falharam.
    if (okResults.length === 0) return results[0] as NotifyResult & { success: false };
    let sent = 0;
    let pruned = 0;
    for (const r of okResults) {
      if (r.success) {
        sent += r.data.sent;
        pruned += r.data.pruned;
      }
    }
    return { success: true, data: { delivered: true, sent, pruned } };
  } catch {
    return { success: false, error: { code: "notifications.dispatch_failed", message: "Não foi possível enviar a notificação." } };
  }
}

function discard(reason: NotificationDiscardReason): NotifyResult {
  return { success: true, data: { delivered: false, reason } };
}
