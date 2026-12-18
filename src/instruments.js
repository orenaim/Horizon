// Live cockpit instruments.
//
// Every dial is its own small canvas texture. The static face (scale, numerals,
// coloured arcs) is drawn once; a redraw only lays the face down again and adds
// the needles, and it happens at most ~20 times a second, only while the
// cockpit camera is up. Needles chase the real sim value through a damped
// spring, so they have a little inertia and never jump.
//
// `FlightData` is one preallocated object main.js fills each frame: nothing in
// here allocates once the instruments are built.

import * as THREE from "three";

const SIZE = 192;
const C = SIZE / 2;
const TAU = Math.PI * 2;
const rad = (deg) => (deg * Math.PI) / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** The sim state the instruments read. Filled in by the world, never owned here. */
export function makeFlightData() {
  return {
    speedKt: 0,
    altFt: 0,
    pitchDeg: 0,
    rollDeg: 0,
    headingDeg: 0,
    turnRate: 0, // degrees per second, right positive
    slip: 0, // lateral acceleration in g, right positive
    vsiFpm: 0,
    rpm: 0,
    throttle: 0,
    fuelFrac: 1,
    oilPsi: 0,
    engineOn: true,
    night: 0,
    power: 1,
    kollsman: 29.92,
    rotorPct: 100, // helicopter main rotor speed, percent of flight speed
    torquePct: 0, // helicopter torque, percent of the continuous rating
  };
}

// Clockwise-from-top angle to a point on a circle.
function px(deg, r) {
  return C + Math.sin(rad(deg)) * r;
}
function py(deg, r) {
  return C - Math.cos(rad(deg)) * r;
}

function line(ctx, deg, r0, r1) {
  ctx.beginPath();
  ctx.moveTo(px(deg, r0), py(deg, r0));
  ctx.lineTo(px(deg, r1), py(deg, r1));
  ctx.stroke();
}

function arc(ctx, deg0, deg1, r, width, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(C, C, r, rad(deg0 - 90), rad(deg1 - 90));
  ctx.stroke();
}

