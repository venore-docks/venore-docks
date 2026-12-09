"use client";

import { ChevronDown } from "lucide-react";
import { useActionState } from "react";
import { MediaPickerField } from "@/components/media-picker-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionToast } from "@/hooks/use-action-toast";
import type { PickableMedia } from "@/components/media-picker-field.actions";
import {
  removeCustomAppAction,
  saveInstallableAppAction,
  type InstallableAppActionState,
} from "../actions";
import { AppApkField, type InstallableAppApkRow } from "./app-apk-field";

export type InstallableAppRow = {
  key: string;
  source: "core" | "plugin" | "custom";
  label: string;
  description: string | null;
  startUrl: string;
  paths: string[];
  enabled: boolean;
  name: string;
  shortName: string;
  icon: PickableMedia | null;
  apk: InstallableAppApkRow | null;
};

const initialState: InstallableAppActionState = { error: null };
const checkbox = "size-4 rounded-sm border-border outline-none ui-motion-base focus-visible:ring-2 focus-visible:ring-ring";
const SOURCE_LABEL = { core: "Plataforma", plugin: "Plugin", custom: "Cadastrado" } as const;

export function InstallableAppForm({ app }: { app: InstallableAppRow }) {
  const [state, formAction, pending] = useActionState(saveInstallableAppAction, initialState);
  useActionToast({ pending, error: state.error, successMessage: `App “${app.label}” salvo.` });
  const [removeState, removeAction, removing] = useActionState(removeCustomAppAction, initialState);
  useActionToast({ pending: removing, error: removeState.error, successMessage: "App removido." });
  const id = (field: string) => `app-${app.key}-${field}`;

  const status = !app.enabled ? "Desligado" : app.apk ? `Instalável · APK v${app.apk.versionName || app.apk.versionCode}` : "Instalável · só pelo navegador";

  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">{app.name || app.label}</h2>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
              <span className={`size-1.5 shrink-0 rounded-full ${app.enabled ? "bg-primary" : "bg-muted-foreground/40"}`} aria-hidden />
              {status}
              <span aria-hidden>·</span>
              {SOURCE_LABEL[app.source]}
            </p>
          </div>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>

        <div className="space-y-6 border-t border-border px-4 py-4">
          {app.description && <p className="text-sm text-muted-foreground">{app.description}</p>}
          <p className="text-xs text-muted-foreground">
            Abre em {app.paths.join(", ")} ·{" "}
            <a href={app.startUrl} target="_blank" rel="noreferrer" className="underline">
              abrir
            </a>
            {app.enabled && (
              <>
                {" "}· link de instalação (público):{" "}
                <a href={`/instalar/${encodeURIComponent(app.key)}`} target="_blank" rel="noreferrer" className="underline">
                  /instalar/{app.key}
                </a>
              </>
            )}
          </p>

          <form action={formAction} className="space-y-4">
            <input type="hidden" name="key" value={app.key} />
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" name="enabled" defaultChecked={app.enabled} className={checkbox} />
              Permitir instalar como app
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={id("name")} className="block text-xs font-medium text-muted-foreground">
                  Nome do app
                </label>
                <Input id={id("name")} name="name" defaultValue={app.name} maxLength={60} className="mt-1" />
              </div>
              <div>
                <label htmlFor={id("short")} className="block text-xs font-medium text-muted-foreground">
                  Nome curto (embaixo do ícone)
                </label>
                <Input id={id("short")} name="shortName" defaultValue={app.shortName} maxLength={30} className="mt-1" />
              </div>
            </div>
            <div className="space-y-1">
              <MediaPickerField name="iconMediaId" label="Ícone do app" initialMedia={app.icon} />
              <p className="text-xs text-muted-foreground">
                PNG quadrado de 512 × 512 px. Sem ícone próprio, usa o “Ícone do app (PWA)” da identidade do site e, por fim, o favicon.
              </p>
            </div>
            <Button type="submit" disabled={pending}>
              Salvar
            </Button>
          </form>

          <AppApkField appKey={app.key} appName={app.name || app.label} apk={app.apk} />

          {app.source === "custom" && (
            <form action={removeAction} className="border-t border-border pt-4">
              <input type="hidden" name="key" value={app.key} />
              <Button type="submit" variant="outline" disabled={removing}>
                Remover este app
              </Button>
            </form>
          )}
        </div>
      </details>
    </li>
  );
}
