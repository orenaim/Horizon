import { circle, rect, mix, point, TAU, GLASS, STONE, GRID, METAL } from "./tower-geometry.js";

const limestone = 0xd8cdb7,
  nickel = 0xd9e3e8,
  trim = 0xeee6d4,
  granite = 0x807e76;
const blue = 0x487fa0,
  dark = 0x31434e,
  copper = 0x589889;

// Square plinth, eight triangular panes, diamond parapet. Each shared edge
// runs in a straight line from a base corner to a parapet corner.
function oneWorld(t) {
  t.block(63.4, 63.4, -5, 56, 0x6996a4, 0, 0, { kind: GLASS, bay: 1.2, floor: 6, slices: 1 });
  if (t.detail) {
    for (let i = -30; i <= 30; i += 1.5)
      for (const sign of [-1, 1]) {
        t.block(0.22, 1, 7, 56, nickel, i, 31.9 * sign);
        t.block(1, 0.22, 7, 56, nickel, 31.9 * sign, i);
      }
  }
  const base = rect(63.4, 63.4),
    top = [
      [0, -31.7],
      [31.7, 0],
      [0, 31.7],
      [-31.7, 0],
    ];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const a = point(base[i], 56),
      b = point(base[j], 56),
      c = point(top[i], 417),
      d = point(top[j], 417);
    t.face([a, c, b], blue, GLASS, 0, [
      [0, 0],
      [21, 89],
      [42, 0],
    ]);
    t.face([b, c, d], 0x528bac, GLASS, 0, [
      [15, 0],
      [0, 89],
      [30, 89],
    ]);
    t.beam(a, c, 0.65, nickel);
    t.beam(b, c, 0.65, nickel);
  }
  const section = (f) => base.flatMap((p, i) => [mix(p, top[i], f), mix(base[(i + 1) % 4], top[i], f)]);
  for (let k = 0; k < 24; k++) t.solid(section((k + 0.5) / 24), 56 + (361 * k) / 24, 56 + (361 * (k + 1)) / 24);
  for (const y of [57, 64, 354, 360, 387, 405, 416]) {
    const plan = section((y - 56) / 361);
    t.rail(plan, y, y === 416 ? 1.5 : 0.85, nickel, y === 416 ? 0.85 : 0);
    if (t.detail && [64, 354, 405].includes(y)) {
      for (let n = 1; n < 6; n++) t.rail(section((y + n * 0.79 - 56) / 361), y + n * 0.79, 0.46, dark);
    }
  }
  t.face(top.map((p) => point(p, 417)).reverse(), granite);
  if (t.detail) {
    // Service walk, guard rails and plant along the four parapet edges.
    t.rail(top, 417.5, 0.22, nickel, 0.34);
    top.forEach((p, i) => {
      const q = top[(i + 1) % 4];
      for (let k = 0; k < 16; k++) {
        const foot = mix(p, q, k / 16);
        t.beam(point(foot, 416.3), point(foot, 417.5), 0.09, nickel);
      }
      for (const f of [0.27, 0.73]) {
        const [x, z] = mix(p, q, f).map((v) => v * 0.86);
        t.block(3, 3, 417, 418.3, nickel, x, z);
        t.round(1.22, 1.22, 418.3, 418.55, dark, x, z);
      }
    });
  }
  t.round(8, 7, 417, 433, granite, 0, 0, { slices: 1 });
  // Three communications rings, radial trusses and cable-stayed mast.
  const posts = circle(17, 16);
  for (const y of [420, 425, 430]) {
    t.rail(posts, y, 0.78, nickel, 0.38);
    if (t.detail) t.rail(circle(15, 16), y + 0.6, 0.24, trim);
    posts.forEach((p, i) => {
      t.beam(point(p, y), [0, y, 0], 0.48, nickel);
      if (y < 430) {
        t.beam(point(p, y), point(p, y + 5), 0.5, nickel);
        if (t.detail) t.beam(point(p, y), point(posts[(i + 1) % 16], y + 5), 0.22, nickel);
      }
    });
  }
  for (const p of circle(19, 8)) t.beam(point(p, 418), [0, 486, 0], 0.17, nickel);
  for (const [a, b, r, s] of [
    [430, 466, 3.15, 2.55],
    [466, 496, 2.45, 1.9],
    [496, 524, 1.85, 1.3],
    [524, 541.3, 1.1, 0.52],
  ]) {
    t.round(r, s, a, b, nickel, 0, 0, { slices: 1, glow: 0.34, kind: METAL });
    t.round(r + 0.6, r + 0.6, a, a + 1, dark);
    if (t.detail) {
      for (let i = 0; i < 8; i++) {
        const axis = circle(1, 8)[i];
        t.beam(
          point(
            axis.map((v) => v * r),
            a,
          ),
          point(
            axis.map((v) => v * s),
            b,
          ),
          0.16,
          trim,
        );
      }
      for (let y = a + 4; y < b; y += 4) {
        const radius = r + ((s - r) * (y - a)) / (b - a) + 0.17;
        t.round(radius, radius, y, y + 0.32, granite);
      }
    }
  }
}

