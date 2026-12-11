import { readTeamsSsoConfig } from "./config";
import { verifyTeamsSsoTokenService } from "./service";
import { TEAMS_SSO_ERRORS, type VerifyTeamsSsoTokenCommand, type VerifyTeamsSsoTokenResult } from "./types";

// Sem authorizeActor: é o próprio login (quem chama ainda não tem sessão). A autorização é a
// assinatura do Entra ID, conferida no service.
const MAX_TOKEN_LENGTH = 16_384;
const JWT_SHAPE = /^[\w-]+\.[\w-]+\.[\w-]+$/;

export async function verifyTeamsSsoTokenHandler(command: VerifyTeamsSsoTokenCommand): Promise<VerifyTeamsSsoTokenResult> {
  const config = readTeamsSsoConfig();
  if (!config) {
    return { success: false, error: { code: TEAMS_SSO_ERRORS.disabled, message: "Login pelo Teams não configurado." } };
  }
  const token = typeof command.token === "string" ? command.token.trim() : "";
  if (!token || token.length > MAX_TOKEN_LENGTH || !JWT_SHAPE.test(token)) {
    return { success: false, error: { code: TEAMS_SSO_ERRORS.invalidToken, message: "Token do Teams inválido." } };
  }
  return verifyTeamsSsoTokenService({ token }, config);
}