function text(ctx, s, x, y, size, colour = "#e8ebe2", align = "center") {
  ctx.fillStyle = colour;
  ctx.font = `700 ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}

function needle(ctx, deg, tail, tip, width, colour = "#f4f1e2") {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  line(ctx, deg, -tail, tip);
}

function hub(ctx, r = 7) {
  ctx.fillStyle = "#1c2123";
  ctx.beginPath();
  ctx.arc(C, C, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#555d5e";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function faceBackground(ctx) {
  ctx.fillStyle = "#0d1113";
  ctx.fillRect(0, 0, SIZE, SIZE);
}

/** A soft diagonal sheen laid over the glass; skipped on Low. */
function makeGlass() {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, SIZE, SIZE * 0.9);
  g.addColorStop(0, "rgba(255,255,255,0.0)");
  g.addColorStop(0.18, "rgba(255,255,255,0.16)");
  g.addColorStop(0.34, "rgba(255,255,255,0.0)");
  g.addColorStop(0.8, "rgba(190,215,255,0.05)");
  g.addColorStop(1, "rgba(190,215,255,0.0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(C, C, SIZE * 0.5, 0, TAU);
  ctx.fill();
  return canvas;
}

let sharedGlass = null;

// ---------------------------------------------------------------------------
// C172 dial definitions
//
// Each has `face(ctx)` for the static art, `track(data, out)` writing the
// quantities the needles follow (smoothed with `omega`), and `needles(ctx, v,
// data)` for the moving parts. `out` is a scratch array: no allocation.
// ---------------------------------------------------------------------------

const AIRSPEED_MIN = 20;
const AIRSPEED_MAX = 180;
const speedAngle = (kt) => -150 + (clamp(kt, AIRSPEED_MIN, AIRSPEED_MAX) - AIRSPEED_MIN) * (300 / (AIRSPEED_MAX - AIRSPEED_MIN));

const AIRSPEED = {
  omega: 7,
  face(ctx) {
    faceBackground(ctx);
    // C172 speed range markings (KIAS): white = flap range, green = normal, yellow = caution.
    arc(ctx, speedAngle(40), speedAngle(85), 72, 6, "#f1f1e6");
    arc(ctx, speedAngle(48), speedAngle(129), 80, 7, "#46c36b");
    arc(ctx, speedAngle(129), speedAngle(163), 80, 7, "#f2cc3c");
    ctx.strokeStyle = "#e4412e";
    ctx.lineWidth = 4;
    line(ctx, speedAngle(163), 66, 88);
    ctx.strokeStyle = "#d8ded6";
    for (let kt = 40; kt <= 160; kt += 10) {
      ctx.lineWidth = kt % 20 === 0 ? 3 : 1.5;
      line(ctx, speedAngle(kt), kt % 20 === 0 ? 60 : 66, 70);
      if (kt % 20 === 0) text(ctx, String(kt), px(speedAngle(kt), 49), py(speedAngle(kt), 49), 17);
    }
    text(ctx, "AIRSPEED", C, 128, 13, "#aab3ab");
    text(ctx, "KNOTS", C, 144, 12, "#aab3ab");
  },
  track: (d, out) => { out[0] = speedAngle(d.speedKt); },
  needles(ctx, v) {
    needle(ctx, v[0], 16, 74, 5);
    hub(ctx);
  },
};

const ALTIMETER = {
  omega: 6,
  face(ctx) {
    faceBackground(ctx);
    ctx.strokeStyle = "#d8ded6";
    for (let i = 0; i < 50; i += 1) {
      ctx.lineWidth = i % 5 === 0 ? 3 : 1.4;
      line(ctx, i * 7.2, i % 5 === 0 ? 70 : 77, 85);
    }
    for (let n = 0; n < 10; n += 1) text(ctx, String(n), px(n * 36, 56), py(n * 36, 56), 21);
    text(ctx, "ALT", C, 130, 13, "#aab3ab");
  },
  // Pressure-corrected altitude, so the Kollsman knob really changes the reading.
  track: (d, out) => {
    const indicated = Math.max(-900, d.altFt + (d.kollsman - 29.92) * 1000);
    out[0] = ((indicated % 1000) / 1000) * 360;
    out[1] = ((indicated % 10000) / 10000) * 360;
    out[2] = (indicated / 100000) * 360;
  },
  needles(ctx, v, d) {
    // Kollsman window
    ctx.fillStyle = "#050707";
    ctx.fillRect(C + 22, C - 10, 54, 20);
    text(ctx, d.kollsman.toFixed(2), C + 49, C, 15, "#f0e8cc");
    needle(ctx, v[1], 6, 40, 8, "#f4f1e2");
    needle(ctx, v[0], 14, 76, 4);
    ctx.fillStyle = "#f4f1e2";
    ctx.beginPath();
    ctx.moveTo(px(v[2], 82), py(v[2], 82));
    ctx.lineTo(px(v[2] - 6, 70), py(v[2] - 6, 70));
    ctx.lineTo(px(v[2] + 6, 70), py(v[2] + 6, 70));
    ctx.fill();
    hub(ctx, 6);
  },
};

const ATTITUDE = {
  omega: 9,
  face: faceBackground,
  track: (d, out) => { out[0] = d.pitchDeg; out[1] = d.rollDeg; },
  needles(ctx, v) {
    const pitch = clamp(v[0], -40, 40);
    const roll = v[1];
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, 80, 0, TAU);
    ctx.clip();
    ctx.translate(C, C);
    ctx.rotate(rad(-roll));
    const shift = pitch * 2.1;
    ctx.fillStyle = "#4189b4";
    ctx.fillRect(-140, -240 + shift, 280, 240);
    ctx.fillStyle = "#7a553a";
    ctx.fillRect(-140, shift, 280, 240);
    ctx.strokeStyle = "#f6f2dc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-140, shift);
    ctx.lineTo(140, shift);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.fillStyle = "#f6f2dc";
    ctx.font = "700 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let a = -30; a <= 30; a += 10) {
      if (a === 0) continue;
      const y = shift - a * 2.1;
      const half = 14;
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.lineTo(half, y);
      ctx.stroke();
      ctx.fillText(String(Math.abs(a)), half + 10, y);
      ctx.fillText(String(Math.abs(a)), -half - 10, y);
      const m = shift - (a - 5) * 2.1;
      ctx.beginPath();
      ctx.moveTo(-6, m);
      ctx.lineTo(6, m);
      ctx.stroke();
    }
    ctx.restore();
    // Bank scale rotates with the horizon, the pointer stays with the case.
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(rad(-roll));
    ctx.translate(-C, -C);
    ctx.strokeStyle = "#f6f2dc";
    ctx.lineWidth = 3;
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      line(ctx, a, a % 30 === 0 ? 70 : 74, 80);
    }
    ctx.restore();
    ctx.fillStyle = "#f4b53f";
    ctx.beginPath();
    ctx.moveTo(C, C - 62);
    ctx.lineTo(C - 7, C - 74);
    ctx.lineTo(C + 7, C - 74);
    ctx.fill();
    // Fixed aircraft symbol
    ctx.strokeStyle = "#f4b53f";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(C - 54, C);
    ctx.lineTo(C - 22, C);
    ctx.lineTo(C - 22, C + 8);
    ctx.moveTo(C + 54, C);
    ctx.lineTo(C + 22, C);
    ctx.lineTo(C + 22, C + 8);
    ctx.stroke();
    ctx.fillStyle = "#f4b53f";
    ctx.fillRect(C - 3, C - 3, 6, 6);
  },
};

