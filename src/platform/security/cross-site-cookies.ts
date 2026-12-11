// Cookie de sessão com SameSite=None (aba do Microsoft Teams, docs/teams-app.md): o navegador passa
// a mandar o cookie também em request vinda de OUTRO site, e é o SameSite=Lax que hoje impede um
// site qualquer de disparar um POST autenticado contra o Portal (CSRF). Esta função devolve essa
// proteção no servidor, com a mesma regra do Lax: request cross-site só chega com cookie quando é
// navegação GET/HEAD (link, redirect do login Microsoft, a aba do Teams abrindo o Portal no
// iframe — o frame-ancestors do CSP já limita quem pode emoldurar). Fetch, POST de formulário e
// subrequest vindos de outro site chegam sem cookie, ou seja, como visitante anônimo.
//
// Usa o header Sec-Fetch-Site, que o próprio navegador escreve (página nenhuma consegue forjar).
// Navegador sem Sec-Fetch-* (Safari < 16.4) fica só com a checagem de Origin das Server Actions.
// Com SameSite=Lax isto não muda nada: o navegador já não mandaria o cookie nesses casos.
const SAFE_METHODS = new Set(["GET", "HEAD"]);

export const CROSS_SITE_HEADER = "sec-fetch-site";

export function stripCrossSiteCookies(method: string, headers: Headers): boolean {
  if (headers.get(CROSS_SITE_HEADER) !== "cross-site") return false;
  if (SAFE_METHODS.has(method.toUpperCase()) && headers.get("sec-fetch-mode") === "navigate") return false;
  if (!headers.has("cookie")) return false;
  headers.delete("cookie");
  return true;
}
