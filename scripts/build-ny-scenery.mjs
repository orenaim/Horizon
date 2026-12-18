import { mkdir, readFile, writeFile } from "node:fs/promises";

// Bakes the New York Harbor set pieces into world coordinates: the bridge
// lines and the skyline (every building 60 m and over). Geometry is OpenStreetMap (ODbL), projected with the terrain's own
// frame so everything sits exactly on the elevation model.
//
//   node scripts/build-ny-scenery.mjs
//
// Heights come from OSM's `height` and `building:levels` where mapped. Where a
// tower is not, the skyline falls back to a modest default: from the air the
// footprint and the broad height of the district matter far more than any one
// block.

const overpassMirrors = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const terrain = JSON.parse(
  await readFile(new URL("../public/terrain/new-york-terrain.json", import.meta.url), "utf8"),
);
const [west, south, east, north] = terrain.sourceBounds;
const [worldWidth, worldDepth] = terrain.worldSize;
const toWorld = (lon, lat) => [
  ((lon - west) / (east - west) - 0.5) * worldWidth,
  ((north - lat) / (north - south) - 0.5) * worldDepth,
];
const round = (value, places = 2) => Number(value.toFixed(places));
const point = ({ lon, lat }) => toWorld(lon, lat).map((value) => round(value));

async function overpass(label, query, tries = 8) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const endpoint = overpassMirrors[attempt % overpassMirrors.length];
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "horizon-flight/0.1 (scenery build script)",
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(240000),
      });
      const text = await response.text();
      if (!response.ok || !text.startsWith("{")) throw new Error(`HTTP ${response.status}`);
      return JSON.parse(text);
    } catch (error) {
      const wait = 5000 * (attempt + 1);
      console.warn(`  ${label}: attempt ${attempt + 1} failed (${error.message}); retrying in ${wait / 1000}s`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw new Error(`${label}: gave up`);
}

const number = (value) => {
  const parsed = Number.parseFloat(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
};

function heightOf(tags, fallback) {
  const explicit = number(tags.height ?? tags["building:height"]);
  if (explicit) return explicit;
  const levels = number(tags["building:levels"]);
  if (levels) return levels * 3.6;
  return fallback;
}

const ringArea = (ring) => {
  let total = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    total += x1 * z2 - x2 * z1;
  }
  return Math.abs(total) / 2;
};

function footprints(data, fallbackHeight, { minArea = 0 } = {}) {
  const buildings = [];
  for (const element of data.elements) {
    if (element.type !== "way" || !element.tags?.building || !element.geometry) continue;
    let ring = element.geometry.map(point);
    if (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring = ring.slice(0, -1);
    if (ring.length < 3) continue;
    const heightM = round(heightOf(element.tags, fallbackHeight), 1);
    // World units are ten metres, so the footprint area in square metres is 100x.
    if (ringArea(ring) * 100 < minArea && heightM < 40) continue;
    buildings.push({ id: element.id, name: element.tags.name ?? null, heightM, polygon: ring });
  }
  return buildings;
}


const BRIDGES = [
  ["Brooklyn Bridge", "Brooklyn Bridge", [40.698, -74.008, 40.716, -73.98]],
  ["Manhattan Bridge", "Manhattan Bridge", [40.7, -74.0, 40.72, -73.975]],
  ["Williamsburg Bridge", "Williamsburg Bridge", [40.7, -73.995, 40.72, -73.95]],
  ["Queensboro Bridge", "Queensboro Bridge|Ed Koch Queensboro Bridge", [40.75, -73.97, 40.765, -73.935]],
  ["George Washington Bridge", "George Washington Bridge", [40.84, -73.97, 40.86, -73.93]],
  ["Verrazzano-Narrows Bridge", "Verrazzano", [40.59, -74.07, 40.625, -74.02]],
];
const bridges = [];
for (const [name, pattern, [s, w, n, e]] of BRIDGES) {
  const data = await overpass(name, `[out:json][timeout:120];way["bridge"]["name"~"${pattern}"]["highway"](${s},${w},${n},${e});out geom tags;`);
  const paths = data.elements.filter((el) => el.type === "way" && el.geometry).map((el) => el.geometry.map(point));
  // The two farthest-apart ends of everything tagged: the bridge's axis.
  const ends = paths.flatMap((path) => [path[0], path.at(-1)]);
  let best = null;
  for (const a of ends) for (const b of ends) {
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (!best || d > best.d) best = { a, b, d };
  }
  console.log(`  ${name}: ${paths.length} ways, axis ${best ? Math.round(best.d * 10) : 0} m`);
  if (best) bridges.push({ name, a: best.a, b: best.b });
}

const BOXES = [
  [-74.025, 40.7, -73.935, 40.8],
  [-74.08, 40.69, -74.02, 40.78],
  [-74.0, 40.685, -73.93, 40.76],
];
const seen = new Map();
let n = 0;
for (const [w, s, e, nn] of BOXES) {
  for (let lat = s; lat < nn - 1e-9; lat += 0.03) {
    for (let lon = w; lon < e - 1e-9; lon += 0.03) {
      const box = `${lat},${lon},${Math.min(lat + 0.03, nn)},${Math.min(lon + 0.03, e)}`;
      const data = await overpass(`sky-${n++}`, `[out:json][timeout:180];way["building"]["height"](${box});out geom tags;`);
      const levels = await overpass(`skyl-${n++}`, `[out:json][timeout:180];way["building"]["building:levels"~"^(1[6-9]|[2-9][0-9]|1[0-9][0-9])$"](${box});out geom tags;`);
      for (const element of [...data.elements, ...levels.elements]) if (!seen.has(element.id)) seen.set(element.id, element);
    }
  }
}
const downtown = footprints({ elements: [...seen.values()] }, 20, { minArea: 120 }).filter((b) => b.heightM >= 60);
downtown.sort((a, b) => b.heightM - a.heightM);
console.log(`  ${downtown.length} buildings 60 m and over (tallest ${downtown[0]?.heightM} m)`);

// Thin each ring: 1.5 m tolerance is invisible from the air.
function simplifyRing(ring, tolerance = 0.15) {
  let out = ring;
  for (let changed = true; changed && out.length > 4; ) {
    changed = false;
    for (let i = 0; i < out.length && out.length > 4; i += 1) {
      const a = out[(i + out.length - 1) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const cross = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
      if (cross < tolerance) {
        out = out.filter((_, j) => j !== i);
        changed = true;
      }
    }
  }
  return out;
}
for (const b of downtown) b.polygon = simplifyRing(b.polygon).map(([x, z]) => [round(x, 1), round(z, 1)]);

await mkdir(new URL("../public/scenery/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../public/scenery/new-york-scenery.json", import.meta.url),
  `${JSON.stringify({
    generated: new Date().toISOString().slice(0, 10),
    source: "OpenStreetMap contributors (ODbL 1.0)",
    bridges,
    downtown: downtown.slice(0, 1600).map(({ name, heightM, polygon }) => ({ name, heightM, polygon })),
  })}\n`,
);
console.log("Wrote public/scenery/new-york-scenery.json");
