// checks the pages as they are served: every link and file they name exists, and nothing needs
// what the server's content security policy forbids. build.js has to have run before
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { render } = require("../.github/scripts/markdown.js");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const WEB = path.join(ROOT, "src/web");
const table = fs.readFileSync(path.join(ROOT, "src/web/page.mach"), "utf8");
const served = new Map(Array.from(table.matchAll(/Page\{\s*name: "([^"]+)",\s*path: "([^"]+)"/g), (m) => [m[2], m[1] + ".html"]));

const files = [
  ...fs.readdirSync(WEB).filter((f) => f.endsWith(".html")).map((f) => path.join(WEB, f)),
  ...fs.readdirSync(path.join(PUBLIC, "docs")).map((f) => path.join(PUBLIC, "docs", f)),
];

// the text behind an address of the site, or null
function behind(address) {
  if (served.has(address)) { return fs.readFileSync(path.join(WEB, served.get(address)), "utf8"); }
  const file = path.join(PUBLIC, address.endsWith("/") ? address + "index.html" : address);
  return fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null;
}

for (const file of files) {
  const name = path.relative(ROOT, file);
  const html = fs.readFileSync(file, "utf8");

  test(name + ": what it links to exists", () => {
    for (const [, target] of html.matchAll(/(?:href|src|srcset)="([^"{]+)"/g)) {
      if (/^https?:/.test(target)) { continue; }
      const [address, anchor] = target.split("#");
      const text = address === "" ? html : behind(address);
      assert.ok(text !== null || address === "/404.html", target);
      if (anchor) { assert.ok(text.includes('id="' + anchor + '"'), target); }
    }
  });

  test(name + ": nothing inline that the content policy blocks", () => {
    assert.doesNotMatch(html, /\sstyle="|<style|\son[a-z]+="|<script(?![^>]*\ssrc=)/);
  });

  test(name + ": pictures say what they show and how large they are", () => {
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) { assert.match(tag, /width="\d{3,}" height="\d{3,}".*alt="[^"]{20,}"/); }
  });
}

test("markdown it does not know is refused", () => {
  const page = (text) => () => render("# Page\n\n" + text, "page.md", (target) => target);
  assert.throws(page("<div>html</div>"), /not known/);
  assert.throws(page("```\nopen"), /never closed/);
  assert.match(page("a `<b>` and [a `link`](x.md)")().html, /<code>&lt;b&gt;<\/code> and <a href="x\.md">a <code>link<\/code><\/a>/);
});

test("annotated shell lists separate commands from their descriptions, not from quoted or URL hashes", () => {
  const block = (body, lang = "sh") => render("# Page\n\n```" + lang + "\n" + body + "\n```", "page.md", (target) => target).html;
  const html = block(`zunk run "fix #5"  # ask <once> & exit
zunk install https://example.org/a#b # install`);
  assert.match(html, /<dt><code>zunk run <i>&quot;fix #5&quot;<\/i><\/code><\/dt><dd>ask &lt;once&gt; &amp; exit<\/dd>/);
  assert.ok(html.includes("a#b</code></dt><dd>install</dd>"));
  assert.ok(block("echo 'a # b'\nzunk # start").includes("<pre><code>"));
  assert.ok(block("zunk # start").includes("<pre><code>"));
  assert.ok(block("a = 1 # first\nb = 2 # second", "toml").includes("<pre><code>"));
});
