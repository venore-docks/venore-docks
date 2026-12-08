import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateCacheByPrefix } from "../../infrastructure/cache/memory-cache";

const findSessionState = vi.fn();
vi.mock("./features/session/revoke-sessions/store", () => ({
  findSessionState: (...args: unknown[]) => findSessionState(...args),
}));

const { getUserSessionSnapshot, invalidateUserSessionCache } = await import("./user-session-cache");

const STATE = { status: "approved", sessionVersion: 2, name: "Ana", avatarMediaId: null };

describe("user-session-cache", () => {
  beforeEach(() => {
    invalidateCacheByPrefix("auth:user-session:");
    findSessionState.mockReset();
  });

  it("lê o banco uma vez e reaproveita a ficha nas páginas seguintes", async () => {
    findSessionState.mockResolvedValue(STATE);

    expect(await getUserSessionSnapshot("u1")).toEqual(STATE);
    expect(await getUserSessionSnapshot("u1")).toEqual(STATE);
    expect(findSessionState).toHaveBeenCalledTimes(1);
  });

  it("o gatilho faz a próxima leitura ir ao banco (ex.: usuário bloqueado)", async () => {
    findSessionState.mockResolvedValueOnce(STATE).mockResolvedValueOnce({ ...STATE, status: "frozen" });
    await getUserSessionSnapshot("u1");

    await invalidateUserSessionCache();

    expect((await getUserSessionSnapshot("u1"))?.status).toBe("frozen");
    expect(findSessionState).toHaveBeenCalledTimes(2);
  });

  it("não guarda usuário inexistente", async () => {
    findSessionState.mockResolvedValue(null);
    await getUserSessionSnapshot("u2");
    await getUserSessionSnapshot("u2");
    expect(findSessionState).toHaveBeenCalledTimes(2);
  });
});

// Guarda: todo store de auth que altera ou apaga `users` precisa de um service que dispare o
// gatilho; sem isso, bloquear ou revogar alguém só valeria quando a ficha vencesse.
// Escritas em colunas que não estão na ficha ficam na lista abaixo, com o motivo.
const WRITES_OUTSIDE_SNAPSHOT: Record<string, string> = {
  "identity/rehash-password": "só troca o hash da senha, sem mudar a versão de sessão",
  "mfa/shared": "segredo de MFA",
  "session/record-user-login": "lastLoginAt",
  "session/sync-oauth-name": "o gatilho fica em auth.config.ts, junto da chamada",
};

function storesWritingUsers(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) storesWritingUsers(full, found);
    else if (name === "store.ts" && /\.(update|delete)\(users\)/.test(readFileSync(full, "utf8"))) found.push(path.dirname(full));
  }
  return found;
}

describe("gatilho da ficha do usuário em toda escrita de users", () => {
  const featuresDir = path.join(__dirname, "features");

  it.each(storesWritingUsers(featuresDir).map((dir) => path.relative(featuresDir, dir).split(path.sep).join("/")))(
    "%s",
    (feature) => {
      if (WRITES_OUTSIDE_SNAPSHOT[feature]) return;
      const service = readFileSync(path.join(featuresDir, feature, "service.ts"), "utf8");
      expect(service).toContain("invalidateUserSessionCache()");
    },
  );

  it("sync-oauth-name dispara o gatilho em auth.config.ts", () => {
    expect(readFileSync(path.join(__dirname, "auth.config.ts"), "utf8")).toMatch(/syncUserNameFromProvider\([^)]*\);\s*await invalidateUserSessionCache\(\)/);
  });
});
