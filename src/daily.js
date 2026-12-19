import { LANDMARKS } from "./landmarks.js";
import { MISSIONS } from "./missions.js";

// Daily Flight: one featured flight a day, with no server.
//
// Everything about today's flight comes from the local date through a seeded
// generator, so everyone on the same date gets the same flight: an area, an
// aircraft, a time of day, a weather and a goal. The result is an ordinary
// mission object (the same plain-data model src/missions.js uses), so the
// existing runner, goals and result card fly it unchanged.
//
// Goal types, each mapped to one the mission runner already has:
//   tour      visit three landmarks
//   delivery  land at another airfield inside a time
//   soar      climb a set height in a glider, on a thermal

/** Cruise speed in knots, for par times; only the aircraft a daily flight can use. */
const CRUISE_KT = { c172: 122, tbm: 330, a5: 95, glider: 55 };

/**
 * Airfield positions, for the length of a delivery. The mission flies the
 * airfield from the area's own data; these only size the par time.
 */
const FIELD_POSITION = {
  PHNL: [21.3187, -157.9225], PHJR: [21.3075, -158.0703], PHDH: [21.5794, -158.1971],
  PHLI: [21.976, -159.339], PHPA: [21.8967, -159.6026],
  KJAC: [43.6073, -110.7377], KDIJ: [43.7424, -111.0979],
  KTVL: [38.8939, -119.9953], KTRK: [39.32, -120.1394], KMEV: [39.003, -119.751], KCXP: [39.1922, -119.7339],
  "55S": [46.6036, -121.6745], "39P": [46.5, -122.2], KPLU: [47.1039, -122.2872],
  KCNY: [38.7587, -109.7548], UT53: [38.45, -109.7],
  KSFO: [37.6188, -122.375], KOAK: [37.7213, -122.2208], KSQL: [37.5119, -122.2495], KDVO: [38.1436, -122.5556],
  KJFK: [40.6398, -73.7789], KLGA: [40.7772, -73.874], KEWR: [40.6925, -74.1745], KTEB: [40.8501, -74.0608],
};

const TOUR_LIGHTS = ["default", "morning", "midday", "golden"];
const DELIVERY_LIGHTS = ["default", "morning", "midday", "golden"];
const SOAR_LIGHTS = ["midday", "morning"];
const TOUR_WEATHERS = [null, null, "scattered", "windy"];
const DELIVERY_WEATHERS = [null, "scattered", "overcast", "windy"];
const SOAR_AREAS = ["moab", "grand-canyon", "grand-teton", "tahoe"];

/** A small seeded generator (mulberry32), so a date always gives the same numbers. */
function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];

