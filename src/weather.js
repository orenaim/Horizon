import * as THREE from "three";
import { landmarkToWorld } from "./landmarks.js";

/**
 * Living weather: cloud decks, storm cells, rain, a steady wind with gusts, and
 * light turbulence.
 *
 * Everything here is cheap on purpose. A deck is a few big camera-following
 * planes shaded with layered noise; storm cells are the same instanced
 * billboards the trade-wind cumulus use; rain is one line-segment draw. The
 * weather never touches the aircraft's handling beyond a steady push, soft
 * gusts and small bumps, all of which a calm-turbulence assist halves.
 *
 * Units: one world unit is 10 m, headings are degrees clockwise from north,
 * north is -z and east is +x.
 */

const KT = 0.0514444; // knots to world units per second

/**
 * `deck`: a layered noise deck. `base` and `depth` are offsets from the area's
 * cloud base, in world units; `lo`/`hi` are the noise thresholds that decide
 * coverage (lower means more cloud). `wind.offset` turns the wind away from the
 * area's own trade wind, so a stronger preset arrives from a crossing angle.
 * `turb` is the bump strength, `fog` the visibility lost in the open air.
 */
export const WEATHER = [
  { id: "clear", label: "Clear", blurb: "Today's sky", wind: { kt: 0, gust: 0, offset: 0 }, turb: 0 },
  {
    id: "scattered",
    label: "Scattered",
    blurb: "Broken cloud, light wind",
    wind: { kt: 8, gust: 3, offset: 0 },
    turb: 0.18,
    extraCumulus: true,
    deck: { base: 200, depth: 22, lo: 0.5, hi: 0.6, layers: 3, alpha: 0.7 },
  },
  {
    id: "overcast",
    label: "Overcast",
    blurb: "A low grey ceiling",
    wind: { kt: 10, gust: 4, offset: 20 },
    turb: 0.28,
    hideCumulus: true,
    deck: { base: 55, depth: 55, lo: 0.2, hi: 0.46, layers: 5, alpha: 0.6 },
    grade: { sun: 0.32, hemi: 1.1, grey: 0.55, dim: 0.88, haze: 1.7, sky: 0.9 },
    fog: 0.0007,
  },
  {
    id: "windy",
    label: "Windy",
    blurb: "Gusts and broken cloud",
    wind: { kt: 20, gust: 10, offset: 55 },
    turb: 0.6,
    extraCumulus: true,
    deck: { base: 160, depth: 25, lo: 0.46, hi: 0.58, layers: 3, alpha: 0.7 },
    grade: { sun: 0.85, hemi: 1, grey: 0.08, dim: 1, haze: 1.1, sky: 0.1 },
  },
  {
    id: "storm",
    label: "Storm",
    blurb: "Dark cells and rain",
    wind: { kt: 24, gust: 14, offset: 80 },
    turb: 1,
    hideCumulus: true,
    deck: { base: 45, depth: 70, lo: 0.12, hi: 0.4, layers: 5, alpha: 0.72, dark: 0.55 },
    cells: 9,
    rain: true,
    thunder: true,
    grade: { sun: 0.14, hemi: 0.85, grey: 0.7, dim: 0.62, haze: 2.1, sky: 1 },
    fog: 0.0009,
  },
  {
    // Dawn mist in the Tahoe basin: a thin, gold-topped bank of ground fog
    // that sits on the lake and the valley floor and thins toward the ridges.
    // Its base is set against the area's cloud base so it lies at lake level.
    id: "valley-fog",
    label: "Valley fog",
    blurb: "Dawn mist fills the basin",
    areas: ["tahoe", "grand-teton", "moab"],
    // Where the mist sits differs by valley: the lake, the Jackson Hole floor, the Colorado river bottom.
    deckByArea: {
      "grand-teton": { base: -138, depth: 16, bank: { lat: 43.65, lon: -110.72, inner: 600, outer: 1500 } },
      moab: { base: -128, depth: 14, layers: 10, alpha: 0.5, bank: { lat: 38.58, lon: -109.55, inner: 350, outer: 900 } },
    },
    wind: { kt: 3, gust: 1, offset: 0 },
    turb: 0.08,
    deck: {
      base: -106,
      depth: 18,
      lo: 0.3,
      hi: 0.52,
      layers: 6,
      alpha: 0.7,
      gold: true,
      bank: { lat: 39.09, lon: -120.03, inner: 900, outer: 2200 },
    },
    grade: { sun: 0.9, hemi: 1, grey: 0.12, dim: 1, haze: 1.15, sky: 0.15 },
  },
  {
    // Karl: San Francisco's marine layer. A thin, bright stratus bank pours
    // through the Golden Gate and fills the strait; it has an edge, so there is
    // clear air inland. The tops sit below the bridge towers.
    id: "fog",
    label: "Fog",
    blurb: "Karl pours through the Gate",
    areas: ["sf-bay"],
    wind: { kt: 12, gust: 3, offset: 0 },
    turb: 0.1,
    deck: {
      base: 0.6,
      depth: 17,
      lo: 0.3,
      hi: 0.52,
      layers: 6,
      alpha: 0.7,
      gold: true,
      // Centred off the Gate, to the west; `inner`/`outer` are world units.
      bank: { lat: 37.815, lon: -122.53, inner: 700, outer: 1700 },
    },
    grade: { sun: 0.9, hemi: 1, grey: 0.12, dim: 1, haze: 1.15, sky: 0.15 },
  },
];

