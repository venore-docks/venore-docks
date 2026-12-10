import { deleteNativeDevice, registerNativeDevice } from "@/contexts/native-push";

export const dynamic = "force-dynamic";

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const text = (v: unknown) => (typeof v === "string" ? v : undefined);

// POST /api/native/devices — o app nativo (venore-app-android) registra o token FCM do aparelho. Autenticado pela
// sessão (cookie) do próprio WebView: o app lê o cookie no CookieManager e o envia. Sem sessão = 401.
export async function POST(request: Request) {
  const body = await readJson(request);
  const result = await registerNativeDevice({ token: text(body.token) ?? "", appId: text(body.appId), appVersion: text(body.appVersion) });
  if (!result.success) {
    return Response.json({ error: result.error.message }, { status: result.error.code === "native-push.unauthenticated" ? 401 : 400 });
  }
  return Response.json({ ok: true });
}

// DELETE /api/native/devices — o app remove o token (logout).
export async function DELETE(request: Request) {
  const body = await readJson(request);
  const result = await deleteNativeDevice({ token: text(body.token) ?? "" });
  if (!result.success) {
    return Response.json({ error: result.error.message }, { status: result.error.code === "native-push.unauthenticated" ? 401 : 400 });
  }
  return Response.json({ ok: true, deleted: result.data.deleted });
}
