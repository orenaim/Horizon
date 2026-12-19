/**
 * Graphics quality: Auto, High, Medium or Low.
 *
 * High is what the game has always rendered. Medium and Low trade the costs
 * that matter most on laptops and phones (how many pixels are drawn, the
 * shadow map, the size of the terrain photographs, the clouds, rain and night
 * lights, and how far the camera sees) for a smoother frame.
 *
 * Auto starts from what the device looks like and then watches frame times.
 * After about five seconds of flying under 45 fps it drops one notch and says
 * so; it never steps back up in a session, and a drop is remembered per device,
 * so a slow machine is not asked to find that out again.
 */

const STORE = "horizon.quality.v1";

export const LEVELS = {
  high: {
    label: "High",
    pixelRatio: 1.5,
    renderScale: 1,
    shadowMap: 2048,
    shadowEvery: 1,
    textureCap: 0,
    anisotropy: 16,
    clouds: "high",
    rain: 1,
    nightLights: 1,
    far: 20000,
    life: 1,
    detail: 1,
    trees: 1,
    treeReach: 1,
    roadReach: 500,
    roadMarks: true,
    roadLamps: 1,
    roadCars: 1,
    buildingReach: 400,
    buildingKeep: 1,
    waveLayers: 16,
    skyDetail: 1,
    cloudShadows: 1,
    godRays: 1,
    sunGlare: 1,
    riverReach: 1500,
    riverBanks: true,
    apronClutter: true,
    glassReflections: true,
    instrumentInterval: 1 / 20,
    waterFoam: 1,
    waterWakes: 1,
    waterGlints: 1,
  },
  medium: {
    label: "Medium",
    pixelRatio: 1,
    renderScale: 0.9,
    shadowMap: 1024,
    // The shadow pass costs the same vertices at any map size, so Medium redraws it every other frame.
    shadowEvery: 2,
    textureCap: 4096,
    anisotropy: 4,
    clouds: "high",
    rain: 0.6,
    nightLights: 0.6,
    far: 20000,
    life: 0.5,
    detail: 0.8,
    trees: 0.5,
    treeReach: 0.75,
    roadReach: 350,
    roadMarks: true,
    roadLamps: 0.6,
    roadCars: 0.5,
    buildingReach: 280,
    buildingKeep: 0.7,
    waveLayers: 8,
    skyDetail: 1,
    cloudShadows: 1,
    godRays: 0,
    sunGlare: 0,
    riverReach: 1000,
    riverBanks: true,
    apronClutter: true,
    glassReflections: true,
    instrumentInterval: 1 / 15,
    waterFoam: 0.6,
    waterWakes: 0.5,
    waterGlints: 0.6,
  },
  low: {
    label: "Low",
    pixelRatio: 1,
    renderScale: 0.75,
    shadowMap: 0,
    textureCap: 2048,
    anisotropy: 1,
    clouds: "low",
    rain: 0.4,
    nightLights: 0.35,
    far: 12000,
    life: 0.1,
    detail: 0.5,
    trees: 0.18,
    treeReach: 0.45,
    roadReach: 200,
    roadMarks: false,
    roadLamps: 0.3,
    roadCars: 0.15,
    buildingReach: 150,
    buildingKeep: 0.3,
    waveLayers: 6,
    skyDetail: 0,
    cloudShadows: 0,
    godRays: 0,
    sunGlare: 0,
    riverReach: 600,
    riverBanks: false,
    apronClutter: false,
    glassReflections: false,
    instrumentInterval: 1 / 10,
    waterFoam: 0,
    waterWakes: 0,
    waterGlints: 0,
  },
};

const ORDER = ["high", "medium", "low"];
export const MODES = ["auto", "high", "medium", "low"];

/** Below this a frame counts as slow (45 fps). */
const SLOW_FRAME = 1 / 45;
/** Seconds of sustained slow frames before a drop. */
const SUSTAIN = 5;
/** Seconds after a flight or area starts when hitches are ignored, and after a drop before the next. */
const SETTLE = 4;
const COOLDOWN = 20;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}") ?? {};
    return {
      mode: MODES.includes(saved.mode) ? saved.mode : "auto",
      auto: ORDER.includes(saved.auto) ? saved.auto : null,
    };
  } catch {
    return { mode: "auto", auto: null };
  }
}

/** A guess for a device that has not told us anything yet. */
function guessLevel() {
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = navigator.deviceMemory ?? 8;
  if (coarse || cores <= 4 || memory <= 4) return "medium";
  return "high";
}

export class QualityManager {
  /**
   * @param {(level: object, id: string) => void} apply Pushes a level's settings into the world.
   * @param {(message: string) => void} notify Shows a toast.
   */
  constructor(apply, notify) {
    this.apply = apply;
    this.notify = notify;
    const saved = load();
    this.mode = saved.mode;
    this.auto = saved.auto ?? guessLevel();
    this.slow = 0;
    this.settle = SETTLE;
    this.cooldown = 0;
    // What Auto did this visit, for the performance report: [{ from, to, atSeconds }].
    this.history = [];
    this.flown = 0;
    this.listeners = new Set();
    this.push();
  }

  get level() {
    return this.mode === "auto" ? this.auto : this.mode;
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ mode: this.mode, auto: this.auto }));
    } catch {
      // Not remembered between visits; it still applies now.
    }
  }

  push() {
    this.apply(LEVELS[this.level], this.level);
    for (const listener of this.listeners) listener(this);
  }

  /** The player's choice. Choosing Auto starts again from the remembered level. */
  setMode(mode) {
    if (!MODES.includes(mode)) return;
    this.mode = mode;
    this.slow = 0;
    this.settle = SETTLE;
    this.save();
    this.push();
  }

  cycle() {
    this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
  }

  /** Call when a flight or an area begins: loading hitches are not the player's frame rate. */
  settling() {
    this.settle = SETTLE;
    this.slow = 0;
  }

  /**
   * Call each frame with the real time since the last one, in seconds, while
   * flying. Only Auto ever acts on it.
   */
  sample(dt) {
    this.flown += Math.min(dt, 0.5);
    if (this.mode !== "auto") return;
    // Not a frame rate: a hidden tab, a long pause, a scene load.
    if (dt > 0.5) {
      this.slow = 0;
      return;
    }
    if (this.settle > 0) {
      this.settle -= dt;
      return;
    }
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return;
    }
    this.slow = dt > SLOW_FRAME ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    if (this.slow < SUSTAIN) return;
    this.slow = 0;
    const next = ORDER[ORDER.indexOf(this.auto) + 1];
    if (!next) return;
    this.history.push({ from: this.auto, to: next, atSeconds: Math.round(this.flown) });
    this.auto = next;
    this.cooldown = COOLDOWN;
    this.save();
    this.push();
    this.notify(`Graphics set to ${LEVELS[next].label} for smoother flight`);
  }

  onChange(listener) {
    this.listeners.add(listener);
  }

  /** "Auto · Medium" or "High". */
  describe() {
    return this.mode === "auto" ? `Auto · ${LEVELS[this.auto].label}` : LEVELS[this.mode].label;
  }
}
