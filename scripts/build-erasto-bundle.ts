import { JSDOM } from "jsdom";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { IMPORT_EXPORT_FORMAT, IMPORT_EXPORT_FORMAT_VERSION } from "@/contexts/import-export/contracts/types";
import { buildExportZip } from "@/contexts/import-export/zip-codec";

// Ferramenta operacional de uso pontual (mesmo papel de scripts/migrate-nestpro-data.ts): converte o
// mockup do site 2027 do Colégio Erasto Gaertner (HTML em src/content + home em src/pages/Home.jsx)
// num pacote de importação do Venore (zip com manifest.json, formato de /admin/import-export).
// Nada é gravado em banco aqui: o pacote é importado pela rota normal (com sessão e permissões).
//
// Uso:
//   tsx scripts/build-erasto-bundle.ts [--mockup <pasta>] [--out <zip>] [--report <json>]
//
// Imagens: --fotos <pasta> com os arquivos baixados de erasto.com.br/wp-content/uploads (nome =
// caminho com "/" trocado por "__", ex.: 2026__09__IMG_3352-1536x1024.jpg). Só as usadas entram no pacote.
// Sem --fotos, os blocos de imagem ficam de fora e o relatório lista o que faltou.

type Block = { id: string; key: string; slot: string; htmlId: string | null; data: Record<string, unknown>; areas: { key: string; blocks: Block[] }[] };

const args = process.argv.slice(2);
const arg = (name: string, fallback: string) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const MOCKUP = arg("mockup", "C:/dev/erasto-2027");
const OUT_ZIP = arg("out", path.join(process.cwd(), "erasto-site-bundle.zip"));
const OUT_REPORT = arg("report", path.join(process.cwd(), "erasto-site-bundle.report.json"));
const FOTOS = arg("fotos", "");

const report = { pages: [] as string[], skipped: [] as { page: string; what: string }[], todo: [] as { page: string; what: string }[], reviewNotes: [] as { page: string; note: string }[] };

// ---- mídia -----------------------------------------------------------------------------------

type MediaInfo = { rel: string; file: string; contentType: string; bytes: Buffer; checksum: string; width: number | null; height: number | null };
const MEDIA = new Map<string, MediaInfo>();
const USED = new Set<string>();
const UPLOADS = "https://erasto.com.br/wp-content/uploads/";
const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

async function loadMedia() {
  if (!FOTOS) return;
  for (const file of readdirSync(FOTOS)) {
    const extension = file.split(".").pop()?.toLowerCase() ?? "";
    const contentType = CONTENT_TYPES[extension];
    if (!contentType) continue;
    const bytes = readFileSync(path.join(FOTOS, file));
    const meta = await sharp(bytes).metadata().catch(() => null);
    MEDIA.set(file.replace(/__/g, "/"), {
      rel: file.replace(/__/g, "/"),
      file,
      contentType,
      bytes,
      checksum: createHash("sha256").update(bytes).digest("hex"),
      width: meta?.width ?? null,
      height: meta?.height ?? null,
    });
  }
}

// URL absoluta de erasto.com.br ou caminho relativo de uploads → checksum (o importador troca por id).
function media(urlOrRel: string | null | undefined): string | null {
  if (!urlOrRel) return null;
  const rel = urlOrRel.startsWith(UPLOADS) ? urlOrRel.slice(UPLOADS.length) : urlOrRel;
  const found = MEDIA.get(rel);
  if (!found) return null;
  USED.add(rel);
  return found.checksum;
}

const imageBlock = (url: string | null | undefined, alt: string) => {
  const mediaId = media(url);
  return mediaId ? block("core.content.image", { mediaId, alt, width: "full", caption: "" }) : null;
};

const block = (key: string, data: Record<string, unknown>, areas: Block["areas"] = [], htmlId: string | null = null): Block => ({
  id: randomUUID(),
  key,
  slot: "main",
  htmlId,
  data,
  areas,
});
const markdown = (source: string) => block("core.content.markdown", { source: source.trim() });
const button = (label: string, href: string, variant = "default") => block("core.content.button", { label, href, variant });

// ---- links -----------------------------------------------------------------------------------

// "pagina.html#parte" (conteúdo migrado) → "/pagina#parte"; "index.html" → "/".
const route = (url: string) => url.replace(/^index\.html/, "/").replace(/^([a-z0-9-]+)\.html/, "/$1");
const VISIT_HREF = "/agendar-visita";

