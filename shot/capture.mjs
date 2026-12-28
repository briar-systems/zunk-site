// takes the pictures: runs zunk in a pty for each, draws its cells with xterm.js in a headless
// chrome, and saves what is on the screen
//
//   node capture.mjs WORK ZUNK [NAME...]
//
// WORK is a folder with the node_modules, for everything temporary. ZUNK is the program. with
// names, only those pictures are taken.

import { spawn, execFileSync } from "node:child_process"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { SHOTS } from "./shots.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
const WORK = resolve(process.argv[2])
const ZUNK = resolve(process.argv[3])
const WANTED = process.argv.slice(4)
const CHROME = process.env.CHROME ?? "/usr/bin/google-chrome-stable"

const require = createRequire(join(WORK, "node_modules/"))
const { chromium } = require("playwright-core")

// the colors of the terminal itself. all others come from zunk
const COLORS = {
    dark: { background: "#101014", foreground: "#dedede", cursor: "#dedede", cursorAccent: "#101014" },
    light: { background: "#fafafa", foreground: "#222222", cursor: "#222222", cursorAccent: "#fafafa" },
}
const FONT_SIZE = 15
const PADDING = 20

// how long to wait for a text before giving up
const PATIENCE = 20_000

/** Run a command with a home, without a terminal. */
function sandbox(home, command, input = "") {
    return execFileSync("sh", [join(HERE, "sandbox.sh"), home, ZUNK, ...command], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] })
}

/** Make the home every picture starts from, with the project under git and the model approved. */
function homeMake() {
    const base = join(WORK, "run/base")
    rmSync(join(WORK, "run"), { recursive: true, force: true })
    const home = join(base, "home")
    mkdirSync(join(home, "dev"), { recursive: true })
    mkdirSync(join(home, ".zunk/ext"), { recursive: true })
    mkdirSync(join(base, "etc"))
    writeFileSync(join(base, "etc/passwd"), `you:x:${process.getuid()}:${process.getgid()}::/home/you:/bin/sh\n`)
    writeFileSync(join(base, "etc/group"), `you:x:${process.getgid()}:\n`)
    writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = You\n\temail = you@example.com\n[init]\n\tdefaultBranch = main\n[url \"/home/you/github/\"]\n\tinsteadOf = https://github.com/briar-systems/\n")
    cpSync(join(HERE, "tidepool"), join(home, "dev/tidepool"), { recursive: true })
    cpSync(join(HERE, "coder"), join(home, ".zunk/ext/local"), { recursive: true })
    cpSync(join(HERE, "atomic"), join(home, "github/zunk.git/example/atomic"), { recursive: true })
    cpSync(join(HERE, "zunk.toml"), join(home, ".zunk/zunk.toml"))

    sandbox(home, ["sh", "-ec", `
        git -C ~/github/zunk.git init -q
        git -C ~/github/zunk.git add .
        git -C ~/github/zunk.git commit -qm "Add the examples"
        git init -q
        git add README.md AGENTS.md pyproject.toml .gitignore
        git commit -qm "Describe tidepool"
        git add tidepool/queue.py tidepool/__init__.py tests/__init__.py tests/test_queue.py
        git commit -qm "Keep jobs in a SQLite table"
        git add .
        git commit -qm "Run jobs and try failed ones again"
    `])
    writeFileSync(join(WORK, "run/approve.txt"), sandbox(home, ["zunk", "approve"], "y\n".repeat(20)))
    return base
}

/** A terminal with zunk in it, shown on a page of the browser. */
class Terminal {
    constructor(name, page, program) {
        this.name = name
        this.page = page
        this.program = program
        this.changed = Date.now()
    }

