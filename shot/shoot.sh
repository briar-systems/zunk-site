#!/bin/sh
# take all pictures again, or only the ones named
#
#   shoot.sh [NAME...]
#
# ZUNK is the program to show, zunk on the path otherwise. WORK is where the packages and the
# temporary homes go.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
zunk=${ZUNK:-$(command -v zunk || true)}
work=${WORK:-${TMPDIR:-/tmp}/zunk-shot}

if [ -z "$zunk" ]; then
    echo "zunk is not on the path. Set ZUNK to the program" >&2
    exit 1
fi

# the packages are installed once
mkdir -p "$work"
if ! cmp -s "$here/package.json" "$work/package.json"; then
    (cd "$here" && npm install --prefix "$work" --no-save --no-audit --no-fund --loglevel=error \
        $(node -p 'Object.entries(require("./package.json").dependencies).map((one) => one.join("@")).join(" ")'))
    cp "$here/package.json" "$work/package.json"
fi

node "$here/capture.mjs" "$work" "$zunk" "$@"

if command -v oxipng >/dev/null; then
    oxipng -q -o 4 --strip safe "$here"/out/*.png
fi
