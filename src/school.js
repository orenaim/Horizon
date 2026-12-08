// Flight school: short lessons with one clear goal each.
//
// A lesson is a fixed setup (Honolulu, Cessna 172, a runway or a trimmed air
// start) plus a goal that reads the flight state every frame. The goal says
// what the instructor tells you right now, what to watch, how close you are,
// and whether you have passed or need another go. Nothing here touches the
// flight model: lessons only watch.

const FEET_PER_UNIT = 32.8084;
const STORE_KEY = "horizon.school.v1";

const coarsePointer = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

/** Control names as the player will find them: keys, or the on-screen pads. */
function controlNames() {
  return coarsePointer()
    ? { back: "▲", forward: "▼", left: "◀", right: "▶", power: "Thr ▲", less: "Thr ▼" }
    : { back: "W", forward: "S", left: "A", right: "D", power: "↑", less: "↓" };
}

const wrap360 = (degrees) => ((degrees % 360) + 360) % 360;
/** Signed shortest turn from `from` to `to`, in degrees (positive = right). */
const turnBetween = (from, to) => ((to - from + 540) % 360) - 180;
const pad3 = (degrees) => Math.round(wrap360(degrees)).toString().padStart(3, "0");
const feet = (value) => Math.round(value).toLocaleString("en-US");

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

/** Lesson 1: full power, rotate, and keep climbing to 500 ft. */
class TakeoffGoal {
  constructor() {
    this.groundY = null;
    this.liftedOffFor = 0;
  }

  /** A rewind back onto the runway is a fresh takeoff roll, not a touchdown. */
  rewound(flight) {
    if (!flight.airborne) this.liftedOffFor = 0;
  }

  update(dt, flight) {
    const keys = controlNames();
    this.groundY ??= flight.y;
    const height = Math.max(0, (flight.y - this.groundY) * FEET_PER_UNIT);

    if (flight.airborne) this.liftedOffFor += dt;
    // A wheel brushing the runway in the first moment after liftoff is the
    // aircraft settling, not the pilot letting go: only count a return to the
    // runway once it has properly flown.
    const flown = this.liftedOffFor > 1.5 || height > 15;
    if (flown && !flight.airborne) {
      return {
        fail: `The wheels touched the runway again. After liftoff keep holding ${keys.back} gently, all the way to 500 ft.`,
      };
    }
    if (height >= 500 && flown) return { pass: true };

    if (flown || flight.airborne) {
      return {
        line: `You're flying. Keep holding ${keys.back} gently and climb to 500 ft.`,
        label: "Height above runway",
        value: `${feet(height)} ft`,
        progress: height / 500,
      };
    }
    if (flight.throttle < 0.95) {
      return {
        line: `Full throttle first: hold ${keys.power} until the power reads 100.`,
        label: "Power",
        value: `${Math.round(flight.throttle * 100)} %`,
        progress: flight.throttle,
      };
    }
    return {
      line: flight.speed < 50
        ? "Rolling. Keep it straight and let the speed build to 55 kt."
        : `55 kt: ease back on ${keys.back} and keep holding it.`,
      label: "Speed",
      value: `${Math.round(flight.speed)} kt`,
      progress: flight.speed / 55,
    };
  }
}

/** Lesson 2: climb to 3,000 ft, then hold it for fifteen seconds. */
class LevelOffGoal {
  constructor({ cruisePower }) {
    this.cruisePower = cruisePower;
    this.climbed = false;
    this.held = 0;
  }

  update(dt, flight) {
    const keys = controlNames();
    const target = 3000;
    const band = 150;
    const hold = 15;
    if (flight.altitude < 700) {
      return { fail: "Too low to carry on. Climb with gentle back pressure rather than a big pull." };
    }
    if (!this.climbed) {
      if (flight.altitude >= target - band) this.climbed = true;
      else {
        return {
          line: flight.throttle < 0.95
            ? `Full power (${keys.power}), then hold ${keys.back} gently to climb.`
            : flight.speed < 70
              ? `Speed is getting low. Ease off ${keys.back} a little and let it climb at 75 kt.`
              : `Hold ${keys.back} gently and climb to 3,000 ft.`,
          label: "Altitude · climb to 3,000",
          value: `${feet(flight.altitude)} ft`,
          progress: (flight.altitude - 1500) / (target - band - 1500),
        };
      }
    }

    const off = flight.altitude - target;
    if (Math.abs(off) <= band) this.held += dt;
    else this.held = 0;
    if (this.held >= hold) return { pass: true };

    const power = Math.round(this.cruisePower * 20) * 5;
    let line = `Level off: let go of ${keys.back} and bring the power back to about ${power} %.`;
    if (Math.abs(off) > band) {
      line = off > 0
        ? `A little high. Ease the nose down (${keys.forward}) or take off some power (${keys.less}).`
        : `A little low. Ease back (${keys.back}) or add some power (${keys.power}).`;
    } else if (this.held > 4) {
      line = "That's it. Small corrections, hold it steady.";
    }
    return {
      line,
      label: "Hold 3,000 ft ± 150",
      value: `${feet(flight.altitude)} ft · ${Math.ceil(hold - this.held)} s`,
      progress: this.held / hold,
    };
  }
}

