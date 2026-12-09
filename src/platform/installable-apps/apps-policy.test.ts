import { describe, expect, it } from "vitest";
import {
  customAppCandidate,
  findAppForPath,
  manifestIdFor,
  manifestScopeFor,
  normalizeAppPath,
  parseInstallableAppsSetting,
  resolveInstallableApps,
  siteAppCandidate,
  withAppApk,
  withAppOverride,
  withCustomApp,
  withoutCustomApp,
} from "./apps-policy";
import type { InstallableAppCandidate } from "./types";

const colabora: InstallableAppCandidate = {
  key: "colabora.app",
  source: "plugin",
  label: "Colabora",
  description: "Chamados",
  startUrl: "/ext/colabora/app?origem=pwa",
  paths: ["/ext/colabora/app"],
  shortcuts: [{ name: "Abrir chamado", url: "/ext/colabora/app/novo" }],
  categories: [],
  defaultEnabled: true,
  defaultName: "Colabora FEM",
};
const empty = parseInstallableAppsSetting(null);

describe("resolveInstallableApps", () => {
  it("site desligado por padrao; plugin segue o proprio padrao e nome", () => {
    const [site, app] = resolveInstallableApps([siteAppCandidate(), colabora], empty, "FEM");
    expect(site).toMatchObject({ enabled: false, name: "FEM", shortName: "FEM" });
    expect(app).toMatchObject({ enabled: true, name: "Colabora FEM", shortName: "Colabora FEM", iconMediaId: null });
  });
  it("o que o admin grava vence o padrao", () => {
    const setting = withAppOverride(empty, "colabora.app", { enabled: false, name: "Chamados", shortName: "Chamados", iconMediaId: "m1" });
    const [, app] = resolveInstallableApps([siteAppCandidate(), colabora], setting, "FEM");
    expect(app).toMatchObject({ enabled: false, name: "Chamados", iconMediaId: "m1" });
  });
  it("sem nome padrao, usa rotulo · site", () => {
    const [app] = resolveInstallableApps([{ ...colabora, defaultName: null }], empty, "FEM");
    expect(app).toMatchObject({ name: "Colabora · FEM", shortName: "Colabora" });
  });
});

describe("APK do app", () => {
  const apk = {
    storageKey: "installable-apps/colabora.app/3.apk",
    packageName: "br.edu.fem.colabora",
    versionCode: 3,
    versionName: "1.2.0",
    size: 48_000,
    sha256: "b".repeat(64),
    uploadedAt: "2026-12-01T10:00:00.000Z",
  };

  it("sem APK gravado, o app resolve com apk null", () => {
    const [, app] = resolveInstallableApps([siteAppCandidate(), colabora], empty, "FEM");
    expect(app.apk).toBeNull();
  });

  it("withAppApk grava e remove só o APK; salvar o formulário do app mantém o APK", () => {
    const withApk = withAppApk(empty, "colabora.app", apk);
    const edited = withAppOverride(withApk, "colabora.app", { enabled: true, name: "Chamados" });
    const reparsed = parseInstallableAppsSetting(JSON.parse(JSON.stringify(edited)));
    const [, app] = resolveInstallableApps([siteAppCandidate(), colabora], reparsed, "FEM");
    expect(app).toMatchObject({ name: "Chamados", apk });

    const removed = withAppApk(reparsed, "colabora.app", null);
    expect(removed.apps["colabora.app"]).toMatchObject({ name: "Chamados" });
    expect(removed.apps["colabora.app"]?.apk).toBeUndefined();
  });

  it("APK inválido no setting é ignorado", () => {
    const setting = parseInstallableAppsSetting({ apps: { "colabora.app": { apk: { ...apk, sha256: "nope" } } } });
    expect(setting.apps["colabora.app"]?.apk).toBeUndefined();
  });
});

describe("findAppForPath", () => {
  const apps = resolveInstallableApps(
    [siteAppCandidate(), colabora],
    withAppOverride(empty, "site", { enabled: true }),
    "FEM",
  );
  it("prefixo mais longo vence o site inteiro", () => {
    expect(findAppForPath(apps, "/ext/colabora/app/novo")?.key).toBe("colabora.app");
    expect(findAppForPath(apps, "/ext/colabora/application")?.key).toBe("site");
    expect(findAppForPath(apps, "/")?.key).toBe("site");
  });
  it("app desligado nao conta", () => {
    expect(findAppForPath(apps.map((app) => ({ ...app, enabled: app.key !== "site" })), "/academy")).toBeNull();
  });
});

describe("caminhos e apps cadastrados", () => {
  it("normaliza e recusa areas tecnicas", () => {
    expect(normalizeAppPath(" /academy/ ")).toBe("/academy");
    for (const bad of ["academy", "/", "//x", "/admin", "/admin/x", "/api/x", "/login", "/a?b=1", "/a b"]) expect(normalizeAppPath(bad)).toBeNull();
    expect(normalizeAppPath("/administracao")).toBe("/administracao");
  });
  it("adiciona, impede duplicado e remove", () => {
    const added = withCustomApp(empty, { label: "Cursos", path: "/academy" });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.key).toBe("custom.academy");
    expect(added.setting.apps[added.key]).toEqual({ enabled: true, name: "Cursos" });
    expect(withCustomApp(added.setting, { label: "x", path: "/academy/" })).toMatchObject({ ok: false });
    const removed = withoutCustomApp(added.setting, added.key);
    expect(removed).toEqual(empty);
  });
  it("sobrevive a ida e volta pelo setting", () => {
    const added = withCustomApp(empty, { label: "Cursos", path: "/academy" });
    if (!added.ok) throw new Error("falhou");
    const parsed = parseInstallableAppsSetting(JSON.parse(JSON.stringify(added.setting)));
    expect(parsed).toEqual(added.setting);
    expect(customAppCandidate(parsed.custom[0])).toMatchObject({ startUrl: "/academy", paths: ["/academy"], source: "custom" });
  });
  it("setting malformado vira vazio", () => {
    expect(parseInstallableAppsSetting({ apps: "x", custom: [{ path: "/admin" }, 3] })).toEqual(empty);
  });
});

it("id do manifest e a pagina inicial sem query", () => {
  expect(manifestIdFor("/ext/colabora/app?origem=pwa")).toBe("/ext/colabora/app");
  expect(manifestIdFor("/")).toBe("/");
  // Escopo: o caminho do app (mais longo) que contém a página inicial; nenhum = "/".
  expect(manifestScopeFor({ startUrl: "/ext/colabora/app?origem=pwa", paths: ["/ext/colabora/app"] })).toBe("/ext/colabora/app");
  expect(manifestScopeFor({ startUrl: "/academy/cursos", paths: ["/academy", "/academy/cursos"] })).toBe("/academy/cursos");
  expect(manifestScopeFor({ startUrl: "/", paths: ["/"] })).toBe("/");
  expect(manifestScopeFor({ startUrl: "/outra", paths: ["/academy"] })).toBe("/");
});
