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
  hawaii: { walls: [0xeee6d4, 0xf3efe4, 0xd9e2e2, 0xe7d2b8, 0xcfd8c4, 0xf0d9c4, 0xe9c9b0, 0xb9d3d0], roofs: [0x9a4a3a, 0x7b8486, 0x5f6a70, 0xb0623f, 0x6d7b72] },
  "sf-bay": { walls: [0xf0eadc, 0xd7dde2, 0xe8d4cb, 0xc9d2c3, 0xe3dcc6, 0xb9c3d0, 0xd8c4c0, 0xc6d4d8], roofs: [0x6e7478, 0x8a5a48, 0x555c61, 0x9aa0a4] },
  "new-york": { walls: [0xb9a58f, 0xc7b8a2, 0x9d8f80, 0xd2c8b6, 0xa68f7a, 0xb8b2a6], roofs: [0x5a5f63, 0x70767a, 0x4a4f53, 0x82786d] },
  tahoe: { walls: [0x9c7a58, 0xb69874, 0xcfc4ad, 0x7e6a55, 0xd8d2c2, 0x8c9a86], roofs: [0x4a5a4c, 0x5b4a3e, 0x6b6e70, 0x3f4a52] },
  "grand-teton": { walls: [0x9c7a58, 0xb69874, 0xcfc4ad, 0x8a6f52, 0x7a4a38], roofs: [0x4a5a4c, 0x5b4a3e, 0x6b6e70] },
  moab: { walls: [0xd6b996, 0xe2cba9, 0xc79e78, 0xece0cd, 0xd2a07c], roofs: [0x8a4f3a, 0x9c6a50, 0x72706b, 0xb88562] },
  "grand-canyon": { walls: [0x9c7a58, 0xc9b290, 0xd8cfbb], roofs: [0x5b4a3e, 0x6b6e70, 0x8a4f3a] },
  rainier: { walls: [0x9c7a58, 0xb69874, 0xcfc4ad, 0x8a6f52, 0x7a4a38], roofs: [0x4a5a4c, 0x5b4a3e, 0x6b6e70, 0x7b3f35] },
};
const DEFAULT_PALETTE = PALETTES.moab;

/**
 * Wall materials. Each is a cell of one atlas, tiled in the shader: `bay` and
 * `floor` are the metres one window column and one storey span, so a brick wall
 * and a glass tower are scaled to what they really are. A cell shows four bays
 * by four floors. `colours` tint it; the texture itself is only light and dark.
 */
const STYLES = {
  stucco: { cell: 0, bay: 3.5, floor: 3.0, colours: null },
  brick: { cell: 1, bay: 3.0, floor: 3.2, colours: [0x9b4a3a, 0x8a4538, 0xa8604a, 0x7a5a48, 0xb07a5a, 0x93503f] },
  clapboard: { cell: 2, bay: 3.0, floor: 3.0, colours: null, extra: [0x9bb0c0, 0xa9b8a0, 0xf2eee2, 0x8c3a30, 0xc8b88a, 0x7d8f9c, 0xd8c0a0] },
  concrete: { cell: 3, bay: 6.0, floor: 3.6, colours: [0xbfbdb6, 0xa9aaa8, 0xcfcbc0, 0xb4b2aa, 0x9ea09f] },
  glass: { cell: 4, bay: 1.8, floor: 3.9, colours: [0x7f9cb0, 0x6f8ea3, 0x8aa7a0, 0x9fb2c2, 0x8a8070, 0x6c7f8f] },
  banded: { cell: 7, bay: 2.4, floor: 3.9, colours: [0x8fa4b4, 0x7c8f9e, 0xa9b4bb, 0x9a9588, 0x6f8a96] },
  metal: { cell: 5, bay: 6.0, floor: 5.0, colours: [0xc4c8c8, 0xa9b2b8, 0xd6d0bf, 0x8f9aa0, 0xb8c2a8, 0x9aa8b4] },
  stone: { cell: 6, bay: 3.5, floor: 3.5, colours: [0xcfc6b2, 0xbfb59f, 0xd8cdb6, 0xb3a58c, 0xc9b79a] },
};

