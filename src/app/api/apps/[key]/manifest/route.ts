import { readInstallableApp } from "@/platform/installable-apps/read-apps";
import { buildAppManifest } from "@/platform/installable-apps/app-manifest";

export const dynamic = "force-dynamic";

// GET /api/apps/<key>/manifest — manifest de um app instalável (platform/installable-apps).
// PÚBLICO: o navegador busca o manifest sem cookies. Só nome, ícone e cores; app desligado = 404, e o
// navegador para de oferecer a instalação.
export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const app = await readInstallableApp(key);
  if (!app || !app.enabled) return Response.json({ error: "App não encontrado." }, { status: 404 });
  const manifest = await buildAppManifest(app);
  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      // Curto e sempre revalidado: trocar nome/ícone no admin precisa valer na próxima instalação.
      "Cache-Control": "public, max-age=0, s-maxage=60, must-revalidate",
    },
  });
}
