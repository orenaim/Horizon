import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { LandmarkTowers } from "../src/landmark-towers.js";
import { landmarkToWorld } from "../src/landmarks.js";
import { Solids } from "../src/solids.js";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const areas = {
  "new-york": {
    "One World Trade Center": 541.3,
    "Empire State Building": 443.2,
    "Chrysler Building": 318.9,
    "One Vanderbilt": 427,
    "Woolworth Building": 241.4,
    "30 Rockefeller Plaza": 260,
    "432 Park Avenue": 425.5,
    "Flatiron Building": 86,
  },
  "sf-bay": {
    "Salesforce Tower": 326,
    "Transamerica Pyramid": 260,
    "Coit Tower": 64,
    "Sutro Tower": 297.8,
    "181 Fremont Tower": 244.4,
    "555 California Street": 226,
  },
};

for (const [area, heights] of Object.entries(areas)) {
  test(`${area} landmark placement, geometry, LOD, lighting and disposal`, () => {
    const data = json(`../public/scenery/${area}-scenery.json`);
    const metadata = json(`../public/terrain/${area}-terrain.json`);
    const original = data.downtown;
    const solids = new Solids();
    const scenery = {
      data,
      world: { solids },
      ground: () => 2.7,
      at(lat, lon) {
        const { x, z } = landmarkToWorld(metadata, { lat, lon });
        return [x, z];
      },
    };
    const lamps = [];
    const towers = new LandmarkTowers(scenery, area, lamps);
    assert.deepEqual(towers.children.map((o) => o.name).sort(), Object.keys(heights).sort());
    assert.deepEqual(
      data.downtown,
      original.filter((b) => !Object.hasOwn(heights, b.name)),
    );
    assert.equal(original.length - data.downtown.length, towers.children.length - 1);
    const camera = new THREE.PerspectiveCamera();
    let disposed = 0,
      materials = 0;
    for (const lod of towers.children) {
      const footprint = original.find((b) => b.name === lod.name);
      if (footprint)
        for (const [index, axis] of [
          [0, "x"],
          [1, "z"],
        ]) {
          const coords = footprint.polygon.map((p) => p[index]);
          assert.ok(Math.abs(lod.position[axis] - (Math.min(...coords) + Math.max(...coords)) / 2) < 0.02, lod.name);
        }
      lod.updateMatrixWorld(true);
      assert.equal(lod.position.y, 2.7);
      const [near, far] = lod.children;
      for (const mesh of [near, far]) {
        const g = mesh.geometry;
        g.computeBoundingBox();
        assert.ok(Math.abs(g.boundingBox.max.y - heights[lod.name]) < 0.05, lod.name);
        assert.ok(g.boundingBox.min.y <= 0);
        for (const attribute of Object.values(g.attributes)) assert.ok(attribute.array.every(Number.isFinite));
        const { normal } = g.attributes;
        for (let i = 0; i < normal.count; i++)
          assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5, lod.name);
        g.addEventListener("dispose", () => disposed++);
      }
      assert.ok(far.geometry.index.count < near.geometry.index.count * 0.6, lod.name);
      for (const level of [0, 1]) {
        camera.position.copy(lod.position);
        camera.position.x += level * 500;
        camera.updateMatrixWorld();
        lod.update(camera);
        assert.equal(lod.getCurrentLevel(), level);
      }

      const hit = (u, y, v) => {
        const p = lod.localToWorld(new THREE.Vector3(u, y, v));
        return solids.topAt(p.x, p.z, p.y) !== null;
      };
      if (lod.name !== "Sutro Tower") assert.ok(hit(0, 40, 0), lod.name);
      if (lod.name === "Sutro Tower") {
        assert.ok(!hit(0, 60, 0));
        assert.ok(hit(24, 270, 0));
      }
      if (lod.name === "One World Trade Center") {
        assert.ok(hit(27, 40, 27));
        assert.ok(!hit(27, 400, 27));
        assert.ok(hit(0, 531, 0));
        assert.ok(!hit(6, 531, 0));
      }
      if (lod.name === "432 Park Avenue") {
        assert.ok(hit(10, 52, 8));
        assert.ok(!hit(10, 66, 8));
      }
      if (lod.name === "Salesforce Tower") {
        assert.ok(hit(24, 38, 0));
        assert.ok(!hit(24, 310, 0));
      }
    }
    assert.ok(lamps.length > 0);
    for (const [x, y, z] of lamps) assert.ok(solids.topAt(x, z, y - 0.16) !== null, "beacon lands on a tower");
    towers.update(0.86);
    assert.equal(towers.night.value, 0.86);
    towers.material.addEventListener("dispose", () => materials++);
    towers.dispose();
    assert.equal(disposed, Object.keys(heights).length * 2);
    assert.equal(materials, 1);
    assert.equal(towers.children.length, 0);
  });
}
