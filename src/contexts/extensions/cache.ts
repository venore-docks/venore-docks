import { invalidateSharedCache, registerSharedCacheNamespaces, syncSharedCache } from "../../infrastructure/cache/shared-cache";

// Estado das extensões (plugin/tema instalado, habilitado) em memória. Antes não tinha cache: cada
// instância serverless guardava o seu e instalar/(des)habilitar só valia na que gravou, até o TTL
// (sintoma: plugin "sumindo" e rota de plugin dando 404). Com o barramento de shared-cache.ts, quem
// grava (set-extension-enabled, set-extension-installed) limpa na hora aqui e as outras instâncias
// descartam em até 5 s. Lido a cada página por register-plugins.ts e theme-enabled-check.ts.
export const EXTENSION_STATES_PREFIX = "extensions:states:";
const EXTENSION_STATES = { namespace: "extensions.states", prefixes: [EXTENSION_STATES_PREFIX] } as const;
registerSharedCacheNamespaces([EXTENSION_STATES]);

export function syncExtensionsCache(): Promise<void> {
  return syncSharedCache();
}

export async function invalidateExtensionStatesCache(): Promise<void> {
  await invalidateSharedCache([EXTENSION_STATES]);
}
