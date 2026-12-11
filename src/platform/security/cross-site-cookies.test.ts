import { describe, expect, it } from "vitest";
import { stripCrossSiteCookies } from "./cross-site-cookies";

function headersOf(site: string | null, mode: string | null) {
  const headers = new Headers({ cookie: "__Secure-authjs.session-token=abc" });
  if (site) headers.set("sec-fetch-site", site);
  if (mode) headers.set("sec-fetch-mode", mode);
  return headers;
}

describe("stripCrossSiteCookies", () => {
  it.each([
    ["POST", "cross-site", "navigate"],
    ["POST", "cross-site", "cors"],
    ["GET", "cross-site", "cors"],
    ["GET", "cross-site", "no-cors"],
    ["PUT", "cross-site", "navigate"],
  ])("drops cookies of a cross-site %s (%s, %s)", (method, site, mode) => {
    const headers = headersOf(site, mode);
    expect(stripCrossSiteCookies(method, headers)).toBe(true);
    expect(headers.has("cookie")).toBe(false);
  });

  it.each([
    ["GET", "cross-site", "navigate"], // link, redirect do OAuth, aba do Teams abrindo o iframe
    ["HEAD", "cross-site", "navigate"],
    ["POST", "same-origin", "cors"], // tudo que roda dentro do Portal (inclusive no iframe)
    ["POST", "same-site", "navigate"],
    ["POST", "none", "navigate"], // digitado na barra de endereço
    ["POST", null, null], // cliente sem Fetch Metadata (app nativo, servidor)
  ])("keeps cookies of %s (%s, %s)", (method, site, mode) => {
    const headers = headersOf(site, mode);
    expect(stripCrossSiteCookies(method, headers)).toBe(false);
    expect(headers.get("cookie")).toBe("__Secure-authjs.session-token=abc");
  });
});
