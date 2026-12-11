import { BLOCKED_ACCOUNT_CODES } from "../../../contracts/login-errors";
import { findUserByEmailQuery } from "../../identity/find-user-by-email/service";
import { verifyEntraTokenSignature } from "./store";
import {
  TEAMS_SSO_ERRORS,
  TEAMS_SSO_SCOPE,
  type EntraAccessTokenClaims,
  type TeamsSsoConfig,
  type VerifyTeamsSsoTokenCommand,
  type VerifyTeamsSsoTokenResult,
} from "./types";

function fail(code: string, message: string): VerifyTeamsSsoTokenResult {
  return { success: false, error: { code, message } };
}

// v2 (accessTokenAcceptedVersion = 2) ou v1 (padrão de app registration antigo).
function acceptedIssuers(tenantId: string): string[] {
  return [`https://login.microsoftonline.com/${tenantId}/v2.0`, `https://sts.windows.net/${tenantId}/`];
}

// Login da conta Microsoft = e-mail no Portal: é o mesmo vínculo do login "Entrar com Microsoft"
// (o callback signIn de auth.config.ts casa a conta pelo e-mail). O `oid` não é guardado em lugar
// nenhum hoje, então não serve para achar a conta.
function loginOf(claims: EntraAccessTokenClaims): string {
  const candidate = claims.preferred_username ?? claims.upn ?? claims.email ?? claims.unique_name ?? "";
  return candidate.trim().toLowerCase();
}

export async function verifyTeamsSsoTokenService(
  command: VerifyTeamsSsoTokenCommand,
  config: TeamsSsoConfig,
): Promise<VerifyTeamsSsoTokenResult> {
  const claims = await verifyEntraTokenSignature(command.token, config.tenantId);
  if (!claims) return fail(TEAMS_SSO_ERRORS.invalidToken, "Token do Teams inválido ou expirado.");

  if (claims.tid?.toLowerCase() !== config.tenantId) {
    return fail(TEAMS_SSO_ERRORS.wrongTenant, "Token de outra organização.");
  }
  if (!claims.iss || !acceptedIssuers(config.tenantId).includes(claims.iss)) {
    return fail(TEAMS_SSO_ERRORS.invalidToken, "Emissor do token não reconhecido.");
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : [];
  if (!audiences.some((audience) => config.audiences.includes(audience))) {
    return fail(TEAMS_SSO_ERRORS.wrongAudience, "Token emitido para outro aplicativo.");
  }
  if (!(claims.scp ?? "").split(" ").includes(TEAMS_SSO_SCOPE)) {
    return fail(TEAMS_SSO_ERRORS.missingScope, "Token sem o escopo do Portal.");
  }

  const login = loginOf(claims);
  if (!login.includes("@")) return fail(TEAMS_SSO_ERRORS.noIdentity, "Token sem a conta do usuário.");

  // Só conta que já existe: o Teams não cria cadastro (o autocadastro continua no login normal).
  const found = await findUserByEmailQuery({ email: login });
  if (!found.success) return fail(TEAMS_SSO_ERRORS.userNotFound, "Nenhuma conta do Portal com este e-mail.");

  if (found.data.status !== "approved") {
    const code = BLOCKED_ACCOUNT_CODES[found.data.status as keyof typeof BLOCKED_ACCOUNT_CODES];
    return fail(code ?? TEAMS_SSO_ERRORS.userNotFound, "Conta sem acesso liberado.");
  }

  return { success: true, data: { id: found.data.id, email: found.data.email, name: found.data.name } };
}
