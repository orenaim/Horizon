import * as THREE from "three";
import {
  BayScenery,
  M,
  bridgeTower,
  cableCurve,
  merge,
  resample,
  ribbon,
  smooth,
  solid,
  tube,
} from "./bay-scenery.js";
import { BuildingTextures } from "./airport-buildings.js";

/**
 * New York Harbor's set pieces: the six great bridges, the skyline (every
 * building of 60 m and over, with lit windows at night), the Empire State,
 * Chrysler and One World Trade crowns, the Statue of Liberty, and a handful of
 * small places worth finding (the Unisphere, two lighthouses, Yankee Stadium
 * and the Intrepid).
 *
 * Baked data is `scripts/build-ny-scenery.mjs` (© OpenStreetMap contributors,
 * ODbL): bridge axes and tall footprints. Everything else is procedural.
 * Heights of 60 m and under are the streamed town tiles' job (`buildings.js`).
 * One world unit is ten metres.
 */

// What the bridges are made of. Metres, from the published figures. `deck` is
// the roadway's height over the water, `tower` the tower top, `main` the
// suspended span between the towers.
const BRIDGES = {
  "Brooklyn Bridge": { kind: "suspension", main: 486, tower: 84, deck: 41, width: 2.6, truss: 0.7, color: 0xb4a48c, cable: 0x6d6459, towers: { span: 0.62, leg: 0.75, depth: 1.5, struts: 2, color: 0xa89880 } },
  "Manhattan Bridge": { kind: "suspension", main: 448, tower: 102, deck: 41, width: 3.4, truss: 1.0, color: 0x9aa7b0, cable: 0x7d8991, towers: { span: 0.9, leg: 0.5, depth: 0.9, struts: 4, color: 0x8996a0 } },
  "Williamsburg Bridge": { kind: "suspension", main: 488, tower: 100, deck: 40, width: 3.6, truss: 1.0, color: 0x8fa09b, cable: 0x76837f, towers: { span: 0.95, leg: 0.5, depth: 0.9, struts: 4, color: 0x7f908c } },
  "George Washington Bridge": { kind: "suspension", main: 1067, tower: 184, deck: 65, width: 3.8, truss: 0.9, lower: true, color: 0xb9c0c5, cable: 0x9ba3a8, towers: { span: 1.1, leg: 0.5, depth: 0.9, struts: 6, color: 0xaab1b6 } },
  "Verrazzano-Narrows Bridge": { kind: "suspension", main: 1298, tower: 211, deck: 69, width: 4.0, truss: 0.9, lower: true, color: 0xaeb7bd, cable: 0x959fa5, towers: { span: 1.15, leg: 0.5, depth: 0.9, struts: 6, color: 0x9fa9af } },
  "Queensboro Bridge": { kind: "cantilever", main: 0, tower: 76, deck: 40, width: 3.4, truss: 1.2, color: 0xa3adb3, cable: 0x8b959b },
};

// Towers that are modelled by hand: where they are, the height the baked
// footprint is cut to (the rest is the crown), and what is added on top.
const CROWNS = [
  { id: "esb", lat: 40.7484, lon: -73.9857, roofM: 320 },
  { id: "chrysler", lat: 40.7516, lon: -73.9755, roofM: 244 },
  { id: "wtc", lat: 40.7127, lon: -74.0134, roofM: 417 },
];

