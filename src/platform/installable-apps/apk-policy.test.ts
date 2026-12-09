import { describe, expect, it } from "vitest";
import {
  apkDownloadFilename,
  apkDownloadPath,
  apkStorageKey,
  checkApkUpload,
  formatApkSize,
  nativeLatestPayload,
  parseApk,
} from "./apk-policy";
import type { InstallableAppApk } from "./types";

const apk: InstallableAppApk = {
  storageKey: "installable-apps/colabora.app/3.apk",
  packageName: "br.edu.fem.colabora",
  versionCode: 3,
  versionName: "1.2.0",
  size: 48_000,
  sha256: "a".repeat(64),
  uploadedAt: "2026-12-01T10:00:00.000Z",
};

describe("parseApk", () => {
  it("aceita o registro válido", () => {
    expect(parseApk(apk)).toEqual(apk);
  });

  it("forma inesperada vira null (o app segue só como PWA)", () => {
    expect(parseApk(null)).toBeNull();
    expect(parseApk({ ...apk, storageKey: "media/x.apk" })).toBeNull();
    expect(parseApk({ ...apk, packageName: "colabora" })).toBeNull();
    expect(parseApk({ ...apk, versionCode: 0 })).toBeNull();
    expect(parseApk({ ...apk, versionCode: 1.5 })).toBeNull();
    expect(parseApk({ ...apk, size: 0 })).toBeNull();
    expect(parseApk({ ...apk, sha256: "xyz" })).toBeNull();
    expect(parseApk({ ...apk, uploadedAt: "ontem" })).toBeNull();
  });

  it("versionName ausente vira texto vazio e longo é cortado", () => {
    expect(parseApk({ ...apk, versionName: undefined })?.versionName).toBe("");
    expect(parseApk({ ...apk, versionName: ` ${"9".repeat(60)} ` })?.versionName).toHaveLength(40);
  });
});

describe("checkApkUpload", () => {
  it("primeiro APK do app: aceito", () => {
    expect(checkApkUpload(null, { packageName: "x.y", versionCode: 1, versionName: "" })).toBeNull();
  });

  it("mesmo pacote com versionCode maior: aceito", () => {
    expect(checkApkUpload(apk, { packageName: apk.packageName, versionCode: 4, versionName: "1.3.0" })).toBeNull();
  });

  it("outro pacote ou versionCode igual/menor: recusado", () => {
    expect(checkApkUpload(apk, { packageName: "br.edu.fem.outro", versionCode: 9, versionName: "" })).toMatch(/outro app/);
    expect(checkApkUpload(apk, { packageName: apk.packageName, versionCode: 3, versionName: "" })).toMatch(/maior/);
  });
});

describe("caminhos e nomes", () => {
  it("uma key de storage por versão, sob o prefixo reservado", () => {
    expect(apkStorageKey("colabora.app", 7)).toBe("installable-apps/colabora.app/7.apk");
    expect(apkStorageKey("../Área X", 2)).toBe("installable-apps/rea-x/2.apk");
  });

  it("download estável entre versões", () => {
    expect(apkDownloadPath("colabora.app")).toBe("/api/apps/colabora.app/apk");
  });

  it("nome do arquivo baixado", () => {
    expect(apkDownloadFilename("Colabora FEM", apk)).toBe("Colabora-FEM-v1.2.0.apk");
    expect(apkDownloadFilename("Ação", { versionName: "", versionCode: 5 })).toBe("Acao-v5.apk");
  });

  it("/latest devolve URL absoluta e o sha256", () => {
    expect(nativeLatestPayload("colabora.app", apk, "https://portal.fem.edu.br")).toEqual({
      packageName: "br.edu.fem.colabora",
      versionCode: 3,
      versionName: "1.2.0",
      url: "https://portal.fem.edu.br/api/apps/colabora.app/apk",
      sha256: apk.sha256,
      size: 48_000,
    });
  });

  it("tamanho legível", () => {
    expect(formatApkSize(48_000)).toBe("47 KB");
    expect(formatApkSize(2 * 1024 * 1024)).toBe("2,0 MB");
  });
});
