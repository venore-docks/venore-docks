import { readMediaAsset } from "@/contexts/media";
import { getSetting } from "@/contexts/settings";
import { BRAND_SETTING_KEYS } from "@/platform/brand/get-brand-config";
import { resolveAppIconSource } from "./app-manifest";
import type { ResolvedInstallableApp } from "./types";

// Bytes da imagem de origem do ícone de um app — mesma ordem de resolveAppIconSource (ícone do app → "Ícone do app
// (PWA)" da identidade do site → favicon). Mídia é lida pelo STORAGE, não pela própria URL do site: o fetch para o
// próprio domínio falhava em produção (atrás do proxy) e o app caía no ícone padrão do core. Só a imagem padrão
// (sem nenhuma mídia escolhida, ex.: /brand/favicon.ico) ainda é buscada por HTTP.
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

async function settingString(key: string): Promise<string | null> {
  const result = await getSetting({ key });
  return result.success && typeof result.data?.value === "string" && result.data.value ? result.data.value : null;
}

async function readAll(body: ReadableStream<Uint8Array>): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SOURCE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return total > 0 ? Buffer.concat(chunks) : null;
}

async function readMedia(id: string): Promise<Uint8Array | null> {
  const result = await readMediaAsset({ id });
  return result.success ? readAll(result.data.body) : null;
}

async function fetchStatic(url: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > 0 && bytes.length <= MAX_SOURCE_BYTES ? bytes : null;
  } catch {
    return null;
  }
}

export async function readAppIconBytes(app: Pick<ResolvedInstallableApp, "iconMediaId">, requestUrl: string): Promise<Uint8Array | null> {
  const candidates = [
    app.iconMediaId,
    await settingString(BRAND_SETTING_KEYS.pwaIconMediaId),
    await settingString(BRAND_SETTING_KEYS.faviconMediaId),
  ].filter((id): id is string => Boolean(id));
  for (const id of candidates) {
    const bytes = await readMedia(id);
    if (bytes) return bytes;
  }
  return fetchStatic(new URL(await resolveAppIconSource(app), requestUrl).toString());
}
