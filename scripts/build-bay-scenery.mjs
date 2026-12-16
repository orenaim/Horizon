import { mkdir, readFile, writeFile } from "node:fs/promises";

// Bakes the San Francisco Bay set pieces into world coordinates: the Golden
// Gate and Bay Bridge decks, Alcatraz's buildings and the Financial District
// skyline. Geometry is OpenStreetMap (ODbL), projected with the terrain's own
// frame so everything sits exactly on the elevation model.
//
//   node scripts/build-bay-scenery.mjs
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
  await readFile(new URL("../public/terrain/sf-bay-terrain.json", import.meta.url), "utf8"),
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

console.log("Bridges");
const bridges = await overpass(
  "bridges",
  `[out:json][timeout:120];
(
  way["bridge"]["name"~"Golden Gate Bridge"](37.80,-122.49,37.84,-122.46);
  way["bridge"]["name"~"Bay Bridge|Oakland Bay Bridge"](37.77,-122.40,37.83,-122.30);
  way["bridge"]["highway"~"motorway"](37.785,-122.393,37.818,-122.358);
  way["bridge"]["highway"~"motorway"](37.808,-122.36,37.835,-122.30);
);
out geom tags;`,
);
const bridgeWays = bridges.elements
  .filter((element) => element.type === "way" && element.geometry)
  .map((element) => ({
    name: element.tags?.name ?? element.tags?.ref ?? "",
    highway: element.tags?.highway ?? null,
    path: element.geometry.map(point),
  }));
console.log(`  ${bridgeWays.length} bridge ways: ${bridgeWays.map(({ name, path }) => `${name} (${path.length})`).join("; ")}`);

console.log("Alcatraz");
const alcatraz = footprints(
  await overpass("alcatraz", `[out:json][timeout:90];way["building"](37.8235,-122.4285,37.8300,-122.4215);out geom tags;`),
  8,
);
console.log(`  ${alcatraz.length} buildings`);

console.log("Financial District");
const downtown = footprints(
  await overpass(
    "downtown",
    `[out:json][timeout:180];way["building"](37.7880,-122.4120,37.8040,-122.3890);out geom tags;`,
  ),
  18,
  { minArea: 250 },
);
// The tallest 700 carry the skyline; the Low graphics setting thins it at run time.
downtown.sort((a, b) => b.heightM - a.heightM);
console.log(`  ${downtown.length} buildings (tallest ${downtown[0]?.heightM} m), keeping ${Math.min(700, downtown.length)}`);

await mkdir(new URL("../public/scenery/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../public/scenery/sf-bay-scenery.json", import.meta.url),
  `${JSON.stringify({
    generated: new Date().toISOString().slice(0, 10),
    source: "OpenStreetMap contributors (ODbL 1.0)",
    bridges: bridgeWays,
    alcatraz,
    downtown: downtown.slice(0, 700),
  })}\n`,
);
console.log("Wrote public/scenery/sf-bay-scenery.json");
