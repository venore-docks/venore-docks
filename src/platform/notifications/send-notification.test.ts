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

import { notify } from "./send-notification";

const base = { source: "academy", actorId: "u1", title: "T", body: "B" };

describe("notify", () => {
  beforeEach(() => {
    isEnabled.mockReset().mockResolvedValue(true);
    pluginActive.mockReset().mockResolvedValue(true);
    pluginAllowed.mockReset().mockResolvedValue(true);
    vapid.mockReset().mockReturnValue(true);
    push.mockReset().mockResolvedValue({ success: true, data: { sent: 2, pruned: 1 } });
  });

  it("entrega quando todos os gates passam", async () => {
    expect(await notify(base)).toEqual({ success: true, data: { delivered: true, sent: 2, pruned: 1 } });
    expect(push).toHaveBeenCalledWith("u1", expect.objectContaining({ source: "academy", title: "T" }));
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

  it("descarta sem VAPID", async () => {
    vapid.mockReturnValue(false);
    expect(await notify(base)).toEqual({ success: true, data: { delivered: false, reason: "no_vapid" } });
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
