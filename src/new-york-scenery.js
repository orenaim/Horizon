import * as THREE from "three";
import {
  BayScenery,
  M,
  merge,
  solid,
} from "./bay-scenery.js";
import { LandmarkBridges } from "./bridge-models.js";
import { Liberty } from "./liberty.js";
import { BuildingTextures } from "./airport-buildings.js";

/**
 * New York Harbor's set pieces: the six great bridges, the skyline (every
 * building of 60 m and over, with lit windows at night), the Empire State,
 * Chrysler and One World Trade crowns, the Statue of Liberty, and a handful of
 * small places worth finding (the Unisphere, two lighthouses, Yankee Stadium
 * and the Intrepid).
 *
 * Baked data is `scripts/build-ny-scenery.mjs` (© OpenStreetMap contributors,
 * ODbL): bridge axes and tall footprints. Liberty uses two local GLBs.
 * Heights of 60 m and under are the streamed town tiles' job (`buildings.js`).
 * One world unit is ten metres.
 */

// Towers that are modelled by hand: where they are, the height the baked
// footprint is cut to (the rest is the crown), and what is added on top.
const CROWNS = [
  { id: "esb", lat: 40.7484, lon: -73.9857, roofM: 320 },
  { id: "chrysler", lat: 40.7516, lon: -73.9755, roofM: 244 },
  { id: "wtc", lat: 40.7127, lon: -74.0134, roofM: 417 },
];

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
    this.trimCrowns();

    const lamps = [];
    this.bridges = new LandmarkBridges(this, "new-york", lamps);
    this.group.add(this.bridges);
    this.buildSkyline();
    this.crowns(lamps);
    this.liberty = new Liberty(this, lamps);
    this.group.add(this.liberty);
    this.smallPlaces(lamps);
    this.buildLamps(lamps);
  }

  /** Cuts the three hand-finished towers down to where their crowns start. */
  trimCrowns() {
    for (const crown of CROWNS) {
      const [cx, cz] = this.at(crown.lat, crown.lon);
      let best = null;
      for (const building of this.data.downtown ?? []) {
        const ring = building.polygon;
        const x = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
        const z = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
        const d = Math.hypot(x - cx, z - cz);
        if (d < 12 && building.heightM >= 150 && (!best || d < best.d)) best = { d, building };
      }
      crown.found = best?.building ?? null;
      if (best) best.building.heightM = Math.min(best.building.heightM, crown.roofM);
    }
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

  /** The tower tops people look for. */
  crowns(lamps) {
    const parts = [];
    const silver = 0xdde1e4;
    const stone = 0xd7d2c4;
    const place = (crown) => {
      const [x, z] = this.at(crown.lat, crown.lon);
      return { x, z, base: this.ground(x, z) - 0.3, top: this.ground(x, z) - 0.3 + crown.roofM * M };
    };

    // Empire State Building: the setbacks, the lantern and the mast.
    const esb = place(CROWNS[0]);
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), stone, esb.x, esb.top + 1.25, esb.z, 0, 0.51, 0, 5.2, 2.5, 3.4));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), stone, esb.x, esb.top + 3.4, esb.z, 0, 0.51, 0, 3.4, 1.8, 2.2));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), stone, esb.x, esb.top + 5.1, esb.z, 0, 0.51, 0, 1.9, 1.6, 1.9));
    parts.push(solid(new THREE.CylinderGeometry(0.16, 0.5, 2.4, 8), silver, esb.x, esb.top + 6.9, esb.z));
    const solids = this.world.solids;
    solids?.addBox("scenery", { x: esb.x, z: esb.z, yaw: 0.51, hw: 2.4, hd: 1.5, base: esb.top, top: esb.top + 2.5 });
    solids?.addBox("scenery", { x: esb.x, z: esb.z, yaw: 0.51, hw: 1.6, hd: 1.0, base: esb.top + 2.5, top: esb.top + 4.2 });
    solids?.addBox("scenery", { x: esb.x, z: esb.z, yaw: 0.51, hw: 0.9, hd: 0.9, base: esb.top + 4.2, top: esb.top + 5.9 });
    solids?.addBox("scenery", { x: esb.x, z: esb.z, yaw: 0, hw: 0.25, hd: 0.25, base: esb.top + 5.9, top: esb.top + 13 });
    parts.push(solid(new THREE.CylinderGeometry(0.03, 0.05, 6.2, 5), silver, esb.x, esb.top + 10.2, esb.z));
    lamps.push([esb.x, esb.top + 13.4, esb.z, 1, 0.1, 0.1, "beacon"]);

    // Chrysler: stepped stainless arches, one inside the next, and the needle.
    const chrysler = place(CROWNS[1]);
    for (let k = 0; k < 4; k += 1) {
      const radius = 1.9 - k * 0.38;
      parts.push(solid(new THREE.ConeGeometry(1, 1, 4, 1), silver, chrysler.x, chrysler.top + 0.95 + k * 0.62, chrysler.z, 0, 0.51 + Math.PI / 4, 0, radius * 1.1, 1.9, radius * 1.1));
    }
    parts.push(solid(new THREE.CylinderGeometry(0.02, 0.07, 3.4, 5), silver, chrysler.x, chrysler.top + 5.6, chrysler.z));
    solids?.addBox("scenery", { x: chrysler.x, z: chrysler.z, yaw: 0.51, hw: 1.1, hd: 1.1, base: chrysler.top, top: chrysler.top + 2.4 });
    solids?.addBox("scenery", { x: chrysler.x, z: chrysler.z, yaw: 0, hw: 0.2, hd: 0.2, base: chrysler.top + 2.4, top: chrysler.top + 7.3 });
    lamps.push([chrysler.x, chrysler.top + 7.4, chrysler.z, 1, 0.1, 0.1, "beacon"]);

    // One World Trade Center: the tapering shaft and the spire to 1,776 ft.
    const wtc = place(CROWNS[2]);
    parts.push(solid(new THREE.CylinderGeometry(0.9, 2.9, 12.2, 8), 0xc9d3dc, wtc.x, wtc.top + 6.1, wtc.z, 0, 0, 0));
    parts.push(solid(new THREE.CylinderGeometry(0.05, 0.14, 11, 6), 0xf0f2f3, wtc.x, wtc.top + 17.7, wtc.z));
    solids?.addBox("scenery", { x: wtc.x, z: wtc.z, yaw: 0, hw: 1.8, hd: 1.8, base: wtc.top, top: wtc.top + 12.2 });
    solids?.addBox("scenery", { x: wtc.x, z: wtc.z, yaw: 0, hw: 0.2, hd: 0.2, base: wtc.top + 12.2, top: wtc.top + 23.2 });
    lamps.push([wtc.x, wtc.top + 23.4, wtc.z, 1, 0.1, 0.1, "beacon"]);
    lamps.push([wtc.x, wtc.top + 12.4, wtc.z, 1, 0.95, 0.8, "lamp"]);

    this.mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.55 }), "ny-crowns");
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
