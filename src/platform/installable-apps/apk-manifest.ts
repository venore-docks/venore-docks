import { inflateRawSync } from "node:zlib";

// Lê pacote e versão de dentro de um APK, sem ferramenta externa: o APK é um ZIP e o `AndroidManifest.xml` dele é XML
// binário do Android (AXML). O admin só envia o arquivo; versionCode/versionName/pacote saem daqui, então a versão
// anunciada para a casca (/api/native/apps/<key>/latest) é sempre a do APK de verdade.
export type ApkManifestInfo = { packageName: string; versionCode: number; versionName: string };

const MANIFEST_ENTRY = "AndroidManifest.xml";
const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

const SIG_EOCD = 0x06054b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

// Bytes de um arquivo dentro do ZIP (só método 0 = guardado e 8 = deflate, que é o que o Android usa).
function readZipEntry(zip: Buffer, name: string): Buffer | null {
  const minEocd = Math.max(0, zip.length - 22 - 0xffff);
  let eocd = -1;
  for (let offset = zip.length - 22; offset >= minEocd; offset -= 1) {
    if (zip.readUInt32LE(offset) === SIG_EOCD) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0) return null;
  const entries = zip.readUInt16LE(eocd + 10);
  let cursor = zip.readUInt32LE(eocd + 16);
  for (let index = 0; index < entries; index += 1) {
    if (cursor + 46 > zip.length || zip.readUInt32LE(cursor) !== SIG_CENTRAL) return null;
    const method = zip.readUInt16LE(cursor + 10);
    const compressedSize = zip.readUInt32LE(cursor + 20);
    const size = zip.readUInt32LE(cursor + 24);
    const nameLength = zip.readUInt16LE(cursor + 28);
    const extraLength = zip.readUInt16LE(cursor + 30);
    const commentLength = zip.readUInt16LE(cursor + 32);
    const localOffset = zip.readUInt32LE(cursor + 42);
    const entryName = zip.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    cursor += 46 + nameLength + extraLength + commentLength;
    if (entryName !== name) continue;
    if (size > MAX_MANIFEST_BYTES || localOffset + 30 > zip.length || zip.readUInt32LE(localOffset) !== SIG_LOCAL) return null;
    const dataStart = localOffset + 30 + zip.readUInt16LE(localOffset + 26) + zip.readUInt16LE(localOffset + 28);
    const data = zip.subarray(dataStart, dataStart + compressedSize);
    if (data.length !== compressedSize) return null;
    if (method === 0) return Buffer.from(data);
    if (method === 8) return inflateRawSync(data, { maxOutputLength: MAX_MANIFEST_BYTES });
    return null;
  }
  return null;
}

const CHUNK_XML = 0x0003;
const CHUNK_STRING_POOL = 0x0001;
const CHUNK_START_ELEMENT = 0x0102;
const UTF8_FLAG = 1 << 8;
const TYPE_STRING = 0x03;
const TYPE_INT_DEC = 0x10;
const TYPE_INT_HEX = 0x11;
const NO_INDEX = 0xffffffff;

function readStringPool(xml: Buffer, start: number): string[] {
  const count = xml.readUInt32LE(start + 8);
  const utf8 = (xml.readUInt32LE(start + 16) & UTF8_FLAG) !== 0;
  const stringsStart = start + xml.readUInt32LE(start + 20);
  const strings: string[] = [];
  for (let index = 0; index < count; index += 1) {
    let at = stringsStart + xml.readUInt32LE(start + 28 + index * 4);
    if (utf8) {
      // dois comprimentos (UTF-16 e UTF-8), cada um com 1 ou 2 bytes
      at += xml[at] & 0x80 ? 2 : 1;
      let length = xml[at];
      if (length & 0x80) {
        length = ((length & 0x7f) << 8) | xml[at + 1];
        at += 2;
      } else {
        at += 1;
      }
      strings.push(xml.toString("utf8", at, at + length));
    } else {
      let length = xml.readUInt16LE(at);
      if (length & 0x8000) {
        length = ((length & 0x7fff) << 16) | xml.readUInt16LE(at + 2);
        at += 4;
      } else {
        at += 2;
      }
      strings.push(xml.toString("utf16le", at, at + length * 2));
    }
  }
  return strings;
}

// Atributos do primeiro elemento (<manifest>) do AXML.
function readManifestElement(xml: Buffer): ApkManifestInfo | null {
  if (xml.length < 8 || xml.readUInt16LE(0) !== CHUNK_XML) return null;
  let strings: string[] = [];
  let cursor = xml.readUInt16LE(2);
  while (cursor + 8 <= xml.length) {
    const type = xml.readUInt16LE(cursor);
    const headerSize = xml.readUInt16LE(cursor + 2);
    const size = xml.readUInt32LE(cursor + 4);
    if (size < 8) return null;
    if (type === CHUNK_STRING_POOL) strings = readStringPool(xml, cursor);
    if (type === CHUNK_START_ELEMENT) {
      const body = cursor + headerSize;
      if (strings[xml.readUInt32LE(body + 4)] !== "manifest") return null;
      const attributeStart = xml.readUInt16LE(body + 8);
      const attributeSize = xml.readUInt16LE(body + 10);
      const attributeCount = xml.readUInt16LE(body + 12);
      const values = new Map<string, { raw: number; dataType: number; data: number }>();
      for (let index = 0; index < attributeCount; index += 1) {
        const at = body + attributeStart + index * attributeSize;
        values.set(strings[xml.readUInt32LE(at + 4)] ?? "", {
          raw: xml.readUInt32LE(at + 8),
          dataType: xml[at + 15],
          data: xml.readUInt32LE(at + 16),
        });
      }
      const text = (name: string): string | null => {
        const value = values.get(name);
        if (!value) return null;
        const index = value.raw !== NO_INDEX ? value.raw : value.dataType === TYPE_STRING ? value.data : NO_INDEX;
        return strings[index] ?? null;
      };
      const code = values.get("versionCode");
      const versionCode = code && (code.dataType === TYPE_INT_DEC || code.dataType === TYPE_INT_HEX) ? code.data : Number(text("versionCode"));
      const packageName = text("package");
      const versionName = text("versionName") ?? "";
      if (!packageName || !Number.isInteger(versionCode) || versionCode <= 0) return null;
      return { packageName, versionCode, versionName };
    }
    cursor += size;
  }
  return null;
}

// null = não é um APK que dê para ler (arquivo qualquer, ZIP sem manifest, manifest corrompido).
export function readApkManifest(apk: Buffer): ApkManifestInfo | null {
  try {
    const xml = readZipEntry(apk, MANIFEST_ENTRY);
    return xml ? readManifestElement(xml) : null;
  } catch {
    return null;
  }
}
