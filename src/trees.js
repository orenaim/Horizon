import * as THREE from "three";

/**
 * Trees and scrub on the ground, from the orthoimagery itself.
 *
 * Nothing extra is downloaded. When an area's photograph loads, each pixel is
 * classified by colour (dark and green-led is forest, olive is scrub) into a
 * small density map that lives only in memory. Around the camera, three rings
 * of cells place instanced trees: dense and individual underfoot, then clumps
 * that read as stands of trees farther out. Beyond about 3.5 km a forest is
 * only the darker ground the grade already paints. The DEM keeps trees off
 * water, above-treeline rock and cliffs; airports, helipads and the built-up
 * pixels of the photograph keep them off the places people park aeroplanes.
 *
 * The colour classifier is a stand-in for surveyed land cover: it reads
 * shadowed slopes as forest now and then and takes cropland for grass. It is
 * tuned per area below.
 *
 * One world unit is ten metres.
 */

const PROFILES = {
  hawaii: { tropical: true, scrub: false, density: 1, treelineM: 1200 },
  tahoe: { tropical: false, scrub: false, density: 1, treelineM: 2900 },
  "grand-teton": { tropical: false, scrub: false, density: 1, treelineM: 3000 },
  rainier: { tropical: false, scrub: false, density: 1, treelineM: 1800 },
  "sf-bay": { tropical: false, mixed: true, scrub: true, density: 0.9, treelineM: 1200 },
  "grand-canyon": { tropical: false, scrub: true, density: 0.55, treelineM: 2800 },
  "new-york": { tropical: false, mixed: true, scrub: false, density: 0.5, treelineM: 1200 },
  moab: { tropical: false, scrub: true, density: 0.4, treelineM: 2900 },
};

const FALLBACK = { tropical: false, scrub: true, density: 0.6, treelineM: 2500 };

// Rings: cell size and the size of the tree (or clump) in world units.
const RINGS = [
  { from: 0, to: 80, cell: 1.5, scale: 1 },
  { from: 80, to: 200, cell: 3.2, scale: 1.9 },
  { from: 200, to: 350, cell: 6.4, scale: 3 },
];

const KIND = { none: 0, conifer: 1, broadleaf: 2, scrub: 3 };
const MAX_SIDE = 1024;

/** Deterministic hash of a cell to 0..1; `k` picks an independent stream. */
function hash(i, j, k) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function treeGeometries() {
  const conifer = new THREE.ConeGeometry(0.2, 1, 6, 1).translate(0, 0.5, 0);
  const broad = new THREE.IcosahedronGeometry(0.3, 0);
  broad.scale(1, 0.95, 1).translate(0, 0.55, 0);
  const scrub = new THREE.IcosahedronGeometry(0.3, 0);
  scrub.scale(1.1, 0.55, 1.1).translate(0, 0.17, 0);
  return { conifer, broad, scrub };
}

