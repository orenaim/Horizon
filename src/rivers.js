import * as THREE from "three";
import { landData } from "./roads.js";

/**
 * Rivers as shaded ribbons with banks.
 *
 * The baked river lines (`scripts/build-osm-land.mjs rivers`, © OpenStreetMap
 * contributors, ODbL) are bucketed into 2 km tiles. Tiles within reach are
 * built on demand as one ribbon mesh draped on the terrain: a water strip down
 * the middle, darker wet banks either side, and a faint foam edge where the
 * channel is narrow and fast. Water over a lake or the sea is skipped, so a
 * river stops at its mouth. Cosmetic only: no collision, no change to flight.
 *
 * One world unit is ten metres; the baked file is in integer metres.
 */

const TILE = 200;
const LIFT = 0.05;
const WATER = new THREE.Color(0x35707a);
const DEEP = new THREE.Color(0x244f5c);
const BANK_INNER = new THREE.Color(0x5a5342);
const BANK_OUTER = new THREE.Color(0x77704f);
const FOAM = new THREE.Color(0xcfdede);

export class Rivers {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = "rivers";
    world.scene.add(this.group);
    this.tiles = new Map();
    this.loaded = false;
    this.reach = 1400;
    this.banks = true;
    this.token = 0;
    this.lastAt = new THREE.Vector3(1e9, 0, 1e9);
    this.pending = [];
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1.5,
      polygonOffsetUnits: -1.5,
    });
  }

  clear() {
    this.token += 1;
    for (const tile of this.tiles.values()) this.dropTile(tile);
    this.tiles.clear();
    this.loaded = false;
    this.pending.length = 0;
    this.lastAt.set(1e9, 0, 1e9);
  }

  /** Graphics: `reach` in world units, `banks` for the wet margins. */
  setLevel({ reach, banks }) {
    this.reach = reach;
    this.banks = banks;
    this.lastAt.set(1e9, 0, 1e9);
    for (const tile of this.tiles.values()) this.dropTile(tile);
  }

  async load(url) {
    const token = (this.token += 1);
    let data;
    try {
      data = await landData(url);
    } catch {
      return;
    }
    if (!data) return;
    if (token !== this.token || !data.rivers?.length) return;
    for (const river of data.rivers) {
      const flat = river.p;
      const points = [[flat[0] / 10, flat[1] / 10]];
      for (let i = 2; i < flat.length; i += 2) {
        const last = points[points.length - 1];
        points.push([last[0] + flat[i] / 10, last[1] + flat[i + 1] / 10]);
      }
      const line = { width: river.w / 10, points };
      const seen = new Set();
      for (const [x, z] of points) {
        const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let tile = this.tiles.get(key);
        if (!tile) {
          tile = { tx: Math.floor(x / TILE), tz: Math.floor(z / TILE), lines: [], mesh: null };
          this.tiles.set(key, tile);
        }
        tile.lines.push(line);
      }
    }
    this.loaded = true;
  }

  dropTile(tile) {
    tile.built = false;
    if (!tile.mesh) return;
    this.group.remove(tile.mesh);
    tile.mesh.geometry.dispose();
    tile.mesh = null;
  }

  buildTile(tile) {
    const world = this.world;
    const positions = [];
    const colours = [];
    const indices = [];
    for (const line of tile.lines) {
      // Resample so the ribbon follows the terrain: a vertex every 40 m.
      const pts = [];
      for (let i = 0; i < line.points.length - 1; i += 1) {
        const [ax, az] = line.points[i];
        const [bx, bz] = line.points[i + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
        for (let s = 0; s < steps; s += 1) pts.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps]);
      }
      pts.push(line.points[line.points.length - 1]);
      // Big rivers (the Colorado, the Snake) read thin from canyon altitude; widen them.
      const half = (line.width >= 7.5 ? line.width * 1.7 : line.width) / 2;
      const bank = this.banks ? Math.max(0.5, line.width * 0.45) : 0;
      // Slow water runs deeper and bluer; narrow reaches show foam at the edge.
      const fast = line.width < 4 ? 1 : 0;
      let previous = -1;
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        let dx = b[0] - a[0];
        let dz = b[1] - a[1];
        const length = Math.hypot(dx, dz) || 1;
        dx /= length;
        dz /= length;
        const nx = -dz;
        const nz = dx;
        const [x, z] = pts[i];
        // Over the sea or a lake the river has ended; break the ribbon there.
        if (world.waterAt?.(x, z) != null) {
          previous = -1;
          continue;
        }
        // The channel rides the highest ground across it, so a coarse
        // elevation grid never buries the water inside its own banks.
        const y =
          Math.max(
            world.getTerrainHeight(x, z),
            world.getTerrainHeight(x + nx * half, z + nz * half),
            world.getTerrainHeight(x - nx * half, z - nz * half),
          ) + LIFT;
        const edges = bank > 0 ? [-(half + bank), -half, 0, half, half + bank] : [-half, 0, half];
        const base = positions.length / 3;
        for (const offset of edges) {
          positions.push(x + nx * offset, y, z + nz * offset);
          const across = Math.abs(offset);
          let colour;
          if (across > half) {
            const t = (across - half) / Math.max(bank, 1e-3);
            colour = _c.copy(BANK_INNER).lerp(BANK_OUTER, t);
          } else {
            const t = across / Math.max(half, 1e-3);
            colour = _c.copy(DEEP).lerp(WATER, 0.35 + 0.65 * t);
            if (fast && t > 0.7) colour.lerp(FOAM, 0.5);
          }
          colours.push(colour.r, colour.g, colour.b);
        }
        if (previous >= 0) {
          const per = edges.length;
          for (let k = 0; k < per - 1; k += 1) {
            const p0 = previous + k;
            const p1 = previous + k + 1;
            const n0 = base + k;
            const n1 = base + k + 1;
            indices.push(p0, p1, n0, p1, n1, n0);
          }
        }
        previous = base;
      }
    }
    if (!positions.length) {
      tile.mesh = null;
      tile.built = true;
      return;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    // computeVertexNormals follows winding; force them up so it lights as flat ground.
    const normals = geometry.attributes.normal;
    for (let i = 0; i < normals.count; i += 1) normals.setXYZ(i, 0, 1, 0);
    geometry.computeBoundingSphere();
    tile.mesh = new THREE.Mesh(geometry, this.material);
    tile.mesh.receiveShadow = false;
    this.group.add(tile.mesh);
    tile.built = true;
  }

  update() {
    if (!this.loaded || !this.world.running) return;
    const camera = this.world.camera.position;
    const moved = Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z);
    if (moved > 40 || this.pending.length) {
      if (moved > 40) {
        this.lastAt.copy(camera);
        this.pending = [];
        for (const tile of this.tiles.values()) {
          const d = Math.hypot((tile.tx + 0.5) * TILE - camera.x, (tile.tz + 0.5) * TILE - camera.z) - TILE * 0.7;
          if (d < this.reach) {
            if (!tile.built) this.pending.push({ tile, d });
          } else if (tile.built && d > this.reach * 1.3) {
            this.dropTile(tile);
          }
        }
        this.pending.sort((a, b) => a.d - b.d);
      }
      for (let n = 0; n < 2 && this.pending.length; n += 1) this.buildTile(this.pending.shift().tile);
    }
  }
}

const _c = new THREE.Color();
