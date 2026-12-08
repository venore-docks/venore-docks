import { headers } from "next/headers";
import { BREADCRUMB_PATHNAME_HEADER } from "@/platform/breadcrumbs/pathname-header";
import { rememberPageCacheability } from "./page-cache";

// Para a página (Server Component): registra se o caminho atual pode ser guardado pelo nginx para
// visitante anônimo. Só marque `true` em conteúdo igual para todo anônimo e sem efeito colateral
// no render (a cópia guardada é servida sem renderizar). Ver page-cache.ts.
export async function rememberCurrentPageCacheability(cacheable: boolean): Promise<void> {
  const pathname = (await headers()).get(BREADCRUMB_PATHNAME_HEADER);
  rememberPageCacheability(pathname, cacheable);
}
