import { readInstallableApp } from "@/platform/installable-apps/read-apps";
import { readAppIconBytes } from "@/platform/installable-apps/icon-bytes";
import { decodableIconBytes, renderAppIcon } from "@/platform/installable-apps/icon-render";

export const dynamic = "force-dynamic";

// GET /api/apps/<key>/icon?size=180|192|512&maskable=1&bg=%23rrggbb&v=<versão>
// Ícone PNG de um app instalável, desenhado (sharp, platform/installable-apps/icon-render.ts) a partir da imagem
// escolhida no admin (ou do ícone PWA / favicon do site), em qualquer tamanho de origem. Aceita PNG, JPEG, GIF,
// WebP, SVG e .ico. PÚBLICO (ícone de manifest é buscado sem cookies); `v` só invalida cache quando a imagem muda.
// Formato que não dá para desenhar cai nos ícones padrão do core.
const SIZES = new Set([180, 192, 512]);
const HEX = /^#[0-9a-fA-F]{6}$/;

export async function GET(request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const app = await readInstallableApp(key);
  if (!app || !app.enabled) return Response.json({ error: "App não encontrado." }, { status: 404 });

  const params = new URL(request.url).searchParams;
  const size = Number(params.get("size"));
  if (!SIZES.has(size)) return Response.json({ error: "Tamanho inválido (180, 192 ou 512)." }, { status: 400 });
  const maskable = params.get("maskable") === "1";
  const background = HEX.test(params.get("bg") ?? "") ? (params.get("bg") as string) : "#ffffff";
  const fallback = () => {
    const path = maskable ? "/icons/icon-maskable-512.png" : size >= 512 ? "/icons/icon-512.png" : "/icons/icon-192.png";
    return Response.redirect(new URL(path, request.url), 302);
  };

  const bytes = await readAppIconBytes(app, request.url);
  const source = bytes ? decodableIconBytes(bytes) : null;
  if (!source) return fallback();

  try {
    const png = await renderAppIcon(source, { size, maskable, background });
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return fallback();
  }
}
