import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

// /instalar/<key>: página pública de instalação de QUALQUER app instalável (core, plugin ou cadastrado no admin).
// Publica o manifest do app da URL; app desligado ou inexistente vira 404.
const apps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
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
    enabled: true,
    ...overrides,
  };
}

describe("/instalar/[key]", () => {
  beforeEach(() => {
    apps.current = null;
    vi.mocked(readInstallableApp).mockClear();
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
