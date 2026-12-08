import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { invalidateCacheByPrefix } from "@/infrastructure/cache/memory-cache";
import { PAGE_CACHE_BYPASS_COOKIES, pageCacheSeconds, pageCacheSecondsFor, rememberPageCacheability } from "./page-cache";

const ON = { VENORE_PAGE_CACHE_SECONDS: "30" };
const request = (overrides: Partial<Parameters<typeof pageCacheSecondsFor>[0]> = {}) => ({
  method: "GET",
  pathname: "/noticias",
  search: "",
  cookieHeader: null,
  ...overrides,
});

describe("page-cache", () => {
  beforeEach(() => {
    invalidateCacheByPrefix("page-cache:");
    process.env.VENORE_PAGE_CACHE_SECONDS = "30";
  });

  it("fica desligado sem VENORE_PAGE_CACHE_SECONDS e limita o valor a 1 h", () => {
    expect(pageCacheSeconds({})).toBe(0);
    expect(pageCacheSeconds({ VENORE_PAGE_CACHE_SECONDS: "abc" })).toBe(0);
    expect(pageCacheSeconds({ VENORE_PAGE_CACHE_SECONDS: "-5" })).toBe(0);
    expect(pageCacheSeconds({ VENORE_PAGE_CACHE_SECONDS: "99999" })).toBe(3600);
  });

  it("só marca caminho que a página registrou como guardável (opt-in)", () => {
    expect(pageCacheSecondsFor(request(), ON)).toBe(0);
    rememberPageCacheability("/noticias", true);
    expect(pageCacheSecondsFor(request(), ON)).toBe(30);
    rememberPageCacheability("/noticias", false);
    expect(pageCacheSecondsFor(request(), ON)).toBe(0);
  });

  it("nunca marca pedido com sessão, cookie que muda o render, método de escrita ou payload RSC", () => {
    rememberPageCacheability("/noticias", true);
    expect(pageCacheSecondsFor(request({ cookieHeader: "_ga=1; __Secure-authjs.session-token.0=abc" }), ON)).toBe(0);
    expect(pageCacheSecondsFor(request({ cookieHeader: "nav-mode=admin" }), ON)).toBe(0);
    expect(pageCacheSecondsFor(request({ cookieHeader: "venore-theme-preview=t" }), ON)).toBe(0);
    expect(pageCacheSecondsFor(request({ method: "POST" }), ON)).toBe(0);
    expect(pageCacheSecondsFor(request({ search: "?_rsc=1x2y" }), ON)).toBe(0);
    // Cookie que não muda o render (analytics) não impede.
    expect(pageCacheSecondsFor(request({ cookieHeader: "_ga=1" }), ON)).toBe(30);
  });

  it("não registra decisão com o cache desligado", () => {
    delete process.env.VENORE_PAGE_CACHE_SECONDS;
    rememberPageCacheability("/noticias", true);
    expect(pageCacheSecondsFor(request(), ON)).toBe(0);
  });

  it("o nginx desvia os mesmos cookies que o app (deploy/page-cache/default.conf.template)", () => {
    const conf = readFileSync(path.resolve(process.cwd(), "deploy/page-cache/default.conf.template"), "utf8");
    const cookieMap = conf.slice(conf.indexOf("map $http_cookie"), conf.indexOf("}", conf.indexOf("map $http_cookie")));
    for (const cookie of PAGE_CACHE_BYPASS_COOKIES) {
      const name = cookie.replace(/^__Secure-/, "").replace(/\./g, "\\.");
      expect(cookieMap, cookie).toContain(name);
    }
  });
});