// ---- HTML → Markdown -------------------------------------------------------------------------

function inline(node: Node): string {
  if (node.nodeType === 3) return (node.textContent ?? "").replace(/\s+/g, " ");
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const inner = () => [...el.childNodes].map(inline).join("");
  switch (tag) {
    case "b":
    case "strong": {
      const text = inner().trim();
      return text ? `**${text}**` : "";
    }
    case "i":
    case "em": {
      const text = inner().trim();
      return text ? `*${text}*` : "";
    }
    case "a": {
      const text = inner().trim();
      const href = route(el.getAttribute("href") ?? "");
      return text && href ? `[${text}](${href})` : text;
    }
    case "br":
      return "  \n";
    case "img":
    case "button":
    case "script":
    case "style":
      return "";
    default:
      return inner();
  }
}

function listMarkdown(list: Element): string {
  const ordered = list.tagName.toLowerCase() === "ol";
  return (
    [...list.children]
      .filter((child) => child.tagName.toLowerCase() === "li")
      .map((li, index) => `${ordered ? `${index + 1}.` : "-"} ${inline(li).trim()}`)
      .join("\n") + "\n\n"
  );
}

function blockMarkdown(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (tag === "p") return `${inline(el).trim()}\n\n`;
  if (tag === "ul" || tag === "ol") return listMarkdown(el);
  if (tag === "h3") return `### ${inline(el).trim()}\n\n`;
  if (tag === "h4" || tag === "h5") return `#### ${inline(el).trim()}\n\n`;
  if (tag === "h2") return `## ${inline(el).trim()}\n\n`;
  if (tag === "blockquote") return `> ${inline(el).trim()}\n\n`;
  const text = inline(el).trim();
  return text ? `${text}\n\n` : "";
}

// ---- elementos → blocos ----------------------------------------------------------------------

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const hasClass = (el: Element, name: string) => el.classList.contains(name);

function tableBlock(table: Element): Block {
  const rows = [...table.querySelectorAll("tr")].map((tr) => [...tr.children].map((cell) => text(cell).replace(/\|/g, "/")).join(" | "));
  const header = table.querySelector("tr th") !== null;
  return block("core.content.table", { rows: rows.join("\n"), header, caption: "" });
}

function cardFrom(el: Element): Block | null {
  const title = text(el.querySelector("b, h3, h4, strong"));
  if (!title) return null;
  const clone = el.cloneNode(true) as Element;
  clone.querySelector("b, h3, h4, strong")?.remove();
  const href = el.tagName.toLowerCase() === "a" ? route(el.getAttribute("href") ?? "") : route(el.querySelector("a")?.getAttribute("href") ?? "");
  return block("core.content.card", {
    mediaId: media(el.querySelector("img")?.getAttribute("src")),
    title,
    description: text(clone) ? textToRichtext(text(clone)) : null,
    href,
    buttonLabel: "",
    tone: "default",
  });
}

// Tiptap (ProseMirror doc) mínimo, só um parágrafo.
function textToRichtext(value: string) {
  return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] };
}

function timelineBlock(list: Element, page: string): Block {
  const items = [...list.querySelectorAll("li")].map((li) => {
    const heading = text(li.querySelector("h3, h4, b"));
    const [year, ...rest] = heading.split(":");
    const description = text(li.querySelector("p"));
    return `${year.trim()} | ${rest.join(":").trim() || year.trim()} | ${description}`;
  });
  report.todo.push({ page, what: "Linha do tempo convertida para o bloco Linha do tempo (o mockup mostrava um ano por vez)." });
  return block("core.content.timeline", { items: items.join("\n") });
}

