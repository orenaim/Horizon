import * as THREE from "three";

// Time of day: light presets and the night lighting that goes with them.
//
// A preset grades the whole scene from a handful of numbers — where the sun
// sits, what colour it and the sky are, how thick and what colour the haze is,
// how the water catches the light — and says how much of the night lighting
// (town lights, runway glow, aircraft landing light) is on. "Default" is the
// area's own hand-tuned light and changes nothing, so a flight that never
// touches the Light row looks exactly as it did before.
//
// Nothing here uses a dynamic light per light source. Towns, beacons and the
// landing-light pool are additive sprites; the runway lights already in the
// airfield scenery are only resized.

const WORLD_PER_METRE = 0.1;

/** Phones and tablets get fewer, simpler lights: half the town lights, a coarser beam march. */
let lowPowerCached;
const lowPower = () => (lowPowerCached ??= window.matchMedia?.("(pointer: coarse)").matches ?? false);

/**
 * `sun`: elevation/azimuth in degrees (azimuth is a compass bearing: the sun
 * stands in that direction), colour and strength of the directional light.
 * `sky`: zenith and horizon colours; `haze`: fog colour and a multiplier on the
 * area's own density; `glow`: warm bloom around the sun's bearing on the
 * horizon; `stars`/`moon`: 0 to 1; `lights`: how much of the night lighting is
 * on; `clouds`: colour multiplier; `water`: colour multiplier and glint.
 */
export const LIGHT_PRESETS = [
  { id: "default", label: "Default" },
  {
    id: "morning",
    label: "Morning",
    sun: { elevation: 24, azimuth: 105, color: 0xffe0b4, intensity: 3.5 },
    hemi: { sky: 0xcfe2f0, ground: 0x7d7a5e, intensity: 1.9 },
    sky: { top: 0x4a8fd0, bottom: 0xf4d8b4, curve: 0.4 },
    haze: { color: 0xe6d3bc, density: 1.2, tint: 0.5 },
    glow: { color: 0xffc98a, strength: 0.5, sun: 0.7 },
    stars: 0,
    moon: 0,
    lights: 0,
    clouds: [1.0, 0.9, 0.82],
    water: { tint: [1.0, 0.95, 0.9], glint: 5 },
    exposure: 1.05,
  },
  {
    id: "midday",
    label: "Midday",
    sun: { elevation: 80, azimuth: 180, color: 0xfffbf0, intensity: 4.6 },
    hemi: { sky: 0xdcf1ff, ground: 0x6f7559, intensity: 2.3 },
    sky: { top: 0x2c7fc9, bottom: 0xb7dcec, curve: 0.5 },
    haze: { color: 0xbad9e6, density: 0.85, tint: 0.4 },
    glow: { color: 0xffffff, strength: 0, sun: 0.6 },
    stars: 0,
    moon: 0,
    lights: 0,
    clouds: [1, 1, 1],
    water: { tint: [1.04, 1.04, 1.04], glint: 6 },
    exposure: 1.05,
  },
  {
    id: "golden",
    label: "Golden hour",
    sun: { elevation: 8, azimuth: 270, color: 0xffa94d, intensity: 3.7 },
    hemi: { sky: 0xf0c6a0, ground: 0x6b5744, intensity: 1.45 },
    sky: { top: 0x4577b8, bottom: 0xffb866, curve: 0.3 },
    haze: { color: 0xf0b07a, density: 1.5, tint: 0.55 },
    glow: { color: 0xff9a4a, strength: 0.95, sun: 1 },
    stars: 0,
    moon: 0,
    lights: 0,
    clouds: [1.0, 0.72, 0.55],
    water: { tint: [0.85, 0.55, 0.4], glint: 3, foam: 0.9 },
    exposure: 1.05,
  },
  {
    id: "dusk",
    label: "Dusk",
    sun: { elevation: 3, azimuth: 272, color: 0xff7f45, intensity: 1.1, below: -5 },
    hemi: { sky: 0x5a5f98, ground: 0x3a3650, intensity: 1.5 },
    sky: { top: 0x121f58, bottom: 0xf79a62, curve: 0.14 },
    haze: { color: 0x7d5c70, density: 1.25, tint: 0.2 },
    glow: { color: 0xff8a4a, strength: 0.75, sun: 0 },
    stars: 0.5,
    moon: 0,
    lights: 0.85,
    clouds: [0.62, 0.46, 0.6],
    water: { tint: [0.1, 0.1, 0.18], glint: 0.8, foam: 0.3 },
    exposure: 1.1,
  },
  {
    id: "night",
    label: "Night",
    sun: { elevation: 38, azimuth: 118, color: 0x9db4ff, intensity: 0.6, moon: true },
    hemi: { sky: 0x30427a, ground: 0x151a2a, intensity: 0.8 },
    sky: { top: 0x040a20, bottom: 0x2b4482, curve: 0.35 },
    haze: { color: 0x101c3e, density: 0.8, tint: 0 },
    glow: { color: 0x1a2a5a, strength: 0.2, sun: 0 },
    stars: 1,
    moon: 1,
    lights: 1,
    clouds: [0.07, 0.085, 0.16],
    water: { tint: [0.02, 0.034, 0.075], glint: 0.6, foam: 0.05 },
    exposure: 1.15,
  },
];

