import { readInstallableApp } from "@/platform/installable-apps/read-apps";
import { nativeLatestPayload } from "@/platform/installable-apps/apk-policy";
import { getSiteOrigin } from "@/platform/seo/site-origin";

export const dynamic = "force-dynamic";

// GET /api/native/apps/<key>/latest — última versão do APK do app, para a casca nativa (venore-app-android) se
// atualizar e para o fem-mdm instalar em silêncio (`install_app {url, sha256}`). PÚBLICO: só versão, link e hash
// de um arquivo que já é público em /api/apps/<key>/apk. App desligado ou sem APK = 404.
export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const app = await readInstallableApp(key);
  if (!app || !app.enabled || !app.apk) return Response.json({ error: "Nenhum APK publicado para este app." }, { status: 404 });
  return Response.json(nativeLatestPayload(app.key, app.apk, await getSiteOrigin()), {
    headers: { "Cache-Control": "public, max-age=0, s-maxage=60, must-revalidate" },
  });
}
