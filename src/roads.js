import * as THREE from "three";

/**
 * Roads, railways and their lights.
 *
 * The baked line set (`scripts/build-osm-land.mjs`, © OpenStreetMap
 * contributors, ODbL) is bucketed into 2 km tiles. Tiles within the Graphics
 * setting's reach are built on demand as one merged ribbon mesh draped on the
 * terrain, and disposed when the camera leaves. Marked roads get a dashed
 * centre line near the camera. Bridges are simple decks standing clear of the
 * water. At night streetlights are points along the roads, each with a pool of
 * warm light on the asphalt (not on Low). The cars are in traffic.js.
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
    this.poolMaterial = null;
    this.pending = [];
  }

  clear() {
    this.token += 1;
    for (const tile of this.tiles.values()) this.dropTile(tile);
    this.tiles.clear();
    this.loaded = false;
    this.pending.length = 0;
    this.lastAt.set(1e9, 0, 1e9);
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

  /** Throws away what is drawn so the next frames rebuild it, keeping the loaded lines. */
  rebuild() {
    this.lastAt.set(1e9, 0, 1e9);
    this.generation = (this.generation ?? 0) + 1;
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
    for (const key of ["mesh", "marks", "lamps", "pools", "bridges"]) {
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
      // A road that runs along a landmark bridge (its deck or approach) takes the model's height.
      // A street that only crosses under it, or a bridge of another road, keeps its own.
      const models = out.map(([x, z]) => world.bridgeDeckAt?.(x, z) ?? null);
      const follows = models.filter(Boolean).length >= 8;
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
        // On a landmark bridge the model's own deck sets the height (and draws the roadway),
        // so the road and its traffic ride on it rather than on a floor beneath it.
        let onModel = 0;
        const open = (k) => !models[k] && (world.waterAt?.(out[k][0], out[k][1]) != null || world.getTerrainHeight(out[k][0], out[k][1]) < 0.2);
        // The mapped bridge can run on past the model's ends: over open water nothing holds it up,
        // so those stretches are dropped; over land it settles onto the ground.
        const segments = [[]];
        out.forEach(([x, z], i) => {
          const model = follows ? models[i] : null;
          if (model) {
            if (model.on) onModel += 1;
            segments.at(-1).push([x, model.y, z]);
            return;
          }
          if (follows) {
            if (open(i)) {
              if (segments.at(-1).length) segments.push([]);
            } else segments.at(-1).push([x, world.getTerrainHeight(x, z) + LIFT, z]);
            return;
          }
          const t = i / Math.max(1, out.length - 1);
          const ramp = Math.min(1, Math.min(t, 1 - t) * 8);
          const level = THREE.MathUtils.lerp(hA, hB, t);
          segments.at(-1).push([x, Math.max(level + LIFT, THREE.MathUtils.lerp(level + LIFT, clearance, ramp)), z]);
        });
        for (const kept of segments) {
          if (kept.length > 1 && kept.some(([x, , z]) => own(x, z))) decks.push({ points: kept, cls: line.c, width: WIDTH[line.c] * 1.1, colour: COLOUR[line.c].clone().lerp(new THREE.Color(0x8a8d90), 0.35), drop: 0.18, hidden: follows && onModel > out.length * 0.5 });
        }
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
        const model = follows ? models[i] : null;
        run.push([x, model ? model.y : world.getTerrainHeight(x, z) + LIFT, z]);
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
    // A landmark bridge draws its own roadway; its lanes below still carry the traffic.
    const deckGeometry = ribbonGeometry(bridges.filter((part) => !part.hidden));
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
        if (this.lamps >= 0.5) {
          // A pool of light on the road under each lamp: from above, the road itself glows.
          const pools = [];
          for (let i = 0; i < lampPositions.length; i += 3) pools.push(lampPositions[i], lampPositions[i + 1] - 0.55, lampPositions[i + 2]);
          const poolGeometry = new THREE.BufferGeometry();
          poolGeometry.setAttribute("position", new THREE.Float32BufferAttribute(pools, 3));
          tile.pools = new THREE.Points(poolGeometry, this.poolPoints());
          tile.pools.frustumCulled = true;
          tile.pools.visible = false;
          tile.pools.renderOrder = 4;
          this.group.add(tile.pools);
        }
      }
    }
    tile.built = majorOnly ? 2 : 1;
    // What the traffic may drive: every ribbon of the car classes, bridge decks included.
    tile.lanes = majorOnly ? [] : [...flat, ...bridges].filter((part) => (part.cls ?? 0) <= 3);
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

  /** The soft warm pool under a streetlamp, sized in the world so a street reads as a lit ribbon. */
  poolPoints() {
    if (this.poolMaterial) return this.poolMaterial;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,206,130,0.55)");
    gradient.addColorStop(0.5, "rgba(255,180,90,0.2)");
    gradient.addColorStop(1, "rgba(255,160,70,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    this.poolMaterial = new THREE.PointsMaterial({
      size: 3.2,
      sizeAttenuation: true,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    return this.poolMaterial;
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
    if (this.poolMaterial) this.poolMaterial.opacity = Math.min(1, night * 1.2);
    for (const tile of this.tiles.values()) {
      if (tile.lamps) tile.lamps.visible = lit;
      if (tile.pools) tile.pools.visible = lit;
    }
    void dt;
  }
}
