#!/usr/bin/env bash
# Builds app/data/mena/ground.json: towns, roads and built-up areas for the whole region, loaded when the map is zoomed in.
set -euo pipefail
cd "$(dirname "$0")/../.."
raw=raw/mena; base=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_roads ne_10m_urban_areas ne_10m_populated_places; do [ -s "$raw/$f.geojson" ] || curl -sfL -m 300 -o "$raw/$f.geojson" "$base/$f.geojson"; done
python3 pipeline/mena/ground.py
npx mapshaper -i "$raw/g-urban.geojson" "$raw/g-road1.geojson" "$raw/g-road2.geojson" combine-files -rename-layers urban,road1,road2 -simplify 22% keep-shapes \
  -dissolve target=urban -dissolve target=road1 -dissolve target=road2 -o "$raw/ground.topo.json" format=topojson quantization=60000 target='*'
node -e "const fs=require('fs'),t=JSON.parse(fs.readFileSync('$raw/ground.topo.json'));t.places=JSON.parse(fs.readFileSync('$raw/places.json'));fs.writeFileSync('app/data/mena/ground.json',JSON.stringify(t))"
ls -la app/data/mena/ground.json
