import * as THREE from "three";
import { TowerMesh, towerMaterial, circle } from "./tower-geometry.js";
import { NEW_YORK_TOWERS } from "./new-york-towers.js";
import { BAY_TOWERS } from "./san-francisco-towers.js";

const SCALE = 0.1;

const BEACON_OFFSETS = {
  "Sutro Tower": circle(24, 3),
  "One Vanderbilt": [[-14, 6]],
  "181 Fremont Tower": [[-9.64, -12.86]],
  "Woolworth Building": [[10, 0]],
  "30 Rockefeller Plaza": [
    [23, 0],
    [55, 0],
  ],
};

// Plans are aligned to the corresponding OSM footprints in the two scenery
// files. Use the exact name within the region, never the nearest skyscraper.
export class LandmarkTowers extends THREE.Group {
  constructor(scenery, area, lamps) {
    super();
    this.name = "landmark-towers";
    this.night = { value: 0 };
    this.material = towerMaterial(this.night);
    const towers = area === "new-york" ? NEW_YORK_TOWERS : BAY_TOWERS;
    const names = new Set(towers.map(([name]) => name));
    scenery.data.downtown = (scenery.data.downtown ?? []).filter((b) => !names.has(b.name));

    for (const [name, lat, lon, yaw, height, build] of towers) {
      const [x, z] = scenery.at(lat, lon);
      const ground = scenery.ground(x, z);
      const lod = new THREE.LOD();
      lod.name = name;
      lod.userData.height = height;
      lod.position.set(x, ground, z);
      lod.rotation.y = yaw;
      lod.scale.setScalar(SCALE);
      const c = Math.cos(yaw) * SCALE,
        s = Math.sin(yaw) * SCALE;
      const world = ([u, v]) => [x + c * u + s * v, z - s * u + c * v];
      for (const detail of [true, false]) {
        const tower = new TowerMesh(detail);
        build(tower);
        const mesh = new THREE.Mesh(tower.geometry(), this.material);
        mesh.name = detail ? "full" : "distant";
        mesh.castShadow = mesh.receiveShadow = true;
        lod.addLevel(mesh, detail ? 0 : (height * 2 + 650) * SCALE, 0.12);
        for (const { plan, low, high } of tower.solids) {
          scenery.world.solids?.addPolygon("scenery", plan.map(world), ground + low * SCALE, ground + high * SCALE);
        }
      }
      this.add(lod);
      if (height > 150)
        for (const p of BEACON_OFFSETS[name] ?? [[0, 0]]) {
          const [u, v] = world(p);
          lamps.push([u, ground + height * SCALE + 0.08, v, 1, 0.1, 0.1, "beacon"]);
        }
    }
  }

  update(night) {
    this.night.value = night;
  }
  dispose() {
    this.traverse((part) => part.geometry?.dispose());
    this.material.dispose();
    this.clear();
  }
}
