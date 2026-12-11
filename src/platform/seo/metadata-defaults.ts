import type { Metadata } from "next";
import { headers } from "next/headers";
import { BREADCRUMB_PATHNAME_HEADER } from "@/platform/breadcrumbs/pathname-header";
import { getBrandConfig } from "@/platform/brand/get-brand-config";
import { getAdminPageData } from "@/platform/admin-shell/get-admin-page-data";
import { resolveInstallableAppHead } from "@/platform/installable-apps/app-head";
import { resolveMaintenance } from "@/platform/theme-rendering/resolve-maintenance";
import { resolveDefaultOgImage } from "./og-image";
import { getSiteOrigin } from "./site-origin";

// Metadata padrão do site (root layout), spec §7.7: o generateMetadata de antes da v8, mais a
// imagem padrão de Open Graph do tema/config e o noindex do modo manutenção (quem não é admin vê
// o aviso com status 200 — sem noindex, o aviso entraria no índice no lugar do conteúdo).
export async function resolveThemeMetadataDefaults(): Promise<Metadata> {
  const [{ siteName, footerDescription, faviconUrl, pwaIconUrl }, origin, ogImages, maintenance, appHead, pathname] = await Promise.all([
    getBrandConfig(),
    getSiteOrigin(),
    resolveDefaultOgImage(),
    getAdminPageData().then((gate) => resolveMaintenance(gate)),
    resolveInstallableAppHead(),
    headers().then((list) => list.get(BREADCRUMB_PATHNAME_HEADER) ?? "/"),
  ]);
  const { appleIcon, ...installable } = appHead;
  // Favicon absoluto: alguns leitores de link (Teams, Outlook) não resolvem caminho relativo.
  const icon = toAbsoluteUrl(faviconUrl, origin);
  // Sem imagem de compartilhamento configurada, o ícone do app (quadrado) ainda dá uma prévia com
  // a marca, em vez de um cartão sem imagem.
  const images = ogImages ?? (pwaIconUrl ? [{ url: toAbsoluteUrl(pwaIconUrl, origin) }] : undefined);

  return {
    // Base das URLs relativas de canonical/og:image (SITE_URL ou o host da requisição).
    metadataBase: new URL(origin),
    alternates: { types: { "application/rss+xml": "/rss.xml" } },
    // Título vem do nome do site configurado (contexts/settings, /admin/settings/brand) — as
    // páginas internas põem só o próprio nome via `title` e o template junta " · <site>".
    title: { default: siteName, template: `%s · ${siteName}` },
    description: footerDescription,
    applicationName: siteName,
    // Manifest e modo app do iOS só nas páginas de um app instalável ligado (platform/installable-apps,
    // /admin/settings/apps). O site em si não é mais instalável por padrão.
    ...installable,
    // Sem arquivo-convenção src/app/favicon.ico: o ícone vem SÓ daqui, então o que o admin
    // escolher em /admin/settings/brand (ou o fallback /brand/favicon.ico) é o que o site usa.
    icons: {
      icon,
      shortcut: icon,
      // Ícone da tela inicial do iOS: o do app da página; fora de app, o padrão do core.
      apple: appleIcon ?? "/icons/apple-touch-icon.png",
    },
    // Prévia de link (Teams, WhatsApp, Outlook): o Next não copia title/description para og:*, e o
    // leitor acessa sem sessão — por isso vale em toda página, login incluído (quem redireciona
    // para o login entrega estas tags). Página com openGraph próprio (CMS) substitui o bloco inteiro.
    openGraph: {
      type: "website",
      siteName,
      title: siteName,
      description: footerDescription,
      url: pathname,
      ...(images ? { images } : {}),
    },
    ...(maintenance ? { robots: { index: false, follow: false } } : {}),
  };
}

function toAbsoluteUrl(url: string, origin: string): string {
  try {
    return new URL(url, origin).toString();
  } catch {
    return url;
  }
}
