import "server-only";
import { storagePort } from "@/infrastructure/storage";
import { computeSha256Hex } from "@/infrastructure/storage/checksum";
import type { StoredObjectBody } from "@/infrastructure/storage/storage-port";
import { readApkManifest } from "./apk-manifest";
import { APK_CONTENT_TYPE, MAX_APK_BYTES, apkStorageKey, checkApkUpload, formatApkSize } from "./apk-policy";
import type { InstallableAppApk } from "./types";

// Arquivo do APK no storage do core, fora da biblioteca de mídia (prefixo reservado, ver
// infrastructure/storage/reserved-prefixes.ts). Quem decide se o APK vale é apk-policy.ts; quem autoriza é a action.
export type StoreApkResult = { ok: true; apk: InstallableAppApk } | { ok: false; error: string };

export async function storeApkFile(
  appKey: string,
  current: InstallableAppApk | null,
  data: Buffer,
  now: Date = new Date(),
): Promise<StoreApkResult> {
  if (data.length === 0) return { ok: false, error: "Escolha o arquivo .apk." };
  if (data.length > MAX_APK_BYTES) return { ok: false, error: `O APK passa de ${formatApkSize(MAX_APK_BYTES)}.` };
  const info = readApkManifest(data);
  if (!info) return { ok: false, error: "O arquivo não é um APK Android válido." };
  const problem = checkApkUpload(current, info);
  if (problem) return { ok: false, error: problem };

  const storageKey = apkStorageKey(appKey, info.versionCode);
  // Mesma key só reaparece se esta versão foi enviada e removida antes: regravar é seguro.
  await storagePort.store({ key: storageKey, data, contentType: APK_CONTENT_TYPE, allowOverwrite: true });
  return {
    ok: true,
    apk: { storageKey, ...info, size: data.length, sha256: computeSha256Hex(data), uploadedAt: now.toISOString() },
  };
}

// Melhor esforço: um arquivo que sobrar no storage não quebra nada (nenhum app aponta mais para ele).
export async function removeApkFile(apk: InstallableAppApk): Promise<void> {
  try {
    await storagePort.remove(apk.storageKey);
  } catch (error) {
    console.warn(`[installable-apps] não consegui remover ${apk.storageKey}:`, error);
  }
}

export function readApkFile(apk: InstallableAppApk): Promise<StoredObjectBody | null> {
  return storagePort.read(apk.storageKey);
}