// Recessed window strips separated by proud masonry piers, with projecting
// cornices and a dark roof band at each setback.
function tier(t, w, d, low, high, x = 0, z = 0, color = limestone, bay = 2.5, glow = 0) {
  t.block(w, d, low, high, color, x, z, { kind: STONE, bay, glow, slices: 1, roof: granite });
  t.block(w + 0.72, d + 0.72, high - 0.88, high - 0.23, trim, x, z, { glow, bottom: true });
  if (!t.detail) return;
  t.rail(rect(w, d, x, z), high - 0.98, 0.28, granite);
  for (const side of [-1, 1]) {
    for (const alongX of [true, false]) {
      const span = alongX ? w : d,
        depth = alongX ? d : w;
      const n = Math.round(span / bay);
      for (let i = 0; i <= n; i++) {
        const u = span * (i / n - 0.5),
          v = (side * depth) / 2;
        const width = i % 3 === 0 ? 0.68 : 0.38;
        t.block(
          alongX ? width : 0.69,
          alongX ? 0.69 : width,
          low,
          high - 0.5,
          color,
          x + (alongX ? u : v),
          z + (alongX ? v : u),
          { glow },
        );
      }
    }
  }
}

function empireState(t) {
  tier(t, 128, 59, -6, 22);
  tier(t, 109, 55, 22, 60);
  tier(t, 91, 53, 60, 85);
  tier(t, 73, 50, 85, 111);
  tier(t, 60, 46, 111, 274);
  tier(t, 52, 41, 274, 297, 0, 0, limestone, 2.5, 0.28);
  tier(t, 45, 34, 297, 317, 0, 0, limestone, 2.5, 0.68);
  // Central projecting bays form the continuous vertical spine on each face.
  for (const s of [-1, 1]) {
    for (const [low, high, depth] of [
      [22, 85, 26],
      [85, 111, 24],
      [111, 274, 22],
      [274, 297, 19],
    ]) {
      tier(t, 25, 5, low, high, 0, s * depth, 0xe4dac6, 2.25, low === 274 ? 0.36 : 0);
    }
    tier(t, 5, 20, 111, 274, s * 29, 0);
    tier(t, 5, 17, 274, 297, s * 25, 0, limestone, 2.2, 0.38);
  }
  tier(t, 34, 28, 317, 320, 0, 0, trim, 2.2, 0.65);
  t.rail(rect(34, 28), 321, 0.44, nickel, 0.9);
  tier(t, 25, 21, 320, 334, 0, 0, limestone, 2, 0.74);
  for (let i = 0; i < 4; i++)
    t.block(24 - 2 * i, 20 - 2 * i, 334 + i * 1.7, 335.7 + i * 1.7, trim, 0, 0, { glow: 0.86, slices: 1 });
  t.round(8, 5.2, 340.8, 369, nickel, 0, 0, { kind: METAL, glow: 0.75, slices: 4 });
  for (const p of circle(1, 12))
    t.beam(
      point(
        p.map((v) => v * 8),
        341,
      ),
      point(
        p.map((v) => v * 5.25),
        370,
      ),
      0.65,
      trim,
      0.95,
    );
  t.round(5.9, 5.9, 369, 381, granite, 0, 0, { kind: GLASS, glow: 0.5, slices: 1 });
  for (const y of [369, 372, 379, 381]) t.round(6.4, 6.4, y - 0.55, y, nickel, 0, 0, { glow: 1 });
  t.round(5, 2.5, 381, 388, nickel, 0, 0, { glow: 0.72, slices: 1 });
  t.round(2.1, 0.45, 388, 443.2, nickel, 0, 0, { slices: 5 });
  for (let y = 388; y < 439; y += t.detail ? 2 : 8) {
    const r = 3.25 - (y - 388) * 0.045;
    t.round(r, r, y, y + 0.54, y % 4 ? dark : nickel, 0, 0, { n: 10 });
  }
  if (t.detail) for (const [x, z] of circle(2.2, 6)) t.beam([x, 386, z], [x * 0.48, 422, z * 0.48], 0.25, nickel);
}

