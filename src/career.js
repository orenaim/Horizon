import { LESSONS } from "./school.js";
import { MISSIONS } from "./missions.js";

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
];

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
    return LESSONS.filter(({ id }) => this.school.passed(id)).length;
  }

  missionStars() {
    return MISSIONS.reduce((total, mission) => total + this.missions.stars(mission.id), 0);
  }

  points() {
    return this.lessonsPassed() * LESSON_POINTS
      + this.missionStars() * STAR_POINTS
      + this.earned().size * MILESTONE_POINTS;
  }

  /** The rank those points buy; Private and above also need the wings. */
  rank(points = this.points()) {
    let rank = RANKS[0];
    for (const candidate of RANKS) {
      if (points >= candidate.at && (candidate.at === 0 || this.school.hasWings())) rank = candidate;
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
    const wingsHeld = this.school.hasWings();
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

  /** One calm line saying what to do next. */
  nextGoal() {
    const progress = this.progress();
    if (!progress.wingsHeld) {
      const next = this.school.nextUp();
      const passed = this.lessonsPassed();
      return passed
        ? `${passed} of ${LESSONS.length} lessons passed. Next: lesson ${next.number}, ${next.title}.`
        : "Start with Flight school: eight short lessons and your Student Pilot wings.";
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
        earlier.push({ kind: "lesson", id: lesson.id, title: `Lesson ${lesson.number} · ${lesson.title}`, aircraft: "c172", area: "hawaii", time: this.school.best(lesson.id), date: null });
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
