# SnowArc ski map data

Builds the ski layer of the [SnowArc](https://halcyon72-cloud.github.io/skiday/) map from [OpenSkiData](https://openskidata.org)'s daily files, once a week, and hosts it on GitHub Pages.

- `slim.mjs` keeps the fields the map needs. `build.sh` makes the tiles with [tippecanoe](https://github.com/felt/tippecanoe). `test.mjs` checks both on sample data.
- Data: OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), Skimap.org, Who's On First, © Mapterhorn. The map file is under the ODbL too.
