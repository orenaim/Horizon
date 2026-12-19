// Landmark callouts: the world is real, so the game names it as you pass.
//
// Each area lists a handful of hand-picked places by latitude and longitude.
// They are projected with the same linear mapping as the nav map's position
// readout (the area's reference terrain bounds), so a callout fires where the
// map says you are. `radius` is in metres and sized to how big the place looks
// from the air: a peak or a bay is a few kilometres across, a lake more.
//
// A few places per area are hidden: they are named only when found, and shown
// as "???" with a vague hint in the Atlas (`hidden: true`, `hint`).
//
// A callout fires once per flight, only in the air, only below
// MAX_AGL_FT, and never while the pilot is low near a runway, where the
// screen belongs to the landing.

const FEET = 0.3048;
const UNITS_PER_METRE = 0.1;
const MAX_AGL_FT = 8000;
const RUNWAY_QUIET_AGL_FT = 500;
const RUNWAY_QUIET_RADIUS_M = 4000;
const CHECK_INTERVAL_S = 0.25;
const SHOW_MS = 4200;
// Neighbours (a peak and its glacier) wait their turn instead of cutting in.
const MIN_GAP_S = 6;

export const LANDMARKS = {
  hawaii: [
    { name: "Diamond Head", fact: "Lēʻahi · volcanic tuff cone · 761 ft", lat: 21.262, lon: -157.806, radius: 2200 },
    { name: "Waikīkī", fact: "Honolulu's beachfront, once a royal retreat", lat: 21.2793, lon: -157.8292, radius: 1800 },
    { name: "Pearl Harbor", fact: "USS Arizona Memorial · 7 December 1941", lat: 21.365, lon: -157.95, radius: 2800 },
    { name: "Hanauma Bay", fact: "A flooded volcanic crater, now a reef preserve", lat: 21.269, lon: -157.6938, radius: 1600 },
    { name: "Makapuʻu Point", fact: "Oʻahu's eastern tip · lighthouse since 1909", lat: 21.31, lon: -157.649, radius: 1800 },
    { name: "Nuʻuanu Pali", fact: "The windward cliffs of the Koʻolau Range", lat: 21.3667, lon: -157.7933, radius: 2200 },
    { name: "Mokoliʻi", fact: "A basalt islet off Kualoa Point", lat: 21.51, lon: -157.83, radius: 1600 },
    { name: "Waimea Bay", fact: "North Shore · big-wave surf in winter", lat: 21.642, lon: -158.066, radius: 1800 },
    { name: "Nā Pali Coast", fact: "Kauaʻi · sea cliffs rising 4,000 ft", lat: 22.175, lon: -159.64, radius: 4500 },
    { name: "Waimea Canyon", fact: "Kauaʻi · the Grand Canyon of the Pacific", lat: 22.07, lon: -159.66, radius: 3500 },
    { name: "Hanalei Bay", fact: "Kauaʻi · a crescent bay below green cliffs", lat: 22.21, lon: -159.5, radius: 2200 },
    { name: "Mānoa Falls", fact: "A 150 ft waterfall at the end of a rainforest trail", lat: 21.3333, lon: -157.8, radius: 1200, hidden: true, hint: "A waterfall tucked into a green valley above the city" },
    { name: "Koko Crater", fact: "A tuff cone with a botanical garden in its bowl", lat: 21.2837, lon: -157.6778, radius: 1100, hidden: true, hint: "A round crater near the south-east tip of Oʻahu" },
    { name: "Kīlauea Lighthouse", fact: "Kauaʻi · a 1913 lighthouse on a seabird sanctuary", lat: 22.2316, lon: -159.4, radius: 1300, hidden: true, hint: "A lighthouse on a headland on Kauaʻi's north shore" },
  ],
  "grand-canyon": [
    { name: "Grand Canyon Village", fact: "South Rim · lodges on the edge since 1905", lat: 36.0544, lon: -112.1401, radius: 2000 },
    { name: "Mather Point", fact: "Most visitors' first look into the canyon", lat: 36.0617, lon: -112.1078, radius: 1800 },
    { name: "Phantom Ranch", fact: "On the Colorado River, a mile below the rim", lat: 36.1057, lon: -112.0947, radius: 2200 },
    { name: "Hermits Rest", fact: "The west end of the South Rim road", lat: 36.0601, lon: -112.2108, radius: 2000 },
    { name: "Grandview Point", fact: "South Rim · one of the widest views east", lat: 35.9985, lon: -111.9875, radius: 2200 },
    { name: "Point Sublime", fact: "North Rim · a long finger into the canyon", lat: 36.199, lon: -112.244, radius: 2400 },
    { name: "Bright Angel Point", fact: "North Rim · about 1,000 ft above the South", lat: 36.198, lon: -112.052, radius: 2000 },
    { name: "Desert View Watchtower", fact: "Mary Colter's stone tower, 1932", lat: 36.0441, lon: -111.8261, radius: 2000 },
    { name: "Supai", fact: "Havasupai village, reached by trail, mule or helicopter", lat: 36.2364, lon: -112.6894, radius: 2400 },
    { name: "Havasu Falls", fact: "Turquoise water over red rock, below Supai", lat: 36.2553, lon: -112.6982, radius: 1200, hidden: true, hint: "A bright blue waterfall deep in a side canyon to the north-west" },
    { name: "Angels Window", fact: "A natural arch on a rim promontory at Cape Royal", lat: 36.028, lon: -111.922, radius: 1300, hidden: true, hint: "A rock window on a rim promontory in the east" },
    { name: "Ribbon Falls", fact: "A fern-green oasis off the North Kaibab trail", lat: 36.1383, lon: -112.0517, radius: 1200, hidden: true, hint: "A hidden waterfall north of the river, off the trail" },
  ],
  "grand-teton": [
    { name: "Grand Teton", fact: "Highest peak of the range · 13,775 ft", lat: 43.741, lon: -110.8024, radius: 2800 },
    { name: "Mount Moran", fact: "Its black dike runs up the east face · 12,605 ft", lat: 43.835, lon: -110.776, radius: 2600 },
    { name: "Jenny Lake", fact: "A glacial lake at the foot of the peaks", lat: 43.752, lon: -110.73, radius: 2000 },
    { name: "Jackson Lake", fact: "The Snake River's lake below Mount Moran", lat: 43.9, lon: -110.66, radius: 5000 },
    { name: "Oxbow Bend", fact: "A slow bend of the Snake River", lat: 43.865, lon: -110.55, radius: 1800 },
    { name: "Mormon Row", fact: "Weathered homestead barns on Antelope Flats", lat: 43.665, lon: -110.664, radius: 1800 },
    { name: "Jackson", fact: "The town at the south end of the valley", lat: 43.4799, lon: -110.7624, radius: 2000 },
    { name: "Teton Pass", fact: "The road over the range to Idaho · 8,431 ft", lat: 43.497, lon: -110.955, radius: 2200 },
    { name: "Hidden Falls", fact: "A cascade tumbling down Cascade Canyon", lat: 43.7456, lon: -110.749, radius: 1100, hidden: true, hint: "A waterfall across the lake from the boat dock" },
    { name: "Delta Lake", fact: "A turquoise tarn under the Grand's south-east face", lat: 43.7156, lon: -110.7845, radius: 1200, hidden: true, hint: "A small bright lake high on the shoulder of the range" },
    { name: "Kelly Warm Spring", fact: "A warm spring on the valley floor", lat: 43.6333, lon: -110.6403, radius: 1100, hidden: true, hint: "A warm pool on the flats to the east of the range" },
  ],
  tahoe: [
    { name: "Emerald Bay", fact: "Fannette Island, the lake's only island", lat: 38.955, lon: -120.105, radius: 2200 },
    { name: "Mount Tallac", fact: "Above the south shore · 9,735 ft", lat: 38.906, lon: -120.099, radius: 2200 },
    { name: "Lake Tahoe", fact: "1,645 ft deep and famously clear", lat: 39.09, lon: -120.03, radius: 4500 },
    { name: "Stateline", fact: "Where California meets Nevada on the shore", lat: 38.96, lon: -119.94, radius: 1800 },
    { name: "Sand Harbor", fact: "Granite boulders in clear shallows", lat: 39.199, lon: -119.931, radius: 1600 },
    { name: "Olympic Valley", fact: "Host of the 1960 Winter Olympics", lat: 39.197, lon: -120.235, radius: 2200 },
    { name: "Donner Lake", fact: "Below Donner Pass, the emigrant route west", lat: 39.323, lon: -120.265, radius: 2200 },
    { name: "Truckee", fact: "A railroad town in the Sierra", lat: 39.328, lon: -120.1833, radius: 2000 },
    { name: "Cave Rock", fact: "A volcanic plug the highway tunnels through", lat: 39.0222, lon: -119.9453, radius: 1100, hidden: true, hint: "A rocky outcrop on the east shore with a road through it" },
    { name: "Rubicon Point", fact: "A lighthouse above the deepest water on the west shore", lat: 38.991, lon: -120.107, radius: 1300, hidden: true, hint: "A lighthouse on the west shore, high over the lake" },
    { name: "Eagle Falls", fact: "A granite staircase of falls above Emerald Bay", lat: 38.9519, lon: -120.112, radius: 800, hidden: true, hint: "A waterfall draining into the south-west bay" },
  ],
  rainier: [
    { name: "Mount Rainier", fact: "Columbia Crest · 14,410 ft", lat: 46.8529, lon: -121.7604, radius: 3000 },
    { name: "Little Tahoma", fact: "Rainier's eastern shoulder · 11,138 ft", lat: 46.8495, lon: -121.713, radius: 1800 },
    { name: "Emmons Glacier", fact: "The largest glacier in the lower 48", lat: 46.865, lon: -121.72, radius: 2200 },
    { name: "Carbon Glacier", fact: "Reaches lower than any glacier in the lower 48", lat: 46.9, lon: -121.77, radius: 2200 },
    { name: "Paradise", fact: "One of the snowiest places on Earth", lat: 46.786, lon: -121.735, radius: 2000 },
    { name: "Sunrise", fact: "The highest point in the park you can drive to", lat: 46.915, lon: -121.642, radius: 2000 },
    { name: "Mowich Lake", fact: "The largest lake in the park", lat: 46.933, lon: -121.863, radius: 1600 },
    { name: "Packwood", fact: "A logging town on the Cowlitz River", lat: 46.607, lon: -121.675, radius: 2000 },
    { name: "Narada Falls", fact: "A 168 ft drop on the Paradise River", lat: 46.7686, lon: -121.7476, radius: 1000, hidden: true, hint: "A waterfall just below the big meadows" },
    { name: "Reflection Lakes", fact: "Small lakes that mirror the mountain", lat: 46.7679, lon: -121.7295, radius: 1000, hidden: true, hint: "Little lakes south-east of the summit, calm enough to mirror it" },
    { name: "Ohanapecosh Hot Springs", fact: "Warm springs in old-growth forest", lat: 46.7242, lon: -121.5686, radius: 1300, hidden: true, hint: "Warm water in the forest on the south-east side" },
  ],
  "sf-bay": [
    { name: "Golden Gate Bridge", fact: "Opened 1937 · towers 746 ft · a 4,200 ft main span", lat: 37.8199, lon: -122.4783, radius: 1700 },
    { name: "Alcatraz", fact: "The Rock · a federal prison from 1934 to 1963", lat: 37.8267, lon: -122.423, radius: 1100 },
    { name: "Bay Bridge", fact: "Opened 1936 · 4.5 miles to Oakland through Yerba Buena Island", lat: 37.8135, lon: -122.3569, radius: 2000 },
    { name: "Salesforce Tower", fact: "A tapering glass tower with an illuminated crown", lat: 37.789775, lon: -122.396914, radius: 900 },
    { name: "Transamerica Pyramid", fact: "853 ft · twin wings flank the white spire", lat: 37.7952, lon: -122.4028, radius: 1300 },
    { name: "Mount Tamalpais", fact: "Marin's sleeping maiden · 2,571 ft", lat: 37.9235, lon: -122.5965, radius: 2600 },
    { name: "Mount Diablo", fact: "A lone peak with a view of 40 counties · 3,849 ft", lat: 37.8816, lon: -121.9142, radius: 2600 },
    { name: "Marin Headlands", fact: "Old coast artillery on the cliffs north of the Gate", lat: 37.826, lon: -122.5, radius: 2400 },
    { name: "Angel Island", fact: "The bay's largest island, once a quarantine station", lat: 37.8607, lon: -122.435, radius: 1900 },
    { name: "Twin Peaks", fact: "Two hills that stand above the fog line · 922 ft", lat: 37.7544, lon: -122.4477, radius: 1500 },
    { name: "Berkeley Campanile", fact: "Sather Tower, a landmark over the Berkeley campus", lat: 37.8721, lon: -122.2578, radius: 1500 },
    { name: "Sutro Tower", fact: "A red-and-white broadcast tripod, 977 ft, over the fog", lat: 37.7552, lon: -122.4528, radius: 1000, hidden: true, hint: "A three-legged red and white radio tower on a hill in the middle of the city" },
    { name: "Lands End Labyrinth", fact: "A hand-laid stone labyrinth above the Pacific", lat: 37.7807, lon: -122.5113, radius: 900, hidden: true, hint: "A circle of stones on the cliffs at the city's north-west corner" },
    { name: "Hawk Hill", fact: "Raptors ride the wind here, and the fog spills over it", lat: 37.828, lon: -122.4994, radius: 1100, hidden: true, hint: "A grassy hill above the Marin side of the Gate, where the fog tumbles through" },
  ],
  "new-york": [
    { name: "Statue of Liberty", fact: "Copper, 305 ft with the pedestal · a gift from France, 1886", lat: 40.6892, lon: -74.0445, radius: 1100 },
    { name: "One World Trade Center", fact: "1,776 ft · the tallest building in the Western Hemisphere", lat: 40.7127, lon: -74.0134, radius: 1100 },
    { name: "Empire State Building", fact: "1,454 ft to the antenna · opened 1931", lat: 40.7484, lon: -73.9857, radius: 1100 },
    { name: "Chrysler Building", fact: "Steel Art Deco crown · 1,046 ft · 1930", lat: 40.7516, lon: -73.9755, radius: 900 },
    { name: "Brooklyn Bridge", fact: "Opened 1883 · a 1,595 ft main span, the first steel-wire suspension", lat: 40.7061, lon: -73.9969, radius: 1100 },
    { name: "Manhattan Bridge", fact: "Opened 1909 · twin stone-and-steel towers beside the Brooklyn", lat: 40.7075, lon: -73.9908, radius: 1000 },
    { name: "Williamsburg Bridge", fact: "Opened 1903 · the longest suspension span in the world, for a time", lat: 40.7133, lon: -73.9722, radius: 1100 },
    { name: "Queensboro Bridge", fact: "A cantilever bridge over Roosevelt Island · 1909", lat: 40.757, lon: -73.9544, radius: 1100 },
    { name: "George Washington Bridge", fact: "Two decks over the Hudson · a 3,500 ft main span", lat: 40.8517, lon: -73.9528, radius: 1500 },
    { name: "Verrazzano-Narrows Bridge", fact: "The Narrows' gate · 4,260 ft main span, 1964", lat: 40.6066, lon: -74.0447, radius: 1800 },
    { name: "Central Park", fact: "843 acres of green, 2.5 miles long, in the middle of Manhattan", lat: 40.7829, lon: -73.9654, radius: 2200 },
    { name: "Governors Island", fact: "A former Army post and Coast Guard base in the harbour", lat: 40.6895, lon: -74.0168, radius: 1100 },
    { name: "Yankee Stadium", fact: "The Bronx · home of the Yankees since 1923, rebuilt 2009", lat: 40.8296, lon: -73.9262, radius: 900 },
    { name: "Intrepid", fact: "A WWII carrier now a museum on the Hudson at Pier 86", lat: 40.7646, lon: -73.9996, radius: 800 },
    { name: "Unisphere", fact: "A 140 ft steel globe from the 1964 World's Fair, in Flushing Meadows", lat: 40.7467, lon: -73.8458, radius: 1000, hidden: true, hint: "A giant steel globe in a park in Queens, near the stadium and the tennis courts" },
    { name: "Little Red Lighthouse", fact: "A small red lighthouse under the George Washington Bridge", lat: 40.8497, lon: -73.9473, radius: 800, hidden: true, hint: "A tiny red lighthouse at the foot of a very big bridge" },
    { name: "Robbins Reef Light", fact: "A cast-iron lighthouse on a reef in Upper New York Bay", lat: 40.6567, lon: -74.0653, radius: 900, hidden: true, hint: "A lighthouse standing alone on a reef in the bay, off Staten Island" },
  ],
  moab: [
    { name: "Dead Horse Point", fact: "2,000 ft above a gooseneck of the Colorado", lat: 38.4706, lon: -109.7406, radius: 2000 },
    { name: "Grand View Point", fact: "Island in the Sky's southern tip", lat: 38.311, lon: -109.858, radius: 2200 },
    { name: "Mesa Arch", fact: "A rim-top arch framing the canyon below", lat: 38.389, lon: -109.868, radius: 1500 },
    { name: "Upheaval Dome", fact: "A crater whose origin is still argued over", lat: 38.438, lon: -109.928, radius: 1800 },
    { name: "The Confluence", fact: "The Green River meets the Colorado", lat: 38.1925, lon: -109.8853, radius: 2200 },
    { name: "Delicate Arch", fact: "Arches · Utah's best-known arch", lat: 38.7436, lon: -109.4993, radius: 1800 },
    { name: "Moab", fact: "The town between Arches and Canyonlands", lat: 38.5733, lon: -109.5498, radius: 2000 },
    { name: "Castleton Tower", fact: "A 400 ft sandstone spire above Castle Valley", lat: 38.651, lon: -109.37, radius: 1800 },
    { name: "Corona Arch", fact: "A 140 ft arch beside the Colorado River road", lat: 38.5753, lon: -109.6307, radius: 1100, hidden: true, hint: "A big sandstone arch in a side canyon north-west of town" },
    { name: "Wilson Arch", fact: "An arch beside the highway south of town", lat: 38.3303, lon: -109.5558, radius: 1000, hidden: true, hint: "A rock arch beside a highway to the south" },
    { name: "Fisher Towers", fact: "Red sandstone towers above Professor Valley", lat: 38.7233, lon: -109.3078, radius: 1600, hidden: true, hint: "Dark red spires on the far north-east edge of the map" },
  ],
};

