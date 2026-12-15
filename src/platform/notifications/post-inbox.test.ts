import { beforeEach, describe, expect, it, vi } from "vitest";

const pluginAllowed = vi.fn();
vi.mock("./notification-settings", () => ({ isPluginNotificationAllowed: (k: string) => pluginAllowed(k) }));
const pluginActive = vi.fn();
vi.mock("@/platform/plugin-engine/is-plugin-active", () => ({ isPluginActive: (k: string) => pluginActive(k) }));
const post = vi.fn();
vi.mock("@/contexts/inbox", () => ({ postInboxNotification: (...a: unknown[]) => post(...a) }));
vi.mock("./send-notification", () => ({ CORE_NOTIFICATION_SOURCE: "core" }));

import { notifyInbox } from "./post-inbox";

const base = { source: "planner", actorId: "u1", title: "T", body: "B" };

describe("notifyInbox", () => {
  beforeEach(() => {
    pluginActive.mockReset().mockResolvedValue(true);
    pluginAllowed.mockReset().mockResolvedValue(true);
    post.mockReset().mockResolvedValue({ success: true, data: { id: "n1", grouped: false } });
  });

  it("grava quando o plugin está ativo e não silenciado", async () => {
    expect(await notifyInbox(base)).toEqual({ success: true, data: { stored: true, id: "n1", grouped: false } });
    expect(post).toHaveBeenCalledWith(base);
  });

  it("descarta plugin inativo ou silenciado, sem gravar", async () => {
    pluginActive.mockResolvedValue(false);
    expect(await notifyInbox(base)).toEqual({ success: true, data: { stored: false, reason: "plugin_inactive" } });
    pluginActive.mockResolvedValue(true);
    pluginAllowed.mockResolvedValue(false);
    expect(await notifyInbox(base)).toEqual({ success: true, data: { stored: false, reason: "disabled_plugin" } });
    expect(post).not.toHaveBeenCalled();
  });

  it("o core não passa pelos gates de plugin", async () => {
    await notifyInbox({ ...base, source: "core" });
    expect(pluginActive).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalled();
  });

  it("nunca lança", async () => {
    post.mockRejectedValue(new Error("x"));
    expect((await notifyInbox(base)).success).toBe(false);
  });
});
