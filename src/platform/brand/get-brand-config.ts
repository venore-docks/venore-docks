import { cache } from "react";
import { getMediaAsset } from "@/contexts/media";
import { getSetting, registerDefaultSetting, SETTINGS_DERIVED_CACHE_PREFIX, syncSettingsCache } from "@/contexts/settings";
import { getCache, setCache } from "@/infrastructure/cache/memory-cache";
import type { HeaderBrandMode } from "@/contexts/themes";

// Conteúdo de marca — nome, logos, favicon, descrição do rodapé. Estética (mode/size/
// scrolledSize/position/color) migrou pro tema ativo (T2, docs/implementation-roadmap.md —
// Fase 5, ThemeManifest.brandAesthetics): aqui só sobra o que é dado de negócio editável pelo
// admin em /admin/settings/brand, não decisão de design.
export type BrandConfig = {
  siteName: string;
  logoUrl: string;
  scrolledLogoUrl: string;
  faviconUrl: string;
  // Ícone do app instalável (PWA) e imagem de compartilhamento (Open Graph): `null` = não definido na
  // identidade do site — quem consome cai no que o tema configura (config.assets) e depois no padrão.
  pwaIconUrl: string | null;
  ogImageUrl: string | null;
  footerDescription: string;
};

const KEYS = {
  siteName: "brand.siteName",
  logoMediaId: "brand.logoMediaId",
  logoScrolledMediaId: "brand.logoScrolledMediaId",
  faviconMediaId: "brand.faviconMediaId",
  pwaIconMediaId: "brand.pwaIconMediaId",
  ogImageMediaId: "brand.ogImageMediaId",
  footerDescription: "brand.footerDescription",
} as const;

// Default de código NEUTRO de propósito — o default embutido não pode carregar
// identidade de tenant (foi "Aprenda Música" até a 0030/0032; ver
// drizzle/0032_aprenda_musica_brand_no_longer_in_core.sql). Cada instalação define a própria
// marca em /admin/settings/brand — core nunca semeia identidade de tenant (não existe mais um
// script tipo `db:seed:aprenda-musica`; um plugin que precise de dado inicial próprio usa
// `contributions.seeds`, rodado no install de /admin/plugins).
const DEFAULTS = {
  siteName: "Meu Site",
  logoMediaId: "",
  logoScrolledMediaId: "",
  faviconMediaId: "",
  pwaIconMediaId: "",
  ogImageMediaId: "",
  // Frase de exemplo NEUTRA (não carrega identidade de tenant, mesma regra do siteName) — sem
  // ela o rodapé fica só com a marca solta num painel vazio. O admin ajusta em
  // /admin/settings/brand; registerDefaultSetting persiste esta na primeira leitura, então ela
  // aparece já preenchida no formulário como ponto de partida.
  footerDescription: "Plataforma modular para conteúdo, comunidade e operação.",
};

const FALLBACK_LOGO_SVG = "/brand/brand-logo.svg";
const FALLBACK_LOGO_PNG = "/brand/brand-logo.png";
const FALLBACK_LOGO_SCROLLED_PNG = "/brand/brand-logo-scrolled.png";
const FALLBACK_FAVICON = "/brand/favicon.ico";

// registerDefaultSetting faz onConflictDoNothing por chave (contexts/settings/features/
// register-default-setting/store.ts) e só vai ao banco uma vez por chave por processo — chamar a
// cada leitura é seguro e barato. Não existe hoje um bootstrap real de app onde
// registrar isso uma única vez (register-plugins.ts nunca é invocado em produção), então esta
// é a única chamada que garante o default persistido sem inventar infra nova.
async function readStringSetting(key: string, defaultValue: string): Promise<string> {
  await registerDefaultSetting({ key, value: defaultValue });
  const result = await getSetting({ key });
  if (!result.success) return defaultValue;
  const record = result.data;
  if (!record || typeof record.value !== "string") return defaultValue;
  return record.value;
}

