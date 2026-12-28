#!/bin/sh
# turn the pictures in out/ into the ones the site serves, and write their sizes into the pages
#
# the pictures are of text in few colors, for which lossless webp is both the sharpest and the smallest
set -eu

here=$(cd "$(dirname "$0")" && pwd)
to="$here/../public/assets/shot"
mkdir -p "$to"

rm -f "$to"/*.webp

for picture in "$here"/out/*.png; do
    magick "$picture" -strip -define webp:lossless=true -define webp:method=6 "$to/$(basename "$picture" .png).webp" &
done
wait

node "$here/sizes.mjs"

# the picture that links to the site are shown with
"${CHROME:-/usr/bin/google-chrome-stable}" --headless --hide-scrollbars --allow-file-access-from-files \
    --window-size=1200,630 --screenshot="$to/../card.png" "file://$here/card.html" 2>/dev/null
magick "$to/../card.png" -strip -colors 256 "PNG8:$to/../card.png"
