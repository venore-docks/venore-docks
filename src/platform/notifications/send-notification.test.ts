import { beforeEach, describe, expect, it, vi } from "vitest";

const isEnabled = vi.fn();
const pluginAllowed = vi.fn();
vi.mock("./notification-settings", () => ({
  isNotificationsEnabled: () => isEnabled(),
  isPluginNotificationAllowed: (k: string) => pluginAllowed(k),
}));
const pluginActive = vi.fn();
vi.mock("@/platform/plugin-engine/is-plugin-active", () => ({ isPluginActive: (k: string) => pluginActive(k) }));
const vapid = vi.fn();
const push = vi.fn();
vi.mock("@/contexts/web-push", () => ({
  isWebPushEnabled: () => vapid(),
  sendPushToActor: (...a: unknown[]) => push(...a),
}));

const nativeOn = vi.fn();
const nativePush = vi.fn();
vi.mock("@/contexts/native-push", () => ({
  isNativePushEnabled: () => nativeOn(),
  sendNativePushToActor: (...a: unknown[]) => nativePush(...a),
}));

import { notify } from "./send-notification";

const base = { source: "academy", actorId: "u1", title: "T", body: "B" };

describe("notify", () => {
  beforeEach(() => {
    isEnabled.mockReset().mockResolvedValue(true);
    pluginActive.mockReset().mockResolvedValue(true);
    pluginAllowed.mockReset().mockResolvedValue(true);
    vapid.mockReset().mockReturnValue(true);
    nativeOn.mockReset().mockReturnValue(false);
    nativePush.mockReset().mockResolvedValue({ success: true, data: { sent: 1, pruned: 0 } });
    push.mockReset().mockResolvedValue({ success: true, data: { sent: 2, pruned: 1 } });
  });

  it("entrega quando todos os gates passam", async () => {
    expect(await notify(base)).toEqual({ success: true, data: { delivered: true, sent: 2, pruned: 1 } });
    expect(push).toHaveBeenCalledWith("u1", expect.objectContaining({ source: "academy", title: "T" }), { skipAndroid: false });
  });

  it("com o app nativo entregue, o Web Push pula as inscrições Android", async () => {
    nativeOn.mockReturnValue(true);
    await notify(base);
    expect(push).toHaveBeenCalledWith("u1", expect.anything(), { skipAndroid: true });
  });

  it("sem aparelho nativo que recebeu, o Android volta a receber pelo navegador", async () => {
    nativeOn.mockReturnValue(true);
    nativePush.mockResolvedValue({ success: true, data: { sent: 0, pruned: 1 } });
    await notify(base);
    expect(push).toHaveBeenLastCalledWith("u1", expect.anything(), { skipAndroid: false });
    nativePush.mockResolvedValue({ success: false, error: { code: "x", message: "y" } });
    await notify(base);
    expect(push).toHaveBeenLastCalledWith("u1", expect.anything(), { skipAndroid: false });
  });

  it("descarta com global desligado", async () => {
    isEnabled.mockResolvedValue(false);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: false, reason: "disabled_global" } });
    expect(push).not.toHaveBeenCalled();
  });

  it("descarta plugin inativo", async () => {
    pluginActive.mockResolvedValue(false);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: false, reason: "plugin_inactive" } });
  });

  it("descarta plugin silenciado pelo admin", async () => {
    pluginAllowed.mockResolvedValue(false);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: false, reason: "disabled_plugin" } });
    expect(push).not.toHaveBeenCalled();
  });

  it("descarta sem nenhum canal (nem VAPID nem FCM)", async () => {
    vapid.mockReturnValue(false);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: false, reason: "no_channel" } });
  });

  it("entrega só pelo FCM quando não há VAPID", async () => {
    vapid.mockReturnValue(false);
    nativeOn.mockReturnValue(true);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: true, sent: 1, pruned: 0 } });
    expect(push).not.toHaveBeenCalled();
    expect(nativePush).toHaveBeenCalledWith("u1", expect.objectContaining({ title: "T", source: "academy" }));
  });

  it("soma os dois canais e um canal com erro não derruba o outro", async () => {
    nativeOn.mockReturnValue(true);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: true, sent: 3, pruned: 1 } });
    push.mockResolvedValue({ success: false, error: { code: "x", message: "y" } });
    expect(await notify(base)).toEqual({ success: true, data: { delivered: true, sent: 1, pruned: 0 } });
  });

  it("origem core pula os gates de plugin", async () => {
    pluginActive.mockResolvedValue(false);
    pluginAllowed.mockResolvedValue(false);
    const result = await notify({ ...base, source: "core" });
    expect(result).toMatchObject({ success: true, data: { delivered: true } });
    expect(pluginActive).not.toHaveBeenCalled();
  });

  it("falha de infra vira erro, nunca exceção", async () => {
    push.mockRejectedValue(new Error("boom"));
    expect(await notify(base)).toMatchObject({ success: false });
  });
});
