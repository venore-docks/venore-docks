import type { MetadataRoute } from "next";
import { getMediaAssetUrls } from "@/contexts/media";
import { getBrandConfig } from "@/platform/brand/get-brand-config";
import { resolveDocumentModel } from "@/platform/theme-rendering/document-model";
import { resolveThemeChromeColors } from "@/platform/seo/theme-color";
import { documentPaletteChoice } from "@/platform/seo/viewport";
import { manifestIdFor, manifestScopeFor, manifestUrlFor } from "./apps-policy";
import { iconVersion } from "./icon-source";
import type { ResolvedInstallableApp } from "./types";

const HEX = /^#[0-9a-fA-F]{6}$/;

// Imagem de origem do ícone de um app: o ícone escolhido no app → "Ícone do app (PWA)" da identidade do
// site → favicon. O desenho em PNG de cada tamanho é feito por /api/apps/<key>/icon.
export async function resolveAppIconSource(app: Pick<ResolvedInstallableApp, "iconMediaId">): Promise<string> {
  const brand = await getBrandConfig();
  if (app.iconMediaId) {
    const result = await getMediaAssetUrls({ ids: [app.iconMediaId] });
    const url = result.success ? result.data[app.iconMediaId] : null;
    if (url) return url;
  }
  return brand.pwaIconUrl ?? brand.faviconUrl;
}

export function appIconUrl(key: string, size: number, options: { version: string; background?: string | null; maskable?: boolean }): string {
  const params = new URLSearchParams({ size: String(size), v: options.version });
  if (options.maskable) params.set("maskable", "1");
  if (options.background && HEX.test(options.background)) params.set("bg", options.background);
  return `/api/apps/${encodeURIComponent(key)}/icon?${params.toString()}`;
}

// Puro: testado em app-manifest.test.ts.
export function composeAppManifest(input: {
  app: ResolvedInstallableApp;
  background: string | null;
  locale: string;
  dir: "ltr" | "rtl";
  iconVersion: string;
}): MetadataRoute.Manifest {
  const { app, background, iconVersion: version } = input;
  const icon = (size: number, maskable = false) => appIconUrl(app.key, size, { version, background, maskable });
  return {
    name: app.name,
    short_name: app.shortName,
    description: app.description ?? app.name,
    lang: input.locale,
    dir: input.dir,
    id: manifestIdFor(app.startUrl),
    start_url: app.startUrl,
    scope: manifestScopeFor(app),
    // O próprio app como "app relacionado": a página de instalação (no escopo) pergunta ao Chrome, via
    // navigator.getInstalledRelatedApps(), se ele já está instalado e então oferece abrir/atualizar em vez de instalar.
    related_applications: [{ platform: "webapp", url: manifestUrlFor(app.key) }],
    display: "standalone",
    // "any": tablet em paisagem (quiosque das professoras) e celular em retrato.
    orientation: "any",
    ...(app.categories.length > 0 ? { categories: app.categories } : {}),
    ...(background ? { background_color: background, theme_color: background } : {}),
    icons: [
      { src: icon(192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: icon(512), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: icon(512, true), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    ...(app.shortcuts.length > 0
      ? {
          shortcuts: app.shortcuts.map((shortcut) => ({
            name: shortcut.name,
            short_name: shortcut.shortName ?? shortcut.name,
            url: shortcut.url,
            icons: [{ src: icon(192), sizes: "192x192", type: "image/png" }],
          })),
        }
      : {}),
  };
}

export async function buildAppManifest(app: ResolvedInstallableApp): Promise<MetadataRoute.Manifest> {
  const [doc, source] = await Promise.all([resolveDocumentModel(), resolveAppIconSource(app)]);
  const colors = resolveThemeChromeColors(doc.theme, documentPaletteChoice(doc));
  return composeAppManifest({
    app,
    background: HEX.test(colors.light) ? colors.light : null,
    locale: doc.locale,
    dir: doc.dir,
    iconVersion: iconVersion(source),
  });
}