function convert(nodes: Element[], page: string): Block[] {
  const out: Block[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer.trim()) out.push(markdown(buffer));
    buffer = "";
  };

  for (let index = 0; index < nodes.length; index++) {
    const el = nodes[index];
    const tag = el.tagName.toLowerCase();

    if (hasClass(el, "rev")) {
      report.reviewNotes.push({ page, note: text(el) });
      continue;
    }
    if (hasClass(el, "gal")) {
      flush();
      const photos = [...el.querySelectorAll("button")]
        .map((button) => imageBlock(button.getAttribute("data-full") ?? button.querySelector("img")?.getAttribute("src"), button.querySelector("img")?.getAttribute("alt") ?? ""))
        .filter((photo): photo is Block => photo !== null);
      if (photos.length > 0) out.push(block("core.layout.gallery", { columns: 3, gap: "md", variant: "mural", lightbox: true, aspect: "4-3" }, [{ key: "items", blocks: photos }]));
      else report.todo.push({ page, what: `Galeria com ${el.querySelectorAll("img").length} foto(s) sem arquivo baixado.` });
      continue;
    }
    if (tag === "img" || tag === "figure" || (el.querySelector(":scope > img") !== null && text(el) === "")) {
      flush();
      const img = tag === "img" ? el : el.querySelector("img");
      const photo = imageBlock(img?.getAttribute("src"), img?.getAttribute("alt") ?? "");
      if (photo) out.push(photo);
      else report.todo.push({ page, what: `Imagem sem arquivo baixado: ${img?.getAttribute("src") ?? "?"}` });
      continue;
    }
    if (tag === "table") {
      flush();
      out.push(tableBlock(el));
      continue;
    }
    if (hasClass(el, "scroll")) {
      flush();
      out.push(...convert([...el.children], page));
      continue;
    }
    if (tag === "details" && hasClass(el, "acc")) {
      flush();
      const items: Element[] = [el];
      while (nodes[index + 1] && nodes[index + 1].tagName.toLowerCase() === "details" && hasClass(nodes[index + 1], "acc")) items.push(nodes[++index]);
      out.push(
        block(
          "core.layout.accordion",
          { allowMultiple: false },
          [
            {
              key: "items",
              blocks: items.map((item) => {
                const summary = text(item.querySelector("summary"));
                const body = [...item.children].filter((child) => child.tagName.toLowerCase() !== "summary");
                return block("core.layout.accordion-item", { title: summary }, [{ key: "content", blocks: convert(body, page) }]);
              }),
            },
          ],
        ),
      );
      continue;
    }
    if (hasClass(el, "quick") || hasClass(el, "tiles")) {
      flush();
      const cards = [...el.children].map(cardFrom).filter((card): card is Block => card !== null);
      out.push(block("core.layout.card-grid", { columns: 3 }, [{ key: "items", blocks: cards }]));
      continue;
    }
    if (hasClass(el, "tile")) {
      flush();
      const group: Element[] = [el];
      while (nodes[index + 1] && hasClass(nodes[index + 1], "tile")) group.push(nodes[++index]);
      const cards = group.map(cardFrom).filter((card): card is Block => card !== null);
      out.push(block("core.layout.card-grid", { columns: 3 }, [{ key: "items", blocks: cards }]));
      continue;
    }
    if (hasClass(el, "time")) {
      flush();
      out.push(timelineBlock(el, page));
      continue;
    }
    if (hasClass(el, "split") || hasClass(el, "cols")) {
      flush();
      const columns = [...el.children].slice(0, 4);
      out.push(
        block(
          "core.layout.row",
          { columns: Math.max(1, columns.length), widths: "equal", gap: "lg", align: "start", surface: "none" },
          columns.map((column, i) => ({ key: `col-${i + 1}`, blocks: convert(hasClass(column, "gal") ? [column] : [...column.children], page) })),
        ),
      );
      continue;
    }
    if (hasClass(el, "form")) {
      flush();
      report.todo.push({ page, what: "Formulário (demonstração no mockup): trocar pelo bloco/plugin de formulário com envio real." });
      continue;
    }
    if (hasClass(el, "note")) {
      flush();
      out.push(block("core.content.alert", { title: "Importante", description: text(el), variant: "info", icon: "", titleAlign: "start", href: "", buttonLabel: "" }));
      continue;
    }
    if (hasClass(el, "row") && el.querySelector(".btn, button")) {
      flush();
      out.push(...convert([...el.children], page));
      continue;
    }
    if (hasClass(el, "btn") || (tag === "button" && el.hasAttribute("data-visit"))) {
      flush();
      const isVisit = tag === "button" || el.hasAttribute("data-visit");
      const href = isVisit ? VISIT_HREF : route(el.getAttribute("href") ?? "");
      if (href) out.push(button(text(el), href, hasClass(el, "line") ? "info" : "default"));
      continue;
    }
    if (tag === "div" || tag === "section" || tag === "article") {
      // Contêiner genérico: desce um nível.
      flush();
      out.push(...convert([...el.children], page));
      continue;
    }
    buffer += blockMarkdown(el);
  }
  flush();
  return out;
}

// ---- página ----------------------------------------------------------------------------------

