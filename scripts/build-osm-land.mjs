import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

// Bakes an area's roads (and, in a later pass, buildings) from OpenStreetMap
// into its terrain's world frame, for the ground-level "lived in" scenery.
//
//   node scripts/build-osm-land.mjs <area> [roads|buildings|rivers|all]
//   RESUME=1 node scripts/build-osm-land.mjs tahoe     # reuse cached Overpass tiles
//
// Data © OpenStreetMap contributors, ODbL: the derived files in public/land are
// ODbL data and are credited in the README and in the game's credits.
//
// Roads: highways and railways everywhere in the area, plus residential streets
// inside the town boxes below (a street grid for every town, none for the open
// country). Tunnels are dropped; bridges are kept and flagged so they can be
// drawn as decks. Lines are simplified and written as integer metres, delta
// coded, which gzips well.

const AREAS = {
  hawaii: {
    terrain: "oahu-terrain.json",
    towns: [
      [-158.1, 21.27, -157.7, 21.41],
      [-157.82, 21.37, -157.7, 21.45],
      [-158.03, 21.3, -157.92, 21.36],
    ],
  },
  "sf-bay": {
    terrain: "sf-bay-terrain.json",
    towns: [
      [-122.52, 37.7, -122.37, 37.83],
      [-122.33, 37.75, -122.2, 37.92],
      [-122.58, 37.85, -122.45, 38.02],
      [-122.35, 37.48, -122.2, 37.66],
    ],
  },
  "new-york": {
    terrain: "new-york-terrain.json",
    // Manhattan from the Battery to Harlem, the Jersey City and Hoboken
    // waterfront, and the Brooklyn and Queens shore across the East River.
    towns: [
      [-74.025, 40.7, -73.935, 40.8],
      [-74.08, 40.69, -74.02, 40.78],
      [-74.0, 40.685, -73.93, 40.76],
    ],
  },
  tahoe: {
    terrain: "tahoe-terrain.json",
    towns: [
      [-120.02, 38.89, -119.93, 38.96],
      [-120.18, 39.14, -120.1, 39.2],
      [-120.0, 39.22, -119.92, 39.27],
    ],
  },
  moab: { terrain: "moab-terrain.json", towns: [[-109.6, 38.52, -109.48, 38.64]] },
  "grand-teton": {
    terrain: "grand-teton-terrain.json",
    towns: [
      [-110.8, 43.44, -110.7, 43.52],
      [-110.9, 43.57, -110.8, 43.62],
    ],
  },
  "grand-canyon": { terrain: "grand-canyon-terrain.json", towns: [[-112.16, 36.0, -112.08, 36.08]] },
  rainier: {
    terrain: "rainier-terrain.json",
    towns: [
      [-122.0, 46.72, -121.92, 46.78],
      [-121.72, 46.6, -121.6, 46.68],
    ],
  },
};

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const [areaId, what = "roads"] = process.argv.slice(2);
const area = AREAS[areaId];
if (!area) {
  console.error(`Usage: node scripts/build-osm-land.mjs <${Object.keys(AREAS).join("|")}> [roads|buildings|rivers|all]`);
  process.exit(1);
}
const terrain = JSON.parse(await readFile(new URL(`../public/terrain/${area.terrain}`, import.meta.url), "utf8"));
const [west, south, east, north] = terrain.sourceBounds;
const [worldWidth, worldDepth] = terrain.worldSize;
const toWorld = (lon, lat) => [
  ((lon - west) / (east - west) - 0.5) * worldWidth,
  ((north - lat) / (north - south) - 0.5) * worldDepth,
];

await mkdir(new URL("../.cache/osm/", import.meta.url), { recursive: true });
await mkdir(new URL("../public/land/", import.meta.url), { recursive: true });

