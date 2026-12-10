import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

const listByActor = vi.fn();
const deleteById = vi.fn();
vi.mock("../../shared/store", () => ({
  listByActor: (...a: unknown[]) => listByActor(...a),
  deleteById: (...a: unknown[]) => deleteById(...a),
}));

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const credential = JSON.stringify({ project_id: "proj-x", client_email: "svc@proj-x.iam.gserviceaccount.com", private_key: privateKey });

function fcmFetch(handler: (token: string) => { status: number; body?: string }) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("oauth2")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 3600 }), { status: 200 });
    const message = JSON.parse(String(init?.body)).message as { token: string };
    const r = handler(message.token);
    return new Response(r.body ?? "{}", { status: r.status });
  }) as unknown as typeof fetch;
}

describe("sendNativePushToActor", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv("FCM_SERVICE_ACCOUNT_JSON", credential);
    listByActor.mockReset();
    deleteById.mockReset().mockResolvedValue(undefined);
    (await import("../../shared/fcm-auth")).resetAccessTokenCache();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sem credencial o canal está desligado e nada é enviado", async () => {
    vi.stubEnv("FCM_SERVICE_ACCOUNT_JSON", "");
    const { sendNativePushToActor, isNativePushEnabled } = await import("./service");
    expect(isNativePushEnabled()).toBe(false);
    expect(await sendNativePushToActor("u", { title: "t", body: "b" })).toEqual({ success: true, data: { sent: 0, pruned: 0 } });
    expect(listByActor).not.toHaveBeenCalled();
  });

  it("envia mensagem data-only de prioridade alta para cada aparelho", async () => {
    listByActor.mockResolvedValue([{ id: "a", token: "t1" }, { id: "b", token: "t2" }]);
    const f = fcmFetch(() => ({ status: 200 }));
    const { sendNativePushToActor } = await import("./service");
    const r = await sendNativePushToActor("u", { title: "Oi", body: "corpo", url: "/x", source: "colabora" }, f);
    expect(r).toEqual({ success: true, data: { sent: 2, pruned: 0 } });
    const chamadas = (f as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).includes("fcm.googleapis.com"));
    expect(chamadas).toHaveLength(2);
    expect(String(chamadas[0][0])).toContain("/projects/proj-x/messages:send");
    const body = JSON.parse(String((chamadas[0][1] as RequestInit).body));
    expect(body.message.data).toEqual({ title: "Oi", body: "corpo", url: "/x", source: "colabora" });
    expect(body.message.notification).toBeUndefined();
    expect(body.message.android.priority).toBe("HIGH");
  });

  it("apaga token morto (404) e mantém os vivos; erro 500 não apaga", async () => {
    listByActor.mockResolvedValue([{ id: "viva", token: "ok" }, { id: "morta", token: "gone" }, { id: "instavel", token: "flaky" }]);
    const f = fcmFetch((t) => (t === "gone" ? { status: 404, body: '{"error":{"status":"NOT_FOUND"}}' } : t === "flaky" ? { status: 500 } : { status: 200 }));
    const { sendNativePushToActor } = await import("./service");
    const r = await sendNativePushToActor("u", { title: "t", body: "b" }, f);
    expect(r).toEqual({ success: true, data: { sent: 1, pruned: 1 } });
    expect(deleteById).toHaveBeenCalledWith(["morta"]);
  });
});