function heroFrom(phead: Element): Block {
  return block("core.content.hero", {
    eyebrow: "",
    title: text(phead.querySelector("h1")),
    subtitle: text(phead.querySelector("p")),
    mediaId: media(phead.getAttribute("style")?.match(/url(([^)]+))/)?.[1]),
    align: "start",
    overlay: "gradient",
    primaryLabel: "",
    primaryHref: "",
    secondaryLabel: "",
    secondaryHref: "",
  });
}

function sectionFrom(section: Element, page: string): Block {
  const container = section.querySelector(":scope > .w") ?? section;
  const children = [...container.children];
  const first = children[0];
  let title = "";
  if (first && first.tagName.toLowerCase() === "h2") {
    title = text(first);
    children.shift();
  }
  const background = hasClass(section, "mist") ? "muted" : hasClass(section, "dark") ? "primary" : "none";
  return block(
    "core.layout.section",
    { background, maxWidth: "7xl", paddingY: "lg", paddingX: "md", title, icon: "", titleAlign: "start" },
    [{ key: "content", blocks: convert(children, page) }],
    section.getAttribute("id"),
  );
}

function pageComposition(slug: string, html: string): { title: string; composition: Block[] } {
  const title = html.match(/^<!--(.*?)-->/)?.[1]?.trim() ?? slug;
  const dom = new JSDOM(`<body>${html.replace(/^<!--.*?-->/, "")}</body>`);
  const composition: Block[] = [];
  for (const el of [...dom.window.document.body.children]) {
    if (hasClass(el, "phead")) composition.push(heroFrom(el));
    else if (hasClass(el, "anchors")) continue; // âncoras viram itens de menu / links do conteúdo
    else if (el.tagName.toLowerCase() === "section") composition.push(sectionFrom(el, slug));
    else if (hasClass(el, "dark")) composition.push(sectionFrom(el, slug));
    else composition.push(...convert([el], slug));
  }
  return { title, composition };
}

// ---- home (escrita à mão a partir de src/pages/Home.jsx) -------------------------------------

