import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { decodableIconBytes, renderAppIcon } from "./icon-render";

// O "Ícone do app (PWA)" da FEM é um PNG de 4500x4500: o ícone precisa sair no tamanho pedido, sem alfa.
const solid = (size: number) =>
  sharp({ create: { width: size, height: size, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 1 } } }).png().toBuffer();

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [data[offset], data[offset + 1], data[offset + 2]];
}

describe("renderAppIcon", () => {
  it("sai no tamanho pedido, em PNG e sem canal alfa (180, 192, 512, maskable)", async () => {
    const source = await solid(3000);
    for (const [size, maskable] of [[180, false], [192, false], [512, false], [512, true]] as const) {
      const meta = await sharp(await renderAppIcon(source, { size, maskable, background: "#171717" })).metadata();
      expect(meta).toMatchObject({ format: "png", width: size, height: size, hasAlpha: false });
    }
  });

  it("imagem opaca ocupa o quadrado todo; com transparência, vai centralizada sobre a cor de fundo", async () => {
    expect(await pixel(await renderAppIcon(await solid(800), { size: 512, maskable: true, background: "#000000" }), 2, 2)).toEqual([200, 30, 30]);
    const transparent = await sharp({ create: { width: 600, height: 300, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.9 } } })
      .png()
      .toBuffer();
    const icon = await renderAppIcon(transparent, { size: 512, maskable: true, background: "#123456" });
    expect(await pixel(icon, 3, 3)).toEqual([0x12, 0x34, 0x56]);
  });
});

describe("decodableIconBytes", () => {
  it("PNG passa como está; formato desconhecido = null", async () => {
    const png = await solid(16);
    expect(decodableIconBytes(png)).toBe(png);
    expect(decodableIconBytes(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});