function chrysler(t) {
  const ivory = 0xe2ddcf;
  tier(t, 59, 54, -4, 20, 0, 0, ivory);
  tier(t, 56, 50, 20, 75, 0, 0, ivory);
  tier(t, 51, 46, 75, 103, 0, 0, ivory);
  tier(t, 44, 41, 103, 120, 0, 0, ivory);
  tier(t, 37, 37, 120, 227, 0, 0, ivory, 2.3);
  for (const y of [102, 115, 118, 220, 225])
    t.block(y < 110 ? 52 : y < 120 ? 45 : 38, y < 110 ? 47 : y < 120 ? 42 : 38, y - 1.2, y, dark);
  // Diagonal, projecting stainless eagle heads and swept wings.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = (r, y, w = 0) => [sx * (r + w), y, sz * (r - w)];
      t.beam(p(17, 219), p(21, 222), 1.45, nickel);
      t.beam(p(20.5, 222), p(23.1, 221.6), 1.1, nickel);
      t.beam(p(23, 221.8), p(23.3, 220.5), 0.49, nickel);
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++) {
          t.beam(p(20, 221 - i * 0.43), p(16, 222 - i * 0.74, side * (4 - i * 0.43)), 0.55, nickel);
        }
    }
  // Seven nested steel vaults. The four curved fronts of each tier meet
  // along the hips, with a band of triangular sunburst windows on each face.
  for (let k = 0; k < 7; k++) {
    const r = 18.25 - k * 2.2,
      apex = 246 + k * 6.35,
      rise = r * 0.72;
    const base = k === 0 ? 227 : apex - 6.35 - rise;
    t.solid(rect(r * 1.75, r * 1.75), k === 0 ? 227 : apex - 6.35, apex);
    for (let side = 0; side < 4; side++) {
      const a = (side * TAU) / 4,
        c = Math.cos(a),
        s = Math.sin(a);
      const p = (u, y, z) => [u * c + z * s, y, z * c - u * s];
      const arc = (angle, scale = 1, depth = 0) =>
        p(r * scale * Math.sin(angle), apex - rise + rise * scale * Math.cos(angle), r + depth);
      const count = 13 - k;
      for (let i = 0; i < count; i++) {
        const l = (i / count - 0.5) * Math.PI,
          h = ((i + 1) / count - 0.5) * Math.PI;
        const left = arc(l),
          right = arc(h);
        const panel = i % 2 === 0 ? 0xc0ced6 : nickel;
        t.face([p(r * Math.sin(l), base, r), p(r * Math.sin(h), base, r), right, left], panel, METAL, 0.19);
        // Continue the vault to the next setback, closing the last one at its centre.
        const depth = k === 6 ? r : 2.2;
        t.face([left, right, arc(h, 1, -depth), arc(l, 1, -depth)], 0x8897a3, METAL, 0.18);
        const window = [arc(l + 0.037, 0.56, 0.095), arc(h - 0.037, 0.56, 0.095), arc((l + h) / 2, 0.93, 0.095)];
        t.face(window, 0x233a49, 0, 10);
        t.beam(left, right, 0.26, trim, 0.89);
        if (t.detail) {
          t.beam(arc(l, 0.985, 0.07), arc(l, 0.36, 0.07), 0.115, 0x667480);
          t.beam(arc(l, 0.95, 0.09), arc(h, 0.95, 0.09), 0.12, 0x798691);
          t.beam(arc(l, 0.88, 0.08), arc(l, 0.46, 0.08), 0.069, trim, 0.17);
          t.beam(window[0], window[1], 0.095, nickel, 0.42);
          t.beam(window[2], mix(window[0], window[1], 0.5), 0.082, 0x687784);
          if (k === 0) {
            const x = r * Math.sin(l);
            t.beam(p(x, 227, r + 0.07), p(x, apex - rise, r + 0.07), 0.21, 0x83919d);
          }
          t.beam(arc(l, 0.49, 0.06), arc(h, 0.49, 0.06), 0.135, nickel, 0.7);
        }
      }
    }
  }
  t.round(2.2, 0.19, 282, 318.9, nickel, 0, 0, { slices: 6, kind: METAL, glow: 0.74 });
  for (let i = 0; i < 6; i++)
    t.round(2.45 - i * 0.28, 2.45 - i * 0.28, 284 + i * 4, 284.45 + i * 4, nickel, 0, 0, { glow: 0.6 });
}

