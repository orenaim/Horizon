import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BuildingTextures, buildStructure } from "./airport-buildings.js";
import { landmarkToWorld } from "./landmarks.js";

/**
 * San Francisco Bay's set pieces, built from a small baked file (OpenStreetMap
 * footprints and bridge lines, `scripts/build-bay-scenery.mjs`) and a handful
 * of procedural models: the Golden Gate Bridge, the Bay Bridge, Alcatraz, a
 * Financial District skyline and the towers people look for from the air.
 *
 * Everything is a few merged meshes. The skyline is thinned by the Graphics
 * setting, tallest buildings first, so Low keeps the profile and drops the fill.
 * One world unit is ten metres.
 */

export const M = 0.1;
const INTERNATIONAL_ORANGE = 0xc2392b;
const BRIDGE_GREY = 0xd6d9dc;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function tint(geometry, color) {
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function merge(list) {
  const valid = list.filter(Boolean);
  if (!valid.length) return null;
  const merged = mergeGeometries(valid, false);
  valid.forEach((geometry) => geometry.dispose());
  return merged;
}

/** A plain-coloured, merge-ready part: attributes are always position, normal, uv, color. */
export function solid(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")),
    new THREE.Vector3(sx, sy, sz),
  );
  const out = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  out.applyMatrix4(matrix);
  if (!out.attributes.uv) out.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  return tint(out, new THREE.Color(color));
}

/** A beam along a polyline: `width` across, `depth` thick, the top surface at `top(i)`. */
export function ribbon(points, width, depth, top, color) {
  const positions = [];
  const indices = [];
  const half = width / 2;
  const sides = [];
  for (let i = 0; i < points.length; i += 1) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    const length = Math.hypot(dx, dz) || 1;
    dx /= length;
    dz /= length;
    const nx = -dz * half;
    const nz = dx * half;
    const y = top(i);
    const p = points[i];
    // Left top, right top, right bottom, left bottom.
    positions.push(p[0] + nx, y, p[1] + nz, p[0] - nx, y, p[1] - nz, p[0] - nx, y - depth, p[1] - nz, p[0] + nx, y - depth, p[1] + nz);
    sides.push(i * 4);
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Top, bottom and both sides.
    indices.push(a, b, b + 1, a, b + 1, a + 1);
    indices.push(a + 3, a + 2, b + 2, a + 3, b + 2, b + 3);
    indices.push(a, a + 3, b + 3, a, b + 3, b);
    indices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return solid(geometry, color);
}

export function polylineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return total;
}

/** Resamples a polyline to roughly `step` units apart, returning points and arc length. */
export function resample(points, step) {
  const total = polylineLength(points);
  const count = Math.max(2, Math.ceil(total / step));
  const out = [];
  let seg = 0;
  let before = 0;
  for (let i = 0; i <= count; i += 1) {
    const target = (i / count) * total;
    while (seg < points.length - 2 && before + Math.hypot(points[seg + 1][0] - points[seg][0], points[seg + 1][1] - points[seg][1]) < target) {
      before += Math.hypot(points[seg + 1][0] - points[seg][0], points[seg + 1][1] - points[seg][1]);
      seg += 1;
    }
    const a = points[seg];
    const b = points[seg + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = Math.min(1, Math.max(0, (target - before) / len));
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { points: out, total };
}

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A tower for a suspension bridge: two tapered legs, portal struts and a cap. */
export function bridgeTower({ x, z, yaw, base, top, span, leg, depth, color, struts = 4, solids = null }) {
  const parts = [];
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const height = top - base;
  for (const side of [-1, 1]) {
    parts.push(
      solid(new THREE.BoxGeometry(1, 1, 1), color, x + rx * side * span, base + height / 2, z + rz * side * span, 0, yaw, 0, leg, height, depth),
    );
  }
  for (let i = 0; i < struts; i += 1) {
    const y = base + height * (0.52 + (i / Math.max(1, struts - 1)) * 0.46);
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), color, x, y, z, 0, yaw, 0, span * 2, leg * 0.7, depth * 0.8));
  }
  parts.push(solid(new THREE.BoxGeometry(1, 1, 1), color, x, top + leg * 0.15, z, 0, yaw, 0, span * 2 + leg, leg * 0.4, depth));
  if (solids) {
    // The same boxes, as things to fly into: the two legs and each cross-strut.
    for (const side of [-1, 1]) {
      solids.addBox("scenery", { x: x + rx * side * span, z: z + rz * side * span, yaw, hw: leg / 2, hd: depth / 2, base, top });
    }
    for (let i = 0; i < struts; i += 1) {
      const y = base + height * (0.52 + (i / Math.max(1, struts - 1)) * 0.46);
      solids.addBox("scenery", { x, z, yaw, hw: span + leg / 2, hd: depth * 0.4, base: y - leg * 0.35, top: y + leg * 0.35 });
    }
    solids.addBox("scenery", { x, z, yaw, hw: span + leg, hd: depth / 2, base: top, top: top + leg * 0.35 });
  }
  return parts;
}

