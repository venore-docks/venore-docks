"use server";

import { revalidatePath } from "next/cache";
import { setSetting } from "@/contexts/settings";
import { getSettingsPageData } from "@/platform/admin-shell/get-settings-page-data";
import { getActivePluginKeys } from "@/platform/plugin-engine/get-active-plugin-keys";
import {
  NOTIFICATIONS_ENABLED_SETTING_KEY,
  NOTIFICATIONS_PLUGIN_OVERRIDES_SETTING_KEY,
  type NotificationPluginOverrides,
} from "@/platform/notifications/notification-settings";
import { CORE_NOTIFICATION_SOURCE, notify, type NotificationDiscardReason } from "@/platform/notifications/send-notification";

export type NotificationsActionState = { error: string | null };

const returnTo = "/admin/settings/notifications";

// A autorização é do setSetting (settings.manage; "notifications" é namespace core). Cada chave é
// independente, então para no primeiro erro.
export async function updateNotificationSettingsAction(
  _prevState: NotificationsActionState,
  formData: FormData,
): Promise<NotificationsActionState> {
  const activeKeys = await getActivePluginKeys();
  const overrides: NotificationPluginOverrides = {};
  for (const key of activeKeys) {
    // Só grava o que bloqueia: ligado é o padrão e não precisa de entrada no mapa.
    if (formData.get(`plugin:${key}`) !== "on") overrides[key] = false;
  }

  const enabled = await setSetting({ key: NOTIFICATIONS_ENABLED_SETTING_KEY, value: formData.get("enabled") === "on" });
  if (!enabled.success) return { error: enabled.error.message };
  const saved = await setSetting({ key: NOTIFICATIONS_PLUGIN_OVERRIDES_SETTING_KEY, value: overrides });
  if (!saved.success) return { error: saved.error.message };

  revalidatePath(returnTo);
  return { error: null };
}

const DISCARD_MESSAGES: Record<NotificationDiscardReason, string> = {
  disabled_global: "As notificações estão desligadas. Ligue e salve antes de testar.",
  plugin_inactive: "Plugin inativo.",
  disabled_plugin: "Plugin silenciado.",
  no_channel: "Nenhum canal de push configurado neste servidor (VAPID ou FCM).",
};

// Manda uma notificação de teste ao próprio admin (todos os dispositivos dele inscritos).
export async function sendTestNotificationAction(): Promise<NotificationsActionState> {
  const gate = await getSettingsPageData();
  if (!gate.granted) return { error: "Sem permissão." };

  const result = await notify({
    source: CORE_NOTIFICATION_SOURCE,
    actorId: gate.actor.id,
    title: "Notificação de teste",
    body: "Se você está vendo isto, as notificações estão funcionando.",
    url: returnTo,
    tag: "notifications-test",
  });
  if (!result.success) return { error: result.error.message };
  if (!result.data.delivered) return { error: DISCARD_MESSAGES[result.data.reason] };
  if (result.data.sent === 0) {
    return { error: "Nenhum dispositivo seu está inscrito. Ative as notificações neste navegador primeiro." };
  }
  return { error: null };
}
