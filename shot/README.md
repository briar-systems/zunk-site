# Screenshots

The pictures of zunk for the website, the README and social cards. They are captures of the real program. Only the words of the model are written ahead. The tools it calls run, so the diffs and the test output are real.

```sh
ZUNK=~/path/to/zunk ./shoot.sh             # all of them, into out/
ZUNK=~/path/to/zunk ./shoot.sh hero-dark   # only the named ones
```

`publish.sh` then makes the pictures the site serves from them. Taking all of them takes about twenty seconds and needs Linux with `bwrap`, `script`, `git`, `python3`, `node`, `npm` and Chrome. Set `CHROME` if Chrome is not at `/usr/bin/google-chrome-stable`. The packages and temporary homes go to `/tmp/zunk-shot`, or to the folder in `WORK`. If `oxipng` is installed, it compresses the pictures.

| Path | Content |
|---|---|
| `shots.mjs` | The pictures: size, theme and the keys pressed for each |
| `capture.mjs` | Runs zunk in a terminal and saves what xterm.js draws in Chrome |
| `sandbox.sh` | Runs a command as the user `you` in `/home/you`, without a network |
| `coder/` | The extension with the scripted model. What it says is in `scene.mevl` |
| `atomic/` | The extension that is installed in one of them, zunk's example of the same name |
| `tidepool/` | The project it works on |
| `zunk.toml` | The settings of the temporary home |

To change a picture, edit its function in `shots.mjs`. It waits for a text to appear before it goes on. When a text does not appear, the error shows the screen. The last screen of every picture is also in `run/NAME.txt` in the work folder.

The font is [JetBrains Mono](https://www.jetbrains.com/lp/mono/), under the SIL Open Font License 1.1.

`card.html` uses the site's wordmark. Keep `public/assets/word.svg` and `mark.svg` as the original pixel artwork. To refresh the PNG icons from the square mark, run from the repository root:

```sh
for s in 32 180; do
    rsvg-convert -w "$s" -h "$s" public/assets/mark.svg -o "public/assets/mark-$s.png"
done
```
