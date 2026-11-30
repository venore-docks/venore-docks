import type { MediaUsageReference } from "@/platform/media-usage/types";
import { readInstallableAppsSetting } from "./read-apps";

// Ícone escolhido para um app instalável (/admin/settings/apps) conta como uso da mídia, igual aos campos da
// identidade do site (platform/brand/find-brand-media-usage.ts).
export async function findInstallableAppMediaUsage(mediaId: string): Promise<MediaUsageReference[]> {
  const setting = await readInstallableAppsSetting();
  return Object.entries(setting.apps)
    .filter(([, override]) => override.iconMediaId === mediaId)
    .map(([key]) => ({
      consumerKey: "installable-apps",
      consumerLabel: "Apps instaláveis",
      label: `Ícone do app ${appLabel(setting, key)}`,
      href: "/admin/settings/apps",
    }));
}

function appLabel(setting: Awaited<ReturnType<typeof readInstallableAppsSetting>>, key: string): string {
  return setting.apps[key]?.name ?? setting.custom.find((app) => app.key === key)?.label ?? key;
}