const BY_ID = new Map(LIGHT_PRESETS.map((preset) => [preset.id, preset]));

/** Unit vector toward a compass bearing and elevation. North is −z, east +x. */
export function skyDirection(elevationDeg, azimuthDeg, target = new THREE.Vector3()) {
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  return target.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

/** Uniforms the sky dome's shader needs for presets; all inert by default. */
export function skyUniforms() {
  return {
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    glowColor: { value: new THREE.Color(0xffffff) },
    glowStrength: { value: 0 },
    sunDisc: { value: 0 },
    starAmount: { value: 0 },
    moonDir: { value: new THREE.Vector3(0, 1, 0) },
    moonStrength: { value: 0 },
    horizonFirst: { value: 0 },
  };
}

/**
 * Applies a preset to a FlightWorld. The world records the colours it started
 * with (`lightBase`), so "default" restores them exactly.
 */
export function applyLightPreset(world, id) {
  const preset = BY_ID.get(id) ?? LIGHT_PRESETS[0];
  world.lightId = preset.id;
  const base = world.lightBase;
  if (!base) return preset;
  const night = world.nightLights;
  const sky = world.sky.material.uniforms;
  const ocean = world.ocean.material.uniforms;
  const water = world.waterUniforms;
  const scene = world.scene;

  if (preset.id === "default") {
    world.hemi.color.copy(base.hemi.sky);
    world.hemi.groundColor.copy(base.hemi.ground);
    world.hemi.intensity = base.hemi.intensity;
    world.sun.color.copy(base.sun.color);
    world.sun.intensity = base.sun.intensity;
    world.sunOffset.copy(base.sunOffset);
    scene.fog.color.copy(base.fog.color);
    scene.fog.density = base.fog.density;
    sky.topColor.value.copy(base.sky.top);
    sky.bottomColor.value.copy(base.sky.bottom);
    sky.glowStrength.value = 0;
    sky.starAmount.value = 0;
    sky.moonStrength.value = 0;
    sky.sunDisc.value = 0;
    sky.horizonFirst.value = 0;
    ocean.sunDirection.value.copy(base.oceanSun);
    ocean.sunIntensity.value = base.oceanGlint;
    world.lakeSun.value.copy(base.lakeSun);
    water.waterGlint.value = base.oceanGlint;
    const tint = new THREE.Color(1, 1, 1);
    applyWaterTint(world, tint);
    world.renderer.toneMappingExposure = base.exposure;
    world.clouds.material.uniforms.cloudTint.value.set(1, 1, 1);
  } else {
    // The light itself: below the horizon the sun is only a glow in the sky,
    // so the directional light is kept just above it rather than lighting the
    // ground from underneath.
    const lightElevation = Math.max(preset.sun.elevation, 3);
    skyDirection(lightElevation, preset.sun.azimuth, world.sunOffset).multiplyScalar(base.sunOffset.length());
    world.sun.color.setHex(preset.sun.color);
    world.sun.intensity = preset.sun.intensity;
    world.hemi.color.setHex(preset.hemi.sky);
    world.hemi.groundColor.setHex(preset.hemi.ground);
    world.hemi.intensity = preset.hemi.intensity;

    // Haze takes a share of the area's own colour so a dusty canyon stays dusty
    // and a clear coast stays clear, whatever the hour.
    scene.fog.color.setHex(preset.haze.color).lerp(base.fog.color, preset.haze.tint);
    scene.fog.density = base.fog.density * preset.haze.density;
    sky.topColor.value.setHex(preset.sky.top);
    sky.bottomColor.value.setHex(preset.sky.bottom).lerp(base.sky.bottom, preset.haze.tint * 0.35);
    // Stand the fog on the horizon colour the sky ends in, so the two meet.
    scene.fog.color.lerp(sky.bottomColor.value, 0.9);

    const glowDirection = skyDirection(preset.sun.below ?? preset.sun.elevation, preset.sun.azimuth);
    sky.sunDir.value.copy(glowDirection);
    sky.glowColor.value.setHex(preset.glow.color);
    sky.glowStrength.value = preset.glow.strength;
    sky.sunDisc.value = preset.glow.sun;
    sky.horizonFirst.value = preset.sky.curve ?? 0.4;
    sky.starAmount.value = preset.stars;
    skyDirection(preset.sun.moon ? preset.sun.elevation : 40, preset.sun.moon ? preset.sun.azimuth : 100, sky.moonDir.value);
    sky.moonStrength.value = preset.moon;

    // Glitter follows whatever is lighting the water: the sun, or the moon.
    const glintDirection = skyDirection(preset.sun.elevation, preset.sun.azimuth);
    ocean.sunDirection.value.copy(glintDirection);
    ocean.sunIntensity.value = preset.water.glint;
    world.lakeSun.value.copy(glintDirection);
    water.waterGlint.value = preset.water.glint;
    applyWaterTint(world, new THREE.Color(...preset.water.tint), preset.water.foam ?? 1);
    // The reflected sky is what the water shows; keep it in step.
    ocean.skyTop.value.copy(sky.topColor.value);
    ocean.skyBottom.value.copy(sky.bottomColor.value);
    water.waterSkyTop.value.copy(sky.topColor.value);
    water.waterSkyBottom.value.copy(sky.bottomColor.value);
    world.renderer.toneMappingExposure = preset.exposure;
    world.clouds.material.uniforms.cloudTint.value.set(...preset.clouds);
  }

  if (preset.id === "default") {
    ocean.skyTop.value.copy(base.sky.top);
    ocean.skyBottom.value.copy(base.sky.bottom);
    water.waterSkyTop.value.copy(base.sky.top);
    water.waterSkyBottom.value.copy(base.sky.bottom);
  }

  const lights = preset.lights ?? 0;
  night?.setLevel(lights);
  world.nightLevel = lights;
  world.landingLight?.setLevel(lights);
  world.helipads?.setLevel(lights);
  world.setRunwayLightBoost?.(lights);
  // The weather grades the light last, from these clean preset values.
  world.weather?.grade();
  return preset;
}

function applyWaterTint(world, tint, foam = 1) {
  const ocean = world.ocean.material.uniforms;
  const base = world.lightBase.water;
  ocean.shallowColor.value.copy(base.shallow).multiply(tint);
  ocean.shelfColor.value.copy(base.shelf).multiply(tint);
  ocean.deepColor.value.copy(base.deep).multiply(tint);
  ocean.foamColor.value.copy(base.foam).multiplyScalar(foam);
  world.lakeDeep.value.copy(base.lakeDeep).multiply(tint);
  world.lakeShallow.value.copy(base.lakeShallow).multiply(tint);
}

// ---------------------------------------------------------------------------
// Night lights: towns and airport beacons
// ---------------------------------------------------------------------------

/**
 * Built-up areas, as places and rough extents: `radius` in metres, `count` the
 * number of lights, `stretch` and `angle` (compass degrees) elongate a cluster
 * along a coast or valley. Placed with the same linear lat/lon mapping as the
 * nav map and landmark callouts.
 */
export const TOWNS = {
  hawaii: [
    { lat: 21.376, lon: -157.93, radius: 2600, count: 380, stretch: 1.4, angle: 90 },
    { lat: 21.345, lon: -157.895, radius: 2200, count: 300, stretch: 1.3, angle: 80 },
    { lat: 21.3, lon: -157.86, radius: 3000, count: 620, stretch: 1.6, angle: 75 },
    { lat: 21.2795, lon: -157.828, radius: 1700, count: 520, stretch: 1.5, angle: 60 },
    { lat: 21.285, lon: -157.77, radius: 2200, count: 300, stretch: 1.5, angle: 70 },
    { lat: 21.285, lon: -157.71, radius: 1800, count: 200, stretch: 1.2, angle: 60 },
    { lat: 21.335, lon: -158.05, radius: 3200, count: 380, stretch: 1.3, angle: 90 },
    { lat: 21.39, lon: -157.98, radius: 2400, count: 320, stretch: 1.3, angle: 90 },
    { lat: 21.4, lon: -157.74, radius: 2600, count: 280, stretch: 1.2, angle: 30 },
    { lat: 21.42, lon: -157.8, radius: 2000, count: 220, stretch: 1.3, angle: 60 },
    { lat: 21.5, lon: -158.02, radius: 2000, count: 200, stretch: 1, angle: 0 },
    { lat: 21.59, lon: -158.1, radius: 1200, count: 80, stretch: 1.4, angle: 70 },
    { lat: 21.98, lon: -159.37, radius: 2200, count: 260, stretch: 1.3, angle: 80 },
    { lat: 22.08, lon: -159.32, radius: 1800, count: 180, stretch: 1.6, angle: 10 },
    { lat: 21.89, lon: -159.45, radius: 1500, count: 110, stretch: 1.3, angle: 80 },
    { lat: 21.97, lon: -159.71, radius: 1100, count: 70, stretch: 1.2, angle: 80 },
    { lat: 22.2, lon: -159.5, radius: 900, count: 50, stretch: 1.2, angle: 90 },
  ],
  "grand-canyon": [
    { lat: 36.054, lon: -112.14, radius: 1500, count: 140, stretch: 1.4, angle: 90 },
    { lat: 35.972, lon: -112.122, radius: 1300, count: 120, stretch: 1.3, angle: 0 },
    { lat: 36.044, lon: -111.826, radius: 500, count: 24, stretch: 1, angle: 0 },
    { lat: 36.1057, lon: -112.0947, radius: 400, count: 16, stretch: 1.5, angle: 20 },
  ],
  tahoe: [
    { lat: 38.94, lon: -119.98, radius: 3000, count: 520, stretch: 1.5, angle: 20 },
    { lat: 38.963, lon: -119.935, radius: 1100, count: 160, stretch: 1.2, angle: 0 },
    { lat: 39.167, lon: -120.145, radius: 1800, count: 220, stretch: 1.4, angle: 20 },
    { lat: 39.328, lon: -120.183, radius: 2400, count: 300, stretch: 1.4, angle: 130 },
    { lat: 39.25, lon: -119.95, radius: 1800, count: 220, stretch: 1.4, angle: 20 },
    { lat: 39.237, lon: -120.025, radius: 1000, count: 120, stretch: 1.4, angle: 90 },
    { lat: 39.197, lon: -120.235, radius: 1200, count: 100, stretch: 1.3, angle: 90 },
  ],
  moab: [
    { lat: 38.5733, lon: -109.5498, radius: 2200, count: 420, stretch: 1.9, angle: 160 },
    { lat: 38.52, lon: -109.46, radius: 1100, count: 80, stretch: 1.3, angle: 150 },
  ],
  "grand-teton": [
    { lat: 43.4799, lon: -110.7624, radius: 2400, count: 360, stretch: 1.3, angle: 0 },
    { lat: 43.59, lon: -110.82, radius: 900, count: 50, stretch: 1.2, angle: 0 },
  ],
  "sf-bay": [
    { lat: 37.775, lon: -122.425, radius: 3800, count: 1100, stretch: 1.2, angle: 60 },
    { lat: 37.765, lon: -122.485, radius: 2800, count: 520, stretch: 1.3, angle: 90 },
    { lat: 37.795, lon: -122.402, radius: 900, count: 420, stretch: 1.2, angle: 30 },
    { lat: 37.69, lon: -122.46, radius: 2000, count: 300, stretch: 1.3, angle: 120 },
    { lat: 37.63, lon: -122.41, radius: 2600, count: 360, stretch: 1.4, angle: 140 },
    { lat: 37.54, lon: -122.3, radius: 3200, count: 420, stretch: 1.4, angle: 140 },
    { lat: 37.8, lon: -122.25, radius: 3600, count: 760, stretch: 1.3, angle: 160 },
    { lat: 37.87, lon: -122.28, radius: 2200, count: 340, stretch: 1.3, angle: 170 },
    { lat: 37.77, lon: -122.26, radius: 1500, count: 240, stretch: 1.2, angle: 90 },
    { lat: 37.67, lon: -122.1, radius: 3400, count: 420, stretch: 1.4, angle: 140 },
    { lat: 37.935, lon: -122.35, radius: 2300, count: 280, stretch: 1.4, angle: 20 },
    { lat: 37.92, lon: -122.03, radius: 3000, count: 380, stretch: 1.3, angle: 90 },
    { lat: 37.97, lon: -122.52, radius: 2200, count: 280, stretch: 1.3, angle: 20 },
    { lat: 37.9, lon: -122.53, radius: 1700, count: 180, stretch: 1.3, angle: 40 },
    { lat: 38.1, lon: -122.55, radius: 2000, count: 160, stretch: 1.2, angle: 10 },
  ],
  "new-york": [
    { lat: 40.758, lon: -73.985, radius: 2600, count: 2200, stretch: 2.2, angle: 29 },
    { lat: 40.715, lon: -74.005, radius: 1500, count: 700, stretch: 1.3, angle: 20 },
    { lat: 40.8, lon: -73.955, radius: 2200, count: 900, stretch: 2, angle: 29 },
    { lat: 40.69, lon: -73.97, radius: 3200, count: 1100, stretch: 1.3, angle: 60 },
    { lat: 40.73, lon: -73.9, radius: 3800, count: 1000, stretch: 1.3, angle: 80 },
    { lat: 40.72, lon: -74.06, radius: 2400, count: 600, stretch: 1.4, angle: 20 },
    { lat: 40.66, lon: -74.2, radius: 3000, count: 500, stretch: 1.3, angle: 30 },
    { lat: 40.85, lon: -74.05, radius: 3200, count: 460, stretch: 1.3, angle: 20 },
    { lat: 40.58, lon: -74.12, radius: 3000, count: 400, stretch: 1.3, angle: 40 },
    { lat: 40.66, lon: -73.8, radius: 3000, count: 420, stretch: 1.3, angle: 70 },
  ],
  rainier: [
    { lat: 46.607, lon: -121.675, radius: 900, count: 60, stretch: 1.4, angle: 90 },
    { lat: 46.75, lon: -121.98, radius: 700, count: 40, stretch: 1.3, angle: 90 },
  ],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POINT_VERTEX = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 color;
  attribute float size;
  attribute float flash;
  uniform float level;
  uniform float time;
  uniform float scale;
  uniform float pixelRatio;
  varying vec3 vColor;
  varying float vFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float distance = max(-mv.z, 1.0);
    // Sprites shrink with distance but never below a pixel or two, so a far
    // town is a few warm specks rather than nothing.
    float px = size * scale / distance;
    gl_PointSize = clamp(px, 1.6 * pixelRatio, 16.0 * pixelRatio);
    float on = 1.0;
    if (flash > 0.5) {
      // The beacon: white and green in turn.
      float phase = mod(time, 2.4);
      on = flash < 1.5 ? step(phase, 1.2) : step(1.2, phase);
    }
    vColor = color * on;
    // Small sprites fade as they pass under the clamp, which keeps distant
    // lights from reading brighter than near ones.
    vFade = level * smoothstep(0.0, 1.0, px / (1.6 * pixelRatio) * 0.8 + 0.2)
      * (1.0 - smoothstep(9000.0, 15000.0, distance));
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vColor;
  varying float vFade;
  void main() {
    #include <logdepthbuf_fragment>
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(1.0 - d, 0.0), 1.6);
    if (a * vFade < 0.01) discard;
    gl_FragColor = vec4(vColor * a * vFade, 1.0);
  }
`;

/**
 * Town clusters and airport beacons: one additive point cloud for the whole
 * area, one draw call. Everything stays off (and unrendered) in daylight.
 */
export class NightLights {
  constructor(world) {
    this.world = world;
    this.level = 0;
    this.group = new THREE.Group();
    this.group.name = "night-lights";
    this.group.visible = false;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        level: { value: 0 },
        time: { value: 0 },
        scale: { value: 800 },
        pixelRatio: { value: 1 },
      },
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = null;
    // How many of the town lights to draw: the Graphics setting.
    this.density = 1;
    // Strength of the city-light streaks on the sea (the Graphics setting).
    this.streaks = 1;
    world.scene.add(this.group);
  }

  setDensity(density) {
    if (density === this.density) return;
    this.density = density;
    if (this.lastBuild && this.points) this.build(...this.lastBuild);
  }

  setStreaks(amount) {
    this.streaks = amount;
    this.applyStreaks();
  }

  /** Hands the biggest towns to the ocean shader, which reflects them at night. */
  applyStreaks() {
    const uniforms = this.world.ocean?.material.uniforms;
    if (!uniforms) return;
    uniforms.cityLevel.value = this.level * this.streaks;
    uniforms.cityLights.value.forEach((v, i) => {
      const c = this.clusters?.[i];
      if (c) v.set(c.x, c.z, c.r, c.w);
      else v.set(0, 0, 1, 0);
    });
  }

  /** Lays the area's towns and airport beacons on its terrain. */
  build(region, metadata, airports) {
    this.lastBuild = [region, metadata, airports];
    this.clear();
    this.clusters = [];
    const positions = [];
    const colors = [];
    const sizes = [];
    const flashes = [];
    const random = mulberry32(region.id.length * 9973 + 17);
    const palette = [
      new THREE.Color(1.0, 0.82, 0.5),
      new THREE.Color(1.0, 0.9, 0.7),
      new THREE.Color(1.0, 0.7, 0.38),
      new THREE.Color(0.95, 0.96, 1.0),
    ];

    const [west, south, east, north] = metadata.sourceBounds;
    const [width, depth] = metadata.worldSize;
    const toWorld = ({ lat, lon }) => ({
      x: ((lon - west) / (east - west) - 0.5) * width,
      z: ((north - lat) / (north - south) - 0.5) * depth,
    });

    this.clusters = [];
    for (const town of TOWNS[region.id] ?? []) {
      const centre = toWorld(town);
      const radius = town.radius * WORLD_PER_METRE;
      this.clusters.push({ x: centre.x, z: centre.z, r: radius * town.stretch * 0.8, w: Math.min(1, town.count / 500) * 0.55 });
      const angle = THREE.MathUtils.degToRad(town.angle);
      // Long axis along `angle`; the short axis is the cluster's own radius.
      const along = new THREE.Vector2(Math.sin(angle), -Math.cos(angle));
      const across = new THREE.Vector2(-along.y, along.x);
      const count = Math.max(1, Math.ceil((lowPower() ? Math.ceil(town.count / 2) : town.count) * this.density));
      for (let i = 0; i < count; i += 1) {
        // Dense core, sparse edge, with a loose grid so it reads as streets.
        const r = Math.pow(random(), 0.62);
        const theta = random() * Math.PI * 2;
        let u = Math.cos(theta) * r * radius * town.stretch;
        let v = Math.sin(theta) * r * radius;
        const grid = radius * 0.045;
        u = Math.round(u / grid) * grid + (random() - 0.5) * grid * 0.5;
        v = Math.round(v / grid) * grid + (random() - 0.5) * grid * 0.5;
        const x = centre.x + along.x * u + across.x * v;
        const z = centre.z + along.y * u + across.y * v;
        if (this.world.surfaceAt(x, z) === "water") continue;
        const y = this.world.getTerrainHeight(x, z);
        positions.push(x, y + 0.25, z);
        const pick = palette[Math.floor(random() * palette.length)];
        const glow = 0.55 + random() * 0.45;
        colors.push(pick.r * glow, pick.g * glow, pick.b * glow);
        sizes.push(0.55 + random() * 0.5);
        flashes.push(0);
      }
    }

    // Beacons: a white and a green sprite at each airfield, flashing in turn.
    for (const airport of airports ?? []) {
      const lines = (airport.runways ?? [])
        .filter((runway) => !runway.water)
        .map((runway) => [...runway.ends[0].world, ...runway.ends[1].world]);
      if (!lines.length) continue;
      let x = 0;
      let z = 0;
      for (const [x1, z1, x2, z2] of lines) {
        x += (x1 + x2) / 2;
        z += (z1 + z2) / 2;
      }
      x /= lines.length;
      z /= lines.length;
      // A little off the runways, on a tower: 30 m up.
      const y = this.world.getTerrainHeight(x, z) + 3;
      for (const [flash, color] of [[1, new THREE.Color(1, 0.98, 0.9)], [2, new THREE.Color(0.3, 1, 0.5)]]) {
        positions.push(x + 3, y, z + 3);
        colors.push(color.r * 1.2, color.g * 1.2, color.b * 1.2);
        sizes.push(3);
        flashes.push(flash);
      }
    }

    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.Float32BufferAttribute(sizes, 1));
    geometry.setAttribute("flash", new THREE.Float32BufferAttribute(flashes, 1));
    geometry.computeBoundingSphere();
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.clusters.sort((a, b) => b.w - a.w);
    this.setLevel(this.level);
  }

  clear() {
    if (!this.points) return;
    this.group.remove(this.points);
    this.points.geometry.dispose();
    this.points = null;
  }

  setLevel(level) {
    this.level = level;
    this.material.uniforms.level.value = level;
    this.group.visible = level > 0.01 && Boolean(this.points);
    this.applyStreaks();
  }

  update(dt) {
    if (!this.group.visible) return;
    const { renderer, camera } = this.world;
    const uniforms = this.material.uniforms;
    uniforms.time.value += dt;
    const pixelRatio = renderer.getPixelRatio();
    uniforms.pixelRatio.value = pixelRatio;
    // Pixels per world unit at one unit of distance.
    const height = renderer.domElement.clientHeight || 720;
    uniforms.scale.value = (height * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }
}

// ---------------------------------------------------------------------------
// Landing light
// ---------------------------------------------------------------------------

/**
 * The aircraft's landing light, as the pool it throws on the ground ahead: a
 * single additive quad laid where the beam meets the terrain. No dynamic light
 * is added to the scene, so it costs one draw call and a short ray march.
 */
export class LandingLight {
  constructor(world) {
    this.world = world;
    this.level = 0;
    this.on = true;
    this.material = new THREE.ShaderMaterial({
      uniforms: { strength: { value: 0 } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float strength;
        varying vec2 vUv;
        void main() {
          #include <logdepthbuf_fragment>
          float d = length(vUv);
          float a = pow(max(1.0 - d, 0.0), 1.5) * strength;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * a, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const geometry = new THREE.PlaneGeometry(2, 2);
    geometry.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    world.scene.add(this.mesh);
    this.direction = new THREE.Vector3();
    this.point = new THREE.Vector3();
  }

  setLevel(level) {
    this.level = level;
    if (level <= 0.3) this.mesh.visible = false;
  }

  toggle() {
    this.on = !this.on;
    if (!this.on) this.mesh.visible = false;
    return this.on;
  }

  update() {
    const world = this.world;
    const active = this.level > 0.3 && this.on && world.running && !world.crashed;
    if (!active) {
      this.mesh.visible = false;
      return;
    }
    const { position, heading, pitch } = world.state;
    // Aimed slightly below the nose, the way a cowl or wing-root lamp is.
    const aim = pitch - 0.07;
    this.direction.set(
      Math.sin(heading) * Math.cos(aim),
      Math.sin(aim),
      -Math.cos(heading) * Math.cos(aim),
    );

    // March the beam out to where it meets the ground, 25 m at a time and
    // out to 1.2 km, then settle the hit between the last two steps.
    const step = lowPower() ? 5 : 2.5;
    let hit = null;
    let previous = 0;
    for (let t = step; t <= 120; t += step) {
      const x = position.x + this.direction.x * t;
      const y = position.y + this.direction.y * t;
      const z = position.z + this.direction.z * t;
      const ground = world.getTerrainHeight(x, z);
      if (y <= ground) {
        let lo = previous;
        let hi = t;
        for (let i = 0; i < 4; i += 1) {
          const mid = (lo + hi) / 2;
          const gx = position.x + this.direction.x * mid;
          const gy = position.y + this.direction.y * mid;
          const gz = position.z + this.direction.z * mid;
          if (gy <= world.getTerrainHeight(gx, gz)) hi = mid;
          else lo = mid;
        }
        hit = hi;
        break;
      }
      previous = t;
    }
    if (hit === null) {
      this.mesh.visible = false;
      return;
    }

    const metres = hit / WORLD_PER_METRE;
    this.point.copy(position).addScaledVector(this.direction, hit);
    const ground = world.getTerrainHeight(this.point.x, this.point.z);
    // A wide beam, so the pool grows with distance, and stretches along the
    // line of sight where the beam meets the ground at a low angle.
    const radius = Math.max(0.5, hit * Math.tan(THREE.MathUtils.degToRad(11)));
    const grazing = Math.max(Math.abs(this.direction.y), 0.14);
    const stretch = Math.min(3.5, 1 / (grazing * 2.2) + 0.8);
    this.mesh.position.set(this.point.x, ground + 0.12 + hit * 0.002, this.point.z);
    this.mesh.rotation.set(0, -heading, 0);
    this.mesh.scale.set(radius * 1.15, 1, radius * stretch);
    // Inverse-square with a floor, so a runway a few hundred feet ahead is
    // clearly lit and a far one is a faint wash.
    const brightness = THREE.MathUtils.clamp(Math.pow(110 / Math.max(metres, 30), 1.0), 0.2, 1.0);
    this.material.uniforms.strength.value = brightness * this.level;
    this.mesh.visible = true;
  }
}
