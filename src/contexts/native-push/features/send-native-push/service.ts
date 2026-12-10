import { getAccessToken, readFcmCredential } from "../../shared/fcm-auth";
import { deleteById, listByActor } from "../../shared/store";
import type { NativePushPayload, SendNativePushResult } from "../../contracts/types";

export function isNativePushEnabled(): boolean {
  return readFcmCredential() !== null;
}

// Erros do FCM que significam "este token não existe mais": o token é apagado.
function isDeadTokenError(status: number, body: string): boolean {
  if (status === 404) return true;
  return status === 400 && body.includes("INVALID_ARGUMENT") && body.includes("registration token");
}

// Envia para TODOS os aparelhos com o app de um usuário. Mensagem data-only: o app monta a
// notificação. Best-effort — erro de envio nunca propaga.
export async function sendNativePushToActor(
  actorId: string,
  payload: NativePushPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<SendNativePushResult> {
  const cred = readFcmCredential();
  if (!cred) return { success: true, data: { sent: 0, pruned: 0 } };

  const devices = await listByActor(actorId);
  if (devices.length === 0) return { success: true, data: { sent: 0, pruned: 0 } };

  let accessToken: string;
  try {
    accessToken = await getAccessToken(cred, fetchImpl);
  } catch {
    return { success: true, data: { sent: 0, pruned: 0 } };
  }

  const data: Record<string, string> = { title: payload.title, body: payload.body };
  if (payload.url) data.url = payload.url;
  if (payload.tag) data.tag = payload.tag;
  if (payload.source) data.source = payload.source;

  const dead: string[] = [];
  let sent = 0;
  await Promise.all(
    devices.map(async (device) => {
      try {
        const response = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${cred.projectId}/messages:send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ message: { token: device.token, data, android: { priority: "HIGH" } } }),
        });
        if (response.ok) {
          sent += 1;
          return;
        }
        if (isDeadTokenError(response.status, await response.text().catch(() => ""))) dead.push(device.id);
      } catch {
        // falha de rede: tenta de novo na próxima notificação
      }
    }),
  );

  await deleteById(dead);
  return { success: true, data: { sent, pruned: dead.length } };
}