    /** Open one with a home of its own. */
    static async open(browser, base, shot) {
        const folder = join(WORK, "run", shot.name)
        cpSync(base, folder, { recursive: true })
        const [columns, rows] = shot.size
        const theme = shot.theme ?? "dark"

        const page = await browser.newPage({ viewport: null })
        await page.setContent(`<!doctype html><style>
            @font-face { font-family: Shot; src: url(data:font/woff2;base64,${font("Regular")}) }
            @font-face { font-family: Shot; font-weight: bold; src: url(data:font/woff2;base64,${font("Bold")}) }
            @font-face { font-family: Shot; font-style: italic; src: url(data:font/woff2;base64,${font("Italic")}) }
            body { margin: 0; background: ${COLORS[theme].background} }
            #screen { display: inline-block; padding: ${PADDING}px }
            #screen .xterm-viewport, #screen .scrollbar { display: none }
        </style><div id=screen></div>`)
        await page.addStyleTag({ path: join(WORK, "node_modules/@xterm/xterm/css/xterm.css") })
        for (const one of ["xterm/lib/xterm.js", "addon-webgl/lib/addon-webgl.js", "addon-unicode11/lib/addon-unicode11.js"]) {
            await page.addScriptTag({ path: join(WORK, "node_modules/@xterm", one) })
        }

        const command = `stty rows ${rows} cols ${columns}; exec sh "$SANDBOX" "$SHOT_HOME" "$ZUNK" "$@"`
        const program = spawn("script", ["-qfec", `sh -c '${command}' sh zunk -s terminal.theme=${theme}`, "/dev/null"], {
            env: { PATH: process.env.PATH, SHELL: "/bin/sh", TERM: "xterm-256color", SANDBOX: join(HERE, "sandbox.sh"), SHOT_HOME: join(folder, "home"), ZUNK },
        })
        const terminal = new Terminal(shot.name, page, program)

        await page.exposeFunction("answer", (data) => program.stdin.write(data, "binary"))
        await page.evaluate(async ({ columns, rows, size, colors }) => {
            await Promise.all(["", "bold ", "italic "].map((style) => document.fonts.load(`${style}${size}px Shot`)))
            const term = new Terminal({
                cols: columns, rows, fontFamily: "Shot", fontSize: size, lineHeight: 1.2, scrollback: 0,
                allowProposedApi: true, customGlyphs: true, cursorBlink: false, theme: colors,
            })
            term.open(document.getElementById("screen"))
            term.loadAddon(new Unicode11Addon.Unicode11Addon())
            term.unicode.activeVersion = "11"
            term.loadAddon(new WebglAddon.WebglAddon(true))
            term.onData(answer)
            term.onBinary(answer)
            term.focus()
            window.term = term
        }, { columns, rows, size: FONT_SIZE, colors: COLORS[theme] })

        program.stdout.on("data", (data) => {
            terminal.changed = Date.now()
            page.evaluate((text) => term.write(Uint8Array.from(atob(text), (c) => c.charCodeAt(0))), data.toString("base64")).catch(() => {})
        })
        return terminal
    }

    /** Return the lines on the screen. */
    lines() {
        return this.page.evaluate(() => Array.from({ length: term.rows }, (_, i) => term.buffer.active.getLine(term.buffer.active.viewportY + i).translateToString(true)))
    }

    /** Wait until a condition on the text of the screen holds. */
    async until(what, holds) {
        const started = Date.now()
        for (;;) {
            const lines = await this.lines()
            if (holds(lines.join("\n"))) return lines
            if (Date.now() - started > PATIENCE) {
                throw new Error(`${this.name}: waited for ${what} in vain\n${lines.join("\n")}`)
            }
            await pause(30)
        }
    }

    /** Wait for texts to appear. */
    async see(...texts) {
        for (const text of texts) await this.until(`"${text}"`, (screen) => screen.includes(text))
    }

    /** Wait until nothing was drawn for a while. */
    async still(quiet = 200) {
        const started = Date.now()
        while (Date.now() - this.changed < quiet && Date.now() - started < PATIENCE) await pause(20)
    }

    /** Send keys as a terminal does. */
    async keys(...keys) {
        for (const key of keys) {
            this.program.stdin.write(key)
            await pause(40)
            await this.still(80)
        }
    }

    /** Press a key again and again until a text appears. */
    async press(key, text, every = 0) {
        for (let left = 60; !(await this.lines()).join("\n").includes(text); left--) {
            if (left === 0) await this.see(text)
            await this.keys(key)
            await pause(every)
        }
    }

    /** Write a message and send it. */
    async say(text) {
        await this.keys(`\x1b[200~${text}\x1b[201~`, "\r")
    }

    /** Click in the middle of a text on the screen, the last one if it is there more than once. */
    async click(text) {
        const lines = await this.until(`"${text}"`, (screen) => screen.includes(text))
        const row = lines.findLastIndex((line) => line.includes(text))
        const at = `${lines[row].lastIndexOf(text) + 2};${row + 1}`
        await this.keys(`\x1b[<0;${at}M\x1b[<0;${at}m`)
    }

    /** Save the screen. */
    async save() {
        await this.still()
        await this.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
        await this.page.locator("#screen").screenshot({ path: join(HERE, "out", `${this.name}.png`) })
        writeFileSync(join(WORK, "run", `${this.name}.txt`), (await this.lines()).join("\n") + "\n")
    }

    /** End the program. */
    close() {
        this.program.kill()
    }
}

/** Return a font file in base64. */
function font(style) {
    return readFileSync(join(WORK, `node_modules/jetbrains-mono/fonts/webfonts/JetBrainsMonoNL-${style}.woff2`), "base64")
}

/** Wait for some milliseconds. */
function pause(time) {
    return new Promise((done) => setTimeout(done, time))
}

const base = homeMake()
mkdirSync(join(HERE, "out"), { recursive: true })

// the scale is one of the browser, as webgl draws at the wrong one when it is only emulated on a page
const browser = await chromium.launch({
    executablePath: CHROME,
    args: ["--force-device-scale-factor=2", "--window-size=1600,1200", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
})
const taken = await Promise.allSettled(SHOTS.filter((shot) => WANTED.length === 0 || WANTED.includes(shot.name)).map(async (shot) => {
    const terminal = await Terminal.open(browser, base, shot)
    try {
        await shot.play(terminal)
        await terminal.save()
    } finally {
        terminal.close()
    }
    console.log(`${shot.name}.png`)
}))
await browser.close()

for (const one of taken) {
    if (one.status === "rejected") {
        console.error(one.reason.message)
        process.exitCode = 1
    }
}
