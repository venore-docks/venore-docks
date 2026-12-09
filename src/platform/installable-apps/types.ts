// Apps instaláveis (PWA) — contrato entre core, plugins e o admin (/admin/settings/apps).
//
// O site NÃO é mais um PWA por padrão. Um "app" é um recorte do site que o admin liga em /admin/settings/apps:
// o site inteiro (candidato do core), uma área que um plugin oferece (ex.: o app do Colabora em
// /ext/colabora/app) ou um caminho qualquer que o admin cadastra (ex.: /academy). Só as páginas de um app
// ligado têm `<link rel="manifest">`; fora delas o navegador não oferece instalar.

// Atalho do manifest (menu de toque longo no ícone do app). `url` é caminho do site.
export type InstallableAppShortcut = { name: string; shortName?: string; url: string };

// O que um plugin declara em `contributions.ts` (`installableApps`). Dado + um thunk opcional de padrões.
export type InstallableAppContribution = {
  // Única dentro do plugin; a chave final é `<plugin>.<key>` (ex.: "colabora.app").
  key: string;
  // Nome da área no admin (ex.: "Colabora — chamados").
  label: string;
  // Explicação curta no admin e `description` do manifest.
  description?: string;
  // Página inicial do app (pode ter query, ex.: "/ext/colabora/app?origem=pwa").
  startUrl: string;
  // Prefixos de caminho que pertencem ao app: nessas páginas o core publica o manifest DELE.
  paths: string[];
  shortcuts?: InstallableAppShortcut[];
  categories?: string[];
  // Ligado por padrão enquanto o admin não mexer nele (ex.: o Colabora, que já era instalável).
  defaultEnabled?: boolean;
  // Nome padrão vindo da configuração do próprio plugin (ex.: nome do app no wizard do Colabora).
  defaultName?: () => Promise<string | null>;
};

// Candidato resolvido (core, plugin ativo ou cadastrado pelo admin), já com a chave final.
export type InstallableAppCandidate = {
  key: string;
  source: "core" | "plugin" | "custom";
  label: string;
  description: string | null;
  startUrl: string;
  paths: string[];
  shortcuts: InstallableAppShortcut[];
  categories: string[];
  defaultEnabled: boolean;
  defaultName: string | null;
};

// O que o admin grava por app (setting `platform.installable_apps`).
export type InstallableAppOverride = {
  enabled?: boolean;
  name?: string;
  shortName?: string;
  iconMediaId?: string;
  apk?: InstallableAppApk;
};

// APK Android do app (casca nativa, repositório venore-app-android), enviado em /admin/settings/apps. Pacote e
// versão saem do próprio arquivo (apk-manifest.ts); o arquivo fica no storage de mídia em `storageKey`.
export type InstallableAppApk = {
  storageKey: string;
  packageName: string;
  versionCode: number;
  versionName: string;
  size: number;
  sha256: string;
  uploadedAt: string;
};

// App cadastrado à mão pelo admin: só um caminho do site.
export type CustomInstallableApp = { key: string; label: string; path: string };

export type InstallableAppsSetting = {
  apps: Record<string, InstallableAppOverride>;
  custom: CustomInstallableApp[];
};

// App pronto para o manifest/head/convite.
export type ResolvedInstallableApp = InstallableAppCandidate & {
  enabled: boolean;
  name: string;
  shortName: string;
  iconMediaId: string | null;
  apk: InstallableAppApk | null;
};
