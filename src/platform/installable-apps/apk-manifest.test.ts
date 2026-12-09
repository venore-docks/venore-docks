import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readApkManifest } from "./apk-manifest";

// APK mínimo montado à mão: ZIP com um AndroidManifest.xml em XML binário (AXML) cujo <manifest> tem os
// atributos que o Android grava (package, versionCode como inteiro, versionName como texto).
function u16(value: number): Buffer {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value);
  return buffer;
}
function u32(value: number): Buffer {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0);
  return buffer;
}

function stringPool(strings: string[], utf8: boolean): Buffer {
  const encoded = strings.map((text) => {
    if (utf8) {
      const bytes = Buffer.from(text, "utf8");
      return Buffer.concat([Buffer.from([text.length, bytes.length]), bytes, Buffer.from([0])]);
    }
    return Buffer.concat([u16(text.length), Buffer.from(text, "utf16le"), u16(0)]);
  });
  const offsets: number[] = [];
  let offset = 0;
  for (const item of encoded) {
    offsets.push(offset);
    offset += item.length;
  }
  let data = Buffer.concat(encoded);
  if (data.length % 4) data = Buffer.concat([data, Buffer.alloc(4 - (data.length % 4))]);
  const headerSize = 28;
  const stringsStart = headerSize + strings.length * 4;
  const size = stringsStart + data.length;
  return Buffer.concat([
    u16(0x0001), u16(headerSize), u32(size), u32(strings.length), u32(0), u32(utf8 ? 1 << 8 : 0), u32(stringsStart), u32(0),
    ...offsets.map(u32),
    data,
  ]);
}

type Attr = { name: number; raw: number; dataType: number; data: number };
function startElement(name: number, attrs: Attr[]): Buffer {
  const attributes = attrs.map((attr) =>
    Buffer.concat([u32(0xffffffff), u32(attr.name), u32(attr.raw), u16(8), Buffer.from([0, attr.dataType]), u32(attr.data)]),
  );
  const body = Buffer.concat([u32(0xffffffff), u32(name), u16(20), u16(20), u16(attrs.length), u16(0), u16(0), u16(0), ...attributes]);
  return Buffer.concat([u16(0x0102), u16(16), u32(16 + body.length), u32(1), u32(0xffffffff), body]);
}

function manifestXml(options: { utf8?: boolean; elementName?: string; versionCode?: number } = {}): Buffer {
  const strings = [options.elementName ?? "manifest", "package", "versionCode", "versionName", "br.edu.fem.colabora", "1.2.0"];
  const pool = stringPool(strings, options.utf8 ?? false);
  const element = startElement(0, [
    { name: 1, raw: 4, dataType: 0x03, data: 4 },
    { name: 2, raw: 0xffffffff, dataType: 0x10, data: options.versionCode ?? 7 },
    { name: 3, raw: 5, dataType: 0x03, data: 5 },
  ]);
  const body = Buffer.concat([pool, element]);
  return Buffer.concat([u16(0x0003), u16(8), u32(8 + body.length), body]);
}

function zip(entries: { name: string; content: Buffer; deflate?: boolean }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const data = entry.deflate === false ? entry.content : deflateRawSync(entry.content);
    const method = entry.deflate === false ? 0 : 8;
    const local = Buffer.concat([
      u32(0x04034b50), u16(20), u16(0), u16(method), u16(0), u16(0), u32(0), u32(data.length), u32(entry.content.length),
      u16(name.length), u16(0), name, data,
    ]);
    centrals.push(
      Buffer.concat([
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(method), u16(0), u16(0), u32(0), u32(data.length), u32(entry.content.length),
        u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name,
      ]),
    );
    locals.push(local);
    offset += local.length;
  }
  const central = Buffer.concat(centrals);
  const eocd = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(central.length), u32(offset), u16(0)]);
  return Buffer.concat([...locals, central, eocd]);
}

describe("readApkManifest", () => {
  it("lê pacote, versionCode e versionName do AndroidManifest.xml (deflate, strings UTF-16)", () => {
    const apk = zip([
      { name: "classes.dex", content: Buffer.from("dex\n035") },
      { name: "AndroidManifest.xml", content: manifestXml() },
    ]);
    expect(readApkManifest(apk)).toEqual({ packageName: "br.edu.fem.colabora", versionCode: 7, versionName: "1.2.0" });
  });

  it("aceita manifest guardado sem compressão e strings UTF-8", () => {
    const apk = zip([{ name: "AndroidManifest.xml", content: manifestXml({ utf8: true }), deflate: false }]);
    expect(readApkManifest(apk)).toEqual({ packageName: "br.edu.fem.colabora", versionCode: 7, versionName: "1.2.0" });
  });

  it("recusa o que não é APK: arquivo qualquer, ZIP sem manifest, primeiro elemento que não é <manifest>, versão 0", () => {
    expect(readApkManifest(Buffer.from("isto não é um zip"))).toBeNull();
    expect(readApkManifest(zip([{ name: "foto.png", content: Buffer.from("png") }]))).toBeNull();
    expect(readApkManifest(zip([{ name: "AndroidManifest.xml", content: manifestXml({ elementName: "application" }) }]))).toBeNull();
    expect(readApkManifest(zip([{ name: "AndroidManifest.xml", content: manifestXml({ versionCode: 0 }) }]))).toBeNull();
    expect(readApkManifest(zip([{ name: "AndroidManifest.xml", content: Buffer.from("<manifest/>") }]))).toBeNull();
  });
});
