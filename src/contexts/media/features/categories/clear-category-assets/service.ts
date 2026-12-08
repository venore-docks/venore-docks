import { clearCategoryFromAssets } from "./store";
import type { ClearCategoryAssetsInput, ClearCategoryAssetsResult } from "./types";
import { invalidateMediaLibraryCache } from "../../../cache";

// Passo explícito antes de apagar uma categoria em uso — nunca disparado como efeito colateral de
// deleteCategory (docs do pedido: "trata os assets vinculados" é uma ação deliberada, não uma
// cascata escondida).
export async function clearCategoryAssets(input: ClearCategoryAssetsInput): Promise<ClearCategoryAssetsResult> {
  const clearedCount = await clearCategoryFromAssets(input.categoryId);
  await invalidateMediaLibraryCache();
  return { success: true, data: { clearedCount } };
}
