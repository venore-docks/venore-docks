/**
 * Gera o pacote do app do Microsoft Teams (Portal do Colaborador como Personal App).
 *
 *   node scripts/build-teams-package.mjs        → dist/teams/portal-colaborador-teams-<versão>.zip
 *
 * Lê teams/{manifest.json,color.png,outline.png}, valida o essencial do manifesto e escreve o
 * ZIP SEM dependência (zlib do Node). Os três arquivos ficam na RAIZ do ZIP, como o Teams exige.
 * Docs: docs/teams-app.md.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = resolve(ROOT, "teams");
const FILES = ["manifest.json", "color.png", "outline.png"];

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validate(m) {
  const errors = [];
  for (const k of ["manifestVersion", "version", "id", "developer", "name", "description", "icons", "accentColor"]) {
    if (m[k] === undefined) errors.push(`campo obrigatório ausente: ${k}`);
  }
  if (m.id && !GUID.test(m.id)) errors.push("id deve ser um GUID");
  if (m.name?.short?.length > 30) errors.push("name.short > 30 caracteres");
  if (m.name?.full?.length > 100) errors.push("name.full > 100 caracteres");
  if (m.description?.short?.length > 80) errors.push("description.short > 80 caracteres");
  if (m.description?.full?.length > 4000) errors.push("description.full > 4000 caracteres");
  for (const k of ["websiteUrl", "privacyUrl", "termsOfUseUrl"]) {
    if (!String(m.developer?.[k] ?? "").startsWith("https://")) errors.push(`developer.${k} deve ser https://`);
  }
  const domains = new Set(m.validDomains ?? []);
  for (const tab of m.staticTabs ?? []) {
    const host = new URL(tab.contentUrl).hostname;
    if (new URL(tab.contentUrl).protocol !== "https:") errors.push(`contentUrl não é https: ${tab.contentUrl}`);
    if (!domains.has(host)) errors.push(`validDomains não contém ${host}`);
    if (!tab.scopes?.includes("personal")) errors.push(`aba "${tab.name}" sem escopo personal`);
  }
  if (!m.staticTabs?.length) errors.push("nenhuma staticTab");
  return errors;
}

function pngSize(buf) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name);
    const comp = deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // versão
    local.writeUInt16LE(0x0800, 6); // nomes em UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(0x00210000, 10); // data fixa (1980-01-01) → build reprodutível
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0x00210000, 12);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const data = Object.fromEntries(await Promise.all(FILES.map(async (f) => [f, await readFile(resolve(SRC, f))])));
const manifest = JSON.parse(data["manifest.json"].toString("utf8"));
const errors = validate(manifest);
const color = pngSize(data["color.png"]);
const outline = pngSize(data["outline.png"]);
if (color.w !== 192 || color.h !== 192) errors.push(`color.png deve ser 192x192 (é ${color.w}x${color.h})`);
if (outline.w !== 32 || outline.h !== 32) errors.push(`outline.png deve ser 32x32 (é ${outline.w}x${outline.h})`);
if (errors.length) {
  console.error("Manifesto/ícones inválidos:\n - " + errors.join("\n - "));
  process.exit(1);
}

const outDir = resolve(ROOT, "dist/teams");
await mkdir(outDir, { recursive: true });
const out = resolve(outDir, `portal-colaborador-teams-${manifest.version}.zip`);
await writeFile(out, zip(FILES.map((name) => ({ name, data: data[name] }))));
console.log(`Pacote gerado: ${out}`);
