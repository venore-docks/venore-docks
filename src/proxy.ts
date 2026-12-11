import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { BREADCRUMB_PATHNAME_HEADER } from "@/platform/breadcrumbs/pathname-header";
import { INSTALL_PATH_HEADER, INSTALL_QUERY_PARAM, installPagePath } from "@/platform/installable-apps/apps-policy";
import { buildCspHeaders, generateNonce, resolveCspMode } from "@/platform/security/content-security-policy";
import { stripCrossSiteCookies } from "@/platform/security/cross-site-cookies";
import { stripInboundThemeHeaders } from "@/platform/theme-preview/strip-inbound-theme-headers";
import { pageCacheResponseHeaders, pageCacheSecondsFor } from "@/platform/page-cache/page-cache";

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
// 6. Request vinda de outro site só leva o cookie de sessão em navegação GET (security/cross-site-
//    cookies.ts): é o que mantém a proteção do SameSite=Lax com o cookie em SameSite=None (aba do
//    Teams). Em /api o proxy só roda para request cross-site (matcher abaixo) e só faz isso.
export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  const strippedCookies = stripCrossSiteCookies(request.method, requestHeaders);
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return strippedCookies ? NextResponse.next({ request: { headers: requestHeaders } }) : NextResponse.next();
  }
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
  let response: NextResponse;
  if (installKey) {
    requestHeaders.set(INSTALL_PATH_HEADER, request.nextUrl.pathname);
    response = NextResponse.rewrite(new URL(installPagePath(installKey), request.url), { request: { headers: requestHeaders } });
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }
  for (const [name, value] of Object.entries(csp.response)) {
    response.headers.set(name, value);
  }

  // 5. Cache de página para anônimo no self-host (platform/page-cache): marca a resposta que o nginx
  //    pode guardar. A cópia guardada leva junto o CSP com o nonce do mesmo HTML.
  const pageCacheSeconds = installKey
    ? 0
    : pageCacheSecondsFor({
        method: request.method,
        pathname: request.nextUrl.pathname,
        search: request.nextUrl.search,
        cookieHeader: request.headers.get("cookie"),
      });
  if (pageCacheSeconds > 0) {
    for (const [name, value] of Object.entries(pageCacheResponseHeaders(pageCacheSeconds))) {
      response.headers.set(name, value);
    }
  }
  return response;
}

export const config = {
  // Exclui assets estáticos e rotas de API — breadcrumb e CSP só existem pra página renderizada
  // (docs/proxy.md — "Negative matching").
  // /api entra só com Sec-Fetch-Site: cross-site (item 6): o proxy segura o corpo da request
  // (proxyClientMaxBodySize, 10MB), e upload de mídia e áudio do worker passam disso — esses vêm
  // do próprio Portal (same-origin) ou de servidor (sem o header) e continuam fora do proxy.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
    // Literal de propósito: o matcher é lido estaticamente no build (docs/proxy.md — "Matcher").
    { source: "/api/:path*", has: [{ type: "header", key: "sec-fetch-site", value: "cross-site" }] },
  ],
};
