import * as THREE from "three";

/**
 * Road traffic: small cars driving the roads that are already built.
 *
 * By day the cars are one InstancedMesh (a body and a cabin, tinted per car).
 * At night the bodies give way to what is seen from the air: a white point at
 * the front and a red one at the back of every car, drawn additively. Highways
 * carry the most and the fastest traffic; side streets only a few, slowly.
 *
 * Cars only exist near the player (within about 3 km, and below about 3,000 ft,
 * where a 4 m car is still a visible thing) and are recycled onto a random road
 * as the player moves. They follow the road ribbons the roads module built, so
 * they sit on bridges and hills exactly as the asphalt does. Cosmetic only: no
 * collision and no effect on anything else.
 *
 * One world unit is ten metres.
 */

// Out to here (world units) and up to here (feet above the ground) cars exist.
const RADIUS = 300;
const MAX_AGL_FT = 3000;
const FEET_PER_UNIT = 3.2808399 * 10;
// Most cars the High setting runs; `cars` (0..1) scales it.
const MAX_CARS = 360;
// By road class (motorway, primary, secondary, local): share of traffic, then
// speed in world units a second (2.8 is about 100 km/h).
const WEIGHT = [4, 2.4, 1.1, 0.45];
const SPEED = [[2.4, 3.1], [1.7, 2.3], [1.2, 1.7], [0.7, 1.2]];
const PALETTE = [0xf4f4f2, 0xf4f4f2, 0xd2d5d8, 0x1d1f22, 0x34383c, 0x9aa0a5, 0xb02a2a, 0x2a5fa8, 0x2f7a4a, 0xd8b45a, 0xe9e9e6, 0xc2452d];
const TAXI = 0xe8b923;

function carGeometry() {
  // Nose toward -z. A body and a cabin; the instances are drawn about twice true
  // size, or a car would be a speck from 500 ft.
  const positions = [];
  const normals = [];
  const colours = [];
  const add = (w, h, l, x, y, z, colour) => {
    const geometry = new THREE.BoxGeometry(w, h, l).toNonIndexed();
    geometry.translate(x, y, z);
    const c = new THREE.Color(colour);
    const count = geometry.attributes.position.count;
    positions.push(...geometry.attributes.position.array);
    normals.push(...geometry.attributes.normal.array);
    for (let i = 0; i < count; i += 1) colours.push(c.r, c.g, c.b);
  };
  add(0.2, 0.1, 0.5, 0, 0.06, 0, 0xffffff);
  add(0.17, 0.08, 0.26, 0, 0.145, 0.03, 0xdfe6ec);
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  return merged;
}

function glowSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.4, "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

export class Traffic {
  constructor(world, roads) {
    this.world = world;
    this.roads = roads;
    this.group = new THREE.Group();
    this.group.name = "traffic";
    world.scene.add(this.group);
    this.cars = [];
    this.scale = 1;
    this.taxis = 0;
    this.bodies = null;
    this.lights = null;
    this.lanes = [];
    this.laneTotal = 0;
    this.lastAt = new THREE.Vector3(1e9, 0, 1e9);
    this.laneToken = -1;
    this.dummy = new THREE.Object3D();
    this.tint = new THREE.Color();
    this.shown = 0;
  }

  /** Graphics: 0..1 of the High traffic (Low keeps a thin stream; 0 turns it off). */
  setLevel(scale) {
    this.scale = scale;
    this.lastAt.set(1e9, 0, 1e9);
  }