/** Latitude/longitude to world x/z, by the nav map's linear mapping. */
export function landmarkToWorld(metadata, { lat, lon }) {
  const [west, south, east, north] = metadata.sourceBounds;
  const [width, depth] = metadata.worldSize;
  return {
    x: ((lon - west) / (east - west) - 0.5) * width,
    z: ((north - lat) / (north - south) - 0.5) * depth,
  };
}

export class LandmarkCallouts {
  /**
   * @param {object} world The FlightWorld.
   * @param {HTMLElement} element The callout container.
   * @param {() => Array<{lines?: number[][], x?: number, z?: number}>} airports
   */
  constructor(world, element, airports) {
    this.world = world;
    this.element = element;
    this.airports = airports;
    this.nameElement = element.querySelector("[data-landmark-name]");
    this.factElement = element.querySelector("[data-landmark-fact]");
    this.kickerElement = element.querySelector("[data-landmark-kicker]");
    this.places = [];
    this.placesFor = null;
    this.seen = new Set();
    this.flight = null;
    this.elapsed = 0;
    this.sinceShown = Infinity;
    this.last = performance.now();
    this.hideTimer = 0;
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  /** Projects the area's landmarks once its reference terrain has loaded. */
  preparePlaces() {
    const { region, terrainMetadata } = this.world;
    if (!region || !terrainMetadata) return false;
    if (this.placesFor === terrainMetadata) return true;
    this.placesFor = terrainMetadata;
    const radiusUnits = (metres) => metres * UNITS_PER_METRE;
    this.places = (LANDMARKS[region.id] ?? []).map((landmark) => ({
      ...landmark,
      ...landmarkToWorld(terrainMetadata, landmark),
      radiusUnits: radiusUnits(landmark.radius),
    }));
    return true;
  }

  hide() {
    clearTimeout(this.hideTimer);
    this.element.classList.remove("is-visible");
  }

  show(place) {
    // The listener may return a small heading, such as "New in your Atlas".
    const kicker = this.onShow?.(place);
    if (this.kickerElement) {
      this.kickerElement.textContent = kicker ?? "";
      this.kickerElement.hidden = !kicker;
    }
    this.nameElement.textContent = place.name;
    this.factElement.textContent = place.fact;
    this.element.classList.add("is-visible");
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.element.classList.remove("is-visible"), SHOW_MS);
  }

