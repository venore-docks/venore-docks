import { parseApk } from "./apk-policy";
import type {
  CustomInstallableApp,
  InstallableAppApk,
  InstallableAppCandidate,
  InstallableAppOverride,
  InstallableAppsSetting,
  ResolvedInstallableApp,
} from "./types";

// Regras puras dos apps instaláveis (testadas em apps-policy.test.ts). Quem lê banco/plugins é read-apps.ts.
export const INSTALLABLE_APPS_SETTING_KEY = "platform.installable_apps";
export const SITE_APP_KEY = "site";
export const CUSTOM_APP_PREFIX = "custom.";
export const MAX_CUSTOM_APPS = 20;
const MAX_NAME = 60;
const MAX_SHORT_NAME = 30;
const MAX_PATH = 200;

// Candidato do core: o site inteiro. Desligado por padrão — o site deixou de ser instalável sozinho.
export function siteAppCandidate(): InstallableAppCandidate {
  return {
    key: SITE_APP_KEY,
    source: "core",
    label: "Site inteiro",
    description: "O portal completo, com menu e rodapé, aberto como app.",
    startUrl: "/",
    paths: ["/"],
    shortcuts: [],
    categories: [],
    defaultEnabled: false,
    defaultName: null,
  };
}

// Caminho de site aceito como app: começa com "/", sem "//", sem query/fragmento, sem áreas técnicas.
// Devolve a forma canônica (sem "/" no fim) ou null.
const TECHNICAL_PREFIXES = ["/api", "/_next", "/admin", "/login", "/setup"];
export function normalizeAppPath(raw: string): string | null {
  const path = raw.trim();
  if (!path.startsWith("/") || path.length > MAX_PATH || path.includes("//")) return null;
  if (!/^[A-Za-z0-9\-._~/%]+$/.test(path)) return null;
  const canonical = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (canonical === "/") return null; // o site inteiro já é o candidato do core
  if (TECHNICAL_PREFIXES.some((prefix) => pathBelongsTo(canonical, prefix))) return null;
  return canonical;
}

