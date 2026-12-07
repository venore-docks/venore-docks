import { describe, expect, it, vi } from "vitest";

vi.mock("@/contexts/media", () => ({ getMediaAssetUrls: vi.fn() }));
vi.mock("@/platform/brand/get-brand-config", () => ({ getBrandConfig: vi.fn() }));
vi.mock("@/platform/theme-rendering/document-model", () => ({ resolveDocumentModel: vi.fn() }));

import { composeAppManifest } from "./app-manifest";
import { installEntryUrl, resolveInstallableApps, siteAppCandidate } from "./apps-policy";

const [site] = resolveInstallableApps([siteAppCandidate()], { apps: { site: { enabled: true } }, custom: [] }, "FEM");

describe("composeAppManifest", () => {
  it("monta nome, id, escopo, cores e icones do app", () => {
    const manifest = composeAppManifest({ app: site, background: "#112233", locale: "pt-BR", dir: "ltr", iconVersion: "v1" });
    expect(manifest).toMatchObject({
      name: "FEM",
      short_name: "FEM",
      id: "/",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#112233",
      lang: "pt-BR",
    });
    expect(manifest.icons?.map((icon) => icon.src)).toEqual([
      "/api/apps/site/icon?size=192&v=v1&bg=%23112233",
      "/api/apps/site/icon?size=512&v=v1&bg=%23112233",
      "/api/apps/site/icon?size=512&v=v1&maskable=1&bg=%23112233",
    ]);
    expect(manifest.shortcuts).toBeUndefined();
  });
  it("app de plugin tem id E escopo próprios (não os do site), e orientação livre", () => {
    const colabora = {
      ...site,
      key: "colabora.app",
      startUrl: "/ext/colabora/app?origem=pwa",
      paths: ["/ext/colabora/app"],
    };
    const app = composeAppManifest({ app: colabora, background: null, locale: "pt-BR", dir: "ltr", iconVersion: "v1" });
    const portal = composeAppManifest({ app: site, background: null, locale: "pt-BR", dir: "ltr", iconVersion: "v1" });
    expect(app).toMatchObject({ id: "/ext/colabora/app", scope: "/ext/colabora/app", orientation: "any" });
    expect(portal).toMatchObject({ id: "/", scope: "/", orientation: "any" });
    // A página inicial (com query) fica dentro do escopo.
    expect(String(app.start_url).startsWith(String(app.scope))).toBe(true);
    // Declara a si mesmo como app relacionado: a página de instalação detecta o app já instalado e oferece atualizar.
    expect(app.related_applications).toEqual([{ platform: "webapp", url: "/api/apps/colabora.app/manifest" }]);
    // A entrada de instalação fica no escopo do manifest (o Android só instala de dentro dele).
    expect(installEntryUrl(colabora)).toBe("/ext/colabora/app?instalar=colabora.app");
    expect(installEntryUrl(colabora).startsWith(String(app.scope))).toBe(true);
  });
  it("inclui atalhos e omite cor sem fundo", () => {
    const app = { ...site, shortcuts: [{ name: "Novo", url: "/novo" }] };
    const manifest = composeAppManifest({ app, background: null, locale: "pt-BR", dir: "ltr", iconVersion: "v1" });
    expect(manifest.background_color).toBeUndefined();
    expect(manifest.shortcuts?.[0]).toMatchObject({ name: "Novo", short_name: "Novo", url: "/novo" });
  });
});
