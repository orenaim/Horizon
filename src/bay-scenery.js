import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BuildingTextures, buildStructure } from "./airport-buildings.js";
import { LandmarkBridges } from "./bridge-models.js";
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
    this.bridges?.dispose();
    this.bridges = null;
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
    this.bridges = new LandmarkBridges(this, "sf-bay", lamps);
    this.group.add(this.bridges);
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
    this.bridges?.update(this.world.nightLevel ?? 0);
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