// `shareable`: o resultado é o mesmo para qualquer visitante. Só é verdade sem mídia escolhida ou com
// mídia PÚBLICA resolvida: mídia restrita/privada resolve diferente por quem pergunta (anônimo cai no
// fallback, admin recebe a URL), e esse resultado não pode ir para o cache compartilhado.
type ResolvedMedia = { url: string | null; shareable: boolean };

async function resolveMedia(mediaId: string): Promise<ResolvedMedia> {
  if (!mediaId) return { url: null, shareable: true };
  const result = await getMediaAsset({ id: mediaId });
  if (!result.success || !result.data) return { url: null, shareable: false };
  return { url: result.data.url, shareable: result.data.visibility === "public" };
}

// `mode` vem do tema ativo (BrandAesthetics.mode, T2) — só é usado aqui pra escolher a extensão
// certa do fallback de logo quando nenhuma mídia foi selecionada; default "svg" cobre os
// chamadores que não precisam de precisão de fallback (ex: layout.tsx só lê faviconUrl).
async function loadBrandConfig(mode: HeaderBrandMode): Promise<{ config: BrandConfig; shareable: boolean }> {
  const [siteName, logoMediaId, logoScrolledMediaId, faviconMediaId, pwaIconMediaId, ogImageMediaId, footerDescription] = await Promise.all([
    readStringSetting(KEYS.siteName, DEFAULTS.siteName),
    readStringSetting(KEYS.logoMediaId, DEFAULTS.logoMediaId),
    readStringSetting(KEYS.logoScrolledMediaId, DEFAULTS.logoScrolledMediaId),
    readStringSetting(KEYS.faviconMediaId, DEFAULTS.faviconMediaId),
    readStringSetting(KEYS.pwaIconMediaId, DEFAULTS.pwaIconMediaId),
    readStringSetting(KEYS.ogImageMediaId, DEFAULTS.ogImageMediaId),
    readStringSetting(KEYS.footerDescription, DEFAULTS.footerDescription),
  ]);

  const fallbackLogo = mode === "png" ? FALLBACK_LOGO_PNG : FALLBACK_LOGO_SVG;

  const [logo, scrolledLogo, favicon, pwaIcon, ogImage] = await Promise.all(
    [logoMediaId, logoScrolledMediaId, faviconMediaId, pwaIconMediaId, ogImageMediaId].map(resolveMedia),
  );

  return {
    config: {
      siteName,
      logoUrl: logo.url ?? fallbackLogo,
      scrolledLogoUrl: scrolledLogo.url ?? FALLBACK_LOGO_SCROLLED_PNG,
      faviconUrl: favicon.url ?? FALLBACK_FAVICON,
      // Opcionais: sem mídia (ou mídia que não resolve), `null` — sem fallback fixo, porque o padrão
      // certo depende de quem consome (manifest, Open Graph, ícone do iOS).
      pwaIconUrl: pwaIcon.url,
      ogImageUrl: ogImage.url,
      footerDescription: footerDescription.trim() || DEFAULTS.footerDescription,
    },
    shareable: [logo, scrolledLogo, favicon, pwaIcon, ogImage].every((media) => media.shareable),
  };
}

// A marca entra no cabeçalho, no rodapé, nos metadados, no Open Graph e no manifest: eram ~4 leituras
// por página, cada uma com 7 settings e 2 consultas por mídia escolhida. Agora: uma por requisição
// (React cache) e, entre requisições, cache em memória sob o prefixo de derivados de settings —
// qualquer setting salvo limpa na hora e as outras instâncias descartam em até 5 s. Troca de mídia
// (mesmo id) aparece pelo TTL.
const BRAND_CACHE_TTL_SECONDS = 60;

export const getBrandConfig = cache(async (mode: HeaderBrandMode = "svg"): Promise<BrandConfig> => {
  await syncSettingsCache();
  const key = `${SETTINGS_DERIVED_CACHE_PREFIX}brand:${mode}`;
  const cached = getCache<BrandConfig>(key);
  if (cached) return cached;

  const { config, shareable } = await loadBrandConfig(mode);
  if (shareable) setCache(key, config, BRAND_CACHE_TTL_SECONDS);
  return config;
});

export { KEYS as BRAND_SETTING_KEYS };
