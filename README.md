# zunk-site

The website of [zunk](https://github.com/briar-systems/zunk), served at [zunk.dev](https://zunk.dev).

The server is written in [Mach](https://machlang.org) with [laurel](https://github.com/briar-systems/laurel) and runs on [hedge](https://github.com/briar-systems/hedge).

| Path | Content |
|---|---|
| `src/web/*.html` | The pages. `layout.html` is around each of them, and `page.mach` lists them |
| `src/web/page.mach`, `handlers.mach` | Put the pages together and serve them |
| `src/wasm/field.mach` | The interactive terminal field on the home page, compiled to WebAssembly |
| `src/release/` | Reads zunk's latest release every five minutes, for the version and the download table |
| `public/` | Served as it is: the style, the script, fonts, pictures and the installers' forwarders |
| `.github/scripts/build.js` | Builds the docs from zunk's `doc/` folder, `404.html` and the sitemap |
| `shot/` | Takes the screenshots, see [its README](shot/README.md) |
| `hedge.toml` | Routes, caching and limits |

## Run it

Requires Mach 8, and Node for the docs.

```sh
mach dep pull .
mach build . -a field -t wasm32 -p release -o public/assets/field.wasm
node .github/scripts/build.js ../zunk 0.3.0   # a checkout of zunk, and its version
mach build . && mach test .
node --test
out/linux-x86_64/debug/bin/site hedge.toml    # http://127.0.0.1:8000
```

To add a page, write its file in `src/web/`, add it to the table in `page.mach` and give it a route in `hedge.toml`.

The server allows scripts and styles only from its own files, so a page has no inline ones. The tests check that, and that every link leads somewhere.

## Deploy

Railway builds the `Dockerfile` from `main` on every push. After a release, zunk's `cd.yml` starts this repository's `cd.yml`, which deploys again so that the docs are those of the release. It needs the repository secret `RAILWAY_TOKEN`, a token of the production environment.

The Railway project is described in `.railway/railway.ts`. After a change to it, look at the plan and apply it:

```sh
npm install
railway link
railway config plan
railway config apply
```

## License

MIT. The fonts are under the SIL Open Font License, see `public/assets/font/`.
