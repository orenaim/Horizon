import * as THREE from "three";

/**
 * Aerial perspective: the air between you and the land.
 *
 * three's fog blends everything to one colour by distance. This replaces its
 * fog shader chunks, once, for every material in the scene, with a model that
 *  - thins with height (valleys fill with haze, ridges and altitude stay clear),
 *  - hazes the red end of the spectrum first, so far hills go blue and violet,
 *  - tints the haze warm toward the sun and cool away from it, strongest when
 *    the sun is low.
 * There is no extra pass: it is a few ALU operations per pixel in the shaders
 * that already fog.
 *
 * three only uploads a fog colour and, for a linear `Fog`, `near` and `far`.
 * `AirFog` borrows those: `near` carries the density and `far` carries the
 * sun's direction packed into one float (height in the whole part, bearing in
 * the fraction), so no material needs to be touched.
 */

/** The haze tint for a view direction, shared with the sky so the horizon meets the land. */
const SUN_GLSL = /* glsl */ `
  vec3 airSunDirection(float packed) {
    float sunY = floor(packed) / 1000.0 * 2.0 - 1.0;
    float bearing = (fract(packed) - 0.01) / 0.98 * 6.2831853 - 3.1415927;
    float flat_ = sqrt(max(1.0 - sunY * sunY, 0.0));
    return vec3(cos(bearing) * flat_, sunY, sin(bearing) * flat_);
  }
`;

export const AIR_GLSL = /* glsl */ `

  vec3 airTint(vec3 dir, vec3 sunDir) {
    float lowSun = 1.0 - smoothstep(0.02, 0.55, sunDir.y);
    float toSun = max(dot(dir, sunDir), 0.0);
    vec3 tint = mix(vec3(1.0), vec3(0.9, 0.96, 1.06), (1.0 - toSun) * 0.55);
    float toSun2 = toSun * toSun;
    return mix(tint, vec3(1.3, 0.96, 0.66), toSun2 * toSun2 * (0.3 + 0.7 * lowSun));
  }

  // How blue-violet the far haze runs: none up close, most at the horizon.
  vec3 airDepthTint(float amount) {
    return mix(vec3(1.0), vec3(0.82, 0.9, 1.14), 0.45 * smoothstep(0.05, 0.7, amount));
  }
`;

const FOG_PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
  uniform float fogFar;
  varying float vFogDepth;
  varying vec3 vFogRay;
  varying vec3 vFogSun;
  ${SUN_GLSL}
#endif
`;

const FOG_VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  // The ray from the camera to this point, in world axes.
  vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
  vFogSun = airSunDirection(fogFar);
#endif
`;

const FOG_PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying float vFogDepth;
  varying vec3 vFogRay;
  varying vec3 vFogSun;
  ${AIR_GLSL}
#endif
`;

const FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  {
    float airDensity = fogNear;
    float airDistance = length(vFogRay);
    vec3 airDir = vFogRay / max(airDistance, 1e-3);
    // Optical depth along the ray through air that thins with height: a scale
    // height of about two kilometres. Part of the haze is kept uniform so the
    // far horizon always meets the sky, and thick fog and cloud (high density)
    // are uniform outright.
    const float airScale = 220.0;
    float rise = vFogRay.y / airScale;
    float cameraAir = exp(-max(cameraPosition.y, -200.0) / airScale);
    float along = abs(rise) < 1e-3 ? cameraAir : cameraAir * (1.0 - exp(-rise)) / rise;
    along = clamp(along, 0.0, 2.0);
    float uniformShare = max(0.4, smoothstep(0.0004, 0.002, airDensity));
    // Clear air is far hazier over tens of kilometres than the old single
    // fog was; thick fog and cloud keep their own density.
    float gain = mix(4.5, 1.0, smoothstep(0.0003, 0.0009, airDensity));
    float thickness = airDensity * gain * airDistance * mix(along, 1.0, uniformShare);
    vec3 airFactor = 1.0 - exp(-thickness * thickness * vec3(1.18, 1.0, 0.86));
    vec3 airColour = fogColor * airTint(airDir, normalize(vFogSun)) * airDepthTint(thickness);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, airColour, airFactor);
  }
#endif
`;

/**
 * Cloud shadows: the sun's light is dimmed by a drifting noise mask wherever a
 * point on the ground (or water, trees, buildings) would sit under cloud. The
 * mask is sampled where the sun's ray crosses the cloud deck, so shadows slant
 * correctly at low sun, and nothing above the deck is shaded.
 */
