import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet, type JWTPayload } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const TENANT = "11111111-2222-3333-4444-555555555555";
const CLIENT_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const APP_ID_URI = `api://portal.example.test/${CLIENT_ID}`;

const findUserByEmailQuery = vi.fn();
vi.mock("../../identity/find-user-by-email/service", () => ({
  findUserByEmailQuery: (...args: unknown[]) => findUserByEmailQuery(...args),
}));

// O store real busca as chaves no Entra; aqui o mesmo jwtVerify roda contra um JWKS local.
let localKeys: ReturnType<typeof createLocalJWKSet>;
vi.mock("./store", async () => {
  const { jwtVerify } = await import("jose");
  return {
    verifyEntraTokenSignature: async (token: string) => {
      try {
        const { payload } = await jwtVerify(token, localKeys, { algorithms: ["RS256"] });
        return payload;
      } catch {
        return null;
      }
    },
  };
});

let privateKey: CryptoKey;
let otherKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  otherKey = (await generateKeyPair("RS256")).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256" };
  localKeys = createLocalJWKSet({ keys: [jwk] });
});

const config = { tenantId: TENANT, audiences: [CLIENT_ID, APP_ID_URI] };

function sign(claims: JWTPayload, options: { key?: CryptoKey; expiresIn?: string } = {}) {
  return new SignJWT({
    iss: `https://login.microsoftonline.com/${TENANT}/v2.0`,
    aud: CLIENT_ID,
    tid: TENANT,
    scp: "access_as_user",
    oid: "oid-1",
    preferred_username: "Pessoa@FEM.edu.br",
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h")
    .sign(options.key ?? privateKey);
}

const approvedUser = {
  id: "user-1",
  email: "pessoa@fem.edu.br",
  name: "Pessoa",
  image: null,
  avatarMediaId: null,
  passwordHash: null,
  status: "approved",
};

describe("verifyTeamsSsoTokenService", () => {
  beforeEach(() => {
    findUserByEmailQuery.mockReset();
    findUserByEmailQuery.mockResolvedValue({ success: true, data: approvedUser });
  });

  async function run(token: string) {
    const { verifyTeamsSsoTokenService } = await import("./service");
    return verifyTeamsSsoTokenService({ token }, config);
  }

  it("returns the existing account for a valid v2 token (lowercased login)", async () => {
    const result = await run(await sign({}));
    expect(result).toEqual({ success: true, data: { id: "user-1", email: "pessoa@fem.edu.br", name: "Pessoa" } });
    expect(findUserByEmailQuery).toHaveBeenCalledWith({ email: "pessoa@fem.edu.br" });
  });

  it("accepts a v1 token addressed to the Application ID URI", async () => {
    const token = await sign({ iss: `https://sts.windows.net/${TENANT}/`, aud: APP_ID_URI, preferred_username: undefined, upn: "pessoa@fem.edu.br" });
    expect((await run(token)).success).toBe(true);
  });

  it("rejects a token signed by another key", async () => {
    const result = await run(await sign({}, { key: otherKey }));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.invalid_token" } });
  });

  it("rejects an expired token", async () => {
    const result = await run(await sign({}, { expiresIn: "-5m" }));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.invalid_token" } });
  });

  it("rejects a token from another tenant", async () => {
    const other = "99999999-2222-3333-4444-555555555555";
    const result = await run(await sign({ tid: other, iss: `https://login.microsoftonline.com/${other}/v2.0` }));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.wrong_tenant" } });
  });

  it("rejects an issuer that does not match the tenant", async () => {
    const result = await run(await sign({ iss: "https://login.microsoftonline.com/common/v2.0" }));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.invalid_token" } });
  });

  it("rejects a token issued for another application", async () => {
    const result = await run(await sign({ aud: "00000003-0000-0000-c000-000000000000" }));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.wrong_audience" } });
  });

  it("rejects a token without the access_as_user scope", async () => {
    const result = await run(await sign({ scp: "User.Read" }));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.missing_scope" } });
  });

  it("does not create accounts: unknown e-mail fails", async () => {
    findUserByEmailQuery.mockResolvedValue({ success: false, error: { code: "auth.users.not_found", message: "x" } });
    const result = await run(await sign({}));
    expect(result).toMatchObject({ success: false, error: { code: "auth.teams_sso.user_not_found" } });
  });

  it("reports the blocked status of a non-approved account", async () => {
    findUserByEmailQuery.mockResolvedValue({ success: true, data: { ...approvedUser, status: "frozen" } });
    const result = await run(await sign({}));
    expect(result).toMatchObject({ success: false, error: { code: "account_frozen" } });
  });
});

describe("readTeamsSsoConfig", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it("is off without a client id or a tenant", async () => {
    const { readTeamsSsoConfig } = await import("./config");
    vi.stubEnv("TEAMS_SSO_CLIENT_ID", "");
    vi.stubEnv("TEAMS_SSO_TENANT_ID", TENANT);
    expect(readTeamsSsoConfig()).toBeNull();
    vi.stubEnv("TEAMS_SSO_CLIENT_ID", CLIENT_ID);
    vi.stubEnv("TEAMS_SSO_TENANT_ID", "");
    vi.stubEnv("MICROSOFT_ISSUER", "https://login.microsoftonline.com/common/v2.0");
    expect(readTeamsSsoConfig()).toBeNull();
  });

  it("takes the tenant from MICROSOFT_ISSUER when not set explicitly", async () => {
    const { readTeamsSsoConfig } = await import("./config");
    vi.stubEnv("TEAMS_SSO_CLIENT_ID", CLIENT_ID);
    vi.stubEnv("TEAMS_SSO_TENANT_ID", "");
    vi.stubEnv("TEAMS_SSO_APP_ID_URI", APP_ID_URI);
    vi.stubEnv("MICROSOFT_ISSUER", `https://login.microsoftonline.com/${TENANT}/v2.0`);
    expect(readTeamsSsoConfig()).toEqual({ tenantId: TENANT, audiences: [CLIENT_ID, APP_ID_URI] });
  });
});
