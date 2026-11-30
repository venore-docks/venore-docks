import { ImageResponse } from "next/og";
import { readInstallableApp } from "@/platform/installable-apps/read-apps";
import { resolveAppIconSource } from "@/platform/installable-apps/app-manifest";
import { toIconSource, type IconSource } from "@/platform/installable-apps/icon-source";

export const dynamic = "force-dynamic";

// GET /api/apps/<key>/icon?size=180|192|512&maskable=1&bg=%23rrggbb&v=<versão>
// Ícone PNG de um app instalável, desenhado a partir da imagem escolhida no admin (ou do ícone PWA / favicon
// do site). Aceita PNG, JPEG, GIF, SVG e .ico. PÚBLICO (ícone de manifest é buscado sem cookies); `v` só
// invalida cache quando a imagem muda. Formato que não dá para desenhar cai nos ícones padrão do core.
const SIZES = new Set([180, 192, 512]);
const HEX = /^#[0-9a-fA-F]{6}$/;
const MAX_SOURCE_BYTES = 2 * 1024 * 1024;

async function readSource(url: string): Promise<IconSource | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > 0 && bytes.length <= MAX_SOURCE_BYTES ? toIconSource(bytes) : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const app = await readInstallableApp(key);
  if (!app || !app.enabled) return Response.json({ error: "App não encontrado." }, { status: 404 });

  const params = new URL(request.url).searchParams;
  const size = Number(params.get("size"));
  if (!SIZES.has(size)) return Response.json({ error: "Tamanho inválido (180, 192 ou 512)." }, { status: 400 });
  const maskable = params.get("maskable") === "1";
  const background = HEX.test(params.get("bg") ?? "") ? (params.get("bg") as string) : "#ffffff";

  const source = await readSource(new URL(await resolveAppIconSource(app), request.url).toString());
  if (!source) {
    const fallback = maskable ? "/icons/icon-maskable-512.png" : size >= 512 ? "/icons/icon-512.png" : "/icons/icon-192.png";
    return Response.redirect(new URL(fallback, request.url), 302);
  }

  // Imagem que já é um quadrado cheio (sem transparência) ocupa o ícone todo; com transparência, vai
  // centralizada sobre a cor de fundo (no maskable, dentro da zona segura de ~56%).
  const inner = source.opaque ? size : Math.round(size * (maskable ? 0.56 : 0.72));
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={source.uri} width={inner} height={inner} alt="" style={{ objectFit: source.opaque ? "cover" : "contain" }} />
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
