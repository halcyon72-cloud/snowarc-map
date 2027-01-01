// Makes small sample files, builds tiles from them and checks what comes out.
import { execFileSync as run } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { slim } from "./slim.mjs";
const A = { type: "Feature", properties: { id: "a1" }, geometry: null };
const F = (geometry, properties) => ({ type: "Feature", geometry, properties });
const L = [[6.63, 45.41, 2000], [6.64, 45.42, 1900], [6.65, 45.43, 1800]];
const run1 = F({ type: "LineString", coordinates: L }, { type: "run", id: "r1", name: "Combe", ref: "7", uses: ["nordic", "downhill", "connection"], difficulty: "easy", difficultyConvention: "europe", oneway: true, lit: null, gladed: false, patrolled: null, grooming: "classic", tunnel: false, snowmaking: null, snowfarming: null, skiAreas: [A] });
const link = F({ type: "LineString", coordinates: L }, { ...run1.properties, id: "r2", uses: ["connection"] });
const poly = F({ type: "Polygon", coordinates: [[[6.63, 45.41], [6.64, 45.41], [6.64, 45.42], [6.63, 45.41]]] }, { ...run1.properties, id: "r3", ref: null, uses: ["sled"] });
const lift = F({ type: "LineString", coordinates: L }, { type: "lift", id: "l1", name: "Verdons", ref: null, liftType: "gondola", status: "operating", access: null, occupancy: null, capacity: null, duration: null, bubble: null, heating: null, stations: [], skiAreas: [A], tunnel: false });
const U = [[0, 0], [10, 0], [10, 10], [9, 10], [9, 1], [1, 1], [1, 10], [0, 10], [0, 0]].map(([x, y]) => [6.6 + x / 100, 45.4 + y / 100]);
const stats = { minElevation: 1300, maxElevation: 2738.4, runs: { byActivity: { downhill: { byDifficulty: { easy: { lengthInKm: 30.4 }, advanced: { lengthInKm: 20.2 } } } } } };
const area = F({ type: "Polygon", coordinates: [U] }, { type: "skiArea", id: "a1", name: "Courchevel (Les 3 Vallées)", status: "operating", activities: ["downhill"], statistics: stats });
const spot = F({ type: "Point", coordinates: [6.63, 45.41, 2000] }, { type: "spot", id: "s1", spotType: "lift_station", name: "Verdons", liftId: "l1", position: "top", entry: false, exit: true, skiAreas: [A] });

const r = slim("runs", run1).properties;
assert.equal(r.name, "7 - Combe"); assert.equal(r.downhill, -0.5); assert.equal(r.nordic, 0.5); assert.equal(r.colorName, "blue"); assert.match(r.color, /^hsl|^#/); assert.ok(!("lit" in r)); assert.equal(r.gladed, false);
assert.equal(slim("runs", link), null); assert.equal(slim("runs", poly).properties.other, 0); assert.equal(slim("runs", poly).properties.name, "Combe");
assert.equal(slim("lifts", lift).properties.name_and_type, "Verdons (Gondola)");
const s = slim("skiareas", area);
assert.deepEqual([s.properties.name, s.properties.downhillDistance, s.properties.vertical, s.properties.has_downhill, s.properties.has_nordic], ["Courchevel", 51, 1438, true, undefined]);
assert.ok(U.some((p) => Math.abs(p[0] - s.geometry.coordinates[0]) < 1e-6 && Math.abs(p[1] - s.geometry.coordinates[1]) < 1e-6), "a U-shaped area's point is on its edge");

const d = mkdtempSync("/tmp/tiles-"), file = (n, fs) => writeFileSync(`${d}/${n}.geojson`, '{"type": "FeatureCollection", "features":[\n' + fs.map((f) => JSON.stringify(f)).join("\n,\n") + "\n]}\n");
file("runs", [run1, link, poly]); file("lifts", [lift]); file("ski_areas", [area]); file("spots", [spot]);
run("bash", [new URL("./build.sh", import.meta.url).pathname, d, `${d}/out.pmtiles`, "14"], { stdio: "inherit" });
const t = JSON.parse(run("tippecanoe-decode", [`${d}/out.pmtiles`, "14", "8494", "5853"].slice(0, 1).concat("-z14", "-Z14"), { maxBuffer: 1e9 }));
const got = {};
for (const tile of t.features) for (const l of tile.features) (got[l.properties.layer] ??= []).push(...l.features.map((f) => f.properties));
assert.deepEqual(Object.keys(got).sort(), ["lifts", "runs", "skiareas", "spots"]);
assert.equal(got.runs.find((x) => x.id === "r1").skiAreas, '["a1"]');
assert.ok(!got.runs.some((x) => x.id === "r2"));
console.log("Tiles OK:", Object.entries(got).map(([k, v]) => `${k} ${v.length}`).join(", "));
