import { afterEach, describe, expect, it, vi } from "vitest";
import { allowsFramingByOtherSites, buildCspHeaders, resolveCspMode } from "./content-security-policy";

describe("content security policy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("defaults to report-only and always enforces the anti-framing baseline", () => {
    expect(resolveCspMode(undefined)).toBe("report-only");
    const headers = buildCspHeaders("abc", "report-only", false);
    expect(headers.response["Content-Security-Policy"]).toContain("frame-ancestors 'self'");
    expect(headers.response["Content-Security-Policy-Report-Only"]).toContain("'nonce-abc'");
    expect(headers.request["content-security-policy"]).toBeUndefined();
    expect(headers.request["content-security-policy-report-only"]).toContain("'nonce-abc'");
  });

  it("enforces the full policy in enforce mode", () => {
    const headers = buildCspHeaders("abc", "enforce", false);
    expect(headers.response["Content-Security-Policy"]).toContain("script-src 'self' 'nonce-abc'");
    expect(headers.response["Content-Security-Policy"]).not.toContain("unsafe-eval");
  });

  it("accepts a custom frame-ancestors list but not an injected directive", () => {
    vi.stubEnv("FRAME_ANCESTORS", "'self' https://intranet.example.com");
    expect(buildCspHeaders("n", "off", false).response["Content-Security-Policy"]).toContain(
      "frame-ancestors 'self' https://intranet.example.com",
    );
    vi.stubEnv("FRAME_ANCESTORS", "* ; script-src *");
    expect(buildCspHeaders("n", "off", false).response["Content-Security-Policy"]).toContain("frame-ancestors 'self'");
  });

  it("drops open sources (bare scheme, wildcard) from frame-ancestors in both headers", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("FRAME_ANCESTORS", "'self' https://teams.microsoft.com https://*.office.com https://");
    const headers = buildCspHeaders("n", "report-only", false);
    const expected = "frame-ancestors 'self' https://teams.microsoft.com https://*.office.com;";
    expect(headers.response["Content-Security-Policy"]).toContain(expected);
    expect(headers.response["Content-Security-Policy-Report-Only"]).toContain(expected);
    vi.stubEnv("FRAME_ANCESTORS", "https: *");
    expect(buildCspHeaders("n", "off", false).response["Content-Security-Policy"]).toContain("frame-ancestors 'self';");
  });

  it("reports framing by other sites only when a real ancestor besides 'self' is configured", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("FRAME_ANCESTORS", "");
    expect(allowsFramingByOtherSites()).toBe(false);
    vi.stubEnv("FRAME_ANCESTORS", "'self'");
    expect(allowsFramingByOtherSites()).toBe(false);
    vi.stubEnv("FRAME_ANCESTORS", "https: *");
    expect(allowsFramingByOtherSites()).toBe(false);
    vi.stubEnv("FRAME_ANCESTORS", "'self' https://teams.microsoft.com");
    expect(allowsFramingByOtherSites()).toBe(true);
  });
});
