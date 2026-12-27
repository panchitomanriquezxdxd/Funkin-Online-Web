#!/usr/bin/env bash
# Builds the web version: one build for PC, one for phones (touch controls),
# sharing the same assets. Output: export/release/html5/bin
# Extra arguments are passed to both builds, e.g. -DNO_FEATURE_NEWGROUNDS
set -euo pipefail
cd "$(dirname "$0")/../.."
out=export/release/html5/bin
tmp="$(mktemp -d)"

haxelib run lime build html5 -DWEB_MOBILE "$@"
cp "$out/Funkin.js" "$tmp/Funkin-mobile.js"

haxelib run lime build html5 "$@"
cp "$tmp/Funkin-mobile.js" scripts/web/device.js scripts/web/mods.js scripts/web/fullscreen.js scripts/web/mods.html "$out/"

script='<script type="text/javascript" src="./Funkin.js"></script>'
grep -qF "$script" "$out/index.html" || { echo "index.html changed: Funkin.js tag not found" >&2; exit 1; }
sed -i 's#<script type="text/javascript" src="./Funkin.js"></script>#<script type="text/javascript" src="./device.js"></script>#' "$out/index.html"
rm -rf "$tmp"
echo "Web build ready in $out"
