import * as THREE from "three";

/**
 * The warm haze that hangs over a lit city at night.
 *
 * From the air a dense town does not only show its windows and streets: the
 * air above it glows. This is a few hundred soft additive sprites, one over
 * each built-up kilometre near the player, whose strength follows how many
 * buildings stand there. Nothing is drawn by day, and the count follows the
 * Graphics setting. Cosmetic only.
 *
 * One world unit is ten metres.
 */

const TILE = 100;
// Kilometres of city around the player that get a haze, in world units.
const REACH = 450;
const MIN_BUILDINGS = 50;

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,200,130,0.7)");
  gradient.addColorStop(0.4, "rgba(255,170,90,0.28)");
  gradient.addColorStop(1, "rgba(255,150,70,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export class CityGlow {
  constructor(world) {
    this.world = world;
    this.centres = [];
    this.token = -1;
    this.points = null;
    this.max = 140;
    this.lastAt = new THREE.Vector3(1e9, 0, 1e9);
    this.group = new THREE.Group();
    this.group.name = "city-glow";
    this.group.visible = false;
    world.scene.add(this.group);
  }

  /** Graphics: the share of the full haze (the night-lights setting). */
  setLevel(amount) {
    this.max = Math.round(140 * amount);
    this.lastAt.set(1e9, 0, 1e9);
  }

  /** One centre for every built-up kilometre, with a strength from how many buildings stand in it. */
  gather() {
    const buildings = this.world.buildings;
    this.centres = [];
    for (const tile of buildings.tiles.values()) {
      const n = tile.list.length;
      if (n < MIN_BUILDINGS) continue;
      this.centres.push({ x: (tile.tx + 0.5) * TILE, z: (tile.tz + 0.5) * TILE, strength: Math.min(1, n / 420) });
    }
    this.token = buildings.token;
    this.lastAt.set(1e9, 0, 1e9);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(160 * 3), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(160 * 3), 3));
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 105,
        sizeAttenuation: true,
        vertexColors: true,
        map: glowTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.group.add(this.points);
  }

  update() {
    const world = this.world;
    const night = world.nightLevel ?? 0;
    if (night < 0.1 || this.max <= 0 || !world.buildings.loaded || !world.running) {
      this.group.visible = false;
      return;
    }
    if (this.token !== world.buildings.token) this.gather();
    if (!this.points) this.build();
    this.group.visible = true;
    this.points.material.opacity = Math.min(1, night * 1.1) * 0.34;
    const camera = world.camera.position;
    if (Math.hypot(camera.x - this.lastAt.x, camera.z - this.lastAt.z) < 40) return;
    this.lastAt.copy(camera);
    const near = [];
    for (const c of this.centres) {
      const d = Math.hypot(c.x - camera.x, c.z - camera.z);
      if (d < REACH) near.push({ c, d });
    }
    near.sort((a, b) => a.d - b.d);
    const count = Math.min(near.length, this.max, 160);
    const positions = this.points.geometry.attributes.position;
    const colours = this.points.geometry.attributes.color;
    for (let i = 0; i < count; i += 1) {
      const { c } = near[i];
      // Hung a little above the roofs, so the haze sits over the city and not in the street.
      positions.setXYZ(i, c.x, Math.max(world.getTerrainHeight(c.x, c.z), 0) + 7, c.z);
      const k = c.strength;
      colours.setXYZ(i, k, k * 0.82, k * 0.6);
    }
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    this.points.geometry.setDrawRange(0, count);
  }
}
