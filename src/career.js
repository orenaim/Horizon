import { LESSONS } from "./school.js";
import { MISSIONS } from "./missions.js";
import { LANDMARKS } from "./landmarks.js";

// Pilot career: ranks, a mission ladder and a logbook.
//
// Nothing here is a second source of truth for progress. Points are worked out
// from what Flight school and Missions already store (lessons passed, mission
// stars), plus a handful of milestones this module records. So every existing
// save counts from the first launch, and nothing is ever locked: ranks only
// colour the recommendations.
//
// Stored in localStorage under `horizon.career.v1` (a logbook of completed
// flights, milestones, totals). Reading and writing are wrapped the same way
// Flight school's are: a private window still gets a working career for the
// visit.

const STORE_KEY = "horizon.career.v1";
// Progress kept by the other two systems; "Reset career" clears all three.
const OTHER_KEYS = ["horizon.school.v1", "horizon.missions.v1"];

export const LESSON_POINTS = 10;
export const STAR_POINTS = 4;
export const MILESTONE_POINTS = 5;
// The Explorer's Atlas: a stamp for each place found, and a bonus for a full page.
export const LANDMARK_POINTS = 2;
export const HIDDEN_POINTS = 4;
export const AIRPORT_POINTS = 3;
export const AREA_COMPLETE_POINTS = 8;
/** Stamps that stand in for the wings: a pilot who has simply gone and looked has earned Private. */
export const EXPLORER_STAMPS = 12;
/** Today's flight: points for the first completion of each day, and a little more for a streak. */
export const DAILY_POINTS = 10;
export const STREAK_BONUS = 2;
export const STREAK_BONUS_DAYS = 5;
const LOG_LIMIT = 300;

/** Points to reach each rank. Private and above also need the Student Pilot wings. */
export const RANKS = [
  { id: "student", name: "Student", at: 0, line: "Learning the ropes." },
  { id: "private", name: "Private", at: 80, line: "Wings earned, and the whole map is open." },
  { id: "commercial", name: "Commercial", at: 140, line: "Flying for a reason now." },
  { id: "captain", name: "Captain", at: 220, line: "Trusted with the hard ones." },
  { id: "ace", name: "Ace", at: 300, line: "There is very little left that you haven't flown." },
];

const FIXED_MILESTONES = [
  { id: "night-landing", title: "First night landing" },
  { id: "storm-landing", title: "First landing in a storm" },
  { id: "soaring-climb", title: "First 1,000 ft soaring climb" },
  { id: "first-hover", title: "First hover" },
  { id: "first-rescue", title: "First rescue" },
  { id: "streak-3", title: "3-day streak" },
  { id: "streak-7", title: "7-day streak" },
  { id: "streak-14", title: "14-day streak" },
  { id: "streak-30", title: "30-day streak" },
];

/** Daily-streak lengths that get a moment of their own. */
export const STREAK_MILESTONES = [3, 7, 14, 30];

const today = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const emptyState = () => ({
  v: 1,
  log: [],
  milestones: {},
  flown: { aircraft: {}, areas: {} },
  totals: { flightSec: 0, distanceM: 0, landings: 0, bestLanding: null },
  stamps: {},
  areaDone: {},
  daily: { done: {}, streak: 0, last: null, best: 0, points: 0 },
  announced: null,
});

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return emptyState();
    const state = { ...emptyState(), ...saved };
    state.flown = { aircraft: saved.flown?.aircraft ?? {}, areas: saved.flown?.areas ?? {} };
    state.totals = { ...emptyState().totals, ...saved.totals };
    state.log = Array.isArray(saved.log) ? saved.log : [];
    state.milestones = saved.milestones && typeof saved.milestones === "object" ? saved.milestones : {};
    state.stamps = saved.stamps && typeof saved.stamps === "object" ? saved.stamps : {};
    state.areaDone = saved.areaDone && typeof saved.areaDone === "object" ? saved.areaDone : {};
    state.daily = { ...emptyState().daily, ...(saved.daily && typeof saved.daily === "object" ? saved.daily : {}) };
    if (!state.daily.done || typeof state.daily.done !== "object") state.daily.done = {};
    return state;
  } catch {
    return emptyState();
  }
}

