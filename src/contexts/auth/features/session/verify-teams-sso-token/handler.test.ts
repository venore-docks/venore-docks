import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verifyTeamsSsoTokenService = vi.fn();
vi.mock("./service", () => ({
  verifyTeamsSsoTokenService: (...args: unknown[]) => verifyTeamsSsoTokenService(...args),
}));

const CLIENT_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const TENANT = "11111111-2222-3333-4444-555555555555";

describe("verifyTeamsSsoTokenHandler", () => {
  beforeEach(() => {
    verifyTeamsSsoTokenService.mockReset();
    verifyTeamsSsoTokenService.mockResolvedValue({ success: true, data: { id: "u", email: "e@x", name: null } });
    vi.stubEnv("TEAMS_SSO_CLIENT_ID", CLIENT_ID);
    vi.stubEnv("TEAMS_SSO_TENANT_ID", TENANT);
    vi.stubEnv("TEAMS_SSO_APP_ID_URI", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses when Teams SSO is not configured", async () => {
    vi.stubEnv("TEAMS_SSO_CLIENT_ID", "");
    const { verifyTeamsSsoTokenHandler } = await import("./handler");
    const result = await verifyTeamsSsoTokenHandler({ token: "a.b.c" });
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.disabled" } });
    expect(verifyTeamsSsoTokenService).not.toHaveBeenCalled();
  });

  it.each([["", "empty"], ["not-a-jwt", "no dots"], [`${"a".repeat(17_000)}.b.c`, "too long"]])(
    "rejects a malformed token (%#: %s)",
    async (token) => {
      const { verifyTeamsSsoTokenHandler } = await import("./handler");
      const result = await verifyTeamsSsoTokenHandler({ token });
      expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.invalid_token" } });
      expect(verifyTeamsSsoTokenService).not.toHaveBeenCalled();
    },
  );

  it("passes a well-formed token to the service with the configured audiences", async () => {
    const { verifyTeamsSsoTokenHandler } = await import("./handler");
    await verifyTeamsSsoTokenHandler({ token: " h.p.s " });
    expect(verifyTeamsSsoTokenService).toHaveBeenCalledWith({ token: "h.p.s" }, { tenantId: TENANT, audiences: [CLIENT_ID] });
  });
});
