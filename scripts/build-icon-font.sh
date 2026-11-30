#!/usr/bin/env bash
#
# 生成自托管的 Material Symbols 子集字体。
#
# 为什么不用 Google CDN：fonts.googleapis.com 在国内网络经常不可达，
# 图标字体会退化成 "ins"、"mi" 这类连字原始文本，把按钮撑变形。
#
# 做法：扫描 src 里用到的图标名 → 下载完整可变字体 → pyftsubset 只保留这些字形。
# 完整字体 4MB，子集后约 15KB。
#
# 依赖：python3 + fonttools + brotli
#   python3 -m pip install --user fonttools brotli
#
# 用法：
#   bash scripts/build-icon-font.sh
#
# 新增图标后重跑一次即可（图标名写在 JSX 里，脚本会自动扫到）。
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

OUT="public/fonts/material-symbols-outlined.woff2"
CACHE="/tmp/material-symbols-full.woff2"

if ! python3 -c "import fontTools" >/dev/null 2>&1; then
  echo "缺少 fonttools：python3 -m pip install --user fonttools brotli" >&2
  exit 1
fi

ICONS="$(
  python3 - <<'PY'
import pathlib
import re

names = set()
for path in pathlib.Path('src').rglob('*.tsx'):
    text = path.read_text(encoding='utf-8')
    # <span className="material-symbols-outlined ...">icon_name</span>
    for m in re.finditer(
        r'material-symbols-(?:outlined|filled)[^>]*>\s*([a-z0-9_]+)\s*<', text
    ):
        names.add(m.group(1))
    # NAV_ITEMS: { id: 'practice', symbol: 'mic' }
    for m in re.finditer(r"symbol:\s*'([a-z0-9_]+)'", text):
        names.add(m.group(1))
print(' '.join(sorted(names)))
PY
)"

if [ -z "$ICONS" ]; then
  echo "没扫到任何图标，检查 src 里的 material-symbols 用法" >&2
  exit 1
fi

echo "==> 图标清单（$(echo "$ICONS" | wc -w | tr -d ' ') 个）"
echo "    $ICONS"

if [ ! -f "$CACHE" ]; then
  echo "==> 下载完整字体（约 4MB，缓存在 $CACHE）"
  CSS="$(curl -fsSL -A "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" \
    "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block")"
  URL="$(printf '%s' "$CSS" | grep -o 'https://[^)]*\.woff2' | head -1)"
  if [ -z "$URL" ]; then
    echo "没能从 Google Fonts CSS 里解析出字体地址" >&2
    exit 1
  fi
  curl -fsSL -o "$CACHE" "$URL"
fi

echo "==> 生成子集"
GLYPHS="$(echo "$ICONS" | tr ' ' ',')"
python3 -m fontTools.subset "$CACHE" \
  --glyphs="$GLYPHS" \
  --text="$ICONS" \
  --layout-features='rlig,rclt' \
  --no-layout-closure \
  --no-hinting \
  --flavor=woff2 \
  --output-file="$OUT"

SIZE="$(du -h "$OUT" | cut -f1)"
echo "✓ $OUT（$SIZE）"
