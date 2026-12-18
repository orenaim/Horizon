import * as THREE from "three";

/**
 * Helipads: simple marked pads at hospitals, lodges and rim viewpoints.
 *
 * Each area lists the places it wants a pad. At load, every pad looks around
 * its nominal spot for the flattest dry ground within a few hundred metres
 * and settles there, so a pad on a canyon rim or a lake shore is a pad you can
 * actually land on. A pad is one flat disc with a painted "H" and ring that
 * fades into the ground, plus a ring of lights that comes on at night.
 *
 * The pad also takes over the ground height inside it (`heightAt`), so a
 * helicopter rests on the pad's own surface rather than on the slope under it.
 */

const WORLD_PER_METRE = 0.1;
/** Radius of the painted pad (6 m) and the apron that blends it into the ground. */
export const PAD_RADIUS = 0.6;
const APRON = 0.35;
const TOTAL = PAD_RADIUS + APRON;

// kind: "hospital", "lodge", "viewpoint" or "heliport". `search` is how far (metres) the pad
// may move from its nominal point to find level ground.
export const HELIPADS = {
  hawaii: [
    { name: "Queen's Medical Center", kind: "hospital", lat: 21.3087, lon: -157.8573, search: 160 },
    { name: "Tripler Medical Center", kind: "hospital", lat: 21.3593, lon: -157.887, search: 200 },
    { name: "Hanauma Bay Rim", kind: "viewpoint", lat: 21.2735, lon: -157.6932, search: 250 },
    { name: "Wilcox Medical Center", kind: "hospital", lat: 21.9824, lon: -159.3706, search: 200 },
  ],
  "grand-canyon": [
    { name: "Grand Canyon Village", kind: "lodge", lat: 36.0575, lon: -112.145, search: 300 },
    { name: "Bright Angel Point", kind: "lodge", lat: 36.1976, lon: -112.0517, search: 300 },
    { name: "Desert View", kind: "viewpoint", lat: 36.0441, lon: -111.8261, search: 300 },
    { name: "Phantom Ranch", kind: "lodge", lat: 36.1057, lon: -112.0947, search: 400 },
  ],
  "grand-teton": [
    { name: "Jenny Lake", kind: "viewpoint", lat: 43.7517, lon: -110.7295, search: 300 },
    { name: "Jackson Hospital", kind: "hospital", lat: 43.4721, lon: -110.7695, search: 300 },
    { name: "Jackson Lake Lodge", kind: "lodge", lat: 43.8567, lon: -110.5865, search: 300 },
  ],
  tahoe: [
    { name: "Stateline", kind: "lodge", lat: 38.964, lon: -119.9395, search: 300 },
    { name: "Emerald Bay Overlook", kind: "viewpoint", lat: 38.9548, lon: -120.0985, search: 300 },
    { name: "Truckee Hospital", kind: "hospital", lat: 39.3205, lon: -120.1789, search: 300 },
  ],
  rainier: [
    { name: "Paradise", kind: "lodge", lat: 46.786, lon: -121.735, search: 300 },
    { name: "Sunrise", kind: "lodge", lat: 46.9145, lon: -121.643, search: 300 },
    { name: "Longmire", kind: "lodge", lat: 46.75, lon: -121.81, search: 300 },
  ],
  "sf-bay": [
    { name: "SF General Hospital", kind: "hospital", lat: 37.7556, lon: -122.4062, search: 200 },
    { name: "UCSF Medical Center", kind: "hospital", lat: 37.7627, lon: -122.4586, search: 200 },
    { name: "Marin General Hospital", kind: "hospital", lat: 37.9627, lon: -122.534, search: 250 },
    { name: "Crissy Field Overlook", kind: "viewpoint", lat: 37.8045, lon: -122.468, search: 300 },
  ],
  "new-york": [
    { name: "Downtown Manhattan Heliport", kind: "heliport", lat: 40.7012, lon: -74.009, search: 120 },
    { name: "East 34th Street Heliport", kind: "heliport", lat: 40.7432, lon: -73.9715, search: 120 },
    { name: "NewYork-Presbyterian", kind: "hospital", lat: 40.7644, lon: -73.9546, search: 200 },
    { name: "Mount Sinai Hospital", kind: "hospital", lat: 40.79, lon: -73.9526, search: 200 },
    { name: "Jersey City Medical Center", kind: "hospital", lat: 40.7168, lon: -74.0502, search: 200 },
  ],
  moab: [
    { name: "Moab Hospital", kind: "hospital", lat: 38.558, lon: -109.539, search: 300 },
    { name: "Dead Horse Point", kind: "viewpoint", lat: 38.4706, lon: -109.7406, search: 300 },
  ],
};

function padTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  const half = size / 2;
  const pad = (PAD_RADIUS / TOTAL) * half;
  // The apron: the same concrete, fading to nothing at the edge.
  const apron = context.createRadialGradient(half, half, pad * 0.96, half, half, half);
  apron.addColorStop(0, "rgba(86, 90, 94, 1)");
  apron.addColorStop(1, "rgba(86, 90, 94, 0)");
  context.fillStyle = apron;
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#4c5156";
  context.beginPath();
  context.arc(half, half, pad, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#f2efe4";
  context.lineWidth = size * 0.022;
  context.beginPath();
  context.arc(half, half, pad * 0.88, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = "#f2efe4";
  const bar = pad * 0.12;
  const reach = pad * 0.46;
  context.fillRect(half - reach, half - reach, bar * 1.3, reach * 2);
  context.fillRect(half + reach - bar * 1.3, half - reach, bar * 1.3, reach * 2);
  context.fillRect(half - reach, half - bar * 0.65, reach * 2, bar * 1.3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.45)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export class Helipads {
  constructor(world) {
    this.world = world;
    this.pads = [];
    this.level = 0;
    this.group = new THREE.Group();
    this.group.name = "helipads";
    this.lights = null;
    this.texture = null;
    world.scene.add(this.group);
  }

  /** Looks up a pad by name. */
  find(name) {
    return this.pads.find((pad) => pad.name === name) ?? null;
  }

  /** Lays the area's pads on its terrain. */
  build(region, metadata) {
    this.clear();
    const list = HELIPADS[region.id] ?? [];
    if (!list.length || !metadata) return;
    const [west, south, east, north] = metadata.sourceBounds;
    const [width, depth] = metadata.worldSize;
    const world = this.world;
    const pads = [];
    for (const spec of list) {
      const x0 = ((spec.lon - west) / (east - west) - 0.5) * width;
      const z0 = ((north - spec.lat) / (north - south) - 0.5) * depth;
      const spot = this.flattest(x0, z0, (spec.search ?? 250) * WORLD_PER_METRE);
      if (!spot) continue;
      pads.push({ ...spec, area: region.id, x: spot.x, z: spot.z, y: spot.y, heading: spot.heading });
    }
    if (!pads.length) return;

    this.texture = padTexture();
    const material = new THREE.MeshStandardMaterial({
      map: this.texture,
      transparent: true,
      roughness: 0.85,
      metalness: 0,
      emissive: new THREE.Color(0x201c10),
      emissiveIntensity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.material = material;
    const positions = [];
    const colors = [];
    const beacons = [];
    for (const pad of pads) {
      beacons.push(pad.x, pad.y + 0.35, pad.z);
      const disc = this.discGeometry(pad);
      const mesh = new THREE.Mesh(disc, material);
      mesh.name = `helipad-${pad.name}`;
      mesh.receiveShadow = true;
      // The scenery is transparent too, and sorts by where its mesh is centred; the
      // pad has to come after it or the ground is painted over it.
      mesh.renderOrder = 5;
      this.group.add(mesh);
      // Edge lights: a ring of white, with four green corners.
      for (let i = 0; i < 16; i += 1) {
        const angle = (i / 16) * Math.PI * 2;
        const corner = i % 4 === 0;
        positions.push(
          pad.x + Math.cos(angle) * PAD_RADIUS * 0.94,
          pad.y + 0.04,
          pad.z + Math.sin(angle) * PAD_RADIUS * 0.94,
        );
        colors.push(...(corner ? [0.4, 1, 0.55] : [1, 0.94, 0.8]));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    this.lightMaterial = new THREE.PointsMaterial({
      size: 0.3,
      sizeAttenuation: true,
      map: glowTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lights = new THREE.Points(geometry, this.lightMaterial);
    this.lights.frustumCulled = false;
    this.lights.renderOrder = 6;
    this.group.add(this.lights);
    // One steady light over each pad, a few pixels wide however far away, so a
    // pad can be found across a valley in the dark.
    const beaconGeometry = new THREE.BufferGeometry();
    beaconGeometry.setAttribute("position", new THREE.Float32BufferAttribute(beacons, 3));
    this.beaconMaterial = new THREE.PointsMaterial({
      size: 9,
      sizeAttenuation: false,
      map: glowTexture(),
      color: 0xfff0c8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beacons = new THREE.Points(beaconGeometry, this.beaconMaterial);
    this.beacons.frustumCulled = false;
    this.beacons.renderOrder = 6;
    this.group.add(this.beacons);
    // Registered last, so the searches and the aprons above saw the bare terrain.
    this.pads = pads;
    this.setLevel(this.level);
  }

  /** Flat ground nearest the nominal spot, kept off the water. */
  flattest(x0, z0, searchUnits) {
    const world = this.world;
    const step = 2.5;
    const reach = Math.ceil(searchUnits / step);
    let best = null;
    const heights = [];
    for (let i = -reach; i <= reach; i += 1) {
      for (let j = -reach; j <= reach; j += 1) {
        const x = x0 + i * step;
        const z = z0 + j * step;
        const away = Math.hypot(x - x0, z - z0);
        if (away > searchUnits) continue;
        heights.length = 0;
        let wet = false;
        for (let k = -1; k < 8 && !wet; k += 1) {
          const angle = (k / 8) * Math.PI * 2;
          const radius = k < 0 ? 0 : TOTAL * 0.9;
          const px = x + Math.cos(angle) * radius;
          const pz = z + Math.sin(angle) * radius;
          if (world.surfaceAt(px, pz) === "water") wet = true;
          heights.push(world.getTerrainHeight(px, pz));
        }
        if (wet) continue;
        const high = Math.max(...heights);
        const low = Math.min(...heights);
        // Level ground matters most; closeness to the named place breaks ties.
        const score = (high - low) * 2 + away * 0.002;
        if (!best || score < best.score) best = { score, x, z, y: high, relief: high - low };
      }
    }
    if (!best) return null;
    // The drawn terrain is a coarser mesh than the height samples, and can sit
    // a few tens of centimetres either side of them. One ray at the centre says
    // by how much, so the pad rides on the surface that is actually drawn.
    const ray = new THREE.Raycaster(new THREE.Vector3(best.x, 4000, best.z), new THREE.Vector3(0, -1, 0), 0, 8000);
    const meshes = [...world.islands.values()];
    // Scenery loaded this frame has not been drawn yet, so its matrices are stale.
    for (const mesh of meshes) mesh.updateWorldMatrix(true, false);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) best.y += hit.point.y - world.getTerrainHeight(best.x, best.z);
    // Turn the nose toward the nearest higher ground's opposite: just open sky,
    // which here means facing the direction the ground falls away.
    const lowHeading = this.openHeading(best.x, best.z);
    return { x: best.x, z: best.z, y: best.y + 0.02, heading: lowHeading };
  }

  openHeading(x, z) {
    const world = this.world;
    let bestHeading = 0;
    let lowest = Infinity;
    for (let i = 0; i < 8; i += 1) {
      const heading = i * 45;
      const rad = THREE.MathUtils.degToRad(heading);
      const h = world.getTerrainHeight(x + Math.sin(rad) * 15, z - Math.cos(rad) * 15);
      if (h < lowest) {
        lowest = h;
        bestHeading = heading;
      }
    }
    return bestHeading;
  }

  discGeometry(pad) {
    const rings = 4;
    const segments = 36;
    const positions = [pad.x, pad.y, pad.z];
    const uvs = [0.5, 0.5];
    const indices = [];
    for (let r = 1; r <= rings; r += 1) {
      const radius = (r / rings) * TOTAL;
      for (let s = 0; s < segments; s += 1) {
        const angle = (s / segments) * Math.PI * 2;
        const x = pad.x + Math.cos(angle) * radius;
        const z = pad.z + Math.sin(angle) * radius;
        const base = this.world.getTerrainHeight(x, z);
        // Inside the pad: flat. Across the apron: easing down to the ground.
        const blend = THREE.MathUtils.smoothstep(radius, PAD_RADIUS, TOTAL);
        const y = radius <= PAD_RADIUS ? pad.y : THREE.MathUtils.lerp(pad.y, base, blend) + 0.01;
        positions.push(x, y, z);
        uvs.push(0.5 + (Math.cos(angle) * radius) / (2 * TOTAL), 0.5 - (Math.sin(angle) * radius) / (2 * TOTAL));
      }
    }
    for (let s = 0; s < segments; s += 1) {
      indices.push(0, 1 + ((s + 1) % segments), 1 + s);
    }
    for (let r = 1; r < rings; r += 1) {
      const a = 1 + (r - 1) * segments;
      const b = 1 + r * segments;
      for (let s = 0; s < segments; s += 1) {
        const n = (s + 1) % segments;
        indices.push(a + s, a + n, b + s, a + n, b + n, b + s);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    // The ground runs under it, so the normals point up whatever the winding.
    const normal = geometry.attributes.normal;
    for (let i = 0; i < normal.count; i += 1) normal.setXYZ(i, 0, 1, 0);
    return geometry;
  }

  /**
   * The ground's height at a point if a pad owns it, else null. Inside the pad
   * the surface is flat; across the apron it eases into the terrain.
   */
  heightAt(x, z, ground) {
    for (const pad of this.pads) {
      const distance = Math.hypot(x - pad.x, z - pad.z);
      if (distance >= TOTAL) continue;
      if (distance <= PAD_RADIUS) return pad.y;
      const blend = THREE.MathUtils.smoothstep(distance, PAD_RADIUS, TOTAL);
      return THREE.MathUtils.lerp(pad.y, ground, blend);
    }
    return null;
  }

  /** Whether a point is on a pad's painted surface. */
  onPad(x, z) {
    return this.pads.some((pad) => Math.hypot(x - pad.x, z - pad.z) <= PAD_RADIUS);
  }

  /** The lights, and a faint glow in the paint, come up with the night. */
  setLevel(level) {
    this.level = level;
    if (this.lightMaterial) this.lightMaterial.opacity = Math.min(1, level * 1.2);
    if (this.beaconMaterial) this.beaconMaterial.opacity = Math.min(1, level * 1.2) * 0.6;
    if (this.lights) this.lights.visible = level > 0.01;
    if (this.beacons) this.beacons.visible = level > 0.01;
    if (this.material) this.material.emissiveIntensity = Math.min(1, level) * 0.9;
  }

  clear() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.geometry?.dispose();
    }
    this.material?.dispose();
    this.lightMaterial?.map?.dispose();
    this.lightMaterial?.dispose();
    this.beaconMaterial?.map?.dispose();
    this.beaconMaterial?.dispose();
    this.beaconMaterial = null;
    this.beacons = null;
    this.texture?.dispose();
    this.material = null;
    this.lightMaterial = null;
    this.texture = null;
    this.lights = null;
    this.pads = [];
  }
}
