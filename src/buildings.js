import * as THREE from "three";
import { landData } from "./roads.js";

/**
 * Towns: houses, blocks and towers, streamed in around the camera.
 *
 * The baked set (`scripts/build-osm-land.mjs`, © OpenStreetMap contributors,
 * ODbL) is each building reduced to a rectangle, an angle and a height, only
 * inside the area's town boxes. Buildings are bucketed into 1 km tiles; tiles
 * within the Graphics setting's reach are built on demand as one merged mesh
 * (walls, with lit windows at night) plus one for roofs, and dropped when the
 * camera leaves. Beyond the reach the orthophoto, which shows the buildings
 * themselves, does the work.
 *
 * Roofs are flat, gabled or hipped, picked from a hash of the building so a
 * street does not repeat. Colours come from a small palette per area. Buildings
 * keep clear of airport ground and water. Every building drawn is also a solid
 * (see solids.js): flying into one is a crash, skimming a roof is not.
 *
 * One world unit is ten metres; the baked file is in integer metres.
 */

const TILE = 100;

const PALETTES = {
  hawaii: { walls: [0xeee6d4, 0xf3efe4, 0xd9e2e2, 0xe7d2b8, 0xcfd8c4, 0xf0d9c4], roofs: [0x9a4a3a, 0x7b8486, 0x5f6a70, 0xb0623f] },
  "sf-bay": { walls: [0xf0eadc, 0xd7dde2, 0xe8d4cb, 0xc9d2c3, 0xe3dcc6, 0xb9c3d0], roofs: [0x6e7478, 0x8a5a48, 0x555c61, 0x9aa0a4] },
  "new-york": { walls: [0xb9a58f, 0xc7b8a2, 0x9d8f80, 0xd2c8b6, 0xa68f7a, 0xb8b2a6], roofs: [0x5a5f63, 0x70767a, 0x4a4f53, 0x82786d] },
  tahoe: { walls: [0x9c7a58, 0xb69874, 0xcfc4ad, 0x7e6a55, 0xd8d2c2], roofs: [0x4a5a4c, 0x5b4a3e, 0x6b6e70, 0x3f4a52] },
  "grand-teton": { walls: [0x9c7a58, 0xb69874, 0xcfc4ad, 0x8a6f52], roofs: [0x4a5a4c, 0x5b4a3e, 0x6b6e70] },
  moab: { walls: [0xd6b996, 0xe2cba9, 0xc79e78, 0xece0cd], roofs: [0x8a4f3a, 0x9c6a50, 0x72706b, 0xb88562] },
  "grand-canyon": { walls: [0x9c7a58, 0xc9b290, 0xd8cfbb], roofs: [0x5b4a3e, 0x6b6e70, 0x8a4f3a] },
  rainier: { walls: [0x9c7a58, 0xb69874, 0xcfc4ad, 0x8a6f52], roofs: [0x4a5a4c, 0x5b4a3e, 0x6b6e70, 0x7b3f35] },
};
const DEFAULT_PALETTE = PALETTES.moab;

function facadeTextures() {
  const size = 64;
  const make = (paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    paint(context);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  // Four floors by four bays: a pale wall with darker window panes. At night a
  // minority are lit, each its own warmth and brightness, so a facade reads as
  // scattered windows rather than one even glow.
  const cell = size / 4;
  const map = make((c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, size, size);
    c.fillStyle = "#8d9aa6";
    for (let row = 0; row < 4; row += 1) for (let col = 0; col < 4; col += 1) c.fillRect(col * cell + 3, row * cell + 4, 10, 8);
  });
  const glow = make((c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, size, size);
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const roll = hash(col, row, 91);
        if (roll > 0.38) continue;
        const warm = hash(col, row, 92);
        const level = 0.45 + 0.55 * hash(col, row, 93);
        const r = Math.round(255 * level);
        const g = Math.round((warm < 0.75 ? 205 : 225) * level);
        const bl = Math.round((warm < 0.75 ? 130 : 215) * level);
        c.fillStyle = `rgb(${r},${g},${bl})`;
        c.fillRect(col * cell + 3, row * cell + 4, 10, 8);
      }
    }
  });
  return { map, glow };
}

