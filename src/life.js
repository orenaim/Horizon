import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * A living world: scripted traffic that makes the scenery feel shared.
 *
 * Everything here is decoration on rails. Nothing collides, nothing steers, and
 * nothing is simulated beyond a position per frame. Each kind of thing is one
 * InstancedMesh (a draw call), rewritten every frame from a handful of entities,
 * so the whole layer costs a few microseconds and stays flat as density rises.
 *
 *  - Airliners cruise on straight airways far above and well to the side, with
 *    a faint contrail.
 *  - Light aircraft circle each airfield's pattern, offset beside the runway.
 *  - Arrivals and departures use the real runways, now and then.
 *  - Helicopters lift off from the hospital pads, circle and come back.
 *  - Boats and ferries wander the water with a wake; birds skim it and scatter.
 *  - Service vehicles run along the taxiways.
 *
 * Traffic keeps clear of the player two ways: events are only started when
 * their path is well away from the aircraft, and anything that still comes
 * close shrinks away rather than passing through. It is hidden by cloud the
 * same way the player's view is, and lit at night with navigation lights.
 *
 * Density follows Graphics quality (`life`: High 1, Medium 0.5, Low 0.1).
 */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
/** One metre in world units. */
const M = 0.1;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Yaw that turns the models' forward axis (-Z) toward (dx, dz). */
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);

// ---------------------------------------------------------------------------
// Models. Forward is -Z, one unit is ten metres, built from a few primitives.
// ---------------------------------------------------------------------------

function part(geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  const out = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  out.deleteAttribute("uv");
  return out.applyMatrix4(matrix);
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (top, bottom, length, sides = 8) => new THREE.CylinderGeometry(top, bottom, length, sides);
const ball = () => new THREE.SphereGeometry(1, 8, 6);
const HALF_PI = Math.PI / 2;

function airlinerGeometry() {
  return mergeGeometries([
    part(tube(0.16, 0.34, 6.4), 0, 0, 0, HALF_PI),
    part(box(2.9, 0.05, 1.1), 1.5, -0.1, 0.5, 0, -0.5),
    part(box(2.9, 0.05, 1.1), -1.5, -0.1, 0.5, 0, 0.5),
    part(tube(0.17, 0.17, 0.8), 1.2, -0.3, 0, HALF_PI),
    part(tube(0.17, 0.17, 0.8), -1.2, -0.3, 0, HALF_PI),
    part(box(0.06, 1.1, 0.9), 0, 0.6, 2.7),
    part(box(1.1, 0.04, 0.55), 0.55, 0.1, 2.9, 0, -0.4),
    part(box(1.1, 0.04, 0.55), -0.55, 0.1, 2.9, 0, 0.4),
  ]);
}

function lightPlaneGeometry() {
  return mergeGeometries([
    part(tube(0.04, 0.09, 0.82, 6), 0, 0, 0, HALF_PI),
    part(box(1.1, 0.02, 0.17), 0, 0.1, -0.05),
    part(box(0.015, 0.17, 0.14), 0, 0.12, 0.36),
    part(box(0.38, 0.015, 0.1), 0, 0.04, 0.37),
    part(box(0.02, 0.1, 0.02), 0.12, 0.05, -0.05, 0, 0, 0.5),
    part(box(0.02, 0.1, 0.02), -0.12, 0.05, -0.05, 0, 0, -0.5),
  ]);
}

function helicopterGeometry() {
  return mergeGeometries([
    part(ball(), 0, 0.12, 0, 0, 0, 0, 0.1, 0.11, 0.2),
    part(tube(0.012, 0.035, 0.7), 0, 0.14, 0.5, HALF_PI),
    part(box(0.01, 0.13, 0.09), 0, 0.2, 0.84),
    part(box(0.02, 0.02, 0.4), 0.09, 0.0, -0.02),
    part(box(0.02, 0.02, 0.4), -0.09, 0.0, -0.02),
    part(box(0.02, 0.1, 0.02), 0.07, 0.06, -0.02),
    part(box(0.02, 0.1, 0.02), -0.07, 0.06, -0.02),
    part(tube(0.015, 0.015, 0.1), 0, 0.26, 0),
  ]);
}

/** A hull with a pointed bow (-Z); the cabin sits aft of the middle. */
function hullGeometry(width, height, length, cabin) {
  const hull = new THREE.BoxGeometry(width, height, length, 1, 1, 4).toNonIndexed();
  const at = hull.attributes.position;
  for (let i = 0; i < at.count; i += 1) {
    const z = at.getZ(i);
    const bow = Math.max(0, (-z - length * 0.15) / (length * 0.35));
    at.setX(i, at.getX(i) * (1 - bow * 0.85));
  }
  hull.deleteAttribute("uv");
  return mergeGeometries([hull, ...cabin]);
}

const boatGeometry = () => hullGeometry(0.28, 0.12, 1, [part(box(0.2, 0.1, 0.3), 0, 0.11, 0.12), part(box(0.01, 0.2, 0.01), 0, 0.2, 0.15)]);

function shipGeometry() {
  const containers = [];
  for (let i = 0; i < 3; i += 1) containers.push(part(box(0.12, 0.07, 0.15), 0, 0.07, -0.22 + i * 0.16));
  return hullGeometry(0.16, 0.07, 1, [part(box(0.13, 0.13, 0.15), 0, 0.1, 0.38), ...containers]);
}

function carGeometry() {
  return mergeGeometries([part(box(0.18, 0.09, 0.42), 0, 0.07, 0), part(box(0.16, 0.07, 0.18), 0, 0.15, -0.08)]);
}

function birdGeometry() {
  // Two swept wings, slightly raised at the tips so a roll reads as a beat.
  const g = new THREE.BufferGeometry();
  const v = [0, 0, -0.5, -1, 0.1, 0.2, 0, 0, 0.1, 0, 0, -0.5, 0, 0, 0.1, 1, 0.1, 0.2];
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function trailGeometry() {
  // Two crossed ribbons from the origin back along +Z, so it reads from any side.
  const g = new THREE.BufferGeometry();
  const v = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1, 0, -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1];
  const uv = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return g;
}

function wakeGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -0.5, 0, 1, 0.5, 0, 1], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0.5, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 2]);
  return g;
}