export class Trees {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = "trees";
    world.scene.add(this.group);
    this.sources = [];
    this.blockers = null;
    this.profile = FALLBACK;
    this.amount = 1;
    this.reach = 1;
    this.count = 0;
    this.meshes = null;
    this.lastAt = new THREE.Vector3(1e9, 0, 1e9);
    this.since = 0;
    this.token = 0;
  }

  get active() {
    return this.sources.length > 0;
  }

  clear() {
    this.token += 1;
    this.sources.length = 0;
    this.blockers = null;
    this.blockerInput = null;
    this.count = 0;
    this.lastAt.set(1e9, 0, 1e9);
    if (this.meshes) for (const mesh of this.meshes) mesh.count = 0;
    this.group.visible = false;
  }

  /** The Graphics setting: how many trees (`amount`) and how far they reach (`reach`). */
  setLevel(amount, reach) {
    if (amount === this.amount && reach === this.reach) return;
    this.amount = amount;
    this.reach = reach;
    this.lastAt.set(1e9, 0, 1e9);
    this.group.visible = this.active && amount > 0;
  }

  /** Reads one ground photograph into a density map. */
  addSource(region, layer, image) {
    this.profile = PROFILES[region.id] ?? FALLBACK;
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const w = Math.max(8, Math.round(image.width * scale));
    const h = Math.max(8, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, w, h);
    const { data } = context.getImageData(0, 0, w, h);
    const density = new Uint8Array(w * h);
    const kind = new Uint8Array(w * h);
    const colour = new Uint8Array(w * h * 3);
    const profile = this.profile;
    for (let p = 0; p < w * h; p += 1) {
      const r = data[p * 4];
      const g = data[p * 4 + 1];
      const b = data[p * 4 + 2];
      colour[p * 3] = r;
      colour[p * 3 + 1] = g;
      colour[p * 3 + 2] = b;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const peak = Math.max(r, g, b);
      // Outside the flown footprint the mosaic is black.
      if (peak < 14) continue;
      const greenLed = g >= r * 1.0 && g >= b * (profile.tropical ? 0.86 : 0.98);
      if (greenLed && luma < 108) {
        density[p] = Math.round(255 * Math.min(1, Math.max(0.3, (108 - luma) / 46)));
        kind[p] = profile.tropical ? KIND.broadleaf : luma < 72 && !profile.mixed ? KIND.conifer : profile.mixed && luma > 70 ? KIND.broadleaf : KIND.conifer;
      } else if (profile.scrub && luma > 78 && luma < 150 && g >= r * 0.9 && g >= b * 1.05 && (peak - Math.min(r, g, b)) / peak < 0.4) {
        density[p] = 90;
        kind[p] = KIND.scrub;
      }
    }
    this.sources.push({ bounds: layer.bounds, w, h, density, kind, colour });
    this.group.visible = this.amount > 0;
    this.lastAt.set(1e9, 0, 1e9);
    this.computeBlockers();
  }

  /** Keeps trees off runways, aprons, airport buildings and helipads. */
  setBlockers(airports, helipads) {
    this.blockerInput = { airports, helipads };
    this.computeBlockers();
  }

  computeBlockers() {
    if (!this.sources.length || !this.blockerInput) return;
    const { airports, helipads } = this.blockerInput;
    const cell = 10;
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { bounds } of this.sources) {
      x0 = Math.min(x0, bounds[0]);
      z0 = Math.min(z0, bounds[1]);
      x1 = Math.max(x1, bounds[2]);
      z1 = Math.max(z1, bounds[3]);
    }
    const cols = Math.ceil((x1 - x0) / cell) + 1;
    const rows = Math.ceil((z1 - z0) / cell) + 1;
    const grid = new Uint8Array(cols * rows);
    const disc = (x, z, radius) => {
      const r = Math.ceil(radius / cell);
      const cx = Math.floor((x - x0) / cell);
      const cz = Math.floor((z - z0) / cell);
      for (let j = cz - r; j <= cz + r; j += 1) {
        for (let i = cx - r; i <= cx + r; i += 1) {
          if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
          if (Math.hypot(i - cx, j - cz) * cell <= radius + cell) grid[j * cols + i] = 1;
        }
      }
    };
    const line = (ax, az, bx, bz, radius) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.7)));
      for (let s = 0; s <= steps; s += 1) disc(ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps, radius);
    };
    for (const airport of airports ?? []) {
      for (const runway of airport.runways ?? []) {
        const [a, b] = runway.ends.map((end) => end.world);
        line(a[0], a[1], b[0], b[1], 30);
      }
      for (const taxiway of airport.taxiways ?? []) {
        const path = taxiway.path;
        for (let i = 1; i < path.length; i += 3) line(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1], 12);
      }
      for (const building of airport.buildings ?? []) {
        const ring = building.polygon;
        if (ring?.length) disc(ring[0][0], ring[0][1], 14);
      }
      for (const pavement of airport.pavements ?? []) {
        for (const point of pavement.polygon ?? []) disc(point[0], point[1], 12);
      }
    }
    for (const pad of helipads ?? []) disc(pad.x, pad.z, 12);
    this.blockers = { grid, cols, rows, x0, z0, cell };
  }

  blocked(x, z) {
    const b = this.blockers;
    if (!b) return false;
    const i = Math.floor((x - b.x0) / b.cell);
    const j = Math.floor((z - b.z0) / b.cell);
    if (i < 0 || j < 0 || i >= b.cols || j >= b.rows) return false;
    return b.grid[j * b.cols + i] === 1;
  }

  ensureMeshes() {
    if (this.meshes) return;
    const geometries = treeGeometries();
    const capacity = 16000;
    const make = (geometry, name) => {
      const material = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.name = name;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      return mesh;
    };
    this.meshes = [make(geometries.conifer, "trees-conifer"), make(geometries.broad, "trees-broadleaf"), make(geometries.scrub, "trees-scrub")];
    this.capacity = capacity;
  }

  sample(x, z) {
    for (const source of this.sources) {
      const [x0, z0, x1, z1] = source.bounds;
      if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
      const i = Math.min(source.w - 1, Math.floor(((x - x0) / (x1 - x0)) * source.w));
      const j = Math.min(source.h - 1, Math.floor(((z - z0) / (z1 - z0)) * source.h));
      return { source, p: j * source.w + i };
    }
    return null;
  }

  /** Rebuilds the instances when the camera has moved far enough, at most twice a second. */
  update(dt) {
    if (!this.active || this.amount <= 0 || !this.world.running) return;
    this.since += dt;
    const camera = this.world.camera.position;
    if (this.since < 0.5 && Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z) < 400) return;
    if (Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z) < 7 && this.since < 4) return;
    this.since = 0;
    this.lastAt.copy(camera);
    this.rebuild(camera);
  }

  rebuild(camera) {
    this.ensureMeshes();
    const world = this.world;
    const profile = this.profile;
    const counts = [0, 0, 0];
    const budget = Math.floor(this.capacity);
    const amount = this.amount * profile.density;
    const heightAbove = Math.max(0, camera.y - world.getTerrainHeight(camera.x, camera.z));
    // From high up nothing small is worth drawing.
    const ceiling = THREE.MathUtils.clamp(1 - (heightAbove * 10 - 900) / 1800, 0, 1);
    if (ceiling <= 0) {
      for (const mesh of this.meshes) mesh.count = 0;
      this.count = 0;
      return;
    }
    const sizes = [2.1, 1.15, 0.55];
    const m = new THREE.Matrix4();
    const colour = new THREE.Color();
    const treeline = profile.treelineM / 10;
    for (const [ringIndex, ring] of RINGS.entries()) {
      const reachTo = ring.to * this.reach;
      const reachFrom = ring.from * this.reach;
      if (reachTo <= reachFrom) continue;
      const cell = ring.cell;
      const i0 = Math.floor((camera.x - reachTo) / cell);
      const i1 = Math.ceil((camera.x + reachTo) / cell);
      const j0 = Math.floor((camera.z - reachTo) / cell);
      const j1 = Math.ceil((camera.z + reachTo) / cell);
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          const x = (i + hash(i, j, ringIndex)) * cell;
          const z = (j + hash(j, i, ringIndex + 7)) * cell;
          const d = Math.hypot(x - camera.x, z - camera.z);
          if (d < reachFrom || d >= reachTo) continue;
          const found = this.sample(x, z);
          if (!found) continue;
          const { source, p } = found;
          const k = source.kind[p];
          if (!k) continue;
          // Thin out toward the edge of the ring, and with Graphics.
          const edge = 1 - Math.pow((d - reachFrom) / (reachTo - reachFrom), 3) * 0.7;
          if (hash(i, j, ringIndex + 31) > (source.density[p] / 255) * amount * edge * ceiling) continue;
          if (this.blocked(x, z)) continue;
          const y = world.getTerrainHeight(x, z);
          if (y < 0.4 || y > treeline) continue;
          if (world.waterAt?.(x, z) != null) continue;
          // Cliffs and screes carry no trees.
          const slope = Math.abs(world.getTerrainHeight(x + 1.2, z) - y) / 1.2;
          if (slope > 0.85) continue;
          const kindIndex = k - 1;
          const mesh = this.meshes[kindIndex];
          const n = counts[kindIndex];
          if (n >= budget) continue;
          const turn = hash(i, j, 99) * Math.PI * 2;
          const grow = (0.75 + 0.5 * hash(i, j, 5)) * ring.scale * sizes[kindIndex];
          const width = grow * (0.85 + 0.3 * hash(i, j, 6));
          const cos = Math.cos(turn);
          const sin = Math.sin(turn);
          m.set(width * cos, 0, width * sin, x, 0, grow, 0, y - 0.05, -width * sin, 0, width * cos, z, 0, 0, 0, 1);
          mesh.setMatrixAt(n, m);
          // Take the photograph's own colour, darkened and pushed green, so a stand
          // matches the ground it stands on.
          const c = p * 3;
          const lum = (source.colour[c] * 0.3 + source.colour[c + 1] * 0.59 + source.colour[c + 2] * 0.11) / 255;
          colour.setRGB(
            (source.colour[c] / 255) * 0.85 + 0.015,
            (source.colour[c + 1] / 255) * 1.0 + 0.04 * (1 - lum),
            (source.colour[c + 2] / 255) * 0.7,
            THREE.SRGBColorSpace,
          );
          mesh.setColorAt(n, colour);
          counts[kindIndex] = n + 1;
        }
      }
    }
    this.meshes.forEach((mesh, index) => {
      mesh.count = counts[index];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    });
    this.count = counts[0] + counts[1] + counts[2];
  }
}
