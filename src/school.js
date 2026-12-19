// Flight school: short lessons with one clear goal each.
//
// A lesson is a fixed setup (Honolulu, Cessna 172, a runway or a trimmed air
// start) plus a goal that reads the flight state every frame. The goal says
// what the instructor tells you right now, what to watch, how close you are,
// and whether you have passed or need another go. Nothing here touches the
// flight model: lessons only watch.

const FEET_PER_UNIT = 32.8084;
const METRES_PER_UNIT = 10;
const FEET_PER_METRE = 3.28084;
const FPM_PER_MPS = 196.85;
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

/**
 * Where a position sits against a runway, in metres: `along` the landing
 * direction from the runway start (negative = still short of it) and `across`
 * it (positive = right of the centreline, looking down the runway).
 */
function againstRunway(runway, x, z) {
  const dx = x - runway.x;
  const dz = z - runway.z;
  const h = runway.heading;
  return {
    along: (dx * Math.sin(h) - dz * Math.cos(h)) * METRES_PER_UNIT,
    across: (dx * Math.cos(h) + dz * Math.sin(h)) * METRES_PER_UNIT,
  };
}

/** Distance in metres from a point to the nearest of a set of runway centrelines. */
function distanceToLines(lines, x, z) {
  let nearest = Infinity;
  // Runway lines are flat: [x1, z1, x2, z2].
  for (const [x1, z1, x2, z2] of lines ?? []) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
    nearest = Math.min(nearest, Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)) * METRES_PER_UNIT);
  }
  return nearest;
}

// Shared with missions.js, which reads the same flight state the same way.
export {
  distanceToLines, againstRunway, bearingTo, controlNames, wrap360, turnBetween, pad3, feet, GLIDEPATH,
  RUNWAY_START_OFFSET_M, FEET_PER_UNIT, METRES_PER_UNIT, FEET_PER_METRE, FPM_PER_MPS,
};

/** Compass bearing in degrees from one world point to another. */
const bearingTo = (from, to) => wrap360((Math.atan2(to.x - from.x, -(to.z - from.z)) * 180) / Math.PI);

/** Lessons forgive a firm arrival; only a really hard one fails. */
const HARD_LANDING_FPM = 500;
const GLIDEPATH = Math.tan((3 * Math.PI) / 180);
/** Where the touchdown aim point sits behind the runway start, in metres. */
const RUNWAY_START_OFFSET_M = 140;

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

/** Optional lesson: cold and dark to ready for takeoff, then the checklist. */
class StartupGoal {
  update(dt, flight) {
    const touch = coarsePointer();
    if (flight.startupStep < 3) {
      const lines = [
        "Battery on first: everything is dark until you do.",
        "Magnetos to BOTH.",
        "Clear the prop and start the engine.",
      ];
      return {
        line: `${lines[flight.startupStep]} ${touch ? "Tap the button on the card." : "Press Enter, or use the card."}`,
        label: "Start-up",
        value: `${flight.startupStep + 1} of 3`,
        progress: flight.startupStep / 3,
      };
    }
    const { done, count, total, next } = flight.checklist;
    if (done) return { pass: true };
    return {
      line: `Engine running. Next check: ${next.toLowerCase()}. ${touch ? "Open Checklist from the pause menu." : "K opens the checklist."}`,
      label: "Checks",
      value: `${count} of ${total}`,
      progress: 0.5 + (count / total) * 0.5,
    };
  }
}

/** Optional lesson: fly by the instruments, in the cockpit view, to hold 3,000 ft and heading 090. */
class ScanGoal {
  constructor() {
    this.targetAlt = 3000;
    this.targetHeading = 90;
    this.held = 0;
    this.captured = false;
  }