const BY_ID = new Map(WEATHER.map((entry) => [entry.id, entry]));
export const weatherById = (id) => BY_ID.get(id) ?? WEATHER[0];

const smooth = (x) => x * x * (3 - 2 * x);

/** Smooth, never-repeating-looking noise in -1..1 from a few incommensurate waves. */
function wobble(t, seed) {
  return (
    Math.sin(t * 0.53 + seed) * 0.5 +
    Math.sin(t * 1.31 + seed * 2.3) * 0.3 +
    Math.sin(t * 2.9 + seed * 4.1) * 0.2
  );
}

const DECK_VERTEX = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }
`;

const DECK_FRAGMENT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>
  varying vec3 vWorld;
  uniform vec2 drift;
  uniform vec2 seed;
  uniform float lo;
  uniform float hi;
  uniform float alpha;
  uniform float shade;
  uniform float flash;
  uniform vec3 topColor;
  uniform vec3 underColor;
  uniform vec3 glowColor;
  uniform vec3 sunDir;
  uniform vec4 bank;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < OCTAVES; i++) {
      s += a * vnoise(p);
      p = p * 2.07 + 17.3;
      a *= 0.5;
    }
    return s;
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = (vWorld.xz + drift) * 0.0042 + seed;
    float n = fbm(p);
    float density = smoothstep(lo, hi, n);
    if (bank.w > 0.0) {
      // A fog bank has an edge: thick over the strait, thinning to clear air.
      float d = distance(vWorld.xz, bank.xy);
      density = mix(density, 1.0, 0.25 * (1.0 - smoothstep(bank.z * 0.5, bank.z, d)));
      density *= 1.0 - smoothstep(bank.z, bank.w, d);
    }
    float height = abs(cameraPosition.y - vWorld.y);
    // Fades out within a few metres, so passing through a layer is a soft veil
    // rather than a flat plane cutting the view.
    float soft = smoothstep(1.5, 16.0, height);
    float reach = distance(vWorld.xz, cameraPosition.xz);
    float rim = 1.0 - smoothstep(5200.0, 9800.0, reach);
    float a = density * alpha * soft * rim;
    if (bank.w > 0.0) {
      // Where a flat layer meets sloping ground it leaves a hard contour. Patchy
      // density breaks those lines up, so stacked layers read as mist, not terraces.
      a *= mix(0.45, 1.0, smoothstep(0.2, 0.8, vnoise(vWorld.xz * 0.012 + seed * 5.0)));
    }
    if (a < 0.004) discard;

    bool above = cameraPosition.y > vWorld.y;
    vec3 view = normalize(vWorld - cameraPosition);
    float toSun = max(dot(view, normalize(sunDir)), 0.0);
    float glow = pow(toSun, 5.0);
    vec3 col;
    if (above) {
      // Thick cloud is bright on top; thin cloud lets the shadowed body show.
      col = mix(underColor * 1.35, topColor, smoothstep(0.2, 1.0, density));
      col += glowColor * glow * 0.5;
    } else {
      // From below the underside is grey, with a lit edge where it is thin
      // and the sun is behind it.
      col = mix(underColor, topColor * 0.8, (1.0 - density) * 0.45);
      col += glowColor * glow * (1.0 - density * 0.6) * 0.55;
    }
    col *= mix(0.78, 1.0, shade);
    col += vec3(flash) * 0.9;
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

const CELL_VERTEX = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  attribute vec3 instanceCentre;
  attribute vec3 instanceOffset;
  attribute vec2 instanceScale;
  attribute float instanceShade;
  attribute vec2 instanceCell;
  attribute float instanceFlip;
  uniform vec2 drift;
  uniform float span;
  uniform vec2 around;
  uniform float baseY;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    // Cells repeat around the aircraft, so a storm is always somewhere near.
    vec3 centre = instanceCentre;
    centre.xz += drift;
    centre.xz = around + mod(centre.xz - around + span * 0.5, span) - span * 0.5;
    centre.y += baseY;
    vec4 mvPosition = viewMatrix * vec4(centre + instanceOffset, 1.0);
    mvPosition.xy += position.xy * instanceScale;
    vUv = vec2(instanceFlip > 0.0 ? uv.x : 1.0 - uv.x, uv.y) * 0.5 + instanceCell;
    vShade = instanceShade;
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }
`;

