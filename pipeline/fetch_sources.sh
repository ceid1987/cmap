#!/usr/bin/env bash
# Download the raw boundary data (about 115 MB) into raw/. Nothing here is committed.
set -euo pipefail
cd "$(dirname "$0")/.." && mkdir -p raw && cd raw
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in admin_0_countries admin_0_disputed_areas roads urban_areas rivers_lake_centerlines lakes; do
  [ -s "ne_10m_$f.geojson" ] || curl -fsSL -o "ne_10m_$f.geojson" "$NE/ne_10m_$f.geojson"
done
if [ ! -d lebanon-geo-dashboard ]; then
  git clone -q https://github.com/Guille1799/lebanon-geo-dashboard
  git -C lebanon-geo-dashboard checkout -q b1d95b601b1cdaaa40c340dce7fc7d586a61b1b1
fi
echo "Sources ready in raw/"
