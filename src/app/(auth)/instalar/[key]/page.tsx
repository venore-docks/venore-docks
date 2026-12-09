import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  INSTALL_PATH_HEADER,
  installEntryUrl,
  installPagePath,
  manifestScopeFor,
  manifestUrlFor,
  pathBelongsTo,
} from "@/platform/installable-apps/apps-policy";
import { apkDownloadPath, formatApkSize } from "@/platform/installable-apps/apk-policy";
import { appIconUrl, resolveAppIconSource } from "@/platform/installable-apps/app-manifest";
import { iconVersion } from "@/platform/installable-apps/icon-source";
import { readInstallableApp } from "@/platform/installable-apps/read-apps";
import { InstallPanel } from "./install-panel";

// Página PÚBLICA de instalação de um app (platform/installable-apps): /instalar/<key>, ex.: /instalar/colabora.app.
// Fica no grupo (auth) (sem shell, sem login) e é o único lugar com convite de instalação — o site não mostra mais
// aviso flutuante. Publica o manifest do app indicado na URL (e não o da página, que não pertence a nenhum app), então
// o Chrome oferece instalar o app certo mesmo sem sessão: a página do app em si (/ext/colabora/app) exige login.
// Para o Android aceitar, a página é servida dentro do escopo do app (/ext/colabora/app?instalar=colabora.app).
type PageProps = { params: Promise<{ key: string }> };

async function loadApp(params: PageProps["params"]) {
  const { key } = await params;
  const app = await readInstallableApp(decodeURIComponent(key));
  return app && app.enabled ? app : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const app = await loadApp(params);
  if (!app) return { title: "App não encontrado", robots: { index: false, follow: false } };
  const version = iconVersion(await resolveAppIconSource(app));
  return {
    title: `Instalar ${app.name}`,
    robots: { index: false, follow: false },
    manifest: manifestUrlFor(app.key),
    appleWebApp: { capable: true, statusBarStyle: "default", title: app.shortName },
    icons: { icon: appIconUrl(app.key, 192, { version }), apple: appIconUrl(app.key, 180, { version }) },
  };
}

export default async function InstallAppPage({ params }: PageProps) {
  const app = await loadApp(params);
  if (!app) notFound();
  // Fora do escopo do manifest o Chrome no Android recusa instalar: vai para `<escopo>?instalar=<key>`, que o proxy
  // serve com esta mesma página (apps-policy, installEntryUrl). App com escopo "/" (o site) fica aqui mesmo.
  const requestHeaders = await headers();
  const actualPath = requestHeaders.get(INSTALL_PATH_HEADER) ?? installPagePath(app.key);
  if (!pathBelongsTo(actualPath, manifestScopeFor(app))) redirect(installEntryUrl(app));
  const version = iconVersion(await resolveAppIconSource(app));
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <InstallPanel
        appKey={app.key}
        name={app.name}
        description={app.description}
        startUrl={app.startUrl}
        iconSrc={appIconUrl(app.key, 192, { version })}
        android={/android/i.test(requestHeaders.get("user-agent") ?? "")}
        apk={
          app.apk
            ? {
                href: apkDownloadPath(app.key),
                versionLabel: `v${app.apk.versionName || app.apk.versionCode}`,
                sizeLabel: formatApkSize(app.apk.size),
              }
            : null
        }
      />
    </main>
  );
}