/** Lesson 3: a left turn to 350, a right turn to 170, wings level after each. */
class TurnsGoal {
  constructor({ heading, altitude }) {
    this.altitude = altitude;
    this.steps = [
      { target: 350, side: "left" },
      { target: 170, side: "right" },
    ];
    this.step = 0;
    this.stepFrom = heading;
  }

  update(dt, flight) {
    const keys = controlNames();
    const drift = flight.altitude - this.altitude;
    if (Math.abs(flight.bank) > 45) {
      return { fail: "That bank went past 45°. Roll in gently and keep turns at about 30°." };
    }
    if (Math.abs(drift) > 300) {
      return {
        fail: drift > 0
          ? "You climbed more than 300 ft. In a turn, hold just a touch of back pressure, not a pull."
          : `You lost more than 300 ft. In a turn, hold a little back pressure (${keys.back}) to keep the nose up.`,
      };
    }

    const step = this.steps[this.step];
    const toGo = turnBetween(flight.heading, step.target);
    const rolledOut = Math.abs(flight.bank) < 7;
    if (Math.abs(toGo) <= 10 && rolledOut) {
      this.step += 1;
      this.stepFrom = flight.heading;
      if (this.step >= this.steps.length) return { pass: true };
      return this.update(0, flight);
    }

    const total = Math.abs(turnBetween(this.stepFrom, step.target)) || 1;
    // Within a quarter turn the shortest way round is the right way, even if
    // that is back the other way after an overshoot; further out, stick with
    // the lesson's side (the second turn is a full 180, either way is short).
    const side = Math.abs(toGo) <= 90 ? (toGo > 0 ? "right" : "left") : step.side;
    const roll = side === "left" ? keys.left : keys.right;
    // Rolling level is against the bank you actually have (positive = left wing down).
    const level = flight.bank > 0 ? keys.right : keys.left;
    // Is the nose still swinging towards the target, or away from it?
    const turningToward = (flight.bank > 0 ? "left" : "right") === side;
    let line;
    if (Math.abs(toGo) <= 10) line = `Now roll the wings level (${level}).`;
    // The assisted roll-out takes about 5° of heading, so ~12° to go is the moment.
    else if (Math.abs(toGo) <= 12 && Math.abs(flight.bank) > 10 && turningToward) line = `Coming up on ${step.target}. Start rolling level with ${level}.`;
    else if (Math.abs(flight.bank) > 10 && !turningToward) line = `Turning away from ${step.target}: roll level with ${level}, then turn ${side}.`;
    else if (Math.abs(flight.bank) < 10) line = `Roll ${side} with ${roll} and turn to ${step.target}.`;
    else if (drift < -100) line = `Nose is dropping: a touch of ${keys.back} to hold altitude.`;
    else line = `Good bank. Let the nose come round to ${step.target}.`;

    return {
      line,
      label: `Turn ${side} to ${step.target}° · ${this.step + 1} of 2`,
      value: `${pad3(flight.heading)}°`,
      progress: 1 - Math.min(Math.abs(toGo), total) / total,
    };
  }
}

// ---------------------------------------------------------------------------
// Lessons
// ---------------------------------------------------------------------------

/**
 * Every lesson flies the Cessna 172 out of Honolulu (PHNL 08R). Air-start
 * poses are offsets from the runway threshold in metres (east, south) so they
 * stay over open water off the south shore, clear of the Koʻolau.
 */
export const LESSONS = [
  {
    id: "takeoff",
    number: 1,
    title: "Takeoff",
    summary: "Full power, lift off and climb to 500 ft.",
    start: { kind: "runway" },
    goal: () => new TakeoffGoal(),
  },
  {
    id: "level-off",
    number: 2,
    title: "Climb and level off",
    summary: "Climb to 3,000 ft and hold it for 15 seconds.",
    start: { kind: "air", east: 1500, south: 5000, altitudeFt: 1500, heading: 100, speed: 95 },
    goal: (setup) => new LevelOffGoal(setup),
  },
  {
    id: "turns",
    number: 3,
    title: "Turns",
    summary: "Turn left to 350, then right to 170, wings level after each.",
    start: { kind: "air", east: 2000, south: 9000, altitudeFt: 3000, heading: 80, speed: 100 },
    goal: (setup) => new TurnsGoal(setup),
  },
];

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    return saved && typeof saved === "object" && saved.lessons ? saved : { lessons: {} };
  } catch {
    return { lessons: {} };
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(progress));
  } catch {
    // Private windows and full storage: the lesson still counts for this visit.
  }
}