function hash(a, b, k) {
  let h = Math.imul(Math.round(a) | 0, 374761393) ^ Math.imul(Math.round(b) | 0, 668265263) ^ Math.imul(k + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Collects triangles into merge-ready attribute arrays. */
class Mesher {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colours = [];
  }

  tri(a, b, c, colour, uva = [0, 0], uvb = [0, 0], uvc = [0, 0]) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    for (const [p, uv] of [[a, uva], [b, uvb], [c, uvc]]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
      this.uvs.push(uv[0], uv[1]);
      this.colours.push(colour.r, colour.g, colour.b);
    }
  }

  /** A quad a-b-c-d (counter-clockwise seen from outside), with u along a-b and v along a-d. */
  quad(a, b, c, d, colour, uScale = 0, vScale = 0, u0 = 0, v0 = 0) {
    const along = Math.hypot(b[0] - a[0], b[2] - a[2]) * uScale + u0;
    const up = Math.hypot(d[1] - a[1], d[0] - a[0], d[2] - a[2]) * vScale + v0;
    this.tri(a, b, c, colour, [u0, v0], [along, v0], [along, up]);
    this.tri(a, c, d, colour, [u0, v0], [along, up], [u0, up]);
  }

  geometry() {
    if (!this.positions.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colours, 3));
    return geometry;
  }
}