const CELL_FRAGMENT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>
  uniform sampler2D map;
  uniform vec3 topColor;
  uniform vec3 underColor;
  uniform float flash;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    #include <logdepthbuf_fragment>
    vec4 texel = texture2D(map, vUv);
    float a = texel.a * 0.95;
    if (a < 0.004) discard;
    vec3 col = mix(underColor, topColor, smoothstep(0.08, 0.95, vShade)) * (0.85 + 0.3 * smoothstep(0.7, 1.0, vShade)) * texel.r + vec3(flash) * 0.8;
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

const RAIN_VERTEX = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 seed;
  attribute float tail;
  uniform vec3 relative;
  uniform float time;
  uniform float box;
  uniform float strength;
  varying float vAlpha;
  void main() {
    // Rain as the aircraft meets it: the air's motion relative to the wings.
    vec3 inside = mod(seed * box + relative * time, box) - box * 0.5;
    vec3 direction = normalize(relative);
    vec3 world = cameraPosition + inside - direction * tail * 0.4;
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
    float keep = step(fract(seed.x * 91.7 + seed.z * 13.3), strength);
    float edge = 1.0 - smoothstep(0.35, 0.5, length(inside) / box);
    vAlpha = keep * edge * (1.0 - tail * 0.8);
  }
`;

const RAIN_FRAGMENT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 color;
  varying float vAlpha;
  void main() {
    #include <logdepthbuf_fragment>
    if (vAlpha < 0.01) discard;
    gl_FragColor = vec4(color, vAlpha * 0.5);
  }
`;

export class Weather {
  /**
   * @param {object} world The FlightWorld: scene, sun, hemisphere light, sky,
   *   camera and cloud atlas are used; wind and bumps are read back by it.
   */
  constructor(world) {
    this.world = world;
    this.id = "clear";
    this.preset = WEATHER[0];
    this.windFrom = 0;
    this.time = 0;
    this.quality = "high";
    this.flash = 0;
    this.nextFlash = 12;
    this.calm = false;
    // Read by the flight model each frame.
    this.windVelocity = new THREE.Vector2();
    this.windKt = 0;
    this.gustKt = 0;
    this.vertical = 0;
    this.rollKick = 0;
    this.pitchKick = 0;
    this.rain = 0;
    this.inCloud = 0;
    this.thunder = null;

    this.group = new THREE.Group();
    this.group.name = "weather";
    this.group.visible = false;
    world.scene.add(this.group);
    this.layers = [];
    this.cells = null;
    this.rainLines = null;
    this.extra = null;
    this.drift = new THREE.Vector2();
    this.cellDrift = new THREE.Vector2();
    this.cellCentres = [];
    this.graded = null;
    this.slow = 0;
    this.autoQuality = true;
  }

  get active() {
    return this.id !== "clear";
  }

  /** Chooses a weather. `windFrom` overrides the area-derived wind direction. */
  set(id, { windFrom } = {}) {
    let preset = weatherById(id);
    // Area-only weather (the San Francisco fog) is clear anywhere else.
    if (preset.areas && !preset.areas.includes(this.world.region?.id)) preset = WEATHER[0];
    const local = preset.deckByArea?.[this.world.region?.id];
    if (local) preset = { ...preset, deck: { ...preset.deck, ...local } };
    this.id = preset.id;
    this.preset = preset;
    this.windOverride = windFrom ?? null;
    this.updateWindDirection();
    this.world.applySeaState?.();
    this.rebuild();
    this.world.setLight(this.world.lightId);
    this.flash = 0;
    this.nextFlash = 10 + Math.random() * 12;
  }

  /** The area's reported wind, turned by the preset so stronger air crosses the runways. */
  updateWindDirection() {
    const region = this.world.region;
    const base = Number(region?.conditions?.match(/Wind (\d+)°/)?.[1] ?? 270);
    this.windFrom = this.windOverride ?? ((base + this.preset.wind.offset) % 360);
  }

