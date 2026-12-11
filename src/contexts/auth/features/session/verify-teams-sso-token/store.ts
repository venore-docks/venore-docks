import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import type { EntraAccessTokenClaims } from "./types";

// Chaves públicas do Entra ID por tenant. O createRemoteJWKSet guarda as chaves em memória e só
// busca de novo quando aparece um `kid` desconhecido (rotação), então isto não é um fetch por login.
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function keySetFor(tenantId: string) {
  let keySet = keySets.get(tenantId);
  if (!keySet) {
    keySet = createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`));
    keySets.set(tenantId, keySet);
  }
  return keySet;
}

// Assinatura (chaves do tenant) + exp/nbf. As regras de aud/iss/tid/escopo ficam no service.
// null = token inválido; falha de rede ao buscar as chaves continua sendo exceção (infra).
export async function verifyEntraTokenSignature(token: string, tenantId: string): Promise<EntraAccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, keySetFor(tenantId), { algorithms: ["RS256"], clockTolerance: 60 });
    return payload as EntraAccessTokenClaims;
  } catch (error) {
    if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) return null;
    throw error;
  }
}
