import { cache } from "react";
import { getSetting } from "@/contexts/settings";
import { PLUGIN_CONTRIBUTIONS } from "@/plugins/contributions";
import { getBrandConfig } from "@/platform/brand/get-brand-config";
import { getActivePluginKeys } from "@/platform/plugin-engine/get-active-plugin-keys";
import {
  customAppCandidate,
  INSTALLABLE_APPS_SETTING_KEY,
  parseInstallableAppsSetting,
  resolveInstallableApps,
  siteAppCandidate,
} from "./apps-policy";
import type { InstallableAppCandidate, InstallableAppsSetting, ResolvedInstallableApp } from "./types";

export const readInstallableAppsSetting = cache(async (): Promise<InstallableAppsSetting> => {
  const result = await getSetting({ key: INSTALLABLE_APPS_SETTING_KEY });
  return parseInstallableAppsSetting(result.success && result.data ? result.data.value : null);
});

async function safeDefaultName(load: (() => Promise<string | null>) | undefined): Promise<string | null> {
  if (!load) return null;
  try {
    return (await load())?.trim() || null;
  } catch {
    return null;
  }
}

// Candidatos dos plugins ATIVOS (contributions.ts → `installableApps`). Plugin desligado = app some, igual
// aos demais registros de contribuição.
async function pluginCandidates(): Promise<InstallableAppCandidate[]> {
  const active = await getActivePluginKeys();
  const entries = Object.entries(PLUGIN_CONTRIBUTIONS).filter(([pluginKey]) => active.has(pluginKey));
  const lists = await Promise.all(
    entries.map(async ([pluginKey, contributions]) =>
      Promise.all(
        (contributions.installableApps ?? []).map(async (app): Promise<InstallableAppCandidate> => ({
          key: `${pluginKey}.${app.key}`,
          source: "plugin",
          label: app.label,
          description: app.description ?? null,
          startUrl: app.startUrl,
          paths: app.paths.filter((path) => path.startsWith("/")),
          shortcuts: app.shortcuts ?? [],
          categories: app.categories ?? [],
          defaultEnabled: app.defaultEnabled === true,
          defaultName: await safeDefaultName(app.defaultName),
        })),
      ),
    ),
  );
  return lists.flat();
}

// Todos os apps conhecidos (ligados ou não), na ordem do admin: site, plugins, cadastrados à mão.
export const readInstallableApps = cache(async (): Promise<ResolvedInstallableApp[]> => {
  const [setting, plugins, brand] = await Promise.all([readInstallableAppsSetting(), pluginCandidates(), getBrandConfig()]);
  const candidates = [siteAppCandidate(), ...plugins, ...setting.custom.map(customAppCandidate)];
  return resolveInstallableApps(candidates, setting, brand.siteName);
});

export async function readInstallableApp(key: string): Promise<ResolvedInstallableApp | null> {
  const apps = await readInstallableApps();
  return apps.find((app) => app.key === key) ?? null;
}
