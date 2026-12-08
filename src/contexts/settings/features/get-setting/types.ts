import type { OperationResult } from "@/shared/types";
import type { SettingRecord } from "../../contracts/types";

// skipCache: pula o cache em memória (leitura E write-through). Só para quem lê para GRAVAR em
// seguida (ex.: publish-theme-draft), onde até 5 s de defasagem de outra instância importam.
// As leituras de tema por página (theme.active, paleta, theme.config) usavam skipCache até a 0.9.48;
// hoje vão pelo cache com versão: quem grava limpa na hora nesta instância e as outras descartam
// em até 5 s (settings-cache-version.ts).
export type GetSettingQuery = { key: string; skipCache?: boolean };
export type GetSettingResult = OperationResult<SettingRecord | null>;
