// Turns one OpenSkiData GeoJSON file into the small one SnowArc's map tiles are made from.
// Usage: node slim.mjs runs|lifts|skiareas|spots < in.geojson > out.geojsonl
// The names of the fields are the ones the map style and filters read.
import { createInterface } from "node:readline";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { getLiftColor, getLiftNameAndType, getRunColorName, runColorNameToValue } from "openskidata-format";

const label = (name, ref) => (name && ref ? `${ref} - ${name}` : name || ref || undefined);
const areas = (p) => (p.skiAreas ?? []).map((a) => a.properties.id);
const flat = (c) => (typeof c[0] === "number" ? [+c[0].toFixed(6), +c[1].toFixed(6)] : c.map(flat));
const USES = ["downhill", "nordic", "skitour"];

const inside = ([x, y], rings) => {
  let odd = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};
/** A point within the polygon: the middle of its corners, or the corner nearest to that. */
const middle = (rings) => {
  const r = rings[0].slice(0, -1), m = [0, 1].map((k) => r.reduce((s, p) => s + p[k], 0) / r.length);
  const far = (p) => (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2;
  return inside(m, rings) ? m : r.reduce((a, b) => (far(b) < far(a) ? b : a));
};
const point = (g) =>
  g.type === "Polygon" ? { type: "Point", coordinates: flat(middle(g.coordinates)) }
  : g.type === "MultiPolygon" ? { type: "MultiPoint", coordinates: g.coordinates.map((c) => flat(middle(c))) }
  : { type: g.type, coordinates: flat(g.coordinates) };

const KINDS = {
  runs(p) {
    const uses = [...new Set((p.uses ?? []).filter((u) => u !== "connection").map((u) => (USES.includes(u) ? u : "other")))].sort();
    if (!uses.length) return null;
    const colorName = getRunColorName(p.difficultyConvention, p.difficulty), o = {
      id: p.id, name: label(p.name, p.ref), difficulty: p.difficulty, oneway: p.oneway, lit: p.lit, gladed: p.gladed, patrolled: p.patrolled,
      color: runColorNameToValue(colorName), colorName, grooming: p.grooming, snowmaking: p.snowmaking, snowfarming: p.snowfarming, tunnel: p.tunnel, skiAreas: areas(p),
    };
    // A trail with several uses is drawn as lines side by side.
    uses.forEach((u, i) => (o[u] = i - (uses.length - 1) / 2));
    return o;
  },
  lifts: (p) => ({
    id: p.id, name_and_type: label(getLiftNameAndType(p), p.ref), color: getLiftColor(p.status), status: p.status, access: p.access,
    stationIds: (p.stations ?? []).map((s) => s.properties.id), skiAreas: areas(p), tunnel: p.tunnel,
  }),
  skiareas(p) {
    const s = p.statistics, km = (a) => {
      const d = s?.runs?.byActivity?.[a]?.byDifficulty;
      return d && Math.round(Object.values(d).reduce((t, x) => t + (x.lengthInKm ?? 0), 0));
    };
    const top = s?.maxElevation, low = s?.minElevation, has = (a) => p.activities?.includes(a) || undefined;
    return {
      id: p.id, name: p.name?.length > 20 ? p.name.split("(")[0].trim() : p.name, status: p.status, downhillDistance: km("downhill"), nordicDistance: km("nordic"),
      maxElevation: top ? Math.round(top) : undefined, vertical: top && low ? Math.round(top - low) : undefined, has_downhill: has("downhill"), has_nordic: has("nordic"),
    };
  },
  spots: (p) => ({
    id: p.id, spotType: p.spotType, skiAreas: areas(p), name: p.name, liftId: p.liftId, position: p.position, entry: p.entry, exit: p.exit, dismount: p.dismount,
  }),
};

/** One slimmed feature, or null for one the map doesn't draw. Empty fields are left out. */
export function slim(kind, f) {
  const o = KINDS[kind](f.properties);
  if (!o || !f.geometry) return null;
  const properties = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
  const geometry = kind === "skiareas" ? point(f.geometry) : { type: f.geometry.type, coordinates: flat(f.geometry.coordinates) };
  return { type: "Feature", geometry, properties };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kind = process.argv[2];
  if (!KINDS[kind]) throw new Error("Which layer? " + Object.keys(KINDS));
  let read = 0, kept = 0;
  // OpenSkiData writes each feature on a line of its own.
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const t = line.trim().replace(/^,|,$/g, "");
    if (!t.startsWith("{") || !t.includes('"Feature"')) continue;
    read++;
    const f = slim(kind, JSON.parse(t));
    if (!f) continue;
    kept++;
    if (!process.stdout.write(JSON.stringify(f) + "\n")) await once(process.stdout, "drain");
  }
  console.error(`${kind}: ${kept} of ${read}`);
  if (!kept) throw new Error(`No ${kind} found: the file's layout may have changed`);
}
