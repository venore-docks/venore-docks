import { isWebPushEnabled } from "@/contexts/web-push";
import { getSettingsPageData } from "@/platform/admin-shell/get-settings-page-data";
import { getActivePluginKeys } from "@/platform/plugin-engine/get-active-plugin-keys";
import { isNotificationsEnabled, readPluginOverrides } from "@/platform/notifications/notification-settings";
import { NotificationSettingsForm } from "./_components/notification-settings-form";

export default async function NotificationsSettingsPage() {
  const gate = await getSettingsPageData();

  if (!gate.granted) {
    return (
      <div className="rounded-panel border border-border bg-card ui-panel-padding-roomy text-center">
        <h1 className="text-lg font-semibold text-foreground">Acesso negado</h1>
        <p className="mt-2 text-sm text-muted-foreground">Você não tem permissão para gerenciar configurações do site.</p>
      </div>
    );
  }

  const [enabled, overrides, activeKeys] = await Promise.all([
    isNotificationsEnabled(),
    readPluginOverrides(),
    getActivePluginKeys(),
  ]);
  const plugins = [...activeKeys].sort().map((key) => ({ key, allowed: overrides[key] !== false }));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold text-foreground">Notificações</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Liga ou desliga o envio de notificações push, no total ou por plugin. Cada pessoa ainda precisa ativar no próprio
          dispositivo (no iPhone, só funciona com o app instalado na tela inicial).
        </p>
      </header>

      {!isWebPushEnabled() && (
        <p className="rounded-panel border border-border bg-card p-3 text-sm text-destructive">
          Chaves VAPID não configuradas neste servidor (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, WEB_PUSH_CONTACT):
          nenhuma notificação será enviada.
        </p>
      )}

      <section className="rounded-panel border border-border bg-card ui-panel-padding-roomy">
        <NotificationSettingsForm enabled={enabled} plugins={plugins} />
      </section>
    </div>
  );
}
