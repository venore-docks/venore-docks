import { getMediaAsset } from "@/contexts/media";
import { getSettingsPageData } from "@/platform/admin-shell/get-settings-page-data";
import { apkDownloadPath, formatApkSize } from "@/platform/installable-apps/apk-policy";
import { readInstallableApps } from "@/platform/installable-apps/read-apps";
import type { PickableMedia } from "@/components/media-picker-field.actions";
import { AddCustomAppForm } from "./_components/add-custom-app-form";
import { InstallableAppForm, type InstallableAppRow } from "./_components/installable-app-form";

async function iconFor(mediaId: string | null): Promise<PickableMedia | null> {
  if (!mediaId) return null;
  const result = await getMediaAsset({ id: mediaId });
  if (!result.success || !result.data) return null;
  const { id, filename, url, contentType } = result.data;
  return { id, filename, url, contentType };
}

// Apps instaláveis (platform/installable-apps): o que do site pode virar app no celular, com nome e ícone.
export default async function InstallableAppsPage() {
  const gate = await getSettingsPageData();
  if (!gate.granted) {
    return (
      <div className="rounded-panel border border-border bg-card ui-panel-padding-roomy text-center">
        <h1 className="text-lg font-semibold text-foreground">Acesso negado</h1>
        <p className="mt-2 text-sm text-muted-foreground">Você não tem permissão para gerenciar os apps instaláveis.</p>
      </div>
    );
  }

  const apps = await readInstallableApps();
  const rows: InstallableAppRow[] = await Promise.all(
    apps.map(async (app) => ({
      key: app.key,
      source: app.source,
      label: app.label,
      description: app.description,
      startUrl: app.startUrl,
      paths: app.paths,
      enabled: app.enabled,
      name: app.name,
      shortName: app.shortName,
      icon: await iconFor(app.iconMediaId),
      apk: app.apk
        ? {
            packageName: app.apk.packageName,
            versionCode: app.apk.versionCode,
            versionName: app.apk.versionName,
            sizeLabel: formatApkSize(app.apk.size),
            uploadedAt: app.apk.uploadedAt,
            downloadPath: apkDownloadPath(app.key),
          }
        : null,
    })),
  );

  const enabledCount = rows.filter((r) => r.enabled).length;
  const apkCount = rows.filter((r) => r.apk).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Apps instaláveis</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {enabledCount} de {rows.length} apps instaláveis · {apkCount} com APK. No Android, o app com APK é instalado pelo APK;
          os demais, pelo navegador. Compartilhe o link <code className="rounded bg-muted px-1 py-0.5 text-xs">/instalar/&lt;app&gt;</code>{" "}
          de cada app (público, sem login). Abra um app abaixo para editar.
        </p>
      </div>

      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {rows.map((row) => (
          <InstallableAppForm key={row.key} app={row} />
        ))}
      </ul>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Cadastrar uma área do site como app</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Qualquer caminho público, como <code className="rounded bg-muted px-1 py-0.5 text-xs">/academy</code>. As páginas sob ele abrem com o
            menu e o rodapé do site.
          </p>
        </div>
        <AddCustomAppForm />
      </section>
    </div>
  );
}