function homeComposition(): Block[] {
  const stage = (title: string, ages: string, text: string, href: string, img: string) =>
    block("core.content.card", { mediaId: media(img), title: `${title} (${ages})`, description: textToRichtext(text), href, buttonLabel: "Conhecer", tone: "default" });
  const place = (title: string, description: string, id: string, img: string) =>
    block("core.content.card", { mediaId: media(img), title, description: textToRichtext(description), href: `/estrutura#${id}`, buttonLabel: "", tone: "default" });
  const section = (title: string, children: Block[], background = "none", htmlId: string | null = null) =>
    block("core.layout.section", { background, maxWidth: "7xl", paddingY: "xl", paddingX: "md", title, icon: "", titleAlign: "start" }, [{ key: "content", blocks: children }], htmlId);

  return [
    block("core.content.hero", {
      eyebrow: "Educação cristã no Boqueirão desde 1936",
      title: "Saber, amar e transformar.",
      subtitle: "Por onde começamos? Conheça o colégio, veja os valores de 2027 ou acesse a área da família.",
      mediaId: media("2026/09/IMG_3352-1536x1024.jpg"),
      align: "start",
      overlay: "gradient",
      primaryLabel: "Quero matricular",
      primaryHref: "/matriculas",
      secondaryLabel: "Já sou da família",
      secondaryHref: "/portal",
    }),
    section(
      "",
      [
        markdown(
          "Em 1936, filhos de imigrantes menonitas abriram uma pequena escola com 18 alunos. Hoje são mais de mil. Muita coisa mudou. Professor, aluno, fé e conhecimento continuam no mesmo lugar.\n\n[Conhecer nossa história](/essencia)",
        ),
      ],
      "none",
      "historia",
    ),
    section(
      "Seu filho cresce. O Erasto acompanha.",
      [
        block("core.layout.card-grid", { columns: 4 }, [
          {
            key: "items",
            blocks: [
              stage("Educação Infantil", "2 a 5 anos", "Descobrir o mundo brincando, com carinho, cuidado e incentivo.", "/infantil", "2026/09/IMG_3352-1536x1024.jpg"),
              stage("Fundamental I", "6 a 10 anos", "Abrir as janelas do conhecimento: ler, pesquisar, perguntar e criar.", "/fundamental-1", "2022/10/IMG_9042-Grande.jpeg"),
              stage("Fundamental II", "11 a 14 anos", "Consolidar princípios com alegria, entendimento e fé.", "/fundamental-2", "2022/10/IMG_9452-Grande-e1665434671414.jpeg"),
              stage("Ensino Médio", "15 a 17 anos", "Preparo para os vestibulares mais difíceis e para a vida.", "/medio", "2023/06/em1.jpg"),
            ],
          },
        ]),
      ],
      "muted",
    ),
    section("22.000 m² para chamar de segunda casa", [
      block("core.layout.card-grid", { columns: 3 }, [
        {
          key: "items",
          blocks: [
            place("A biblioteca da árvore", "Cerca de 20.000 livros, com títulos em alemão e inglês.", "biblioteca", "2026/09/IMG_9945-5-1024x683.jpg"),
            place("Chão para correr", "Parquinhos, areia, grama e sombra.", "parquinhos", "2026/09/IMG_9501-2-1024x683.jpg"),
            place("Ginásio e quadras", "860 m² cobertos, mais 1.388 m² ao ar livre.", "ginasio", "2026/09/IMG_9923-2-1024x683.jpg"),
            place("A capela", "Marco histórico da região sul de Curitiba.", "capela", "2026/09/IMG_6976-1024x683.jpg"),
            place("Salas de aula", "Lousa digital, projetor e internet em todas.", "salas", "2026/09/IMG_9487-1024x683.jpg"),
          ],
        },
      ]),
    ]),
    section(
      "Quando a aula termina, o dia continua",
      [
        block("core.layout.card-grid", { columns: 3 }, [
          {
            key: "items",
            blocks: [
              block("core.content.card", { mediaId: media("2022/10/judo-cooltiva-1.jpg"), title: "Cooltiva", description: textToRichtext("Ballet, judô, futsal, vôlei, ginástica, jazz e música."), href: "/extracurriculares", buttonLabel: "", tone: "default" }),
              block("core.content.card", { mediaId: media("2022/09/ingles-bego-300x254.jpg"), title: "Be&Go", description: textToRichtext("Inglês e alemão, também para quem não é aluno."), href: "/extracurriculares#bego", buttonLabel: "", tone: "default" }),
              block("core.content.card", { mediaId: media("2026/09/IMG_9501-2-1536x1024.jpg"), title: "Período Ampliado", description: textToRichtext("Dia mais longo, no ritmo da criança, até o 5º ano."), href: "/alimentacao#ampliado", buttonLabel: "", tone: "default" }),
            ],
          },
        ]),
      ],
      "muted",
    ),
    block(
      "core.layout.gallery",
      { columns: 4, gap: "sm", variant: "grid", lightbox: true, aspect: "3-2" },
      [
        {
          key: "items",
          blocks: ["IMG_1998-1", "IMG_6989", "IMG_2029-4", "Foto-4-depois-1", "IMG_9932-4", "IMG_1991-1", "IMG_9905-1", "IMG_7001"]
            .map((n) => imageBlock(`2026/09/${n}-768x512.jpg`, ""))
            .filter((b): b is Block => b !== null),
        },
      ],
    ),
    section("Fé que se vive todos os dias", [
      imageBlock("2023/06/capela.jpg", "Capela do Erasto ao entardecer") ?? markdown(""),
      markdown("Cada manhã e cada tarde começam com uma meditação bíblica. A capelania cuida de alunos, pais e equipe.\n\n[Herança e Presença](/heranca)"),
    ]),
    section(
      "Quem vive o Erasto",
      [
        block("core.layout.card-grid", { columns: 2 }, [
          {
            key: "items",
            blocks: [
              ["A melhor escolha que fiz para minha filha! Cada dia ela aprende coisas diferentes e se sente super à vontade na escola!", "Silvia Karoline Miranda"],
              ["Estou amando a escola! Excelente estrutura pra educação infantil, com bastante grama, areia… Professores excelentes e um ensino ótimo!", "Thamyris Lima de Oliveira Smanioto"],
              ["Colégio com princípios cristãos, ensino bilíngue, professores atenciosos e acessíveis.", "Eliane Pereira"],
              ["O melhor colégio de Curitiba! Profissionais dedicados e muito capacitados e a infraestrutura é sem comparação!", "Ana Lara"],
            ].map(([quote, author]) => block("core.content.card", { mediaId: null, title: author, description: textToRichtext(`“${quote}”`), href: "", buttonLabel: "", tone: "default" })),
          },
        ]),
      ],
      "muted",
    ),
    block("core.content.cta", { title: "Venha sentir de perto.", description: "Matrículas 2027 abertas, com vagas limitadas.", buttonLabel: "Agendar visita", buttonHref: VISIT_HREF, background: "primary" }),
  ];
}

