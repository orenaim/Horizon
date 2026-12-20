import * as THREE from "three";
import { BRIDGE_SUPPORTS } from "./bridge-supports.js";

// Original bridge geometry in metres. The plan is projected into the terrain's
// frame once, then the root applies Horizon's ten-metres-per-unit scale.
const SCALE = 0.1;
const UP = new THREE.Vector3(0, 1, 0);
const vector = (p) => new THREE.Vector3(...p);
const mix = THREE.MathUtils.lerp;
const eased = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);

export const BRIDGE_SPECS = [
  { id: "golden-gate", name: "Golden Gate Bridge", area: "sf-bay", style: "golden", span: 1280, side: 343, height: 227, deck: 75, width: 27.4, depth: 7.5, lanes: 6, paint: 0xb63f29, cable: 0xb94b33, radius: 0.54, sag: 144 },
  { id: "bay-west", name: "Bay Bridge · West span", area: "sf-bay", style: "bay-west", span: 704, height: 152, deck: 70, lower: 60, width: 28, depth: 11, lanes: 5, paint: 0x8a969d, cable: 0x777f83, radius: 0.37, sag: 72 },
  { id: "bay-east", name: "Bay Bridge · East span", area: "sf-bay", style: "bay-east", span: 385, side: 180, height: 160, deck: 64, width: 71, depth: 5.5, lanes: 10, paint: 0xe0e1d9, cable: 0xb1b6b7, radius: 0.40, sag: 60 },
  { id: "brooklyn", name: "Brooklyn Bridge", area: "new-york", style: "brooklyn", span: 486.3, height: 84.3, deck: 44, width: 26, depth: 3.5, lanes: 5, paint: 0x927c62, cable: 0x6e716b, radius: 0.21, sag: 33 },
  { id: "manhattan", name: "Manhattan Bridge", area: "new-york", style: "manhattan", span: 448.1, height: 102, deck: 49, lower: 42, width: 36, depth: 8, lanes: 7, paint: 0x708e9e, cable: 0x8296a0, radius: 0.26, sag: 42 },
  { id: "williamsburg", name: "Williamsburg Bridge", area: "new-york", style: "williamsburg", span: 487.7, height: 94.5, deck: 44, width: 36, depth: 8, lanes: 8, paint: 0x74817c, cable: 0x767b74, radius: 0.23, sag: 40 },
  { id: "queensboro", name: "Queensboro Bridge", area: "new-york", style: "queensboro", height: 107, deck: 47, lower: 39, width: 30, depth: 9, lanes: 7, paint: 0x9c8873 },
  { id: "george-washington", name: "George Washington Bridge", area: "new-york", style: "washington", span: 1067, height: 184, deck: 75, lower: 66, width: 36, depth: 10, lanes: 8, paint: 0xa6afb0, cable: 0xadb4b2, radius: 0.46, sag: 97 },
  { id: "verrazzano", name: "Verrazzano-Narrows Bridge", area: "new-york", style: "verrazzano", span: 1298, height: 211, deck: 79, lower: 70, width: 31.5, depth: 10, lanes: 7, paint: 0x9ba8ad, cable: 0x959fa2, radius: 0.46, sag: 119 },
];

