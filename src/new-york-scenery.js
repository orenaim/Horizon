import * as THREE from "three";
import {
  BayScenery,
  merge,
  solid,
} from "./bay-scenery.js";
import { LandmarkTowers } from "./landmark-towers.js";
import { LandmarkBridges } from "./bridge-models.js";
import { Liberty } from "./liberty.js";
import { BuildingTextures } from "./airport-buildings.js";

/**
 * New York Harbor's set pieces: the six great bridges, the skyline (every
 * building of 60 m and over, with lit windows at night), eight landmark
 * buildings, the Statue of Liberty, and a handful of
 * small places worth finding (the Unisphere, two lighthouses, Yankee Stadium
 * and the Intrepid).
 *
 * Baked data is `scripts/build-ny-scenery.mjs` (© OpenStreetMap contributors,
 * ODbL): bridge axes and tall footprints. Liberty uses two local GLBs.
 * Heights of 60 m and under are the streamed town tiles' job (`buildings.js`).
 * One world unit is ten metres.
 */

/** A window grid that matches the lit one, so the glow lands in the panes. */
function windowTextures() {
  const size = 128;
  const cells = 4;
  const cell = size / cells;
  const hash = (a, b, k) => {
    let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(k + 1, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const make = (paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    paint(canvas.getContext("2d"));
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const map = make((c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, size, size);
    c.fillStyle = "#7f8f9c";
    for (let row = 0; row < cells; row += 1) for (let col = 0; col < cells; col += 1) c.fillRect(col * cell + 4, row * cell + 5, cell - 8, cell - 10);
  });
  const glow = make((c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, size, size);
    for (let row = 0; row < cells; row += 1) {
      for (let col = 0; col < cells; col += 1) {
        if (hash(col, row, 7) > 0.3) continue;
        const level = 0.5 + 0.5 * hash(col, row, 8);
        const warm = hash(col, row, 9) < 0.7;
        c.fillStyle = `rgb(${Math.round(255 * level)},${Math.round((warm ? 208 : 228) * level)},${Math.round((warm ? 140 : 226) * level)})`;
        c.fillRect(col * cell + 4, row * cell + 5, cell - 8, cell - 10);
      }
    }
  });
  // One texture tile is 4 bays by 4 floors; the walls are UV-mapped one bay by one floor.
  map.repeat.set(0.25, 0.25);
  glow.repeat.set(0.25, 0.25);
  return { map, glow };
}

export class NewYorkScenery extends BayScenery {
  constructor(world) {
    super(world);
    this.group.name = "new-york-scenery";
    this.towerMaterial = null;
    this.windows = null;
  }

  disposeGroup() {
    this.liberty?.dispose();
    this.liberty = null;
    super.disposeGroup();
    this.towerMaterial = null;
    this.windows?.map.dispose();
    this.windows?.glow.dispose();
    this.windows = null;
  }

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
    this.data = data ?? { bridges: [], downtown: [] };
    this.metadata = metadata;
    this.disposeGroup();
    this.textures ??= new BuildingTextures();

    const lamps = [];
    this.bridges = new LandmarkBridges(this, "new-york", lamps);
    this.group.add(this.bridges);
    // Roads built before the bridges existed are rebuilt on the decks.
    this.world.roads?.rebuild();
    this.towers = new LandmarkTowers(this, "new-york", lamps);
    this.group.add(this.towers);
    this.buildSkyline();
    this.liberty = new Liberty(this, lamps);
    this.group.add(this.liberty);
    this.smallPlaces(lamps);
    this.buildLamps(lamps);
  }

  // -- Skyline ------------------------------------------------------------------

  /** Towers take lit windows: a facade whose panes glow with the dark. */
  addBuildings(walls, roofs, name, kind = "building") {
    this.windows ??= windowTextures();
    this.towerMaterial ??= new THREE.MeshLambertMaterial({
      map: this.windows.map,
      vertexColors: true,
      emissive: 0xffffff,
      emissiveMap: this.windows.glow,
      emissiveIntensity: 0,
    });
    const wallMesh = this.mesh(merge(walls), this.towerMaterial, `${name}-walls`);
    const roofMesh = this.mesh(
      merge(roofs),
      new THREE.MeshStandardMaterial({ map: this.textures.roof("flat"), vertexColors: true, roughness: 0.95 }),
      `${name}-roofs`,
    );
    void kind;
    return [wallMesh, roofMesh];
  }

  // -- Small places ---------------------------------------------------------------

  smallPlaces(lamps) {
    const parts = [];
    const ground = (lat, lon) => {
      const [x, z] = this.at(lat, lon);
      return { x, z, y: Math.max(this.world.getTerrainHeight(x, z), 0) };
    };

    // Unisphere: a 42 m steel globe, drawn bigger, ringed by three orbits.
    const uni = ground(40.7467, -73.8458);
    parts.push(solid(new THREE.SphereGeometry(1, 14, 10), 0xc8d0d6, uni.x, uni.y + 3.4, uni.z, 0, 0, 0, 2.1, 2.1, 2.1));
    for (const tilt of [0.3, 0.9, 1.5]) parts.push(solid(new THREE.TorusGeometry(2.7, 0.07, 4, 24), 0xa9b2b9, uni.x, uni.y + 3.8, uni.z, tilt, tilt * 2, 0));
    parts.push(solid(new THREE.CylinderGeometry(3.4, 3.4, 0.2, 20), 0x7fa3b8, uni.x, uni.y + 0.15, uni.z));

    // Little Red Lighthouse, under the bridge.
    const little = ground(40.8497, -73.9473);
    parts.push(solid(new THREE.CylinderGeometry(0.28, 0.4, 1.3, 8), 0xc3382b, little.x, little.y + 0.65, little.z));
    parts.push(solid(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 8), 0x2b2b2d, little.x, little.y + 1.35, little.z));
    parts.push(solid(new THREE.ConeGeometry(0.3, 0.25, 8), 0xa72f24, little.x, little.y + 1.55, little.z));

    // Robbins Reef Light: a cast-iron house on a stone base in open water.
    const reef = ground(40.6567, -74.0653);
    parts.push(solid(new THREE.CylinderGeometry(1.0, 1.2, 0.6, 12), 0x5d5f60, reef.x, 0.1, reef.z));
    parts.push(solid(new THREE.CylinderGeometry(0.55, 0.7, 1.5, 10), 0x8a3f33, reef.x, 1.15, reef.z));
    parts.push(solid(new THREE.CylinderGeometry(0.3, 0.45, 0.8, 10), 0xe8e4da, reef.x, 2.1, reef.z));
    parts.push(solid(new THREE.ConeGeometry(0.34, 0.3, 8), 0x2c2d2f, reef.x, 2.65, reef.z));
    lamps.push([reef.x, 2.4, reef.z, 1, 0.95, 0.75, "beacon"]);
    lamps.push([little.x, little.y + 1.45, little.z, 1, 0.3, 0.2, "beacon"]);

    // Yankee Stadium: a 22 m bowl of limestone around a green field.
    const yankee = ground(40.8296, -73.9262);
    const bowl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
    parts.push(solid(bowl, 0xd9d3c3, yankee.x, yankee.y + 1.1, yankee.z, 0, 0, 0, 10, 2.2, 9.2));
    parts.push(solid(new THREE.CylinderGeometry(1, 1, 1, 18), 0x5d9a55, yankee.x, yankee.y + 0.1, yankee.z, 0, 0, 0, 8.6, 0.2, 7.8));

    // Intrepid: a carrier alongside Pier 86 with her flight deck and island.
    const intrepid = ground(40.7646, -73.9996);
    const heading = (119 * Math.PI) / 180;
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), 0x7e868b, intrepid.x, 0.9, intrepid.z, 0, -heading + Math.PI / 2, 0, 27, 1.8, 4.2));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), 0x6e777c, intrepid.x + Math.sin(heading) * 0.8, 2.3, intrepid.z - Math.cos(heading) * 0.8, 0, -heading + Math.PI / 2, 0, 3.4, 1.9, 0.9));

    this.mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }), "ny-places");
  }

  update(time) {
    super.update(time);
    this.liberty?.update(this.world.camera, this.world.nightLevel ?? 0);
    if (this.towerMaterial) {
      const night = this.world.nightLevel ?? 0;
      this.towerMaterial.emissiveIntensity = night > 0.05 ? Math.min(1, night * 1.1) * 0.7 : 0;
    }
  }
}
