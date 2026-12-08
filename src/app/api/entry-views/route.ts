import { NextResponse } from "next/server";
import { recordEntryView } from "@/contexts/cms";
import { checkRateLimitInMemory, getClientIp } from "@/infrastructure/rate-limit";

// Contagem de visualização de entrada, avisada pelo navegador (components/cms/entry-view-beacon.tsx)
// em vez de no render: a página pode vir de uma cópia guardada pelo nginx (platform/page-cache), que
// não renderiza. Mesmo acumulador de antes (contexts/cms/view-tracking.ts: buffer + gravação em lote).
// Quem não roda JavaScript (robô) deixa de contar.
export const dynamic = "force-dynamic";

const VIEW_RATE_LIMIT = { limit: 120, windowMs: 60_000 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request): Promise<NextResponse> {
  const limit = checkRateLimitInMemory(`entry-views:${getClientIp(request.headers)}`, VIEW_RATE_LIMIT);
  if (!limit.allowed) return new NextResponse(null, { status: 204 });

  const entryId = (await request.text()).trim();
  // Id inexistente vira um UPDATE sem linha afetada no flush: sem dano, sem consulta a mais aqui.
  if (UUID.test(entryId)) recordEntryView(entryId);
  return new NextResponse(null, { status: 204 });
}
