import { readInstallableApp } from "@/platform/installable-apps/read-apps";
import { APK_CONTENT_TYPE, apkDownloadFilename } from "@/platform/installable-apps/apk-policy";
import { readApkFile } from "@/platform/installable-apps/apk-storage";

export const dynamic = "force-dynamic";

// GET /api/apps/<key>/apk — APK Android do app instalável, o botão principal de /instalar/<key>.
// PÚBLICO como o manifest: quem instala ainda não tem login no celular. App desligado ou sem APK = 404.
// A URL é a mesma em toda versão, então nunca fica em cache: a casca nativa e o fem-mdm conferem o sha256 que
// /api/native/apps/<key>/latest anuncia.
export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const app = await readInstallableApp(key);
  if (!app || !app.enabled || !app.apk) return Response.json({ error: "APK não encontrado." }, { status: 404 });
  const file = await readApkFile(app.apk);
  if (!file) return Response.json({ error: "APK não encontrado." }, { status: 404 });
  const filename = apkDownloadFilename(app.name, app.apk);
  return new Response(file.body, {
    headers: {
      "Content-Type": APK_CONTENT_TYPE,
      "Content-Length": String(file.size),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      ETag: `"${app.apk.sha256}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
