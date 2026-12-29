#!/usr/bin/env bash
# Builds app/data/mena/cells.json: provinces (the pieces every control claim is made of) and the land around them,
# and cells-fine.json, the same with sharper lines, for when the map is zoomed in.
# Source: Natural Earth 1:10m and 1:50m, public domain.
set -euo pipefail
cd "$(dirname "$0")/../.."
raw=raw/mena; mkdir -p "$raw" app/data/mena
base=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_1_states_provinces ne_10m_admin_0_disputed_areas ne_50m_admin_0_countries ne_50m_lakes ne_50m_rivers_lake_centerlines; do
  [ -s "$raw/$f.geojson" ] || curl -sfL -m 300 -o "$raw/$f.geojson" "$base/$f.geojson"
done
python3 pipeline/mena/cells.py "$raw"
python3 pipeline/mena/extents.py
# Pieces of a province have corners on its border that the next province lacks: this adds them there too
npx mapshaper -i "$raw/cells.geojson" -clean gap-fill-area=0 sliver-control=0 -o "$raw/cells.geojson" force
# Provinces keep more detail than the land around them, so they are simplified separately
make(){ # suffix, then how much of the detail stays: provinces, land around, lakes and rivers
  npx mapshaper -i "$raw/cells.geojson" -simplify $2 keep-shapes -o "$raw/s-cells$1.geojson" force &
  npx mapshaper -i "$raw/around.geojson" -simplify $3 keep-shapes -o "$raw/s-around$1.geojson" force &
  npx mapshaper -i "$raw/lakes.geojson" -simplify $4 keep-shapes -o "$raw/s-lakes$1.geojson" force &
  npx mapshaper -i "$raw/rivers.geojson" -simplify $4 keep-shapes -o "$raw/s-rivers$1.geojson" force &
  wait
  npx mapshaper -i "$raw/s-cells$1.geojson" "$raw/s-around$1.geojson" "$raw/s-lakes$1.geojson" "$raw/s-rivers$1.geojson" combine-files \
    -rename-layers cells,around,lakes,rivers -o "app/data/mena/cells$1.json" format=topojson quantization=$5 target='*'
}
make "" 9% 12% 25% 60000 & make -fine 45% 50% 100% 200000 & wait
ls -la app/data/mena/