function parkAvenue(t) {
  const concrete = 0xe0ded7;
  // Double-height open storeys leave clear sightlines past the service core.
  const pitch = 425.5 / 96;
  t.block(28.5, 28.5, -4, 0, concrete, 0, 0, { slices: 1 });
  t.block(12, 12, -4, 425, dark, 0, 0, { slices: 1 });
  for (let i = 0; i < 6; i++) {
    const y = i * 16 * pitch,
      top = y + (i === 5 ? 16 : 14) * pitch;
    t.block(28.5, 28.5, y, top, concrete, 0, 0, { kind: GRID, bay: 4.75, floor: pitch, slices: 1 });
    if (i === 5) break;
    t.rail(rect(28, 28), top - 0.5, 0.91, concrete, 0.5);
    for (const s of [-1, 1])
      for (let j = -3; j <= 3; j++) {
        const offset = j * 4.55;
        const pier = (x, z) => t.block(1.15, 1.15, top, top + 2 * pitch, concrete, x, z, { slices: 1, glow: 0.65 });
        pier(offset, s * 13.65);
        if (Math.abs(j) < 3) pier(s * 13.65, offset);
      }
  }
  if (t.detail)
    for (let i = 1; i < 96; i++) {
      if (i % 16 === 15 && i < 80) continue;
      t.rail(rect(28.5, 28.5), i * pitch, 0.27, concrete);
    }
}

function vanderbilt(t) {
  t.block(61, 57, -5, 18, dark, 0, 0, { kind: GLASS, slices: 1 });
  for (let k = 0; k < 4; k++) {
    const sx = [1, 1, -1, -1][k],
      sz = [1, -1, -1, 1][k];
    const top = [325, 346, 373, 397][k];
    const section = (f) => rect(32 - 13 * f, 30 - 12 * f, sx * (16 - 6.5 * f), sz * (15 - 6 * f));
    const a = section(0),
      b = section(1);
    t.walls(a, b, 18, top - 18, blue, { kind: GLASS, bay: 1.55, floor: 4.35, slices: 15 });
    const rim = b.map(([x, z]) => [x, top - 7 + ((7 * x) / 19) * sx, z]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      t.face([point(b[i], top - 18), point(b[j], top - 18), rim[j], rim[i]], 0x698997, GLASS, 0.52, [
        [0, 0],
        [12, 0],
        [12, 4],
        [0, 4],
      ]);
      t.beam(rim[i], rim[j], 0.52, nickel, 1);
      t.beam(point(a[i], 18), point(b[i], top - 18), 1, nickel);
      t.beam(point(b[i], top - 18), rim[i], 0.8, nickel, 0.85);
    }
    t.face(rim.reverse(), granite);
    t.solid(b, top - 18, top - 8);
    for (let y = 22; y < top - 19; y += t.detail ? 4.35 : 35) t.rail(section((y - 18) / (top - 36)), y, 0.42, trim);
  }
  t.round(1.55, 0.31, 382, 427, nickel, -14, 6, { slices: 3, glow: 0.9 });
}

function rockefeller(t) {
  tier(t, 158, 53, -5, 33);
  tier(t, 141, 48, 33, 62, 8);
  tier(t, 116, 42, 62, 96, 20);
  tier(t, 102, 39, 96, 163, 26);
  tier(t, 92, 35, 163, 202, 30);
  tier(t, 84, 31, 202, 225, 33);
  tier(t, 76, 27, 225, 242, 36, 0, limestone, 2.3, 0.26);
  tier(t, 68, 22, 242, 250, 37, 0, trim, 2.3, 0.5);
  tier(t, 44, 15, 250, 257, 39, 0, trim, 2.3, 0.6);
  t.rail(rect(43, 14, 39), 258, 0.5, nickel, 0.72);
  for (const x of [23, 55]) t.block(6, 10, 257, 260, trim, x, 0, { slices: 1 });
  if (t.detail)
    for (let x = 19; x < 60; x += 2) {
      for (const s of [-1, 1]) t.beam([x, 257, s * 7], [x, 259, s * 7], 0.14, nickel);
    }
}

