import { createSign } from "node:crypto";

// Credencial da service account do Firebase (variável FCM_SERVICE_ACCOUNT_JSON, JSON inteiro).
// Sem ela, o canal nativo fica desligado e quem chama segue só com o Web Push.
export type FcmCredential = { projectId: string; clientEmail: string; privateKey: string; tokenUri: string };

export function readFcmCredential(raw: string | undefined = process.env.FCM_SERVICE_ACCOUNT_JSON): FcmCredential | null {
  if (!raw) return null;
  try {
    const json = JSON.parse(raw) as Record<string, unknown>;
    const projectId = json.project_id;
    const clientEmail = json.client_email;
    const privateKey = json.private_key;
    if (typeof projectId !== "string" || typeof clientEmail !== "string" || typeof privateKey !== "string") return null;
    const tokenUri = typeof json.token_uri === "string" ? json.token_uri : "https://oauth2.googleapis.com/token";
    return { projectId, clientEmail, privateKey, tokenUri };
  } catch {
    return null;
  }
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64url");

// JWT RS256 de pedido de token OAuth (fluxo "service account" do Google).
export function signAssertion(cred: FcmCredential, nowSeconds: number): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: cred.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: cred.tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${signer.sign(cred.privateKey).toString("base64url")}`;
}

let cached: { token: string; expiresAt: number } | null = null;

export async function getAccessToken(cred: FcmCredential, fetchImpl: typeof fetch = fetch): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.expiresAt - 60 > now) return cached.token;
  const response = await fetchImpl(cred.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signAssertion(cred, now) }),
  });
  if (!response.ok) throw new Error(`fcm.auth_failed:${response.status}`);
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("fcm.auth_failed:no_token");
  cached = { token: data.access_token, expiresAt: now + (data.expires_in ?? 3600) };
  return cached.token;
}

export function resetAccessTokenCache(): void {
  cached = null;
}