const TURN = {
  omega: 8,
  face(ctx) {
    faceBackground(ctx);
    ctx.strokeStyle = "#d8ded6";
    ctx.lineWidth = 3;
    for (const a of [-20, 0, 20]) {
      ctx.save();
      ctx.translate(C, C);
      ctx.rotate(rad(a));
      ctx.translate(-C, -C);
      ctx.beginPath();
      ctx.moveTo(C - 80, C);
      ctx.lineTo(C - 66, C);
      ctx.moveTo(C + 66, C);
      ctx.lineTo(C + 80, C);
      ctx.stroke();
      ctx.restore();
    }
    text(ctx, "L", C - 82, C - 14, 15);
    text(ctx, "R", C + 82, C - 14, 15);
    text(ctx, "2 MIN", C, C - 40, 13, "#aab3ab");
    text(ctx, "TURN COORD", C, 166, 11, "#aab3ab");
    // Inclinometer tube
    ctx.strokeStyle = "#d8ded6";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(C - 38, C + 42, 76, 22, 11);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(C - 8, C + 42);
    ctx.lineTo(C - 8, C + 64);
    ctx.moveTo(C + 8, C + 42);
    ctx.lineTo(C + 8, C + 64);
    ctx.stroke();
  },
  track: (d, out) => {
    // Standard rate (3 deg/s) tips the little aeroplane one wing-width.
    out[0] = clamp(d.turnRate / 3, -1.4, 1.4) * 20;
    out[1] = clamp(d.slip / 0.12, -1, 1);
  },
  needles(ctx, v) {
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(rad(v[0]));
    ctx.fillStyle = "#f4f1e2";
    ctx.strokeStyle = "#f4f1e2";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-58, 4);
    ctx.lineTo(58, 4);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 4, 9, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#101415";
    ctx.strokeStyle = "#f4f1e2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(C + v[1] * 27, C + 53, 8, 0, TAU);
    ctx.fill();
    ctx.stroke();
  },
};

