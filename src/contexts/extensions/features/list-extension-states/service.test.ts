import { beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateCacheByPrefix } from "../../../../infrastructure/cache/memory-cache";

const findExtensionStatesByKind = vi.fn();

vi.mock("./store", () => ({
  findExtensionStatesByKind: (...args: unknown[]) => findExtensionStatesByKind(...args),
}));

describe("listExtensionStates", () => {
  beforeEach(() => {
    findExtensionStatesByKind.mockReset();
    invalidateCacheByPrefix("extensions:states:");
  });

  it("guarda o estado em memória e volta ao banco depois do gatilho de quem grava", async () => {
    findExtensionStatesByKind.mockResolvedValue([]);
    const { listExtensionStates } = await import("./service");
    const { invalidateExtensionStatesCache } = await import("../../cache");

    await listExtensionStates({ kind: "plugin" });
    await listExtensionStates({ kind: "plugin" });
    expect(findExtensionStatesByKind).toHaveBeenCalledTimes(1);

    await invalidateExtensionStatesCache();
    await listExtensionStates({ kind: "plugin" });
    expect(findExtensionStatesByKind).toHaveBeenCalledTimes(2);
  });

  it("maps the rows to a key -> { installed, enabled } record", async () => {
    const installedAt = new Date("2026-01-01T00:00:00Z");
    findExtensionStatesByKind.mockResolvedValue([
      { key: "birthdays", enabled: false, installedAt },
      { key: "academy", enabled: true, installedAt },
      { key: "broadcast", enabled: true, installedAt: null },
    ]);

    const { listExtensionStates } = await import("./service");
    const result = await listExtensionStates({ kind: "plugin" });

    expect(result).toEqual({
      success: true,
      data: {
        birthdays: { installed: true, enabled: false },
        academy: { installed: true, enabled: true },
        broadcast: { installed: false, enabled: true },
      },
    });
  });

  it("guarda plugin e tema separados", async () => {
    findExtensionStatesByKind.mockResolvedValue([]);

    const { listExtensionStates } = await import("./service");
    await listExtensionStates({ kind: "plugin" });
    await listExtensionStates({ kind: "theme" });

    expect(findExtensionStatesByKind).toHaveBeenNthCalledWith(1, "plugin");
    expect(findExtensionStatesByKind).toHaveBeenNthCalledWith(2, "theme");
  });
});