function woolworth(t) {
  tier(t, 56, 43, -4, 93, 0, 0, trim, 2.35);
  tier(t, 51, 40, 93, 112, 1, 0, trim);
  tier(t, 34, 33, 112, 168, 10, 0, trim);
  tier(t, 29, 29, 168, 194, 10, 0, trim);
  tier(t, 25, 25, 194, 213, 10, 0, trim, 2.2, 0.38);
  // Flanking pinnacles and steep copper hip roof with raised seams.
  for (const [y, x, w, d] of [
    [93, 0, 55, 42],
    [112, 1, 50, 39],
    [168, 10, 33, 32],
    [194, 10, 28, 28],
    [213, 10, 24, 24],
  ]) {
    for (const [u, v] of rect(w, d, x)) {
      t.block(3.5, 3.5, y - 17, y + 5, trim, u, v, { glow: 0.31 });
      t.round(2.4, 0.12, y + 5, y + 14, copper, u, v, { n: 4 });
      if (t.detail) for (const [a, b] of rect(3.5, 3.5, u, v)) t.round(0.44, 0.1, y, y + 8, trim, a, b, { n: 5 });
    }
    if (t.detail)
      for (const side of [-1, 1])
        for (let i = -4; i <= 4; i++) {
          const u = x + (i * w) / 10;
          t.beam([u - w / 20, y - 4, (side * d) / 2], [u, y + 1, (side * d) / 2], 0.46, limestone);
          t.beam([u + w / 20, y - 4, (side * d) / 2], [u, y + 1, (side * d) / 2], 0.46, limestone);
        }
  }
  const base = rect(24, 24, 10),
    peak = rect(4, 4, 10);
  t.walls(base, peak, 213, 237, copper, { slices: 10, glow: 0.18 });
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    for (let k = 0; k < 10; k++)
      t.beam(point(mix(base[i], base[j], k / 10), 213), point(mix(peak[i], peak[j], k / 10), 237), 0.24, 0x386655);
  }
  t.round(2.3, 0.18, 237, 241.4, trim, 10, 0, { slices: 1 });
}

function flatiron(t) {
  // Long triangular block with a rounded prow on 23rd Street.
  const plan = [
    [-5.4, -30],
    [-4.9, -32],
    [-3.5, -32.6],
    [-2, -32],
    [11.6, -6],
    [21.6, 21],
    [20, 22.5],
    [-4, 22.5],
    [-5.4, 20],
  ];
  const sandstone = 0xdfc4a1;
  t.walls(plan, plan, -4, 85, sandstone, { kind: STONE, bay: 2.36, floor: 4.04, slices: 1 });
  for (const y of [6, 13, 16, 66, 69, 78, 80, 85]) {
    t.rail(plan, y, y === 80 ? 1.55 : 0.78, trim, y === 80 ? 0.34 : 0);
    if (t.detail) t.rail(plan, y - 0.64, 0.52, 0x998675);
  }
  for (let i = 0; i < plan.length; i++) {
    const a = plan[i],
      b = plan[(i + 1) % plan.length];
    const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2.36));
    for (let j = 0; j < n; j++) {
      const p = mix(a, b, j / n);
      t.round(0.42, 0.42, 69, 78, trim, ...p, { n: 6 });
      if (t.detail) {
        t.beam(point(p, 16), point(p, 66), 0.34, sandstone);
        t.beam(point(p, 5), point(p, 13), 0.77, trim);
        t.block(0.92, 0.92, 78, 79.5, trim, ...p);
      }
    }
  }
  t.block(7, 12, 85, 86, granite, 5, 12, { slices: 1 });
}

export const NEW_YORK_TOWERS = [
  ["One World Trade Center", 40.712999, -74.013193, -0.477, 541.3, oneWorld],
  ["Empire State Building", 40.748441, -73.985657, -0.509, 443.2, empireState],
  ["Chrysler Building", 40.75165, -73.97537, -0.509, 318.9, chrysler],
  ["One Vanderbilt", 40.752978, -73.978533, -0.509, 427, vanderbilt],
  ["432 Park Avenue", 40.761696, -73.971848, -0.509, 425.5, parkAvenue],
  ["30 Rockefeller Plaza", 40.75914, -73.979648, -0.509, 260, rockefeller],
  ["Woolworth Building", 40.712451, -74.008333, -0.55, 241.4, woolworth],
  ["Flatiron Building", 40.741026, -73.989693, -0.509, 86, flatiron],
];
