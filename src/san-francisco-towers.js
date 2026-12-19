import { circle, rect, mix, point, GLASS, RIBBON, BRONZE, METAL } from "./tower-geometry.js";

const white = 0xf4f1e5,
  steel = 0xcbd7df,
  charcoal = 0x455059,
  glass = 0x477f9e;

function salesforce(t) {
  // Bowed walls and tight-radius rounded corners. The taper accelerates
  // above the offices, up to the open screen around the mechanical levels.
  const n = t.detail ? 48 : 24;
  const outline = circle(1, n).map((p) => p.map((v) => Math.sign(v) * Math.abs(v) ** 0.633));
  const plan = (y, offset = 0) => {
    const r = 28.1 - 2.4 * (y / 326) - 7.55 * (y / 326) ** 3 + offset;
    return outline.map((p) => p.map((v) => v * r));
  };
  t.walls(plan(0), plan(12), -5, 12, charcoal, { kind: GLASS, belt: true, slices: 1 });
  for (let y = 12; y < 282; y += 27) {
    t.walls(plan(y), plan(y + 27), y, y + 27, glass, {
      kind: GLASS,
      belt: true,
      bay: 1.5,
      floor: 4.5,
      slices: 2,
      roof: null,
    });
  }
  for (let i = 0; i < 11; i++) {
    const y = 282 + i * 4;
    t.walls(plan(y), plan(y + 4), y, y + 4, 0x659ec2, {
      kind: METAL,
      belt: true,
      bay: 1.5,
      glow: 0.12 + 1.14 * Math.sin(((i + 0.2) * Math.PI) / 11),
      slices: 1,
      roof: null,
    });
  }
  // Projecting horizontal sunshades, finer secondary fins and roof louvers.
  const shade = (y, h, w, color, glow = 0) => {
    const inner = plan(y, -0.1),
      outer = plan(y, w);
    t.walls(outer, outer, y - h, y, color, { roof: null, glow });
    if (t.detail)
      outer.forEach((p, i) => {
        const j = (i + 1) % n;
        t.face([point(p, y), point(inner[i], y), point(inner[j], y), point(outer[j], y)], color);
        t.face([point(p, y - h), point(inner[i], y - h), point(inner[j], y - h), point(outer[j], y - h)], charcoal);
      });
  };
  for (let y = 12; y < 282; y += 4.5) {
    shade(y, 0.46, 0.59, steel);
    if (t.detail) shade(y + 1.09, 0.15, 0.35, steel);
  }
  for (let y = 282; y <= 326; y += t.detail ? 1 : 2) shade(y, 0.39, 0.46, white, 0.24);
  const lip = plan(326);
  t.walls(lip, lip, 315, 326, charcoal, { roof: null });
  t.face(
    plan(315)
      .map((p) => point(p, 315))
      .reverse(),
    charcoal,
  );
  t.round(10, 10, 315, 318, steel);
  for (const [x, z] of circle(6, 6)) {
    t.round(2.4, 2.4, 318, 319, 0x818d94, x, z);
    t.round(1.9, 1.9, 319, 319.15, charcoal, x, z);
  }
}

function transamerica(t) {
  const side = (y) => (54 * (260 - y)) / 245;
  const plan = (y) => rect(side(y), side(y));
  t.block(28, 28, -6, 16, 0x39434a, 0, 0, { kind: GLASS, slices: 1 });
  // Open concrete lattice at street level.
  const feet = plan(15);
  feet.forEach((p, i) => {
    const q = feet[(i + 1) % 4];
    for (let j = 0; j < 5; j++) {
      const start = mix(p, q, (j + 0.5) / 5);
      for (const k of [j, j + 1]) t.beam(point(start, -2), point(mix(p, q, k / 5), 15), 1.74, white);
      t.solid(rect(2, 2, ...start), -2, 15);
    }
  });
  t.walls(plan(15), plan(195), 15, 195, white, { kind: RIBBON, bay: 1.85, floor: 3.91, slices: 32, roof: null });
  if (t.detail) for (let i = 0; i <= 46; i++) t.rail(plan(15 + (i * 180) / 46), 15 + (i * 180) / 46, 0.38, white);
  // Vertical elevator and stair shafts emerge from opposite sloping faces.
  for (const sign of [-1, 1]) {
    const x = sign * 10.1;
    t.block(11.2, 10, 118, 210, white, x, 0, { slices: 1 });
    t.walls(rect(11.2, 10, x), rect(1.1, 10, sign * 5.05), 210, 216, white, { roof: white, slices: 2 });
    for (const z of [-3, 0, 3]) t.block(0.2, 1, 130, 205, 0xb2b3aa, sign * 15.76, z);
    if (t.detail) for (let y = 132; y < 206; y += 4) t.block(0.25, 4, y, y + 0.29, 0x898f91, sign * 15.78);
  }
  t.walls(plan(195), rect(0.88, 0.88), 195, 259, 0xe9e9e3, { kind: METAL, glow: 0.42, slices: 14 });
  for (let y = 195; y < 258; y += t.detail ? 1.26 : 4) t.rail(plan(y), y, 0.24, 0x92a1ac, 0.19);
  t.round(0.71, 0.65, 259, 260, white, 0, 0, { glow: 2, slices: 1 });
}

