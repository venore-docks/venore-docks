import { describe, expect, it } from "vitest";
import { decideEdgePageCache, isEdgePageCacheEnabled, needsEdgeBypassRewrite, type EdgePageCacheRequest } from "./edge-page-cache";

const anon: EdgePageCacheRequest = { method: "GET", pathname: "/noticias/festa", hasQuery: false, cookieNames: [], headerNames: ["accept"] };

describe("edge-page-cache", () => {
  it("is off unless the flag is on", () => {
    expect(isEdgePageCacheEnabled({})).toBe(false);
    expect(isEdgePageCacheEnabled({ VENORE_EDGE_PAGE_CACHE: "on" })).toBe(true);
  });

  it("caches an anonymous GET of a public page", () => {
    expect(decideEdgePageCache(anon)).toEqual({ cacheable: true });
    expect(decideEdgePageCache({ ...anon, pathname: "/" })).toEqual({ cacheable: true });
    // Cookie que não muda o HTML (analytics, Vercel) não impede.
    expect(decideEdgePageCache({ ...anon, cookieNames: ["_ga", "_vercel_jwt"] })).toEqual({ cacheable: true });
  });

  it.each([
    ["session (http)", "authjs.session-token"],
    ["session (https)", "__Secure-authjs.session-token"],
    ["theme preview", "venore-theme-preview"],
    ["nav mode", "nav-mode"],
    ["collapsed sidebar", "sidebar-collapsed"],
  ])("never caches a request with the %s cookie, and sends it to a separate cache key", (_label, cookie) => {
    const request = { ...anon, cookieNames: ["_ga", cookie] };
    expect(decideEdgePageCache(request)).toEqual({ cacheable: false, reason: "cookie" });
    expect(needsEdgeBypassRewrite(request)).toBe(true);
  });

  it.each(["/admin", "/admin/cms", "/account", "/ext/colabora/app", "/visualizar-rascunho/abc", "/login", "/busca", "/setup"])(
    "never caches the private path %s",
    (pathname) => {
      expect(decideEdgePageCache({ ...anon, pathname })).toEqual({ cacheable: false, reason: "path" });
      expect(needsEdgeBypassRewrite({ ...anon, pathname, cookieNames: ["authjs.session-token"] })).toBe(false);
    },
  );

  it("does not treat a public path that only starts like a private one as private", () => {
    expect(decideEdgePageCache({ ...anon, pathname: "/administracao" })).toEqual({ cacheable: true });
  });

  it("skips client navigations, prefetches, actions, query strings and writes", () => {
    expect(decideEdgePageCache({ ...anon, headerNames: ["RSC"] })).toEqual({ cacheable: false, reason: "rsc" });
    expect(decideEdgePageCache({ ...anon, headerNames: ["next-router-prefetch"] })).toEqual({ cacheable: false, reason: "rsc" });
    expect(decideEdgePageCache({ ...anon, headerNames: ["next-action"] })).toEqual({ cacheable: false, reason: "rsc" });
    expect(decideEdgePageCache({ ...anon, hasQuery: true })).toEqual({ cacheable: false, reason: "query" });
    expect(decideEdgePageCache({ ...anon, method: "POST" })).toEqual({ cacheable: false, reason: "method" });
    expect(needsEdgeBypassRewrite({ ...anon, method: "POST", cookieNames: ["authjs.session-token"] })).toBe(false);
  });
});