const kmBetween = (a, b) => {
  const dy = (a[0] - b[0]) * 111;
  const dx = (a[1] - b[1]) * 111 * Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

const minutesText = (seconds) => `${Math.round(seconds / 60)} minutes`;

function tourFlight(random, regions) {
  const area = pick(random, regions);
  const template = MISSIONS.find((mission) => mission.area === area.id && mission.type === "tour");
  const start = template?.start ?? { lat: LANDMARKS[area.id][0].lat, lon: LANDMARKS[area.id][0].lon, altitudeFt: 9000, heading: 0 };
  const near = LANDMARKS[area.id]
    .filter((place) => !place.hidden && kmBetween([start.lat, start.lon], [place.lat, place.lon]) < 45);
  // Three stops: a random first, then the two others closest to it, so the route is a sensible length.
  const first = pick(random, near);
  const rest = near
    .filter((place) => place !== first)
    .sort((a, b) => kmBetween([first.lat, first.lon], [a.lat, a.lon]) - kmBetween([first.lat, first.lon], [b.lat, b.lon]))
    .slice(0, 4);
  const second = rest.splice(Math.floor(random() * rest.length), 1)[0];
  const third = rest[Math.floor(random() * rest.length)];
  const route = [first, second, third].filter(Boolean);
  let length = kmBetween([start.lat, start.lon], [route[0].lat, route[0].lon]);
  for (let i = 1; i < route.length; i += 1) length += kmBetween([route[i - 1].lat, route[i - 1].lon], [route[i].lat, route[i].lon]);
  const aircraft = pick(random, ["c172", "c172", "tbm", "a5"]);
  const weather = pick(random, TOUR_WEATHERS);
  return {
    area: area.id,
    type: "tour",
    aircraft,
    light: pick(random, TOUR_LIGHTS),
    ...(weather ? { weather } : {}),
    title: `Three stops over ${area.name}`,
    pitch: `Visit ${route.map(({ name }) => name).join(", ").replace(/, ([^,]*)$/, " and $1")}.`,
    start,
    route: route.map(({ name }) => name),
    radiusM: 1500,
    minAglFt: 500,
    parSec: Math.round(((length * 1000) / (CRUISE_KT[aircraft] * 0.514444)) * 1.4 + 150),
  };
}

/** Fields added after the original draw; legacy dates ignore them so past flights stay the same. */
const NEWER_FIELDS = new Set(["KJFK", "KLGA", "KEWR", "KTEB"]);

function deliveryFlight(random, regions, legacy = false) {
  const options = [];
  for (const area of regions) {
    const fields = (area.airfields ?? []).filter((field) => FIELD_POSITION[field.code] && !(legacy && NEWER_FIELDS.has(field.code)));
    for (const from of fields) {
      for (const to of fields) {
        const km = from === to ? 0 : kmBetween(FIELD_POSITION[from.code], FIELD_POSITION[to.code]);
        if (km >= 12 && km <= 90 && from.runway && to.runway) options.push({ area, from, to, km });
      }
    }
  }
  if (!options.length) return null;
  const { area, from, to, km } = pick(random, options);
  const aircraft = pick(random, ["c172", "c172", "tbm", "a5"]);
  const weather = pick(random, DELIVERY_WEATHERS);
  const parSec = Math.round(((km * 1000) / (CRUISE_KT[aircraft] * 0.514444)) * 1.4 + 360);
  return {
    area: area.id,
    type: "delivery",
    aircraft,
    light: pick(random, DELIVERY_LIGHTS),
    ...(weather ? { weather } : {}),
    title: `${from.locale} to ${to.locale}`,
    pitch: `Take off from ${from.name} and land at ${to.name} inside ${minutesText(parSec)}.`,
    from: { code: from.code, runway: from.runway },
    to: { code: to.code, runway: to.runway },
    parSec,
    brief: `A parcel for ${to.name}. Land on runway ${to.runway} and keep it gentle.`,
    arrival: `${to.name}, parcel delivered.`,
  };
}

function soarFlight(random, regions) {
  const areas = regions.filter(({ id }) => SOAR_AREAS.includes(id));
  if (!areas.length) return null;
  const area = pick(random, areas);
  const place = pick(random, LANDMARKS[area.id].filter((entry) => !entry.hidden));
  const climbFt = 1000 + Math.round(random() * 4) * 250;
  return {
    area: area.id,
    type: "soar",
    aircraft: "glider",
    light: pick(random, SOAR_LIGHTS),
    weather: "scattered",
    title: `Thermal climb over ${area.name}`,
    pitch: `No engine: find a thermal near ${place.name} and climb ${climbFt.toLocaleString("en-US")} ft.`,
    start: { lat: place.lat, lon: place.lon, mode: "thermal", radiusM: 6000 },
    climbFt,
    parSec: 600,
    minAglFt: 400,
    brief: "Warm air rises off the sunlit ground and is topped by a cumulus. Bank into the lift and circle.",
  };
}

/** The local calendar date as YYYY-MM-DD. */
export function dateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Dates before this keep the original draw, so flights already flown (and streaks) are untouched. */
export const EVEN_AREAS_FROM = "2026-12-19";

const dayNumber = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

/** The areas in a seeded order for one cycle of `count` days. */
function cycleOrder(cycle, ids) {
  const random = seeded(`horizon-daily-cycle-${cycle}`);
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * The area for a date: every area once per cycle of days, in a seeded order, so
 * all areas are drawn evenly, and never the same area on two days running.
 * Depends only on the date and the list of areas.
 */
export function dailyArea(key, ids) {
  const count = ids.length;
  if (count < 2) return ids[0];
  const day = dayNumber(key);
  const cycle = Math.floor(day / count);
  const order = cycleOrder(cycle, ids);
  // The cycle must not open with the area the last one closed on.
  const previous = cycleOrder(cycle - 1, ids);
  if (order[0] === previous[count - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order[day % count];
}

/**
 * Today's flight for a date, as a mission object. `regions` is the list of
 * built areas ({id, name, airfields}).
 */
export function dailyMission(key, regions) {
  const random = seeded(`horizon-daily-${key}`);
  const built = regions.filter((region) => LANDMARKS[region.id]);
  const roll = random();
  if (key < EVEN_AREAS_FROM) {
    const flight = (roll < 0.4 ? tourFlight(random, built)
      : roll < 0.7 ? deliveryFlight(random, built, true)
        : soarFlight(random, built)) ?? tourFlight(random, built);
    return { id: `daily-${key}`, daily: true, date: key, rank: 1, ...flight };
  }
  const areaId = dailyArea(key, built.map(({ id }) => id).sort());
  const only = built.filter(({ id }) => id === areaId);
  const flight = (roll < 0.4 ? tourFlight(random, only)
    : roll < 0.7 ? deliveryFlight(random, only)
      : soarFlight(random, only)) ?? tourFlight(random, only);
  return { id: `daily-${key}`, daily: true, date: key, rank: 1, ...flight };
}
