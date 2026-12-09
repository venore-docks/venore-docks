"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionToast } from "@/hooks/use-action-toast";
import { removeAppApkAction, uploadAppApkAction, type InstallableAppActionState } from "../actions";

export type InstallableAppApkRow = {
  packageName: string;
  versionCode: number;
  versionName: string;
  sizeLabel: string;
  uploadedAt: string;
  downloadPath: string;
};

const initialState: InstallableAppActionState = { error: null };

// APK Android do app: vira o botão principal de /instalar/<key>. Pacote e versão saem do próprio arquivo.
export function AppApkField({ appKey, appName, apk }: { appKey: string; appName: string; apk: InstallableAppApkRow | null }) {
  const [state, uploadAction, uploading] = useActionState(uploadAppApkAction, initialState);
  useActionToast({ pending: uploading, error: state.error, successMessage: "APK publicado." });
  const [removeState, removeAction, removing] = useActionState(removeAppApkAction, initialState);
  useActionToast({ pending: removing, error: removeState.error, successMessage: "APK removido." });
  const inputId = `app-${appKey}-apk`;

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-foreground">App Android (APK) de {appName}</h3>
      {apk ? (
        <p className="text-xs text-muted-foreground">
          v{apk.versionName || apk.versionCode} (build {apk.versionCode}) · {apk.packageName} · {apk.sizeLabel} ·{" "}
          <a href={apk.downloadPath} className="underline">
            baixar
          </a>
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Sem APK, a página de instalação de {appName} oferece só o app pelo navegador.</p>
      )}
      <form action={uploadAction} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input type="hidden" name="key" value={appKey} />
        <label htmlFor={inputId} className="sr-only">
          Arquivo .apk
        </label>
        <Input
          id={inputId}
          type="file"
          name="apk"
          accept=".apk,application/vnd.android.package-archive"
          required
          className="sm:max-w-sm"
        />
        <Button type="submit" variant="outline" disabled={uploading}>
          {apk ? "Enviar nova versão" : "Enviar APK"}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Gerado no repositório venore-app-android, assinado com a chave de release. Cada versão nova precisa de um build
        maior e do mesmo pacote; quem já instalou recebe a atualização.
      </p>
      {apk && (
        <form action={removeAction}>
          <input type="hidden" name="key" value={appKey} />
          <Button type="submit" variant="outline" disabled={removing}>
            Remover o APK de {appName}
          </Button>
        </form>
      )}
    </div>
  );
}