/** A cable between points on a parabola sagging to `sag` below the straight line. */
export function cableCurve(from, to, sag, samples = 24) {
  const points = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const hang = 4 * t * (1 - t) * sag;
    points.push(new THREE.Vector3(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - hang, from.z + (to.z - from.z) * t));
  }
  return points;
}

export function tube(points, radius, color) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, Math.max(8, points.length), radius, 4, false);
  return solid(geometry, color);
}

// ---------------------------------------------------------------------------
// The scenery
// ---------------------------------------------------------------------------

export class BayScenery {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = "bay-scenery";
    world.scene.add(this.group);
    this.textures = null;
    this.data = null;
    this.skyline = null;
    this.detail = 1;
    this.lampMaterial = null;
    this.lamps = null;
    this.token = 0;
  }

  clear() {
    this.token += 1;
    this.disposeGroup();
    this.data = null;
  }

  disposeGroup() {
    this.world.solids?.removeGroup("scenery");
    this.world.solids?.removeGroup("skyline");
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.geometry?.dispose?.();
      const material = child.material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material?.dispose?.();
    }
    this.skyline = null;
    this.lamps = null;
  }

  /** Called once the area's terrain is in place. */
  async build(region, metadata, url) {
    const token = (this.token += 1);
    let data = null;
    try {
      const response = await fetch(url);
      if (response.ok) data = await response.json();
    } catch {
      data = null;
    }
    if (token !== this.token) return;
    this.data = data ?? { bridges: [], alcatraz: [], downtown: [] };
    this.metadata = metadata;
    this.disposeGroup();
    this.textures ??= new BuildingTextures();

    const lamps = [];
    this.goldenGate(lamps);
    this.bayBridge(lamps);
    this.alcatraz();
    this.landmarkTowers(lamps);
    this.buildSkyline();
    this.buildLamps(lamps);
  }

  ground(x, z) {
    return Math.max(this.world.getTerrainHeight(x, z), 0);
  }

  at(lat, lon) {
    const { x, z } = landmarkToWorld(this.metadata, { lat, lon });
    return [x, z];
  }

  mesh(geometry, material, name, shadow = true) {
    if (!geometry) return null;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  steel(color = INTERNATIONAL_ORANGE) {
    return new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.55, metalness: 0.35, name: String(color) });
  }

  // -- Golden Gate ------------------------------------------------------------

  goldenGate(lamps) {
    const ways = this.data.bridges.filter((bridge) => bridge.name.startsWith("Golden Gate Bridge") && bridge.highway?.startsWith("motorway"));
    let points = ways.flatMap((way) => way.path);
    // Fall back to the published endpoints if the baked data is missing.
    if (points.length < 4) points = [this.at(37.8118, -122.4762), this.at(37.8324, -122.4795)];
    const south = points.reduce((best, p) => (p[1] > best[1] ? p : best));
    const north = points.reduce((best, p) => (p[1] < best[1] ? p : best));
    const length = Math.hypot(north[0] - south[0], north[1] - south[1]);
    const dir = [(north[0] - south[0]) / length, (north[1] - south[1]) / length];
    const at = (metres) => [south[0] + dir[0] * metres * M, south[1] + dir[1] * metres * M];
    const yaw = Math.atan2(-dir[0], -dir[1]);
    const total = length / M;
    // 2,737 m overall: a viaduct, a 343 m side span, the 1,280 m main span, and the same again.
    const approach = Math.max(200, (total - 1280 - 686) / 2);
    const towerSouth = approach + 343;
    const towerNorth = towerSouth + 1280;
    const deckTop = 67 * M;
    const towerTop = 227 * M;
    const parts = [];

    // Deck: at 67 m across the spans, easing down onto the shore at each end.
    const track = resample([south, north], 1.6);
    const metresAlong = (i) => (i / (track.points.length - 1)) * total;
    const deckHeight = (i) => {
      const d = metresAlong(i);
      const [x, z] = track.points[i];
      const ramp = Math.min(smooth(approach * 0.15, towerSouth - 343, d), smooth(total - approach * 0.15, towerNorth + 343, d));
      return Math.max(this.ground(x, z) + 0.5, deckTop * ramp + (this.ground(x, z) + 0.5) * (1 - ramp));
    };
    parts.push(ribbon(track.points, 2.8, 0.45, deckHeight, INTERNATIONAL_ORANGE));
    // Stiffening truss under the deck.
    parts.push(ribbon(track.points, 2.2, 0.35, (i) => deckHeight(i) - 0.45, INTERNATIONAL_ORANGE));

    // Towers, with their legs 13 m either side of the axis.
    const towers = [towerSouth, towerNorth].map((metres) => {
      const [x, z] = at(metres);
      parts.push(...bridgeTower({ x, z, yaw, base: -0.3, top: towerTop, span: 1.35, leg: 0.5, depth: 0.55, color: INTERNATIONAL_ORANGE, struts: 5, solids: this.world.solids }));
      return { x, z };
    });

    // Main cables: tower top to tower top, sagging to just above mid-span deck, and the side spans.
    const side = [-1, 1];
    const right = [-dir[1], dir[0]];
    const hang = [];
    for (const s of side) {
      const offset = [right[0] * s * 1.35, right[1] * s * 1.35];
      const top = (tower) => new THREE.Vector3(tower.x + offset[0], towerTop, tower.z + offset[1]);
      const south0 = top(towers[0]);
      const north0 = top(towers[1]);
      const mainSag = towerTop - deckTop - 0.55;
      const main = cableCurve(south0, north0, mainSag, 40);
      parts.push(tube(main, 0.12, INTERNATIONAL_ORANGE));
      const endAt = (metres) => {
        const [x, z] = at(metres);
        return new THREE.Vector3(x + offset[0], deckTop + 0.3, z + offset[1]);
      };
      parts.push(tube(cableCurve(south0, endAt(towerSouth - 343), 0.9, 16), 0.12, INTERNATIONAL_ORANGE));
      parts.push(tube(cableCurve(north0, endAt(towerNorth + 343), 0.9, 16), 0.12, INTERNATIONAL_ORANGE));
      // Suspenders every 30 m of the main span.
      for (let k = 1; k < 42; k += 1) {
        const t = k / 42;
        const index = Math.round(t * 40);
        const cablePoint = main[index];
        const y0 = deckHeight(Math.min(track.points.length - 1, Math.round(((towerSouth + t * 1280) / total) * (track.points.length - 1))));
        hang.push(cablePoint.x, cablePoint.y, cablePoint.z, cablePoint.x, y0 + 0.1, cablePoint.z);
      }
    }
    const material = this.steel();
    this.mesh(merge(parts), material, "golden-gate", true);
    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.Float32BufferAttribute(hang, 3));
    const suspenders = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: INTERNATIONAL_ORANGE }));
    suspenders.name = "golden-gate-suspenders";
    suspenders.frustumCulled = false;
    this.group.add(suspenders);

    // Lights: red beacons on the tower tops and a string of deck lamps.
    for (const tower of towers) {
      for (const s of side) lamps.push([tower.x + right[0] * s * 1.35, towerTop + 0.45, tower.z + right[1] * s * 1.35, 1, 0.1, 0.1, "beacon"]);
    }
    for (let i = 0; i < track.points.length; i += 5) {
      const [x, z] = track.points[i];
      for (const s of side) lamps.push([x + right[0] * s * 1.45, deckHeight(i) + 0.25, z + right[1] * s * 1.45, 1, 0.82, 0.5, "lamp"]);
    }
  }

  // -- Bay Bridge -------------------------------------------------------------

  bayBridge(lamps) {
    const bridges = this.data.bridges;
    const named = (name) => bridges.filter((bridge) => bridge.name === name && bridge.highway === "motorway");
    const longest = (list) => list.sort((a, b) => polylineLength(b.path) - polylineLength(a.path))[0]?.path;
    const trail = bridges.find((bridge) => bridge.name.includes("Bay Bridge Trail"))?.path;
    const eisenhower = named("Dwight D. Eisenhower Highway").filter((bridge) => polylineLength(bridge.path) > 280);
    // West span (the double suspension bridge) runs from the city to Yerba Buena Island.
    const west = eisenhower.find((bridge) => {
      const [a, b] = [bridge.path[0], bridge.path.at(-1)];
      return Math.min(a[0], b[0]) < -1200;
    })?.path ?? [this.at(37.7886, -122.3915), this.at(37.8127, -122.364)];
    const east = trail ?? longest(eisenhower.filter((bridge) => bridge.path !== west)) ?? [this.at(37.8185, -122.356), this.at(37.8265, -122.33)];
    const parts = [];
    const material = this.steel(BRIDGE_GREY);

    // West: the western end is the city; heights follow the span, 58 m over the water.
    const westPath = resample(west[0][0] < west.at(-1)[0] ? west : [...west].reverse(), 1.6);
    const westTotal = westPath.total;
    // Order the path from the city (lowest x) to the island.
    const deckWest = (i) => {
      const t = i / (westPath.points.length - 1);
      const [x, z] = westPath.points[i];
      const lift = smooth(0.02, 0.2, t) * (1 - smooth(0.9, 1, t));
      return Math.max(this.ground(x, z) + 0.5, 58 * M * lift + (this.ground(x, z) + 0.5) * (1 - lift));
    };
    parts.push(ribbon(westPath.points, 3.6, 0.7, deckWest, BRIDGE_GREY));
    const westDir = (() => {
      const a = westPath.points[0];
      const b = westPath.points.at(-1);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    })();
    const westYaw = Math.atan2(-westDir[0], -westDir[1]);
    const westTowerTop = 152 * M;
    const westTowers = [0.28, 0.72].map((t) => {
      const [x, z] = westPath.points[Math.round(t * (westPath.points.length - 1))];
      parts.push(...bridgeTower({ x, z, yaw: westYaw, base: -0.3, top: westTowerTop, span: 0.95, leg: 0.55, depth: 0.5, color: BRIDGE_GREY, struts: 3, solids: this.world.solids }));
      return { x, z, t };
    });
    // The central anchorage between the two suspension spans.
    const [mx, mz] = westPath.points[Math.round(0.5 * (westPath.points.length - 1))];
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), BRIDGE_GREY, mx, 3.2, mz, 0, westYaw, 0, 1.8, 6.4, 1.4));
    const westRight = [-westDir[1], westDir[0]];
    for (const s of [-1, 1]) {
      const off = [westRight[0] * s * 0.95, westRight[1] * s * 0.95];
      const topAt = (tower) => new THREE.Vector3(tower.x + off[0], westTowerTop, tower.z + off[1]);
      const anchor = new THREE.Vector3(mx + off[0], 5, mz + off[1]);
      parts.push(tube(cableCurve(topAt(westTowers[0]), anchor, 6.5, 24), 0.1, BRIDGE_GREY));
      parts.push(tube(cableCurve(anchor, topAt(westTowers[1]), 6.5, 24), 0.1, BRIDGE_GREY));
      const first = westPath.points[Math.round(0.05 * (westPath.points.length - 1))];
      const last = westPath.points[Math.round(0.95 * (westPath.points.length - 1))];
      parts.push(tube(cableCurve(topAt(westTowers[0]), new THREE.Vector3(first[0] + off[0], deckWest(Math.round(0.05 * (westPath.points.length - 1))) + 0.2, first[1] + off[1]), 1.5, 14), 0.1, BRIDGE_GREY));
      parts.push(tube(cableCurve(topAt(westTowers[1]), new THREE.Vector3(last[0] + off[0], deckWest(Math.round(0.95 * (westPath.points.length - 1))) + 0.2, last[1] + off[1]), 1.5, 14), 0.1, BRIDGE_GREY));
    }
    for (const tower of westTowers) lamps.push([tower.x, westTowerTop + 0.45, tower.z, 1, 0.1, 0.1, "beacon"]);

    // East span: the island end is high and the Oakland end low; a single white tower carries the cable.
    const eastPath = resample(east[0][0] < east.at(-1)[0] ? east : [...east].reverse(), 1.6);
    const deckEast = (i) => {
      const t = i / (eastPath.points.length - 1);
      const [x, z] = eastPath.points[i];
      const want = (58 - 38 * smooth(0.12, 0.6, t)) * M;
      return Math.max(this.ground(x, z) + 0.5, want);
    };
    parts.push(ribbon(eastPath.points, 3.6, 0.7, deckEast, BRIDGE_GREY));
    const eastTowerIndex = Math.round(0.1 * (eastPath.points.length - 1));
    const [ex, ez] = eastPath.points[eastTowerIndex];
    const next = eastPath.points[Math.min(eastPath.points.length - 1, eastTowerIndex + 2)];
    const eastYaw = Math.atan2(-(next[0] - ex), -(next[1] - ez));
    const eastTop = 160 * M;
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), 0xe8eaec, ex, eastTop / 2, ez, 0, eastYaw, 0, 0.5, eastTop, 0.5));
    lamps.push([ex, eastTop + 0.4, ez, 1, 0.1, 0.1, "beacon"]);
    const cableTop = new THREE.Vector3(ex, eastTop - 0.4, ez);
    const sa = eastPath.points[Math.max(0, eastTowerIndex - 4)];
    const sb = eastPath.points[Math.min(eastPath.points.length - 1, eastTowerIndex + 9)];
    parts.push(tube(cableCurve(cableTop, new THREE.Vector3(sb[0], deckEast(Math.min(eastPath.points.length - 1, eastTowerIndex + 9)) + 0.2, sb[1]), 1.2, 16), 0.09, 0xe8eaec));
    parts.push(tube(cableCurve(cableTop, new THREE.Vector3(sa[0], deckEast(Math.max(0, eastTowerIndex - 4)) + 0.2, sa[1]), 0.5, 10), 0.09, 0xe8eaec));
    // Deck lamps along both spans.
    for (const [path, deck] of [[westPath, deckWest], [eastPath, deckEast]]) {
      for (let i = 0; i < path.points.length; i += 6) lamps.push([path.points[i][0], deck(i) + 0.25, path.points[i][1], 1, 0.82, 0.5, "lamp"]);
    }
    this.mesh(merge(parts), material, "bay-bridge", true);
    void westTotal;
  }

  // -- Alcatraz ---------------------------------------------------------------

  alcatraz() {
    const buildings = this.data.alcatraz?.length ? this.data.alcatraz : this.fallbackAlcatraz();
    const walls = [];
    const roofs = [];
    for (const raw of buildings) {
      const ring = raw.polygon;
      const base = Math.max(...ring.map(([x, z]) => this.ground(x, z))) - 0.2;
      const structure = buildStructure({ ...raw, kind: "building" }, base);
      if (!structure) continue;
      walls.push(tint(structure.walls, new THREE.Color(0xd5cfc2)));
      for (const piece of [structure.roof, structure.parapet]) if (piece) roofs.push(tint(piece, new THREE.Color(0x9c9a92)));
    }
    this.addBuildings(walls, roofs, "alcatraz");
    // The lighthouse, on the high ground.
    const [lx, lz] = this.at(37.8268, -122.4232);
    const top = this.ground(lx, lz);
    const tower = merge([
      solid(new THREE.CylinderGeometry(0.5, 0.7, 2.2, 8), 0xe9e4d8, lx, top + 1.1, lz),
      solid(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 8), 0x3a3d40, lx, top + 2.35, lz),
    ]);
    this.mesh(tower, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), "alcatraz-light", false);
  }

  fallbackAlcatraz() {
    // The cell house, the main building on the island, and its neighbours.
    const rect = (lat, lon, width, depth, heightM, angle = 335) => {
      const [x, z] = this.at(lat, lon);
      const a = (angle * Math.PI) / 180;
      const ux = Math.sin(a);
      const uz = -Math.cos(a);
      const vx = -uz;
      const vz = ux;
      const w = (width * M) / 2;
      const d = (depth * M) / 2;
      return {
        heightM,
        polygon: [
          [x - ux * w - vx * d, z - uz * w - vz * d],
          [x + ux * w - vx * d, z + uz * w - vz * d],
          [x + ux * w + vx * d, z + uz * w + vz * d],
          [x - ux * w + vx * d, z - uz * w + vz * d],
        ],
      };
    };
    return [rect(37.8269, -122.4227, 130, 30, 14), rect(37.8272, -122.4234, 45, 20, 10), rect(37.8262, -122.4222, 40, 25, 8)];
  }

  // -- Downtown ---------------------------------------------------------------

  addBuildings(walls, roofs, name, kind = "building") {
    const wallMesh = this.mesh(
      merge(walls),
      new THREE.MeshStandardMaterial({ map: this.textures.facade(kind), vertexColors: true, roughness: 0.86, metalness: 0.04 }),
      `${name}-walls`,
    );
    const roofMesh = this.mesh(
      merge(roofs),
      new THREE.MeshStandardMaterial({ map: this.textures.roof("flat"), vertexColors: true, roughness: 0.95 }),
      `${name}-roofs`,
    );
    return [wallMesh, roofMesh];
  }

  buildSkyline() {
    for (const mesh of this.skyline ?? []) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.skyline = null;
    this.world.solids?.removeGroup("skyline");
    const list = this.data?.downtown ?? [];
    if (!list.length) return;
    const count = Math.max(80, Math.ceil(list.length * this.detail));
    const tall = [];
    const low = [];
    const tallRoofs = [];
    const lowRoofs = [];
    for (const raw of list.slice(0, count)) {
      // The pyramid is its own model.
      if (raw.name?.includes("Transamerica")) continue;
      const base = Math.max(...raw.polygon.map(([x, z]) => this.ground(x, z))) - 0.3;
      const structure = buildStructure({ ...raw, kind: raw.heightM > 60 ? "tower" : "building" }, base);
      if (!structure) continue;
      // The same block, as something to fly into: a hair inside the walls and under the roof.
      this.world.solids?.addPolygon("skyline", raw.polygon, base, base + raw.heightM * M, { shrink: 0.1, lower: 0.15 });
      const drift = ((raw.polygon[0][0] * 37 + raw.polygon[0][1] * 17) % 1000) / 1000;
      const wall = new THREE.Color(raw.heightM > 90 ? 0xc4d0dc : 0xeee8dc).offsetHSL(0, 0, (drift - 0.5) * 0.12);
      const into = raw.heightM > 60 ? [tall, tallRoofs] : [low, lowRoofs];
      into[0].push(tint(structure.walls, wall));
      for (const piece of [structure.roof, structure.parapet]) if (piece) into[1].push(tint(piece, new THREE.Color(0x8d8f90)));
    }
    this.skyline = [
      ...this.addBuildings(tall, tallRoofs, "skyline-tall", "tower"),
      ...this.addBuildings(low, lowRoofs, "skyline-low"),
    ].filter(Boolean);
  }

  /** Graphics follows `life`: the tallest blocks always stand, the fill thins out. */
  setDetail(life) {
    const detail = Math.max(0.12, life);
    if (detail === this.detail) return;
    this.detail = detail;
    if (this.data?.downtown?.length) this.buildSkyline();
  }

  // -- Towers people look for ---------------------------------------------------

  landmarkTowers(lamps) {
    const parts = [];
    const white = 0xf2efe8;

    // Transamerica Pyramid: 260 m, with two wings.
    const [px, pz] = this.at(37.7952, -122.4028);
    const pb = this.ground(px, pz) - 0.3;
    parts.push(solid(new THREE.ConeGeometry(1, 1, 4, 1), white, px, pb + 13, pz, 0, Math.PI / 4, 0, 3.7, 26, 3.7));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), white, px + 0.55, pb + 13.5, pz - 0.2, 0, 0, 0, 0.5, 20, 0.5));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), white, px - 0.55, pb + 13.5, pz - 0.2, 0, 0, 0, 0.5, 20, 0.5));
    parts.push(solid(new THREE.CylinderGeometry(0.05, 0.1, 5, 6), white, px, pb + 28, pz));
    // The pyramid narrows with height: a wide base, then the slim shaft and wings.
    this.world.solids?.addBox("scenery", { x: px, z: pz, yaw: Math.PI / 4, hw: 1.5, hd: 1.5, base: pb, top: pb + 8 });
    this.world.solids?.addBox("scenery", { x: px, z: pz, yaw: Math.PI / 4, hw: 0.8, hd: 0.8, base: pb + 8, top: pb + 26 });
    lamps.push([px, pb + 30.7, pz, 1, 0.1, 0.1, "beacon"]);

    // Coit Tower: a fluted white column on Telegraph Hill.
    const [cx, cz] = this.at(37.8024, -122.4058);
    const cb = this.ground(cx, cz);
    parts.push(solid(new THREE.CylinderGeometry(0.28, 0.34, 4.5, 10), 0xe3ddd0, cx, cb + 2.25, cz));
    parts.push(solid(new THREE.CylinderGeometry(0.34, 0.28, 0.5, 10), 0xcfc8b8, cx, cb + 4.7, cz));

    // Sutro Tower: three tapered legs, red and white bands, masts on top. 298 m, on a 270 m hill.
    const [sx, sz] = this.at(37.7552, -122.4528);
    const sb = this.ground(sx, sz);
    const legHeight = 18;
    for (let k = 0; k < 3; k += 1) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      const bx = Math.cos(a) * 0.7;
      const bz = Math.sin(a) * 0.7;
      parts.push(solid(new THREE.CylinderGeometry(0.03, 0.06, legHeight, 5), k % 2 ? 0xd9402e : white, sx + bx * 0.5, sb + legHeight / 2, sz + bz * 0.5, Math.sin(a) * 0.04, 0, -Math.cos(a) * 0.04));
    }
    parts.push(solid(new THREE.BoxGeometry(0.5, 0.22, 0.5), white, sx, sb + 18.2, sz));
    parts.push(solid(new THREE.CylinderGeometry(0.02, 0.04, 8, 5), 0xd9402e, sx, sb + 22, sz));
    lamps.push([sx, sb + 26.4, sz, 1, 0.1, 0.1, "beacon"]);

    this.mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), "bay-towers");
  }

  // -- Lights -----------------------------------------------------------------

  buildLamps(lamps) {
    if (!lamps.length) return;
    const positions = new Float32Array(lamps.length * 3);
    const colors = new Float32Array(lamps.length * 3);
    lamps.forEach((lamp, i) => {
      positions.set(lamp.slice(0, 3), i * 3);
      colors.set(lamp.slice(3, 6), i * 3);
    });
    this.lampKinds = lamps.map((lamp) => lamp[6]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.baseColors = Float32Array.from(colors);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.3, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
    this.lampMaterial = new THREE.PointsMaterial({
      size: 6,
      sizeAttenuation: false,
      vertexColors: true,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.lamps = new THREE.Points(geometry, this.lampMaterial);
    this.lamps.frustumCulled = false;
    this.lamps.renderOrder = 4;
    this.lamps.visible = false;
    this.group.add(this.lamps);
  }

  /** Night: deck lamps and slow-blinking red beacons, hidden by day. */
  update(time) {
    if (!this.lamps) return;
    const night = this.world.nightLevel ?? 0;
    this.lamps.visible = night > 0.04;
    if (!this.lamps.visible) return;
    this.lampMaterial.opacity = Math.min(1, night * 1.2);
    const colors = this.lamps.geometry.attributes.color;
    const blink = Math.floor(time * 0.8) % 2 === 0 ? 1 : 0.2;
    for (let i = 0; i < this.lampKinds.length; i += 1) {
      if (this.lampKinds[i] !== "beacon") continue;
      colors.setXYZ(i, this.baseColors[i * 3] * blink, this.baseColors[i * 3 + 1] * blink, this.baseColors[i * 3 + 2] * blink);
    }
    colors.needsUpdate = true;
  }
}
