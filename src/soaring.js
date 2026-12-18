import * as THREE from "three";

// Soaring: the invisible air a glider lives on.
//
// Two kinds of lift, both read straight from things Horizon already has:
//
//  * Ridge lift. Wind that meets rising ground is pushed up it. The weather's
//    wind direction and the baked terrain give a rising band on the windward
//    side of every slope and sinking air in its lee.
//  * Thermals. Sun-heated ground sends up columns of warm air in the daytime,
//    strongest over rock and dry ground and under a clear or scattered sky.
//    Each one tops out where its cumulus cloud sits, and that puff is drawn on
//    top so a pilot can see where to go.
//
// Everything here is a pure function of position and the current weather and
// light, so it costs a few array reads a frame and never needs saving. Units:
// world units are 10 m; lift is returned in metres per second.

const UNIT_M = 10;
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How hot an area runs: bare rock and desert make thermals, forest and ocean do not. */
const REGION_HEAT = {
  moab: 1,
  "grand-canyon": 1,
  "grand-teton": 0.75,
  tahoe: 0.7,
  rainier: 0.6,
  hawaii: 0.5,
  "sf-bay": 0.4,
  "new-york": 0.4,
};
/** How much the sun has to work with. "default" is the area's own mid-morning-to-afternoon light. */
const LIGHT_HEAT = { midday: 1, default: 0.85, morning: 0.5, golden: 0.35, dusk: 0.1, night: 0 };
/** Cloud or storm shuts the sun off; wind tears thermals apart. */
const WEATHER_HEAT = { clear: 1, scattered: 1, windy: 0.6, overcast: 0, storm: 0 };

const CELL = 320; // one thermal source per 3.2 km square, on average
const THERMAL_ODDS = 0.8;
const CLOUD_TOP_ABOVE_BASE = 95; // world units: where the cumulus sit above region.cloudBase
const LEAN = 0.35; // a thermal drifts this far downwind for every unit it climbs
const PROBES = [0, 5, 12, 22];
const SLOPE_STEP = 5;
const RIDGE_FADE = 40; // units of height over which ridge lift dies away
const RIDGE_GAIN = 0.85;

function hash(i, j, seed, channel) {
  const h = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7 + channel * 19.19) * 43758.5453;
  return h - Math.floor(h);
}

export class LiftField {
  constructor(world) {
    this.world = world;
    this.cache = new Map();
    this.regionId = null;
    this.clock = 0;
    this.result = { ridge: 0, thermal: 0, total: 0 };
    this.dir = new THREE.Vector2(1, 0);
  }

  reset() {
    this.cache.clear();
  }

  /** 0..1: how much sun-heated air the current area, weather and light can make. */
  get heat() {
    const world = this.world;
    const region = REGION_HEAT[world.region?.id] ?? 0.6;
    const light = LIGHT_HEAT[world.lightId] ?? 0.85;
    const weather = WEATHER_HEAT[world.weather.id] ?? 0;
    return region * light * weather;
  }

  /** Wind as a unit vector the air is moving along, and its speed in m/s. */
  wind() {
    const weather = this.world.weather;
    const to = THREE.MathUtils.degToRad(weather.windFrom + 180);
    this.dir.set(Math.sin(to), -Math.cos(to));
    if (!weather.active) return 0;
    // The live wind is only filled in once the weather has ticked; before that, the preset's.
    const live = weather.windVelocity.length() * UNIT_M;
    return live > 0.01 ? live : weather.preset.wind.kt * 0.514444;
  }

  tick(dt) {
    this.clock += dt;
  }

  ridgeAt(x, y, z, dx, dz, speed) {
    const gate = smoothstep(1.5, 5, speed);
    if (gate <= 0) return 0;
    const world = this.world;
    let best = 0;
    let lee = 0;
    for (const k of PROBES) {
      const qx = x + dx * k;
      const qz = z + dz * k;
      const slope = (world.getTerrainHeight(qx + dx * SLOPE_STEP, qz + dz * SLOPE_STEP)
        - world.getTerrainHeight(qx - dx * SLOPE_STEP, qz - dz * SLOPE_STEP)) / (2 * SLOPE_STEP);
      const agl = Math.max(0, y - world.getTerrainHeight(qx, qz));
      const fade = Math.exp(-agl / RIDGE_FADE) / (1 + k / 30);
      const s = THREE.MathUtils.clamp(slope, -0.8, 0.45);
      if (s > 0) best = Math.max(best, s * fade);
      else if (k === 0) lee = s * fade;
    }
    return RIDGE_GAIN * speed * gate * (best + 0.5 * lee);
  }

