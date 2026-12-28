// the pictures: the size of each in columns and rows, and what a person does until it is taken

const ENTER = "\r"
const DOWN = "\x1b[B"

const ASK = "Wait longer after each failed try, up to five minutes, and add a test."

/** Have the change made that most pictures are about. */
async function change(t) {
    await t.see("ready")
    await t.say("/rename Wait between tries")
    await t.say(ASK)
    await t.see("Check passed")
}

/** The same turn in a narrow window. */
async function narrow(t) {
    await change(t)
    await t.click("tidepool/worker.py  +")
    await t.see("+MAX_WAIT")
}

/** The finished turn, with one edit and the tests opened. */
async function hero(t) {
    await change(t)
    await t.click("tidepool/worker.py  +")
    await t.see("+MAX_WAIT")
    await t.click("python3 -m unittest  5")
    await t.see("Ran 6 tests")
}

/** The question before a command that is not allowed yet, with the first answer marked. */
async function approve(t) {
    await change(t)
    await t.say("Commit this.")
    await t.see("Allow shell?")
    // a question takes no keys at first, so that nobody answers it by accident
    await t.press(DOWN, "enter confirm", 700)
}

/** The files of the session, with the diff of one opened. */
async function changes(t) {
    await change(t)
    await t.say("/changes")
    await t.keys(DOWN, DOWN, ENTER)
    await t.see("Revert file")
}

/** What is sent to the model. */
async function context(t) {
    await change(t)
    await t.say("/context")
    await t.see("The complete system prompt")
}

/** The question before an extension is installed. */
async function install(t) {
    await t.see("ready")
    await t.say("/extensions")
    await t.see("Install from")
    await t.keys("install", ENTER)
    await t.keys("https://github.com/briar-systems/zunk.git#example/atomic", ENTER)
    await t.see("Undoes the file changes")
    await t.keys(DOWN, DOWN, DOWN, DOWN)
}

/** Two agents, one at work and the other done and opened. */
async function agents(t) {
    await t.see("ready")
    await t.say("/rename Release checks")
    await t.say("Two things before the release: can two workers run the same job, and does the README still match the code?")
    await t.see("still being compared")
    await t.say("/agents")
    await t.keys(DOWN, ENTER)
    await t.see("done after")
}

// the first picture of the site is larger than the others, and in a narrow window both are the same
const HERO = [124, 41]
const WIDE = [112, 30]
const NARROW = [60, 32]
const HERO_NARROW = [60, 38]

// what is shown, and for a narrow window what is done there instead, where the sidebar is hidden
const SCENES = [
    { name: "hero", size: HERO, play: hero, narrow: narrow, narrow_size: HERO_NARROW },
    { name: "approve", size: WIDE, play: approve },
    { name: "changes", size: WIDE, play: changes },
    { name: "context", size: WIDE, play: context },
    { name: "install", size: WIDE, play: install },
    { name: "agents", size: WIDE, play: agents },
]

// every scene in both themes, for a wide and a narrow page
export const SHOTS = SCENES.flatMap(({ name, size, play, narrow, narrow_size }) => ["dark", "light"].flatMap((theme) => [
    { name: `${name}-${theme}`, theme, size, play },
    { name: `${name}-${theme}-narrow`, theme, size: narrow_size ?? NARROW, play: narrow ?? play },
]))