  nearRunway(x, z) {
    const limit = RUNWAY_QUIET_RADIUS_M * UNITS_PER_METRE;
    for (const airport of this.airports()) {
      for (const [x1, , z1, x2, , z2] of airport.lines ?? []) {
        // Distance to the runway's centreline segment.
        const dx = x2 - x1;
        const dz = z2 - z1;
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)) < limit) return true;
      }
      if (!airport.lines?.length && Number.isFinite(airport.x)
        && Math.hypot(x - airport.x, z - airport.z) < limit) return true;
    }
    return false;
  }

  tick(now) {
    requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 0.25);
    this.last = now;
    const world = this.world;
    if (!world.running || world.crashed) {
      this.hide();
      return;
    }
    if (world.paused) return;
    // A new flight (start or reset on runway) gets every landmark back.
    if (this.flight !== world.flightNumber) {
      this.flight = world.flightNumber;
      this.seen.clear();
      this.sinceShown = Infinity;
      this.hide();
    }
    this.elapsed += dt;
    this.sinceShown += dt;
    if (this.elapsed < CHECK_INTERVAL_S) return;
    this.elapsed = 0;
    if (this.sinceShown < MIN_GAP_S || !world.airborne || !this.preparePlaces()) return;

    const { x, y, z } = world.state.position;
    const aglFt = (y - world.getTerrainHeight(x, z)) / UNITS_PER_METRE / FEET;
    if (aglFt > MAX_AGL_FT) return;
    if (aglFt < RUNWAY_QUIET_AGL_FT && this.nearRunway(x, z)) return;

    let nearest = null;
    let nearestDistance = Infinity;
    for (const place of this.places) {
      if (this.seen.has(place.name)) continue;
      const distance = Math.hypot(x - place.x, z - place.z);
      if (distance < place.radiusUnits && distance < nearestDistance) {
        nearest = place;
        nearestDistance = distance;
      }
    }
    if (!nearest) return;
    this.seen.add(nearest.name);
    this.sinceShown = 0;
    this.show(nearest);
  }
}