  update(dt, flight) {
    const keys = controlNames();
    const altOff = flight.altitude - this.targetAlt;
    const headOff = turnBetween(flight.heading, this.targetHeading);
    if (Math.abs(flight.bank) > 45) return { fail: "That bank went past 45°. Keep turns gentle: watch the attitude indicator and stay near 20°." };
    if (Math.abs(altOff) > 700) return { fail: "Altitude got away from you. Scan the altitude tape and the vertical speed, and make small corrections." };

    const altOk = Math.abs(altOff) <= (this.captured ? 100 : 150);
    const headOk = Math.abs(headOff) <= (this.captured ? 5 : 8);
    if (altOk && headOk) this.held += dt;
    else this.held = 0;
    if (this.held >= 20) return { pass: true };
    if (this.held > 0) this.captured = true;

    let line;
    if (!altOk) {
      line = altOff < 0
        ? `Altitude ${feet(flight.altitude)} ft on the right-hand tape: ease back (${keys.back}) and climb to 3,000.`
        : `Altitude ${feet(flight.altitude)} ft: ease the nose down (${keys.forward}) and settle at 3,000.`;
    } else if (!headOk) {
      const side = headOff > 0 ? "right" : "left";
      line = `Heading ${pad3(flight.heading)} on the strip along the bottom: turn ${side} (${side === "left" ? keys.left : keys.right}) to 090, then roll level.`;
    } else {
      line = "On the numbers: 3,000 ft and 090. Keep scanning attitude, altitude and heading, and hold them.";
    }
    return {
      line,
      label: "Hold 3,000 ft and 090 · seconds",
      value: `${Math.floor(this.held)} / 20`,
      progress: this.held / 20,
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
    // The shortest way round is the right way, even back the other way after
    // an overshoot. Only a near-180 (the start of turn two) is a coin toss,
    // and there the lesson's own side wins.
    const side = Math.abs(toGo) >= 170 ? step.side : toGo > 0 ? "right" : "left";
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


/**
 * Lesson 4: fly from Pearl Harbor to Diamond Head using the nav map, passing
 * when the landmark's callout fires.
 */
class NavigationGoal {
  constructor({ target }) {
    this.target = target;
    this.offCourse = 0;
  }

  update(dt, flight) {
    const keys = controlNames();
    if (flight.agl < 500) {
      return { fail: "You've come down quite low. Keep it around 2,000 ft so there's plenty of room over the city." };
    }
    const metres = Math.hypot(flight.x - this.target.x, flight.z - this.target.z) * METRES_PER_UNIT;
    if (flight.landmarks.has(this.target.name) || metres < 500) return { pass: true };

    const bearing = bearingTo(flight, this.target);
    const off = turnBetween(flight.heading, bearing);
    this.offCourse = Math.abs(off) > 20 ? this.offCourse + dt : 0;
    const km = (metres / 1000).toFixed(1);
    const side = off > 0 ? "right" : "left";
    let line;
    if (this.offCourse > 3) {
      line = `${this.target.name} is off to your ${side} now. Roll ${side} (${off > 0 ? keys.right : keys.left}) and bring the nose round to ${pad3(bearing)}°.`;
    } else if (Math.abs(flight.bank) > 10) {
      line = `Nice turn. Roll the wings level (${flight.bank > 0 ? keys.right : keys.left}) when the nose points at ${this.target.name}.`;
    } else if (flight.elapsed < 14) {
      line = `Pearl Harbor below you. Check the Nav map: ${this.target.name} is the point of land ahead, to the east.`;
    } else {
      line = `Good. Keep ${this.target.name} straight ahead, heading about ${pad3(bearing)}°.`;
    }
    return {
      line,
      label: `Distance to ${this.target.name}`,
      value: `${km} km`,
      progress: 1 - Math.min(1, metres / this.target.startMetres),
    };
  }
}

/**
 * Lessons 5 and 7: land on the runway. The coaching cue reads glidepath, speed
 * and the flare; a crosswind lesson also asks for a touchdown near the
 * centreline. The pass waits a couple of seconds after touchdown so the
 * landing has to settle, not just touch.
 */
class LandingGoal {
  constructor({ runway, targetSpeed, crosswind }) {
    this.runway = runway;
    this.targetSpeed = targetSpeed;
    this.crosswind = Boolean(crosswind);
    this.startDistance = null;
    this.settled = 0;
    this.touched = false;
  }

  /** A rewind undoes the touchdown along with everything else. */
  rewound() {
    this.settled = 0;
    this.touched = false;
  }

  update(dt, flight) {
    const keys = controlNames();
    const { along, across } = againstRunway(this.runway, flight.x, flight.z);
    const td = flight.touchdown;

    if (td) {
      this.touched = true;
      if (td.sinkFpm > HARD_LANDING_FPM) {
        return { fail: `That was a hard landing, ${feet(td.sinkFpm)} ft/min down. Start the flare a little higher, hold the nose up, and let it settle onto the runway.` };
      }
      if (!td.onPavement) {
        return { fail: "That touched down beside the runway. Line up with the centreline early, and keep the glidepath steady." };
      }
      if (this.crosswind && Math.abs(td.across) > 15) {
        const side = td.across > 0 ? "right" : "left";
        return { fail: `You touched down about ${feet(Math.abs(td.across) * FEET_PER_METRE)} ft ${side} of the centreline. In a crosswind, steer back toward the line early and keep it there.` };
      }
      this.settled = flight.airborne ? 0 : this.settled + dt;
      if (this.settled >= 2) {
        const sink = Math.round(td.sinkFpm / 10) * 10;
        const past = Math.max(0, Math.round(((td.along + RUNWAY_START_OFFSET_M) * FEET_PER_METRE) / 50) * 50);
        const feel = td.sinkFpm < 200 ? "a lovely, gentle touchdown"
          : td.sinkFpm < 350 ? "a good landing" : "a bit firm, but safe";
        let detail = `You touched down at ${feet(sink)} ft/min, ${feel}, about ${feet(past)} ft past the runway threshold.`;
        if (this.crosswind) {
          const side = td.across > 0 ? "right" : "left";
          detail += ` That's ${feet(Math.abs(td.across) * FEET_PER_METRE)} ft ${side} of the centreline, in a crosswind.`;
        }
        return { pass: true, detail };
      }
      return {
        line: "Hold it off, let it settle. Keep the nose gently up and the power at idle.",
        label: "Rolling out",
        value: `${Math.round(flight.speed)} kt`,
        progress: this.settled / 2,
        coach: { prompt: "Hold it off, let it settle" },
      };
    }

    const distance = Math.max(0, -along);
    this.startDistance ??= Math.max(distance, 1);
    const idealAgl = (distance * GLIDEPATH) * FEET_PER_METRE;
    const off = flight.agl - idealAgl;
    const band = Math.max(40, idealAgl * 0.15);
    const path = flight.agl < 60 ? null : off > band ? "high" : off < -band ? "low" : "on";
    const speed = flight.speed > this.targetSpeed + 8 ? "fast" : flight.speed < this.targetSpeed - 6 ? "slow" : "good";
    const flare = flight.agl < 45 && flight.airborne;
    const lateral = this.crosswind ? across : 0;
    const drifting = this.crosswind && Math.abs(across) > 12 && distance > 150;

    let line;
    if (flare) line = `Flare. Ease the nose up (${keys.back}) and bring the power to idle.`;
    else if (drifting) {
      const turn = across > 0 ? keys.left : keys.right;
      line = `You're drifting ${across > 0 ? "right" : "left"} of the centreline. A small roll ${across > 0 ? "left" : "right"} (${turn}), then level the wings.`;
    }
    else if (path === "high") line = `A little high. Ease the power back (${keys.less}) and let the nose settle.`;
    else if (path === "low") line = `A little low. Add some power (${keys.power}), then go back to the path.`;
    else if (speed === "fast") line = `A touch fast. Ease the power back (${keys.less}).`;
    else if (speed === "slow") line = `A touch slow. Add some power (${keys.power}) and lower the nose slightly.`;
    else if (this.crosswind) line = "On the path. The wind is pushing you sideways, so watch the centreline.";
    else line = `On the path. Hold ${Math.round(this.targetSpeed)} kt and aim for the start of the runway.`;

    return {
      line,
      label: "Height above runway",
      value: `${feet(flight.agl)} ft`,
      progress: 1 - Math.min(1, distance / this.startDistance),
      coach: {
        path,
        speed,
        prompt: flare ? "Flare · ease the nose up" : null,
        lateral: this.crosswind ? lateral : null,
      },
    };
  }
}


// ---------------------------------------------------------------------------
// Landing lessons, one per aircraft family
// ---------------------------------------------------------------------------

/**
 * What a good landing is for each aircraft, and how the instructor talks about
 * it. `speedKt` is filled in from the stabilised approach the lesson starts on.
 * `hardFpm` is the gentle pass limit (the aircraft's own crash limits are
 * further out); `perfectFpm` and `perfectAcross` (metres off the centreline) are
 * the Perfect tier. `flareAgl` is where the cue says to start the flare.
 */
const LANDING_PROFILES = {
  c172: {
    flareAgl: 40, hardFpm: 600, perfectFpm: 250, perfectAcross: 5, fast: 8, slow: 6,
    final: (kt) => `On the path. Hold ${kt} kt with a little power and aim for the runway numbers.`,
    flare: (k) => `Flare. Ease the nose up (${k.back}) and bring the power to idle.`,
    flarePrompt: "Flare · nose up, power to idle",
    hold: "Hold it off, let it settle. Keep the nose gently up and the power at idle.",
  },
  tbm: {
    flareAgl: 50, hardFpm: 650, perfectFpm: 300, perfectAcross: 6, fast: 8, slow: 6,
    final: (kt) => `On the path. Hold ${kt} kt. The turboprop is slow to spool, so make small, early power changes.`,
    flare: (k) => `Flare. Ease the nose up (${k.back}) and bring the power to idle; the propeller will bring the speed down.`,
    flarePrompt: "Flare · nose up, power idle",
    hold: "Hold the nose up and let the speed bleed off. Keep it straight with the rudder.",
  },
  a5: {
    flareAgl: 30, hardFpm: 500, perfectFpm: 250, perfectAcross: 5, fast: 8, slow: 5,
    final: (kt) => `On the path. Hold ${kt} kt. The A5 is light and floaty: small changes only.`,
    flare: (k) => `Flare. Ease the nose up (${k.back}), power to idle, and let it settle. Keep the nose up through touchdown.`,
    flarePrompt: "Flare · nose up, hold it off",
    hold: "Keep the nose up and let it settle. It will slow quickly.",
  },
  a5water: {
    flareAgl: 25, hardFpm: 400, perfectFpm: 200, perfectAcross: 25, fast: 8, slow: 5, water: true,
    final: (kt) => `On the path to the water lane. Hold ${kt} kt and keep the nose pointed down the lane, not at the shore.`,
    flare: (k) => `Flare. Ease the nose up (${k.back}), power to idle, and hold the nose up as it meets the water.`,
    flarePrompt: "Flare · hold the nose up for the water",
    hold: "Keep the nose up as the hull settles. The water will slow you.",
  },
  f35: {
    flareAgl: 60, hardFpm: 900, perfectFpm: 500, perfectAcross: 8, fast: 10, slow: 8,
    final: (kt) => `On the path. Hold ${kt} kt: the speed cue stands in for angle of attack. Fast floats you long, slow drops you.`,
    flare: (k) => `Flare. A small, firm pull (${k.back}) to hold the nose a few degrees up; ease the power to idle.`,
    flarePrompt: "Flare · hold the nose a few degrees up",
    hold: "Hold the nose up. Aerodynamic braking will bleed the speed off before the wheel brakes.",
  },
  a380: {
    flareAgl: 70, hardFpm: 800, perfectFpm: 450, perfectAcross: 10, fast: 10, slow: 8,
    final: (kt) => `Stabilised: on the path at ${kt} kt, gear and flaps set. Heavy jets want gentle, early corrections. Do not chase the path.`,
    flare: (k) => `Flare. A long, gentle pull (${k.back}), and bring the thrust to idle as the wheels near the runway.`,
    flarePrompt: "Flare · long and gentle, thrust to idle",
    hold: "Hold the attitude and let it settle. Brakes after the nose is down.",
  },
  glider: {
    flareAgl: 25, hardFpm: 550, perfectFpm: 300, perfectAcross: 8, fast: 8, slow: 5, spot: [150, 550],
    final: (kt, k) => `Hold ${kt} kt. Too high? Open the airbrakes (${k.brakes}); too low, close them. The aim is the box ahead.`,
    flare: (k) => `Flare. Ease the nose up (${k.back}) and level the wings. Keep the brakes where they are.`,
    flarePrompt: "Flare · level the wings, ease back",
    hold: "Hold it level and let it settle, then brake.",
  },
};

/**
 * A landing lesson for one aircraft: the approach is already stabilised, so the
 * lesson is about the last 100 feet. Pass is a safe arrival on the right surface
 * within the aircraft's sink limit; Perfect adds a gentle sink, a touchdown near
 * the centreline and speed on the target.
 */
class TypeLandingGoal {
  constructor({ runway, targetSpeed, profile, water }) {
    this.runway = runway;
    this.targetSpeed = targetSpeed;
    this.profile = LANDING_PROFILES[profile];
    this.water = Boolean(water);
    this.startDistance = null;
    this.settled = 0;
    this.touchSpeed = null;
  }

  rewound() {
    this.settled = 0;
    this.touchSpeed = null;
  }

  update(dt, flight) {
    const keys = { ...controlNames(), brakes: "B" };
    const p = this.profile;
    const { along, across } = againstRunway(this.runway, flight.x, flight.z);
    const td = flight.touchdown;

    if (td) {
      this.touchSpeed ??= flight.speed;
      if (td.sinkFpm > p.hardFpm * 1.6) {
        return { fail: `That was a hard landing, ${feet(td.sinkFpm)} ft/min down. Start the flare at ${p.flareAgl} ft, hold the nose up, and let it settle.` };
      }
      if (this.water ? td.onPavement : !td.onPavement) {
        return { fail: this.water ? "That touched down on the runway, not the water. The lane is the strip of water ahead; line up on it." : "That touched down beside the runway. Line up with the centreline early, and keep the glidepath steady." };
      }
      if (p.spot && (td.along + RUNWAY_START_OFFSET_M < p.spot[0] - 100 || td.along + RUNWAY_START_OFFSET_M > p.spot[1] + 150)) {
        return { fail: `That landed outside the box, about ${feet(Math.round(Math.max(0, (td.along + RUNWAY_START_OFFSET_M) * FEET_PER_METRE) / 50) * 50)} ft past the start. Use the airbrakes (${keys.brakes}) to steer the descent, then aim for the box.` };
      }
      if (td.sinkFpm > p.hardFpm) {
        return { fail: `That was a firm one, ${feet(td.sinkFpm)} ft/min down; the limit here is ${feet(p.hardFpm)}. Start the flare a little higher and hold the nose up as long as you can.` };
      }
      this.settled = flight.airborne ? 0 : this.settled + dt;
      if (this.settled >= 2) {
        const sink = Math.round(td.sinkFpm / 10) * 10;
        const past = Math.max(0, Math.round(((td.along + RUNWAY_START_OFFSET_M) * FEET_PER_METRE) / 50) * 50);
        const onSpeed = this.touchSpeed <= this.targetSpeed + p.fast && this.touchSpeed >= this.targetSpeed - p.slow - 8;
        const perfect = td.sinkFpm <= p.perfectFpm && Math.abs(td.across) <= p.perfectAcross && onSpeed;
        const where = this.water ? "on the water" : `about ${feet(past)} ft past the threshold`;
        const detail = perfect
          ? `Perfect. ${feet(sink)} ft/min down, ${where}, right on the centreline and on speed.`
          : `You touched down at ${feet(sink)} ft/min, ${where}. A good, safe landing. For Perfect: under ${feet(p.perfectFpm)} ft/min, within ${p.perfectAcross} m of the centreline, and at ${Math.round(this.targetSpeed)} kt.`;
        return { pass: true, perfect, detail };
      }
      return {
        line: p.hold,
        label: "Rolling out",
        value: `${Math.round(flight.speed)} kt`,
        progress: this.settled / 2,
        coach: { prompt: "Hold it off, let it settle" },
      };
    }

    const distance = Math.max(0, -along);
    this.startDistance ??= Math.max(distance, 1);
    const idealAgl = distance * GLIDEPATH * FEET_PER_METRE;
    const off = flight.agl - idealAgl;
    const band = Math.max(40, idealAgl * 0.15);
    const path = flight.agl < 60 ? null : off > band ? "high" : off < -band ? "low" : "on";
    const speed = flight.speed > this.targetSpeed + p.fast ? "fast" : flight.speed < this.targetSpeed - p.slow ? "slow" : "good";
    const flare = flight.agl < p.flareAgl && flight.airborne;
    const kt = Math.round(this.targetSpeed);
    let line;
    if (flare) line = p.flare(keys);
    else if (p.spot && path === "high") line = `A little high. Open the airbrakes (${keys.brakes}) to steepen the descent.`;
    else if (p.spot && path === "low") line = `A little low. Close the airbrakes, and ease the nose down a touch for speed.`;
    else if (p.spot && speed === "fast") line = `A touch fast. Ease back a little (${keys.back}), or open the airbrakes (${keys.brakes}).`;
    else if (p.spot && speed === "slow") line = `A touch slow. Lower the nose slightly (${keys.forward}).`;
    else if (path === "high") line = `A little high. Ease the power back (${keys.less}) and let the nose settle.`;
    else if (path === "low") line = `A little low. Add some power (${keys.power}), then go back to the path.`;
    else if (speed === "fast") line = `A touch fast. Ease the power back (${keys.less}).`;
    else if (speed === "slow") line = `A touch slow. Add some power (${keys.power}) and lower the nose slightly.`;
    else line = p.final(kt, keys);
    return {
      line,
      label: "Height above runway",
      value: `${feet(flight.agl)} ft`,
      progress: 1 - Math.min(1, distance / this.startDistance),
      coach: { path, speed, prompt: flare ? p.flarePrompt : null },
    };
  }
}

/**
 * Helicopter landing: settle onto the marked spot at the runway start from a
 * hover. Pass is a gentle touchdown close to the spot; Perfect is a very gentle
 * one almost on it.
 */
class HoverLandGoal {
  constructor({ runway }) {
    this.runway = runway;
    this.settled = 0;
    this.touchSpeed = null;
  }

  rewound() {
    this.settled = 0;
  }

  update(dt, flight) {
    const keys = controlNames();
    const { along, across } = againstRunway(this.runway, flight.x, flight.z);
    const td = flight.touchdown;
    const off = Math.hypot(along, across);
    if (td) {
      const miss = Math.hypot(td.along, td.across);
      if (td.sinkFpm > 450) return { fail: `That was a hard landing, ${feet(td.sinkFpm)} ft/min down. Come down slowly (${keys.less} on the collective) and cushion the last few feet.` };
      if (miss > 60) return { fail: `That settled about ${feet(miss * FEET_PER_METRE)} ft from the marked spot. Line up over it first, then come straight down.` };
      this.settled = flight.airborne ? 0 : this.settled + dt;
      if (this.settled >= 2) {
        const perfect = td.sinkFpm <= 150 && miss <= 15;
        const sink = Math.round(td.sinkFpm / 10) * 10;
        return {
          pass: true,
          perfect,
          detail: perfect
            ? `Perfect. ${feet(sink)} ft/min down and ${feet(miss * FEET_PER_METRE)} ft from the spot.`
            : `Down safely at ${feet(sink)} ft/min, ${feet(miss * FEET_PER_METRE)} ft from the spot. For Perfect: under 150 ft/min and within 50 ft.`,
        };
      }
      return { line: "Down. Lower the collective fully and let it settle.", label: "On the ground", value: `${Math.round(flight.agl)} ft`, progress: this.settled / 2 };
    }
    const gap = Math.hypot(along, across);
    let line;
    if (gap > 25) line = `Move over the spot: it is ${feet(gap * FEET_PER_METRE)} ft ${along > 0 ? "behind" : "ahead"} you. Small cyclic inputs (${keys.back}/${keys.forward}), then stop.`;
    else if (flight.agl > 60) line = `Over the spot. Lower the collective gently (${keys.less}) and hold position.`;
    else line = "Almost down. Keep it level, keep it over the spot, and slow the descent for the last few feet.";
    const slow = Math.abs(flight.climbFpm) < 400;
    return {
      line,
      label: "Height above ground",
      value: `${feet(flight.agl)} ft`,
      progress: 1 - Math.min(1, flight.agl / 130),
      coach: { speed: slow ? "good" : "fast", prompt: flight.agl < 25 ? "Cushion · slow the descent" : null },
      off,
    };
  }
}

/**
 * Lesson 6: on short final the instructor calls "Runway not clear". The
 * answer is full power and a climb to 1,000 ft above the ground. Landing
 * anyway is the one thing that doesn't pass.
 */
class GoAroundGoal {
  constructor({ runway, targetSpeed }) {
    this.runway = runway;
    this.targetSpeed = targetSpeed;
    this.called = false;
    this.calledAt = 0;
    this.startDistance = null;
  }

  rewound() {
    this.called = false;
  }

  update(dt, flight) {
    const keys = controlNames();
    const { along } = againstRunway(this.runway, flight.x, flight.z);
    const distance = Math.max(0, -along);
    this.startDistance ??= Math.max(distance, 1);

    if (flight.touchdown) {
      return {
        fail: this.called
          ? "That ended up as a landing. When you hear \"go around\", go straight to full power and climb away, even when you're close to the ground."
          : "You landed before the call. Stay on the path and be ready: the instructor will say when to go around.",
      };
    }
    // Fires on distance, with a height backstop so it always comes.
    if (!this.called && (distance < 900 || flight.agl < 220)) {
      this.called = true;
      this.calledAt = flight.elapsed;
    }

    if (!this.called) {
      const idealAgl = distance * GLIDEPATH * FEET_PER_METRE;
      const off = flight.agl - idealAgl;
      const band = Math.max(40, idealAgl * 0.15);
      const path = off > band ? "high" : off < -band ? "low" : "on";
      const speed = flight.speed > this.targetSpeed + 8 ? "fast" : flight.speed < this.targetSpeed - 6 ? "slow" : "good";
      return {
        line: "Fly the approach as normal. Stay on the path and be ready.",
        label: "Distance to runway",
        value: `${(distance / 1000).toFixed(1)} km`,
        progress: 1 - Math.min(1, distance / this.startDistance),
        coach: { path, speed, prompt: null },
      };
    }

    if (flight.agl >= 1000 && flight.speed > 50) return { pass: true, detail: "Going around is always a good decision. Nobody minds a second approach." };
    const full = flight.throttle >= 0.9;
    return {
      line: !full
        ? `Runway not clear, go around! Full power now: hold ${keys.power}.`
        : flight.climbFpm < 100
          ? `Full power. Hold ${keys.back} gently and climb away.`
          : "Climbing. Keep the wings level and keep the nose up.",
      label: "Climb to 1,000 ft above the ground",
      value: `${feet(flight.agl)} ft`,
      progress: flight.agl / 1000,
    };
  }
}

/**
 * Lesson 8: the checkride. Take off from Kalaeloa, fly to Honolulu, land on
 * any of its runways. No coaching cues: this one is yours.
 */
class CheckrideGoal {
  constructor({ destination }) {
    this.destination = destination;
    this.flown = 0;
    this.armedAt = null;
  }

  rewound(flight) {
    if (!flight.airborne) {
      this.flown = 0;
      this.armedAt = null;
    }
  }

  update(dt, flight) {
    const keys = controlNames();
    if (flight.airborne) this.flown += dt;
    // A wheel brushing the runway just after liftoff is not a landing: the
    // checkride only judges touchdowns made once the aircraft has really flown.
    if (this.armedAt == null && flight.agl > 150) this.armedAt = flight.elapsed;
    const td = this.armedAt != null && flight.touchdown?.t >= this.armedAt ? flight.touchdown : null;
    const metres = Math.hypot(flight.x - this.destination.x, flight.z - this.destination.z) * METRES_PER_UNIT;
    const flying = this.flown > 1.5 || flight.agl > 15;

    if (td) {
      const atHonolulu = td.onPavement && distanceToLines(this.destination.lines, td.x, td.z) < 70;
      if (td.sinkFpm > HARD_LANDING_FPM) {
        return { fail: `That landing was too firm, ${feet(td.sinkFpm)} ft/min down. Flare a little higher and let it settle. You've got this.` };
      }
      if (!atHonolulu) {
        return { fail: "That wasn't a Honolulu runway. The checkride finishes with a landing at Honolulu International: head east and line up with a runway." };
      }
      return { pass: true, detail: "Takeoff, a flight across Oʻahu's south shore and a safe landing at Honolulu. You've earned your Student Pilot wings." };
    }

    if (!flying) {
      return {
        line: flight.throttle < 0.95
          ? `Checkride, from Kalaeloa. Full throttle (${keys.power}), then ease back (${keys.back}) at 55 kt.`
          : `Rolling. Ease back on ${keys.back} at 55 kt and climb out.`,
        label: "Speed",
        value: `${Math.round(flight.speed)} kt`,
        progress: flight.speed / 55,
      };
    }
    if (this.armedAt == null && metres > 3000) {
      return {
        line: `You're flying. Keep a little ${keys.back} on and climb to 500 ft, then turn toward Honolulu.`,
        label: "Height above the ground",
        value: `${feet(flight.agl)} ft`,
        progress: flight.agl / 150,
      };
    }

    const bearing = bearingTo(flight, this.destination);
    const off = turnBetween(flight.heading, bearing);
    let line;
    if (metres < 2500) {
      line = flight.agl < 45
        ? `Flare. Ease the nose up (${keys.back}) and bring the power to idle.`
        : "Line up with a runway, power back, and fly the landing like lesson 5.";
    } else if (Math.abs(off) > 20) {
      line = `Honolulu is off to your ${off > 0 ? "right" : "left"}. Turn ${off > 0 ? "right" : "left"} (${off > 0 ? keys.right : keys.left}) toward ${pad3(bearing)}°.`;
    } else if (metres < 7000) {
      line = "Honolulu ahead. Start bringing the power back and descend toward the runways.";
    } else {
      line = `Good. Honolulu is dead ahead, about ${pad3(bearing)}°. Use the Nav map to check.`;
    }
    return {
      line,
      label: "Distance to Honolulu",
      value: `${(metres / 1000).toFixed(1)} km`,
      progress: 1 - Math.min(1, metres / this.destination.startMetres),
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
  {
    id: "navigation",
    number: 4,
    title: "Find your way",
    summary: "From Pearl Harbor, use the Nav map to fly to Diamond Head.",
    start: { kind: "air", nav: { from: "Pearl Harbor", to: "Diamond Head" }, altitudeFt: 2000, speed: 105 },
    goal: (setup) => new NavigationGoal(setup),
  },
  {
    id: "landing",
    number: 5,
    title: "Land it",
    summary: "Fly the approach and touch down on Honolulu's runway 08L.",
    start: { kind: "approach", runway: "08L", seconds: 90 },
    coaching: true,
    goal: (setup) => new LandingGoal(setup),
  },
  {
    id: "go-around",
    number: 6,
    title: "Go around",
    summary: "The runway isn't clear. Full power and climb away.",
    start: { kind: "approach", runway: "08L", seconds: 50 },
    coaching: true,
    goal: (setup) => new GoAroundGoal(setup),
  },
  {
    id: "crosswind",
    number: 7,
    title: "Crosswind",
    summary: "A gentle wind from the side. Land near the centreline.",
    start: { kind: "approach", runway: "08L", seconds: 80, windKt: 5 },
    coaching: true,
    goal: (setup) => new LandingGoal({ ...setup, crosswind: true }),
  },
  {
    id: "checkride",
    number: 8,
    title: "Checkride",
    summary: "Take off from Kalaeloa, fly to Honolulu and land. Earn your wings.",
    start: { kind: "runway", airport: "PHJR", runway: "04R" },
    wings: true,
    goal: (setup) => new CheckrideGoal(setup),
  },
  {
    id: "startup",
    number: 9,
    title: "Start-up and checks",
    summary: "Optional: cold and dark to ready for takeoff. Battery, magnetos, start, then the checklist.",
    start: { kind: "runway", coldStart: true },
    optional: true,
    goal: () => new StartupGoal(),
  },
  {
    id: "instrument-scan",
    number: 10,
    title: "Fly by the instruments",
    summary: "Optional: in the cockpit view, use the PFD to hold 3,000 ft and heading 090 for 20 seconds.",
    start: { kind: "air", east: 2000, south: 9000, altitudeFt: 2650, heading: 130, speed: 100, cockpit: true },
    optional: true,
    goal: () => new ScanGoal(),
  },
  // Landing lessons, one for each aircraft family. They start on a stabilised
  // approach so the lesson is about the landing itself. They are optional and
  // carry no rank points, so wings and ranks work as before.
  {
    id: "landing-c172",
    number: 11,
    title: "Landing the Cessna 172",
    summary: "Stabilised final, flare at 40 ft, a gentle touchdown on 08L. Aim for Perfect.",
    aircraft: "c172",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 90 },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "c172" }),
  },
  {
    id: "landing-tbm",
    number: 12,
    title: "Landing the TBM 930",
    summary: "A faster turboprop: hold the speed, small power changes, flare at 50 ft.",
    aircraft: "tbm",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 90 },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "tbm" }),
  },
  {
    id: "landing-a5",
    number: 13,
    title: "Landing the Icon A5",
    summary: "A light, floaty amphibian on the runway: flare early and hold the nose up.",
    aircraft: "a5",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 90 },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "a5" }),
  },
  {
    id: "landing-a5-water",
    number: 14,
    title: "Icon A5: a water landing",
    summary: "Alight on the water lane beside Honolulu: nose up, hold it off, and let the hull settle.",
    aircraft: "a5",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08W", seconds: 90, water: true },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "a5water", water: true }),
  },
  {
    id: "landing-f35",
    number: 15,
    title: "Landing the F-35",
    summary: "A fast jet on final: hold the approach speed, a firm flare, aerodynamic braking.",
    aircraft: "f35",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 60 },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "f35" }),
  },
  {
    id: "landing-a380",
    number: 16,
    title: "Landing the A380",
    summary: "A heavy jet: a stabilised approach, a long flare, and thrust to idle at the last moment.",
    aircraft: "a380",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 60 },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "a380" }),
  },
  {
    id: "landing-heli",
    number: 17,
    title: "Landing the helicopter",
    summary: "From a hover, move over the marked spot and settle onto it gently.",
    aircraft: "heli",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 1 },
    coaching: true,
    goal: (setup) => new HoverLandGoal(setup),
  },
  {
    id: "landing-glider",
    number: 18,
    title: "Landing the glider",
    summary: "Use the airbrakes to steer the descent and put it down inside the box.",
    aircraft: "glider",
    landing: true,
    optional: true,
    start: { kind: "approach", runway: "08L", seconds: 90 },
    coaching: true,
    goal: (setup) => new TypeLandingGoal({ ...setup, profile: "glider" }),
  },
];

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    if (!saved || typeof saved !== "object" || !saved.lessons) return { lessons: {}, badges: {} };
    // Older saves have no badges; lessons 1 to 3 progress is kept as it was.
    saved.badges = saved.badges && typeof saved.badges === "object" ? saved.badges : {};
    return saved;
  } catch {
    return { lessons: {}, badges: {} };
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
    this.cue = strip.querySelector("[data-lesson-cue]");
    this.cuePath = strip.querySelector("[data-cue-path]");
    this.cueSpeed = strip.querySelector("[data-cue-speed]");
    this.cueLine = strip.querySelector("[data-cue-prompt]");
    this.touchdown = null;
    this.landmarks = new Set();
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
    this.setup = setup;
    this.touchdown = null;
    this.landmarks.clear();
    this.windKt = lesson.start.windKt ?? 0;
    this.windFor = 0;
    this.renderCue(null);
    this.kicker.textContent = `Lesson ${lesson.number} · ${lesson.title}`;
    this.render({ line: "", label: "", value: "", progress: 0 });
    this.strip.classList.add("is-visible");
    document.body.classList.add("is-lesson");
  }

  /** Called after a rewind so a goal can forget what the rewind undid. */
  rewound() {
    if (!this.lesson || this.finished) return;
    this.touchdown = null;
    this.goal?.rewound?.(this.sample());
  }

  /** The world reports an arrival on the ground: remember how it went. */
  arrived(impact) {
    if (!this.lesson) return;
    const { position } = this.world.state;
    const runway = this.setup?.runway;
    this.touchdown = {
      outcome: impact.outcome,
      sinkFpm: impact.normalSpeed * FPM_PER_MPS,
      onPavement: impact.surface === "pavement",
      x: position.x,
      z: position.z,
      along: runway ? againstRunway(runway, position.x, position.z).along : 0,
      across: runway ? againstRunway(runway, position.x, position.z).across : 0,
      t: this.elapsed,
    };
  }

  /** A landmark callout has just appeared. */
  landmarkSeen(name) {
    if (this.lesson) this.landmarks.add(name);
  }

  hasWings() {
    return Boolean(this.progress.badges?.studentPilot);
  }

  end() {
    this.lesson = null;
    this.goal = null;
    this.world.lessonWind = null;
    this.renderCue(null);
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
    return LESSONS.find(({ id, optional }) => !optional && !this.passed(id)) ?? LESSONS[0];
  }

  perfect(lessonId) {
    return Boolean(this.progress.lessons[lessonId]?.perfect);
  }

  record(lesson, seconds, perfect = false) {
    const previous = this.progress.lessons[lesson.id];
    const best = previous?.best != null ? Math.min(previous.best, seconds) : seconds;
    this.progress.lessons[lesson.id] = { passed: true, best, ...(perfect || previous?.perfect ? { perfect: true } : {}) };
    if (lesson.wings) this.progress.badges.studentPilot = true;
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

  /** The glidepath, speed and flare cue. Only lessons that coach ever show it. */
  renderCue(coach) {
    if (!this.cue) return;
    this.cue.hidden = !coach;
    if (!coach) return;
    const { path, speed, prompt } = coach;
    const set = (element, state, text) => {
      element.dataset.state = state;
      if (element.textContent !== text) element.textContent = text;
    };
    this.cuePath.hidden = path === undefined || path === null;
    this.cueSpeed.hidden = speed === undefined || speed === null;
    if (path) set(this.cuePath, path === "on" ? "ok" : "warn", `Path · ${path === "on" ? "on path" : path}`);
    if (speed) set(this.cueSpeed, speed === "good" ? "ok" : "warn", `Speed · ${speed}`);
    this.cueLine.hidden = !prompt;
    if (prompt && this.cueLine.textContent !== prompt) this.cueLine.textContent = prompt;
  }

  sample() {
    const { state } = this.world;
    const degrees = 180 / Math.PI;
    return {
      x: state.position.x,
      z: state.position.z,
      agl: Math.max(0, (state.position.y - this.world.getTerrainHeight(state.position.x, state.position.z)) * FEET_PER_UNIT),
      climbFpm: state.verticalSpeed * METRES_PER_UNIT * FPM_PER_MPS,
      elapsed: this.elapsed,
      touchdown: this.touchdown,
      landmarks: this.landmarks,
      y: state.position.y,
      altitude: Math.max(0, state.position.y) * FEET_PER_UNIT,
      speed: state.velocity,
      heading: wrap360(state.heading * degrees),
      bank: state.roll * degrees,
      throttle: state.throttle,
      airborne: this.world.airborne,
      startupStep: this.world.startup ? this.world.startup.step : 3,
      checklist: this.world.checklistSummary(),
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
    this.updateWind(dt);

    const result = this.goal.update(dt, this.sample());
    if (result.pass) {
      this.finished = true;
      const lesson = this.lesson;
      const { best, newBest } = this.record(lesson, this.elapsed, result.perfect);
      this.render({ line: "Nicely done.", label: "", value: "", progress: 1 });
      this.renderCue(null);
      this.onPass?.(lesson, { time: this.elapsed, best, newBest, detail: result.detail, perfect: Boolean(result.perfect) });
      return;
    }
    if (result.fail) {
      this.finished = true;
      this.renderCue(null);
      this.onFail?.(this.lesson, result.fail);
      return;
    }
    this.render(result);
    this.renderCue(this.lesson.coaching ? result.coach ?? null : null);
  }

  /**
   * A gentle steady wind from the right of the landing runway, for the
   * crosswind lesson only. It eases in over ten seconds and only moves the
   * aircraft while it is flying; nothing else about the handling changes.
   */
  updateWind(dt) {
    const runway = this.setup?.runway;
    if (!this.windKt || !runway) {
      this.world.lessonWind = null;
      return;
    }
    this.windFor += dt;
    const strength = Math.min(1, this.windFor / 10) * this.windKt * 0.0514444;
    // Blowing from the right pushes toward the left of the landing direction.
    this.world.lessonWind = {
      x: -Math.cos(runway.heading) * strength,
      z: -Math.sin(runway.heading) * strength,
    };
  }
}
