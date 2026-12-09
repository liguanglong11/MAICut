#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${FONT_LIBRARY:-/host/longvideo/work/ref/official-fonts-20261109}"
DST="$ROOT/remotion/public/assets/fonts"
mkdir -p "$DST"
find "$SRC" -type f \( -iname '*.otf' -o -iname '*.ttf' \) -print0 | while IFS= read -r -d '' f; do
  cp -f "$f" "$DST/$(basename "$f")"
done
chmod 644 "$DST"/*.otf "$DST"/*.ttf 2>/dev/null || true
echo "fonts installed -> $DST"
