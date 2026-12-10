import { beforeEach, describe, expect, it, vi } from "vitest";

const upsertDevice = vi.fn();
vi.mock("../../shared/store", () => ({ upsertDevice: (...a: unknown[]) => upsertDevice(...a) }));

import { registerDevice } from "./service";

const TOKEN = "fXyz_123:APA91b" + "a".repeat(100);

describe("registerDevice", () => {
  beforeEach(() => upsertDevice.mockReset().mockResolvedValue({ id: "d1" }));

  it("grava o token com app e versão", async () => {
    expect(await registerDevice("u1", { token: TOKEN, appId: "br.edu.fem.colabora", appVersion: "0.1.2" })).toEqual({ success: true, data: { id: "d1" } });
    expect(upsertDevice).toHaveBeenCalledWith({ actorId: "u1", token: TOKEN, appId: "br.edu.fem.colabora", appVersion: "0.1.2" });
  });

  it("recusa token em formato inválido e ignora appId inválido", async () => {
    expect(await registerDevice("u1", { token: "curto" })).toMatchObject({ success: false, error: { code: "native-push.invalid_token" } });
    expect(await registerDevice("u1", { token: "x y ".repeat(10) })).toMatchObject({ success: false });
    await registerDevice("u1", { token: TOKEN, appId: "<script>" });
    expect(upsertDevice).toHaveBeenCalledWith(expect.objectContaining({ appId: null }));
  });
});
