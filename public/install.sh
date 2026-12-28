#!/bin/sh
# runs zunk's installer, which is in its repository: dist/install.sh
url="https://raw.githubusercontent.com/briar-systems/zunk/main/dist/install.sh"
script=$(curl -fsSL --retry 5 "$url") || { echo "error: could not download zunk's installer from $url" >&2; exit 1; }
printf '%s\n' "$script" | sh -s -- "$@"