// ---- pacote ----------------------------------------------------------------------------------

async function main() {
  await loadMedia();
  const contentDir = path.join(MOCKUP, "src", "content");
  const files = readdirSync(contentDir).filter((name) => name.endsWith(".html")).sort();

  const entries: Record<string, unknown>[] = [];
  const now = new Date().toISOString();
  const entry = (slug: string, title: string, composition: Block[]) => ({
    ref: slug,
    categoryKey: null,
    tagKeys: ["page"],
    title,
    slug,
    status: "published",
    scheduledPublishAt: null,
    scheduledArchiveAt: null,
    visibility: "public",
    data: { blocks: composition },
    mediaRef: null,
    authorEmail: null,
    publishedAt: now,
  });

  entries.push(entry("home", "Início", homeComposition()));
  const slugs = new Set<string>(["home"]);
  for (const file of files) {
    const slug = file.replace(/\.html$/, "");
    const { title, composition } = pageComposition(slug, readFileSync(path.join(contentDir, file), "utf-8"));
    entries.push(entry(slug, title, composition));
    slugs.add(slug);
    report.pages.push(slug);
  }

  // Menu: MENU do site.js (grupo → itens "/slug#âncora").
  const site = (await import(pathToFileURL(path.join(MOCKUP, "src", "lib", "site.js")).href)) as { MENU: [string, string, [string, string][]][] };
  let counter = 0;
  const menuItems: Record<string, unknown>[] = [];
  site.MENU.forEach(([group, , links], groupIndex) => {
    const groupId = `grupo-${++counter}`;
    menuItems.push({ exportId: groupId, parentExportId: null, label: group, order: groupIndex, isVisible: true, icon: null, targetType: "label", contentRef: null, anchor: null, routePath: null, requiredPermissionKey: null, externalUrl: null, openInNewTab: false });
    links.forEach(([label, url], linkIndex) => {
      const [slugPart, anchor] = url.replace(/^\//, "").split("#");
      if (!slugs.has(slugPart)) {
        report.skipped.push({ page: "menu", what: `${group} › ${label}: página "${slugPart}" não existe no pacote.` });
        return;
      }
      menuItems.push({ exportId: `item-${++counter}`, parentExportId: groupId, label, order: linkIndex, isVisible: true, icon: null, targetType: "content", contentRef: slugPart, anchor: anchor ?? null, routePath: null, requiredPermissionKey: null, externalUrl: null, openInNewTab: false });
    });
  });

  const manifest = {
    format: IMPORT_EXPORT_FORMAT,
    formatVersion: IMPORT_EXPORT_FORMAT_VERSION,
    exportedAt: now,
    mediaCategories: FOTOS ? [{ name: "Site" }] : [],
    mediaAssets: [...USED].map((rel) => {
      const m = MEDIA.get(rel)!;
      return { ref: m.checksum, filename: m.file.split("__").pop()!, contentType: m.contentType, size: m.bytes.byteLength, width: m.width, height: m.height, alt: null, checksum: m.checksum, visibility: "public", categoryName: "Site", file: `assets/${m.checksum}-${m.file}` };
    }),
    contentTypes: [{ key: "page", name: "Página", description: "Páginas do site institucional." }],
    categories: [],
    entries,
    menus: [
      { key: "main", name: "Menu principal", location: "main", scopePath: null, items: menuItems },
      { key: "sitemap", name: "Rodapé", location: "sitemap", scopePath: null, items: menuItems },
    ],
  };

  writeFileSync(OUT_ZIP, buildExportZip(manifest, [...USED].map((rel) => { const m = MEDIA.get(rel)!; return { path: `assets/${m.checksum}-${m.file}`, data: m.bytes }; })));
  writeFileSync(OUT_REPORT, JSON.stringify(report, null, 2));
  console.log(`pacote: ${OUT_ZIP}\nrelatório: ${OUT_REPORT}\n${entries.length} entradas, ${menuItems.length} itens de menu, ${report.reviewNotes.length} notas de revisão, ${report.todo.length} pendências; ${USED.size} imagens no pacote.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
