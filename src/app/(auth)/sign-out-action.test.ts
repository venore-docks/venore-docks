import { beforeEach, describe, expect, it, vi } from "vitest";

const signOut = vi.fn(async () => undefined);
const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});

vi.mock("@/contexts/auth", () => ({
  listAvailableAuthProviders: vi.fn(() => []),
  registerWithPassword: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPasswordWithToken: vi.fn(),
  signIn: vi.fn(),
  signOut: () => signOut(),
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next-auth", () => ({ AuthError: class extends Error {}, CredentialsSignin: class extends Error {} }));
vi.mock("@/infrastructure/rate-limit", () => ({ checkRateLimit: vi.fn(), getClientIp: vi.fn() }));
vi.mock("@/platform/registration/bootstrap-superadmin", () => ({ bootstrapSuperadmin: vi.fn() }));
vi.mock("@/platform/registration/handle-user-registered", () => ({ handleUserRegistered: vi.fn() }));
vi.mock("@/platform/registration/invitations", () => ({ acceptInvitation: vi.fn() }));
vi.mock("@/platform/registration/registration-settings", () => ({ isSelfRegistrationEnabled: vi.fn() }));
vi.mock("@/platform/seo/site-origin", () => ({ getSiteOrigin: vi.fn() }));

const { signOutAction } = await import("./actions");

// Exato: "REDIRECT:/login?callbackUrl=..." não pode casar.
const PLAIN_LOGIN = /^REDIRECT:\/login$/;

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("signOutAction", () => {
  beforeEach(() => {
    signOut.mockClear();
    redirect.mockClear();
  });

  it("sai e vai pro /login quando não há callbackUrl (menu do usuário do tema)", async () => {
    await expect(signOutAction()).rejects.toThrow(PLAIN_LOGIN);
    expect(signOut).toHaveBeenCalledTimes(1);
    await expect(signOutAction(form({}))).rejects.toThrow(PLAIN_LOGIN);
  });

  it("leva o callbackUrl relativo pro login (app instalado volta pra si mesmo)", async () => {
    await expect(signOutAction(form({ callbackUrl: "/ext/colabora/app" }))).rejects.toThrow(
      "REDIRECT:/login?callbackUrl=%2Fext%2Fcolabora%2Fapp",
    );
  });

  it("descarta callbackUrl externo (open redirect)", async () => {
    await expect(signOutAction(form({ callbackUrl: "https://evil.com" }))).rejects.toThrow(PLAIN_LOGIN);
    await expect(signOutAction(form({ callbackUrl: "//evil.com" }))).rejects.toThrow(PLAIN_LOGIN);
  });
});
