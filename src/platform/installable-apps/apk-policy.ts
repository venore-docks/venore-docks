import { INSTALLABLE_APPS_STORAGE_PREFIX } from "@/infrastructure/storage/reserved-prefixes";
import type { ApkManifestInfo } from "./apk-manifest";
import type { InstallableAppApk } from "./types";

// Regras puras do APK Android de um app instalável (testadas em apk-policy.test.ts). O APK é a forma principal de
// instalar no Android (/instalar/<key>); o PWA continua como alternativa. Quem grava/lê o arquivo é apk-storage.ts.
export const APK_CONTENT_TYPE = "application/vnd.android.package-archive";
// Folga sobre o limite de corpo das server actions (next.config, 10 MB). A casca nativa tem dezenas de KB: o
// conteúdo do app vem do site.
export const MAX_APK_BYTES = 8 * 1024 * 1024;

const PACKAGE_NAME = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const SHA256 = /^[0-9a-f]{64}$/;
const MAX_VERSION_NAME = 40;

// Forma inesperada = sem APK (o app segue só como PWA).
export function parseApk(value: unknown): InstallableAppApk | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const { storageKey, packageName, versionCode, versionName, size, sha256, uploadedAt } = record;
  if (typeof storageKey !== "string" || !storageKey.startsWith(INSTALLABLE_APPS_STORAGE_PREFIX)) return null;
  if (typeof packageName !== "string" || !PACKAGE_NAME.test(packageName)) return null;
  if (typeof versionCode !== "number" || !Number.isInteger(versionCode) || versionCode <= 0) return null;
  if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) return null;
  if (typeof sha256 !== "string" || !SHA256.test(sha256)) return null;
  if (typeof uploadedAt !== "string" || Number.isNaN(Date.parse(uploadedAt))) return null;
  return {
    storageKey,
    packageName,
    versionCode,
    versionName: typeof versionName === "string" ? versionName.trim().slice(0, MAX_VERSION_NAME) : "",
    size,
    sha256,
    uploadedAt,
  };
}

// Onde o arquivo fica no storage: uma key por versão (nunca sobrescreve a que está sendo baixada).
export function apkStorageKey(appKey: string, versionCode: number): string {
  const safe = appKey.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[.-]+/, "") || "app";
  return `${INSTALLABLE_APPS_STORAGE_PREFIX}${safe}/${versionCode}.apk`;
}

// APK novo aceito para o app? O Android só atualiza um app instalado com o MESMO pacote e versionCode MAIOR;
// outro pacote viraria um segundo app no celular. Para trocar de pacote, remova o APK atual antes.
export function checkApkUpload(current: InstallableAppApk | null, next: ApkManifestInfo): string | null {
  if (!current) return null;
  if (next.packageName !== current.packageName) {
    return `Este APK é de outro app (${next.packageName}); o atual é ${current.packageName}. Remova o APK atual antes de enviar outro app.`;
  }
  if (next.versionCode <= current.versionCode) {
    return `A versão do APK (${next.versionCode}) precisa ser maior que a atual (${current.versionCode}), senão o Android não atualiza.`;
  }
  return null;
}

export function apkDownloadPath(appKey: string): string {
  return `/api/apps/${encodeURIComponent(appKey)}/apk`;
}

// Nome do arquivo baixado: "Colabora-FEM-v1.2.0.apk".
export function apkDownloadFilename(appName: string, apk: Pick<InstallableAppApk, "versionName" | "versionCode">): string {
  const base =
    appName
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "app";
  const version = apk.versionName.replace(/[^A-Za-z0-9.]+/g, "") || String(apk.versionCode);
  return `${base}-v${version}.apk`;
}

// Resposta de GET /api/native/apps/<key>/latest: a casca (e o fem-mdm) compara versionCode com o instalado e baixa
// de `url`, conferindo o sha256.
export type NativeLatestApk = { packageName: string; versionCode: number; versionName: string; url: string; sha256: string; size: number };

export function nativeLatestPayload(appKey: string, apk: InstallableAppApk, origin: string): NativeLatestApk {
  return {
    packageName: apk.packageName,
    versionCode: apk.versionCode,
    versionName: apk.versionName,
    url: new URL(apkDownloadPath(appKey), origin).toString(),
    sha256: apk.sha256,
    size: apk.size,
  };
}

export function formatApkSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
