import type { TeamsSsoConfig } from "./types";

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readEnv(key: string): string {
  return (process.env[key] ?? "").trim().replace(/^['"]|['"]$/g, "");
}

// Tenant explícito (TEAMS_SSO_TENANT_ID) ou o do login Microsoft que já existe
// (MICROSOFT_ISSUER = https://login.microsoftonline.com/<tenant>/v2.0). Só GUID: "common" ou
// "organizations" aceitariam token de qualquer organização.
function readTenantId(): string {
  const explicit = readEnv("TEAMS_SSO_TENANT_ID");
  if (explicit) return GUID.test(explicit) ? explicit.toLowerCase() : "";
  const fromIssuer = readEnv("MICROSOFT_ISSUER").match(/login\.microsoftonline\.com\/([^/]+)/i)?.[1] ?? "";
  return GUID.test(fromIssuer) ? fromIssuer.toLowerCase() : "";
}

// null = login pelo Teams desligado nesta instância (env ausente ou inválida).
export function readTeamsSsoConfig(): TeamsSsoConfig | null {
  const clientId = readEnv("TEAMS_SSO_CLIENT_ID");
  const tenantId = readTenantId();
  if (!GUID.test(clientId) || !tenantId) return null;
  const appIdUri = readEnv("TEAMS_SSO_APP_ID_URI");
  return { tenantId, audiences: appIdUri ? [clientId, appIdUri] : [clientId] };
}

export function isTeamsSsoAvailable(): boolean {
  return readTeamsSsoConfig() !== null;
}
