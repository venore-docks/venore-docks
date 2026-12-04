import sharp from "sharp";
import { extractPngFromIco, sniffImage } from "./icon-source";

// Desenho do ícone PNG de um app instalável (/api/apps/<key>/icon), com sharp. Antes era `next/og` recebendo a
// imagem original como data URI: com o "Ícone do app (PWA)" da FEM (PNG 4500x4500 entrelaçado), o desenho falhava
// e o app caía no ícone padrão do core. Aqui a imagem é reduzida antes de compor, em qualquer tamanho de origem.
// Sem banco nem rede: só bytes entrando e saindo (testado em icon-render.test.ts).
//
// Mesmo desenho de antes: imagem que já é um quadrado cheio (sem transparência) ocupa o ícone todo; com
// transparência, vai centralizada sobre a cor de fundo — 72% do lado, ou 56% no maskable (zona segura do Android).
// Sempre sem canal alfa: o iOS pinta de preto o que for transparente, e o maskable é recortado sobre o fundo.

const INNER_ANY = 0.72;
const INNER_MASKABLE = 0.56;

function parseHex(hex: string): { r: number; g: number; b: number } {
  const value = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "ffffff";
  return { r: parseInt(value.slice(0, 2), 16), g: parseInt(value.slice(2, 4), 16), b: parseInt(value.slice(4, 6), 16) };
}

// .ico vira o maior quadro PNG embutido (sharp não lê .ico); formato desconhecido = null (quem chama usa o padrão).
export function decodableIconBytes(bytes: Uint8Array): Uint8Array | null {
  const kind = sniffImage(bytes);
  if (!kind) return null;
  return kind === "ico" ? extractPngFromIco(bytes) : bytes;
}

export async function renderAppIcon(
  source: Uint8Array,
  options: { size: number; maskable: boolean; background: string },
): Promise<Buffer> {
  const { size, maskable } = options;
  const background = parseHex(options.background);
  // `failOn: "none"`: PNG com CRC ruim, que o navegador abre, também passa. `animated: false`: GIF usa o 1º quadro.
  const input = () => sharp(source, { failOn: "none", animated: false });
  const { isOpaque } = await input().stats();

  if (isOpaque) {
    return input().resize(size, size, { fit: "cover" }).removeAlpha().png().toBuffer();
  }

  const inner = Math.round(size * (maskable ? INNER_MASKABLE : INNER_ANY));
  const drawing = await input()
    .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const composed = await sharp({ create: { width: size, height: size, channels: 4, background: { ...background, alpha: 1 } } })
    .composite([{ input: drawing, gravity: "center" }])
    .png()
    .toBuffer();
  // Em passo separado: no pipeline do sharp o flatten roda antes do composite e o alfa voltaria.
  return sharp(composed).flatten({ background }).png().toBuffer();
}