  build() {
    if (this.bodies) return;
    this.bodies = new THREE.InstancedMesh(carGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), MAX_CARS);
    this.bodies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CARS * 3), 3);
    this.bodies.frustumCulled = false;
    this.bodies.count = 0;
    this.group.add(this.bodies);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_CARS * 2 * 3), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX_CARS * 2 * 3), 3));
    this.lights = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 3.2,
        sizeAttenuation: false,
        vertexColors: true,
        map: glowSprite(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.lights.frustumCulled = false;
    this.group.add(this.lights);
  }

  /** The drivable ribbons of every built road tile within range, with their share of the traffic. */
  gatherLanes(camera) {
    this.lanes = [];
    let total = 0;
    for (const tile of this.roads.tiles.values()) {
      if (tile.built !== 1 || !tile.lanes?.length) continue;
      const d = Math.hypot((tile.tx + 0.5) * 200 - camera.x, (tile.tz + 0.5) * 200 - camera.z);
      if (d > RADIUS + 140) continue;
      for (const lane of tile.lanes) {
        if (lane.length === undefined) {
          let length = 0;
          for (let i = 1; i < lane.points.length; i += 1) {
            length += Math.hypot(lane.points[i][0] - lane.points[i - 1][0], lane.points[i][2] - lane.points[i - 1][2]);
          }
          lane.length = length;
        }
        // Nearer roads carry more of the cars, so the stream is thick where it can be seen.
        total += (WEIGHT[lane.cls] * lane.length) / (1 + (d / 80) ** 2);
        this.lanes.push({ lane, cumulative: total });
      }
    }
    this.laneTotal = total;
  }

  pickLane() {
    if (!this.lanes.length) return null;
    const r = Math.random() * this.laneTotal;
    let lo = 0;
    let hi = this.lanes.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.lanes[mid].cumulative < r) lo = mid + 1;
      else hi = mid;
    }
    return this.lanes[lo].lane;
  }

  spawn(car) {
    const lane = this.pickLane();
    if (!lane || lane.points.length < 2) return false;
    car.lane = lane;
    car.forward = Math.random() < 0.5;
    car.seg = Math.floor(Math.random() * (lane.points.length - 1));
    car.t = Math.random();
    const [lo, hi] = SPEED[lane.cls];
    car.speed = lo + Math.random() * (hi - lo);
    car.long = Math.random() < 0.1 ? 1.45 : 1;
    car.colour = Math.random() < this.taxis ? TAXI : PALETTE[Math.floor(Math.random() * PALETTE.length)];
    car.x = lane.points[car.seg][0];
    car.z = lane.points[car.seg][2];
    car.done = false;
    return true;
  }

  update(dt) {
    const world = this.world;
    const camera = world.camera.position;
    if (!world.running || this.scale <= 0 || !this.roads.loaded) {
      if (this.bodies) this.group.visible = false;
      return;
    }
    const ground = world.getTerrainHeight(camera.x, camera.z);
    const agl = (camera.y - ground) * FEET_PER_UNIT;
    if (agl > MAX_AGL_FT) {
      // Cruising high: nothing to see, nothing to simulate.
      this.group.visible = false;
      return;
    }
    this.build();
    this.group.visible = true;
    const night = world.nightLevel ?? 0;

    const moved = Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z);
    // Roads redrawn at new heights (a bridge model arrived): cars on the old lanes start over,
    // and the lanes are gathered again until the new tiles are in.
    const redrawn = this.generation !== (this.roads.generation ?? 0);
    if (redrawn) {
      this.generation = this.roads.generation ?? 0;
      this.settle = 6;
      for (const car of this.cars) car.done = true;
    }
    this.settle = (this.settle ?? 0) - dt;
    if (moved > 30 || redrawn || this.settle > 0 || this.laneToken !== this.roads.token) {
      this.lastAt.copy(camera);
      this.laneToken = this.roads.token;
      this.gatherLanes(camera);

    }
    const wanted = Math.min(MAX_CARS, Math.round(MAX_CARS * this.scale), Math.floor(this.laneTotal * 0.1));
    while (this.cars.length < wanted) this.cars.push({ lane: null, done: true, x: 0, z: 0 });
    if (this.cars.length > wanted) this.cars.length = wanted;
    const step = Math.min(dt, 0.1);

    const positions = this.lights.geometry.attributes.position;
    const colours = this.lights.geometry.attributes.color;
    let n = 0;
    for (const car of this.cars) {
      if (!car.lane || car.done || Math.hypot(car.x - camera.x, car.z - camera.z) > RADIUS + 30) {
        if (!this.spawn(car)) continue;
      }
      const points = car.lane.points;
      let a = points[car.seg];
      let b = points[car.seg + 1];
      let length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6;
      car.t += (car.speed * step) / length;
      while (car.t >= 1) {
        if (car.seg >= points.length - 2) {
          car.done = true;
          break;
        }
        car.t -= 1;
        car.seg += 1;
        a = points[car.seg];
        b = points[car.seg + 1];
        length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6;
      }
      if (car.done) continue;
      const t = car.forward ? car.t : 1 - car.t;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      const z = a[2] + (b[2] - a[2]) * t;
      // Driving on the right: a lane to the right of the direction of travel.
      let dx = (b[0] - a[0]) / length;
      let dz = (b[2] - a[2]) / length;
      if (!car.forward) {
        dx = -dx;
        dz = -dz;
      }
      const offset = car.lane.cls === 0 ? 0.5 : car.lane.cls === 1 ? 0.35 : 0.22;
      car.x = x - dz * offset;
      car.z = z + dx * offset;
      this.dummy.position.set(car.x, y + 0.03, car.z);
      this.dummy.rotation.set(0, Math.atan2(-dx, -dz), 0);
      this.dummy.scale.set(1.5, 1.6, 2.3 * car.long);
      this.dummy.updateMatrix();
      this.bodies.setMatrixAt(n, this.dummy.matrix);
      this.tint.setHex(car.colour);
      this.bodies.setColorAt(n, this.tint);
      // The lights ride at the nose and the tail.
      const half = 0.5 * car.long;
      positions.setXYZ(n * 2, car.x + dx * half, y + 0.08, car.z + dz * half);
      positions.setXYZ(n * 2 + 1, car.x - dx * half, y + 0.08, car.z - dz * half);
      colours.setXYZ(n * 2, 1, 0.95, 0.8);
      colours.setXYZ(n * 2 + 1, 0.95, 0.12, 0.08);
      n += 1;
    }
    this.shown = n;
    this.bodies.count = n;
    this.bodies.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    this.lights.geometry.setDrawRange(0, n * 2);

    // Dusk: the lights come on while the bodies are still seen; deep night, only the lights.
    const lightsOn = THREE.MathUtils.smoothstep(night, 0.08, 0.45);
    const bodiesOn = 1 - THREE.MathUtils.smoothstep(night, 0.9, 1);
    this.bodies.visible = bodiesOn > 0.01 && n > 0;
    this.lights.visible = lightsOn > 0.01 && n > 0;
    this.lights.material.opacity = lightsOn;
    // Sunlit bodies dim as the light goes, so they do not glow at dusk.
    this.bodies.material.color.setScalar(THREE.MathUtils.lerp(1, 0.55, THREE.MathUtils.smoothstep(night, 0.1, 0.6)));
  }

  clear() {
    this.cars.length = 0;
    this.lanes = [];
    this.laneTotal = 0;
    this.lastAt.set(1e9, 0, 1e9);
  }
}