export class Buildings {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = "buildings";
    world.scene.add(this.group);
    this.tiles = new Map();
    this.loaded = false;
    this.reach = 400;
    this.keep = 1;
    this.palette = DEFAULT_PALETTE;
    this.lastAt = new THREE.Vector3(1e9, 0, 1e9);
    this.pending = [];
    this.token = 0;
    this.textures = null;
    this.wallMaterial = null;
    this.roofMaterial = null;
    this.count = 0;
  }

  clear() {
    this.token += 1;
    for (const tile of this.tiles.values()) this.dropTile(tile);
    this.tiles.clear();
    this.loaded = false;
    this.pending.length = 0;
    this.lastAt.set(1e9, 0, 1e9);
    this.count = 0;
  }

  /** Graphics: `reach` in world units, `keep` the share of buildings drawn (0..1). */
  setLevel({ reach, keep }) {
    this.reach = reach;
    this.keep = keep;
    this.lastAt.set(1e9, 0, 1e9);
    for (const tile of this.tiles.values()) this.dropTile(tile);
  }

  async load(region, url) {
    const token = (this.token += 1);
    this.palette = PALETTES[region.id] ?? DEFAULT_PALETTE;
    // Dense cities draw the far half of the reach as a thinner, flat-roofed set.
    this.farLod = region.id === "new-york";
    let data;
    try {
      data = await landData(url);
    } catch {
      return;
    }
    if (!data) return;
    if (token !== this.token || !data.buildings?.length) return;
    const flat = data.buildings;
    for (let i = 0; i + 5 < flat.length; i += 6) {
      const building = { x: flat[i] / 10, z: flat[i + 1] / 10, w: flat[i + 2] / 10, d: flat[i + 3] / 10, deg: flat[i + 4], h: flat[i + 5] / 10 };
      const tx = Math.floor(building.x / TILE);
      const tz = Math.floor(building.z / TILE);
      const key = `${tx},${tz}`;
      let tile = this.tiles.get(key);
      if (!tile) {
        tile = { key, tx, tz, list: [], walls: null, roofs: null, built: false };
        this.tiles.set(key, tile);
      }
      tile.list.push(building);
    }
    this.loaded = true;
  }

  dropTile(tile) {
    for (const key of ["walls", "roofs"]) {
      if (!tile[key]) continue;
      this.group.remove(tile[key]);
      tile[key].geometry.dispose();
      tile[key] = null;
    }
    this.world.solids?.removeGroup(`b:${tile.key}`);
    if (tile.built) this.count -= tile.shown ?? 0;
    tile.built = false;
    tile.shown = 0;
  }

  materials() {
    if (this.wallMaterial) return;
    this.textures = facadeTextures();
    this.wallMaterial = new THREE.MeshLambertMaterial({
      map: this.textures.map,
      vertexColors: true,
      emissive: 0xffffff,
      emissiveMap: this.textures.glow,
      emissiveIntensity: 0,
    });
    this.roofMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  }

  buildTile(tile, far = false) {
    this.materials();
    tile.far = far;
    const world = this.world;
    const walls = new Mesher();
    const roofs = new Mesher();
    const colour = new THREE.Color();
    const roofColour = new THREE.Color();
    let shown = 0;
    for (const b of tile.list) {
      const keep = hash(b.x, b.z, 3);
      // Low keeps the tall and the large, and a share of the rest.
      const big = b.h > 1.2 || b.w * b.d > 0.6;
      if (!big && keep > this.keep) continue;
      // Far tiles: low and small buildings mostly go, what stays gets a flat roof.
      if (far && b.h < 2.4 && b.w * b.d < 1.6 && keep > 0.22) continue;
      if (world.trees?.blocked?.(b.x, b.z)) continue;
      const a = (b.deg * Math.PI) / 180;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const hw = b.w / 2;
      const hd = b.d / 2;
      // Corners in the building's own frame, turned into world space.
      const corner = (u, v) => [b.x + u * cos - v * sin, b.z + u * sin + v * cos];
      const c = [corner(-hw, -hd), corner(hw, -hd), corner(hw, hd), corner(-hw, hd)];
      let base = -Infinity;
      let wet = false;
      for (const [x, z] of [...c, [b.x, b.z]]) {
        base = Math.max(base, world.getTerrainHeight(x, z));
        if (world.waterAt?.(x, z) != null) wet = true;
      }
      if (wet) continue;
      const bottom = base - 0.25;
      const top = base + Math.min(Math.max(b.h, 0.3), 20);
      const palette = this.palette;
      colour.setHex(palette.walls[Math.floor(hash(b.x, b.z, 1) * palette.walls.length)]);
      roofColour.setHex(palette.roofs[Math.floor(hash(b.x, b.z, 2) * palette.roofs.length)]);
      // Tall blocks are glassier and greyer than houses, with flat grey roofs.
      if (b.h > 2.5) colour.lerp(new THREE.Color(0x9fb0c0), 0.55);
      if (b.h > 1.2) roofColour.setHex(0x8b9094);
      // What is drawn is what can be hit: the footprint a hair inside the walls
      // and the top a hair under the roof, so skimming a rooftop is forgiven.
      this.world.solids?.addPolygon(`b:${tile.key}`, c, bottom, top, { shrink: 0.1, lower: 0.12 });
      const lift = (p, y) => [p[0], y, p[1]];
      const pts = c.map((p) => [p[0], p[1]]);
      for (let i = 0; i < 4; i += 1) {
        const p = pts[i];
        const q = pts[(i + 1) % 4];
        walls.quad(lift(q, bottom), lift(p, bottom), lift(p, top), lift(q, top), colour, 0.415, 0.835,
          Math.floor(hash(b.x, b.z, 10 + i) * 4) / 4, Math.floor(hash(b.x, b.z, 20 + i) * 4) / 4);
      }
      const shape = b.h > 1.2 || far ? 0 : hash(b.x, b.z, 4) < 0.25 ? 0 : b.w / b.d > 1.5 || b.d / b.w > 1.5 ? 1 : 2;
      if (shape === 0) {
        roofs.quad(lift(pts[0], top), lift(pts[3], top), lift(pts[2], top), lift(pts[1], top), roofColour);
      } else if (shape === 1) {
        // Gable along the long side.
        const rise = Math.min(b.w, b.d) * 0.35;
        const long = b.w >= b.d;
        const m1 = long ? [(pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2] : [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
        const m2 = long ? [(pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2] : [(pts[3][0] + pts[2][0]) / 2, (pts[3][1] + pts[2][1]) / 2];
        const ridge1 = lift(m1, top + rise);
        const ridge2 = lift(m2, top + rise);
        if (long) {
          roofs.quad(lift(pts[0], top), ridge1, ridge2, lift(pts[1], top), roofColour);
          roofs.quad(lift(pts[3], top), lift(pts[2], top), ridge2, ridge1, roofColour);
          roofs.tri(lift(pts[0], top), lift(pts[3], top), ridge1, roofColour);
          roofs.tri(lift(pts[1], top), ridge2, lift(pts[2], top), roofColour);
        } else {
          roofs.quad(lift(pts[0], top), lift(pts[3], top), ridge2, ridge1, roofColour);
          roofs.quad(lift(pts[1], top), ridge1, ridge2, lift(pts[2], top), roofColour);
          roofs.tri(lift(pts[0], top), ridge1, lift(pts[1], top), roofColour);
          roofs.tri(lift(pts[3], top), lift(pts[2], top), ridge2, roofColour);
        }
      } else {
        // Hip: a pyramid.
        const apex = lift([b.x, b.z], top + Math.min(b.w, b.d) * 0.4);
        for (let i = 0; i < 4; i += 1) roofs.tri(lift(pts[(i + 1) % 4], top), lift(pts[i], top), apex, roofColour);
      }
      shown += 1;
    }
    const wallGeometry = walls.geometry();
    if (wallGeometry) {
      tile.walls = new THREE.Mesh(wallGeometry, this.wallMaterial);
      this.group.add(tile.walls);
    }
    const roofGeometry = roofs.geometry();
    if (roofGeometry) {
      tile.roofs = new THREE.Mesh(roofGeometry, this.roofMaterial);
      this.group.add(tile.roofs);
    }
    tile.built = true;
    tile.shown = shown;
    this.count += shown;
  }

  /** How built-up the ground under (x, z) is, 0..1, from the baked buildings in and around its tile. Used by the sound. */
  densityAt(x, z) {
    const tx = Math.floor(x / TILE);
    const tz = Math.floor(z / TILE);
    let n = 0;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const tile = this.tiles.get(`${tx + dx},${tz + dz}`);
        if (tile) n += tile.list.length * (dx === 0 && dz === 0 ? 1 : 0.4);
      }
    }
    return Math.min(1, n / 220);
  }

  update(dt) {
    if (!this.loaded || !this.world.running) return;
    const camera = this.world.camera.position;
    const moved = Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z);
    if (moved > 20) {
      this.lastAt.copy(camera);
      this.pending = [];
      for (const tile of this.tiles.values()) {
        const d = Math.hypot((tile.tx + 0.5) * TILE - camera.x, (tile.tz + 0.5) * TILE - camera.z) - TILE * 0.7;
        if (d < this.reach) {
          if (!tile.built) this.pending.push({ tile, d, far: this.farLod && d > this.reach * 0.4 });
          else if (this.farLod && (tile.far ? d < this.reach * 0.32 : d > this.reach * 0.5)) {
            // Crossed into the other detail band: rebuild it there.
            this.pending.push({ tile, d, far: !tile.far, rebuild: true });
          }
        } else if (tile.built && d > this.reach * 1.3) this.dropTile(tile);
      }
      this.pending.sort((a, b) => a.d - b.d);
    }
    for (let n = 0; n < 1 && this.pending.length; n += 1) {
      const job = this.pending.shift();
      if (job.rebuild) this.dropTile(job.tile);
      this.buildTile(job.tile, Boolean(job.far));
    }
    if (this.wallMaterial) {
      // Windows come on with the dark.
      const night = this.world.nightLevel ?? 0;
      this.wallMaterial.emissiveIntensity = night > 0.05 ? Math.min(1, night * 1.1) * 0.9 : 0;
    }
    void dt;
  }
}