function texture(width, height, shade) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = Math.max(0, Math.min(1, shade(x / (width - 1), y / (height - 1))));
      const i = (y * width + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
      image.data[i + 3] = Math.round(alpha * 255);
    }
  }
  context.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const trailTexture = () => texture(16, 64, (u, v) => Math.sin(u * Math.PI) * smooth(0, 0.04, v) * (1 - v) * 0.9);
const wakeTexture = () =>
  texture(32, 64, (u, v) => {
    if (v < 0.01) return 0;
    const across = Math.abs(u - 0.5) / (0.5 * v);
    const edge = smooth(1, 0.82, across);
    const arms = smooth(0.5, 0.8, across) * edge;
    return Math.pow(1 - v, 0.8) * (0.18 * edge * (1 - across * 0.4) + 0.85 * arms) * smooth(0, 0.05, v);
  });

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

// ---------------------------------------------------------------------------
// One instanced mesh that is refilled from scratch every frame.
// ---------------------------------------------------------------------------

const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, "YXZ");
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

/** How far each kind of thing can be heard, in world units (10 m). */
const EAR_RANGE = { jet: 1400, prop: 600, heli: 500, boat: 90, ship: 220 };

class Pool {
  constructor(geometry, material, capacity, { colored = false, order = 0 } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.capacity = capacity;
    this.colored = colored;
    this.count = 0;
    if (colored) this.mesh.setColorAt(0, _c.set(0xffffff));
  }

  begin() {
    this.count = 0;
  }

  put(x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx, color = null) {
    if (this.count >= this.capacity || sx <= 0.001) return;
    _e.set(pitch, yaw, roll);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.count, _m);
    if (this.colored && color !== null) this.mesh.setColorAt(this.count, _c.set(color));
    this.count += 1;
  }

  end() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

const HULLS = [0xf2f2ee, 0x2a4d78, 0xb8433a, 0xe8e0c8, 0x3d7a6a];
const LIVERIES = [0xf4f4f2, 0xe6ebf0, 0xf1ece0];
const SHIPS = [0x8a2f2a, 0x2c4660, 0x3b3f44, 0xd8d2c0];

/** Spawn rings, in world units, around the camera. */
const RING = { boat: [50, 420, 650], flock: [40, 600, 900] };