function canvasTexture(paint, size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  paint(c, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function surfaceTextures() {
  let seed = 104729;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const noise = (c, s, base, spread) => {
    const pixels = c.createImageData(s, s);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = base + (random() - 0.5) * spread;
      pixels.data.set([value, value, value, 255], i);
    }
    c.putImageData(pixels, 0, 0);
  };
  return {
    road: canvasTexture((c, s) => {
      noise(c, s, 195, 50);
      c.strokeStyle = "#858585";
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(101, 0); c.lineTo(100, 154); c.lineTo(145, 173); c.lineTo(160, 332); c.stroke();
    }),
    stone: canvasTexture((c, s) => {
      noise(c, s, 236, 27);
      for (let y = 0; y < s; y += 32) {
        const offset = (y / 32 % 2) * 48;
        for (let x = -96 + offset; x < s; x += 96) {
          c.fillStyle = `rgba(60,50,35,${0.025 + random() * 0.09})`;
          c.fillRect(x + 2, y + 2, 93, 29);
          c.fillStyle = "#9d9689"; c.fillRect(x, y, 96, 1); c.fillRect(x, y, 1, 32);
          c.fillStyle = "#f3ece1"; c.fillRect(x + 1, y + 1, 95, 1);
        }
      }
    }, 768),
    paint: canvasTexture((c, s) => {
      noise(c, s, 243, 16);
      c.strokeStyle = "#a9a9a9"; c.lineWidth = 1;
      for (const y of [8, s - 8]) { c.beginPath(); c.moveTo(0, y); c.lineTo(s, y); c.stroke(); }
      for (let x = 16; x < s; x += 32) for (const y of [9, s - 9]) {
        c.fillStyle = "#bbbbbb"; c.beginPath(); c.arc(x, y, 2.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#fafafa"; c.fillRect(x - 1, y - 1, 2, 1);
      }
    }),
  };
}

// A few material batches per bridge, including the railings and every cable.
// No LineBasicMaterial widths or individual scene objects per suspender.
class Batch {
  constructor() { this.parts = new Map(); }

  triangle(a, b, c, color, kind = "paint", uv = [[0, 0], [1, 0], [1, 1]]) {
    let out = this.parts.get(kind);
    if (!out) { out = { p: [], n: [], c: [], uv: [] }; this.parts.set(kind, out); }
    const normal = vector(b).sub(vector(a)).cross(vector(c).sub(vector(a))).normalize();
    if (normal.lengthSq() < 0.5) return;
    const col = new THREE.Color(color);
    // Ambient occlusion for horizontal undersides, independent of time of day.
    col.multiplyScalar(normal.y < -0.5 ? 0.55 : 1);
    for (const [i, p] of [a, b, c].entries()) {
      out.p.push(...p); out.n.push(normal.x, normal.y, normal.z); out.c.push(col.r, col.g, col.b); out.uv.push(...uv[i]);
    }
  }

  quad(a, b, c, d, color, kind, w = 1, h = 1) {
    this.triangle(a, b, c, color, kind, [[0, 0], [w, 0], [w, h]]);
    this.triangle(a, c, d, color, kind, [[0, 0], [w, h], [0, h]]);
  }

  beam(a, b, width, depth, color, kind = "paint") {
    const av = vector(a), axis = vector(b).sub(av);
    if (axis.lengthSq() < 1e-8) return;
    const length = axis.length(); axis.normalize();
    const right = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) > 0.97 ? new THREE.Vector3(0, 0, 1) : UP).normalize().multiplyScalar(width / 2);
    const up = new THREE.Vector3().crossVectors(right, axis).normalize().multiplyScalar(depth / 2);
    const corners = [];
    for (const p of [av, vector(b)]) for (const [r, u] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) corners.push(p.clone().addScaledVector(right, r).addScaledVector(up, u).toArray());
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      this.quad(corners[k + 4], corners[j + 4], corners[j], corners[k], color, kind, (k % 2 ? depth : width) / 3, length / 3);
    }
    this.quad(corners[0], corners[1], corners[2], corners[3], color, kind);
    this.quad(corners[7], corners[6], corners[5], corners[4], color, kind);
  }

  cable(points, radius, color, sides = 6) {
    const rings = points.map((p, i) => {
      const axis = vector(points[Math.min(i + 1, points.length - 1)]).sub(vector(points[Math.max(0, i - 1)])).normalize();
      const right = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) > .98 ? new THREE.Vector3(0, 0, 1) : UP).normalize();
      const up = new THREE.Vector3().crossVectors(right, axis).normalize();
      return Array.from({ length: sides }, (_, k) => vector(p).addScaledVector(right, radius * Math.cos(k * Math.PI * 2 / sides)).addScaledVector(up, radius * Math.sin(k * Math.PI * 2 / sides)).toArray());
    });
    for (let i = 1; i < rings.length; i++) for (let j = 0; j < sides; j++) this.quad(rings[i][j], rings[i][(j + 1) % sides], rings[i - 1][(j + 1) % sides], rings[i - 1][j], color, "cable");
  }

  geometry(geometry, transform, color, kind) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i += 3) {
      const pts = [0, 1, 2].map(k => transform(a.getX(i + k), a.getY(i + k), a.getZ(i + k)));
      this.triangle(...pts, color, kind, [0, 1, 2].map(k => [a.getX(i + k) / 8, a.getY(i + k) / 8]));
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }

  finish(materials, name) {
    const group = new THREE.Group(); group.name = name;
    for (const [kind, out] of this.parts) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(out.p, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(out.n, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(out.c, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(out.uv, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, materials[kind]);
      mesh.name = kind; mesh.castShadow = kind !== "marking"; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

function plan(points) {
  const origin = points[0];
  const path = points.map(p => [(p[0] - origin[0]) / SCALE, (p[1] - origin[1]) / SCALE]);
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths.at(-1) + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = lengths.at(-1);
  return { total, origin, project(worldPoint) {
    const q = [(worldPoint[0] - origin[0]) / SCALE, (worldPoint[1] - origin[1]) / SCALE];
    let best = { distance: Infinity, station: 0 };
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b[0] - a[0], dz = b[1] - a[1], length = lengths[i] - lengths[i - 1];
      const t = THREE.MathUtils.clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (length * length), 0, 1);
      const distance = Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dz);
      if (distance < best.distance) best = { distance, station: lengths[i - 1] + length * t };
    }
    return best;
  }, point(s, x, y) {
    s = THREE.MathUtils.clamp(s, 0, total);
    let i = 1; while (i < lengths.length - 1 && lengths[i] < s) i++;
    const a = path[i - 1], b = path[i];
    const length = lengths[i] - lengths[i - 1];
    const t = (s - lengths[i - 1]) / length;
    const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    return [mix(a[0], b[0], t) + dz * x, y, mix(a[1], b[1], t) - dx * x];
  }};
}

function selectPlan(scenery, spec) {
  const data = scenery.data.bridges ?? [];
  if (spec.area === "new-york") {
    const b = data.find(b => b.name === spec.name);
    return b ? [b.a, b.b] : null;
  }
  if (spec.style === "golden") {
    const points = data.filter(b => b.name === "Golden Gate Bridge" && b.highway?.startsWith("motorway")).flatMap(b => b.path);
    if (!points.length) return [scenery.at(37.8078, -122.4756), scenery.at(37.8324, -122.4795)];
    return [points.reduce((a, b) => a[1] > b[1] ? a : b), points.reduce((a, b) => a[1] < b[1] ? a : b)];
  }
  const candidates = data.filter(b => b.name === "Dwight D. Eisenhower Highway" && b.path?.length > 2).map(b => ({ path: b.path[0][0] < b.path.at(-1)[0] ? b.path : [...b.path].reverse() }));
  if (spec.style === "bay-west") {
    return candidates.filter(b => b.path[0][0] < -1200).sort((a, b) => plan(b.path).total - plan(a.path).total)[0]?.path ?? [scenery.at(37.7886, -122.3915), scenery.at(37.8127, -122.364)];
  }
  // Use the roadway's centre, not the cycle path several metres to the side.
  return candidates.filter(b => b.path[0][0] > -1100).sort((a, b) => plan(b.path).total - plan(a.path).total)[0]?.path ?? [scenery.at(37.8133, -122.361), scenery.at(37.8265, -122.33)];
}

class BridgeModel {
  constructor(spec, route, scenery, full) {
    this.spec = spec; this.route = route; this.scenery = scenery; this.full = full;
    this.batch = new Batch();
    this.towers = (BRIDGE_SUPPORTS[spec.id] ?? []).map(p => route.project(scenery.at(p.lat, p.lon)).station).sort((a, b) => a - b);
    if (!this.towers.length) throw new Error("Missing bridge supports for " + spec.id);
    // Bridge pylons are mapped as buildings as well as supports. Their original
    // skyline footprints would fill the open portals with windowed skyscrapers.
    if (full) scenery.data.downtown = (scenery.data.downtown ?? []).filter(building => {
      if (building.name || building.heightM < 70) return true;
      const p = building.polygon.reduce((a, p) => [a[0] + p[0] / building.polygon.length, a[1] + p[1] / building.polygon.length], [0, 0]);
      const point = route.project(p);
      return !this.towers.some(s => Math.abs(point.station - s) < 30 && point.distance < 50);
    });
    this.suspensionStart = this.towers[0] - (spec.style === "bay-east" ? 180 : spec.side ?? Math.min(this.towers[0] * .7, 300));
    this.suspensionEnd = this.towers.at(-1) + (spec.style === "bay-east" ? 385 : spec.side ?? Math.min(this.towers[0] * .7, 300));
  }

  p(s, x, y) { return this.route.point(s, x, y); }
  height(s) {
    const spec = this.spec, total = this.route.total;
    if (spec.style === "bay-east") return spec.deck - 43 * eased(650, total - 180, s);
    const ramp = Math.max(80, Math.min(this.towers[0] * .63, 470));
    const lift = eased(0, ramp, s) * (1 - eased(total - ramp, total, s));
    const p = this.p(s, 0, 0);
    const land = this.scenery.ground(this.route.origin[0] + p[0] * SCALE, this.route.origin[1] + p[2] * SCALE) / SCALE;
    return mix(Math.max(land + 3, spec.deck * .34), spec.deck, lift);
  }
  beam(s1, x1, y1, s2, x2, y2, width, depth = width, color = this.spec.paint, kind = "paint") {
    this.batch.beam(this.p(s1, x1, y1), this.p(s2, x2, y2), width, depth, color, kind);
  }
  box(s, x, y, width, height, depth, color = this.spec.paint, kind = "paint") {
    this.loft(s, y - height / 2, y + height / 2, x, x, width, width, depth, depth, color, kind);
  }
  loft(s, bottom, top, x0, x1, w0, w1, d0, d1, color, kind = "paint") {
    const points = [];
    for (const [y, x, w, d] of [[bottom, x0, w0, d0], [top, x1, w1, d1]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) points.push(this.p(s + b * d / 2, x + a * w / 2, y));
    for (let k = 0; k < 4; k++) this.batch.quad(points[k + 4], points[(k + 1) % 4 + 4], points[(k + 1) % 4], points[k], color, kind, (k % 2 ? d0 : w0) / 8, (top - bottom) / 8);
    this.batch.quad(points[0], points[1], points[2], points[3], color, kind, w0 / 8, d0 / 8);
    this.batch.quad(points[7], points[6], points[5], points[4], color, kind, w1 / 8, d1 / 8);
  }
  solid(s, x, bottom, top, width, depth) {
    if (!this.full || !this.scenery.world.solids) return;
    const p = this.p(s, x, 0), ahead = this.p(s + .1, x, 0);
    this.scenery.world.solids.addBox("scenery", {
      x: this.route.origin[0] + p[0] * SCALE, z: this.route.origin[1] + p[2] * SCALE,
      yaw: Math.atan2(ahead[0] - p[0], ahead[2] - p[2]),
      hw: width * SCALE / 2, hd: depth * SCALE / 2, base: bottom * SCALE, top: top * SCALE,
    });
  }

  deck() {
    const { width: w, style, depth, lower, lanes } = this.spec;
    const total = this.route.total;
    const split = style === "bay-east";
    const strips = split ? [[-w / 2, -4.5], [4.5, w / 2]] : [[-w / 2, w / 2]];
    const step = this.full ? 18 : 35;
    const count = Math.ceil(total / step);
    for (let i = 0; i < count; i++) {
      const a = i * total / count, b = (i + 1) * total / count;
      const ya = this.height(a), yb = this.height(b);
      for (const [l, r] of strips) {
        for (const offset of lower ? [0, lower - this.spec.deck] : [0]) {
          // Open truss between floors. Each road slab is a separate volume.
          const c = 0x4a4d4c;
          this.batch.quad(this.p(a, l, ya + offset), this.p(b, l, yb + offset), this.p(b, r, yb + offset), this.p(a, r, ya + offset), c, "road", (b - a) / 9, (r - l) / 9);
          this.batch.quad(this.p(a, r, ya + offset - .65), this.p(b, r, yb + offset - .65), this.p(b, l, yb + offset - .65), this.p(a, l, ya + offset - .65), 0x4b5050, "paint");
          for (const x of [l, r]) this.beam(a, x, ya + offset - .35, b, x, yb + offset - .35, .7, .8);
        }
        for (const x of [l + .65, r - .65]) {
          this.beam(a, x, ya + .37, b, x, yb + .37, .65, .7, style === "golden" ? this.spec.paint : 0xbcb7a6, "stone");
          this.beam(a, x, ya + 1.48, b, x, yb + 1.48, .15, .15);
          if (this.full) this.beam(a, x, ya + .94, b, x, yb + .94, .10, .1);
        }
        // Edge lines lie above the asphalt and do not z-fight the road slab.
        for (const x of [l + 1.25, r - 1.25]) this.beam(a, x, ya + .03, b, x, yb + .03, .13, .018, 0xe3dfcd, "marking");
      }
    }
    for (const [l, r] of strips) {
      for (let s = 0; s < total; s += this.full ? 5 : 30) {
        for (const x of [l + .65, r - .65]) this.beam(s, x, this.height(s) + .6, s, x, this.height(s) + 1.5, .11, .12);
      }
      if (this.full) {
        const n = split ? 5 : lanes;
        for (let k = 1; k < n; k++) for (let s = 5; s < total - 5; s += 12) {
          const x = mix(l + 1.7, r - 1.7, k / n);
          this.beam(s, x, this.height(s) + .035, s + 3, x, this.height(s + 3) + .035, .14, .02, k === n / 2 ? 0xe1bc69 : 0xe4e1d3, "marking");
        }
      }
    }
    if (style === "golden") {
      // Footways and the distinct red stiffening truss beneath the carriageway.
      for (const x of [-w / 2 + 1.7, w / 2 - 1.7]) for (let s = 0; s < total - 18; s += 18) this.beam(s, x, this.height(s) + .18, s + 18, x, this.height(s + 18) + .18, 2.2, .25, 0xa49e90, "stone");
    }
    const start = Math.max(0, this.suspensionStart), end = Math.min(total, this.suspensionEnd);
    const panel = style === "williamsburg" ? 11 : 15;
    for (let s = start; s < end - 1; s += panel) {
      const e = Math.min(end, s + panel);
      for (const x of split ? [-w / 2 + 1, -5, 5, w / 2 - 1] : [-w * .46, w * .46]) {
        const y = this.height(s), y1 = this.height(e);
        this.beam(s, x, y - depth, e, x, y1 - depth, .42, .55);
        this.beam(s, x, y - .9, s, x, y - depth, .35, .35);
        if (style !== "bay-east") this.beam(s, x, y - depth, e, x, y1 - .9, .30, .32);
        if (this.full && ["bay-west", "williamsburg", "washington"].includes(style)) this.beam(s, x, y - .9, e, x, y1 - depth, .24, .27);
      }
      if (this.full) {
        this.beam(s, -w * .45, this.height(s) - depth + .4, s, w * .45, this.height(s) - depth + .4, .45, .65);
        if (s % (panel * 3) < panel) this.beam(s, -w * .45, this.height(s) - depth, e, w * .45, this.height(e) - depth, .22, .22);
      }
    }
    // Regular approach supports, kept out of the shipping spans.
    for (let s = 65; s < total - 40; s += style === "bay-east" ? 140 : 85) {
      if (s > start && s < end) continue;
      const top = this.height(s) - depth;
      const p = this.p(s, 0, 0);
      const base = this.scenery.ground(this.route.origin[0] + p[0] * SCALE, this.route.origin[1] + p[2] * SCALE) / SCALE - 2;
      if (top < base + 2) continue;
      for (const x of split ? [-19, 19] : [-w * .3, w * .3]) {
        this.loft(s, base, top, x, x, 3.8, 2.6, 5.6, 4.2, 0xa9a598, "stone");
        this.solid(s, x, base, top, 3.8, 5.6);
      }
      this.box(s, 0, top - .6, w * .85, 2, 4.5, 0xb9b2a2, "stone");
    }
  }

  suspension(a, b, xa, xb, ya, yb, sag, lamps) {
    const { radius, cable } = this.spec;
    const at = (s) => {
      const t = (s - a) / (b - a);
      return this.p(s, mix(xa, xb, t), mix(ya, yb, t) - 4 * t * (1 - t) * sag);
    };
    const count = this.full ? Math.max(20, Math.ceil((b - a) / 9)) : 24;
    this.batch.cable(Array.from({ length: count + 1 }, (_, i) => at(mix(a, b, i / count))), radius, cable, this.full ? 8 : 5);
    const step = this.full ? (this.spec.style === "brooklyn" ? 7.6 : 12) : 30;
    for (let s = a + step; s < b - 3; s += step) {
      const t = (s - a) / (b - a), top = at(s);
      const x = mix(xa, xb, t), h = this.height(s);
      if (top[1] <= h + .5) continue;
      // Paired hanger ropes read as three-dimensional steel even from below.
      this.batch.cable([top, this.p(s, x, h + .4)], this.full ? .075 : .10, cable, 4);
      if (this.full) this.batch.cable([this.p(s + .32, x, top[1]), this.p(s + .32, x, h + .4)], .055, cable, 4);
      if (this.full && Math.round((s - a) / step) % 3 === 0) {
        this.box(s, x, top[1], .48, .8, .65, 0x6a6e68, "cable");
      }
    }
    if (lamps) for (let i = 1; i < 25; i++) {
      const p = at(mix(a, b, i / 25));
      this.lamp(lamps, p, .95, .76, .45);
    }
  }

  lamp(lamps, p, r = 1, g = .77, b = .43, kind = "lamp") {
    lamps.push([this.route.origin[0] + p[0] * SCALE, p[1] * SCALE, this.route.origin[1] + p[2] * SCALE, r, g, b, kind]);
  }

  portals(s, half, levels, depth, leg, color = this.spec.paint) {
    for (const y of levels) {
      this.box(s, 0, y, half * 2, leg, depth, color);
      this.solid(s, 0, y - leg / 2, y + leg / 2, half * 2, depth);
      if (this.full) for (const side of [-1, 1]) {
        // Haunch plates stiffen the corners without filling the portal.
        const a = this.p(s - depth / 2 - .04, side * (half - leg / 2), y - leg / 2);
        const b = this.p(s - depth / 2 - .04, side * (half - leg / 2 - leg), y - leg / 2);
        const c = this.p(s - depth / 2 - .04, side * (half - leg / 2), y - leg * 2.2);
        this.batch.triangle(...(side < 0 ? [a, c, b] : [a, b, c]), color);
      }
    }
  }

  goldenTower(s) {
    const color = this.spec.paint;
    this.box(s, 0, 2.2, 40, 7, 30, 0xa39882, "stone");
    this.box(s, 0, 6, 34, 2, 24, 0xb5ab94, "stone");
    const levels = [7, 75, 112, 146, 177, 204, 227];
    for (const side of [-1, 1]) {
      for (let k = 0; k < levels.length - 1; k++) {
        const lo = levels[k], hi = levels[k + 1];
        const w0 = mix(9.5, 5.2, lo / 227), w1 = mix(9.5, 5.2, hi / 227);
        this.loft(s, lo, hi, side * 13.6, side * 13.6, w0, w1, 15.5 - lo / 50, 15.5 - hi / 50, color);
        if (this.full) {
          // Vertical Art Deco flutes and recessed panels on both tower faces.
          for (const face of [-1, 1]) for (const x of [-.31, 0, .31]) {
            this.box(s + face * (15.7 - (lo + hi) / 100) / 2, side * 13.6 + x * w1, (lo + hi) / 2, .22, hi - lo - .5, .26, 0xcf5940);
          }
          this.box(s, side * 13.6, hi - .6, w1 + .5, 1.2, 16 - hi / 50, color);
        }
      }
      this.solid(s, side * 13.6, 0, 228, 7.3, 13);
      this.box(s, side * 13.6, 227.5, 5.8, 1.7, 12, color);
    }
    this.portals(s, 13.6, [76, 118, 153, 184, 211, 224], 11, 3.2);
    if (this.full) for (const y of [84, 126, 161, 192, 217]) for (const face of [-1, 1]) {
      for (const side of [-1, 1]) {
        const pts = [this.p(s + face * 5.3, side * 10.2, y), this.p(s + face * 5.3, side * 10.2, y + 6), this.p(s + face * 5.3, side * 6.5, y + 6)];
        this.batch.triangle(...(face * side < 0 ? pts.reverse() : pts), color);
      }
    }
  }

  latticeTower(s, half, height, depth, style) {
    const color = this.spec.paint;
    for (const side of [-1, 1]) {
      this.box(s, side * half, 2, 14, 8, depth + 6, 0xaaa796, "stone");
      if (style === "washington" || style === "bay-west" || style === "williamsburg") {
        // Four open corner chords on each leg with diagonals on every face.
        const w = style === "washington" ? 8 : 5;
        const panel = style === "washington" ? 18 : 12;
        for (const x of [-w / 2, w / 2]) for (const z of [-depth / 2, depth / 2]) this.beam(s + z, side * half + x, 5, s + z, side * half + x * .65, height, .9, 1.1);
        for (let y = 7; y < height - 4; y += panel) {
          const top = Math.min(height, y + panel);
          const lowerW = mix(w, w * .65, y / height), upperW = mix(w, w * .65, top / height);
          for (const z of [-depth / 2, depth / 2]) {
            this.beam(s + z, side * half - lowerW / 2, y, s + z, side * half + upperW / 2, top, .4);
            if (this.full) this.beam(s + z, side * half + lowerW / 2, y, s + z, side * half - upperW / 2, top, .32);
          }
          for (const x of [-1, 1]) this.beam(s - depth / 2, side * half + x * lowerW / 2, y, s + depth / 2, side * half + x * upperW / 2, top, .42);
        }
        this.solid(s, side * half, 5, height, w, depth);
      } else {
        this.loft(s, 5, height, side * half, side * half, 7.5, 4.7, depth, depth * .72, color);
        this.solid(s, side * half, 5, height, 6, depth);
        if (this.full) for (const face of [-1, 1]) for (const offset of [-1.35, 1.35]) this.beam(s + face * depth * .365, side * half + offset, 76, s + face * depth * .365, side * half + offset, height - 1, .24, .24, 0xc0c8c6);
      }
    }
    if (style === "washington") {
      const levels = [82, 110, 142, 176, 183];
      this.portals(s, half, levels, depth, 1.8);
      for (let i = 0; i < levels.length - 2; i++) for (const z of [-depth / 2, depth / 2]) {
        const y = levels[i], top = levels[i + 1];
        this.beam(s + z, -half + 3, y, s + z, half - 3, top, .9, 1.1);
        this.beam(s + z, half - 3, y, s + z, -half + 3, top, .9, 1.1);
      }
    } else if (style === "verrazzano") {
      this.portals(s, half, [89, 154, 204, 210], depth * .75, 3.8);
    } else if (style === "bay-west") {
      this.portals(s, half, [76, 112, 147, 151], depth, 1.4);
      for (const z of [-depth / 2, depth / 2]) for (const [lo, hi] of [[77, 112], [112, 148]]) {
        this.beam(s + z, -half + 2, lo, s + z, half - 2, hi, .65, .7);
        this.beam(s + z, half - 2, lo, s + z, -half + 2, hi, .65, .7);
      }
    } else {
      // Williamsburg's high lattice portals and top gantry, with four saddles.
      this.portals(s, half, [56, 75, 91, 94.5], depth, 2.1);
      for (const z of [-depth / 2, depth / 2]) for (const [lo, hi] of [[57, 75], [76, 91]]) for (const side of [-1, 1]) this.beam(s + z, side * half, lo, s + z, -side * half, hi, .55, .7);
    }
  }

  brooklynTower(s) {
    const color = 0xb6a184;
    this.box(s, 0, 5, 35, 13, 26, 0x817a67, "stone");
    this.box(s, 0, 14, 31, 7, 22, color, "stone");
    const shape = new THREE.Shape();
    shape.moveTo(-14, 17); shape.lineTo(14, 17); shape.lineTo(13.1, 83.7); shape.lineTo(-13.1, 83.7); shape.closePath();
    for (const side of [-1, 1]) {
      const x = side * 6.45, half = 4.25;
      const hole = new THREE.Path();
      hole.moveTo(x - half, 43); hole.lineTo(x - half, 67.5);
      hole.quadraticCurveTo(x - half, 73.3, x, 77.6);
      hole.quadraticCurveTo(x + half, 73.3, x + half, 67.5);
      hole.lineTo(x + half, 43); hole.closePath(); shape.holes.push(hole);
    }
    this.batch.geometry(new THREE.ExtrudeGeometry(shape, { depth: 17, bevelEnabled: false, curveSegments: this.full ? 14 : 6 }), (x, y, z) => this.p(s + z - 8.5, x, y), color, "stone");
    this.box(s, 0, 81.4, 28, 1.2, 18.6, 0xc6b193, "stone");
    this.box(s, 0, 83.7, 28.3, 1.4, 19, 0xc2ad8e, "stone");
    for (const x of [-12.1, 0, 12.1]) {
      this.box(s, x, 81.8, 3.5, 6, 18.2, color, "stone");
      this.solid(s, x, 17, 84, x === 0 ? 4.1 : 3.4, 17);
    }
    this.solid(s, 0, 78, 84.5, 27, 17);
    if (this.full) {
      for (const x of [-12.8, 12.8]) for (const z of [-1, 1]) this.box(s + z * 8.6, x, 47, 1.25, 59, .8, 0xbca688, "stone");
      for (const side of [-1, 1]) for (const face of [-1, 1]) {
        const x = side * 6.45;
        for (const direction of [-1, 1]) {
          const pts = [];
          for (let k = 0; k <= 15; k++) {
            const t = k / 15;
            pts.push(this.p(s + face * 8.65, x + direction * (1 - t * t) * 4.65, 67.5 + 10.6 * t));
          }
          this.batch.cable(pts, .35, 0xc7b498, 5);
        }
      }
    }
  }

  manhattanTower(s) {
    const color = this.spec.paint, half = 17;
    this.box(s, 0, 4, 46, 10, 28, 0x9c9988, "stone");
    for (const side of [-1, 1]) {
      this.loft(s, 8, 98, side * half, side * half, 9, 6.8, 15, 11, color);
      this.solid(s, side * half, 8, 102, 7, 12);
      this.box(s, side * half, 91, 8.4, 1.5, 13, 0x94a8b2);
      this.box(s, side * half, 100, 9, 2.5, 13, 0x9bafb8);
      this.batch.geometry(new THREE.CylinderGeometry(3.6, 3.6, 2.6, 12), (x, y, z) => this.p(s + z, side * half + x, 102 + y), 0x8099a4, "paint");
      this.batch.geometry(new THREE.SphereGeometry(3.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), (x, y, z) => this.p(s + z, side * half + x, 103.2 + y), color, "paint");
    }
    // The curved portal is open under the arch, below the classical entablature.
    const pts = [];
    for (let k = 0; k <= 24; k++) { const a = k * Math.PI / 24; pts.push(this.p(s, Math.cos(a) * 13.4, 73 + Math.sin(a) * 13)); }
    this.batch.cable(pts, 1.6, color, 8);
    this.portals(s, half, [54, 90, 97], 12, 2.5);
    this.solid(s, 0, 88.5, 98.5, 34, 12);
    if (this.full) for (const face of [-1, 1]) for (let x = -11; x <= 11; x += 2.75) this.box(s + face * 6.1, x, 95, .5, 3, .8, 0x90a6b0);
  }

  eastTower(s) {
    this.box(s, 0, 3, 27, 9, 30, 0xb2b3aa, "stone");
    for (const x of [-3.4, 3.4]) for (const z of [-3.4, 3.4]) {
      this.loft(s + z, 7, 156, x, x * .7, 3.8, 2.7, 3.8, 2.7, 0xe2e2da);
      this.solid(s + z, x, 7, 159, 3.8, 3.8);
    }
    for (const y of [45, 71, 97, 124, 147, 157]) {
      for (const z of [-3.4, 3.4]) this.box(s + z, 0, y, 9.5, 1.5, 2.6, 0xd2d4d0);
      for (const x of [-3.4, 3.4]) this.box(s, x, y, 2.6, 1.5, 9.5, 0xd2d4d0);
    }
    this.box(s, 0, 159.5, 7.8, 2, 7.8, 0xd7d9d5);
    this.box(s, 0, 162.8, 1.3, 5, 1.3, 0xe5e5df);
  }

  cantilever(lamps) {
    // Ordered from Queens to Manhattan. The four mapped piers fix the
    // asymmetric channels and the Roosevelt Island span between them.
    const joints = [this.towers[0] - 143, ...this.towers, this.towers.at(-1) + 143];
    this.suspensionStart = joints[0]; this.suspensionEnd = joints.at(-1);
    const color = this.spec.paint;
    const profile = [];
    for (let i = 0; i < joints.length; i++) {
      profile.push([joints[i], i === 0 || i === joints.length - 1 ? 53 : 96]);
      if (i < joints.length - 1) profile.push([(joints[i] + joints[i + 1]) / 2, i === 2 ? 62 : 56]);
    }
    const upper = s => {
      let i = 1; while (i < profile.length - 1 && profile[i][0] < s) i++;
      return mix(profile[i - 1][1], profile[i][1], (s - profile[i - 1][0]) / (profile[i][0] - profile[i - 1][0]));
    };
    for (const s of this.towers) {
      this.box(s, 0, 3, 33, 8, 27, 0x8f8470, "stone");
      for (const x of [-12, 12]) {
        this.loft(s, 7, 47, x, x, 5, 3.8, 14, 11, 0xa89a82, "stone");
        this.solid(s, x, 3, 102, 4.5, 12);
        // Open steel portal above each masonry pier with ornate tower caps.
        for (const z of [-5, 5]) this.beam(s + z, x, 43, s + z, x, 100, .75, .9);
        this.box(s, x, 98.8, 5.5, 1.5, 12, color);
        this.batch.geometry(new THREE.ConeGeometry(3.4, 5, 4), (a, b, c) => this.p(s + c, x + a, 102 + b), 0x8b806c, "paint");
        this.beam(s, x, 104, s, x, 107, .28, .28, color);
      }
      this.portals(s, 12, [49, 96], 10, 1.4);
      if (lamps) this.lamp(lamps, this.p(s, 0, 107), 1, .12, .10, "beacon");
    }
    for (let i = 0; i < joints.length - 1; i++) {
      const a = joints[i], b = joints[i + 1];
      const count = Math.ceil((b - a) / (this.full ? 15 : 25));
      for (let k = 0; k < count; k++) {
        const s = mix(a, b, k / count), e = mix(a, b, (k + 1) / count);
        const ya = upper(s), yb = upper(e), low = 38.5;
        for (const x of [-12.7, 12.7]) {
          this.beam(s, x, ya, e, x, yb, .95, 1.2);
          this.beam(s, x, low, e, x, low, .9, 1.1);
          this.beam(s, x, low, s, x, ya, .65, .75);
          this.beam(s, x, k % 2 ? ya : low, e, x, k % 2 ? low : yb, .64, .70);
          if (this.full) {
            const m = (s + e) / 2, mid = upper(m);
            this.beam(s, x, low, e, x, yb, .25, .32);
            this.beam(s, x, ya, e, x, low, .25, .32);
            this.beam(m, x, low, m, x, mid, .22, .28);
          }
        }
        this.beam(s, -12.7, ya, s, 12.7, ya, .6, .7);
        if (this.full) this.beam(s, -12.7, ya, e, 12.7, yb, .32, .35);
      }
    }
  }

  build(lamps) {
    const spec = this.spec, { style, width, height } = spec;
    if (style === "queensboro") this.cantilever(lamps);
    this.deck();
    if (style !== "queensboro") {
      const half = style === "golden" ? 13.6 : style === "brooklyn" ? 11 : style === "bay-east" ? 2.5 : width / 2 - 1;
      for (const s of this.towers) {
        if (style === "golden") this.goldenTower(s);
        else if (style === "brooklyn") this.brooklynTower(s);
        else if (style === "manhattan") this.manhattanTower(s);
        else if (style === "bay-east") this.eastTower(s);
        else this.latticeTower(s, half, height, style === "washington" ? 17 : style === "verrazzano" ? 15 : 11, style);
        if (lamps) for (const x of [-half, half]) this.lamp(lamps, this.p(s, x, height + 2), 1, .1, .09, "beacon");
      }
      if (style === "bay-west") {
        const middle = this.route.project(this.scenery.at(37.7981898, -122.3778605)).station;
        this.box(middle, 0, 27, 37, 60, 37, 0xa29e90, "stone");
        this.box(middle, 0, 57.5, 40, 3, 40, 0xbdb7a7, "stone");
        for (const side of [-1, 1]) this.box(middle, side * 17.2, 69, 6, 26, 35, 0xa29e90, "stone");
        this.box(middle, 0, 82, 40, 3, 35, 0xbdb7a7, "stone");
        // The two road decks clear the mass of the central anchorage.
        // The two independent suspension bridges meet here.
        for (const x of [-half, half]) {
          const a = this.suspensionStart, b = this.suspensionEnd;
          if (style !== "williamsburg") this.suspension(a, this.towers[0], x, x, this.height(a) + 2, height, (height - this.height(a)) * .20, lamps);
          this.suspension(this.towers[0], this.towers[1], x, x, height, height, spec.sag, lamps);
          this.suspension(this.towers[1], middle, x, x, height, 82, (height - 82) * .20, lamps);
          this.suspension(middle, this.towers[2], x, x, 82, height, (height - 82) * .20, lamps);
          this.suspension(this.towers[2], this.towers[3], x, x, height, height, spec.sag, lamps);
          this.suspension(this.towers[3], b, x, x, height, this.height(b) + 2, (height - this.height(b)) * .20, lamps);
        }
      } else if (style === "bay-east") {
        const tower = this.towers[0], start = Math.max(0, tower - 180), end = tower + 385;
        for (const side of [-1, 1]) {
          // The cable loops around the separated decks, closing the force path
          // within the bridge. This is a suspension bridge, not a stay fan.
          this.suspension(start, tower, side * 32, side * 2.6, this.height(start) + 1.2, 157, (157 - this.height(start)) * .245, lamps);
          this.suspension(tower, end, side * 2.6, side * 32, 157, this.height(end) + 1.2, (157 - this.height(end)) * .245, lamps);
        }
        const loop = Array.from({ length: 25 }, (_, i) => this.p(start + 14 * Math.sin(i * Math.PI / 24), 32 * Math.cos(i * Math.PI / 24), this.height(start) + 1));
        this.batch.cable(loop, .4, spec.cable, 8);
      } else {
        const a = Math.max(0, this.suspensionStart), b = Math.min(this.route.total, this.suspensionEnd);
        const cables = style === "brooklyn" ? [-10.8, -6.3, 6.3, 10.8] : style === "manhattan" || style === "williamsburg" || style === "washington" || style === "verrazzano" ? [-half, -half + 1.5, half - 1.5, half] : [-half, half];
        for (const x of cables) {
          if (style !== "williamsburg") this.suspension(a, this.towers[0], x, x, this.height(a) + 1.2, height - 1, (height - this.height(a)) * .20, lamps);
          this.suspension(this.towers[0], this.towers[1], x, x, height - 1, height - 1, spec.sag, lamps);
          if (style !== "williamsburg") this.suspension(this.towers[1], b, x, x, height - 1, this.height(b) + 1.2, (height - this.height(b)) * .20, lamps);
        }
        for (const s of [a, b]) {
          this.box(s, 0, this.height(s) / 2 - 2, width + 8, this.height(s) - 3, 19, 0xafa28b, "stone");
          // Anchor saddles sit beside the road, keeping the carriageway clear.
          for (const side of [-1, 1]) this.box(s, side * (width / 2 + 1), this.height(s) + 2, 6, 6, 19, 0xa99c85, "stone");
        }
      }
      if (style === "williamsburg") for (const tower of this.towers) for (const dir of [-1, 1]) {
        if ((tower === this.towers[0] && dir > 0) || (tower === this.towers[1] && dir < 0)) continue;
        for (const distance of [45, 91, 137, 182]) {
          const station = tower + dir * distance, top = this.height(station) - 1;
          for (const side of [-1, 1]) {
            const x = side * (width * .4);
            this.box(station, x, top / 2, 2, top, 3);
            this.solid(station, x, 0, top, 2, 3);
          }
          this.beam(station, -width * .4, top - 16, station, width * .4, top, .4);
          this.beam(station, width * .4, top - 16, station, -width * .4, top, .4);
        }
      }
      if (style === "brooklyn") {
        // The diagonal stays are part of Roebling's hybrid design.
        for (const s of this.towers) for (const dir of [-1, 1]) for (const x of [-10.8, -6.3, 6.3, 10.8]) for (let k = 1; k <= (this.full ? 18 : 7); k++) {
          const e = s + dir * (12 + k * (this.full ? 8.3 : 21));
          this.batch.cable([this.p(s, x, 78), this.p(e, x, this.height(e) + .6)], .055, spec.cable, 4);
        }
        for (let s = 0; s < this.route.total - 12; s += 12) {
          this.beam(s, 0, this.height(s) + 2.8, s + 12, 0, this.height(s + 12) + 2.8, 4.8, .6, 0xa78d6c, "stone");
          for (const x of [-2.4, 2.4]) this.beam(s, x, this.height(s) + 4, s + 12, x, this.height(s + 12) + 4, .1, .1, 0x575c58);
        }
      }
    }
    if (this.full) for (let s = 20; s < this.route.total - 12; s += 52) {
      const y = this.height(s), x = width / 2 - .7;
      for (const side of [-1, 1]) {
        this.beam(s, side * x, y, s, side * x, y + 7, .17, .19, style === "golden" ? spec.paint : 0x8c9390);
        this.beam(s, side * x, y + 7, s, side * (x - 2.3), y + 7.4, .14, .16);
        this.box(s, side * (x - 2.3), y + 7.35, .7, .2, 1.1, 0xb6b5a9, "paint");
      }
    }
    if (lamps) for (let s = 20; s < this.route.total - 12; s += 52) for (const side of [-1, 1]) this.lamp(lamps, this.p(s, side * (width / 2 - 3), this.height(s) + 7.4));
    return this.batch;
  }
}

/** How far past a bridge's ends the approach road climbs or falls to meet the deck, in metres. */
const APPROACH_M = 350;

export class LandmarkBridges extends THREE.Group {
  /**
   * The height of the roadway at a world point, in world units, or null when the point is not
   * on or just beside a bridge. On the deck it is the model's own deck height; on the approach
   * it blends from the deck's end down to the ground, so a road meets the bridge instead of
   * running underneath it.
   */
  deckAt(x, z) {
    for (const { spec, route, close } of this.decks) {
      const hit = route.project([x, z]);
      const half = spec.width / 2 + 4;
      if (hit.station > 1 && hit.station < route.total - 1) {
        if (hit.distance <= half) return { y: close.height(hit.station) * SCALE + 0.02, on: true };
        continue;
      }
      if (hit.distance > half + APPROACH_M) continue;
      const end = hit.station <= 1 ? 0 : route.total;
      const e = route.point(end, 0, 0);
      const f = route.point(end === 0 ? 5 : end - 5, 0, 0);
      const length = Math.hypot(e[0] - f[0], e[2] - f[2]) || 1;
      const out = [(e[0] - f[0]) / length, (e[2] - f[2]) / length];
      const q = [(x - route.origin[0]) / SCALE - e[0], (z - route.origin[1]) / SCALE - e[2]];
      const along = q[0] * out[0] + q[1] * out[1];
      const lateral = Math.abs(q[0] * out[1] - q[1] * out[0]);
      // A cone rather than a strip: the road bends away from the straight line of the deck.
      if (along < 0 || along >= APPROACH_M || lateral > half + along * 0.3) continue;
      const t = THREE.MathUtils.smoothstep(along / APPROACH_M, 0, 1);
      const top = close.height(end) * SCALE + 0.02;
      return { y: THREE.MathUtils.lerp(top, this.scenery.ground(x, z) + 0.07, t), on: false };
    }
    return null;
  }

  constructor(scenery, area, lamps) {
    super(); this.name = "landmark-bridges";
    this.textures = surfaceTextures();
    const make = (name, roughness, metalness, map) => new THREE.MeshStandardMaterial({ name, roughness, metalness, vertexColors: true, map, side: THREE.DoubleSide });
    this.materials = {
      paint: make("Bridge steel", .61, .22, this.textures.paint),
      stone: make("Bridge masonry", .93, 0, this.textures.stone),
      road: make("Bridge asphalt", .98, 0, this.textures.road),
      cable: make("Bridge wire", .63, .28, null),
      marking: make("Bridge road paint", .87, 0, null),
    };
    this.night = { value: 0 };
    // What the road system needs to put its roadway and traffic on the deck.
    this.decks = [];
    this.scenery = scenery;
    // Architectural uplighting shares one uniform, with no light per tower.
    for (const mat of [this.materials.paint, this.materials.stone]) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.bridgeNight = this.night;
        shader.fragmentShader = "uniform float bridgeNight;\n" + shader.fragmentShader.replace("#include <aomap_fragment>", `
          vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.70,0.64,0.51) * bridgeNight * (0.10 + 0.10 * max(0.0, -worldNormal.y));
          #include <aomap_fragment>`);
      };
    }
    for (const spec of BRIDGE_SPECS.filter(s => s.area === area)) {
      const points = selectPlan(scenery, spec);
      if (!points) continue;
      const initial = plan(points);
      const supports = BRIDGE_SUPPORTS[spec.id].map(p => scenery.at(p.lat, p.lon));
      const shift = supports.reduce((sum, p) => {
        const station = initial.project(p).station, q = initial.point(station, 0, 0);
        return [sum[0] + (p[0] - initial.origin[0] - q[0] * SCALE) / supports.length,
          sum[1] + (p[1] - initial.origin[1] - q[2] * SCALE) / supports.length];
      }, [0, 0]);
      const route = plan(points.map(p => [p[0] + shift[0], p[1] + shift[1]]));
      const model = new THREE.LOD(); model.name = spec.id;
      model.position.set(route.origin[0], 0, route.origin[1]);
      model.userData = { spec, lengthM: route.total, towers: [], origin: route.origin };
      const close = new BridgeModel(spec, route, scenery, true);
      const near = close.build(lamps).finish(this.materials, "full");
      this.decks.push({ spec, route, close });
      model.userData.towers = close.towers.map(s => close.p(s, 0, spec.height));
      const distant = new BridgeModel(spec, route, scenery, false);
      const far = distant.build(null).finish(this.materials, "distant");
      // Centre the LOD on the bridge so both ends get the same detail reach.
      const centre = vector(route.point(route.total / 2, 0, spec.height / 2));
      near.position.copy(centre).negate(); far.position.copy(near.position);
      near.scale.setScalar(SCALE); far.scale.setScalar(SCALE);
      near.position.multiplyScalar(SCALE); far.position.multiplyScalar(SCALE);
      model.position.addScaledVector(centre, SCALE);
      model.addLevel(near, 0);
      model.addLevel(far, (route.total * .5 + 1500) * SCALE, .12);
      this.add(model);
    }
  }

  update(night) { this.night.value = night; }
  dispose() {
    this.traverse(part => part.geometry?.dispose());
    for (const mat of Object.values(this.materials)) mat.dispose();
    for (const texture of Object.values(this.textures)) texture.dispose();
    this.clear();
  }
}
