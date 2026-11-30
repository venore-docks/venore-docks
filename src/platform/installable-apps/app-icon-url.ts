import { appIconUrl, resolveAppIconSource } from "./app-manifest";
import { iconVersion } from "./icon-source";
import { readInstallableApp } from "./read-apps";

// URL (relativa ao site) do ícone PNG de um app instalável LIGADO, no tamanho pedido. Serve para o `icon` de uma
// notificação push do app (ex.: "colabora.app"). App inexistente ou desligado = null (quem chama usa o padrão).
export async function installableAppIconUrl(key: string, size: 180 | 192 | 512 = 192): Promise<string | null> {
  const app = await readInstallableApp(key);
  if (!app || !app.enabled) return null;
  return appIconUrl(app.key, size, { version: iconVersion(await resolveAppIconSource(app)) });
}