const COPPER_GREEN = 0x78ab9c;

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
    const hang = [];
    for (const bridge of this.data.bridges ?? []) this.bridge(bridge, lamps, hang);
    this.hangers(hang);
    this.buildSkyline();
    this.crowns(lamps);
    this.liberty(lamps);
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

  // -- Bridges ------------------------------------------------------------------

  bridge(bridge, lamps, hang) {
    const spec = BRIDGES[bridge.name];
    if (!spec) return;
    const a = bridge.a;
    const b = bridge.b;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 4) return;
    const dir = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const right = [-dir[1], dir[0]];
    const yaw = Math.atan2(-dir[0], -dir[1]);
    const totalM = length / M;
    const track = resample([a, b], 1.5);
    const count = track.points.length;
    const parts = [];
    const deckTop = spec.deck * M;
    const towerTop = spec.tower * M;

    const mainM = Math.min(spec.main, totalM * 0.7);
    const sideM = Math.max(0, (totalM - mainM) / 2);
    const towerAt = [sideM, sideM + mainM];
    const along = (metres) => [a[0] + dir[0] * metres * M, a[1] + dir[1] * metres * M];

    const deckHeight = (i) => {
      const d = (i / (count - 1)) * totalM;
      const [x, z] = track.points[i];
      const floor = this.ground(x, z) + 0.5;
      const lift = Math.min(smooth(0, Math.max(60, sideM * 0.85), d), smooth(totalM, totalM - Math.max(60, sideM * 0.85), d));
      return Math.max(floor, deckTop * lift + floor * (1 - lift));
    };
    parts.push(ribbon(track.points, spec.width, 0.35, deckHeight, spec.color));
    // The stiffening truss under the deck, and a lower deck where there is one.
    parts.push(ribbon(track.points, spec.width * 0.82, spec.truss, (i) => deckHeight(i) - 0.35, spec.color));
    if (spec.lower) parts.push(ribbon(track.points, spec.width * 0.9, 0.3, (i) => deckHeight(i) - 1.3, spec.color));

    if (spec.kind === "suspension") {
      const style = spec.towers;
      const towers = towerAt.map((metres) => {
        const [x, z] = along(metres);
        parts.push(...bridgeTower({ x, z, yaw, base: -0.4, top: towerTop, span: style.span, leg: style.leg, depth: style.depth, color: style.color, struts: style.struts, solids: this.world.solids }));
        lamps.push([x, towerTop + 0.5, z, 1, 0.1, 0.1, "beacon"]);
        return { x, z };
      });
      const sag = Math.max(1.2, towerTop - deckTop - 0.5);
      for (const side of [-1, 1]) {
        const off = [right[0] * side * style.span, right[1] * side * style.span];
        const top = towers.map(({ x, z }) => new THREE.Vector3(x + off[0], towerTop, z + off[1]));
        const main = cableCurve(top[0], top[1], sag, 36);
        parts.push(tube(main, 0.09, spec.cable));
        // Back-stays down to the approach spans.
        for (const [tower, end] of [[top[0], 0.15], [top[1], 0.85]]) {
          const i = Math.round(end * (count - 1));
          const [x, z] = track.points[i];
          parts.push(tube(cableCurve(tower, new THREE.Vector3(x + off[0], deckHeight(i) + 0.2, z + off[1]), 0.8, 14), 0.09, spec.cable));
        }
        // Suspenders every ~35 m of main span.
        const hangers = Math.max(8, Math.round(mainM / 35));
        for (let k = 1; k < hangers; k += 1) {
          const t = k / hangers;
          const cablePoint = main[Math.round(t * 36)];
          const i = Math.min(count - 1, Math.round(((towerAt[0] + t * mainM) / totalM) * (count - 1)));
          hang.push(cablePoint.x, cablePoint.y, cablePoint.z, cablePoint.x, deckHeight(i) + 0.1, cablePoint.z, spec.cable);
        }
      }
    } else {
      // A cantilever truss: two tall frames over the channels and arms down to the deck.
      for (const t of [0.34, 0.66]) {
        const i = Math.round(t * (count - 1));
        const [x, z] = track.points[i];
        parts.push(...bridgeTower({ x, z, yaw, base: deckHeight(i) - 0.5, top: towerTop, span: spec.width * 0.42, leg: 0.3, depth: 0.7, color: spec.color, struts: 3, solids: this.world.solids }));
        for (const side of [-1, 1]) {
          const j = Math.max(0, Math.min(count - 1, i + side * 22));
          const [ex, ez] = track.points[j];
          parts.push(tube(cableCurve(new THREE.Vector3(x, towerTop, z), new THREE.Vector3(ex, deckHeight(j) + 0.3, ez), 0.2, 8), 0.12, spec.cable));
        }
      }
    }

    // Piers where the deck stands over water or low ground.
    for (let i = 0; i < count; i += 14) {
      const [x, z] = track.points[i];
      const top = deckHeight(i) - 0.4;
      const base = this.ground(x, z);
      if (top - base > 1.2 && (i / (count - 1) < 0.18 || i / (count - 1) > 0.82)) {
        parts.push(solid(new THREE.BoxGeometry(1, 1, 1), spec.color, x, (top + base) / 2, z, 0, yaw, 0, spec.width * 0.5, top - base, 0.5));
      }
    }

    this.mesh(merge(parts), this.steel(spec.color), `ny-${bridge.name.toLowerCase().replace(/[^a-z]+/g, "-")}`, true);
    for (let i = 0; i < count; i += 6) {
      const [x, z] = track.points[i];
      for (const side of [-1, 1]) lamps.push([x + right[0] * side * (spec.width / 2 + 0.1), deckHeight(i) + 0.25, z + right[1] * side * (spec.width / 2 + 0.1), 1, 0.82, 0.5, "lamp"]);
    }
  }

  /** All the suspenders of every bridge as one line batch. */
  hangers(hang) {
    if (!hang.length) return;
    const positions = new Float32Array((hang.length / 7) * 6);
    const colors = new Float32Array((hang.length / 7) * 6);
    const colour = new THREE.Color();
    for (let i = 0, p = 0; i < hang.length; i += 7) {
      positions.set(hang.slice(i, i + 6), p);
      colour.setHex(hang[i + 6]);
      colors.set([colour.r, colour.g, colour.b, colour.r, colour.g, colour.b], p);
      p += 6;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true }));
    lines.name = "ny-suspenders";
    lines.frustumCulled = false;
    this.group.add(lines);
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

  // -- Lady Liberty ---------------------------------------------------------------

  /** The statue is drawn half again too big: at 93 m it would be a speck from the Hudson. */
  liberty(lamps) {
    const S = 1.5;
    const [x, z] = this.at(40.6892, -74.0445);
    const base = Math.max(this.world.getTerrainHeight(x, z), 0.2) - 0.1;
    const parts = [];
    const stone = 0xbfb6a2;
    const green = COPPER_GREEN;
    const y = (metres) => base + metres * M * S;
    // Fort Wood, the eleven-pointed star, as a low octagon of walls.
    parts.push(solid(new THREE.CylinderGeometry(3.3 * S, 3.7 * S, 1.2 * S, 11), 0xa79d89, x, y(0.6), z));
    parts.push(solid(new THREE.CylinderGeometry(2.5 * S, 3 * S, 0.8 * S, 11), 0x9c9380, x, y(1.4), z, 0, 0.2));
    // The pedestal, 47 m, tapering.
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), stone, x, y(8) + 2.35 * S, z, 0, 0.2, 0, 2.6 * S, 4.7 * S, 2.6 * S));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), stone, x, y(37), z, 0, 0.2, 0, 1.9 * S, 1.8 * S, 1.9 * S));
    // The robe, the tablet, the head with its crown, the raised arm and the torch.
    const feet = y(47);
    parts.push(solid(new THREE.CylinderGeometry(0.85 * S, 1.2 * S, 2.4 * S, 10), green, x, feet + 1.2 * S, z));
    parts.push(solid(new THREE.CylinderGeometry(0.65 * S, 0.85 * S, 1.2 * S, 10), green, x, feet + 3 * S, z));
    parts.push(solid(new THREE.SphereGeometry(0.42 * S, 8, 6), green, x, feet + 3.9 * S, z));
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 7) * Math.PI * 0.9 + Math.PI * 0.05;
      parts.push(solid(new THREE.CylinderGeometry(0.02 * S, 0.04 * S, 0.5 * S, 3), green, x + Math.cos(a) * 0.4 * S, feet + 4.3 * S, z - Math.sin(a) * 0.4 * S, -Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5));
    }
    parts.push(solid(new THREE.CylinderGeometry(0.1 * S, 0.14 * S, 2.3 * S, 6), green, x + 0.45 * S, feet + 4.5 * S, z, 0, 0, -0.12));
    parts.push(solid(new THREE.CylinderGeometry(0.25 * S, 0.15 * S, 0.3 * S, 8), 0xd8b24a, x + 0.7 * S, feet + 5.8 * S, z));
    parts.push(solid(new THREE.SphereGeometry(0.2 * S, 6, 5), 0xf2c94c, x + 0.7 * S, feet + 6.1 * S, z));
    parts.push(solid(new THREE.BoxGeometry(1, 1, 1), green, x - 0.55 * S, feet + 2.6 * S, z, 0, 0, 0.2, 0.2 * S, 0.9 * S, 0.7 * S));
    this.mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), "ny-liberty");
    lamps.push([x + 0.7 * S, feet + 6.1 * S, z, 1, 0.78, 0.3, "lamp"]);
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
    if (this.towerMaterial) {
      const night = this.world.nightLevel ?? 0;
      this.towerMaterial.emissiveIntensity = night > 0.05 ? Math.min(1, night * 1.1) * 0.7 : 0;
    }
  }
}
