import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { LandmarkBridges, BRIDGE_SPECS } from "../src/bridge-models.js";
import { Solids } from "../src/solids.js";
import { landmarkToWorld } from "../src/landmarks.js";

// These checks exercise the real meshes, mapping, collisions and resource
// disposal without a WebGL context. Texture drawing is checked in the browser.
const context = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (object, name) => object[name] ?? (() => {}) });
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));

for (const area of ["sf-bay", "new-york"]) test(`${area} bridge geometry, openings, detail and disposal`, () => {
  const data = json(`../public/scenery/${area}-scenery.json`);
  const metadata = json(`../public/terrain/${area}-terrain.json`);
  const scenery = {
    data, world: { solids: new Solids() }, ground: () => 0,
    at(lat, lon) { const p = landmarkToWorld(metadata, { lat, lon }); return [p.x, p.z]; },
  };
  const originalBuildings = data.downtown.length;
  const lamps = [];
  const bridges = new LandmarkBridges(scenery, area, lamps);
  assert.equal(bridges.children.length, area === "sf-bay" ? 3 : 6);
  for (const lod of bridges.children) {
    const counts = [];
    for (const level of lod.levels) {
      let triangles = 0;
      for (const mesh of level.object.children) {
        const { position, normal } = mesh.geometry.attributes;
        assert.ok(position.array.every(Number.isFinite), `${lod.name} has finite vertices`);
        for (let i = 0; i < normal.count; i++) {
          assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5, `${lod.name} has unit normals`);
        }
        triangles += position.count / 3;
      }
      counts.push(triangles);
    }
    assert.ok(counts[1] < counts[0] * .48, `${lod.name} reduces distant geometry`);
    lod.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(lod.position); camera.updateMatrixWorld(); lod.update(camera);
    assert.equal(lod.getCurrentLevel(), 0);
    camera.position.x += 10000; camera.updateMatrixWorld(); lod.update(camera);
    assert.equal(lod.getCurrentLevel(), 1);
    const tower = lod.userData.towers[0];
    const origin = lod.userData.origin;
    const center = [origin[0] + tower[0] * .1, origin[1] + tower[2] * .1];
    if (lod.name !== "bay-east" && lod.name !== "brooklyn") {
      assert.equal(scenery.world.solids.topAt(...center, 6.8), null, `${lod.name} portal stays open`);
    }
    if (lod.name === "bay-west") assert.equal(lod.userData.towers.length, 4);
    if (lod.name === "queensboro") assert.equal(lod.userData.towers.length, 4);
    if (lod.name === "brooklyn") {
      // Raycast each Gothic opening through the actual extruded stone mesh.
      const frame = lod.levels[0].object.children.find(mesh => mesh.name === "stone");
      frame.updateMatrixWorld(true);
      const supports = lod.userData.towers;
      const direction = new THREE.Vector3(...supports[1]).sub(new THREE.Vector3(...supports[0])).setY(0).normalize();
      const across = new THREE.Vector3(direction.z, 0, -direction.x);
      for (const side of [-1, 1]) {
        const point = new THREE.Vector3(...tower).addScaledVector(across, 6.45 * side).setY(62);
        const ray = new THREE.Raycaster(point.clone().addScaledVector(direction, -30), direction, 0, 60);
        // Local mesh coordinates are metres before the root's world transform.
        const original = frame.matrixWorld.clone();frame.matrixWorld.identity();
        assert.equal(ray.intersectObject(frame).length, 0, "Brooklyn arch is physically open");
        frame.matrixWorld.copy(original);
      }
    }
  }
  if (area === "new-york") assert.ok(data.downtown.length <= originalBuildings - 8, "mapped tower skyscrapers removed");
  assert.ok(lamps.length > 100);
  assert.ok(lamps.every(l => l.slice(0, 6).every(Number.isFinite)));
  let disposed = 0, count = 0;
  bridges.traverse(m => { if (m.geometry) { count++; m.geometry.addEventListener("dispose", () => disposed++); } });
  let materials = 0, textures = 0;
  for (const m of Object.values(bridges.materials)) m.addEventListener("dispose", () => materials++);
  for (const t of Object.values(bridges.textures)) t.addEventListener("dispose", () => textures++);
  bridges.dispose();
  assert.equal(disposed, count); assert.equal(materials, 5); assert.equal(textures, 3);
  assert.equal(bridges.children.length, 0);
});

test("all eight named crossings have distinct structural designs", () => {
  assert.equal(new Set(BRIDGE_SPECS.map(s => s.style)).size, 9);
  assert.equal(BRIDGE_SPECS.filter(s => s.area === "new-york").length, 6);
});
