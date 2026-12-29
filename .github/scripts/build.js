#!/usr/bin/env node
// builds the files of public/ that are not written by hand: the docs from zunk's doc folder,
// 404.html and sitemap.xml. all of them get the header and the footer of src/web/layout.html,
// which the server puts around the other pages.
//
// usage: build.js <zunk folder> <version>
//   build.js ../zunk 0.1.0
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { render, esc } = require("./markdown.js");

const ROOT = path.resolve(__dirname, "..", "..");
const PUBLIC = path.join(ROOT, "public");

// these guides ship together, starting with the tabbed terminal
const TERMINAL = [
  { file: "status.md", to: "status.html", name: "Status providers", about: "Show live status above the conversation and write a status provider for a zunk extension." },
  { file: "themes.md", to: "themes.html", name: "Themes", about: "Choose a terminal palette or add a theme to a zunk extension." },
];

// every page of the docs, in the order they are listed. a file of the doc folder that is not
// here is refused, so that none is forgotten
const DOCS = [
  { file: "guide.md", to: "index.html", name: "Guide", about: "Start a zunk session, connect a model, run commands and configure project settings and permissions." },
  { file: "extensions.md", to: "extensions.html", name: "Writing extensions", about: "Write a zunk extension in mevl. Declare permissions, add commands and views, or replace a built-in extension." },
  ...TERMINAL,
  { file: "lsp.md", to: "languages.html", name: "Language servers", about: "Connect zunk to a language server to check for errors, find definitions and look up references." },
  { file: "skills.md", to: "skills.html", name: "Skills", about: "Find out where zunk looks for SKILL.md files and how to enable and load skills." },
  { file: "notes.md", to: "notes.html", name: "Project notes", about: "Save notes for later zunk sessions in the same project. Review suggestions, edit notes or remove them." },
  { file: "mcp.md", to: "mcp.html", name: "MCP servers", about: "Connect zunk to MCP servers over stdio or HTTP and review the tools they provide." },
  { file: "architecture.md", to: "architecture.html", name: "Architecture", about: "Learn how zunk records sessions, loads extensions, checks permissions and sends requests to models." },
];

const address = (doc) => "/docs/" + (doc.to === "index.html" ? "" : doc.to);

// a page in the layout, with the names page.mach also knows
function whole(layout, page, version) {
  const values = { title: page.title, about: page.about, path: page.path, version: version ? "v" + version : "" };
  return layout.replace(/\{\{([^}]+)\}\}/g, (_, name) => {
    if (name === "body") { return page.body; }
    if (name.startsWith("current:")) { return name === "current:" + page.name ? ' aria-current="page"' : ""; }
    if (!(name in values)) { throw new Error("the layout has an unknown name: " + name); }
    return esc(values[name]);
  });
}

// the address of a link in a doc: another page here, or the file on github as of the release
function href(from, version, known, catalog) {
  return (target) => {
    if (/^https?:/.test(target)) { return target; }
    const [file, anchor] = target.split("#");
    const doc = file === "" ? from : catalog.find((d) => d.file === path.posix.normalize(file));
    if (doc) {
      if (anchor) { known.push({ from: from.file, doc: doc.file, anchor }); }
      return (doc === from && anchor ? "" : address(doc)) + (anchor ? "#" + anchor : "");
    }
    const inside = path.posix.normalize("doc/" + file);
    if (inside.startsWith("..")) { throw new Error(from.file + " links out of the repository: " + target); }
    return "https://github.com/briar-systems/zunk/blob/v" + version + "/" + inside + (anchor ? "#" + anchor : "");
  };
}

function docs(layout, source, version) {
  const there = fs.readdirSync(source).filter((f) => f.endsWith(".md")).sort();
  const terminal = TERMINAL.some((d) => there.includes(d.file));
  const catalog = terminal ? DOCS : DOCS.filter((d) => !TERMINAL.includes(d));
  const listed = catalog.map((d) => d.file).sort();
  if (listed.join() !== there.join()) { throw new Error("the docs listed are " + listed + ", but the folder has " + there); }

  const links = [];
  const pages = catalog.map((doc) => ({ doc, ...render(fs.readFileSync(path.join(source, doc.file), "utf8"), doc.file, href(doc, version, links, catalog)) }));
  for (const { from, doc, anchor } of links) {
    if (!pages.find((p) => p.doc.file === doc).ids.has(anchor)) { throw new Error(from + " links to a heading that is not there: " + doc + "#" + anchor); }
  }

  fs.rmSync(path.join(PUBLIC, "docs"), { recursive: true, force: true });
  fs.mkdirSync(path.join(PUBLIC, "docs"), { recursive: true });
  for (const { doc, html, headings } of pages) {
    const list = catalog.map((d) => '<li><a href="' + address(d) + '"' + (d === doc ? ' aria-current="page"' : "") + ">" + esc(d.name) + "</a></li>").join("\n");
    const inPage = headings.filter((h) => h.level <= 3).map((h) => '<li><a' + (h.level === 3 ? ' class="sub"' : "") + ' href="#' + h.id + '">' + esc(h.text) + "</a></li>").join("\n");
    const body = `<div class="docs">
<a class="skip" href="#article">Skip to article</a>
<nav class="docs-chapters" aria-label="Docs">
<h2 class="label"><span class="chip chip-green" aria-hidden="true"></span>Docs <span class="version">v${esc(version)}</span></h2>
<button type="button" class="toggle" aria-expanded="false" aria-controls="chapters">Docs <span class="version">v${esc(version)}</span></button>
<ul id="chapters">
${list}
</ul>
</nav>
<article id="article">
${html}
</article>
<nav class="docs-outline" aria-label="On this page">
<h2 class="label">On this page</h2>
<button type="button" class="toggle" aria-expanded="false" aria-controls="sections">On this page</button>
<ul id="sections">
${inPage}
</ul>
</nav>
</div>`;
    const page = { name: "docs", path: address(doc), title: doc.name + " - zunk docs", about: doc.about, body };
    fs.writeFileSync(path.join(PUBLIC, "docs", doc.to), whole(layout, page, version));
  }
  return catalog;
}

// the paths of the pages the server renders, from the table it has them in
function rendered() {
  const table = fs.readFileSync(path.join(ROOT, "src/web/page.mach"), "utf8");
  return Array.from(table.matchAll(/Page\{\s*name: "[^"]+",\s*path: "([^"]+)"/g), (m) => m[1]);
}

function main([source, version]) {
  if (!source || !/^\d+\.\d+\.\d+/.test(version || "")) { throw new Error("usage: build.js <zunk folder> <version>"); }
  const layout = fs.readFileSync(path.join(ROOT, "src/web/layout.html"), "utf8");
  const catalog = docs(layout, path.join(source, "doc"), version);

  const missing = { name: "", path: "/404", title: "Page not found - zunk", about: "Return to the zunk home page or open the docs.", body: fs.readFileSync(path.join(ROOT, "src/web/missing.html"), "utf8") };
  fs.writeFileSync(path.join(PUBLIC, "404.html"), whole(layout, missing, version));

  const paths = [...rendered(), ...catalog.map(address)];
  fs.writeFileSync(path.join(PUBLIC, "sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + paths.map((p) => "<url><loc>https://zunk.dev" + p + "</loc></url>\n").join("") + "</urlset>\n");
  console.log("built " + catalog.length + " docs pages, 404.html and a sitemap of " + paths.length + " pages for zunk " + version);
}

main(process.argv.slice(2));
