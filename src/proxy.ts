import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  EDGE_PAGE_BYPASS_PARAM,
  EDGE_PAGE_CACHE_HEADER,
  EDGE_PAGE_CACHE_TAG,
  EDGE_PAGE_CDN_CACHE_CONTROL,
  decideEdgePageCache,
  isEdgePageCacheEnabled,
  needsEdgeBypassRewrite,
  type EdgePageCacheRequest,
} from "@/infrastructure/cache/edge-page-cache";
import { BREADCRUMB_PATHNAME_HEADER } from "@/platform/breadcrumbs/pathname-header";
import { INSTALL_PATH_HEADER, INSTALL_QUERY_PARAM, installPagePath } from "@/platform/installable-apps/apps-policy";
import { buildCspHeaders, generateNonce, resolveCspMode } from "@/platform/security/content-security-policy";
import { stripInboundThemeHeaders } from "@/platform/theme-preview/strip-inbound-theme-headers";

// `middleware.ts` foi renomeado para `proxy.ts` no Next.js 16 (node_modules/next/dist/docs/01-app/
// 03-api-reference/03-file-conventions/proxy.md — "Migration to Proxy"); mesmo arquivo, mesmo
// contrato, nome novo.
//
// Dois propósitos:
// 1. Expor a rota atual pra árvore de Server Components via header — só platform/breadcrumbs lê
//    (resolve-breadcrumbs.ts); usePathname() só existe em Client Component.
// 2. Content Security Policy com nonce por request (platform/security/content-security-policy.ts
//    — docs/content-security-policy.md do Next: nonce exige renderização dinâmica, que todas as
//    páginas já usam). O Next aplica o nonce nos próprios <script> lendo o header da request.
// 3. Remover headers `x-venore-theme-*` vindos de fora (canal interno do tema v8, spec §6) — o
//    override de preview só existe via cookie assinado, nunca por header.
export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  stripInboundThemeHeaders(requestHeaders);
  requestHeaders.set(BREADCRUMB_PATHNAME_HEADER, request.nextUrl.pathname);

  const nonce = generateNonce();
  const csp = buildCspHeaders(nonce, resolveCspMode(process.env.CSP_MODE), process.env.NODE_ENV === "development");
  for (const [name, value] of Object.entries(csp.request)) {
    requestHeaders.set(name, value);
  }

  // 4. Instalação de app dentro do escopo do manifest (platform/installable-apps, installEntryUrl): `<escopo>?instalar=<key>`
  //    é servido pela página /instalar/<key>, com a URL do navegador ainda no escopo do app.
  requestHeaders.delete(INSTALL_PATH_HEADER);
  const installKey = request.nextUrl.searchParams.get(INSTALL_QUERY_PARAM);

  // 5. Cache de página na CDN só para anônimo (infrastructure/cache/edge-page-cache.ts), atrás de flag.
  const edgeCache = isEdgePageCacheEnabled();
  const edgeRequest = edgeCache ? toEdgePageCacheRequest(request) : null;
  const edgeDecision = edgeRequest ? decideEdgePageCache(edgeRequest) : null;

  let response: NextResponse;
  if (installKey) {
    requestHeaders.set(INSTALL_PATH_HEADER, request.nextUrl.pathname);
    response = NextResponse.rewrite(new URL(installPagePath(installKey), request.url), { request: { headers: requestHeaders } });
  } else if (edgeRequest && needsEdgeBypassRewrite(edgeRequest)) {
    const bypassUrl = request.nextUrl.clone();
    bypassUrl.searchParams.set(EDGE_PAGE_BYPASS_PARAM, "1");
    response = NextResponse.rewrite(bypassUrl, { request: { headers: requestHeaders } });
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }
  for (const [name, value] of Object.entries(csp.response)) {
    response.headers.set(name, value);
  }
  if (edgeDecision) {
    if (edgeDecision.cacheable && !installKey) {
      response.headers.set("Vercel-CDN-Cache-Control", EDGE_PAGE_CDN_CACHE_CONTROL);
      response.headers.set("Vercel-Cache-Tag", EDGE_PAGE_CACHE_TAG);
      response.headers.set(EDGE_PAGE_CACHE_HEADER, "anon");
    } else {
      response.headers.set(EDGE_PAGE_CACHE_HEADER, `bypass:${edgeDecision.cacheable ? "install" : edgeDecision.reason}`);
    }
  }
  return response;
}

function toEdgePageCacheRequest(request: NextRequest): EdgePageCacheRequest {
  return {
    method: request.method,
    pathname: request.nextUrl.pathname,
    hasQuery: request.nextUrl.search.length > 0,
    cookieNames: request.cookies.getAll().map((cookie) => cookie.name),
    headerNames: [...request.headers.keys()],
  };
}

export const config = {
  // Exclui assets estáticos e rotas de API — breadcrumb e CSP só existem pra página renderizada
  // (docs/proxy.md — "Negative matching").
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
