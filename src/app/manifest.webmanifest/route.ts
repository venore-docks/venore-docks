import { buildWebManifest } from "@/platform/seo/web-manifest";

export const dynamic = "force-dynamic";

// GET /manifest.webmanifest: manifest "base" do site (cores do tema, idioma). Nenhuma página o publica — o
// <link rel="manifest"> é por app instalável (/api/apps/<key>/manifest, platform/installable-apps/app-head.ts).
// Continua servido para (a) apps já instalados do portal, que o navegador revalida por esta URL, e (b) plugins
// que ainda leem as cores daqui (Colabora até a v1.16).
//
// Route handler COMUM de propósito, e não o arquivo-convenção `src/app/manifest.ts`: com a convenção, o Next
// injeta `<link rel="manifest" href="/manifest.webmanifest">` em TODA página, e metadata de arquivo vence o
// `manifest` do generateMetadata (node_modules/next/dist/docs/01-app/03-api-reference/04-functions/
// generate-metadata.md). Era o que acontecia: todas as páginas — inclusive o app do Colabora — publicavam este
// manifest (id e scope "/"), e o Chrome tratava tudo como um app só.
// Conteúdo mora em platform/seo/web-manifest.ts (dono W4/W8, spec v8 §7.7).
export async function GET(): Promise<Response> {
  return new Response(JSON.stringify(await buildWebManifest()), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