export function formatLessonTime(seconds) {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${(whole % 60).toString().padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------

export class FlightSchool {
  /**
   * @param {object} world The FlightWorld.
   * @param {HTMLElement} strip The instructor strip.
   * @param {{onPass: Function, onFail: Function}} handlers
   */
  constructor(world, strip, { onPass, onFail }) {
    this.world = world;
    this.strip = strip;
    this.onPass = onPass;
    this.onFail = onFail;
    this.lesson = null;
    this.goal = null;
    this.elapsed = 0;
    this.progress = loadProgress();
    this.kicker = strip.querySelector("[data-lesson-kicker]");
    this.line = strip.querySelector("[data-lesson-line]");
    this.label = strip.querySelector("[data-lesson-label]");
    this.value = strip.querySelector("[data-lesson-value]");
    this.ring = strip.querySelector("[data-lesson-ring]");
    this.last = performance.now();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  get active() {
    return Boolean(this.lesson);
  }

  /** Starts watching a lesson; the caller has already put the aircraft in place. */
  begin(lesson, setup = {}) {
    this.lesson = lesson;
    this.goal = lesson.goal(setup);
    this.elapsed = 0;
    this.finished = false;
    this.flight = this.world.flightNumber;
    this.kicker.textContent = `Lesson ${lesson.number} · ${lesson.title}`;
    this.render({ line: "", label: "", value: "", progress: 0 });
    this.strip.classList.add("is-visible");
    document.body.classList.add("is-lesson");
  }

  /** Called after a rewind so a goal can forget what the rewind undid. */
  rewound() {
    if (this.lesson && !this.finished) this.goal?.rewound?.(this.sample());
  }

  end() {
    this.lesson = null;
    this.goal = null;
    this.strip.classList.remove("is-visible");
    document.body.classList.remove("is-lesson");
  }

  passed(lessonId) {
    return Boolean(this.progress.lessons[lessonId]?.passed);
  }

  best(lessonId) {
    return this.progress.lessons[lessonId]?.best ?? null;
  }

  /** The first lesson not yet passed, or the first one once all are done. */
  nextUp() {
    return LESSONS.find(({ id }) => !this.passed(id)) ?? LESSONS[0];
  }

  record(lesson, seconds) {
    const previous = this.progress.lessons[lesson.id];
    const best = previous?.best != null ? Math.min(previous.best, seconds) : seconds;
    this.progress.lessons[lesson.id] = { passed: true, best };
    saveProgress(this.progress);
    // Only beating an earlier time counts as a new best; a first pass is just a time.
    return { best, newBest: previous?.best != null && seconds < previous.best };
  }

  render({ line, label, value, progress }) {
    if (this.line.textContent !== line) this.line.textContent = line;
    if (this.label.textContent !== label) this.label.textContent = label;
    if (this.value.textContent !== value) this.value.textContent = value;
    const fill = Math.max(0, Math.min(1, progress ?? 0));
    this.ring.style.setProperty("--lesson-progress", fill.toFixed(3));
  }

  sample() {
    const { state } = this.world;
    const degrees = 180 / Math.PI;
    return {
      y: state.position.y,
      altitude: Math.max(0, state.position.y) * FEET_PER_UNIT,
      speed: state.velocity,
      heading: wrap360(state.heading * degrees),
      bank: state.roll * degrees,
      throttle: state.throttle,
      airborne: this.world.airborne,
    };
  }

  tick(now) {
    requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 0.25);
    this.last = now;
    const world = this.world;
    if (!this.lesson || this.finished) return;
    if (!world.running) {
      this.end();
      return;
    }
    this.strip.classList.toggle("is-visible", !world.crashed);
    if (world.paused || world.crashed) return;
    this.elapsed += dt;

    const result = this.goal.update(dt, this.sample());
    if (result.pass) {
      this.finished = true;
      const lesson = this.lesson;
      const { best, newBest } = this.record(lesson, this.elapsed);
      this.render({ line: "Nicely done.", label: "", value: "", progress: 1 });
      this.onPass?.(lesson, { time: this.elapsed, best, newBest });
      return;
    }
    if (result.fail) {
      this.finished = true;
      this.onFail?.(this.lesson, result.fail);
      return;
    }
    this.render(result);
  }
}
