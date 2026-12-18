// Live glass-cockpit screens: a PFD (attitude, speed and altitude tapes,
// heading strip) and an MFD (engine strip and a moving map from the nav map).
//
// Each screen is one canvas texture redrawn at most ~15 times a second while
// the cockpit camera is up. Everything is laid out as a fraction of the canvas
// so the same code serves any aircraft's screen shape. Values come from the
// shared FlightData object; nothing here invents a reading.

import * as THREE from "three";

const rad = (deg) => (deg * Math.PI) / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const SKY = "#2f7fb7";
const GROUND = "#7b5538";
const TAPE = "rgba(8,12,16,0.62)";
const WHITE = "#f4f6f2";
const MAGENTA = "#ee63d3";
const AMBER = "#f2b13f";
const GREEN = "#46d06f";

function tapeText(ctx, s, x, y, size, colour = WHITE, align = "center") {
  ctx.fillStyle = colour;
  ctx.font = `700 ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}

class GlassScreen {
  constructor(width, height) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext("2d");
    this.width = width;
    this.height = height;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
    this.since = 1;
    this.primed = false;
  }

  /** Screens are backlit: dim them and warm them a touch in the dark so they do not glare. */
  tint(night, power = 1) {
    this.material.color.setRGB((1 - 0.5 * night) * power, (1 - 0.55 * night) * power, (1 - 0.6 * night) * power);
  }

  tick(dt, interval) {
    this.since += dt;
    if (this.since < interval) return false;
    this.since = 0;
    return true;
  }
}

/** The primary flight display. */
export class PrimaryFlightDisplay extends GlassScreen {
  constructor(width = 512, height = 470, options = {}) {
    super(width, height);
    // Smoothed copies of what the tapes show: a little lag, so nothing jumps.
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.alt = 0;
    this.vsi = 0;
    this.heading = 0;
    this.refSpeed = options.refSpeed ?? 55;
    this.speedRanges = options.speedRanges ?? { green: [48, 129], yellow: [129, 163], red: 163 };
    this.title = options.title ?? "";
  }

  update(dt, d, opts) {
    this.tint(d.night, d.power);
    const k = 1 - Math.exp(-dt * 12);
    const slow = 1 - Math.exp(-dt * 6);
    if (!this.primed) {
      this.pitch = d.pitchDeg;
      this.roll = d.rollDeg;
      this.speed = d.speedKt;
      this.alt = d.altFt + (d.kollsman - 29.92) * 1000;
      this.vsi = d.vsiFpm;
      this.heading = d.headingDeg;
      this.primed = true;
    } else {
      this.pitch += (d.pitchDeg - this.pitch) * k;
      this.roll += (d.rollDeg - this.roll) * k;
      this.speed += (d.speedKt - this.speed) * slow;
      this.alt += (d.altFt + (d.kollsman - 29.92) * 1000 - this.alt) * slow;
      this.vsi += (d.vsiFpm - this.vsi) * (1 - Math.exp(-dt * 3));
      this.heading += ((((d.headingDeg - this.heading) % 360) + 540) % 360 - 180) * k;
    }
    if (!this.tick(dt, opts.interval)) return;
    this.draw(d);
    this.texture.needsUpdate = true;
  }

  draw(d) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const cx = W / 2;
    const cy = H * 0.47;
    const ppd = H / 100; // pixels per degree of pitch

    // Attitude
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad(-this.roll));
    const shift = clamp(this.pitch, -60, 60) * ppd;
    ctx.fillStyle = SKY;
    ctx.fillRect(-W, -H * 2 + shift, W * 2, H * 2);
    ctx.fillStyle = GROUND;
    ctx.fillRect(-W, shift, W * 2, H * 2);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-W, shift);
    ctx.lineTo(W, shift);
    ctx.stroke();
    const rung = W * 0.07;
    for (let a = -30; a <= 30; a += 5) {
      if (a === 0) continue;
      const y = shift - a * ppd;
      if (Math.abs(y) > H * 0.5) continue;
      const half = a % 10 === 0 ? rung : rung * 0.5;
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.lineTo(half, y);
      ctx.stroke();
      if (a % 10 === 0) {
        tapeText(ctx, String(Math.abs(a)), half + 14, y, H * 0.045);
        tapeText(ctx, String(Math.abs(a)), -half - 14, y, H * 0.045);
      }
    }
    ctx.restore();

    // Bank scale
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad(-this.roll));
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 2;
    const rr = H * 0.34;
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      ctx.beginPath();
      ctx.moveTo(Math.sin(rad(a)) * rr, -Math.cos(rad(a)) * rr);
      const len = a % 30 === 0 ? 14 : 8;
      ctx.lineTo(Math.sin(rad(a)) * (rr - len), -Math.cos(rad(a)) * (rr - len));
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(cx, cy - H * 0.34 + 2);
    ctx.lineTo(cx - 7, cy - H * 0.34 + 16);
    ctx.lineTo(cx + 7, cy - H * 0.34 + 16);
    ctx.fill();

    // Aircraft symbol
    ctx.strokeStyle = AMBER;
    ctx.fillStyle = "#14181b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.17, cy);
    ctx.lineTo(cx - W * 0.06, cy);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx + W * 0.06, cy);
    ctx.lineTo(cx + W * 0.17, cy);
    ctx.stroke();

    this.speedTape(ctx, W, H);
    this.altitudeTape(ctx, W, H, d);
    this.headingStrip(ctx, W, H);
  }

  speedTape(ctx, W, H) {
    const x0 = 0;
    const w = W * 0.18;
    const y0 = H * 0.12;
    const h = H * 0.66;
    const span = 60; // knots visible
    const ppk = h / span;
    const mid = y0 + h / 2;
    ctx.fillStyle = TAPE;
    ctx.fillRect(x0, y0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();
    const lo = Math.floor((this.speed - span / 2) / 10) * 10;
    const r = this.speedRanges;
    for (let kt = lo; kt <= this.speed + span / 2 + 10; kt += 5) {
      if (kt < 0) continue;
      const y = mid - (kt - this.speed) * ppk;
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = kt % 10 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x0 + w, y);
      ctx.lineTo(x0 + w - (kt % 10 === 0 ? 14 : 8), y);
      ctx.stroke();
      if (kt % 10 === 0) tapeText(ctx, String(kt), x0 + w * 0.45, y, H * 0.058);
    }
    // Speed colour bar along the inside edge of the tape
    const bar = (from, to, colour) => {
      const yA = mid - (to - this.speed) * ppk;
      const yB = mid - (from - this.speed) * ppk;
      ctx.fillStyle = colour;
      ctx.fillRect(x0 + w - 5, yA, 5, yB - yA);
    };
    bar(r.green[0], r.green[1], GREEN);
    bar(r.yellow[0], r.yellow[1], AMBER);
    bar(r.red, r.red + 100, "#e24432");
    ctx.restore();
    // Readout
    ctx.fillStyle = "#050809";
    ctx.fillRect(x0, mid - H * 0.035, w * 0.93, H * 0.07);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, mid - H * 0.035, w * 0.93, H * 0.07);
    tapeText(ctx, String(Math.max(0, Math.round(this.speed))), x0 + w * 0.45, mid, H * 0.07);
    tapeText(ctx, "KT", x0 + w * 0.5, y0 - 12, H * 0.032, "#b8c2bc");
  }

  altitudeTape(ctx, W, H, d) {
    const w = W * 0.2;
    const x0 = W - w;
    const y0 = H * 0.12;
    const h = H * 0.66;
    const span = 400;
    const ppf = h / span;
    const mid = y0 + h / 2;
    ctx.fillStyle = TAPE;
    ctx.fillRect(x0, y0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();
    const lo = Math.floor((this.alt - span / 2) / 20) * 20;
    for (let ft = lo; ft <= this.alt + span / 2 + 20; ft += 20) {
      const y = mid - (ft - this.alt) * ppf;
      const major = ft % 100 === 0;
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + (major ? 14 : 8), y);
      ctx.stroke();
      if (major) tapeText(ctx, String(ft), x0 + w * 0.6, y, H * 0.054);
    }
    ctx.restore();
    ctx.fillStyle = "#050809";
    ctx.fillRect(x0 + w * 0.07, mid - H * 0.035, w * 0.93, H * 0.07);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0 + w * 0.07, mid - H * 0.035, w * 0.93, H * 0.07);
    tapeText(ctx, String(Math.round(this.alt)), x0 + w * 0.55, mid, H * 0.062);
    tapeText(ctx, "FT", x0 + w * 0.5, y0 - 12, H * 0.032, "#b8c2bc");
    // Vertical speed and baro setting
    const vs = Math.round(this.vsi / 50) * 50;
    tapeText(ctx, `VS ${vs >= 0 ? "+" : ""}${vs}`, x0 + w * 0.5, y0 + h + 16, H * 0.036, vs === 0 ? "#b8c2bc" : GREEN);
    tapeText(ctx, `${d.kollsman.toFixed(2)} IN`, x0 + w * 0.5, y0 + h + 36, H * 0.032, "#8fe0ee");
  }

  headingStrip(ctx, W, H) {
    const y0 = H * 0.86;
    const h = H * 0.14;
    const w = W * 0.5;
    const x0 = (W - w) / 2;
    const span = 70;
    const ppd = w / span;
    const mid = x0 + w / 2;
    ctx.fillStyle = TAPE;
    ctx.fillRect(x0, y0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();
    const lo = Math.floor((this.heading - span / 2) / 5) * 5;
    for (let deg = lo; deg <= this.heading + span / 2 + 5; deg += 5) {
      const x = mid + (deg - this.heading) * ppd;
      const norm = ((deg % 360) + 360) % 360;
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = norm % 10 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + (norm % 10 === 0 ? 12 : 7));
      ctx.stroke();
      if (norm % 10 === 0) {
        const label = norm % 90 === 0 ? "NESW"[norm / 90] : String(norm / 10);
        tapeText(ctx, label, x, y0 + h * 0.65, H * 0.052);
      }
    }
    ctx.restore();
    ctx.fillStyle = "#050809";
    ctx.fillRect(mid - W * 0.045, y0 - H * 0.045, W * 0.09, H * 0.05);
    ctx.strokeStyle = WHITE;
    ctx.strokeRect(mid - W * 0.045, y0 - H * 0.045, W * 0.09, H * 0.05);
    const shown = (((Math.round(this.heading) % 360) + 360) % 360) || 360;
    tapeText(ctx, String(shown).padStart(3, "0") + "°", mid, y0 - H * 0.02, H * 0.05);
  }
}

/** The multi-function display: engine strip and moving map. */
export class MultiFunctionDisplay extends GlassScreen {
  constructor(width = 512, height = 470, options = {}) {
    super(width, height);
    this.rangeUnits = options.rangeUnits ?? 600; // world units across the map window
    this.map = null;
    this.engine = options.engine ?? "piston";
  }

  /** Nav map data from the world: {base, bounds:[w,n,e,s], airports, x, z, heading}. */
  setMap(map) {
    this.map = map;
  }

  update(dt, d, opts) {
    this.tint(d.night, d.power);
    if (!this.tick(dt, opts.interval * 2)) return;
    this.draw(d);
    this.texture.needsUpdate = true;
  }

  draw(d) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.fillStyle = "#07090b";
    ctx.fillRect(0, 0, W, H);

    // Engine strip
    const sw = W * 0.3;
    ctx.fillStyle = "#101518";
    ctx.fillRect(0, 0, sw, H);
    tapeText(ctx, "ENGINE", sw / 2, H * 0.05, H * 0.04, "#8fe0ee");
    const bar = (label, value, frac, y, greenFrom, greenTo, unit) => {
      tapeText(ctx, label, 10, y, H * 0.046, "#b8c2bc", "left");
      tapeText(ctx, value, sw - 10, y, H * 0.058, WHITE, "right");
      const bx = 10;
      const bw = sw - 20;
      const by = y + H * 0.04;
      ctx.fillStyle = "#26302f";
      ctx.fillRect(bx, by, bw, 8);
      ctx.fillStyle = GREEN;
      ctx.fillRect(bx + bw * greenFrom, by, bw * (greenTo - greenFrom), 8);
      const f = clamp(frac, 0, 1);
      ctx.fillStyle = WHITE;
      ctx.fillRect(bx + bw * f - 2, by - 5, 4, 18);
      if (unit) tapeText(ctx, unit, bx, by + 24, H * 0.03, "#7b8782", "left");
    };
    if (this.engine === "turbine") {
      bar("POWER", `${Math.round(d.throttle * 100)}%`, d.throttle, H * 0.14, 0, 1);
      bar("FUEL QTY", `${Math.round(d.fuelFrac * 100)}%`, d.fuelFrac, H * 0.34, 0.15, 1);
    } else {
      bar("RPM", String(Math.round(d.rpm)), d.rpm / 3000, H * 0.14, 0.7, 0.9);
      bar("FUEL QTY", `${Math.round(d.fuelFrac * 100)}%`, d.fuelFrac, H * 0.34, 0.15, 1);
      bar("OIL PSI", String(Math.round(d.oilPsi)), d.oilPsi / 115, H * 0.54, 0.52, 0.78);
    }
    tapeText(ctx, d.engineOn ? "RUNNING" : "ENGINE OFF", sw / 2, H * 0.78, H * 0.04, d.engineOn ? GREEN : AMBER);

    // Moving map
    const mx = sw;
    const mw = W - sw;
    ctx.save();
    ctx.beginPath();
    ctx.rect(mx, 0, mw, H);
    ctx.clip();
    const map = this.map;
    if (map?.base && map.worldWidth) {
      const scale = mw / this.rangeUnits; // pixels per world unit
      ctx.translate(mx + mw / 2, H * 0.62);
      ctx.rotate(-rad(d.headingDeg));
      // The base map is drawn whole at the right scale and offset: the canvas clips it.
      const dw = map.worldWidth * scale;
      const dh = map.worldDepth * scale;
      ctx.drawImage(map.base, (map.west - map.x) * scale, (map.north - map.z) * scale, dw, dh);
      ctx.strokeStyle = "#fbfaf0";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      for (const airport of map.airports) {
        const ax = (airport.x - map.x) * scale;
        const az = (airport.z - map.z) * scale;
        if (Math.abs(ax) > mw * 2 || Math.abs(az) > H * 2) continue;
        for (const [x1, z1, x2, z2] of airport.lines) {
          ctx.beginPath();
          ctx.moveTo((x1 - map.x) * scale, (z1 - map.z) * scale);
          ctx.lineTo((x2 - map.x) * scale, (z2 - map.z) * scale);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx, 0, mw, H);
      ctx.clip();
      for (const airport of map.airports) {
        const dx = (airport.x - map.x) * scale;
        const dz = (airport.z - map.z) * scale;
        const sx = Math.cos(rad(d.headingDeg)) * dx + Math.sin(rad(d.headingDeg)) * dz;
        const sy = -Math.sin(rad(d.headingDeg)) * dx + Math.cos(rad(d.headingDeg)) * dz;
        const px = mx + mw / 2 + sx;
        const py = H * 0.62 + sy;
        if (px < mx + 10 || px > W - 10 || py < 10 || py > H - 10) continue;
        tapeText(ctx, airport.code, px, py - 12, H * 0.034, MAGENTA);
      }
    } else {
      tapeText(ctx, "MAP LOADING", mx + mw / 2, H / 2, H * 0.05, "#7b8782");
    }
    ctx.restore();
    // Own-ship
    ctx.fillStyle = "#fffaf0";
    ctx.strokeStyle = "#e86534";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx + mw / 2, H * 0.62 - 16);
    ctx.lineTo(mx + mw / 2 + 10, H * 0.62 + 12);
    ctx.lineTo(mx + mw / 2, H * 0.62 + 6);
    ctx.lineTo(mx + mw / 2 - 10, H * 0.62 + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Header
    ctx.fillStyle = "rgba(8,12,16,0.7)";
    ctx.fillRect(mx, 0, mw, H * 0.1);
    const track = ((Math.round(d.headingDeg) % 360) + 360) % 360;
    tapeText(ctx, `TRK ${String(track).padStart(3, "0")}°   GS ${Math.round(d.speedKt)} KT`, mx + mw / 2, H * 0.05, H * 0.042);
    tapeText(ctx, `${(this.rangeUnits * 10 / 1852 / 2).toFixed(0)} NM`, W - 12, H - 14, H * 0.035, "#b8c2bc", "right");
  }
}

/**
 * Lays live screens over rectangles measured on an aircraft's own panel, in the
 * aircraft's local metres. `rects` are {kind: "pfd" | "mfd", x: [min, max],
 * y: [min, max], z, speeds?}. Returns {screens, meshes, mfd} for the
 * instrument driver, or null when there is nothing to attach.
 */
export function attachGlassScreens(aircraft, rects, name = "glass screen") {
  if (!rects.length) return null;
  const screens = [];
  const meshes = [];
  let mfd = null;
  for (const rect of rects) {
    const w = rect.x[1] - rect.x[0];
    const h = rect.y[1] - rect.y[0];
    const pixelsH = 512;
    const pixelsV = Math.round(pixelsH * (h / w));
    const screen = rect.kind === "mfd"
      ? new MultiFunctionDisplay(pixelsH, pixelsV, { engine: rect.engine })
      : new PrimaryFlightDisplay(pixelsH, pixelsV, { refSpeed: rect.refSpeed ?? 55, speedRanges: rect.speedRanges });
    if (rect.kind === "mfd" && !mfd) mfd = screen;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screen.material);
    mesh.position.set((rect.x[0] + rect.x[1]) / 2, (rect.y[0] + rect.y[1]) / 2, rect.z);
    mesh.name = name;
    mesh.frustumCulled = false;
    aircraft.add(mesh);
    screens.push(screen);
    meshes.push(mesh);
  }
  aircraft.userData.glass = { screens, meshes, mfd };
  return aircraft.userData.glass;
}
