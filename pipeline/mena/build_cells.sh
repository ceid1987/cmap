#!/usr/bin/env bash
# Builds app/data/mena/cells.json: provinces (the pieces every control claim is made of) and the land around them.
# Source: Natural Earth 1:10m and 1:50m, public domain.
set -euo pipefail
cd "$(dirname "$0")/../.."
raw=raw/mena; mkdir -p "$raw" app/data/mena
base=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_1_states_provinces ne_10m_admin_0_disputed_areas ne_50m_admin_0_countries ne_50m_lakes ne_50m_rivers_lake_centerlines; do
  [ -s "$raw/$f.geojson" ] || curl -sfL -m 300 -o "$raw/$f.geojson" "$base/$f.geojson"
done
python3 pipeline/mena/cells.py "$raw"
# Provinces keep more detail than the land around them, so they are simplified separately
npx mapshaper -i "$raw/cells.geojson" -simplify 7% keep-shapes -o "$raw/s-cells.geojson" force &
npx mapshaper -i "$raw/around.geojson" -simplify 12% keep-shapes -o "$raw/s-around.geojson" force &
npx mapshaper -i "$raw/lakes.geojson" "$raw/rivers.geojson" combine-files -simplify 25% keep-shapes -o "$raw/" force &
wait
npx mapshaper -i "$raw/s-cells.geojson" "$raw/s-around.geojson" "$raw/lakes.geojson" "$raw/rivers.geojson" combine-files \
  -rename-layers cells,around,lakes,rivers -o app/data/mena/cells.json format=topojson quantization=60000 target='*'
ls -la app/data/mena/cells.json