export class Life {
  constructor(world) {
    this.world = world;
    this.density = 1;
    this.group = new THREE.Group();
    this.group.name = "life";
    world.scene.add(this.group);
    this.time = 0;
    this.region = null;
    this.reseedBudget = 0;

    const lit = (extra = {}) => new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05, ...extra });
    const flat = (map, extra = {}) =>
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra });
    this.trailMaterial = flat(trailTexture(), { opacity: 0.55 });
    this.wakeMaterial = flat(wakeTexture(), { opacity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // Foam a boat leaves behind lingers and spreads, added to the water so a
    // fainter colour is a fainter wake.
    this.lingerMaterial = flat(wakeTexture(), { opacity: 0.7, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.wakeLevel = 1;
    const rotor = new THREE.MeshBasicMaterial({ color: 0x20262c, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    const rotorGeometry = new THREE.CircleGeometry(0.5, 14).rotateX(-HALF_PI);

    this.pools = {
      airliner: new Pool(airlinerGeometry(), lit(), 24, { colored: true }),
      plane: new Pool(lightPlaneGeometry(), lit(), 32, { colored: true }),
      heli: new Pool(helicopterGeometry(), lit(), 12, { colored: true }),
      rotor: new Pool(rotorGeometry, rotor, 12, { order: 2 }),
      boat: new Pool(boatGeometry(), lit(), 40, { colored: true }),
      ship: new Pool(shipGeometry(), lit(), 8, { colored: true }),
      car: new Pool(carGeometry(), lit(), 16, { colored: true }),
      bird: new Pool(birdGeometry(), new THREE.MeshLambertMaterial({ color: 0xf1f1ee, side: THREE.DoubleSide }), 140),
      trail: new Pool(trailGeometry(), this.trailMaterial, 24, { order: 3 }),
      wake: new Pool(wakeGeometry(), this.wakeMaterial, 48, { order: 3 }),
      linger: new Pool(wakeGeometry(), this.lingerMaterial, 560, { colored: true, order: 3 }),
    };
    for (const pool of Object.values(this.pools)) this.group.add(pool.mesh);

    // Navigation lights: one Points object, rewritten each frame.
    this.lightCapacity = 360;
    this.lightPositions = new Float32Array(this.lightCapacity * 3);
    this.lightColors = new Float32Array(this.lightCapacity * 3);
    const lights = new THREE.BufferGeometry();
    lights.setAttribute("position", new THREE.BufferAttribute(this.lightPositions, 3).setUsage(THREE.DynamicDrawUsage));
    lights.setAttribute("color", new THREE.BufferAttribute(this.lightColors, 3).setUsage(THREE.DynamicDrawUsage));
    lights.setDrawRange(0, 0);
    this.lightMaterial = new THREE.PointsMaterial({
      size: 6,
      sizeAttenuation: false,
      vertexColors: true,
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.lights = new THREE.Points(lights, this.lightMaterial);
    this.lights.frustumCulled = false;
    this.lights.renderOrder = 4;
    this.group.add(this.lights);
    this.lightCount = 0;

    this.clear();
  }

  /** Graphics: 0 draws no wakes, 0.5 shorter trails, 1 the full fading trails. */
  setWakes(level) {
    this.wakeLevel = level;
    if (level <= 0) for (const boat of this.boats ?? []) boat.trail = null;
  }

  setDensity(density) {
    if (density === this.density) return;
    this.density = density;
    if (this.region) this.populate();
  }

  /** The count for `base` things at the current density; at least one while density is above zero. */
  scaled(base) {
    return this.density > 0 ? Math.ceil(base * this.density) : 0;
  }

  clear() {
    this.airliners = [];
    this.circuits = [];
    this.fields = [];
    this.helis = [];
    this.boats = [];
    this.ships = [];
    this.cars = [];
    this.flocks = [];
    this.anchor = null;
    this.region = null;
    for (const pool of Object.values(this.pools)) {
      pool.begin();
      pool.end();
    }
    this.lights?.geometry.setDrawRange(0, 0);
  }

  /** Called once the area's terrain, airports and pads are in place. */
  build(region, airports = []) {
    this.clear();
    this.region = region;
    this.airports = airports.filter((airport) => airport.runways?.some((runway) => !runway.water));
    this.populate();
  }

  populate() {
    const { world, region } = this;
    this.airliners = [];
    this.circuits = [];
    this.fields = [];
    this.helis = [];
    this.boats = [];
    this.ships = [];
    this.cars = [];
    this.flocks = [];
    const near = world.camera.position;

    // Airliners on airways, with a contrail each.
    for (let i = 0; i < this.scaled(6); i += 1) {
      const craft = { speed: rand(22, 27), alt: rand(800, 1100), color: pick(LIVERIES), s: 0, length: 18000, phase: i };
      this.airway(craft, near, true);
      this.airliners.push(craft);
    }

    // Each airfield: a light aircraft in the pattern, and now and then a movement.
    const fields = this.airports
      .map((airport) => ({ airport, d: Math.hypot(airport.centre[0] - near.x, airport.centre[1] - near.z) }))
      .sort((a, b) => a.d - b.d);
    let circuits = this.scaled(6);
    for (const { airport } of fields) {
      const field = this.field(airport);
      if (!field) continue;
      this.fields.push(field);
      if (circuits > 0) {
        this.circuits.push(this.circuit(field));
        circuits -= 1;
      }
    }

    // Helicopters at the hospital pads.
    const pads = (world.helipads?.pads ?? []).filter((pad) => pad.kind === "hospital" || pad.kind === "heliport");
    for (const pad of pads.slice(0, this.scaled(pads.length))) {
      this.helis.push({ pad, phase: "sit", timer: rand(4, 40), theta: rand(0, TAU), blend: 0, radius: rand(34, 52), alt: rand(22, 34), color: pick([0xf2f2ee, 0xc8372d, 0x2a4d78]) });
    }

    // Vehicles on the aprons.
    let cars = this.scaled(12);
    const roads = this.fields.filter((field) => field.roads.length);
    for (let i = 0; cars > 0 && roads.length && i < 40; i += 1, cars -= 1) {
      const field = roads[i % roads.length];
      this.cars.push(this.car(field));
    }

    // Water: boats wander near the camera, ferries and cargo ships sit off PHNL.
    if (this.hasWater()) {
      for (let i = 0; i < this.scaled(26); i += 1) {
        this.boats.push({ on: false, size: rand(1.1, 2.0), speed: rand(0.35, 1.0), turn: pick([-1, 1]), seed: rand(0, 100), color: pick(HULLS), x: 0, z: 0, y: 0, h: 0 });
      }
      for (let i = 0; i < this.scaled(2); i += 1) {
        this.flocks.push({ on: false, seed: rand(0, 100), birds: Array.from({ length: 12 }, () => ({ ox: rand(-3, 3), oy: rand(-0.4, 0.8), oz: rand(-3, 3), phase: rand(0, TAU), spd: rand(0.6, 1.3) })), x: 0, z: 0, y: 0, h: 0, scatter: -1 });
      }
      const phnl = this.airports.find((airport) => airport.code === "PHNL");
      // New York's cargo ships and tugs work the Upper Bay, off the Battery.
      const battery = region.id === "new-york" ? world.helipads?.pads.find((pad) => pad.name === "Downtown Manhattan Heliport") : null;
      if ((phnl || battery) && region.sea) {
        this.anchor = battery ? { x: battery.x - 60, z: battery.z + 90 } : { x: phnl.centre[0], z: phnl.centre[1] };
        for (let i = 0; i < this.scaled(3); i += 1) {
          this.ships.push({ on: false, size: rand(9, 20), speed: rand(0.5, 1.0), turn: pick([-1, 1]), seed: rand(0, 100), color: pick(SHIPS), x: 0, z: 0, y: 0, h: 0 });
        }
      }
    }
  }

  hasWater() {
    return Boolean(this.region?.sea || this.region?.waterLevelM);
  }

  // -- construction helpers ------------------------------------------------

  field(airport) {
    // The longest runway is the one the traffic uses.
    const runway = airport.runways.filter((entry) => !entry.water).sort((p, q) => q.lengthM - p.lengthM)[0];
    if (!runway) return null;
    const [a, b] = runway.ends.map((end) => ({ x: end.world[0], z: end.world[1], elevation: (end.elevationM ?? airport.elevationM ?? 0) }));
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 30) return null;
    const roads = (airport.taxiways ?? [])
      .map((taxiway) => taxiway.path)
      .filter((path) => path.length >= 3 && Math.hypot(path.at(-1)[0] - path[0][0], path.at(-1)[1] - path[0][1]) > 12)
      .sort((p, q) => q.length - p.length)
      .slice(0, 8);
    return {
      airport,
      code: airport.code,
      centre: { x: airport.centre[0], z: airport.centre[1] },
      ends: [a, b],
      length,
      roads,
      big: runway.lengthM > 2400,
      // A movement every so often; none is started while the player is near its path.
      timer: rand(15, 70),
      event: null,
    };
  }

  circuit(field) {
    const [a, b] = field.ends;
    const dx = (b.x - a.x) / field.length;
    const dz = (b.z - a.z) / field.length;
    const radius = rand(100, 125);
    const side = pick([-1, 1]);
    // The circle sits beside the runway, a little beyond its own radius, so the
    // runway line never crosses it.
    const offset = radius + 28;
    return {
      cx: field.centre.x + -dz * offset * side,
      cz: field.centre.z + dx * offset * side,
      radius,
      theta: rand(0, TAU),
      direction: side,
      speed: rand(3.6, 4.4),
      alt: rand(30, 40),
      ground: Math.max(this.world.getTerrainHeight(field.centre.x, field.centre.z), 0),
      color: pick(LIVERIES),
    };
  }

  car(field) {
    const path = pick(field.roads);
    const lengths = [0];
    for (let i = 1; i < path.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    return { path, lengths, total: lengths.at(-1), s: rand(0, lengths.at(-1)), dir: pick([-1, 1]), speed: rand(0.4, 0.8), pause: 0, color: pick([0xf2c230, 0xf2f2ee, 0xd95a2b]) };
  }

  /** (Re)starts an airliner on a straight track that passes well to one side of the camera. */
  airway(craft, near, anywhere) {
    const angle = rand(0, TAU);
    const offset = rand(2600, 5200);
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    const sign = pick([-1, 1]);
    craft.dx = -nz * sign;
    craft.dz = nx * sign;
    craft.x0 = near.x + nx * offset - craft.dx * craft.length * 0.5;
    craft.z0 = near.z + nz * offset - craft.dz * craft.length * 0.5;
    craft.s = anywhere ? rand(0.1, 0.9) * craft.length : 0;
    craft.alt = rand(800, 1100);
  }

  // -- frame ---------------------------------------------------------------

  /** Where is open water? Returns the surface height, or null for land. */
  waterAt(x, z) {
    return this.world.waterAt?.(x, z) ?? null;
  }

  update(dt) {
    if (!this.region) return;
    const world = this.world;
    this.time += dt;
    this.reseedBudget = 2;
    const camera = world.camera.position;
    const player = world.state.position;
    const ctx = {
      dt,
      t: this.time,
      camera,
      player,
      night: world.nightLevel ?? 0,
      seen: this.cover(player.y),
    };
    // Things pass or shrink rather than touch the aircraft.
    ctx.clear = (x, y, z, near) => smooth(near, near * 1.7, Math.hypot(x - player.x, y - player.y, z - player.z));
    for (const pool of Object.values(this.pools)) pool.begin();
    this.lightCount = 0;
    // Everything that makes a noise, for the sound: the nearest few within earshot.
    const ears = (this.ears = []);
    ctx.ear = (owner, kind, x, y, z) => {
      const range = EAR_RANGE[kind];
      const dx = x - camera.x;
      const dz = z - camera.z;
      if (dx * dx + dz * dz > range * range) return;
      ears.push({ owner, kind, x, y, z });
    };

    this.updateAirliners(ctx);
    this.updateCircuits(ctx);
    this.updateMovements(ctx);
    this.updateHelis(ctx);
    this.updateCars(ctx);
    this.updateWater(ctx);
    this.updateFlocks(ctx);

    for (const pool of Object.values(this.pools)) pool.end();
    // Lights are for the dark; by day they would only be specks.
    const night = ctx.night;
    this.lights.visible = night > 0.04 && this.lightCount > 0;
    this.lightMaterial.opacity = Math.min(1, night * 1.2);
    this.lights.geometry.setDrawRange(0, this.lightCount);
    this.lights.geometry.attributes.position.needsUpdate = true;
    this.lights.geometry.attributes.color.needsUpdate = true;
    // Unlit ribbons would glow at night; dim them with the light.
    const dim = 1 - 0.7 * Math.min(1, night);
    this.trailMaterial.color.setScalar(dim);
    this.wakeMaterial.color.setScalar(dim);
    this.lingerMaterial.color.setScalar(dim);
  }

  /**
   * Whether something at height `y` can be seen from the player's height: a solid
   * ceiling (overcast, storm) hides what is on the other side of it, and every
   * deck hides what is inside it.
   */
  cover(playerY) {
    const weather = this.world.weather;
    const deck = weather?.active ? weather.preset?.deck : null;
    if (!deck) return () => true;
    const low = (weather.cloudBase ?? 0) + deck.base;
    const high = low + deck.depth;
    const solid = Boolean(weather.preset.hideCumulus);
    const above = playerY > high;
    return (y) => {
      if (y > low - 4 && y < high + 4) return false;
      return !solid || y > high === above;
    };
  }

  light(x, y, z, r, g, b) {
    if (this.lightCount >= this.lightCapacity) return;
    const i = this.lightCount * 3;
    this.lightPositions[i] = x;
    this.lightPositions[i + 1] = y;
    this.lightPositions[i + 2] = z;
    this.lightColors[i] = r;
    this.lightColors[i + 1] = g;
    this.lightColors[i + 2] = b;
    this.lightCount += 1;
  }

  /** Wingtip red and green, a tail strobe and a beacon, for aircraft with a span. */
  navLights(ctx, x, y, z, yaw, span, tail, strobe = true) {
    if (ctx.night < 0.04) return;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    // Right is +X in model space: (cos yaw, 0, -sin yaw).
    this.light(x + rx * span, y, z + rz * span, 0.1, 1, 0.2);
    this.light(x - rx * span, y, z - rz * span, 1, 0.1, 0.1);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const flash = strobe && (ctx.t * 1.1 + x * 0.01) % 1 < 0.12 ? 1 : 0.15;
    this.light(x - fx * tail, y + 0.2, z - fz * tail, flash, flash, flash);
  }

  updateAirliners(ctx) {
    const pool = this.pools.airliner;
    const trails = this.pools.trail;
    for (const craft of this.airliners) {
      craft.s += craft.speed * ctx.dt;
      let x = craft.x0 + craft.dx * craft.s;
      let z = craft.z0 + craft.dz * craft.s;
      if (craft.s > craft.length || Math.hypot(x - ctx.camera.x, z - ctx.camera.z) > 12000) {
        this.airway(craft, ctx.camera, false);
        x = craft.x0;
        z = craft.z0;
      }
      const y = craft.alt;
      ctx.ear(craft, "jet", x, y, z);
      const grow = ctx.clear(x, y, z, 600);
      if (!ctx.seen(y) || grow <= 0) continue;
      const yaw = yawOf(craft.dx, craft.dz);
      pool.put(x, y, z, yaw, 0, 0, 1.4 * grow, 1.4 * grow, 1.4 * grow, craft.color);
      // The trail starts at the engines and streams back, gone by about 7 km.
      trails.put(x + craft.dx * 3, y - 0.2, z + craft.dz * 3, yaw, 0, 0, 6, 6, 650 * grow);
      this.navLights(ctx, x, y, z, yaw, 4.2, 4.2);
    }
  }

  updateCircuits(ctx) {
    const pool = this.pools.plane;
    for (const craft of this.circuits) {
      craft.theta += (craft.speed / craft.radius) * craft.direction * ctx.dt;
      const x = craft.cx + Math.cos(craft.theta) * craft.radius;
      const z = craft.cz + Math.sin(craft.theta) * craft.radius;
      if (Math.hypot(x - ctx.camera.x, z - ctx.camera.z) > 6000) continue;
      const y = craft.ground + craft.alt;
      ctx.ear(craft, "prop", x, y, z);
      const grow = ctx.clear(x, y, z, 45);
      if (!ctx.seen(y) || grow <= 0) continue;
      // Tangent of the circle gives the heading; a gentle bank into the turn.
      const tx = -Math.sin(craft.theta) * craft.direction;
      const tz = Math.cos(craft.theta) * craft.direction;
      const yaw = yawOf(tx, tz);
      pool.put(x, y, z, yaw, 0, 0.17 * craft.direction * -1, grow, grow, grow, craft.color);
      this.navLights(ctx, x, y + 0.08, z, yaw, 0.55, 0.4);
    }
  }

  /** The player is within `radius` of anywhere along a straight stretch. */
  nearPath(player, ax, az, bx, bz, radius) {
    for (let i = 0; i <= 8; i += 1) {
      const f = i / 8;
      if (Math.hypot(ax + (bx - ax) * f - player.x, az + (bz - az) * f - player.z) < radius) return true;
    }
    return false;
  }

  updateMovements(ctx) {
    const airliner = this.pools.airliner;
    const plane = this.pools.plane;
    const world = this.world;
    for (const field of this.fields) {
      if (Math.hypot(field.centre.x - ctx.camera.x, field.centre.z - ctx.camera.z) > 5000) continue;
      if (!field.event) {
        field.timer -= ctx.dt;
        if (field.timer > 0) continue;
        field.timer = rand(70, 160) / Math.max(0.3, this.density);
        const arrival = Math.random() < 0.5;
        const flip = Math.random() < 0.5;
        const from = field.ends[flip ? 1 : 0];
        const to = field.ends[flip ? 0 : 1];
        const dx = (to.x - from.x) / field.length;
        const dz = (to.z - from.z) / field.length;
        const reach = field.big ? 650 : 320;
        // Not while the player is anywhere near where it would fly.
        const ax = from.x - dx * (arrival ? reach : 0);
        const az = from.z - dz * (arrival ? reach : 0);
        const bx = from.x + dx * (arrival ? field.length * 0.85 : field.length + reach);
        const bz = from.z + dz * (arrival ? field.length * 0.85 : field.length + reach);
        if (this.nearPath(ctx.player, ax, az, bx, bz, 150)) {
          field.timer = rand(8, 20);
          continue;
        }
        field.event = {
          arrival,
          dx,
          dz,
          from,
          reach,
          s: arrival ? -reach : 0,
          v: arrival ? (field.big ? 7.2 : 3.6) : 0.4,
          pool: field.big ? airliner : plane,
          size: field.big ? 1.3 : 1,
          color: pick(LIVERIES),
        };
      }
      const e = field.event;
      const cruise = field.big ? 7.2 : 3.6;
      const lift = field.length * 0.62;
      if (e.arrival) {
        e.v = e.s < 0 ? cruise : Math.max(0.5, cruise * (1 - e.s / (field.length * 0.9)));
      } else {
        e.v = e.s < lift ? Math.min(cruise * 1.05, 0.4 + e.s * (field.big ? 0.016 : 0.03)) : cruise * 1.05;
      }
      e.s += e.v * ctx.dt;
      if (e.s > (e.arrival ? field.length * 0.85 : field.length + e.reach)) {
        field.event = null;
        continue;
      }
      const x = e.from.x + e.dx * e.s;
      const z = e.from.z + e.dz * e.s;
      let rise;
      let pitch;
      if (e.arrival) {
        rise = e.s < 0 ? -e.s * Math.tan(3 * DEG) : 0;
        pitch = 0;
      } else {
        rise = e.s > lift ? (e.s - lift) * Math.tan(7 * DEG) : 0;
        pitch = e.s > lift ? 7 * DEG : 0;
      }
      const ground = Math.max(world.getTerrainHeight(x, z), 0);
      const y = ground + (field.big ? 0.32 : 0.1) + rise;
      ctx.ear(e, field.big ? "jet" : "prop", x, y, z);
      const grow = ctx.clear(x, y, z, 45);
      if (!ctx.seen(y) || grow <= 0) continue;
      const yaw = yawOf(e.dx, e.dz);
      e.pool.put(x, y, z, yaw, pitch, 0, e.size * grow, e.size * grow, e.size * grow, e.color);
      this.navLights(ctx, x, y + 0.1, z, yaw, field.big ? 4.2 : 0.55, field.big ? 3 : 0.4);
    }
  }

  updateHelis(ctx) {
    const pool = this.pools.heli;
    const rotors = this.pools.rotor;
    for (const heli of this.helis) {
      const { pad } = heli;
      if (Math.hypot(pad.x - ctx.camera.x, pad.z - ctx.camera.z) > 4000) continue;
      heli.timer -= ctx.dt;
      if (heli.phase === "sit" && heli.timer <= 0 && !this.nearPath(ctx.player, pad.x, pad.z, pad.x, pad.z, 120)) {
        heli.phase = "out";
        heli.timer = 16;
      } else if (heli.phase === "out") {
        heli.blend = Math.min(1, heli.blend + ctx.dt / 16);
        if (heli.blend >= 1) {
          heli.phase = "orbit";
          heli.timer = rand(45, 90);
        }
      } else if (heli.phase === "orbit" && heli.timer <= 0) {
        heli.phase = "back";
      } else if (heli.phase === "back") {
        heli.blend = Math.max(0, heli.blend - ctx.dt / 16);
        if (heli.blend <= 0) {
          heli.phase = "sit";
          heli.timer = rand(40, 90);
        }
      }
      const flying = heli.phase !== "sit";
      const lift = smooth(0, 0.35, heli.blend);
      const spread = smooth(0.2, 1, heli.blend);
      const speed = 3.2 / heli.radius;
      if (flying) heli.theta += speed * ctx.dt;
      const radius = heli.radius * spread;
      const x = pad.x + Math.cos(heli.theta) * radius;
      const z = pad.z + Math.sin(heli.theta) * radius;
      const y = pad.y + 0.1 + heli.alt * lift;
      if (flying) ctx.ear(heli, "heli", x, y, z);
      const grow = ctx.clear(x, y, z, 35);
      if (!ctx.seen(y) || grow <= 0) continue;
      const yaw = flying && spread > 0.05 ? yawOf(-Math.sin(heli.theta), Math.cos(heli.theta)) : (pad.heading ?? 0);
      const size = grow * 1.8;
      pool.put(x, y, z, yaw, flying ? -0.06 : 0, flying ? 0.12 : 0, size, size, size, heli.color);
      if (flying) rotors.put(x, y + 0.27 * size, z, ctx.t * 20, 0, 0, size, 1, size);
      if (ctx.night > 0.04) {
        const blink = (ctx.t * 0.9 + x) % 1 < 0.15 ? 1 : 0.15;
        this.light(x, y + 0.45, z, blink, 0.05, 0.05);
        this.light(x, y - 0.02, z, 0.9, 0.9, 0.9 * (flying ? 1 : 0.4));
      }
    }
  }

  updateCars(ctx) {
    const pool = this.pools.car;
    const world = this.world;
    for (const car of this.cars) {
      const [px, pz] = car.path[0];
      if (Math.hypot(px - ctx.camera.x, pz - ctx.camera.z) > 900) continue;
      if (car.pause > 0) car.pause -= ctx.dt;
      else {
        car.s += car.dir * car.speed * ctx.dt;
        if (car.s <= 0 || car.s >= car.total) {
          car.s = Math.min(car.total, Math.max(0, car.s));
          car.dir *= -1;
          car.pause = rand(6, 20);
        }
      }
      let i = 1;
      while (i < car.lengths.length - 1 && car.lengths[i] < car.s) i += 1;
      const span = Math.max(0.001, car.lengths[i] - car.lengths[i - 1]);
      const f = Math.min(1, Math.max(0, (car.s - car.lengths[i - 1]) / span));
      const [ax, az] = car.path[i - 1];
      const [bx, bz] = car.path[i];
      const x = ax + (bx - ax) * f;
      const z = az + (bz - az) * f;
      const y = Math.max(world.getTerrainHeight(x, z), 0);
      const grow = ctx.clear(x, y, z, 12);
      if (grow <= 0) continue;
      const yaw = yawOf((bx - ax) * car.dir, (bz - az) * car.dir);
      pool.put(x, y, z, yaw, 0, 0, grow, grow, grow, car.color);
      if (ctx.night > 0.04) this.light(x, y + 0.2, z, 1, 0.65, 0.1 * (Math.floor(ctx.t * 2) % 2 ? 1 : 0.3));
    }
  }

  /** Re-seeds a wanderer on open water in a ring around `around`, a couple per frame at most. */
  seedWater(thing, around, [min, max]) {
    if (this.reseedBudget <= 0) return false;
    this.reseedBudget -= 1;
    for (let i = 0; i < 10; i += 1) {
      const angle = rand(0, TAU);
      const distance = rand(min, max);
      const x = around.x + Math.cos(angle) * distance;
      const z = around.z + Math.sin(angle) * distance;
      const y = this.waterAt(x, z);
      if (y === null) continue;
      thing.x = x;
      thing.z = z;
      thing.y = y;
      thing.h = rand(0, TAU);
      thing.on = true;
      thing.ahead = undefined;
      thing.dry = false;
      return true;
    }
    return false;
  }

  /** Moves a wanderer along its heading, turning away from land. */
  wander(thing, dt, t, lookahead) {
    const dx = Math.sin(thing.h);
    const dz = -Math.cos(thing.h);
    // Looking ahead is the only terrain lookup; a few frames' delay is invisible.
    thing.tick = (thing.tick ?? Math.floor(thing.seed)) + 1;
    if (thing.tick % 5 === 0 || thing.ahead === undefined) thing.ahead = this.waterAt(thing.x + dx * lookahead, thing.z + dz * lookahead);
    const ahead = thing.ahead;
    if (ahead === null) {
      thing.h += thing.turn * dt * 0.9;
      return thing.speed * 0.4;
    }
    thing.h += Math.sin(t * 0.08 + thing.seed) * 0.04 * dt;
    thing.x += dx * thing.speed * dt;
    thing.z += dz * thing.speed * dt;
    thing.y = ahead;
    return thing.speed;
  }

  /**
   * The foam a moving boat leaves behind: a patch dropped at the stern every
   * second or so that spreads and fades over about fifteen seconds.
   */
  lingerWake(boat, moving, t, grow) {
    const pool = this.pools.linger;
    const every = this.wakeLevel < 1 ? 2 : 1.1;
    const life = this.wakeLevel < 1 ? 8 : 15;
    boat.trail ??= [];
    const last = boat.trail[boat.trail.length - 1];
    if (moving > 0.2 && (!last || t - last.t > every)) {
      boat.trail.push({ x: boat.x + Math.sin(boat.h) * boat.size * 0.6, y: boat.y, z: boat.z - Math.cos(boat.h) * boat.size * 0.6, h: boat.h, t });
    }
    while (boat.trail.length && t - boat.trail[0].t > life) boat.trail.shift();
    for (const patch of boat.trail) {
      const age = (t - patch.t) / life;
      const fade = Math.pow(1 - age, 1.6) * 0.5 * Math.min(1, moving + 0.3);
      // Each patch lies along the heading the boat had, widening as it ages.
      pool.put(patch.x, patch.y + 0.045, patch.z, -patch.h, 0, 0, boat.size * (1.3 + age * 3.2) * grow, 1, boat.size * 2.6 * grow, _c.setScalar(fade).getHex());
    }
  }

  updateWater(ctx) {
    const boats = this.pools.boat;
    const ships = this.pools.ship;
    const wakes = this.pools.wake;
    const [, , far] = RING.boat;
    for (const boat of this.boats) {
      if (boat.on && Math.hypot(boat.x - ctx.camera.x, boat.z - ctx.camera.z) > far) boat.on = false;
      if (!boat.on) boat.trail = null;
      if (!boat.on && !this.seedWater(boat, ctx.camera, RING.boat)) continue;
      const moving = this.wander(boat, ctx.dt, ctx.t, boat.speed * 8 + 10);
      ctx.ear(boat, "boat", boat.x, boat.y, boat.z);
      const grow = ctx.clear(boat.x, boat.y, boat.z, 20);
      if (grow <= 0) continue;
      const yaw = -boat.h;
      boats.put(boat.x, boat.y + 0.02, boat.z, yaw, 0, Math.sin(ctx.t * 0.9 + boat.seed) * 0.03, boat.size * grow, boat.size * grow, boat.size * grow, boat.color);
      // The wake follows the stern: wider and longer the faster it moves.
      const w = boat.size * (1.4 + moving * 1.4) * grow;
      if (this.wakeLevel > 0) {
        wakes.put(boat.x + Math.sin(boat.h) * boat.size * 0.35, boat.y + 0.05, boat.z - Math.cos(boat.h) * boat.size * 0.35, yaw, 0, 0, w, 1, boat.size * (4 + moving * 8) * grow);
        this.lingerWake(boat, moving, ctx.t, grow);
      }
      if (ctx.night > 0.04) this.light(boat.x, boat.y + boat.size * 0.25, boat.z, 1, 1, 0.9);
    }
    for (const ship of this.ships) {
      if (ship.on && Math.hypot(ship.x - this.anchor.x, ship.z - this.anchor.z) > 450) ship.on = false;
      if (!ship.on && !this.seedWater(ship, this.anchor, [60, 260])) continue;
      const moving = this.wander(ship, ctx.dt, ctx.t, 60);
      ctx.ear(ship, "ship", ship.x, ship.y, ship.z);
      const grow = ctx.clear(ship.x, ship.y, ship.z, 40);
      if (grow <= 0) continue;
      const yaw = -ship.h;
      const size = ship.size;
      ships.put(ship.x, ship.y + 0.04, ship.z, yaw, 0, 0, size * grow, size * grow, size * grow, ship.color);
      wakes.put(ship.x + Math.sin(ship.h) * size * 0.45, ship.y + 0.06, ship.z - Math.cos(ship.h) * size * 0.45, yaw, 0, 0, size * 0.35 * grow, 1, size * (1.2 + moving) * grow);
      if (ctx.night > 0.04) {
        this.light(ship.x, ship.y + size * 0.14, ship.z - Math.cos(ship.h) * size * 0.3, 1, 1, 0.85);
        this.light(ship.x - Math.cos(ship.h) * size * 0.08, ship.y + size * 0.05, ship.z - Math.sin(ship.h) * size * 0.08, 1, 0.1, 0.1);
        this.light(ship.x + Math.cos(ship.h) * size * 0.08, ship.y + size * 0.05, ship.z + Math.sin(ship.h) * size * 0.08, 0.1, 1, 0.2);
      }
    }
  }

  updateFlocks(ctx) {
    const pool = this.pools.bird;
    const [, , far] = RING.flock;
    for (const flock of this.flocks) {
      if (flock.on && Math.hypot(flock.x - ctx.camera.x, flock.z - ctx.camera.z) > far) flock.on = false;
      if (!flock.on) {
        if (!this.seedWater(flock, ctx.camera, RING.flock)) continue;
        flock.scatter = -1;
        flock.y += rand(0.6, 1.6);
      }
      const dx = Math.sin(flock.h);
      const dz = -Math.cos(flock.h);
      const away = Math.hypot(flock.x - ctx.player.x, flock.y - ctx.player.y, flock.z - ctx.player.z);
      // Flying through a flock sends it up and out; it finds a new patch of water after.
      if (flock.scatter < 0 && away < 40) {
        flock.scatter = 0;
        flock.fromX = flock.x - ctx.player.x;
        flock.fromZ = flock.z - ctx.player.z;
      }
      if (flock.scatter >= 0) {
        flock.scatter += ctx.dt;
        if (flock.scatter > 7) {
          flock.on = false;
          continue;
        }
      } else {
        flock.x += dx * 1.1 * ctx.dt;
        flock.z += dz * 1.1 * ctx.dt;
        flock.tick = (flock.tick ?? Math.floor(flock.seed)) + 1;
        if (flock.tick % 6 === 0) flock.dry = this.waterAt(flock.x + dx * 40, flock.z + dz * 40) === null;
        if (flock.dry) flock.h += 0.5 * ctx.dt;
        flock.h += Math.sin(ctx.t * 0.2 + flock.seed) * 0.02 * ctx.dt;
      }
      const yaw = -flock.h;
      const tau = Math.max(0, flock.scatter);
      const outLength = Math.hypot(flock.fromX ?? 0, flock.fromZ ?? 0) || 1;
      const fade = flock.scatter < 0 ? 1 : 1 - smooth(4.5, 7, flock.scatter);
      for (const bird of flock.birds) {
        const spread = tau * tau * 1.4 * bird.spd;
        const outX = flock.scatter >= 0 ? (flock.fromX / outLength) * spread + Math.cos(bird.phase) * tau * 5 : 0;
        const outZ = flock.scatter >= 0 ? (flock.fromZ / outLength) * spread + Math.sin(bird.phase) * tau * 5 : 0;
        const rise = flock.scatter >= 0 ? tau * 3 * bird.spd : 0;
        const x = flock.x + bird.ox + outX;
        const z = flock.z + bird.oz + outZ;
        const y = flock.y + bird.oy + rise + Math.sin(ctx.t * 0.7 + bird.phase) * 0.15;
        const flap = Math.sin(ctx.t * 9 * bird.spd + bird.phase) * 0.5;
        pool.put(x, y, z, flock.scatter >= 0 ? yawOf(outX + 0.001, outZ) : yaw, 0, flap, 0.4 * fade, 0.4 * fade, 0.4 * fade);
      }
    }
  }

  /** What is on show, for tests and the performance report. */
  stats() {
    const counts = Object.fromEntries(Object.entries(this.pools).map(([name, pool]) => [name, pool.count]));
    return { density: this.density, lights: this.lightCount, ...counts };
  }
}
