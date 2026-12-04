import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// O <link rel="manifest"> é por app instalável (platform/installable-apps/app-head.ts). Um arquivo-convenção de
// manifest na raiz de app/ faz o Next injetar `<link rel="manifest" href="/manifest.webmanifest">` em TODA página,
// e metadata de arquivo vence a do generateMetadata: todo app voltaria a publicar o manifest do site (id e scope
// "/"), e o Chrome trataria Portal e Colabora como um app só. /manifest.webmanifest continua servido por route
// handler comum (app/manifest.webmanifest/route.ts).
describe("manifest do site", () => {
  it("não existe como arquivo-convenção em src/app", () => {
    const appDir = path.resolve(__dirname);
    for (const name of ["manifest.ts", "manifest.js", "manifest.json", "manifest.webmanifest"]) {
      const file = path.join(appDir, name);
      // `manifest.webmanifest` existe, mas como PASTA da rota; só arquivo seria a convenção.
      expect(existsSync(file) && !existsSync(path.join(file, "route.ts")), name).toBe(false);
    }
    expect(existsSync(path.join(appDir, "manifest.webmanifest", "route.ts"))).toBe(true);
  });
});
