// Cache de página na CDN da Vercel, só para visitante anônimo (docs/cache-redesign.md, seção 0, item 5).
// EXPERIMENTAL e desligado por padrão: liga com VENORE_EDGE_PAGE_CACHE=on. Sem efeito fora da Vercel.
//
// O proxy (src/proxy.ts) roda antes do cache da CDN em toda requisição. Para a resposta anônima, ele
// marca `Vercel-CDN-Cache-Control` e a tag do site. Para qualquer requisição que NÃO pode receber a
// cópia anônima (sessão, preferência de layout, preview de tema, navegação RSC), ele reescreve para a
// mesma rota com um parâmetro interno, para cair numa chave de cache diferente da cópia anônima.

export const EDGE_PAGE_CACHE_TAG = "venore-pages";
export const EDGE_PAGE_CACHE_HEADER = "x-venore-edge-cache";
export const EDGE_PAGE_BYPASS_PARAM = "__venore_nocache";

// 60 s frescos na CDN; até 10 min servindo a cópia velha enquanto revalida em segundo plano.
// A purga por tag (invalidateByTag) cobre publicação; o TTL é rede de segurança.
export const EDGE_PAGE_CDN_CACHE_CONTROL = "max-age=60, stale-while-revalidate=600";

// Cookies que mudam o HTML renderizado para quem os tem.
const PERSONAL_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "venore-theme-preview",
  "nav-mode",
  "sidebar-collapsed",
];

// Rotas que nunca são iguais para todos (conta, admin, autenticação, rascunho, plugins).
const PRIVATE_PREFIXES = [
  "/admin",
  "/account",
  "/ext",
  "/visualizar-rascunho",
  "/busca",
  "/unauthorized",
  "/login",
  "/convite",
  "/forgot-password",
  "/reset-password",
  "/pending-approval",
  "/post-login",
  "/setup",
  "/instalar",
];

// Navegação do lado do cliente (payload RSC), prefetch e Server Actions.
const DYNAMIC_REQUEST_HEADERS = ["rsc", "next-router-prefetch", "next-router-state-tree", "next-action"];

export type EdgePageCacheRequest = {
  method: string;
  pathname: string;
  hasQuery: boolean;
  cookieNames: readonly string[];
  headerNames: readonly string[];
};

export type EdgePageCacheDecision = { cacheable: true } | { cacheable: false; reason: string };

export function isEdgePageCacheEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VENORE_EDGE_PAGE_CACHE === "on") return true;
  // Spike (docs/cache-redesign.md, seção 0, item 5): liga só no preview desta branch, sem mexer nas
  // variáveis do projeto na Vercel. Não afeta produção nem outras branches.
  return env.VERCEL_ENV === "preview" && env.VERCEL_GIT_COMMIT_REF === "spike/edge-page-cache";
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function decideEdgePageCache(request: EdgePageCacheRequest): EdgePageCacheDecision {
  if (request.method !== "GET" && request.method !== "HEAD") return { cacheable: false, reason: "method" };
  const headers = new Set(request.headerNames.map((name) => name.toLowerCase()));
  if (DYNAMIC_REQUEST_HEADERS.some((name) => headers.has(name))) return { cacheable: false, reason: "rsc" };
  if (request.cookieNames.some((name) => PERSONAL_COOKIES.includes(name))) return { cacheable: false, reason: "cookie" };
  if (PRIVATE_PREFIXES.some((prefix) => matchesPrefix(request.pathname, prefix))) return { cacheable: false, reason: "path" };
  // Com query string a página pode variar (busca, paginação, instalação): fica de fora por enquanto.
  if (request.hasQuery) return { cacheable: false, reason: "query" };
  return { cacheable: true };
}

// Regras de `headers()` do next.config. Medido no preview: cabeçalho de cache posto pelo proxy NÃO vale
// para a CDN (o proxy roda antes do cache e seus cabeçalhos são reaplicados a cada resposta). O que vale
// é cabeçalho de rota (next.config/vercel.json); a função da página só sobrescreve `Cache-Control`.
type HeaderCondition = { type: "cookie" | "header"; key: string };
export function edgePageCacheHeaderRules(
  env: Record<string, string | undefined> = process.env,
): Array<{ source: string; missing: HeaderCondition[]; headers: Array<{ key: string; value: string }> }> {
  if (!isEdgePageCacheEnabled(env)) return [];
  const missing: HeaderCondition[] = [
    ...PERSONAL_COOKIES.map((key) => ({ type: "cookie" as const, key })),
    ...DYNAMIC_REQUEST_HEADERS.map((key) => ({ type: "header" as const, key })),
  ];
  const headers = [
    { key: "Vercel-CDN-Cache-Control", value: EDGE_PAGE_CDN_CACHE_CONTROL },
    { key: "Vercel-Cache-Tag", value: EDGE_PAGE_CACHE_TAG },
  ];
  // Spike: só /offline (igual para todos). A regra definitiva precisa casar as rotas públicas.
  return [{ source: "/offline", missing, headers }];
}

// Requisição que pede uma rota pública cacheável, mas não pode receber a cópia anônima (tem cookie
// pessoal). Vai para uma chave de cache separada (parâmetro interno), nunca marcada como cacheável.
export function needsEdgeBypassRewrite(request: EdgePageCacheRequest): boolean {
  const decision = decideEdgePageCache(request);
  if (decision.cacheable || decision.reason !== "cookie") return false;
  return decideEdgePageCache({ ...request, cookieNames: [] }).cacheable;
}

// Chamado por quem escreve conteúdo público. Marca todas as páginas cacheadas como velhas (a CDN
// revalida em segundo plano). Não derruba a escrita se falhar.
export async function purgeEdgePages(env: Record<string, string | undefined> = process.env): Promise<void> {
  if (!isEdgePageCacheEnabled(env) || !env.VERCEL) return;
  try {
    const { invalidateByTag } = await import("@vercel/functions");
    await invalidateByTag(EDGE_PAGE_CACHE_TAG);
  } catch {
    // a CDN ainda expira pelo TTL
  }
}
