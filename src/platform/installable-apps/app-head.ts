import type { Metadata } from "next";
import { headers } from "next/headers";
import { BREADCRUMB_PATHNAME_HEADER } from "@/platform/breadcrumbs/pathname-header";
import { findAppForPath, manifestUrlFor } from "./apps-policy";
import { appIconUrl, resolveAppIconSource } from "./app-manifest";
import { iconVersion } from "./icon-source";
import { readInstallableApps } from "./read-apps";

// Parte do <head> que torna a página instalável: só existe se a página pertence a um app LIGADO em
// /admin/settings/apps. Sem app, a página não tem manifest nem `apple-mobile-web-app-capable` — o navegador
// não oferece instalar (no iOS, "Adicionar à Tela de Início" vira um atalho que abre no Safari).
export async function resolveInstallableAppHead(): Promise<Pick<Metadata, "manifest" | "appleWebApp"> & { appleIcon: string | null }> {
  const pathname = (await headers()).get(BREADCRUMB_PATHNAME_HEADER) ?? "/";
  const app = findAppForPath(await readInstallableApps(), pathname);
  if (!app) return { appleIcon: null };
  const version = iconVersion(await resolveAppIconSource(app));
  return {
    manifest: manifestUrlFor(app.key),
    appleWebApp: { capable: true, statusBarStyle: "default", title: app.shortName },
    appleIcon: appIconUrl(app.key, 180, { version }),
  };
}
