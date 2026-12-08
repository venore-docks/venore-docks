import { beforeEach, describe, expect, it, vi } from "vitest";

const remote = new Map<string, number>();
const readCacheVersions = vi.fn(async (namespaces: readonly string[]) => {
  return new Map(namespaces.filter((namespace) => remote.has(namespace)).map((namespace) => [namespace, remote.get(namespace)!]));
});
const bumpCacheVersions = vi.fn(async (namespaces: readonly string[]) => {
  for (const namespace of namespaces) remote.set(namespace, (remote.get(namespace) ?? 0) + 1);
});
vi.mock("./cache-version", () => ({
  readCacheVersions: (namespaces: readonly string[]) => readCacheVersions(namespaces),
  bumpCacheVersions: (namespaces: readonly string[]) => bumpCacheVersions(namespaces),
}));

import { getCache, setCache } from "./memory-cache";
import { invalidateSharedCache, registerSharedCacheNamespaces, syncSharedCache } from "./shared-cache";

const ENTRIES = { namespace: "test.entries", prefixes: ["test:entries:"] };
const MENUS = { namespace: "test.menus", prefixes: ["test:menus:"] };

function advance(ms: number) {
  vi.setSystemTime(Date.now() + ms);
}

describe("shared-cache", () => {
  beforeEach(() => {
    delete (globalThis as { __venoreSharedCacheState?: unknown }).__venoreSharedCacheState;
    remote.clear();
    readCacheVersions.mockClear();
    bumpCacheVersions.mockClear();
    vi.useFakeTimers();
    registerSharedCacheNamespaces([ENTRIES, MENUS]);
  });

  it("drops only the namespace another instance bumped", async () => {
    await syncSharedCache();
    setCache("test:entries:a", 1, 300);
    setCache("test:menus:main", 2, 300);

    remote.set("test.entries", 1); // outra instância publicou uma entrada
    advance(6_000);
    await syncSharedCache();

    expect(getCache("test:entries:a")).toBeNull();
    expect(getCache("test:menus:main")).toBe(2);
  });

  it("checks the database at most every 5 s, with one query for every namespace", async () => {
    await syncSharedCache();
    await syncSharedCache();
    expect(readCacheVersions).toHaveBeenCalledTimes(1);
    expect(readCacheVersions).toHaveBeenCalledWith(["test.entries", "test.menus"]);

    advance(6_000);
    await syncSharedCache();
    expect(readCacheVersions).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight check between concurrent readers", async () => {
    await Promise.all([syncSharedCache(), syncSharedCache(), syncSharedCache()]);
    expect(readCacheVersions).toHaveBeenCalledTimes(1);
  });

  it("keeps a cache filled after the first check (the baseline read does not drop it)", async () => {
    remote.set("test.entries", 9);
    await syncSharedCache();
    setCache("test:entries:a", 1, 300);

    advance(6_000);
    await syncSharedCache();

    expect(getCache("test:entries:a")).toBe(1);
  });

  it("drops the cache when the version cannot be read, and again once it can", async () => {
    await syncSharedCache();
    setCache("test:entries:a", 1, 300);

    readCacheVersions.mockRejectedValueOnce(new Error("db down"));
    advance(6_000);
    await syncSharedCache();
    expect(getCache("test:entries:a")).toBeNull();

    setCache("test:entries:b", 1, 300); // preenchido sem confirmação de frescor
    advance(6_000);
    await syncSharedCache();
    expect(getCache("test:entries:b")).toBeNull();
  });

  it("invalidates locally at once and publishes every namespace in one write", async () => {
    setCache("test:entries:a", 1, 300);
    setCache("test:menus:main", 2, 300);

    await invalidateSharedCache([ENTRIES, MENUS]);

    expect(getCache("test:entries:a")).toBeNull();
    expect(getCache("test:menus:main")).toBeNull();
    expect(bumpCacheVersions).toHaveBeenCalledTimes(1);
    expect(bumpCacheVersions).toHaveBeenCalledWith(["test.entries", "test.menus"]);
  });

  it("does not throw when publishing fails (the write already happened)", async () => {
    bumpCacheVersions.mockRejectedValueOnce(new Error("db down"));
    await expect(invalidateSharedCache([ENTRIES])).resolves.toBeUndefined();
  });
});