  /** A thermal source for a grid cell, or null for none; cached once the terrain is there. */
  source(i, j) {
    const key = `${i},${j}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const world = this.world;
    const seed = (world.region?.id ?? "").length * 13 + (world.region?.id?.charCodeAt(0) ?? 0);
    let thermal = null;
    if (hash(i, j, seed, 0) < THERMAL_ODDS) {
      const x = (i + 0.5 + (hash(i, j, seed, 1) - 0.5) * 0.7) * CELL;
      const z = (j + 0.5 + (hash(i, j, seed, 2) - 0.5) * 0.7) * CELL;
      const ground = world.getTerrainHeight(x, z);
      if (world.surfaceAt(x, z) !== "water") {
        const gradient = Math.hypot(
          world.getTerrainHeight(x + 6, z) - world.getTerrainHeight(x - 6, z),
          world.getTerrainHeight(x, z + 6) - world.getTerrainHeight(x, z - 6)) / 12;
        const rock = smoothstep(0.03, 0.3, gradient);
        const pavement = world.surfaceAt(x, z) === "pavement" ? 1.25 : 1;
        thermal = {
          x, z, ground,
          radius: 11 + hash(i, j, seed, 3) * 7,
          peak: (2.8 + hash(i, j, seed, 4) * 2.4) * (0.7 + 0.5 * rock) * pavement,
          phase: hash(i, j, seed, 5) * Math.PI * 2,
        };
      }
    }
    // Before the terrain has loaded every height reads zero; try again later.
    if (world.terrainMetadata) this.cache.set(key, thermal);
    return thermal;
  }

  top() {
    return (this.world.region?.cloudBase ?? 0) + CLOUD_TOP_ABOVE_BASE;
  }

  /** How strongly a thermal is working right now: they pulse over a few minutes. */
  cycle(thermal) {
    return 0.8 + 0.2 * Math.sin(this.clock * 0.012 + thermal.phase);
  }

  thermalsNear(x, z, radius, out = []) {
    out.length = 0;
    const reach = Math.ceil(radius / CELL);
    const ci = Math.floor(x / CELL);
    const cj = Math.floor(z / CELL);
    for (let i = ci - reach; i <= ci + reach; i += 1) {
      for (let j = cj - reach; j <= cj + reach; j += 1) {
        const thermal = this.source(i, j);
        if (thermal && Math.hypot(thermal.x - x, thermal.z - z) <= radius) out.push(thermal);
      }
    }
    return out;
  }

  /** Where a thermal's column is at a given height. */
  centreAt(thermal, y, out = new THREE.Vector2()) {
    const climb = Math.max(0, y - thermal.ground);
    const speed = this.wind();
    return out.set(thermal.x + this.dir.x * climb * LEAN * Math.min(1, 0.4 + speed / 6),
      thermal.z + this.dir.y * climb * LEAN * Math.min(1, 0.4 + speed / 6));
  }

  thermalAt(x, y, z) {
    const heat = this.heat;
    if (heat < 0.08) return 0;
    const top = this.top();
    if (y > top) return 0;
    let total = 0;
    const centre = new THREE.Vector2();
    for (const thermal of this.thermalsNear(x, z, CELL * 0.75)) {
      const agl = y - thermal.ground;
      if (agl < 0) continue;
      this.centreAt(thermal, y, centre);
      const d = Math.hypot(x - centre.x, z - centre.y) / thermal.radius;
      if (d >= 1.7) continue;
      const height = smoothstep(0, 12, agl) * (1 - smoothstep(top - 25, top, y));
      const strength = thermal.peak * heat * this.cycle(thermal) * height;
      if (d < 1) total += strength * (1 - d * d);
      else total -= 0.25 * strength * Math.sin(Math.PI * (d - 1) / 0.7);
    }
    return total;
  }

  /** Vertical air speed in m/s at a point, split into ridge and thermal parts. */
  sample(x, y, z) {
    const speed = this.wind();
    const ridge = this.ridgeAt(x, y, z, this.dir.x, this.dir.y, speed);
    const thermal = this.thermalAt(x, y, z);
    const out = this.result;
    out.ridge = ridge;
    out.thermal = thermal;
    out.total = THREE.MathUtils.clamp(ridge + thermal, -3.5, 6);
    return out;
  }

  /**
   * The best place near a point to catch ridge lift in the current wind: a
   * spot on the windward side of the steepest slope within a radius, with the
   * heading that runs along the ridge. Used for the soaring starts.
   */
  findRidge(cx, cz, radius, speedOverride = 9) {
    const world = this.world;
    const speed = Math.max(this.wind(), speedOverride);
    const { x: dx, y: dz } = this.dir;
    let best = null;
    const step = Math.max(4, radius / 45);
    const half = Math.ceil(radius / step);
    for (let a = -half; a <= half; a += 1) {
      for (let b = -half; b <= half; b += 1) {
        const x = cx + a * step;
        const z = cz + b * step;
        if (Math.hypot(a, b) * step > radius) continue;
        const ground = world.getTerrainHeight(x, z);
        if (world.surfaceAt(x, z) === "water") continue;
        const y = ground + 18;
        const lift = this.ridgeAt(x, y, z, dx, dz, speed);
        // Prefer steady lift with room to fly along it: score the neighbours too.
        let along = 0;
        for (const s of [-10, 10]) {
          const px = x - dz * s;
          const pz = z + dx * s;
          along += this.ridgeAt(px, world.getTerrainHeight(px, pz) + 18, pz, dx, dz, speed);
        }
        // Near beats far when the lift is about the same.
        const score = (lift + 0.5 * along) * (1 - 0.4 * Math.hypot(a, b) * step / radius);
        if (!best || score > best.score) best = { x, z, ground, score };
      }
    }
    if (!best) return null;
    // Fly across the wind so the ridge stays alongside, turned to the side with more lift.
    const left = this.ridgeAt(best.x + dz * 15, best.ground + 18, best.z - dx * 15, dx, dz, speed);
    const right = this.ridgeAt(best.x - dz * 15, best.ground + 18, best.z + dx * 15, dx, dz, speed);
    const along = left >= right ? [dz, -dx] : [-dz, dx];
    best.heading = (THREE.MathUtils.radToDeg(Math.atan2(along[0], -along[1])) + 360) % 360;
    return best;
  }

  /** The strongest thermal source near a point, for starting where there is something to climb. */
  findThermal(cx, cz, radius) {
    let best = null;
    for (const thermal of this.thermalsNear(cx, cz, radius)) {
      const score = thermal.peak * this.cycle(thermal) - Math.hypot(thermal.x - cx, thermal.z - cz) * 0.01;
      if (!best || score > best.score) best = { thermal, score };
    }
    return best?.thermal ?? null;
  }
}

// ---------------------------------------------------------------------------
// What the pilot sees: cumulus on top of each thermal, and the optional markers
// ---------------------------------------------------------------------------

function softTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.55, "rgba(255,255,255,0.75)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const PUFFS_PER_CLOUD = 9;
const CLOUDS = 6;
const MARKER_POINTS_PER_THERMAL = 36;
const MAX_RIDGE_POINTS = 110;

export class SoaringVisuals {
  constructor(world, field) {
    this.world = world;
    this.field = field;
    this.assist = false;
    this.texture = softTexture();
    this.timer = 0;
    this.near = [];

    // Cumulus: a few sprites per cloud, sitting where the thermal's column ends.
    this.cumulus = new THREE.Group();
    this.cumulus.name = "thermal-cumulus";
    this.clouds = [];
    const random = (seed) => {
      const h = Math.sin(seed * 91.3) * 43758.5453;
      return h - Math.floor(h);
    };
    for (let c = 0; c < CLOUDS; c += 1) {
      const group = new THREE.Group();
      const sprites = [];
      for (let p = 0; p < PUFFS_PER_CLOUD; p += 1) {
        const material = new THREE.SpriteMaterial({
          map: this.texture, transparent: true, depthWrite: false, opacity: 0.95, fog: true,
        });
        const sprite = new THREE.Sprite(material);
        const angle = random(c * 31 + p) * Math.PI * 2;
        const lift = Math.pow(random(c * 17 + p * 3), 1.6);
        const reach = Math.sqrt(random(c * 7 + p * 5)) * (1 - 0.55 * lift);
        sprite.userData = {
          x: Math.cos(angle) * reach, z: Math.sin(angle) * reach, y: lift,
          size: 0.62 - 0.22 * lift + random(c + p * 11) * 0.2,
        };
        sprite.renderOrder = 3;
        sprites.push(sprite);
        group.add(sprite);
      }
      group.visible = false;
      group.userData.sprites = sprites;
      this.clouds.push(group);
      this.cumulus.add(group);
    }
    this.cumulus.frustumCulled = false;
    world.scene.add(this.cumulus);

    // Assist markers: faint motes drifting up through the lift.
    this.markerCount = CLOUDS * MARKER_POINTS_PER_THERMAL + MAX_RIDGE_POINTS;
    const positions = new Float32Array(this.markerCount * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    this.markerMaterial = new THREE.PointsMaterial({
      map: this.texture, color: 0xcdfbe6, size: 1.5, sizeAttenuation: true, transparent: true,
      opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.markers = new THREE.Points(geometry, this.markerMaterial);
    this.markers.frustumCulled = false;
    this.markers.visible = false;
    this.markers.renderOrder = 4;
    world.scene.add(this.markers);
    this.ridge = [];
    this.centre = new THREE.Vector2();
  }

  setAssist(on) {
    this.assist = on;
    this.markers.visible = on;
  }

  /** Called every frame while a glider flies; the heavy part runs a few times a second. */
  update(dt, position) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.5;
      this.refresh(position);
    }
    if (this.assist) this.moveMarkers(position);
  }

  hide() {
    for (const cloud of this.clouds) cloud.visible = false;
    this.markers.visible = false;
    this.near = [];
  }

  refresh(position) {
    const field = this.field;
    const heat = field.heat;
    const things = heat >= 0.12 ? field.thermalsNear(position.x, position.z, 1200, []) : [];
    things.sort((a, b) => Math.hypot(a.x - position.x, a.z - position.z) - Math.hypot(b.x - position.x, b.z - position.z));
    this.near = things.slice(0, CLOUDS);
    const top = field.top();
    const white = new THREE.Color(0xffffff).lerp(new THREE.Color(0x9ba7bb), 1 - Math.min(1, heat * 1.6));
    this.clouds.forEach((cloud, index) => {
      const thermal = this.near[index];
      cloud.visible = Boolean(thermal);
      if (!thermal) return;
      field.centreAt(thermal, top, this.centre);
      const scale = thermal.radius * (1.6 + 0.8 * Math.min(1, thermal.peak / 4)) * (0.6 + 0.4 * field.cycle(thermal) * Math.min(1, heat * 1.5));
      cloud.position.set(this.centre.x, top, this.centre.y);
      for (const sprite of cloud.userData.sprites) {
        const d = sprite.userData;
        sprite.position.set(d.x * scale, d.y * scale * 0.55 + scale * 0.2, d.z * scale);
        sprite.scale.setScalar(d.size * scale * 1.5);
        sprite.material.color.copy(white);
        sprite.material.opacity = 0.92;
      }
    });
    if (this.assist) this.scanRidge(position);
  }

  /** Looks around the aircraft for ridge lift worth marking. */
  scanRidge(position) {
    const field = this.field;
    const world = this.world;
    this.ridge.length = 0;
    const speed = field.wind();
    if (speed < 2.5) return;
    const step = 4;
    for (let a = -8; a <= 8; a += 1) {
      for (let b = -8; b <= 8; b += 1) {
        const x = position.x + a * step;
        const z = position.z + b * step;
        const ground = world.getTerrainHeight(x, z);
        const lift = field.ridgeAt(x, ground + 14, z, field.dir.x, field.dir.y, speed);
        if (lift > 0.7 && this.ridge.length < MAX_RIDGE_POINTS) this.ridge.push({ x, z, ground, lift });
      }
    }
  }

  moveMarkers(position) {
    const attribute = this.markers.geometry.attributes.position;
    const array = attribute.array;
    const time = this.field.clock;
    const top = this.field.top();
    let n = 0;
    for (const thermal of this.near) {
      const low = Math.max(thermal.ground + 2, position.y - 22);
      const high = Math.min(top, position.y + 30);
      if (high <= low) continue;
      for (let i = 0; i < MARKER_POINTS_PER_THERMAL; i += 1) {
        const f = (i / MARKER_POINTS_PER_THERMAL + time * 0.06) % 1;
        const y = low + f * (high - low);
        this.field.centreAt(thermal, y, this.centre);
        const angle = i * 2.399 + time * 0.4;
        const radius = thermal.radius * (i % 3 === 0 ? 0 : 0.75);
        array[n * 3] = this.centre.x + Math.cos(angle) * radius;
        array[n * 3 + 1] = y;
        array[n * 3 + 2] = this.centre.y + Math.sin(angle) * radius;
        n += 1;
      }
    }
    this.ridge.forEach((point, i) => {
      if (n >= this.markerCount) return;
      const f = (i * 0.137 + time * 0.12) % 1;
      array[n * 3] = point.x;
      array[n * 3 + 1] = point.ground + 4 + f * 36;
      array[n * 3 + 2] = point.z;
      n += 1;
    });
    this.markers.geometry.setDrawRange(0, n);
    attribute.needsUpdate = true;
  }
}
