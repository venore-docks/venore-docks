import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { rememberPageCacheability } from "./platform/page-cache/page-cache";
import { proxy } from "./proxy";

describe("proxy — cache de página para anônimo (platform/page-cache)", () => {
  it("marca a resposta de um caminho que a página registrou como guardável", () => {
    process.env.VENORE_PAGE_CACHE_SECONDS = "30";
    try {
      rememberPageCacheability("/noticias", true);
      const anonymous = proxy(new NextRequest("https://site.test/noticias"));
      expect(anonymous.headers.get("x-accel-expires")).toBe("30");
      expect(anonymous.headers.get("x-accel-buffering")).toBe("yes");

      const withSession = proxy(new NextRequest("https://site.test/noticias", { headers: { cookie: "authjs.session-token=abc" } }));
      expect(withSession.headers.get("x-accel-expires")).toBeNull();
    } finally {
      delete process.env.VENORE_PAGE_CACHE_SECONDS;
    }
  });
});

describe("proxy — headers x-venore-theme-* (spec §6)", () => {
  it("não repassa ao app nenhum x-venore-theme-* que veio do cliente", () => {
    const request = new NextRequest("https://site.test/rh", {
      headers: { "x-venore-theme-override": "safe-mode", "x-venore-theme-key": "aurora", accept: "text/html" },
    });
    const response = proxy(request);
    const forwarded = (response.headers.get("x-middleware-override-headers") ?? "").split(",");
    expect(forwarded).not.toContain("x-venore-theme-override");
    expect(forwarded).not.toContain("x-venore-theme-key");
    expect(response.headers.get("x-middleware-request-x-venore-theme-override")).toBeNull();
    expect(forwarded).toContain("x-breadcrumb-pathname");
  });
});

describe("proxy — instalação de app dentro do escopo (?instalar=<key>)", () => {
  it("reescreve <escopo>?instalar=<key> para /instalar/<key> e grava o caminho real", () => {
    const response = proxy(new NextRequest("https://site.test/ext/colabora/app?instalar=colabora.app"));
    expect(response.headers.get("x-middleware-rewrite")).toBe("https://site.test/instalar/colabora.app");
    expect(response.headers.get("x-middleware-request-x-venore-install-path")).toBe("/ext/colabora/app");
    expect(response.headers.get("content-security-policy") ?? response.headers.get("content-security-policy-report-only")).toBeTruthy();
  });

  it("nunca marca a página de instalação para o cache de página", () => {
    process.env.VENORE_PAGE_CACHE_SECONDS = "30";
    try {
      rememberPageCacheability("/ext/colabora/app", true);
      const response = proxy(new NextRequest("https://site.test/ext/colabora/app?instalar=colabora.app"));
      expect(response.headers.get("x-accel-expires")).toBeNull();
    } finally {
      delete process.env.VENORE_PAGE_CACHE_SECONDS;
    }
  });

  it("sem ?instalar não reescreve e descarta o header de caminho vindo do cliente", () => {
    const response = proxy(new NextRequest("https://site.test/instalar/colabora.app", { headers: { "x-venore-install-path": "/ext/colabora/app" } }));
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-venore-install-path")).toBeNull();
  });
});
