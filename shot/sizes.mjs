// writes the width and height of each picture into the pages that show it, so that the text
// around a picture does not move when it has loaded

import { execFileSync } from "node:child_process"
import { readFileSync, readdirSync, writeFileSync } from "node:fs"

const web = new URL("../src/web/", import.meta.url)
const shots = new URL("../public/assets/shot/", import.meta.url)

const sizes = {}
for (const name of readdirSync(shots)) {
    sizes[name] = execFileSync("magick", ["identify", "-format", 'width="%w" height="%h"', new URL(name, shots).pathname], { encoding: "utf8" })
}

for (const page of readdirSync(web).filter((name) => name.endsWith(".html"))) {
    const text = readFileSync(new URL(page, web), "utf8")
    const next = text.replace(/(\/assets\/shot\/([\w-]+\.webp)" )width="\d+" height="\d+"/g, (_, before, name) => before + sizes[name])
    if (next !== text) { writeFileSync(new URL(page, web), next) }
}
