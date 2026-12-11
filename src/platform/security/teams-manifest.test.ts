import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Guarda do app do Teams (docs/teams-app.md): o ZIP sai de teams/ e o Teams recusa o upload se o
// manifesto fugir destas regras.
const dir = path.join(process.cwd(), "teams");
const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"));

describe("manifesto do Microsoft Teams", () => {
  it("tem id GUID, versão e abas pessoais https dentro de validDomains", () => {
    expect(manifest.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest.name.short.length).toBeLessThanOrEqual(30);
    expect(manifest.description.short.length).toBeLessThanOrEqual(80);
    for (const tab of manifest.staticTabs) {
      const url = new URL(tab.contentUrl);
      expect(url.protocol).toBe("https:");
      expect(manifest.validDomains).toContain(url.hostname);
      expect(tab.scopes).toEqual(["personal"]);
    }
  });

  it("ícones com as dimensões oficiais (192x192 e 32x32)", () => {
    for (const [file, size] of [["color.png", 192], ["outline.png", 32]] as const) {
      const png = readFileSync(path.join(dir, file));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
  });
});
