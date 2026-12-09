"use server";

import { revalidatePath } from "next/cache";
import { authorizeActor } from "@/contexts/rbac";
import { setSetting } from "@/contexts/settings";
import { MAX_APK_BYTES, formatApkSize } from "@/platform/installable-apps/apk-policy";
import { removeApkFile, storeApkFile } from "@/platform/installable-apps/apk-storage";
import {
  INSTALLABLE_APPS_SETTING_KEY,
  withAppApk,
  withAppOverride,
  withCustomApp,
  withoutCustomApp,
} from "@/platform/installable-apps/apps-policy";
import { readInstallableApps, readInstallableAppsSetting } from "@/platform/installable-apps/read-apps";
import type { InstallableAppsSetting } from "@/platform/installable-apps/types";

// Apps instaláveis (setting platform.installable_apps). settings.manage é checado aqui e por setSetting.
export type InstallableAppActionState = { error: string | null };

async function save(setting: InstallableAppsSetting): Promise<InstallableAppActionState> {
  const result = await setSetting({ key: INSTALLABLE_APPS_SETTING_KEY, value: setting });
  if (!result.success) return { error: result.error.message };
  // Manifest e convite saem do layout raiz: toda página precisa revalidar.
  revalidatePath("/", "layout");
  return { error: null };
}

export async function saveInstallableAppAction(_prev: InstallableAppActionState, formData: FormData): Promise<InstallableAppActionState> {
  const authz = await authorizeActor("settings.manage");
  if (!authz.authorized) return { error: authz.error.message };

  const key = String(formData.get("key") ?? "");
  const apps = await readInstallableApps();
  if (!apps.some((app) => app.key === key)) return { error: "App não encontrado (o plugin pode ter sido desativado)." };

  const setting = await readInstallableAppsSetting();
  return save(
    withAppOverride(setting, key, {
      enabled: formData.get("enabled") === "on",
      name: String(formData.get("name") ?? ""),
      shortName: String(formData.get("shortName") ?? ""),
      iconMediaId: String(formData.get("iconMediaId") ?? ""),
    }),
  );
}

// APK Android do app (casca nativa). Pacote e versão saem do próprio arquivo; o anterior sai do storage depois que
// o novo já está gravado no setting.
export async function uploadAppApkAction(_prev: InstallableAppActionState, formData: FormData): Promise<InstallableAppActionState> {
  const authz = await authorizeActor("settings.manage");
  if (!authz.authorized) return { error: authz.error.message };

  const key = String(formData.get("key") ?? "");
  const apps = await readInstallableApps();
  if (!apps.some((app) => app.key === key)) return { error: "App não encontrado (o plugin pode ter sido desativado)." };
  const file = formData.get("apk");
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha o arquivo .apk." };
  if (file.size > MAX_APK_BYTES) return { error: `O APK passa de ${formatApkSize(MAX_APK_BYTES)}.` };

  const setting = await readInstallableAppsSetting();
  const current = setting.apps[key]?.apk ?? null;
  const stored = await storeApkFile(key, current, Buffer.from(await file.arrayBuffer()));
  if (!stored.ok) return { error: stored.error };

  const saved = await save(withAppApk(setting, key, stored.apk));
  if (saved.error) {
    if (stored.apk.storageKey !== current?.storageKey) await removeApkFile(stored.apk);
    return saved;
  }
  if (current && current.storageKey !== stored.apk.storageKey) await removeApkFile(current);
  return saved;
}

export async function removeAppApkAction(_prev: InstallableAppActionState, formData: FormData): Promise<InstallableAppActionState> {
  const authz = await authorizeActor("settings.manage");
  if (!authz.authorized) return { error: authz.error.message };

  const key = String(formData.get("key") ?? "");
  const setting = await readInstallableAppsSetting();
  const current = setting.apps[key]?.apk;
  if (!current) return { error: null };
  const saved = await save(withAppApk(setting, key, null));
  if (!saved.error) await removeApkFile(current);
  return saved;
}

export async function addCustomAppAction(_prev: InstallableAppActionState, formData: FormData): Promise<InstallableAppActionState> {
  const authz = await authorizeActor("settings.manage");
  if (!authz.authorized) return { error: authz.error.message };

  const setting = await readInstallableAppsSetting();
  const result = withCustomApp(setting, { label: String(formData.get("label") ?? ""), path: String(formData.get("path") ?? "") });
  if (!result.ok) return { error: result.error };
  return save(result.setting);
}

export async function removeCustomAppAction(_prev: InstallableAppActionState, formData: FormData): Promise<InstallableAppActionState> {
  const authz = await authorizeActor("settings.manage");
  if (!authz.authorized) return { error: authz.error.message };

  const key = String(formData.get("key") ?? "");
  const setting = await readInstallableAppsSetting();
  if (!setting.custom.some((app) => app.key === key)) return { error: "Só apps cadastrados à mão podem ser removidos." };
  const apk = setting.apps[key]?.apk;
  const saved = await save(withoutCustomApp(setting, key));
  if (!saved.error && apk) await removeApkFile(apk);
  return saved;
}
