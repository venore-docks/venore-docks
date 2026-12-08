import { getCache, setCache } from "@/infrastructure/cache/memory-cache";

// Cache de página para visitante anônimo atrás de um proxy reverso (nginx) no self-host
// (docs/self-host/page-cache.md; desenho em docs/cache-redesign.md, C2 opção A).
//
// O Next não deixa uma página definir cabeçalho de resposta, e o proxy.ts roda ANTES da página.
// Então a decisão viaja pela memória do processo: a página registra se o caminho é guardável
// (rememberPageCacheability) e o proxy.ts, no pedido seguinte ao mesmo caminho, marca a resposta
// com X-Accel-Expires. O nginx só guarda o que vier marcado (opt-in): página de plugin, /admin,
// /login, /ext e qualquer rota que não chame rememberPageCacheability nunca são guardadas.
// Funciona porque no `next start` o proxy.ts roda no mesmo processo Node que renderiza (estado em
// globalThis, memory-cache.ts). Na Vercel o proxy roda em outra função: nada é marcado, nada muda.

// Segundos que o nginx guarda a página. 0 (padrão) desliga a marcação.
export const PAGE_CACHE_SECONDS_ENV = "VENORE_PAGE_CACHE_SECONDS";
const MAX_PAGE_CACHE_SECONDS = 3600;

// Lidos pelo nginx, que não repassa X-Accel-* ao navegador. O nginx roda sem buffer (streaming e
// SSE passam na hora) e só guarda resposta com buffer: a marcada liga o buffer só para ela.
export function pageCacheResponseHeaders(seconds: number): Record<string, string> {
  return { "X-Accel-Expires": String(seconds), "X-Accel-Buffering": "yes" };
}

// Cookies que mudam o que o servidor renderiza ou indicam sessão: com qualquer um deles a resposta
// nunca é marcada. O nginx precisa da MESMA lista para não servir cópia a quem os tem
// (deploy/nginx/venore-page-cache.conf; page-cache.test.ts confere as duas).
export const PAGE_CACHE_BYPASS_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "venore-theme-preview",
  "nav-mode",
  "sidebar-collapsed",
] as const;

const DECISION_PREFIX = "page-cache:decision:";
// Só precisa durar mais que o intervalo entre dois acessos ao mesmo caminho; cada render regrava.
const DECISION_TTL_SECONDS = 600;

export function pageCacheSeconds(env: Record<string, string | undefined> = process.env): number {
  const raw = Number.parseInt(env[PAGE_CACHE_SECONDS_ENV] ?? "", 10);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(raw, MAX_PAGE_CACHE_SECONDS);
}

// Chamado pela página durante o render. `pathname` é o mesmo valor que o proxy.ts vê
// (request.nextUrl.pathname, repassado no header de breadcrumb).
export function rememberPageCacheability(pathname: string | null, cacheable: boolean): void {
  if (!pathname || pageCacheSeconds() === 0) return;
  setCache(`${DECISION_PREFIX}${pathname}`, { cacheable }, DECISION_TTL_SECONDS);
}

function isPathMarkedCacheable(pathname: string): boolean {
  return getCache<{ cacheable: boolean }>(`${DECISION_PREFIX}${pathname}`)?.cacheable === true;
}

function hasBypassCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(";").some((part) => {
    const name = part.split("=", 1)[0].trim();
    // Cookie de sessão grande vem em pedaços: authjs.session-token.0, .1...
    return PAGE_CACHE_BYPASS_COOKIES.some((bypass) => name === bypass || name.startsWith(`${bypass}.`));
  });
}

export type PageCacheRequest = {
  method: string;
  pathname: string;
  search: string;
  cookieHeader: string | null;
};

// Usado pelo proxy.ts: quantos segundos o nginx pode guardar esta resposta (0 = não guardar).
export function pageCacheSecondsFor(request: PageCacheRequest, env: Record<string, string | undefined> = process.env): number {
  const seconds = pageCacheSeconds(env);
  if (seconds === 0) return 0;
  if (request.method !== "GET" && request.method !== "HEAD") return 0;
  if (hasBypassCookie(request.cookieHeader)) return 0;
  // Navegação interna do Next (payload RSC) nunca é guardada; o nginx também desvia esses pedidos.
  if (new URLSearchParams(request.search).has("_rsc")) return 0;
  return isPathMarkedCacheable(request.pathname) ? seconds : 0;
}