export class Career {
  /**
   * @param {{school: object, missions: object, aircraft: {id: string, name: string}[],
   *   areas: {id: string, name: string}[]}} options
   */
  constructor({ school, missions, aircraft, areas }) {
    this.school = school;
    this.missions = missions;
    this.aircraft = aircraft;
    this.areas = areas;
    const existing = localStorage.getItem(STORE_KEY) !== null;
    this.state = load();
    this.dirty = false;
    // A save from before careers existed starts at the rank it has already earned,
    // without a rank-up card for something that happened last week.
    if (this.state.announced === null || !existing) {
      this.state.announced = this.rank().id;
      this.save();
    }
  }

  save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.state));
      this.dirty = false;
    } catch {
      // Private windows and full storage: the career still counts for this visit.
    }
  }

  // -- Milestones ----------------------------------------------------------

  milestoneList() {
    return [
      ...FIXED_MILESTONES,
      ...this.aircraft.map(({ id, name }) => ({ id: `aircraft:${id}`, title: `First flight in the ${name}` })),
      ...this.areas.map(({ id, name }) => ({ id: `area:${id}`, title: `First flight over ${name}` })),
    ];
  }

  /** What was flown before milestones were tracked: the school is Honolulu in the Cessna, missions name theirs. */
  inferredFlights() {
    const aircraft = new Set();
    const areas = new Set();
    if (LESSONS.some(({ id }) => this.school.passed(id))) {
      aircraft.add("c172");
      areas.add("hawaii");
    }
    for (const mission of MISSIONS) {
      if (this.missions.done(mission.id)) {
        aircraft.add(mission.aircraft);
        areas.add(mission.area);
      }
    }
    return { aircraft, areas };
  }

  /** Every milestone earned so far: recorded ones plus those the old progress proves. */
  earned() {
    const earned = new Map(Object.entries(this.state.milestones));
    const { aircraft, areas } = this.inferredFlights();
    for (const id of aircraft) if (!earned.has(`aircraft:${id}`)) earned.set(`aircraft:${id}`, { date: null });
    for (const id of areas) if (!earned.has(`area:${id}`)) earned.set(`area:${id}`, { date: null });
    return earned;
  }

  /** Records a milestone once. Returns its title when it is new, otherwise null. */
  milestone(id, detail = null) {
    if (this.earned().has(id)) return null;
    this.state.milestones[id] = { date: today(), ...(detail ? { detail } : {}) };
    this.save();
    return this.milestoneList().find((entry) => entry.id === id)?.title ?? null;
  }

  /** The first time in an aircraft or an area. Returns the titles that are new. */
  flew(aircraftId, areaId) {
    const found = [this.milestone(`aircraft:${aircraftId}`), this.milestone(`area:${areaId}`)];
    this.state.flown.aircraft[aircraftId] = true;
    this.state.flown.areas[areaId] = true;
    return found.filter(Boolean);
  }

  // -- Points and rank -----------------------------------------------------

  lessonsPassed() {
    // The per-aircraft landing lessons are practice: no points, no rank.
    return LESSONS.filter(({ id, landing }) => !landing && this.school.passed(id)).length;
  }

  missionStars() {
    return MISSIONS.reduce((total, mission) => total + this.missions.stars(mission.id), 0);
  }

  points() {
    let atlas = 0;
    for (const id of this.stamped().keys()) {
      atlas += id.startsWith("airport:") ? AIRPORT_POINTS : this.hiddenIds().has(id) ? HIDDEN_POINTS : LANDMARK_POINTS;
    }
    return this.lessonsPassed() * LESSON_POINTS
      + this.missionStars() * STAR_POINTS
      + this.earned().size * MILESTONE_POINTS
      + atlas
      + Object.keys(this.state.areaDone).length * AREA_COMPLETE_POINTS
      + (this.state.daily.points || 0);
  }

  // -- Daily Flight --------------------------------------------------------

  /** The day before a YYYY-MM-DD key, in local time. */
  static previous(key) {
    const [y, m, d] = key.split("-").map(Number);
    const date = new Date(y, m - 1, d - 1);
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /** The streak as it stands on a given day: kept if the last flight was today or yesterday. */
  streak(key) {
    const { last, streak } = this.state.daily;
    return last === key || last === Career.previous(key) ? streak : 0;
  }

  dailyResult(key) {
    return this.state.daily.done[key] ?? null;
  }

  /**
   * Call when a Daily Flight is flown to the end. The first completion of a
   * day extends the streak and awards points; repeats award nothing.
   */
  dailyDone(mission, count, key = mission.date) {
    const daily = this.state.daily;
    const previous = daily.done[key];
    daily.done[key] = { stars: Math.max(previous?.stars ?? 0, count), id: mission.id, title: mission.title };
    if (previous) {
      this.save();
      return { first: false, award: 0, streak: this.streak(key) };
    }
    daily.streak = daily.last === Career.previous(key) ? daily.streak + 1 : 1;
    daily.last = key;
    daily.best = Math.max(daily.best, daily.streak);
    const award = DAILY_POINTS + Math.min(daily.streak - 1, STREAK_BONUS_DAYS) * STREAK_BONUS;
    daily.points += award;
    // Each milestone is recorded once; the card is for the longest one newly reached.
    let milestone = null;
    for (const days of STREAK_MILESTONES) {
      if (days <= daily.streak && this.milestone(`streak-${days}`)) milestone = days;
    }
    this.save();
    return { first: true, award, streak: daily.streak, milestone };
  }

  // -- Atlas ---------------------------------------------------------------

  hiddenIds() {
    if (!this.hidden) {
      this.hidden = new Set();
      for (const [area, list] of Object.entries(LANDMARKS)) {
        for (const place of list) if (place.hidden) this.hidden.add(`landmark:${area}:${place.name}`);
      }
    }
    return this.hidden;
  }

  /** Every stamp: recorded ones plus those the tours and deliveries already flown prove. */
  stamped() {
    const found = new Map(Object.entries(this.state.stamps));
    for (const mission of MISSIONS) {
      if (!this.missions.done(mission.id)) continue;
      for (const name of mission.route ?? []) if (!found.has(`landmark:${mission.area}:${name}`)) found.set(`landmark:${mission.area}:${name}`, { date: null });
      for (const code of [mission.from?.code, mission.to?.code]) if (code && !found.has(`airport:${code}`)) found.set(`airport:${code}`, { date: null });
    }
    return found;
  }

  /** The Atlas page for an area: every slot, discovered or not. */
  page(areaId) {
    const area = this.areas.find(({ id }) => id === areaId);
    const found = this.stamped();
    const list = LANDMARKS[areaId] ?? [];
    const lats = list.map((place) => place.lat);
    const lons = list.map((place) => place.lon);
    const mid = [lats.reduce((a, b) => a + b, 0) / (lats.length || 1), lons.reduce((a, b) => a + b, 0) / (lons.length || 1)];
    const compass = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"];
    const kindOf = (name) => {
      const rules = [[/Bay|Harbor/, "A bay"], [/Falls/, "A waterfall"], [/Arch|Window/, "A rock arch"], [/Crater|Dome/, "A crater"],
        [/Lighthouse/, "A lighthouse"], [/Spring/, "A hot spring"], [/Glacier/, "A glacier"], [/Lake|Lakes/, "A lake"],
        [/Canyon|Gorge|Confluence|Bend/, "A river or canyon"], [/Pass/, "A mountain pass"], [/Point|Rest|Rock/, "A viewpoint"],
        [/Mount|Mt|Head|Tower|Towers|Tahoma|Teton|Moran|Tallac|Pali|Coast|Crest|Islet|Mokoli/, "A peak or cliff"],
        [/Village|Ranch|Row|Jackson|Truckee|Stateline|Moab|Supai|Paradise|Sunrise|Packwood|Valley|Waik/, "A place to settle"]];
      return rules.find(([test]) => test.test(name))?.[1] ?? "A landmark";
    };
    const where = (place) => {
      const dx = (place.lon - mid[1]) * Math.cos((mid[0] * Math.PI) / 180);
      const dy = place.lat - mid[0];
      const angle = Math.atan2(dy, dx);
      const km = Math.max(5, Math.round((Math.hypot(dx, dy) * 111) / 5) * 5);
      return `${compass[Math.round(((angle * 180) / Math.PI + 360) / 45) % 8]}|${km}`;
    };
    const vague = (place) => {
      const [dir, km] = where(place).split("|");
      return `${kindOf(place.name)}, about ${km} km ${dir} of the middle of the map`;
    };
    const slots = [
      ...list.map((place) => {
        const id = `landmark:${areaId}:${place.name}`;
        return {
          id, kind: place.hidden ? "hidden" : "landmark", name: place.name, fact: place.fact,
          hint: place.hint ?? vague(place), stamp: found.get(id) ?? null,
        };
      }),
      ...(area?.airfields ?? []).map((field) => {
        const id = `airport:${field.code}`;
        return { id, kind: "airport", name: field.name, fact: `${field.code} · ${field.locale}`, hint: `An airfield near ${field.locale}: land on its runway`, stamp: found.get(id) ?? null };
      }),
    ];
    const done = slots.filter((slot) => slot.stamp).length;
    return { id: areaId, name: area?.name ?? areaId, slots, done, total: slots.length, complete: done === slots.length && slots.length > 0, completed: this.state.areaDone[areaId] ?? null };
  }

  stampCount() {
    return this.stamped().size;
  }

  /**
   * Records a stamp once. Returns {fresh, area}: whether it was new, and the
   * area page it just completed, if it did.
   */
  stamp(id, areaId) {
    if (this.stamped().has(id)) return { fresh: false, area: null };
    this.state.stamps[id] = { date: today() };
    this.save();
    const page = this.page(areaId);
    if (page.complete && !this.state.areaDone[areaId]) {
      this.state.areaDone[areaId] = today();
      this.save();
      return { fresh: true, area: page };
    }
    return { fresh: true, area: null };
  }

  /** The rank those points buy; Private and above also need the wings. */
  rank(points = this.points()) {
    let rank = RANKS[0];
    for (const candidate of RANKS) {
      if (points >= candidate.at && (candidate.at === 0 || this.school.hasWings() || this.stampCount() >= EXPLORER_STAMPS)) rank = candidate;
    }
    return rank;
  }

  rankIndex() {
    return RANKS.indexOf(this.rank());
  }

  /** Where the pilot stands between this rank and the next. */
  progress() {
    const points = this.points();
    const rank = this.rank(points);
    const next = RANKS[RANKS.indexOf(rank) + 1] ?? null;
    const wingsHeld = this.school.hasWings() || this.stampCount() >= EXPLORER_STAMPS;
    const from = rank.at;
    const to = next?.at ?? rank.at;
    const fraction = next ? Math.min(1, Math.max(0, (points - from) / Math.max(1, to - from))) : 1;
    return { points, rank, next, fraction, from, to, wingsHeld, remaining: next ? Math.max(0, to - points) : 0 };
  }

  /**
   * The mission to suggest next: something not yet flown at or one step above
   * the pilot's rank, then anything short of three stars, then anything.
   */
  recommended() {
    const reach = this.rankIndex() + 1;
    const ladder = [...MISSIONS].sort((a, b) => a.rank - b.rank);
    const unflown = ladder.filter((mission) => !this.missions.done(mission.id));
    return unflown.find((mission) => mission.rank <= reach)
      ?? ladder.find((mission) => this.missions.stars(mission.id) < 3 && mission.rank <= reach)
      ?? unflown[0]
      ?? ladder.find((mission) => this.missions.stars(mission.id) < 3)
      ?? null;
  }

  /** The Flight school line: lessons only, nothing about places or missions. */
  schoolGoal() {
    if (this.progress().wingsHeld) return "Wings earned. Replay any lesson to beat your time.";
    const next = this.school.nextUp();
    const passed = this.lessonsPassed();
    return passed
      ? `${passed} of ${LESSONS.filter(({ landing }) => !landing).length} lessons passed. Next: lesson ${next.number}, ${next.title}.`
      : "Start with lesson one and earn your wings.";
  }

  /** One calm line saying what to do next. */
  nextGoal() {
    const progress = this.progress();
    if (!progress.wingsHeld) {
      const next = this.school.nextUp();
      const passed = this.lessonsPassed();
      const more = Math.max(0, EXPLORER_STAMPS - this.stampCount());
      const or = ` Or find ${more} more place${more === 1 ? "" : "s"} for your Atlas.`;
      return passed
        ? `${passed} of ${LESSONS.filter(({ landing }) => !landing).length} lessons passed. Next: lesson ${next.number}, ${next.title}.${or}`
        : `Start with Flight school and earn your wings.${or}`;
    }
    const mission = this.recommended();
    if (!progress.next) {
      return mission
        ? `You've reached Ace. ${mission.title} still has stars to earn.`
        : "You've reached Ace. Fly anywhere you like.";
    }
    const to = `${progress.remaining} point${progress.remaining === 1 ? "" : "s"} to ${progress.next.name}`;
    if (!mission) return `${to}. Fly somewhere new for a first-time bonus.`;
    const left = 3 - this.missions.stars(mission.id);
    return `${to}. Try ${mission.title}${left < 3 ? ` (${left} star${left === 1 ? "" : "s"} to go)` : ""}.`;
  }

  /**
   * Compares the rank now with the one last announced. A rank-up is returned
   * once; losing points (a reset) quietly lowers the mark.
   */
  checkRankUp() {
    const current = this.rank();
    const announced = RANKS.find(({ id }) => id === this.state.announced) ?? RANKS[0];
    if (RANKS.indexOf(current) > RANKS.indexOf(announced)) {
      this.state.announced = current.id;
      this.save();
      return current;
    }
    if (RANKS.indexOf(current) < RANKS.indexOf(announced)) {
      this.state.announced = current.id;
      this.save();
    }
    return null;
  }

  // -- Recording -----------------------------------------------------------

  addLog(entry) {
    this.state.log.unshift({ date: today(), ts: Date.now(), ...entry });
    if (this.state.log.length > LOG_LIMIT) this.state.log.length = LOG_LIMIT;
    this.save();
  }

  /** Call after school.record(). */
  lessonPassed(lesson, { time, aircraft = "c172", area = "hawaii" }) {
    this.addLog({ kind: "lesson", id: lesson.id, title: `Lesson ${lesson.number} · ${lesson.title}`, aircraft, area, time });
    return this.checkRankUp();
  }

  /** Call after missions.record(). */
  missionFlown(mission, { time, count }) {
    this.addLog({ kind: "mission", id: mission.id, title: mission.title, aircraft: mission.aircraft, area: mission.area, time, stars: count });
    return this.checkRankUp();
  }

  /** A touchdown that was not a crash. Returns any milestone titles it earned. */
  landed({ sinkFpm, night, storm, aircraft, area }) {
    const totals = this.state.totals;
    totals.landings += 1;
    if (Number.isFinite(sinkFpm) && (!totals.bestLanding || sinkFpm < totals.bestLanding.fpm)) {
      totals.bestLanding = { fpm: Math.round(sinkFpm), date: today(), aircraft, area };
    }
    this.save();
    const earned = [];
    if (night) earned.push(this.milestone("night-landing"));
    if (storm) earned.push(this.milestone("storm-landing"));
    return earned.filter(Boolean);
  }

  /** Accumulates time in the air and distance flown; writes through now and then. */
  flying(seconds, metres) {
    const totals = this.state.totals;
    totals.flightSec += seconds;
    totals.distanceM += metres;
    this.dirty = true;
  }

  flush() {
    if (this.dirty) this.save();
  }

  // -- Logbook -------------------------------------------------------------

  /** Completed flights, newest first; flights from before the logbook appear as "Earlier". */
  rows() {
    const logged = this.state.log;
    const seen = new Set(logged.map((entry) => `${entry.kind}:${entry.id}`));
    const earlier = [];
    for (const lesson of LESSONS) {
      if (this.school.passed(lesson.id) && !seen.has(`lesson:${lesson.id}`)) {
        earlier.push({ kind: "lesson", id: lesson.id, title: `Lesson ${lesson.number} · ${lesson.title}`, aircraft: lesson.aircraft ?? "c172", area: "hawaii", time: this.school.best(lesson.id), date: null });
      }
    }
    for (const mission of MISSIONS) {
      if (this.missions.done(mission.id) && !seen.has(`mission:${mission.id}`)) {
        earlier.push({ kind: "mission", id: mission.id, title: mission.title, aircraft: mission.aircraft, area: mission.area, time: this.missions.best(mission.id), stars: this.missions.stars(mission.id), date: null });
      }
    }
    return { logged, earlier };
  }

  totals() {
    return this.state.totals;
  }

  /** Clears the career and the Flight school and mission progress it is built from. */
  reset() {
    try {
      localStorage.removeItem(STORE_KEY);
      for (const key of OTHER_KEYS) localStorage.removeItem(key);
    } catch {
      // Nothing was stored that could be cleared.
    }
    this.state = emptyState();
    this.state.announced = "student";
  }
}
