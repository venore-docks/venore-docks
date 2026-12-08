import { getSetting } from "@/contexts/settings";
import type { GetActiveThemeResult } from "./types";
import type { ActiveThemeState } from "../../../contracts/types";

// Nenhum tema foi explicitamente ativado ainda — o core roda com o Venore Slime (padrão e
// fallback ao mesmo tempo) até um admin ativar outro (docs/venore-docks.md — "Sobre temas").
const FALLBACK_ACTIVE_THEME: ActiveThemeState = { themeKey: "venore-slime", activatedAt: null };

export async function getActiveTheme(): Promise<GetActiveThemeResult> {
  // Lido em toda rota (data-theme do <html>): vem do cache de settings, que quem grava limpa na hora
  // nesta instância e em até 5 s nas outras (settings-cache-version.ts). Antes pulava o cache.
  const result = await getSetting({ key: "theme.active" });
  if (!result.success) {
    return result;
  }

  const record = result.data;
  if (!record || typeof record.value !== "string") {
    return { success: true, data: FALLBACK_ACTIVE_THEME };
  }

  return { success: true, data: { themeKey: record.value, activatedAt: record.updatedAt } };
}