/** Chances of each wall by region and kind of building, each row summing to 1. */
const MIXES = {
  residential: {
    hawaii: [["stucco", 0.5], ["clapboard", 0.3], ["concrete", 0.2]],
    "sf-bay": [["stucco", 0.45], ["clapboard", 0.4], ["brick", 0.15]],
    "new-york": [["brick", 0.55], ["clapboard", 0.15], ["stucco", 0.2], ["stone", 0.1]],
    tahoe: [["clapboard", 0.75], ["stucco", 0.25]],
    "grand-teton": [["clapboard", 0.8], ["stucco", 0.2]],
    rainier: [["clapboard", 0.8], ["stucco", 0.2]],
    "grand-canyon": [["clapboard", 0.5], ["stucco", 0.5]],
    moab: [["stucco", 0.7], ["clapboard", 0.2], ["stone", 0.1]],
  },
  commercial: {
    "new-york": [["brick", 0.35], ["concrete", 0.25], ["stone", 0.15], ["banded", 0.15], ["glass", 0.1]],
    "sf-bay": [["stucco", 0.3], ["concrete", 0.3], ["brick", 0.2], ["banded", 0.1], ["glass", 0.1]],
    hawaii: [["stucco", 0.35], ["concrete", 0.4], ["banded", 0.15], ["glass", 0.1]],
    default: [["stucco", 0.4], ["concrete", 0.3], ["brick", 0.1], ["clapboard", 0.1], ["banded", 0.1]],
  },
  tower: {
    "new-york": [["glass", 0.3], ["banded", 0.25], ["concrete", 0.2], ["brick", 0.1], ["stone", 0.15]],
    default: [["glass", 0.4], ["banded", 0.3], ["concrete", 0.3]],
  },
  industrial: { default: [["metal", 0.7], ["concrete", 0.3]] },
};

function pick(list, r) {
  let total = 0;
  for (const [name, weight] of list) {
    total += weight;
    if (r < total) return name;
  }
  return list[list.length - 1][0];
}

const ATLAS_COLUMNS = 4;
const ATLAS_ROWS = 2;