function coit(t) {
  const stone = 0xe9dfca;
  t.round(11.1, 11.1, -6, 6.8, stone, 0, 0, { n: 24, slices: 1 });
  for (const [x, z] of circle(11, 12)) {
    t.beam([x, 1.1, z], [x, 4.85, z], 0.98, charcoal);
    t.beam([x, 4.85, z], [x, 5.2, z], 1.28, white);
  }
  t.round(11.5, 11.5, 6.8, 7.4, white, 0, 0, { slices: 1 });
  t.round(5.85, 4.72, 7.4, 48, stone, 0, 0, { slices: 6, glow: 0.2 });
  for (const p of circle(1, 24)) {
    t.beam(
      point(
        p.map((v) => v * 5.8),
        7,
      ),
      point(
        p.map((v) => v * 4.72),
        48,
      ),
      0.59,
      white,
      0.22,
    );
    if (t.detail)
      t.beam(
        point(
          p.map((v) => v * 11.1),
          0.7,
        ),
        point(
          p.map((v) => v * 11.1),
          5.8,
        ),
        0.85,
        stone,
      );
  }
  t.round(5.15, 5.95, 48, 51, stone, 0, 0, { slices: 1 });
  t.round(6, 6, 51, 53, stone, 0, 0, { slices: 1 });
  t.round(2.4, 2.4, 53, 56, 0x9e9885, 0, 0, { slices: 1 });
  if (t.detail) for (const [x, z] of circle(5, 24)) t.round(0.13, 0.13, 53, 54.4, charcoal, x, z, { n: 6 });
  t.rail(circle(5, 24), 54.4, 0.14, charcoal);
  const ring = circle(5.45, 12);
  for (const [x, z] of ring) {
    t.round(0.7, 0.7, 53, 62, stone, x, z, { n: 8, slices: 1, glow: 0.37 });
    if (t.detail) t.round(0.84, 0.84, 59, 59.5, white, x, z, { n: 8 });
  }
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const arch = (f) => point(mix(p, q, f), 59 + 2.15 * Math.sin(Math.PI * f));
    const steps = t.detail ? 8 : 3;
    for (let j = 0; j < steps; j++) {
      const left = arch(j / steps),
        right = arch((j + 1) / steps);
      t.beam(left, right, 0.58, stone, 0.5);
      t.face([left, right, [right[0], 62, right[2]], [left[0], 62, left[2]]], stone, 0, 0.35);
    }
  });
  for (const y of [52.7, 62, 63.4]) t.rail(ring, y, 1.2, white, 0.38);
  t.rail(ring, 62.7, 1.08, stone, 0.27);
}

function fremont(t) {
  const section = (y) => rect(39 - 0.061 * y, 35 - 0.04 * y, 0.012 * y);
  const heights = [0, 66, 123, 174, 232];
  for (let i = 1; i < heights.length; i++) {
    const low = heights[i - 1],
      high = heights[i];
    const a = section(low),
      b = section(high);
    t.walls(a, b, low || -5, high, 0x3d697b, { kind: GLASS, bay: 1.53, slices: 5 });
    t.rail(b, high, 1.38, steel, 0.2);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      t.beam(point(a[j], low), point(b[j], high), 1.65, steel);
      t.beam(point(a[j], low), point(b[k], high), 1.12, steel);
      t.beam(point(a[k], low), point(b[j], high), 1.12, steel);
    }
    if (t.detail) for (let y = low + 3.8; y < high; y += 3.8) t.rail(section(y), y, 0.21, steel);
  }
  const roof = section(232);
  const peak = point(roof[0], 244.4);
  for (const i of [1, 3]) t.face([point(roof[0], 232), point(roof[i], 232), peak], steel, METAL, 0.25);
  t.beam(point(roof[0], 232), peak, 0.78, white, 0.68);
  t.solid(rect(0.8, 0.8, ...roof[0]), 232, 244.4);
  t.block(17, 15, 232, 236, charcoal, 3, 0, { slices: 1 });
  if (t.detail) for (const x of [-2, 3, 8]) {
    t.round(2, 2, 236, 236.42, steel, x, 3);
    t.round(1.7, 1.7, 236.42, 236.5, charcoal, x, 3);
  }
}