  /** Scales how many raindrops are drawn (the Graphics setting). */
  setRainScale(scale) {
    if (scale === (this.rainScale ?? 1)) return;
    this.rainScale = scale;
    if (this.preset?.rain) this.rebuild();
  }

  setQuality(quality) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.rebuild();
    this.world.setLight(this.world.lightId);
  }

  /** The cumulus field the Scattered and Windy skies add on top of the trade-wind one. */
  ensureExtraCumulus() {
    if (this.extra) return;
    const world = this.world;
    const geometry = world.createCloudGeometry(54, world.cloudSpan);
    this.extra = new THREE.Mesh(geometry, world.clouds.material);
    this.extra.frustumCulled = false;
    this.extra.renderOrder = 2;
    this.extra.position.y = world.clouds.position.y + 40;
    world.scene.add(this.extra);
  }

  rebuild() {
    const world = this.world;
    const preset = this.preset;
    for (const layer of this.layers) {
      this.group.remove(layer);
      layer.geometry.dispose();
      layer.material.dispose();
    }
    this.layers = [];
    if (this.cells) {
      this.group.remove(this.cells);
      this.cells.geometry.dispose();
      this.cells.material.dispose();
      this.cells = null;
    }
    if (this.rainLines) {
      this.group.remove(this.rainLines);
      this.rainLines.geometry.dispose();
      this.rainLines.material.dispose();
      this.rainLines = null;
    }
    if (preset.extraCumulus) this.ensureExtraCumulus();
    if (this.extra) this.extra.visible = Boolean(preset.extraCumulus);
    world.clouds.visible = !preset.hideCumulus;
    this.group.visible = this.active;
    if (!this.active) return;

    if (preset.deck) this.buildDeck(preset.deck);
    if (preset.cells && this.quality !== "low") this.buildCells(preset.cells);
    if (preset.rain) this.buildRain();
  }

  /** Where a fog bank sits in this area's world, or null when the area has no frame yet. */
  bankCentre(deck) {
    const metadata = this.world.terrainMetadata;
    if (!deck.bank || !metadata) return null;
    return landmarkToWorld(metadata, { lat: deck.bank.lat, lon: deck.bank.lon });
  }

  /** 0..1 how much of a fog bank covers a point (1 inside, falling to 0 at the edge). */
  bankAt(x, z) {
    const deck = this.preset.deck;
    const centre = deck?.bank && this.bankCentre(deck);
    if (!centre) return 1;
    const d = Math.hypot(x - centre.x, z - centre.z);
    const t = THREE.MathUtils.clamp((d - deck.bank.inner) / (deck.bank.outer - deck.bank.inner), 0, 1);
    return 1 - t * t * (3 - 2 * t);
  }

  buildDeck(deck) {
    const layers = this.quality === "low" ? Math.max(2, Math.ceil(deck.layers / 2.5)) : deck.layers;
    const octaves = this.quality === "low" ? 2 : 3;
    // One big disc, laid flat and kept under the camera; the noise is read in
    // world space, so the sky does not slide as it follows.
    const geometry = new THREE.PlaneGeometry(2, 2, 1, 1).rotateX(-Math.PI / 2).scale(9800, 1, 9800);
    for (let i = 0; i < layers; i += 1) {
      const t = layers === 1 ? 0.5 : i / (layers - 1);
      const material = new THREE.ShaderMaterial({
        defines: { OCTAVES: octaves },
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            drift: { value: new THREE.Vector2() },
            seed: { value: new THREE.Vector2(i * 7.31 + 3.1, i * 3.77 + 11.9) },
            lo: { value: deck.lo },
            hi: { value: deck.hi },
            alpha: { value: Math.min(1, deck.alpha * (1.05 - t * 0.2)) },
            shade: { value: t },
            flash: { value: 0 },
            topColor: { value: new THREE.Color(1, 1, 1) },
            underColor: { value: new THREE.Color(0.6, 0.65, 0.72) },
            glowColor: { value: new THREE.Color(0, 0, 0) },
            sunDir: { value: new THREE.Vector3(0, 1, 0) },
            bank: { value: new THREE.Vector4(0, 0, 0, 0) },
          },
        ]),
        vertexShader: DECK_VERTEX,
        fragmentShader: DECK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      });
      const mesh = new THREE.Mesh(geometry.clone(), material);
      mesh.frustumCulled = false;
      mesh.userData.height = deck.base + deck.depth * t;
      const bank = this.bankCentre(deck);
      if (bank) material.uniforms.bank.value.set(bank.x, bank.z, deck.bank.inner, deck.bank.outer);
      this.layers.push(mesh);
      this.group.add(mesh);
    }
    geometry.dispose();
  }

  buildCells(count) {
    const world = this.world;
    const span = 6000;
    const centres = [];
    const offsets = [];
    const scales = [];
    const shades = [];
    const cellsUv = [];
    const flips = [];
    const random = (min, max) => min + Math.random() * (max - min);
    this.cellCentres = [];
    for (let c = 0; c < count; c += 1) {
      const x = random(-span / 2, span / 2);
      const z = random(-span / 2, span / 2);
      const width = random(190, 270);
      const height = random(380, 560);
      this.cellCentres.push({ x, z, radius: width * 1.4, top: height });
      const puffs = 260;
      for (let p = 0; p < puffs; p += 1) {
        const rise = Math.pow(Math.random(), 1.25);
        // A tower that spreads into an anvil near the top.
        const anvil = smooth(Math.max(0, (rise - 0.72) / 0.28));
        const spread = width * (0.62 - 0.2 * rise + 1.2 * anvil) * Math.sqrt(Math.random());
        const angle = Math.random() * Math.PI * 2;
        const size = width * random(0.75, 1.25) * (1 + anvil * 0.5);
        centres.push(x, 0, z);
        offsets.push(Math.cos(angle) * spread, rise * height, Math.sin(angle) * spread);
        scales.push(size, size * random(0.7, 0.95));
        shades.push(THREE.MathUtils.clamp(0.1 + rise * 0.95 + random(-0.1, 0.1), 0, 1));
        const variant = Math.floor(Math.random() * 4);
        cellsUv.push((variant % 2) * 0.5, Math.floor(variant / 2) * 0.5);
        flips.push(Math.random() < 0.5 ? -1 : 1);
      }
    }
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.attributes.position);
    geometry.setAttribute("uv", quad.attributes.uv);
    const attribute = (values, size) => new THREE.InstancedBufferAttribute(new Float32Array(values), size);
    geometry.setAttribute("instanceCentre", attribute(centres, 3));
    geometry.setAttribute("instanceOffset", attribute(offsets, 3));
    geometry.setAttribute("instanceScale", attribute(scales, 2));
    geometry.setAttribute("instanceShade", attribute(shades, 1));
    geometry.setAttribute("instanceCell", attribute(cellsUv, 2));
    geometry.setAttribute("instanceFlip", attribute(flips, 1));
    geometry.instanceCount = flips.length;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          map: { value: world.clouds.material.uniforms.map.value },
          drift: { value: new THREE.Vector2() },
          around: { value: new THREE.Vector2() },
          span: { value: span },
          baseY: { value: 0 },
          flash: { value: 0 },
          topColor: { value: new THREE.Color(0.7, 0.7, 0.72) },
          underColor: { value: new THREE.Color(0.14, 0.15, 0.18) },
        },
      ]),
      vertexShader: CELL_VERTEX,
      fragmentShader: CELL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.cells = new THREE.Mesh(geometry, material);
    this.cells.frustumCulled = false;
    this.cells.renderOrder = 30;
    this.cellSpan = span;
    this.group.add(this.cells);
  }

  buildRain() {
    const count = Math.round((this.quality === "low" ? 900 : 2200) * (this.rainScale ?? 1));
    const seeds = new Float32Array(count * 2 * 3);
    const tails = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      const x = Math.random();
      const y = Math.random();
      const z = Math.random();
      for (let end = 0; end < 2; end += 1) {
        const k = (i * 2 + end) * 3;
        seeds[k] = x;
        seeds[k + 1] = y;
        seeds[k + 2] = z;
        tails[i * 2 + end] = end;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3));
    geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 3));
    geometry.setAttribute("tail", new THREE.BufferAttribute(tails, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        relative: { value: new THREE.Vector3(0, -1, 0) },
        time: { value: 0 },
        box: { value: 9 },
        strength: { value: 0 },
        color: { value: new THREE.Color(0.72, 0.78, 0.86) },
      },
      vertexShader: RAIN_VERTEX,
      fragmentShader: RAIN_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geometry, material);
    this.rainLines.frustumCulled = false;
    this.rainLines.renderOrder = 40;
    this.group.add(this.rainLines);
  }

  /**
   * Re-grades the light for the weather, after the Light preset has been
   * applied: a flatter sun, greyer sky and haze, and the colours the clouds
   * are lit with. Called at the end of `applyLightPreset`, so a change of
   * hour or area re-applies it from the clean preset values.
   */
  grade() {
    const world = this.world;
    const preset = this.preset;
    const sky = world.sky.material.uniforms;
    const fog = world.scene.fog;
    const g = preset.grade;
    if (g) {
      const tone = (color, grey, dim) => {
        const l = color.r * 0.3 + color.g * 0.59 + color.b * 0.11;
        color.lerp(new THREE.Color(l, l, l), grey).multiplyScalar(dim);
      };
      world.sun.intensity *= g.sun;
      world.hemi.intensity *= g.hemi;
      tone(sky.topColor.value, g.sky * g.grey, g.dim);
      tone(sky.bottomColor.value, g.sky * g.grey * 0.7, g.dim * 1.05);
      tone(fog.color, g.grey, g.dim * 1.05);
      fog.density *= g.haze;
      sky.glowStrength.value *= 1 - g.grey * 0.8;
      sky.sunDisc.value *= 1 - g.grey;
      const ocean = world.ocean.material.uniforms;
      ocean.sunIntensity.value *= g.sun;
      // Water takes the grey of the sky it reflects.
      const waterDim = THREE.MathUtils.lerp(1, g.dim, 0.9);
      for (const color of [ocean.shallowColor.value, ocean.shelfColor.value, ocean.deepColor.value, world.lakeDeep.value, world.lakeShallow.value]) {
        tone(color, g.grey * 0.75, waterDim * (this.id === "storm" ? 0.85 : 1));
      }
      tone(ocean.foamColor.value, g.grey * 0.5, g.dim);
      world.waterUniforms.waterGlint.value *= g.sun;
      ocean.skyTop.value.copy(sky.topColor.value);
      ocean.skyBottom.value.copy(sky.bottomColor.value);
      world.waterUniforms.waterSkyTop.value.copy(sky.topColor.value);
      world.waterUniforms.waterSkyBottom.value.copy(sky.bottomColor.value);
    }
    // Where the light settles after grading: this is what clouds are lit by.
    this.graded = {
      fogColor: fog.color.clone(),
      fogDensity: fog.density,
      skyTop: sky.topColor.value.clone(),
      skyBottom: sky.bottomColor.value.clone(),
      hemi: world.hemi.intensity,
    };
    if (!this.active) return;

    const tint = world.clouds.material.uniforms.cloudTint.value;
    const dark = preset.deck?.dark ?? 1;
    const brightness = preset.grade ? preset.grade.dim : 1;
    const sunBoost = THREE.MathUtils.clamp(0.55 + world.sun.intensity * 0.28, 0.25, 1.2);
    const top = new THREE.Color(tint.x, tint.y, tint.z).multiplyScalar(brightness * sunBoost * dark);
    // Under a deck the light is what filters down: the sky's own colour, dimmed.
    const under = new THREE.Color(tint.x, tint.y, tint.z)
      .multiply(sky.bottomColor.value.clone().lerp(new THREE.Color(0.6, 0.62, 0.68), 0.5))
      .multiplyScalar(0.55 * dark * (this.id === "storm" ? 0.55 : 1));
    // Karl's tops take the colour of the low sun: gold at golden hour and dusk.
    if (preset.deck?.gold) {
      const sun = world.sun.color.clone();
      const warm = THREE.MathUtils.clamp(1 - sky.sunDir.value.y * 1.6, 0, 1);
      top.lerp(new THREE.Color(1.5, 0.95, 0.5).multiply(sun), warm * 0.75);
    }
    const glow = new THREE.Color().setRGB(0, 0, 0);
    if (sky.glowStrength.value > 0) glow.copy(sky.glowColor.value).multiplyScalar(sky.glowStrength.value);
    const sunDir = sky.sunDir.value;
    for (const layer of this.layers) {
      const u = layer.material.uniforms;
      u.topColor.value.copy(top);
      u.underColor.value.copy(under);
      u.glowColor.value.copy(glow);
      u.sunDir.value.copy(sunDir);
    }
    if (this.cells) {
      const u = this.cells.material.uniforms;
      u.topColor.value.copy(top).multiplyScalar(1.0);
      u.underColor.value.copy(under).multiplyScalar(0.22);
    }
  }

  /** The cloud at the camera: how deep inside a deck or cell the aircraft is, 0..1. */
  insideAmount(camera) {
    const preset = this.preset;
    let inside = 0;
    if (preset.deck && this.layers.length) {
      const base = this.cloudBase + preset.deck.base;
      const top = base + preset.deck.depth;
      const y = camera.y;
      if (y > base - 6 && y < top + 6) {
        const edge = Math.min(y - base + 6, top + 6 - y) / 18;
        const bank = preset.deck.bank ? this.bankAt(camera.x, camera.z) : 1;
        inside = Math.max(inside, THREE.MathUtils.clamp(edge, 0, 1) * bank * (this.id === "scattered" || this.id === "windy" || this.id === "fog" || this.id === "valley-fog" ? 0.35 : 0.85));
      }
    }
    return inside;
  }

  /** Strongest rain and nearest storm cell at a point: [rain 0..1, cell proximity 0..1]. */
  stormAt(x, y, z) {
    if (!this.cellCentres.length || !this.cells) return [0, 0];
    const span = this.cellSpan;
    const around = this.cells.material.uniforms.around.value;
    const drift = this.cells.material.uniforms.drift.value;
    let near = 0;
    for (const cell of this.cellCentres) {
      const cx = around.x + THREE.MathUtils.euclideanModulo(cell.x + drift.x - around.x + span / 2, span) - span / 2;
      const cz = around.y + THREE.MathUtils.euclideanModulo(cell.z + drift.y - around.y + span / 2, span) - span / 2;
      const d = Math.hypot(x - cx, z - cz);
      const reach = 1 - THREE.MathUtils.smoothstep(d, cell.radius * 0.55, cell.radius * 1.35);
      const height = y < this.cloudBase + cell.top ? 1 : 0;
      near = Math.max(near, reach * height);
    }
    return [near, near];
  }

  update(dt) {
    const world = this.world;
    const preset = this.preset;
    this.time += dt;
    // On a slow device the clouds step down to the light version by themselves,
    // unless the player has chosen a quality.
    if (this.active && this.autoQuality && this.quality === "high" && world.running && !world.paused) {
      this.slow = dt > 0.034 ? this.slow + dt : Math.max(0, this.slow - dt * 2);
      if (this.slow > 4) {
        this.slow = 0;
        this.setQuality("low");
        this.onQualityDrop?.();
      }
    }
    this.cloudBase = world.region?.cloudBase ?? 0;
    const camera = world.camera.position;

    // --- wind -------------------------------------------------------------
    const wind = preset.wind;
    const gust = Math.max(0, wobble(this.time, 1.7) * 0.5 + 0.5 - 0.35) / 0.65; // 0..1, peaky
    this.gustKt = wind.gust * gust;
    this.windKt = wind.kt + this.gustKt;
    const toward = THREE.MathUtils.degToRad(this.windFrom + 180);
    // The wind veers a little with each gust, as it does in life.
    const veer = THREE.MathUtils.degToRad(wobble(this.time * 0.7, 4.1) * wind.gust * 0.9);
    this.windVelocity.set(Math.sin(toward + veer), -Math.cos(toward + veer)).multiplyScalar(this.windKt * KT);
    this.windDegrees = (this.windFrom + wobble(this.time * 0.7, 4.1) * wind.gust * 0.9 + 360) % 360;

    // --- storms, rain and the cloud around the aircraft --------------------
    let rain = 0;
    let cellNear = 0;
    if (preset.rain) {
      const [near] = this.stormAt(camera.x, camera.y, camera.z);
      cellNear = near;
      // A steady drizzle under the deck, heavy near a cell.
      const underDeck = camera.y < this.cloudBase + (preset.deck?.base ?? 0) + (preset.deck?.depth ?? 0) ? 0.35 : 0;
      rain = Math.max(underDeck, near);
    }
    this.rain += (rain - this.rain) * Math.min(1, dt * 1.2);
    this.cellNear = cellNear;
    const insideDeck = this.insideAmount(camera);
    this.inCloud += (Math.max(insideDeck, cellNear * 0.55) - this.inCloud) * Math.min(1, dt * 2.5);

    // --- bumps -----------------------------------------------------------------
    const calm = this.calm ? 0.5 : 1;
    const aboveGround = Math.max(0, (world.state.position.y - world.getTerrainHeight(world.state.position.x, world.state.position.z)) * 10);
    // Mechanical turbulence is strongest near the ground and eases off with height.
    const low = 1 + 0.6 * Math.exp(-aboveGround / 350);
    const intensity = (preset.turb + this.inCloud * 0.35 + cellNear * 0.5 + gust * 0.12 * (preset.wind.gust > 0 ? 1 : 0)) * low * calm;
    const t = this.time;
    // Vertical air in world units per second (a hard bump is about 2.5 m/s).
    // Bumps ease off in the last few metres, so a flare is never thrown away.
    const flareFade = THREE.MathUtils.clamp(aboveGround / 45, 0.12, 1);
    this.vertical = intensity * 0.42 * flareFade * (wobble(t * 1.6, 9.1) + 0.45 * Math.sin(t * 4.3 + 2));
    this.rollKick = intensity * 0.3 * wobble(t * 1.9, 2.2);
    this.pitchKick = intensity * 0.02 * wobble(t * 2.6, 6.6);
    if (!world.running || world.paused || !world.airborne || !this.active) {
      this.vertical = 0;
      this.rollKick = 0;
      this.pitchKick = 0;
    }

    // --- lighting in the sky and in the fog ------------------------------------
    if (preset.thunder && !world.paused) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flash = 1;
        this.nextFlash = 14 + Math.random() * 26;
        const distance = 0.6 + Math.random() * 3.4;
        this.thunder = { at: this.time + distance * 1.4, strength: 1 - distance / 5, due: true };
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (this.thunder?.due && this.time >= this.thunder.at) {
      this.onThunder?.(this.thunder.strength);
      this.thunder.due = false;
    }

    const graded = this.graded;
    if (graded && this.active) {
      const fog = world.scene.fog;
      const sky = world.sky.material.uniforms;
      const mix = this.inCloud;
      const open = preset.fog ?? 0;
      const density = graded.fogDensity + (open ? open * Math.min(1, this.rain * 0.6 + 0.2) * (this.id === "storm" ? 1 : 0.4) : 0);
      // Inside cloud the world closes in to a few hundred metres.
      fog.density = THREE.MathUtils.lerp(density, 0.0125, mix);
      const cloudGrey = this.layers[0];
      fog.color.copy(graded.fogColor);
      if (cloudGrey) fog.color.lerp(cloudGrey.material.uniforms.topColor.value.clone().multiplyScalar(0.8), mix);
      fog.color.addScalar(this.flash * 0.35);
      sky.topColor.value.copy(graded.skyTop).lerp(fog.color, mix);
      sky.bottomColor.value.copy(graded.skyBottom).lerp(fog.color, mix);
      world.hemi.intensity = graded.hemi * (1 + this.flash * 2.2);
    }

    // --- decks, cells and rain follow the aircraft ------------------------------
    if (this.active) {
      const dir = this.windVelocity;
      this.drift.x += dir.x * dt * 0.6;
      this.drift.y += dir.y * dt * 0.6;
      this.drift.x %= 100000;
      this.drift.y %= 100000;
      const ordered = this.layers
        .map((layer) => ({ layer, dy: Math.abs(camera.y - (this.cloudBase + layer.userData.height)) }))
        .sort((a, b) => b.dy - a.dy);
      ordered.forEach(({ layer }, rank) => {
        layer.position.set(camera.x, this.cloudBase + layer.userData.height, camera.z);
        layer.renderOrder = 10 + rank;
        const u = layer.material.uniforms;
        u.drift.value.copy(this.drift);
        u.flash.value = this.flash;
      });
      if (this.cells) {
        const u = this.cells.material.uniforms;
        this.cellDrift.addScaledVector(this.windVelocity, dt * 0.35);
        u.drift.value.copy(this.cellDrift);
        u.around.value.set(camera.x, camera.z);
        u.flash.value = this.flash;
        u.baseY.value = this.cloudBase;
      }
      if (this.rainLines) {
        const u = this.rainLines.material.uniforms;
        const state = world.state;
        const speed = state.velocity * KT;
        const fx = Math.sin(state.heading) * Math.cos(state.gamma) * speed;
        const fz = -Math.cos(state.heading) * Math.cos(state.gamma) * speed;
        const fy = Math.sin(state.gamma) * speed;
        // Falling at ~9 m/s and blown by the wind, as seen from a moving aircraft.
        u.relative.value.set(this.windVelocity.x - fx, -0.9 - fy, this.windVelocity.y - fz);
        u.time.value = this.time;
        // Streaks catch whatever light there is: faint at night, bright by day.
        u.color.value.copy(world.scene.fog.color).multiplyScalar(1.5).addScalar(0.03);
        u.strength.value = THREE.MathUtils.clamp(this.rain * 1.1, 0, 1);
        this.rainLines.visible = this.rain > 0.02;
      }
    }
  }
}

export { KT as WEATHER_KT };