function facadeTextures() {
  const size = 64;
  const canvasOf = (paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = size * ATLAS_COLUMNS;
    canvas.height = size * ATLAS_ROWS;
    const context = canvas.getContext("2d");
    for (const style of Object.values(STYLES)) {
      context.save();
      context.translate((style.cell % ATLAS_COLUMNS) * size, Math.floor(style.cell / ATLAS_COLUMNS) * size);
      context.beginPath();
      context.rect(0, 0, size, size);
      context.clip();
      paint(context, style.cell);
      context.restore();
    }
    return canvas;
  };
  const texture = (canvas) => {
    const map = new THREE.CanvasTexture(canvas);
    // Clamped, not repeated: the shader tiles inside each cell itself.
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  };

  // The windows of each material: [x, y, width, height] in a 64 px cell.
  const grid = (columns, rows, x, y, w, h) => {
    const list = [];
    const dx = size / columns;
    const dy = size / rows;
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < columns; c += 1) list.push([c * dx + x, r * dy + y, w, h]);
    return list;
  };
  const WINDOWS = {
    0: grid(4, 4, 3, 4, 10, 8), // stucco: small punched openings
    1: grid(4, 4, 4, 3, 8, 10), // brick: tall sashes
    2: grid(4, 4, 4, 5, 8, 6), // clapboard: trimmed panes
    3: grid(4, 4, 1, 5, 14, 6), // concrete: ribbon windows
    4: grid(8, 4, 0.5, 1, 7, 11), // glass: curtain wall
    5: [[4, 8, 22, 5], [36, 8, 22, 5]], // metal: clerestory
    6: grid(4, 4, 4, 3, 8, 11), // stone: deep tall windows
    7: grid(4, 4, 0, 3, 16, 7), // banded: glazed bands between spandrels
  };

  const paint = (c, cell) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, size, size);
    if (cell === 0) {
      // Stucco: a faint pebbled finish.
      for (let i = 0; i < 90; i += 1) {
        c.fillStyle = hash(i, cell, 5) > 0.5 ? "#f2f2f2" : "#fafafa";
        c.fillRect(hash(i, 1, 6) * size, hash(i, 2, 7) * size, 2, 2);
      }
    } else if (cell === 1) {
      // Brick: courses with staggered joints, each brick a little lighter or darker.
      for (let row = 0; row < 16; row += 1) {
        for (let col = 0; col < 9; col += 1) {
          const tone = 205 + Math.floor(hash(col, row, 11) * 50);
          c.fillStyle = `rgb(${tone},${tone},${tone})`;
          c.fillRect(col * 8 - (row % 2 ? 4 : 0), row * 4, 7, 3);
        }
      }
    } else if (cell === 2) {
      // Clapboard: overlapping boards, each with a shadow line under it.
      for (let row = 0; row < 16; row += 1) {
        c.fillStyle = row % 2 ? "#f4f4f4" : "#fdfdfd";
        c.fillRect(0, row * 4, size, 4);
        c.fillStyle = "#c9c9c9";
        c.fillRect(0, row * 4 + 3, size, 1);
      }
    } else if (cell === 3) {
      // Precast concrete: panel joints at every bay and floor.
      c.fillStyle = "#ececec";
      c.fillRect(0, 0, size, size);
      c.fillStyle = "#c2c2c2";
      for (let i = 0; i < 4; i += 1) {
        c.fillRect(i * 16, 0, 1, size);
        c.fillRect(0, i * 16, size, 1);
      }
    } else if (cell === 4) {
      // Curtain wall: glass, mullions every bay and a spandrel at each floor.
      c.fillStyle = "#c4ccd2";
      c.fillRect(0, 0, size, size);
      c.fillStyle = "#f4f4f4";
      for (let i = 0; i < 8; i += 1) c.fillRect(i * 8, 0, 1, size);
      for (let i = 0; i < 4; i += 1) c.fillRect(0, i * 16 + 12, size, 4);
    } else if (cell === 5) {
      // Corrugated metal: vertical ribs.
      for (let i = 0; i < 32; i += 1) {
        c.fillStyle = i % 2 ? "#dedede" : "#f6f6f6";
        c.fillRect(i * 2, 0, 2, size);
      }
    } else if (cell === 6) {
      // Cut stone: coursed blocks.
      c.fillStyle = "#f0f0f0";
      c.fillRect(0, 0, size, size);
      c.fillStyle = "#cfcfcf";
      for (let row = 0; row < 8; row += 1) {
        c.fillRect(0, row * 8, size, 1);
        for (let col = 0; col < 4; col += 1) c.fillRect(col * 16 + (row % 2 ? 8 : 0), row * 8, 1, 8);
      }
    } else {
      // Banded: pale spandrels between ribbons of glass.
      c.fillStyle = "#f2f2f2";
      c.fillRect(0, 0, size, size);
    }
    const dark = cell === 4 ? "#8798a6" : cell === 7 ? "#6f7f8c" : "#7d8b98";
    c.fillStyle = dark;
    for (const [x, y, w, h] of WINDOWS[cell]) c.fillRect(x, y, w, h);
    if (cell === 2) {
      // White trim round each pane.
      c.fillStyle = "#ffffff";
      for (const [x, y, w, h] of WINDOWS[cell]) {
        c.fillRect(x - 1, y - 1, w + 2, 1);
        c.fillRect(x - 1, y + h, w + 2, 1);
      }
    }
    if (cell === 1 || cell === 6) {
      // A sill and a lintel in pale stone.
      c.fillStyle = "#fafafa";
      for (const [x, y, w, h] of WINDOWS[cell]) {
        c.fillRect(x - 1, y - 1, w + 2, 1);
        c.fillRect(x - 1, y + h, w + 2, 1);
      }
    }
  };

  // At night a minority are lit, each its own warmth and brightness, so a
  // facade reads as scattered windows rather than one even glow. Offices and
  // glass towers keep more on than houses; warehouses almost none.
  const LIT = { 0: 0.34, 1: 0.34, 2: 0.4, 3: 0.5, 4: 0.55, 5: 0.12, 6: 0.4, 7: 0.55 };
  const glow = (c, cell) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, size, size);
    WINDOWS[cell].forEach(([x, y, w, h], i) => {
      if (hash(i, cell, 91) > LIT[cell]) return;
      const warm = hash(i, cell, 92);
      const level = 0.45 + 0.55 * hash(i, cell, 93);
      const cool = cell === 4 || cell === 7;
      const r = Math.round((cool && warm > 0.5 ? 205 : 255) * level);
      const g = Math.round((warm < 0.75 ? 205 : 225) * level);
      const bl = Math.round((cool && warm > 0.5 ? 235 : warm < 0.75 ? 130 : 215) * level);
      c.fillStyle = `rgb(${r},${g},${bl})`;
      c.fillRect(x, y, w, h);
    });
  };

  return { map: texture(canvasOf(paint)), glow: texture(canvasOf(glow)) };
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
    this.styles = [];
    this.lits = [];
    // Which wall material the next triangles belong to (an atlas cell).
    this.cell = 0;
    // How lit this building's windows are at night, 0..1.2: some are dark, some blaze.
    this.occupancy = 1;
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
      this.styles.push(this.cell);
      this.lits.push(this.occupancy);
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
    geometry.setAttribute("aStyle", new THREE.Float32BufferAttribute(this.styles, 1));
    geometry.setAttribute("aLit", new THREE.Float32BufferAttribute(this.lits, 1));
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
    this.regionId = "";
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
    this.regionId = region.id;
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
    // One atlas holds every wall material. Each triangle names its cell and the
    // shader tiles that cell by the fractional part of the wall's own UVs. The
    // gradients come from the unwrapped UVs, so the mip level does not jump at
    // the seam between one tile and the next.
    this.wallMaterial.customProgramCacheKey = () => "building-atlas";
    this.wallMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aStyle;\nattribute float aLit;\nvarying float vStyle;\nvarying float vLit;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStyle = aStyle;\nvLit = aLit;");
      const atlas = "vec2(" + ATLAS_COLUMNS.toFixed(1) + ", " + ATLAS_ROWS.toFixed(1) + ")";
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vStyle;\nvarying float vLit;")
        .replace(
          "#include <map_fragment>",
          `vec2 atlasCell = vec2(floor(mod(vStyle + 0.5, ${ATLAS_COLUMNS.toFixed(1)})), floor((vStyle + 0.5) / ${ATLAS_COLUMNS.toFixed(1)}));
          vec2 atlasUv = (atlasCell + clamp(fract(vMapUv), 0.004, 0.996)) / ${atlas};
          vec2 atlasDx = dFdx(vMapUv) / ${atlas};
          vec2 atlasDy = dFdy(vMapUv) / ${atlas};
          diffuseColor *= textureGrad(map, atlasUv, atlasDx, atlasDy);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          "totalEmissiveRadiance *= textureGrad(emissiveMap, atlasUv, atlasDx, atlasDy).rgb * vLit;",
        );
    };
    this.roofMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  }

  /** What the building is, from its size alone: houses, shops and offices, sheds, towers. */
  kindOf(b) {
    const area = b.w * b.d;
    if (b.h >= 2.5) return "tower";
    if ((area >= 1.6 && b.h < 1.6) || (area > 3.5 && b.h < 2.2)) return "industrial";
    if (b.h >= 1.0 || area >= 1.2) return "commercial";
    return "residential";
  }

  /** A wall material and its tint, seeded from the building so a street keeps its character. */
  wallFor(b, kind) {
    const mixes = MIXES[kind];
    const name = pick(mixes[this.regionId] ?? mixes.default ?? MIXES.commercial.default, hash(b.x, b.z, 30));
    const style = STYLES[name];
    const list = style.colours ?? (name === "clapboard" && hash(b.x, b.z, 31) < 0.55 ? style.extra : this.palette.walls);
    const colour = new THREE.Color(list[Math.floor(hash(b.x, b.z, 1) * list.length)]);
    // A little drift in lightness, so neighbours cut from one palette still differ.
    colour.offsetHSL(0, 0, (hash(b.x, b.z, 32) - 0.5) * 0.08);
    return { style, colour };
  }

  buildTile(tile, far = false) {
    this.materials();
    tile.far = far;
    const world = this.world;
    const walls = new Mesher();
    const roofs = new Mesher();
    const roofColour = new THREE.Color();
    const unitColour = new THREE.Color();
    let shown = 0;
    // Medium and Low skip the rooftop plant and courtyards: the walls and roofs
    // keep their variety, the triangle count stays near what it was.
    const lite = this.keep < 0.9;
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
      // Points in the building's own frame, turned into world space.
      const at = (u, v) => [b.x + u * cos - v * sin, b.z + u * sin + v * cos];
      let base = -Infinity;
      let wet = false;
      for (const [x, z] of [at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd), [b.x, b.z]]) {
        base = Math.max(base, world.getTerrainHeight(x, z));
        if (world.waterAt?.(x, z) != null) wet = true;
      }
      if (wet) continue;
      const bottom = base - 0.25;
      const full = Math.min(Math.max(b.h, 0.3), 20);
      const kind = this.kindOf(b);
      const { style, colour } = this.wallFor(b, kind);
      // Tall blocks are a touch greyer where the tint is a plain wall colour.
      if (kind === "tower" && !style.colours) colour.lerp(new THREE.Color(0x9fb0c0), 0.5);
      roofColour.setHex(this.palette.roofs[Math.floor(hash(b.x, b.z, 2) * this.palette.roofs.length)]);
      if (kind !== "residential") roofColour.setHex([0x8b9094, 0x7a7f83, 0x9a9c9a, 0x6f7478][Math.floor(hash(b.x, b.z, 33) * 4)]);

      // The building as a few boxes in its own frame: [u0, u1, v0, v1, from, to] with
      // heights above `bottom`. Most are one; some are L- or U-shaped, and towers step back.
      const parts = [];
      const r = hash(b.x, b.z, 40);
      const area = b.w * b.d;
      if (far || (kind === "industrial") || (kind === "residential" && area < 0.5)) {
        parts.push([-hw, hw, -hd, hd, 0, full]);
      } else if (kind === "tower") {
        if (r < 0.55 && full > 3) {
          // A podium, then the shaft set back from the street.
          const slab = full * (0.5 + 0.2 * hash(b.x, b.z, 41));
          const inset = 0.16 + 0.1 * hash(b.x, b.z, 42);
          parts.push([-hw, hw, -hd, hd, 0, slab]);
          parts.push([-hw * (1 - inset), hw * (1 - inset), -hd * (1 - inset), hd * (1 - inset), slab, full]);
        } else parts.push([-hw, hw, -hd, hd, 0, full]);
      } else if (r < 0.3 && area > 0.45 && Math.max(b.w / b.d, b.d / b.w) < 2.4) {
        // L: a bar along the back and a wing, the wing a little lower.
        const cut = 0.45 + 0.15 * hash(b.x, b.z, 43);
        const wing = full * (kind === "residential" ? 0.8 : 0.65 + 0.2 * hash(b.x, b.z, 44));
        const side = hash(b.x, b.z, 45) < 0.5 ? -1 : 1;
        parts.push([-hw, hw, -hd, -hd + b.d * cut, 0, full]);
        parts.push(side < 0 ? [-hw, -hw + b.w * 0.45, -hd + b.d * cut, hd, 0, wing] : [hw - b.w * 0.45, hw, -hd + b.d * cut, hd, 0, wing]);
      } else if (!lite && r > 0.88 && kind === "commercial" && area > 1.4) {
        // U round a courtyard: a back bar and two arms.
        const bar = b.d * 0.38;
        const arm = b.w * 0.28;
        parts.push([-hw, hw, -hd, -hd + bar, 0, full]);
        parts.push([-hw, -hw + arm, -hd + bar, hd, 0, full * 0.9]);
        parts.push([hw - arm, hw, -hd + bar, hd, 0, full * 0.9]);
      } else parts.push([-hw, hw, -hd, hd, 0, full]);

      walls.cell = style.cell;
      // Night: a few buildings dark, most a scatter of windows, offices and towers brightest.
      const occ = hash(b.x, b.z, 80);
      walls.occupancy = kind === "industrial" ? 0.25 + 0.4 * occ
        : kind === "tower" ? 0.7 + 0.5 * occ
        : occ < 0.14 ? 0.12 : 0.45 + 0.7 * hash(b.x, b.z, 81);
      const uScale = 10 / (style.bay * 4);
      const vScale = 10 / (style.floor * 4);
      const lift = (p, y) => [p[0], y, p[1]];
      parts.forEach(([u0, u1, v0, v1, from, to], index) => {
        const y0 = bottom + from;
        const y1 = base + to;
        if (y1 <= y0 + 0.05) return;
        const pts = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
        // What is drawn is what can be hit: the footprint a hair inside the walls
        // and the top a hair under the roof, so skimming a rooftop is forgiven.
        world.solids?.addPolygon(`b:${tile.key}`, pts, y0, y1, { shrink: 0.1, lower: 0.12 });
        for (let i = 0; i < 4; i += 1) {
          const p = pts[i];
          const q = pts[(i + 1) % 4];
          walls.quad(lift(q, y0), lift(p, y0), lift(p, y1), lift(q, y1), colour, uScale, vScale,
            Math.floor(hash(b.x, b.z, 10 + i + index * 4) * 4) / 4, Math.floor(hash(b.x, b.z, 20 + i + index * 4) * 4) / 4);
        }
        const pw = Math.abs(u1 - u0);
        const pd = Math.abs(v1 - v0);
        // Houses get a pitched roof most of the time; everything else is flat.
        const pitched = kind === "residential" && !far && pw * pd > 0.1 && hash(b.x, b.z, 4 + index) >= 0.25;
        if (!pitched) {
          roofs.quad(lift(pts[0], y1), lift(pts[3], y1), lift(pts[2], y1), lift(pts[1], y1), roofColour);
          if (!far && !lite && kind !== "residential" && pw * pd > 0.5 && !(kind === "tower" && parts.length > 1 && index === 0)) {
            // Rooftop plant: a lift motor-room, a few air handlers, a water tank.
            const units = kind === "tower" ? 1 : 1 + Math.floor(hash(b.x, b.z, 50 + index) * 2.99);
            for (let k = 0; k < units; k += 1) {
              const big = kind === "tower" && k === 0;
              const uw = Math.min(pw * 0.3, (big ? 0.35 : 0.14) + 0.18 * hash(b.x, b.z, 51 + k + index));
              const ud = Math.min(pd * 0.3, (big ? 0.3 : 0.12) + 0.14 * hash(b.x, b.z, 55 + k + index));
              const hu = uw / 2;
              const hv = ud / 2;
              const cu = (u0 + u1) / 2 + (hash(b.x, b.z, 60 + k + index) - 0.5) * (pw - uw) * 0.8;
              const cv = (v0 + v1) / 2 + (hash(b.x, b.z, 65 + k + index) - 0.5) * (pd - ud) * 0.8;
              const rise = big ? 0.32 + 0.2 * hash(b.x, b.z, 70) : 0.1 + 0.14 * hash(b.x, b.z, 71 + k);
              unitColour.setHex([0xa9adaf, 0x8f9496, 0xb9bcbc, 0x7d8387][Math.floor(hash(b.x, b.z, 72 + k) * 4)]);
              const c4 = [at(cu - hu, cv - hv), at(cu + hu, cv - hv), at(cu + hu, cv + hv), at(cu - hu, cv + hv)];
              const top = y1 + rise;
              roofs.quad(lift(c4[0], top), lift(c4[3], top), lift(c4[2], top), lift(c4[1], top), unitColour);
              for (let i = 0; i < 4; i += 1) {
                const p = c4[i];
                const q = c4[(i + 1) % 4];
                roofs.quad(lift(q, y1), lift(p, y1), lift(p, top), lift(q, top), unitColour);
              }
            }
          }
        } else {
          const shape = pw / pd > 1.5 || pd / pw > 1.5 ? 1 : 2;
          const long = pw >= pd;
          if (shape === 1) {
            // Gable along the long side.
            const rise = Math.min(pw, pd) * 0.35;
            const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
            const m1 = long ? mid(pts[0], pts[3]) : mid(pts[0], pts[1]);
            const m2 = long ? mid(pts[1], pts[2]) : mid(pts[3], pts[2]);
            const ridge1 = lift(m1, y1 + rise);
            const ridge2 = lift(m2, y1 + rise);
            if (long) {
              roofs.quad(lift(pts[0], y1), ridge1, ridge2, lift(pts[1], y1), roofColour);
              roofs.quad(lift(pts[3], y1), lift(pts[2], y1), ridge2, ridge1, roofColour);
              roofs.tri(lift(pts[0], y1), lift(pts[3], y1), ridge1, roofColour);
              roofs.tri(lift(pts[1], y1), ridge2, lift(pts[2], y1), roofColour);
            } else {
              roofs.quad(lift(pts[0], y1), lift(pts[3], y1), ridge2, ridge1, roofColour);
              roofs.quad(lift(pts[1], y1), ridge1, ridge2, lift(pts[2], y1), roofColour);
              roofs.tri(lift(pts[0], y1), ridge1, lift(pts[1], y1), roofColour);
              roofs.tri(lift(pts[3], y1), lift(pts[2], y1), ridge2, roofColour);
            }
          } else {
            // Hip: a pyramid.
            const apex = lift(at((u0 + u1) / 2, (v0 + v1) / 2), y1 + Math.min(pw, pd) * 0.4);
            for (let i = 0; i < 4; i += 1) roofs.tri(lift(pts[(i + 1) % 4], y1), lift(pts[i], y1), apex, roofColour);
          }
        }
      });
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
