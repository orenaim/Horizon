import * as THREE from "three";

/**
 * Roads, railways and their lights.
 *
 * The baked line set (`scripts/build-osm-land.mjs`, © OpenStreetMap
 * contributors, ODbL) is bucketed into 2 km tiles. Tiles within the Graphics
 * setting's reach are built on demand as one merged ribbon mesh draped on the
 * terrain, and disposed when the camera leaves. Marked roads get a dashed
 * centre line near the camera. Bridges are simple decks standing clear of the
 * water. At night streetlights are instanced points along the roads, and a
 * handful of headlight and tail-light dots drive the highways (not on Low).
 *
 * Everything is cosmetic: roads, bridges and lights have no collision.
 *
 * One world unit is ten metres; the baked file is in integer metres.
 */

// Roads, rivers and buildings all read the same per-area file; fetch it once.
let landCache = { url: null, promise: null };
export function landData(url) {
  if (landCache.url !== url) {
    landCache = {
      url,
      promise: fetch(url).then((response) => (response.ok ? response.json() : null)).catch(() => null),
    };
  }
  return landCache.promise;
}

const TILE = 200;
const LIFT = 0.07;
// Width in world units, by class: motorway, primary, secondary, local, rail.
const WIDTH = [2.6, 1.7, 1.15, 0.75, 0.45];
const COLOUR = [0x2b2e32, 0x303338, 0x35383d, 0x3a3d41, 0x5d574e].map((hex) => new THREE.Color(hex));
// Streetlight spacing in world units, by class.
const LAMP_EVERY = [7, 7, 9, 13, 0];

function ribbonGeometry(parts) {
  const positions = [];
  const colours = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let base = 0;
  for (const part of parts) {
    const { points, width, colour, drop = 0 } = part;
    let along = 0;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      let dx = b[0] - a[0];
      let dz = b[2] - a[2];
      const length = Math.hypot(dx, dz) || 1;
      dx /= length;
      dz /= length;
      const nx = -dz * (width / 2);
      const nz = dx * (width / 2);
      const p = points[i];
      if (i > 0) along += Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2]);
      positions.push(p[0] + nx, p[1], p[2] + nz, p[0] - nx, p[1], p[2] - nz);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, along, 1, along);
      colours.push(colour.r, colour.g, colour.b, colour.r, colour.g, colour.b);
      if (drop) {
        // The deck's underside and edges, so a bridge reads as a slab from the side.
        positions.push(p[0] + nx, p[1] - drop, p[2] + nz, p[0] - nx, p[1] - drop, p[2] - nz);
        normals.push(0, -1, 0, 0, -1, 0);
        uvs.push(0, along, 1, along);
        colours.push(colour.r * 0.7, colour.g * 0.7, colour.b * 0.7, colour.r * 0.7, colour.g * 0.7, colour.b * 0.7);
      }
    }
    const stride = drop ? 4 : 2;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = base + i * stride;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
      if (drop) {
        indices.push(a + 3, b + 3, a + 2, a + 2, b + 3, b + 2);
        indices.push(a, a + 2, b, b, a + 2, b + 2);
        indices.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3);
      }
    }
    base += points.length * stride;
  }
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  return geometry;
}

function dashTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, 4, 14);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Roads {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = "roads";
    world.scene.add(this.group);
    this.tiles = new Map(); // key -> {lines, mesh, marks, lamps, built}
    this.loaded = false;
    this.reach = 500;
    this.majorReach = 1300;
    this.marks = true;
    this.lamps = 1;
    this.cars = 1;
    this.lastAt = new THREE.Vector3(1e9, 0, 1e9);
    this.token = 0;
    this.metadata = null;
    this.dash = null;
    this.lampMaterial = null;
    this.carMesh = null;
    this.carState = [];
    this.pending = [];
  }

  clear() {
    this.token += 1;
    for (const tile of this.tiles.values()) this.dropTile(tile);
    this.tiles.clear();
    this.loaded = false;
    this.pending.length = 0;
    this.lastAt.set(1e9, 0, 1e9);
    if (this.carMesh) {
      this.group.remove(this.carMesh);
      this.carMesh.geometry.dispose();
      this.carMesh.material.dispose();
      this.carMesh = null;
    }
  }

  /** Graphics: `reach` in world units, `marks` for centre lines, `lamps` and `cars` 0..1. */
  setLevel({ reach, marks, lamps, cars }) {
    this.reach = reach;
    // How far the main roads carry: well past the full detail on High, a little on Low.
    this.majorReach = reach * (reach >= 450 ? 2.6 : reach >= 300 ? 2.2 : 1.8);
    this.marks = marks;
    this.lamps = lamps;
    this.cars = cars;
    this.lastAt.set(1e9, 0, 1e9);
    // A change of level rebuilds what is drawn, not what was loaded.
    for (const tile of this.tiles.values()) this.dropTile(tile, true);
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
    if (token !== this.token || !data.roads) return;
    for (const road of data.roads) {
      const flat = road.p;
      const points = [[flat[0] / 10, flat[1] / 10]];
      for (let i = 2; i < flat.length; i += 2) {
        const last = points[points.length - 1];
        points.push([last[0] + flat[i] / 10, last[1] + flat[i + 1] / 10]);
      }
      const line = { c: road.c, bridge: road.b === 1, points };
      // A line goes into every tile its points touch.
      // A long straight segment can cross a tile with none of its vertices in it, so
      // walk along every segment and register each tile it passes through.
      const seen = new Set();
      const visits = [];
      for (let i = 0; i < points.length; i += 1) {
        visits.push(points[i]);
        if (i === points.length - 1) break;
        const [ax, az] = points[i];
        const [bx, bz] = points[i + 1];
        const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (TILE / 4));
        for (let s = 1; s < steps; s += 1) visits.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps]);
      }
      for (const [x, z] of visits) {
        const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let tile = this.tiles.get(key);
        if (!tile) {
          tile = { key, tx: Math.floor(x / TILE), tz: Math.floor(z / TILE), lines: [], mesh: null, marks: null, lamps: null, built: 0 };
          this.tiles.set(key, tile);
        }
        tile.lines.push(line);
      }
    }
    this.loaded = true;
  }

  dropTile(tile, keepLines = false) {
    for (const key of ["mesh", "marks", "lamps", "bridges"]) {
      const object = tile[key];
      if (!object) continue;
      this.group.remove(object);
      object.geometry.dispose();
      tile[key] = null;
    }
    tile.built = 0;
    void keepLines;
  }

  /** The road surface at a point, clipped against runways, water and airport ground. */
  usable(x, z) {
    if (this.world.trees?.blocked?.(x, z)) return false;
    return true;
  }

  /** `majorOnly` builds just the motorways and primaries (no markings or lamps): the far ring seen from altitude. */
  buildTile(tile, majorOnly = false) {
    const world = this.world;
    const tx0 = tile.tx * TILE;
    const tz0 = tile.tz * TILE;
    const surface = [];
    const decks = [];
    const centre = [];
    const lampPositions = [];
    const own = (x, z) => x >= tx0 && x < tx0 + TILE && z >= tz0 && z < tz0 + TILE;
    for (const line of tile.lines) {
      if (line.c > 2 && this.reach < 300) continue;
      if (majorOnly && line.c > 1) continue;
      const pts = line.points;
      // Resample so the ribbon follows the terrain: a vertex about every 30 m.
      const out = [];
      for (let i = 0; i < pts.length - 1; i += 1) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
        for (let s = 0; s < steps; s += 1) out.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps]);
      }
      out.push(pts[pts.length - 1]);
      if (line.bridge) {
        // A deck at a steady grade between the two ends, standing clear of the water.
        const [ax, az] = out[0];
        const [bx, bz] = out[out.length - 1];
        const hA = world.getTerrainHeight(ax, az);
        const hB = world.getTerrainHeight(bx, bz);
        let clearance = 0;
        for (const [x, z] of out) {
          const water = world.waterAt?.(x, z);
          if (water != null) clearance = Math.max(clearance, water + 0.55);
        }
        const deck = out.map(([x, z], i) => {
          const t = i / Math.max(1, out.length - 1);
          const ramp = Math.min(1, Math.min(t, 1 - t) * 8);
          const level = THREE.MathUtils.lerp(hA, hB, t);
          return [x, Math.max(level + LIFT, THREE.MathUtils.lerp(level + LIFT, clearance, ramp)), z];
        });
        if (deck.some(([x, , z]) => own(x, z))) decks.push({ points: deck, width: WIDTH[line.c] * 1.1, colour: COLOUR[line.c].clone().lerp(new THREE.Color(0x8a8d90), 0.35), drop: 0.18 });
        continue;
      }
      // Break the line wherever it would cross water or airport ground.
      let run = [];
      let wet = 0;
      const flush = () => {
        if (run.length > 1 && run.some(([x, , z]) => own(x, z))) surface.push({ points: run, width: WIDTH[line.c], colour: COLOUR[line.c], cls: line.c });
        run = [];
      };
      for (let i = 0; i < out.length; i += 1) {
        const [x, z] = out[i];
        const water = world.waterAt?.(x, z);
        if (!this.usable(x, z) || water != null) {
          if (water != null && run.length) {
            // A short stretch of water on a road that is not tagged as a bridge (a creek, a
            // culvert, a tidal inlet) is crossed, not left as a gap: carry the road across at
            // the level of the far bank.
            let next = -1;
            for (let k = i + 1; k < Math.min(out.length, i + 9); k += 1) {
              if (world.waterAt?.(out[k][0], out[k][1]) == null && this.usable(out[k][0], out[k][1])) {
                next = k;
                break;
              }
            }
            if (next > 0) {
              const from = run[run.length - 1][1];
              const to = world.getTerrainHeight(out[next][0], out[next][1]) + LIFT;
              for (let k = i; k < next; k += 1) {
                const t = (k - i + 1) / (next - i + 1);
                run.push([out[k][0], Math.max(from + (to - from) * t, water + 0.3), out[k][1]]);
              }
              i = next - 1;
              wet += 1;
              continue;
            }
          }
          flush();
          continue;
        }
        run.push([x, world.getTerrainHeight(x, z) + LIFT, z]);
      }
      flush();
      void wet;
    }
    // Lines are shared between tiles, so each tile keeps only what lies in it.
    const clipped = (parts) =>
      parts
        .map((part) => {
          const pts = part.points;
          // Trim to the vertices inside this tile, with one neighbour either side so ribbons join.
          let first = pts.findIndex(([x, , z]) => own(x, z));
          let last = pts.length - 1 - [...pts].reverse().findIndex(([x, , z]) => own(x, z));
          if (first < 0) return null;
          first = Math.max(0, first - 1);
          last = Math.min(pts.length - 1, last + 1);
          return { ...part, points: pts.slice(first, last + 1) };
        })
        .filter((part) => part && part.points.length > 1);
    const flat = clipped(surface);
    const bridges = clipped(decks);
    const mesh = ribbonGeometry(flat);
    if (mesh) {
      tile.mesh = new THREE.Mesh(mesh, this.surfaceMaterial());
      tile.mesh.renderOrder = 2;
      tile.mesh.frustumCulled = true;
      this.group.add(tile.mesh);
    }
    const deckGeometry = ribbonGeometry(bridges);
    if (deckGeometry) {
      tile.bridges = new THREE.Mesh(deckGeometry, this.surfaceMaterial(true));
      tile.bridges.renderOrder = 2;
      this.group.add(tile.bridges);
    }
    if (this.marks && !majorOnly) {
      // Dashes along the centre of the marked roads, a little above the asphalt.
      const marked = flat.filter((part) => part.cls <= 2).map((part) => ({
        points: part.points.map(([x, y, z]) => [x, y + 0.025, z]),
        width: part.cls === 0 ? 0.16 : 0.1,
        colour: part.cls === 0 ? new THREE.Color(0xf2f0e6) : new THREE.Color(0xe8c94a),
      }));
      const markGeometry = ribbonGeometry(marked);
      if (markGeometry) {
        const uv = markGeometry.attributes.uv;
        // About a 6 m repeat: texture v runs one repeat per 0.6 units.
        for (let i = 0; i < uv.count; i += 1) uv.setY(i, uv.getY(i) / 0.6);
        tile.marks = new THREE.Mesh(markGeometry, this.markMaterial());
        tile.marks.renderOrder = 3;
        this.group.add(tile.marks);
      }
    }
    // Streetlights, thinned by the Graphics setting.
    if (this.lamps > 0 && !majorOnly) {
      for (const part of [...flat, ...bridges]) {
        const every = LAMP_EVERY[part.cls ?? 0] / this.lamps;
        if (!every || !isFinite(every)) continue;
        let carry = 0;
        for (let i = 1; i < part.points.length; i += 1) {
          const a = part.points[i - 1];
          const b = part.points[i];
          const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
          carry += length;
          if (carry >= every) {
            carry = 0;
            const side = i % 2 ? 1 : -1;
            const nx = -(b[2] - a[2]) / (length || 1);
            const nz = (b[0] - a[0]) / (length || 1);
            lampPositions.push(b[0] + nx * (part.width / 2 + 0.1) * side, b[1] + 0.6, b[2] + nz * (part.width / 2 + 0.1) * side);
          }
        }
      }
      if (lampPositions.length) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(lampPositions, 3));
        tile.lamps = new THREE.Points(geometry, this.lampPoints());
        tile.lamps.frustumCulled = true;
        tile.lamps.visible = false;
        this.group.add(tile.lamps);
      }
    }
    tile.built = majorOnly ? 2 : 1;
    tile.drive = majorOnly ? [] : flat.filter((part) => part.cls <= 1);
    void centre;
  }

  surfaceMaterial(deck = false) {
    this.surface ??= new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.deck ??= new THREE.MeshLambertMaterial({ vertexColors: true });
    return deck ? this.deck : this.surface;
  }

  markMaterial() {
    this.dash ??= dashTexture();
    this.markMat ??= new THREE.MeshBasicMaterial({
      map: this.dash,
      vertexColors: true,
      alphaTest: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    return this.markMat;
  }

  lampPoints() {
    if (this.lampMaterial) return this.lampMaterial;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,244,214,1)");
    gradient.addColorStop(0.35, "rgba(255,214,140,0.6)");
    gradient.addColorStop(1, "rgba(255,190,100,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
    this.lampMaterial = new THREE.PointsMaterial({
      size: 4,
      sizeAttenuation: false,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    return this.lampMaterial;
  }

  update(dt) {
    if (!this.loaded || !this.world.running) return;
    const camera = this.world.camera.position;
    const moved = Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z);
    if (moved > 25 || this.pending.length) {
      if (moved > 25) {
        this.lastAt.copy(camera);
        this.pending = [];
        // Everything out to `reach`; beyond it only the motorways and primaries, out to
        // `majorReach`, so a main road does not stop in mid-air from a few thousand feet up.
        const reach = this.reach;
        const far = this.majorReach;
        for (const tile of this.tiles.values()) {
          const cx = (tile.tx + 0.5) * TILE;
          const cz = (tile.tz + 0.5) * TILE;
          const d = Math.hypot(cx - camera.x, cz - camera.z) - TILE * 0.7;
          if (d < reach) {
            if (tile.built !== 1) this.pending.push({ tile, d, major: false });
          } else if (d < far) {
            if (!tile.built) this.pending.push({ tile, d, major: true });
          } else if (tile.built && d > far * 1.2) this.dropTile(tile);
        }
        this.pending.sort((a, b) => a.d - b.d);
      }
      // Build a couple of tiles a frame, nearest first.
      for (let n = 0; n < 2 && this.pending.length; n += 1) {
        const { tile, major } = this.pending.shift();
        if (major ? tile.built : tile.built === 1) continue;
        if (tile.built) this.dropTile(tile);
        this.buildTile(tile, major);
      }
    }
    // Night: streetlights and cars.
    const night = this.world.nightLevel ?? 0;
    const lit = night > 0.05;
    if (this.lampMaterial) this.lampMaterial.opacity = Math.min(1, night * 1.3);
    for (const tile of this.tiles.values()) if (tile.lamps) tile.lamps.visible = lit;
    this.updateCars(dt, camera, night);
  }

  /** A few headlights and tail-lights on the highways near the camera, at dusk and after. */
  updateCars(dt, camera, night) {
    const count = Math.round(140 * this.cars);
    if (!count || night < 0.12) {
      if (this.carMesh) this.carMesh.visible = false;
      return;
    }
    if (!this.carMesh) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(160 * 3), 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(160 * 3), 3));
      this.carMesh = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({ size: 3.4, sizeAttenuation: false, vertexColors: true, map: this.lampPoints().map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
      );
      this.carMesh.frustumCulled = false;
      this.group.add(this.carMesh);
      this.carState = [];
    }
    this.carMesh.visible = true;
    this.carMesh.material.opacity = Math.min(1, night * 1.4);
    const near = [];
    for (const tile of this.tiles.values()) {
      if (!tile.built || !tile.drive?.length) continue;
      const d = Math.hypot((tile.tx + 0.5) * TILE - camera.x, (tile.tz + 0.5) * TILE - camera.z);
      if (d < 330) near.push(tile);
    }
    if (!near.length) {
      this.carMesh.visible = false;
      return;
    }
    const positions = this.carMesh.geometry.attributes.position;
    const colours = this.carMesh.geometry.attributes.color;
    for (let i = 0; i < count; i += 1) {
      let car = this.carState[i];
      const stale = !car || car.done || Math.hypot(car.x - camera.x, car.z - camera.z) > 360;
      if (stale) {
        const tile = near[Math.floor(Math.random() * near.length)];
        const part = tile.drive[Math.floor(Math.random() * tile.drive.length)];
        const forward = Math.random() < 0.5;
        const points = forward ? part.points : [...part.points].reverse();
        car = this.carState[i] = { points, seg: 0, t: Math.random(), speed: 2.2 + Math.random() * 1.2, forward, x: points[0][0], z: points[0][2], done: false };
        car.seg = Math.floor(Math.random() * (points.length - 1));
      }
      const a = car.points[car.seg];
      const b = car.points[car.seg + 1];
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6;
      car.t += (car.speed * dt) / length;
      while (car.t >= 1 && car.seg < car.points.length - 2) {
        car.t -= 1;
        car.seg += 1;
      }
      if (car.t >= 1) car.done = true;
      const p = car.points[car.seg];
      const q = car.points[Math.min(car.seg + 1, car.points.length - 1)];
      const t = Math.min(1, car.t);
      const dx = (q[0] - p[0]) / (Math.hypot(q[0] - p[0], q[2] - p[2]) || 1);
      const dz = (q[2] - p[2]) / (Math.hypot(q[0] - p[0], q[2] - p[2]) || 1);
      // Drive on the right: lane offset to the right of travel.
      const lane = car.forward ? 0.38 : -0.38;
      car.x = p[0] + (q[0] - p[0]) * t + -dz * lane;
      car.z = p[2] + (q[2] - p[2]) * t + dx * lane;
      positions.setXYZ(i, car.x, p[1] + (q[1] - p[1]) * t + 0.12, car.z);
      // Headlights white, tail-lights red.
      if (car.forward) colours.setXYZ(i, 1, 0.95, 0.8);
      else colours.setXYZ(i, 0.9, 0.1, 0.08);
    }
    for (let i = count; i < 160; i += 1) positions.setXYZ(i, 0, -1e5, 0);
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    this.carMesh.geometry.setDrawRange(0, count);
  }
}
