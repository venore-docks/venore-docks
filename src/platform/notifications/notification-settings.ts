import { getSetting } from "@/contexts/settings";

// Liga/desliga GLOBAL das notificações push. Default desligado: o admin liga de propósito.
export const NOTIFICATIONS_ENABLED_SETTING_KEY = "notifications.enabled";
// Mapa { [pluginKey]: boolean }. Chave ausente = o plugin pode notificar; só `false` bloqueia.
export const NOTIFICATIONS_PLUGIN_OVERRIDES_SETTING_KEY = "notifications.pluginOverrides";

export type NotificationPluginOverrides = Record<string, boolean>;

// Leitura fail-safe: erro ou valor inesperado = desligado (nunca notifica por engano).
export async function isNotificationsEnabled(): Promise<boolean> {
  const result = await getSetting({ key: NOTIFICATIONS_ENABLED_SETTING_KEY });
  if (!result.success || !result.data) return false;
  return result.data.value === true;
}

export async function readPluginOverrides(): Promise<NotificationPluginOverrides> {
  const result = await getSetting({ key: NOTIFICATIONS_PLUGIN_OVERRIDES_SETTING_KEY });
  if (!result.success || !result.data) return {};
  const value = result.data.value;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const overrides: NotificationPluginOverrides = {};
  for (const [key, flag] of Object.entries(value)) {
    if (typeof flag === "boolean") overrides[key] = flag;
  }
  return overrides;
}

export async function isPluginNotificationAllowed(pluginKey: string): Promise<boolean> {
  const overrides = await readPluginOverrides();
  return overrides[pluginKey] !== false;
}
