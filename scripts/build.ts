import { Glob } from "bun";
import { existsSync } from "fs";
import { mkdir, rm, cp } from "fs/promises";
import { join, dirname, basename, extname } from "path";
const DIST = "dist";

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatListDate(dateStr: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const month = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ][date.getUTCMonth()];
  return `${String(date.getUTCDate()).padStart(2, "0")} ${month} ${String(date.getUTCFullYear()).slice(-2)}`;
}

// Simple template engine
function render(template: string, data: Record<string, unknown>): string {
  let result = template;

  // Raw/unescaped {{{ }}}
  result = result.replace(/\{\{\{\s*(\w+)\s*\}\}\}/g, (_, key) => {
    return String(data[key] ?? "");
  });

  // Escaped {{ }}
  result = result.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    const val = data[key] ?? "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  });

  return result;
}

// Parse frontmatter
function parseFrontmatter(content: string): {
  data: Record<string, string>;
  content: string;
} {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { data: {}, content };

  const data: Record<string, string> = {};
  match[1].split("\n").forEach((line) => {
    const [key, ...rest] = line.split(":");
    if (key && rest.length) {
      data[key.trim()] = rest
        .join(":")
        .trim()
        .replace(/^["']|["']$/g, "");
    }
  });

  return { data, content: match[2] };
}

// Load templates
async function loadTemplates(): Promise<Record<string, string>> {
  const templates: Record<string, string> = {};
  const glob = new Glob("_*.html");

  for await (const path of glob.scan("pages")) {
    const name = basename(path, ".html").slice(1);
    templates[name] = await Bun.file(`pages/${path}`).text();
  }

  return templates;
}

// Generate HTML
export async function generateHTML() {
  console.log("Generating HTML...");

  // Clean and create dist
  if (existsSync(DIST)) await rm(DIST, { recursive: true });
  await mkdir(DIST, { recursive: true });

  const templates = await loadTemplates();
  const baseData = { year: new Date().getFullYear() };

  // Process pages (html and md)
  const pagesGlob = new Glob("**/*.{html,md}");
  for await (const path of pagesGlob.scan("pages")) {
    if (basename(path).startsWith("_")) continue;

    const ext = extname(path);
    const raw = await Bun.file(`pages/${path}`).text();
    const { data, content } = parseFrontmatter(raw);

    const rendered =
      ext === ".md" ? Bun.markdown.html(content, { autolinks: true }) : content;

    let outPath: string;
    if (data.permalink) {
      outPath = data.permalink.endsWith("/")
        ? `${data.permalink}index.html`
        : data.permalink;
    } else if (ext === ".md") {
      outPath = path.replace(".md", "/index.html");
    } else {
      outPath = path;
    }

    const layoutName = data.layout || "default";
    const html = templates[layoutName]
      ? render(templates[layoutName], {
          content: rendered,
          ...baseData,
          ...data,
        })
      : rendered;

    const fullPath = join(DIST, outPath);
    await mkdir(dirname(fullPath), { recursive: true });
    await Bun.write(fullPath, html);
  }

  // Process notes
  const notesMeta: {
    title: string;
    slug: string;
    date: string;
    coverImage: string;
  }[] = [];

  if (existsSync("notes")) {
    const notesGlob = new Glob("*.md");
    for await (const path of notesGlob.scan("notes")) {
      const raw = await Bun.file(`notes/${path}`).text();
      const { data, content } = parseFrontmatter(raw);
      const slug = data.slug || basename(path, ".md");

      // Use the first image as the detail cover and listing preview.
      const coverMatch = content.match(/^!\[.*?\]\((.*?)\)/m);
      const coverImage = coverMatch ? coverMatch[1] : "";
      const noteContent = coverMatch
        ? content.replace(coverMatch[0], "").trimStart()
        : content;

      if (data.published === "true") {
        notesMeta.push({
          title: data.title || slug,
          slug,
          date: data.date || "",
          coverImage,
        });
      }

      const rendered = Bun.markdown.html(noteContent, { autolinks: true });
      const displayDate = formatDate(data.date || "");

      const html = render(templates["note"] || templates["default"], {
        content: rendered,
        title: data.title || slug,
        ...baseData,
        ...data,
        date: displayDate,
        coverImageHTML: coverImage
          ? `<img class="note-cover" src="${coverImage}" alt="" />`
          : "",
      });

      const fullPath = join(DIST, `notes/${slug}/index.html`);
      await mkdir(dirname(fullPath), { recursive: true });
      await Bun.write(fullPath, html);
    }

    // Copy attachments to dist
    if (existsSync("notes/attachments")) {
      await cp("notes/attachments", join(DIST, "notes/attachments"), {
        recursive: true,
      });
    }
  }

  // Generate all notes page
  notesMeta.sort((a, b) => (b.date > a.date ? 1 : -1));

  const listHTML = notesMeta
    .map((note) => {
      const imageHTML = note.coverImage
        ? `<img class="note-list-image" src="${note.coverImage}" alt="" loading="lazy" decoding="async" />`
        : "";
      return `<li><a href="/notes/${note.slug}/"><h2 class="note-list-title">${note.title}</h2><span class="note-list-rule" aria-hidden="true"></span><time class="note-list-date" datetime="${note.date}">${formatListDate(note.date)}</time>${imageHTML}</a></li>`;
    })
    .join("\n");

  if (templates["notes"]) {
    const listingHTML = render(templates["notes"], {
      content: listHTML || '<li class="notes-empty">No notes yet.</li>',
      ...baseData,
    });
    const listingPath = join(DIST, "notes/index.html");
    await mkdir(dirname(listingPath), { recursive: true });
    await Bun.write(listingPath, listingHTML);
  }

  // Copy public assets
  if (existsSync("public")) {
    await cp("public", DIST, { recursive: true });
  }

  // Copy styles
  if (existsSync("styles")) {
    await cp("styles", join(DIST, "styles"), { recursive: true });
  }

  // Compile JS
  if (existsSync("js")) {
    await mkdir(join(DIST, "js"), { recursive: true });
    const jsResult = await Bun.build({
      entrypoints: ["js/main.ts"],
      outdir: join(DIST, "js"),
      format: "iife",
      minify: true,
    });
    if (!jsResult.success) {
      console.error("JS build failed:", jsResult.logs);
    }

  }

  console.log("HTML generated");
}

if (import.meta.main) {
  await generateHTML();
}
