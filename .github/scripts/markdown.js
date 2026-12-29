// the markdown zunk's docs are written in, as html: headings, paragraphs, lists, tables, fenced
// code and quotes. raw html and anything else it does not know is refused, so that a page never
// shows its source by accident
"use strict";

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// a heading's anchor, by github's rule, since the docs link to each other's headings as on github
function slug(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
}

// text outside links: code spans as written, then bold and emphasis
function spans(text) {
  return text.split(/(`[^`]+`)/).map((part) => {
    if (part.length > 1 && part.startsWith("`") && part.endsWith("`")) { return "<code>" + esc(part.slice(1, -1)) + "</code>"; }
    return esc(part)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  }).join("");
}

// inline markdown: links first, since a link's text may hold a code span, then what is between them
function inline(text, href) {
  const coded = Array.from(text.matchAll(/`[^`]+`/g), (m) => [m.index, m.index + m[0].length]);
  let out = "";
  let from = 0;
  for (const m of text.matchAll(/\[((?:`[^`]*`|[^\]`])+)\]\(([^)\s]+)\)/g)) {
    if (coded.some(([a, b]) => m.index > a && m.index < b)) { continue; }
    out += spans(text.slice(from, m.index)) + '<a href="' + esc(href(m[2])) + '">' + spans(m[1]) + "</a>";
    from = m.index + m[0].length;
  }
  return out + spans(text.slice(from));
}

// match shell comments at word boundaries, not in quoted arguments or URL fragments
const SHELL = /(?<!\S)(#.*$)|("(?:[^"\\]|\\.)*"|'[^']*')/gm;
const MEVL = /\b(use|fun|var|val|type|def|if|or|for|in|do|end|ret|and|not|is|nil|true|false|fail|try)\b/;

// only a shell list with a description on every line is a reference rather than a script
function commands(lines) {
  const items = [];
  for (const line of lines) {
    const comment = Array.from(line.matchAll(SHELL)).find((m) => m[1]);
    if (!comment) { return null; }
    const command = line.slice(0, comment.index).trimEnd();
    const description = comment[1].slice(1).trim();
    if (!command || !description) { return null; }
    items.push("<dt><code>" + highlight("sh", command) + "</code></dt><dd>" + esc(description) + "</dd>");
  }
  return '<dl class="commands">' + items.join("\n") + "</dl>";
}

function code(lang, lines) {
  if (lang === "sh" && lines.length > 1) {
    const list = commands(lines);
    if (list) { return list; }
  }
  return "<pre><code>" + highlight(lang, lines.join("\n")) + "</code></pre>";
}

// code with its comments, strings and keywords marked. a block without a language is mevl when it
// has a line that only mevl has
function highlight(lang, text) {
  const isMevl = lang === "mevl" || (lang === "" && /^\s*(use [a-z]+\.|fun \w+\(|role\.|var \w+:)/m.test(text));
  if (!isMevl && lang !== "toml" && lang !== "sh") { return esc(text); }
  const token = lang === "sh" ? SHELL : new RegExp('(#.*$)|("(?:[^"\\\\]|\\\\.)*")' + (isMevl ? "|" + MEVL.source : ""), "gm");
  let out = "";
  let from = 0;
  for (const m of text.matchAll(token)) {
    if (m[1] && lang === "toml" && m.index > 0 && !/\s/.test(text[m.index - 1])) { continue; }
    const tag = m[1] ? "em" : m[2] ? "i" : "b";
    out += esc(text.slice(from, m.index)) + "<" + tag + ">" + esc(m[0]) + "</" + tag + ">";
    from = m.index + m[0].length;
  }
  return out + esc(text.slice(from));
}

function cells(row) {
  return row.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

// render a page
// markdown: its text, which opens with a # title
// where:    its name, for messages
// href:     gives the address a link is served at, or throws when there is none
// returns { title, html, headings: [{ id, text, level }], ids }
function render(markdown, where, href) {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const say = (text) => inline(text, href);
  const out = [];
  const headings = [];
  const ids = new Set();
  let title = null;
  let i = 0;
  const isItem = (l) => /^\s*([-*]|\d+\.) /.test(l);
  const isStart = (l) => /^(#{1,4} |```|> |\|)/.test(l) || isItem(l);

  function list() {
    const indent = lines[i].search(/\S/);
    const ordered = /^\s*\d/.test(lines[i]);
    const items = [];
    while (i < lines.length && isItem(lines[i]) && lines[i].search(/\S/) === indent) {
      let text = lines[i].replace(/^\s*([-*]|\d+\.) /, "");
      let nested = "";
      i++;
      while (i < lines.length && lines[i].trim() !== "" && lines[i].search(/\S/) > indent) {
        if (isItem(lines[i])) { nested += list(); } else { text += " " + lines[i].trim(); i++; }
      }
      items.push("<li>" + say(text) + nested + "</li>");
    }
    return ordered ? "<ol>" + items.join("") + "</ol>" : "<ul>" + items.join("") + "</ul>";
  }

  while (i < lines.length) {
    const line = lines[i];
    const h = /^(#{1,4}) (.+)$/.exec(line);
    if (line.trim() === "") { i++; }
    else if (h && h[1].length === 1) {
      if (title !== null) { throw new Error(where + ": a page has one # heading"); }
      title = h[2].trim();
      out.push("<h1>" + say(title) + "</h1>");
      i++;
    } else if (h) {
      const level = h[1].length;
      let id = slug(h[2]);
      for (let n = 1; ids.has(id); n++) { id = slug(h[2]) + "-" + n; }
      ids.add(id);
      headings.push({ id, text: h[2].replace(/`/g, ""), level });
      out.push("<h" + level + ' id="' + id + '"><a class="anchor" href="#' + id + '">' + say(h[2]) + "</a></h" + level + ">");
      i++;
    } else if (line.startsWith("```")) {
      const body = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) { body.push(lines[i]); i++; }
      if (i === lines.length) { throw new Error(where + ": a code block is never closed"); }
      i++;
      out.push(code(line.slice(3).trim(), body));
    } else if (line.startsWith("> ")) {
      const quoted = [];
      while (i < lines.length && lines[i].startsWith(">")) { quoted.push(lines[i].replace(/^> ?/, "")); i++; }
      out.push("<blockquote><p>" + say(quoted.join(" ")) + "</p></blockquote>");
    } else if (isItem(line)) {
      out.push(list());
    } else if (line.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) { rows.push(lines[i]); i++; }
      if (rows.length < 3 || !/^\|[\s:|-]+\|$/.test(rows[1].trim())) { throw new Error(where + ": a table needs a header, a rule under it and a row"); }
      const cell = (tag) => (c) => "<" + tag + ">" + say(c) + "</" + tag + ">";
      out.push('<div class="scroll"><table><thead><tr>' + cells(rows[0]).map(cell("th")).join("") + "</tr></thead>\n<tbody>"
        + rows.slice(2).map((r) => "<tr>" + cells(r).map(cell("td")).join("") + "</tr>").join("\n") + "</tbody></table></div>");
    } else if (/^\s*<|^( {4}|\t)|^(---|===)/.test(line)) {
      throw new Error(where + ": this kind of markdown is not known: " + line);
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() !== "" && (para.length === 0 || !isStart(lines[i]))) { para.push(lines[i].trim()); i++; }
      out.push("<p>" + say(para.join(" ")) + "</p>");
    }
  }
  if (title === null) { throw new Error(where + ": a page opens with its # title"); }
  return { title, html: out.join("\n"), headings, ids };
}

module.exports = { render, esc, slug };
