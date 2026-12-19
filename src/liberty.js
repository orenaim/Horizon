import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { asset } from "./asset.js";
import { M } from "./bay-scenery.js";

// Both GLBs are in metres, +X east and -Z north, with the same model
// origin on Liberty Island. Keep Horizon's enlargement for Hudson flybys.
const SCALE = 1.5 * M;
const FLAME = new THREE.Vector3(1.33, 91.56, 6.27);

function release(model) {
  const materials = new Set();
  const textures = new Set();
  model.traverse((part) => {
    if (!part.isMesh) return;
    part.geometry.dispose();
    materials.add(part.material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    texture.image?.close?.();
  }
}

// Uplight the monument without adding scene lights to every building shader.
// Apply before ambient occlusion so the crown openings and robe folds stay dark.
function floodlight(material, level) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.libertyNight = level;
    shader.fragmentShader = "uniform float libertyNight;\n" + shader.fragmentShader.replace(
      "#include <aomap_fragment>",
      `vec3 surface = inverseTransformDirection(normal, viewMatrix);
       float flood = max(0.0, 0.56 - 0.48 * surface.y + 0.22 * surface.x);
       reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.90, 0.72) * flood * libertyNight;
       #include <aomap_fragment>`,
    );
  };
}

export class Liberty extends THREE.Group {
  constructor(scenery, lamps) {
    super();
    this.name = "ny-liberty";
    const [x, z] = scenery.at(40.68926391, -74.04454794);
    this.position.set(x, Math.max(0.2, scenery.ground(x, z)), z);
    this.scale.setScalar(SCALE);
    const flame = FLAME.clone().multiplyScalar(SCALE).add(this.position);
    lamps.push([...flame.toArray(), 1, 0.73, 0.23, "lamp"]);
    this.night = { value: 0 };
    this.flames = [];
    this.loadModel("far");
  }

  async loadModel(level) {
    const suffix = level === "far" ? "-far" : "";
    try {
      const { scene } = await new GLTFLoader().loadAsync(asset(`/models/statue-of-liberty${suffix}.glb`));
      if (this.disposed) return release(scene);
      scene.traverse((part) => {
        if (!part.isMesh) return;
        part.castShadow = part.receiveShadow = true;
        if (part.material.name === "Flame") {
          part.material.emissive.set(0xff970f);
          this.flames.push(part.material);
        } else {
          floodlight(part.material, this.night);
        }
      });
      this[level] = scene;
      this.add(scene);
    } catch (error) {
      if (this.disposed) return;
      console.warn(`Statue of Liberty (${level}) unavailable`, error);
      if (level === "far") this.requestDetail();
    }
  }

  requestDetail() {
    if (this.requested) return;
    this.requested = true;
    this.loadModel("near");
  }

  update(camera, night) {
    this.night.value = night;
    for (const flame of this.flames) flame.emissiveIntensity = 0.24 + 1.5 * night;
    // Start streaming before the changeover. Either model can stand alone
    // while the other is loading or if one of the downloads fails.
    const distance = camera.position.distanceTo(this.position);
    if (distance < 3500 * M) this.requestDetail();
    const close = distance < 1800 * M;
    if (this.near) this.near.visible = close || !this.far;
    if (this.far) this.far.visible = !close || !this.near;
  }

  dispose() {
    this.disposed = true;
    release(this);
    this.clear();
  }
}