export function customAppKey(path: string): string {
  const slug = path
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${CUSTOM_APP_PREFIX}${slug || "app"}`;
}

export function pathBelongsTo(pathname: string, prefix: string): boolean {
  if (prefix === "/") return true;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim().replace(/\s+/g, " ");
  return text ? text.slice(0, max) : undefined;
}

function parseOverride(value: unknown): InstallableAppOverride | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const override: InstallableAppOverride = {};
  if (typeof record.enabled === "boolean") override.enabled = record.enabled;
  const name = cleanText(record.name, MAX_NAME);
  if (name) override.name = name;
  const shortName = cleanText(record.shortName, MAX_SHORT_NAME);
  if (shortName) override.shortName = shortName;
  if (typeof record.iconMediaId === "string" && record.iconMediaId.trim()) override.iconMediaId = record.iconMediaId.trim();
  const apk = parseApk(record.apk);
  if (apk) override.apk = apk;
  return override;
}

// Forma inesperada = nada configurado (cada app usa o próprio padrão).
export function parseInstallableAppsSetting(value: unknown): InstallableAppsSetting {
  const setting: InstallableAppsSetting = { apps: {}, custom: [] };
  if (!value || typeof value !== "object") return setting;
  const record = value as Record<string, unknown>;
  if (record.apps && typeof record.apps === "object") {
    for (const [key, raw] of Object.entries(record.apps as Record<string, unknown>)) {
      const override = parseOverride(raw);
      if (override) setting.apps[key] = override;
    }
  }
  if (Array.isArray(record.custom)) {
    const seen = new Set<string>();
    for (const raw of record.custom) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const path = typeof item.path === "string" ? normalizeAppPath(item.path) : null;
      if (!path) continue;
      const key = typeof item.key === "string" && item.key.startsWith(CUSTOM_APP_PREFIX) ? item.key : customAppKey(path);
      if (seen.has(key)) continue;
      seen.add(key);
      setting.custom.push({ key, path, label: cleanText(item.label, MAX_NAME) ?? path });
      if (setting.custom.length >= MAX_CUSTOM_APPS) break;
    }
  }
  return setting;
}

export function customAppCandidate(app: CustomInstallableApp): InstallableAppCandidate {
  return {
    key: app.key,
    source: "custom",
    label: app.label,
    description: null,
    startUrl: app.path,
    paths: [app.path],
    shortcuts: [],
    categories: [],
    defaultEnabled: false,
    defaultName: null,
  };
}

// Junta candidatos e o que o admin gravou. Nome: o do admin → o padrão do candidato → o nome do site (site
// inteiro) ou "<rótulo> · <site>".
export function resolveInstallableApps(
  candidates: InstallableAppCandidate[],
  setting: InstallableAppsSetting,
  siteName: string,
): ResolvedInstallableApp[] {
  return candidates.map((candidate) => {
    const override = setting.apps[candidate.key] ?? {};
    const fallbackName =
      candidate.defaultName?.trim() ||
      (candidate.key === SITE_APP_KEY ? siteName : siteName ? `${candidate.label} · ${siteName}` : candidate.label);
    const name = override.name ?? fallbackName.slice(0, MAX_NAME);
    return {
      ...candidate,
      enabled: override.enabled ?? candidate.defaultEnabled,
      name,
      shortName: override.shortName ?? (candidate.key === SITE_APP_KEY ? name : (candidate.defaultName?.trim() || candidate.label)).slice(0, MAX_SHORT_NAME),
      iconMediaId: override.iconMediaId ?? null,
      apk: override.apk ?? null,
    };
  });
}

// App ligado ao qual a página pertence: o de prefixo mais longo (o site inteiro, "/", só pega o que sobrar).
export function findAppForPath<T extends Pick<ResolvedInstallableApp, "enabled" | "paths">>(apps: T[], pathname: string): T | null {
  let best: { app: T; length: number } | null = null;
  for (const app of apps) {
    if (!app.enabled) continue;
    for (const prefix of app.paths) {
      if (!pathBelongsTo(pathname, prefix)) continue;
      if (!best || prefix.length > best.length) best = { app, length: prefix.length };
    }
  }
  return best?.app ?? null;
}

// `id` do manifest: a página inicial sem query. É estável e bate com o `id` que o Colabora (e o site, "/")
// já usavam, então quem instalou antes continua recebendo nome/ícone atualizados.
export function manifestIdFor(startUrl: string): string {
  const path = startUrl.split(/[?#]/)[0] || "/";
  return path;
}

// Escopo do manifest = o caminho do app que contém a página inicial (o mais longo), não "/". Com "/" em todos, o
// Chrome no Android tratava um app de plugin (ex.: Colabora, /ext/colabora/app) como página do app do site — os
// dois não ficavam instalados como apps separados. Sem barra final: "/ext/colabora/app" cobre
// "/ext/colabora/app?origem=pwa", que "/ext/colabora/app/" não cobriria. Fora do escopo (ex.: /login), o app abre a
// página com a barrinha do navegador por cima e volta à janela do app quando a navegação retorna ao escopo.
export function manifestScopeFor(app: { startUrl: string; paths: string[] }): string {
  const startPath = manifestIdFor(app.startUrl);
  const containing = app.paths.filter((path) => pathBelongsTo(startPath, path));
  if (containing.length === 0) return "/";
  return containing.reduce((longest, path) => (path.length > longest.length ? path : longest));
}

// ---- Edição (usada pelas actions de /admin/settings/apps) ----------------------------------------------

// Nome/ícone/ligado vêm do formulário; o APK não está nele, então o que já foi enviado fica.
export function withAppOverride(
  setting: InstallableAppsSetting,
  key: string,
  override: Omit<InstallableAppOverride, "apk">,
): InstallableAppsSetting {
  const clean = parseOverride({ ...override, apk: setting.apps[key]?.apk }) ?? {};
  return { ...setting, apps: { ...setting.apps, [key]: clean } };
}

// Troca (ou remove, com null) só o APK do app, mantendo o resto do que o admin gravou.
export function withAppApk(setting: InstallableAppsSetting, key: string, apk: InstallableAppApk | null): InstallableAppsSetting {
  const clean = parseOverride({ ...setting.apps[key], apk: apk ?? undefined }) ?? {};
  return { ...setting, apps: { ...setting.apps, [key]: clean } };
}

export function withCustomApp(
  setting: InstallableAppsSetting,
  input: { label: string; path: string },
): { ok: true; setting: InstallableAppsSetting; key: string } | { ok: false; error: string } {
  const path = normalizeAppPath(input.path);
  if (!path) return { ok: false, error: "Caminho inválido. Use um endereço do site, como /academy (não vale /admin, /api ou /login)." };
  if (setting.custom.length >= MAX_CUSTOM_APPS) return { ok: false, error: `Limite de ${MAX_CUSTOM_APPS} apps cadastrados.` };
  if (setting.custom.some((app) => app.path === path)) return { ok: false, error: "Esse caminho já é um app." };
  let key = customAppKey(path);
  for (let suffix = 2; setting.custom.some((app) => app.key === key); suffix += 1) key = `${customAppKey(path)}-${suffix}`;
  const label = cleanText(input.label, MAX_NAME) ?? path;
  return {
    ok: true,
    key,
    setting: {
      apps: { ...setting.apps, [key]: { enabled: true, name: label } },
      custom: [...setting.custom, { key, label, path }],
    },
  };
}

export function withoutCustomApp(setting: InstallableAppsSetting, key: string): InstallableAppsSetting {
  const apps = { ...setting.apps };
  delete apps[key];
  return { apps, custom: setting.custom.filter((app) => app.key !== key) };
}

export function manifestUrlFor(key: string): string {
  return `/api/apps/${encodeURIComponent(key)}/manifest`;
}

// ---- Página de instalação dentro do escopo -----------------------------------------------------------------
// O Chrome no Android só instala (e só dispara `beforeinstallprompt`) a partir de uma página DENTRO do escopo do
// manifest. /instalar/<key> fica fora do escopo de qualquer app de plugin, então ela redireciona para
// `<escopo>?instalar=<key>` e o proxy reescreve essa URL de volta para /instalar/<key>: o navegador continua no
// escopo do app, sem login (a página do app em si nunca é renderizada), e quem responde é a página de instalação.
export const INSTALL_QUERY_PARAM = "instalar";
// Caminho real pedido pelo navegador, gravado só pelo proxy (header vindo de fora é removido lá).
export const INSTALL_PATH_HEADER = "x-venore-install-path";

export function installPagePath(key: string): string {
  return `/instalar/${encodeURIComponent(key)}`;
}

export function installEntryUrl(app: { key: string; startUrl: string; paths: string[] }): string {
  return `${manifestScopeFor(app)}?${INSTALL_QUERY_PARAM}=${encodeURIComponent(app.key)}`;
}
