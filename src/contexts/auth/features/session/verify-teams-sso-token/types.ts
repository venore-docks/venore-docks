import type { OperationResult } from "@/shared/types";

// Login silencioso dentro do Microsoft Teams (aba pessoal, docs/teams-app.md): o Teams entrega um
// access token do Entra ID emitido para o app do Portal (`authentication.getAuthToken()`), o
// servidor valida e abre a sessão normal do Auth.js para a conta que já existe com aquele e-mail.

export type TeamsSsoConfig = {
  tenantId: string;
  // `aud` aceito: o Client ID e, se configurado, o Application ID URI (token v1 usa o URI).
  audiences: string[];
};

export type VerifyTeamsSsoTokenCommand = {
  token: string;
};

// Claims do access token do Entra que a validação lê (v1 e v2).
export type EntraAccessTokenClaims = {
  aud?: string | string[];
  iss?: string;
  tid?: string;
  scp?: string;
  oid?: string;
  preferred_username?: string;
  upn?: string;
  unique_name?: string;
  email?: string;
  name?: string;
};

export type TeamsSsoUser = {
  id: string;
  email: string;
  name: string | null;
};

export type VerifyTeamsSsoTokenResult = OperationResult<TeamsSsoUser>;

export const TEAMS_SSO_ERRORS = {
  disabled: "auth.teams_sso.disabled",
  invalidToken: "auth.teams_sso.invalid_token",
  wrongTenant: "auth.teams_sso.wrong_tenant",
  wrongAudience: "auth.teams_sso.wrong_audience",
  missingScope: "auth.teams_sso.missing_scope",
  noIdentity: "auth.teams_sso.no_identity",
  userNotFound: "auth.teams_sso.user_not_found",
} as const;

// Escopo exposto pelo app do Portal no Entra ID ("Expose an API").
export const TEAMS_SSO_SCOPE = "access_as_user";