export const CLOUD_SHADE_UNIFORMS = {
  // strength, deck height, noise scale, coverage threshold
  cloudShadeA: { value: new THREE.Vector4(0, 4000, 0.0035, 0.6) },
  // drift (noise space), sun shift per unit of height
  cloudShadeB: { value: new THREE.Vector4(0, 0, 0, 0) },
};

export const CLOUD_SHADE_GLSL = /* glsl */ `
  uniform vec4 cloudShadeA;
  uniform vec4 cloudShadeB;
  float cloudShadeHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float cloudShadeNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(cloudShadeHash(i), cloudShadeHash(i + vec2(1.0, 0.0)), u.x),
      mix(cloudShadeHash(i + vec2(0.0, 1.0)), cloudShadeHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float cloudShadeWorld(vec3 w) {
    if (cloudShadeA.x <= 0.0) return 1.0;
    float up = cloudShadeA.y - w.y;
    if (up <= 0.0) return 1.0;
    vec2 p = (w.xz + cloudShadeB.zw * up) * cloudShadeA.z + cloudShadeB.xy;
    float n = cloudShadeNoise(p);
    // The fine octave only shows up close; far shadows are soft anyway.
    if (dot(w - cameraPosition, w - cameraPosition) < 9000000.0) n = n * 0.65 + cloudShadeNoise(p * 2.7 + 7.1) * 0.35;
    n = (n - 0.5) * 1.6 + 0.5;
    float cover = smoothstep(cloudShadeA.w - 0.07, cloudShadeA.w + 0.07, n);
    return 1.0 - cloudShadeA.x * cover;
  }
  float cloudShadeFactor(vec3 viewPos) {
    // Far shadows vanish into the haze anyway: fade out, then skip the noise.
    float d2 = dot(viewPos, viewPos);
    if (d2 > 16000000.0) return 1.0;
    float shade = cloudShadeWorld(cameraPosition + transpose(mat3(viewMatrix)) * viewPos);
    return mix(shade, 1.0, smoothstep(6250000.0, 16000000.0, d2));
  }
`;

let installed = false;

/** Swaps three's fog chunks for the aerial-perspective ones. Call before anything renders. */
export function installAtmosphere() {
  if (installed) return;
  installed = true;
  THREE.ShaderChunk.fog_pars_vertex = FOG_PARS_VERTEX;
  THREE.ShaderChunk.fog_vertex = FOG_VERTEX;
  THREE.ShaderChunk.fog_pars_fragment = FOG_PARS_FRAGMENT;
  THREE.ShaderChunk.fog_fragment = FOG_FRAGMENT;

  // Cloud shadows dim the sun, the first directional light, in every lit material.
  THREE.ShaderChunk.lights_pars_begin += CLOUD_SHADE_GLSL;
  const begin = THREE.ShaderChunk.lights_fragment_begin;
  const needle = "getDirectionalLightInfo( directionalLight, directLight );";
  if (begin.includes(needle)) {
    THREE.ShaderChunk.lights_fragment_begin = begin.replace(
      needle,
      needle + "\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= cloudShadeFactor( - vViewPosition );",
    );
  }

  // Every material gets the shared cloud uniforms when it compiles; a material
  // that sets its own onBeforeCompile keeps it, and keeps its cache key.
  const base = THREE.Material.prototype.onBeforeCompile;
  Object.defineProperty(THREE.Material.prototype, "onBeforeCompile", {
    configurable: true,
    get() {
      if (!this._shadedHook) {
        const user = this._userCompile ?? base;
        const hook = function (shader, renderer) {
          user.call(this, shader, renderer);
          Object.assign(shader.uniforms, CLOUD_SHADE_UNIFORMS);
        };
        hook.toString = () => user.toString();
        this._shadedHook = hook;
      }
      return this._shadedHook;
    },
    set(fn) {
      this._userCompile = fn;
      this._shadedHook = null;
    },
  });
}

/** A fog whose `density` and sun direction ride on a linear Fog's near and far. */
export class AirFog extends THREE.Fog {
  constructor(color, density) {
    super(color, density, 1);
    Object.defineProperty(this, "density", {
      get: () => this.near,
      set: (value) => {
        this.near = value;
      },
    });
  }

  /** The direction the light comes from (any length). */
  setSun(direction) {
    const length = direction.length() || 1;
    const y = THREE.MathUtils.clamp(direction.y / length, -1, 1);
    const bearing = Math.atan2(direction.z, direction.x);
    const height = Math.min(999, Math.floor(((y + 1) / 2) * 1000));
    this.far = height + 0.01 + ((bearing + Math.PI) / (2 * Math.PI)) * 0.98;
  }
}