async function overpass(label, query, tries = 8) {
  const cache = new URL(`../.cache/osm/${areaId}-${label}.json`, import.meta.url);
  if (process.env.RESUME && existsSync(cache)) return JSON.parse(await readFile(cache, "utf8"));
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const endpoint = MIRRORS[attempt % MIRRORS.length];
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "horizon-flight/0.1 (scenery build script)",
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(280000),
      });
      const text = await response.text();
      if (!response.ok || !text.startsWith("{")) throw new Error(`HTTP ${response.status}`);
      await writeFile(cache, text);
      return JSON.parse(text);
    } catch (error) {
      const wait = 4000 * (attempt + 1);
      console.warn(`  ${label}: attempt ${attempt + 1} failed (${error.message}); retrying in ${wait / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw new Error(`${label}: gave up`);
}

/** Splits a lon/lat box into tiles of at most `step` degrees. */
function tiles([w, s, e, n], step) {
  const out = [];
  for (let lat = s; lat < n - 1e-9; lat += step) {
    for (let lon = w; lon < e - 1e-9; lon += step) out.push([lon, lat, Math.min(lon + step, e), Math.min(lat + step, n)]);
  }
  return out;
}
const bbox = ([w, s, e, n]) => `(${s},${w},${n},${e})`;
const clip = ([w, s, e, n]) => [Math.max(w, west), Math.max(s, south), Math.min(e, east), Math.min(n, north)];

// Douglas-Peucker in world units.
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = 0;
    let at = -1;
    const [ax, az] = points[a];
    const [bx, bz] = points[b];
    const length = Math.hypot(bx - ax, bz - az) || 1e-9;
    for (let i = a + 1; i < b; i += 1) {
      const distance = Math.abs((bx - ax) * (az - points[i][1]) - (ax - points[i][0]) * (bz - az)) / length;
      if (distance > worst) {
        worst = distance;
        at = i;
      }
    }
    if (worst > tolerance && at > 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const CLASSES = {
  motorway: 0, motorway_link: 0, trunk: 0, trunk_link: 0,
  primary: 1, primary_link: 1,
  secondary: 2, secondary_link: 2, tertiary: 2, tertiary_link: 2,
  residential: 3, unclassified: 3, living_street: 3,
};

async function roads() {
  const ways = new Map();
  const add = (data) => {
    for (const element of data.elements ?? []) {
      if (element.type !== "way" || !element.geometry || ways.has(element.id)) continue;
      ways.set(element.id, element);
    }
  };
  const major = '["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary)$"]';
  const rail = '["railway"~"^(rail|light_rail)$"]["service"!~"."]';
  const local = '["highway"~"^(residential|unclassified|living_street)$"]';
  const step = areaId === "sf-bay" || areaId === "new-york" ? 0.3 : 0.45;
  let n = 0;
  for (const tile of tiles([west, south, east, north], step)) {
    add(await overpass(`major-${n++}`, `[out:json][timeout:240];(way${major}${bbox(tile)};way${rail}${bbox(tile)};);out geom tags;`));
    process.stdout.write(".");
  }
  console.log(` ${ways.size} major ways and railways`);
  let t = 0;
  for (const town of area.towns) {
    for (const tile of tiles(clip(town), 0.08)) {
      add(await overpass(`town-${t++}`, `[out:json][timeout:240];way${local}${bbox(tile)};out geom tags;`));
      process.stdout.write(".");
    }
  }
  console.log(` ${ways.size} ways in total`);

  const lines = [];
  let points = 0;
  for (const way of ways.values()) {
    const tags = way.tags ?? {};
    if (tags.tunnel && tags.tunnel !== "no") continue;
    const railway = tags.railway && !tags.highway;
    const cls = railway ? 4 : CLASSES[tags.highway];
    if (cls === undefined) continue;
    const bridge = tags.bridge && tags.bridge !== "no" ? 1 : 0;
    const projected = simplify(way.geometry.map(({ lon, lat }) => toWorld(lon, lat)), 1.2);
    if (projected.length < 2) continue;
    // Keep what lies inside the frame; a way that leaves it is cut at the edge points.
    const inside = projected.filter(([x, z]) => Math.abs(x) <= worldWidth / 2 && Math.abs(z) <= worldDepth / 2);
    if (inside.length < 2) continue;
    // Integer metres, delta coded after the first point.
    const metres = inside.map(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
    const flat = [metres[0][0], metres[0][1]];
    for (let i = 1; i < metres.length; i += 1) flat.push(metres[i][0] - metres[i - 1][0], metres[i][1] - metres[i - 1][1]);
    lines.push({ c: cls, b: bridge, p: flat });
    points += metres.length;
  }
  lines.sort((a, b) => a.c - b.c);
  return { lines, points };
}

/** Rivers and canals as centre lines with a drawn width in metres, for the water ribbons. */
async function rivers() {
  const ways = new Map();
  let n = 0;
  for (const tile of tiles([west, south, east, north], 0.45)) {
    const data = await overpass(`river-${n++}`, `[out:json][timeout:240];way["waterway"~"^(river|canal)$"]["tunnel"!~"."]${bbox(tile)};out geom tags;`);
    for (const element of data.elements ?? []) {
      if (element.type === "way" && element.geometry && !ways.has(element.id)) ways.set(element.id, element);
    }
    process.stdout.write(".");
  }
  console.log(` ${ways.size} river ways`);
  const BIG = /colorado|snake|green|columbia|sacramento/i;
  const lines = [];
  let points = 0;
  for (const way of ways.values()) {
    const tags = way.tags ?? {};
    const tagged = Number.parseFloat(tags.width);
    const width = Number.isFinite(tagged) ? tagged : tags.waterway === "canal" ? 8 : BIG.test(tags.name ?? "") ? 80 : 28;
    const projected = simplify(way.geometry.map(({ lon, lat }) => toWorld(lon, lat)), 0.8);
    const inside = projected.filter(([x, z]) => Math.abs(x) <= worldWidth / 2 && Math.abs(z) <= worldDepth / 2);
    if (inside.length < 2) continue;
    const metres = inside.map(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
    const flat = [metres[0][0], metres[0][1]];
    for (let i = 1; i < metres.length; i += 1) flat.push(metres[i][0] - metres[i - 1][0], metres[i][1] - metres[i - 1][1]);
    lines.push({ w: Math.round(Math.min(Math.max(width, 4), 160)), p: flat });
    points += metres.length;
  }
  return { lines, points };
}

/** Smallest rectangle (centre, width, depth, angle) around a footprint, by brute force over angles. */
function minRect(points) {
  let best = null;
  for (let deg = 0; deg < 90; deg += 3) {
    const a = (deg * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, z] of points) {
      const u = x * cos + z * sin;
      const v = -x * sin + z * cos;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, deg, u0, u1, v0, v1, cos, sin };
  }
  const uc = (best.u0 + best.u1) / 2;
  const vc = (best.v0 + best.v1) / 2;
  return {
    x: uc * best.cos - vc * best.sin,
    z: uc * best.sin + vc * best.cos,
    w: best.u1 - best.u0,
    d: best.v1 - best.v0,
    deg: best.deg,
  };
}

const NO_BUILDINGS = {
  // Everything 60 m and over is the skyline's job (src/new-york-scenery.js).
  "new-york": [{ box: [-74.3, 40.5, -73.7, 40.95], minHeight: 60 }],
  // The Financial District's tall blocks and Alcatraz are modelled by hand (src/bay-scenery.js).
  "sf-bay": [
    { box: [-122.412, 37.788, -122.389, 37.804], minHeight: 14 },
    { box: [-122.4285, 37.8235, -122.4215, 37.83], minHeight: 0 },
  ],
};

function heightOf(tags) {
  const parsed = Number.parseFloat(String(tags.height ?? "").replace(",", "."));
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const levels = Number.parseFloat(tags["building:levels"]);
  if (Number.isFinite(levels) && levels > 0) return levels * 3.2 + 1;
  const kind = tags.building;
  if (["apartments", "commercial", "office", "hotel", "hospital"].includes(kind)) return 14;
  if (["industrial", "warehouse", "retail", "school", "university"].includes(kind)) return 8;
  if (["garage", "garages", "shed", "carport", "hut", "roof"].includes(kind)) return 3;
  return 6;
}

async function buildings() {
  const ways = new Map();
  let t = 0;
  for (const town of area.towns) {
    for (const tile of tiles(clip(town), areaId === "new-york" ? 0.03 : areaId === "hawaii" || areaId === "sf-bay" ? 0.045 : 0.07)) {
      const data = await overpass(`bld-${t++}`, `[out:json][timeout:240];way["building"]${bbox(tile)};out geom tags;`);
      for (const element of data.elements ?? []) {
        if (element.type === "way" && element.geometry && !ways.has(element.id)) ways.set(element.id, element);
      }
      process.stdout.write(".");
    }
  }
  console.log(` ${ways.size} building ways`);
  const flat = [];
  let kept = 0;
  const exclude = NO_BUILDINGS[areaId] ?? [];
  for (const way of ways.values()) {
    const projected = way.geometry.map(({ lon, lat }) => toWorld(lon, lat));
    if (projected.length < 4) continue;
    const rect = minRect(projected);
    const metresW = rect.w * 10;
    const metresD = rect.d * 10;
    if (metresW * metresD < Number(process.env.MIN_AREA ?? 24)) continue;
    const height = heightOf(way.tags ?? {});
    const first = way.geometry[0];
    const skip = exclude.some(({ box: [w, s, e, n], minHeight }) => first.lon >= w && first.lon <= e && first.lat >= s && first.lat <= n && height >= minHeight);
    if (skip) continue;
    // A rectangle that grossly overstates a thin, curved footprint is not worth drawing.
    flat.push(Math.round(rect.x * 10), Math.round(rect.z * 10), Math.round(metresW), Math.round(metresD), rect.deg, Math.round(height));
    kept += 1;
  }
  return { flat, kept };
}

const out = new URL(`../public/land/${areaId}-land.json`, import.meta.url);
let existing = {};
if (existsSync(out)) existing = JSON.parse(await readFile(out, "utf8"));
const result = { ...existing, area: areaId, unit: "m", source: "© OpenStreetMap contributors (ODbL)" };
if (what === "roads" || what === "all") {
  const { lines, points } = await roads();
  result.roads = lines;
  console.log(`${areaId}: ${lines.length} road/rail lines, ${points} points`);
}
if (what === "rivers" || what === "all") {
  const { lines, points } = await rivers();
  result.rivers = lines;
  console.log(`${areaId}: ${lines.length} river lines, ${points} points`);
}
if (what === "buildings" || what === "all") {
  const { flat, kept } = await buildings();
  result.buildings = flat;
  console.log(`${areaId}: ${kept} buildings`);
}
await writeFile(out, JSON.stringify(result));
const size = (await readFile(out)).length;
console.log(`wrote public/land/${areaId}-land.json (${(size / 1024).toFixed(0)} KB)`);
