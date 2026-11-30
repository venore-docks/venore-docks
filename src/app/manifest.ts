import type { MetadataRoute } from "next";
import { buildWebManifest } from "@/platform/seo/web-manifest";

export const dynamic = "force-dynamic";

// /manifest.webmanifest: manifest "base" do site (cores do tema, idioma). Nenhuma página o publica mais —
// o <link rel="manifest"> agora é por app instalável (/api/apps/<key>/manifest, platform/installable-apps).
// Continua servido para (a) apps já instalados do portal, que o navegador revalida por esta URL, e (b) plugins
// que ainda leem as cores daqui (Colabora até a v1.16).
// Conteúdo mora em platform/seo/web-manifest.ts (dono W4/W8, spec v8 §7.7).
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  return buildWebManifest();
}
