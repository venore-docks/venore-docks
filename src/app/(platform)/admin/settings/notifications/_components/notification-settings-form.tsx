"use client";

import { useActionState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  sendTestNotificationAction,
  updateNotificationSettingsAction,
  type NotificationsActionState,
} from "../actions";

const initialState: NotificationsActionState = { error: null };
const checkboxClass =
  "size-4 rounded-sm border-border outline-none ui-motion-base focus-visible:ring-2 focus-visible:ring-ring";

export function NotificationSettingsForm({
  enabled,
  plugins,
}: {
  enabled: boolean;
  plugins: Array<{ key: string; allowed: boolean }>;
}) {
  const [state, formAction, pending] = useActionState(updateNotificationSettingsAction, initialState);
  useActionToast({ pending, error: state.error, successMessage: "Configuração salva." });
  const [testing, startTest] = useTransition();

  function sendTest() {
    startTest(async () => {
      const result = await sendTestNotificationAction();
      if (result.error) toast.error(result.error);
      else toast.success("Notificação de teste enviada.");
    });
  }

  return (
    <form action={formAction} className="space-y-4">
      <label className="flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" name="enabled" defaultChecked={enabled} className={checkboxClass} />
        Notificações ligadas (navegador e app instalado)
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground">Plugins que podem notificar</legend>
        {plugins.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum plugin ativo.</p>
        ) : (
          plugins.map((plugin) => (
            <label key={plugin.key} className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" name={`plugin:${plugin.key}`} defaultChecked={plugin.allowed} className={checkboxClass} />
              {plugin.key}
            </label>
          ))
        )}
      </fieldset>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={pending}>
          Salvar
        </Button>
        <Button type="button" variant="outline" disabled={testing || pending} onClick={sendTest}>
          Enviar notificação de teste
        </Button>
      </div>
    </form>
  );
}
