#!/bin/bash
# Makes SnowArc's ski tiles from OpenSkiData's files: ./build.sh <folder with the .geojson files> <out.pmtiles> [deepest zoom]
set -euo pipefail
in=$1 out=$2 deep=${3:-14} here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
make() { # layer, file, tippecanoe settings
  local layer=$1 file=$2; shift 2
  node "$here/slim.mjs" "$layer" < "$in/$file.geojson" > "$work/$layer.geojsonl"
  tippecanoe -q -f -P -z "$deep" --drop-densest-as-needed "$@" -L "$layer:$work/$layer.geojsonl" -o "$work/$layer.pmtiles"
  rm "$work/$layer.geojsonl"
}
make skiareas ski_areas -Z0 -B0
make runs runs -Z9 --simplify-only-low-zooms
make lifts lifts -Z5 --simplify-only-low-zooms
make spots spots -Z9 -B10 --simplify-only-low-zooms
tile-join -q -f --no-tile-size-limit -n "SnowArc ski map" \
  -A '<a href="https://openskidata.org">OpenSkiData / OpenSkiMap.org</a>, <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>, <a href="https://www.skimap.org">Skimap.org</a>, <a href="https://whosonfirst.org/docs/licenses/">Who’s On First</a>, <a href="https://mapterhorn.com/attribution">Mapterhorn</a>' \
  -o "$out" "$work"/{skiareas,runs,lifts,spots}.pmtiles
