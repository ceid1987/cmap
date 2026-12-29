#!/usr/bin/env bash
# Rebuild the Lebanon map files into build/. Compare with app/ before replacing anything.
set -euo pipefail
cd "$(dirname "$0")/../.."
python3 pipeline/lebanon/assign_control.py
npx mapshaper -i build/areas.geojson build/neighbours.geojson combine-files -rename-layers a,n -clean target=a \
  -simplify target=a 9% keep-shapes -o force build/map.json format=topojson target=a,n quantization=20000
python3 pipeline/lebanon/build_base.py
python3 pipeline/lebanon/compare.py
