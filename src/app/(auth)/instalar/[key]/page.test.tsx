import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

// /instalar/<key>: página pública de instalação de QUALQUER app instalável (core, plugin ou cadastrado no admin).
// Publica o manifest do app da URL; app desligado ou inexistente vira 404.
const apps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
// Caminho real que o proxy grava quando a página é servida em `<escopo>?instalar=<key>`; null = acesso direto.
const request = vi.hoisted(() => ({ installPath: null as string | null, userAgent: "" }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      ...(request.installPath ? { "x-venore-install-path": request.installPath } : {}),
      ...(request.userAgent ? { "user-agent": request.userAgent } : {}),
    }),
}));

const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const APK = {
  storageKey: "installable-apps/novels.app/3.apk",
  packageName: "br.edu.fem.novels",
  versionCode: 3,
  versionName: "1.2.0",
  size: 2 * 1024 * 1024,
  sha256: "a".repeat(64),
  uploadedAt: "2026-12-01T10:00:00.000Z",
};
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/platform/installable-apps/read-apps", () => ({
  readInstallableApp: vi.fn(async (key: string) => (apps.current && apps.current.key === key ? apps.current : null)),
}));
vi.mock("@/platform/installable-apps/app-manifest", () => ({
  resolveAppIconSource: async () => "/favicon.ico",
  appIconUrl: (key: string, size: number) => `/api/apps/${encodeURIComponent(key)}/icon?size=${size}`,
}));

const { default: InstallAppPage, generateMetadata } = await import("./page");
const { readInstallableApp } = await import("@/platform/installable-apps/read-apps");

const params = (key: string) => ({ params: Promise.resolve({ key }) });

function app(overrides: Record<string, unknown> = {}) {
  return {
    key: "novels.app",
    name: "Novels",
    shortName: "Novels",
    description: "Leia os livros da escola.",
    startUrl: "/novels",
    paths: ["/novels"],
    enabled: true,
    ...overrides,
  };
}

describe("/instalar/[key]", () => {
  beforeEach(() => {
    apps.current = null;
    request.installPath = "/novels";
    request.userAgent = "";
    vi.mocked(readInstallableApp).mockClear();
  });

  it("Android com APK publicado: o botão principal baixa o APK e o navegador vira alternativa", async () => {
    apps.current = app({ apk: APK });
    request.userAgent = ANDROID_UA;
    const html = renderToString(await InstallAppPage(params("novels.app")));
    expect(html).toContain('href="/api/apps/novels.app/apk"');
    expect(html).toContain("Baixar o app · <!-- -->v1.2.0");
    expect(html).toContain("2,0 MB");
    expect(html).toContain("Instalar pelo navegador");
  });

  it("fora do Android, com APK: instala pelo navegador e oferece o APK num link", async () => {
    apps.current = app({ apk: APK });
    const html = renderToString(await InstallAppPage(params("novels.app")));
    expect(html).not.toContain("Baixar o app · ");
    expect(html).toContain("Baixar o app para Android");
  });

  it("sem APK, o Android segue só com a instalação pelo navegador", async () => {
    apps.current = app({ apk: null });
    request.userAgent = ANDROID_UA;
    const html = renderToString(await InstallAppPage(params("novels.app")));
    expect(html).not.toContain("/apk");
  });

  it("acesso direto (fora do escopo do app): vai para <escopo>?instalar=<key>", async () => {
    apps.current = app();
    request.installPath = null;
    await expect(InstallAppPage(params("novels.app"))).rejects.toThrow("NEXT_REDIRECT /novels?instalar=novels.app");
  });

  it("servida pelo proxy dentro do escopo: renderiza sem redirecionar", async () => {
    apps.current = app({ startUrl: "/ext/colabora/app?origem=pwa", paths: ["/ext/colabora/app"], key: "colabora.app" });
    request.installPath = "/ext/colabora/app";
    const html = renderToString(await InstallAppPage(params("colabora.app")));
    expect(html).toContain("Novels");
  });

  it("app com escopo \"/\" (o site): instala da própria /instalar/<key>", async () => {
    apps.current = app({ key: "site", startUrl: "/", paths: ["/"] });
    request.installPath = null;
    const html = renderToString(await InstallAppPage(params("site")));
    expect(html).toContain('href="/"');
  });

  it("publica o manifest e o ícone do app da URL, sem indexar", async () => {
    apps.current = app();
    const metadata = await generateMetadata(params("novels.app"));
    expect(metadata.manifest).toBe("/api/apps/novels.app/manifest");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.appleWebApp).toMatchObject({ capable: true, title: "Novels" });
    expect(metadata.title).toBe("Instalar Novels");
  });

  it("renderiza nome, descrição e o link para abrir sem instalar", async () => {
    apps.current = app();
    const html = renderToString(await InstallAppPage(params("novels.app")));
    expect(html).toContain("Novels");
    expect(html).toContain("Leia os livros da escola.");
    expect(html).toContain('href="/novels"');
  });

  it("decodifica a chave da URL", async () => {
    apps.current = app({ key: "custom.area" });
    await generateMetadata(params("custom%2Earea"));
    expect(readInstallableApp).toHaveBeenCalledWith("custom.area");
  });

  it("app desligado: 404 e nenhum manifest", async () => {
    apps.current = app({ enabled: false });
    await expect(InstallAppPage(params("novels.app"))).rejects.toThrow("NEXT_NOT_FOUND");
    const metadata = await generateMetadata(params("novels.app"));
    expect(metadata.manifest).toBeUndefined();
  });

  it("app inexistente: 404", async () => {
    await expect(InstallAppPage(params("nao-existe"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
