// Content Security Policy do site (aplicada em src/proxy.ts a cada página renderizada).
//
// CSP_MODE:
//   "report-only" (default) — política completa só OBSERVA (violações vão pra /api/csp-report e
//     aparecem em /admin/diagnostics), sem quebrar tema/plugin que carregue recurso externo não
//     previsto. Recomendado até o log de violações ficar limpo.
//   "enforce" — política completa bloqueia de verdade.
//   "off"     — nenhuma política de conteúdo (só as proteções mínimas abaixo).
// Em QUALQUER modo, frame-ancestors/object-src/base-uri são sempre aplicados (clickjacking —
// frame-ancestors é ignorado em report-only, então vai num header CSP separado e enforced).
//
// FRAME_ANCESTORS: quem pode embutir o site num <iframe> (default 'self'). Ex:
//   FRAME_ANCESTORS="'self' https://intranet.exemplo.com"
export type CspMode = "enforce" | "report-only" | "off";

export const CSP_REPORT_PATH = "/api/csp-report";

export function resolveCspMode(raw: string | undefined): CspMode {
  if (raw === "enforce" || raw === "off") return raw;
  return "report-only";
}

// Fonte que libera qualquer site a embutir o portal (clickjacking): `*`, só o esquema (`https:`,
// `https://`) ou `data:`/`blob:`. Cai fora da lista com aviso, em vez de valer em silêncio — uma
// lista colada truncada ("... https://*.office.com https://") não pode abrir o iframe pra todos.
const OPEN_ANCESTOR_SOURCE = /^(\*|https?:(\/\/)?|data:|blob:)$/i;

function frameAncestors(): string {
  const configured = process.env.FRAME_ANCESTORS?.trim();
  // Só fontes de CSP simples — nada de `;` que abriria outra diretiva.
  if (!configured || configured.includes(";")) return "'self'";
  const sources = configured.split(/\s+/);
  const rejected = sources.filter((source) => OPEN_ANCESTOR_SOURCE.test(source));
  if (rejected.length > 0) {
    console.warn(`[csp] FRAME_ANCESTORS: fontes abertas ignoradas (${rejected.join(" ")}).`);
  }
  const kept = sources.filter((source) => !OPEN_ANCESTOR_SOURCE.test(source));
  return kept.length > 0 ? kept.join(" ") : "'self'";
}

// Portal emoldurado por outro site (aba do Teams): o cookie de sessão precisa de SameSite=None para
// chegar dentro do iframe (contexts/auth/auth.config.ts), e cross-site-cookies.ts repõe a proteção.
export function allowsFramingByOtherSites(): boolean {
  return frameAncestors()
    .split(" ")
    .some((source) => source !== "'self'" && source !== "'none'");
}

export function buildBaselinePolicy(): string {
  return [`frame-ancestors ${frameAncestors()}`, "object-src 'none'", "base-uri 'self'"].join("; ");
}

export function buildContentPolicy(nonce: string, options: { isDev: boolean }): string {
  const directives = [
    "default-src 'self'",
    // Sem 'strict-dynamic' de propósito: o Next 16 (Turbopack) não põe nonce nas tags
    // <script src="/_next/static/.../chunks/*.js"> nem nos preloads, e com strict-dynamic o
    // navegador ignora 'self' — cada chunk virava violação (dezenas de POSTs por página) e o modo
    // enforce derrubaria o site. Aqui 'self' libera os chunks; inline continua exigindo nonce.
    `script-src 'self' 'nonce-${nonce}'${options.isDev ? " 'unsafe-eval'" : ""}`,
    // 'unsafe-inline' em estilo: atributos style="" (máscara do logo, paleta) não aceitam nonce.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    // Upload direto pro Blob, sincronização de feed, push — destinos https externos.
    "connect-src 'self' https:" + (options.isDev ? " ws: wss:" : ""),
    // Plugins (ex: broadcast) embutem sites/vídeos.
    "frame-src 'self' https:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    `frame-ancestors ${frameAncestors()}`,
    "object-src 'none'",
    "base-uri 'self'",
    `report-uri ${CSP_REPORT_PATH}`,
  ];
  return directives.join("; ");
}

export function generateNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}

export type CspHeaders = {
  // Vão na REQUEST (o Next lê o nonce daqui pra aplicar nos próprios <script>).
  request: Record<string, string>;
  // Vão na RESPONSE.
  response: Record<string, string>;
};

export function buildCspHeaders(nonce: string, mode: CspMode, isDev: boolean): CspHeaders {
  const baseline = buildBaselinePolicy();
  if (mode === "off") {
    return { request: {}, response: { "Content-Security-Policy": baseline } };
  }

  const content = buildContentPolicy(nonce, { isDev });
  if (mode === "enforce") {
    return {
      request: { "content-security-policy": content, "x-nonce": nonce },
      response: { "Content-Security-Policy": content },
    };
  }

  // Report-only: na request só o header report-only (o Next lê `content-security-policy`
  // primeiro — se o baseline fosse junto, o nonce nunca seria encontrado).
  return {
    request: { "content-security-policy-report-only": content, "x-nonce": nonce },
    response: { "Content-Security-Policy": baseline, "Content-Security-Policy-Report-Only": content },
  };
}
