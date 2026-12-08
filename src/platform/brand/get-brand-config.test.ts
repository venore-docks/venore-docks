import { beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateCacheByPrefix } from "@/infrastructure/cache/memory-cache";

const settings = new Map<string, string>();
const getSetting = vi.fn(async ({ key }: { key: string }) => ({
  success: true as const,
  data: settings.has(key) ? { key, value: settings.get(key), updatedAt: new Date("2026-01-01") } : null,
}));
const syncSettingsCache = vi.fn(async () => {});

vi.mock("@/contexts/settings", () => ({
  getSetting: (input: { key: string }) => getSetting(input),
  registerDefaultSetting: vi.fn(async () => ({ success: true, data: undefined })),
  syncSettingsCache: () => syncSettingsCache(),
  SETTINGS_DERIVED_CACHE_PREFIX: "settings:derived:",
}));

const mediaAssets = new Map<string, { url: string; visibility: string }>();
const getMediaAsset = vi.fn(async ({ id }: { id: string }) => {
  const asset = mediaAssets.get(id);
  return asset ? { success: true as const, data: asset } : { success: true as const, data: null };
});

vi.mock("@/contexts/media", () => ({
  getMediaAsset: (input: { id: string }) => getMediaAsset(input),
}));

describe("getBrandConfig", () => {
  beforeEach(() => {
    invalidateCacheByPrefix("settings:");
    settings.clear();
    mediaAssets.clear();
    getSetting.mockClear();
    getMediaAsset.mockClear();
    syncSettingsCache.mockClear();
  });

  it("keeps the brand in memory between requests and syncs settings first", async () => {
    settings.set("brand.siteName", "Liga");
    settings.set("brand.logoMediaId", "logo-1");
    mediaAssets.set("logo-1", { url: "/media/logo.svg", visibility: "public" });

    const { getBrandConfig } = await import("./get-brand-config");
    const first = await getBrandConfig("svg");
    const readsAfterFirst = getSetting.mock.calls.length;
    const second = await getBrandConfig("svg");

    expect(first).toMatchObject({ siteName: "Liga", logoUrl: "/media/logo.svg" });
    expect(second).toEqual(first);
    expect(getSetting.mock.calls.length).toBe(readsAfterFirst);
    expect(getMediaAsset).toHaveBeenCalledTimes(1);
    expect(syncSettingsCache).toHaveBeenCalledTimes(2);
  });

  it("reads again after the derived prefix is dropped (what set-setting does)", async () => {
    settings.set("brand.siteName", "Antes");
    const { getBrandConfig } = await import("./get-brand-config");
    await getBrandConfig("svg");

    settings.set("brand.siteName", "Depois");
    invalidateCacheByPrefix("settings:derived:");

    expect((await getBrandConfig("svg")).siteName).toBe("Depois");
  });

  it("does not share a result built from restricted media (it depends on who asks)", async () => {
    settings.set("brand.logoMediaId", "logo-private");
    mediaAssets.set("logo-private", { url: "/media/private.svg", visibility: "restricted" });

    const { getBrandConfig } = await import("./get-brand-config");
    await getBrandConfig("svg");
    await getBrandConfig("svg");

    expect(getMediaAsset).toHaveBeenCalledTimes(2);
  });

  it("does not share a result when the chosen media failed to resolve", async () => {
    settings.set("brand.faviconMediaId", "missing");

    const { getBrandConfig } = await import("./get-brand-config");
    const config = await getBrandConfig("png");
    await getBrandConfig("png");

    expect(config.faviconUrl).toBe("/brand/favicon.ico");
    expect(config.logoUrl).toBe("/brand/brand-logo.png");
    expect(getMediaAsset).toHaveBeenCalledTimes(2);
  });
});