function california(t) {
  const granite = 0x885547;
  t.block(74, 34, -5, 10, charcoal, 0, 0, { kind: GLASS, slices: 1 });
  const corners = rect(80, 39);
  const outline = [];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4],
      n = i % 2 ? 4 : 9;
    const normal = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ][i];
    for (let k = 0; k < n; k++) {
      const start = mix(p, q, k / n);
      outline.push(
        start,
        mix(p, q, (k + 0.5) / n).map((v, j) => v + normal[j] * 1.32),
      );
      t.beam(point(start, 0), point(start, 224), 1.48, granite);
    }
  });
  for (let i = 0; i < outline.length; i += 2) {
    const bay = [outline[i], outline[i + 1], outline[(i + 2) % outline.length]];
    t.face(bay.map((p) => point(p, 221)).reverse(), granite);
    t.face(
      bay.map((p) => point(p, 10)),
      granite,
    );
  }
  t.walls(outline, outline, 10, 221, granite, { kind: BRONZE, bay: 1.58, floor: 4.04, roof: null, slices: 1 });
  t.block(80, 39, 221, 224, granite, 0, 0, { slices: 1 });
  t.block(61, 31, 224, 226, granite, 0, 0, { slices: 1, roof: charcoal });
  t.rail(outline, 221, 0.68, granite, 0.5);
  if (t.detail) for (let y = 14; y < 221; y += 4.05) t.rail(outline, y, 0.32, granite);
}

function sutro(t) {
  const red = 0xce392a;
  const heights = [0, 36, 72, 109, 146, 182, 220, 232];
  const radii = [31, 26, 21, 17, 15, 18, 23, 24];
  const nodes = radii.map((r) => circle(r, 3));
  for (let i = 1; i < nodes.length; i++) {
    const color = i % 2 ? red : white;
    const a = nodes[i - 1],
      b = nodes[i],
      y = heights[i - 1],
      top = heights[i];
    t.rail(b, top, 2.35, color);
    if (t.detail) t.rail(b, top - 2, 0.73, color);
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3;
      t.beam(point(a[j], y), point(b[j], top), 3.46, color);
      t.beam(point(a[j], y), point(b[k], top), 0.72, color);
      t.beam(point(a[k], y), point(b[j], top), 0.72, color);
      t.walls(rect(3, 3, ...a[j]), rect(3, 3, ...b[j]), y, top, color, { slices: 5 });
      if (t.detail)
        for (let m = 1; m < 8; m++) {
          const p = mix(a[j], b[j], m / 8);
          t.round(2.7, 2.7, y + ((top - y) * m) / 8, y + ((top - y) * m) / 8 + 0.38, color, ...p, { n: 8 });
        }
    }
  }
  for (const [x, z] of nodes.at(-1)) {
    for (let j = 0; j < 7; j++) {
      const y = 232 + 9.4 * j;
      t.round(1.8 - 0.2 * j, 1.6 - 0.2 * j, y, y + 9.4, j % 2 ? white : red, x, z, { n: 10, slices: 1 });
      if (t.detail)
        for (let i = 1; i <= 4; i++) t.round(2 - 0.2 * j, 2 - 0.2 * j, y + 2 * i, y + 2 * i + 0.24, steel, x, z, { n: 10 });
    }
  }
}

export const BAY_TOWERS = [
  ["Salesforce Tower", 37.789775, -122.396914, 0.79, 326, salesforce],
  ["Transamerica Pyramid", 37.795166, -122.402786, 0.158, 260, transamerica],
  ["Coit Tower", 37.802377, -122.405834, 0, 64, coit],
  ["181 Fremont Tower", 37.789766, -122.395351, 0.79, 244.4, fremont],
  ["555 California Street", 37.792116, -122.403714, 0.158, 226, california],
  ["Sutro Tower", 37.7552, -122.4528, 0.4, 297.8, sutro],
];
