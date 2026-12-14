// Inscrição feita num navegador Android (Chrome, Samsung, Edge, Firefox…). O user agent reduzido do Chrome mantém
// "Android", então o teste continua valendo. Sem user agent gravado: não dá para saber, conta como não-Android.
export function isAndroidUserAgent(userAgent: string | null | undefined): boolean {
  return typeof userAgent === "string" && /\bAndroid\b/i.test(userAgent);
}