const HEADING = {
  omega: 10,
  face() {},
  track: (d, out) => { out[0] = d.headingDeg; },
  needles(ctx, v) {
    faceBackground(ctx);
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(rad(-v[0]));
    ctx.translate(-C, -C);
    ctx.strokeStyle = "#d8ded6";
    for (let a = 0; a < 360; a += 5) {
      ctx.lineWidth = a % 10 === 0 ? 2.5 : 1.3;
      line(ctx, a, a % 10 === 0 ? 70 : 75, 82);
      if (a % 30 === 0) {
        const label = a % 90 === 0 ? "NESW"[a / 90] : String(a / 10);
        ctx.save();
        ctx.translate(px(a, 56), py(a, 56));
        ctx.rotate(rad(a));
        text(ctx, label, 0, 0, a % 90 === 0 ? 22 : 18, a === 0 ? "#f4b53f" : "#e8ebe2");
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.fillStyle = "#f4b53f";
    ctx.beginPath();
    ctx.moveTo(C, C - 30);
    ctx.lineTo(C - 6, C - 8);
    ctx.lineTo(C - 20, C + 6);
    ctx.lineTo(C - 20, C + 12);
    ctx.lineTo(C - 4, C + 6);
    ctx.lineTo(C - 4, C + 22);
    ctx.lineTo(C - 10, C + 26);
    ctx.lineTo(C - 10, C + 30);
    ctx.lineTo(C, C + 28);
    ctx.lineTo(C + 10, C + 30);
    ctx.lineTo(C + 10, C + 26);
    ctx.lineTo(C + 4, C + 22);
    ctx.lineTo(C + 4, C + 6);
    ctx.lineTo(C + 20, C + 12);
    ctx.lineTo(C + 20, C + 6);
    ctx.lineTo(C + 6, C - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f4f1e2";
    ctx.beginPath();
    ctx.moveTo(C, C - 85);
    ctx.lineTo(C - 6, C - 96);
    ctx.lineTo(C + 6, C - 96);
    ctx.fill();
  },
};

const VSI_DEG_PER_FPM = 0.0775;
const VSI = {
  omega: 4,
  face(ctx) {
    faceBackground(ctx);
    ctx.strokeStyle = "#d8ded6";
    const at = (fpm) => -90 + fpm * VSI_DEG_PER_FPM;
    for (let f = -2000; f <= 2000; f += 250) {
      ctx.lineWidth = f % 500 === 0 ? 3 : 1.4;
      line(ctx, at(f), f % 500 === 0 ? 68 : 74, 82);
    }
    for (const f of [-2000, -1500, -1000, -500, 500, 1000, 1500, 2000]) {
      text(ctx, String(Math.abs(f) / 500 === 1 ? ".5" : Math.abs(f) / 1000), px(at(f), 56), py(at(f), 56), 17);
    }
    text(ctx, "0", px(-90, 56), py(-90, 56), 17);
    text(ctx, "x100", C + 44, C - 6, 11, "#aab3ab");
    text(ctx, "FPM", C + 44, C + 8, 11, "#aab3ab");
  },
  track: (d, out) => { out[0] = -90 + clamp(d.vsiFpm, -2200, 2200) * VSI_DEG_PER_FPM; },
  needles(ctx, v) {
    needle(ctx, v[0], 14, 72, 5);
    hub(ctx);
  },
};

const rpmAngle = (rpm) => -130 + clamp(rpm, 0, 3000) * (260 / 3000);
const TACH = {
  omega: 5,
  face(ctx) {
    faceBackground(ctx);
    arc(ctx, rpmAngle(2100), rpmAngle(2700), 80, 7, "#46c36b");
    ctx.strokeStyle = "#e4412e";
    ctx.lineWidth = 4;
    line(ctx, rpmAngle(2700), 66, 88);
    ctx.strokeStyle = "#d8ded6";
    for (let r = 0; r <= 3000; r += 250) {
      ctx.lineWidth = r % 500 === 0 ? 3 : 1.4;
      line(ctx, rpmAngle(r), r % 500 === 0 ? 62 : 68, 72);
      if (r % 500 === 0 && r > 0) text(ctx, String(r / 100), px(rpmAngle(r), 48), py(rpmAngle(r), 48), 16);
    }
    text(ctx, "RPM", C, 126, 14, "#aab3ab");
    text(ctx, "x100", C, 142, 11, "#aab3ab");
  },
  track: (d, out) => { out[0] = rpmAngle(d.rpm); },
  needles(ctx, v) {
    needle(ctx, v[0], 14, 74, 5);
    hub(ctx);
  },
};

const FUEL = {
  omega: 2.5,
  face(ctx) {
    faceBackground(ctx);
    const at = (f) => -62 + f * 124;
    arc(ctx, at(0), at(0.125), 72, 8, "#e4412e");
    ctx.strokeStyle = "#d8ded6";
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.lineWidth = 3;
      line(ctx, at(f), 58, 82);
      const name = ["E", "", "1/2", "", "F"][f * 4];
      if (name) text(ctx, name, px(at(f), 40), py(at(f), 40), f === 0.5 ? 15 : 19);
    }
    text(ctx, "FUEL", C, 126, 14, "#aab3ab");
    text(ctx, "QTY", C, 142, 11, "#aab3ab");
  },
  track: (d, out) => { out[0] = -62 + clamp(d.fuelFrac, 0, 1) * 124; },
  needles(ctx, v) {
    needle(ctx, v[0], 14, 72, 5);
    hub(ctx);
  },
};

const OIL = {
  omega: 2.5,
  face(ctx) {
    faceBackground(ctx);
    const at = (psi) => -110 + clamp(psi, 0, 115) * (220 / 115);
    arc(ctx, at(60), at(90), 78, 7, "#46c36b");
    arc(ctx, at(25), at(60), 78, 7, "#f2cc3c");
    ctx.strokeStyle = "#e4412e";
    ctx.lineWidth = 4;
    line(ctx, at(100), 64, 88);
    line(ctx, at(25), 64, 88);
    ctx.strokeStyle = "#d8ded6";
    for (let p = 0; p <= 100; p += 20) {
      ctx.lineWidth = 3;
      line(ctx, at(p), 62, 72);
      text(ctx, String(p), px(at(p), 48), py(at(p), 48), 14);
    }
    text(ctx, "OIL PSI", C, 128, 13, "#aab3ab");
  },
  track: (d, out) => { out[0] = -110 + clamp(d.oilPsi, 0, 115) * (220 / 115); },
  needles(ctx, v) {
    needle(ctx, v[0], 12, 72, 5);
    hub(ctx);
  },
};

// Helicopter dials: rotor speed and torque, with the usual green and red marks.
const percentAngle = (pct, max) => -130 + clamp(pct, 0, max) * (260 / max);
const ROTOR = {
  omega: 5,
  face(ctx) {
    faceBackground(ctx);
    arc(ctx, percentAngle(97, 120), percentAngle(104, 120), 80, 8, "#46c36b");
    arc(ctx, percentAngle(0, 120), percentAngle(90, 120), 80, 3, "#f2cc3c");
    ctx.strokeStyle = "#e4412e";
    ctx.lineWidth = 4;
    line(ctx, percentAngle(110, 120), 66, 88);
    ctx.strokeStyle = "#d8ded6";
    for (let r = 0; r <= 120; r += 10) {
      ctx.lineWidth = r % 20 === 0 ? 3 : 1.4;
      line(ctx, percentAngle(r, 120), r % 20 === 0 ? 62 : 68, 72);
      if (r % 20 === 0) text(ctx, String(r), px(percentAngle(r, 120), 48), py(percentAngle(r, 120), 48), 16);
    }
    text(ctx, "ROTOR", C, 124, 15, "#aab3ab");
    text(ctx, "% RPM", C, 142, 12, "#aab3ab");
  },
  track: (d, out) => { out[0] = percentAngle(d.rotorPct, 120); },
  needles(ctx, v) {
    needle(ctx, v[0], 14, 74, 5);
    hub(ctx);
  },
};
const TORQUE = {
  omega: 5,
  face(ctx) {
    faceBackground(ctx);
    arc(ctx, percentAngle(0, 110), percentAngle(85, 110), 80, 8, "#46c36b");
    arc(ctx, percentAngle(85, 110), percentAngle(100, 110), 80, 8, "#f2cc3c");
    ctx.strokeStyle = "#e4412e";
    ctx.lineWidth = 4;
    line(ctx, percentAngle(100, 110), 66, 88);
    ctx.strokeStyle = "#d8ded6";
    for (let r = 0; r <= 110; r += 10) {
      ctx.lineWidth = r % 20 === 0 ? 3 : 1.4;
      line(ctx, percentAngle(r, 110), r % 20 === 0 ? 62 : 68, 72);
      if (r % 20 === 0) text(ctx, String(r), px(percentAngle(r, 110), 48), py(percentAngle(r, 110), 48), 16);
    }
    text(ctx, "TORQUE", C, 124, 14, "#aab3ab");
    text(ctx, "%", C, 142, 12, "#aab3ab");
  },
  track: (d, out) => { out[0] = percentAngle(d.torquePct, 110); },
  needles(ctx, v) {
    needle(ctx, v[0], 14, 74, 5);
    hub(ctx);
  },
};

export const C172_DIALS = { AIRSPEED, ALT: ALTIMETER, ATTITUDE, TURN, HEADING, VSI, RPM: TACH, FUEL, OIL, ROTOR, TORQUE };

// ---------------------------------------------------------------------------
// Gauge: one canvas, one mesh material
// ---------------------------------------------------------------------------

export class Gauge {
  constructor(def, pixels = SIZE) {
    this.def = def;
    this.canvas = document.createElement("canvas");
    this.canvas.width = pixels;
    this.canvas.height = pixels;
    this.ctx = this.canvas.getContext("2d");
    this.scale = pixels / SIZE;
    this.face = document.createElement("canvas");
    this.face.width = pixels;
    this.face.height = pixels;
    const faceCtx = this.face.getContext("2d");
    faceCtx.scale(this.scale, this.scale);
    def.face(faceCtx);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
    // Spring state for up to three needles.
    this.target = [0, 0, 0];
    this.value = [0, 0, 0];
    this.speed = [0, 0, 0];
    this.drawn = [1e9, 1e9, 1e9];
    this.drawnKollsman = 0;
    this.primed = false;
    this.sinceDraw = 1;
  }

  /** Advance the needles; returns true when the canvas was redrawn. */
  step(dt, data, interval, glass) {
    const def = this.def;
    def.track(data, this.target);
    const omega = def.omega;
    let moved = !this.primed;
    for (let i = 0; i < 3; i += 1) {
      let error = this.target[i] - this.value[i];
      // Angles wrap: take the short way round for heading and the altimeter.
      if (def === HEADING || def === ALTIMETER) error = ((error + 540) % 360) - 180;
      if (!this.primed) {
        this.value[i] = this.target[i];
        this.speed[i] = 0;
      } else {
        // Damped spring (zeta ~0.85) for a little weight in the needle.
        this.speed[i] += (omega * omega * error - 2 * 0.85 * omega * this.speed[i]) * dt;
        this.value[i] += this.speed[i] * dt;
      }
      if (Math.abs(this.value[i] - this.drawn[i]) > 0.15) moved = true;
    }
    if (def === ALTIMETER && data.kollsman !== this.drawnKollsman) moved = true;
    this.sinceDraw += dt;
    this.primed = true;
    if (!moved || this.sinceDraw < interval) return false;
    this.sinceDraw = 0;
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.drawImage(this.face, 0, 0, SIZE, SIZE);
    def.needles(ctx, this.value, data);
    if (glass) ctx.drawImage(sharedGlass ??= makeGlass(), 0, 0, SIZE, SIZE);
    this.texture.needsUpdate = true;
    for (let i = 0; i < 3; i += 1) this.drawn[i] = this.value[i];
    this.drawnKollsman = data.kollsman;
    return true;
  }
}

/** All the live dials of one aircraft; main.js calls `update` once a frame in the cockpit. */
export class InstrumentPanel {
  constructor() {
    this.gauges = [];
    this.tint = new THREE.Color();
  }

  add(kind, pixels) {
    const def = C172_DIALS[kind];
    if (!def) return null;
    const gauge = new Gauge(def, pixels);
    this.gauges.push(gauge);
    return gauge;
  }

  /**
   * @param {number} dt
   * @param {object} data FlightData
   * @param {{reflections:boolean, interval:number}} options
   */
  update(dt, data, options) {
    const step = Math.min(dt, 0.05);
    const gauges = this.gauges;
    // Cockpit lamps: dim and warm at night so the dials read without glaring.
    const night = data.night;
    const power = data.power;
    this.tint.setRGB((1 - 0.42 * night) * power, (1 - 0.52 * night) * power, (1 - 0.62 * night) * power);
    for (let i = 0; i < gauges.length; i += 1) {
      const gauge = gauges[i];
      gauge.step(step, data, options.interval, options.reflections);
      gauge.material.color.copy(this.tint);
    }
  }
}
