import * as THREE from "three";

/**
 * Close-range ground detail and a land-cover grade for the draped orthoimagery.
 *
 * The photographs are about 2 m a pixel on an 88 m mesh, which holds up from a
 * few thousand feet and smears below that. Two things are added in the ground
 * fragment shader, both read from what the photograph already says:
 *
 *  - A tiling detail texture, generated here (no download), blended in at two
 *    scales with the second one rotated so the repeat never lines up. It fades
 *    in as the camera gets close and is gone from altitude. On steep slopes it
 *    is projected from the sides (triplanar), so cliffs do not stretch.
 *  - A land-cover grade: the colour of a fragment says whether it is forest,
 *    rock, sand, snow or built-up, and each gets a slight lift of contrast and
 *    saturation so canopies, red rock, dunes and towns separate.
 *
 * Both work on the albedo, so every Light and Weather preset lights them as
 * they light the photograph.
 */

const SIZE = 256;

/** Periodic value noise: the lattice wraps, so the texture tiles. */
function tileableNoise() {
  const data = new Uint8Array(SIZE * SIZE * 4);
  let seed = 1234567;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const octave = (cells) => {
    const lattice = new Float32Array(cells * cells).map(() => random());
    return (x, y) => {
      const fx = (x / SIZE) * cells;
      const fy = (y / SIZE) * cells;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => lattice[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
      const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
      const bottom = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
      return top * (1 - sy) + bottom * sy;
    };
  };
  const layers = [octave(8), octave(16), octave(32), octave(64)];
  const weights = [0.34, 0.3, 0.22, 0.14];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      let value = 0;
      layers.forEach((layer, i) => {
        value += layer(x, y) * weights[i];
      });
      const byte = Math.round(Math.min(1, Math.max(0, (value - 0.5) * 1.9 + 0.5)) * 255);
      const k = (y * SIZE + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = byte;
      data[k + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export class GroundDetail {
  constructor() {
    this.uniforms = {
      detailMap: { value: tileableNoise() },
      // 0 off, ~0.5 Low (one scale, no triplanar), 1 full.
      detailLevel: { value: 1 },
      // 1 in coasts with rock-strewn shores (Hawaii, SF), 0 elsewhere.
      shoreRock: { value: 0 },
      // 1 in areas whose valley floors are farmed (Teton, Moab, Oahu), 0 elsewhere.
      farmland: { value: 0 },
      // 1 in cities whose photograph is too coarse to show blocks: a lot and street pattern is
      // laid over the built-up pixels. `urbanAngle` turns the street grid, in radians.
      urban: { value: 0 },
      urbanAngle: { value: 0 },
    };
  }

  setUrban(on, angleDeg = 0) {
    this.uniforms.urban.value = on ? 1 : 0;
    this.uniforms.urbanAngle.value = (angleDeg * Math.PI) / 180;
  }

  setFarmland(on) {
    this.uniforms.farmland.value = on ? 1 : 0;
  }

  setShoreRock(on) {
    this.uniforms.shoreRock.value = on ? 1 : 0;
  }

  setLevel(level) {
    this.uniforms.detailLevel.value = level;
  }

  /** Chains the detail onto a ground material, after any shader patch it already has. */
  apply(material) {
    if (material.userData.groundDetail) return;
    material.userData.groundDetail = true;
    const previous = material.onBeforeCompile;
    const ownKey = Object.prototype.hasOwnProperty.call(material, "customProgramCacheKey")
      ? material.customProgramCacheKey
      : null;
    material.customProgramCacheKey = () => `${ownKey ? ownKey.call(material) : ""}|detail`;
    material.onBeforeCompile = (shader, renderer) => {
      previous?.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vDetailWorld;
          varying vec3 vDetailNormal;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vDetailWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          vDetailNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D detailMap;
          uniform float detailLevel;
          uniform float shoreRock;
          uniform float farmland;
          uniform float urban;
          uniform float urbanAngle;
          varying vec3 vDetailWorld;
          varying vec3 vDetailNormal;`,
        )
        .replace("#include <color_fragment>", `#include <color_fragment>\n${DETAIL_GLSL}`);
    };
    material.needsUpdate = true;
  }
}

const DETAIL_GLSL = /* glsl */ `
  if (detailLevel > 0.0) {
    float reach = distance(vDetailWorld, cameraPosition);
    // 250 m to 2.6 km: strongest underfoot, gone from altitude.
    float near = 1.0 - smoothstep(25.0, 260.0, reach);

    // --- land-cover grade, from the colour of the photograph -------------------
    vec3 g = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545));
    float l = dot(g, vec3(0.299, 0.587, 0.114));
    float hi = max(g.r, max(g.g, g.b));
    float lo = min(g.r, min(g.g, g.b));
    float sat = (hi - lo) / max(hi, 0.01);
    float forest = smoothstep(0.0, 0.04, g.g - g.r) * smoothstep(-0.01, 0.03, g.g - g.b)
      * (1.0 - smoothstep(0.2, 0.42, l));
    float snow = smoothstep(0.68, 0.84, l) * (1.0 - smoothstep(0.08, 0.2, sat));
    float rock = smoothstep(0.03, 0.12, g.r - g.b) * smoothstep(0.0, 0.05, g.r - g.g) * (1.0 - forest) * (1.0 - snow);
    float sand = smoothstep(0.42, 0.6, l) * smoothstep(0.04, 0.14, g.r - g.b) * (1.0 - snow) * (1.0 - rock * 0.5);
    float built = (1.0 - smoothstep(0.05, 0.14, sat)) * smoothstep(0.24, 0.42, l) * (1.0 - snow);
    // In a city a tinge of green is a lawn or a tree-lined street, not countryside: the
    // block-and-lot treatment below should reach it too, up to real woodland (forest).
    float builtUrban = urban > 0.5 ? max(built, (1.0 - smoothstep(0.14, 0.34, sat)) * smoothstep(0.2, 0.4, l) * (1.0 - snow)) : built;
    float grade = mix(0.55, 1.0, near);
    float satLift = 1.0 + grade * (forest * 0.22 + rock * 0.2 + sand * 0.1 - built * 0.12);
    float contrast = 1.0 + grade * (rock * 0.14 + forest * 0.08 + built * 0.1 + sand * 0.05);
    g = mix(vec3(l), g, satLift);
    g = (g - 0.5) * contrast + 0.5;
    g *= 1.0 - grade * forest * 0.06;
    g += grade * sand * vec3(0.018, 0.008, -0.01);

    // --- close-range detail --------------------------------------------------
    vec3 n = normalize(vDetailNormal);
    float steep = smoothstep(0.3, 0.62, 1.0 - n.y);
    vec2 flatUv = vDetailWorld.xz;
    // The second scale is turned 31 degrees, so the two repeats never align.
    vec2 turned = vec2(flatUv.x * 0.857 - flatUv.y * 0.515, flatUv.x * 0.515 + flatUv.y * 0.857);
    float fine = texture2D(detailMap, flatUv * 0.7).r;
    if (steep > 0.01 && detailLevel > 0.6) {
      // Cliffs: project from the side the face points to.
      vec3 w = pow(abs(n), vec3(4.0));
      w /= w.x + w.y + w.z;
      float sideX = texture2D(detailMap, vDetailWorld.zy * 0.7).r;
      float sideZ = texture2D(detailMap, vDetailWorld.xy * 0.7).r;
      fine = fine * w.y + sideX * w.x + sideZ * w.z;
    }
    float coarse = detailLevel > 0.6 ? texture2D(detailMap, turned * 0.06).r : 0.5;
    float grain = detailLevel > 0.3 ? texture2D(detailMap, turned * 2.3).r : 0.5;
    float d = (fine - 0.5) * 1.0 + (grain - 0.5) * 0.9 * near + (coarse - 0.5) * 0.8;
    float amount = near * 1.5 * (0.5 + forest * 0.35 + rock * 0.25 + steep * 0.3) * min(detailLevel, 1.0);
    diffuseColor.rgb = pow(clamp(g, 0.0, 1.0), vec3(2.2)) * max(1.0 + (d < 0.0 ? d * 0.6 : d) * amount, 0.0);

    vec3 extra = vec3(0.0);
    float slope = smoothstep(0.06, 0.4, 1.0 - n.y);
    float strataMask = slope * rock * (1.0 - forest) * min(detailLevel * 1.5, 1.0);
    if (strataMask > 0.02) {
      // Layers stack by height with a wobble from the detail noise, the way
      // canyon walls band from pale limestone to red sandstone.
      float wobble = texture2D(detailMap, vDetailWorld.xz * 0.02).r * 2.2;
      float bandA = sin(vDetailWorld.y * 9.0 + wobble * 5.0);
      float bandB = sin(vDetailWorld.y * 2.4 + wobble * 2.0 + 1.7);
      float fineBand = 1.0 - smoothstep(30.0, 160.0, reach);
      float tone = (bandB * 0.1 + bandA * 0.07 * fineBand) * strataMask;
      diffuseColor.rgb *= 1.0 + tone * 2.0;
      diffuseColor.rgb += vec3(0.012, 0.0, -0.01) * bandB * strataMask;
    }
    if (snow > 0.05) {
      // Sastrugi: long wind-carved ridges, all lying the same way.
      vec2 windAxis = vec2(0.94, 0.34);
      vec2 across = vec2(-windAxis.y, windAxis.x);
      float ridge = texture2D(detailMap, vec2(dot(vDetailWorld.xz, windAxis) * 0.08, dot(vDetailWorld.xz, across) * 0.9)).r;
      diffuseColor.rgb *= 1.0 - smoothstep(0.4, 0.85, ridge) * 0.5 * near * snow;
      // Sparkle: a few crystals flash as the view angle changes.
      vec2 cell = floor(vDetailWorld.xz * 16.0);
      float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      float flash = step(0.94, h) * pow(0.5 + 0.5 * sin(dot(cameraPosition.xz, vec2(0.9, 1.3)) * 2.0 + h * 80.0), 6.0);
      extra += vec3(0.9, 0.95, 1.0) * flash * near * snow * 0.8;
    }
    if (sand > 0.2) {
      // Beach sand and dunes: faint wind ripples.
      float ripple = sin(dot(vDetailWorld.xz, vec2(0.8, 0.6)) * 22.0 + texture2D(detailMap, vDetailWorld.xz * 0.05).r * 6.0);
      diffuseColor.rgb *= 1.0 + ripple * 0.03 * near * sand;
    }
    // Farmland: flat, green-to-tan ground that is not forest, rock or town breaks into
    // field-sized patches of crop, stubble and tilled earth, with faint rows.
    float levelGround = smoothstep(0.93, 0.985, n.y);
    float grassy = smoothstep(0.02, 0.06, g.g - g.r) * smoothstep(0.22, 0.4, l) * (1.0 - smoothstep(0.62, 0.8, l));
    float farm = levelGround * grassy * (1.0 - forest) * (1.0 - snow) * (1.0 - rock) * (1.0 - built) * (1.0 - smoothstep(250.0, 700.0, reach)) * step(0.6, detailLevel) * farmland;
    if (farm > 0.02) {
      mat2 fieldTurn = mat2(0.94, -0.34, 0.34, 0.94);
      vec2 fieldUv = fieldTurn * vDetailWorld.xz / 16.0;
      vec2 fieldCell = floor(fieldUv);
      float h1 = fract(sin(dot(fieldCell, vec2(127.1, 311.7))) * 43758.5453);
      float h2 = fract(sin(dot(fieldCell, vec2(269.5, 183.3))) * 43758.5453);
      if (h1 > 0.45) {
        vec3 crop = h2 < 0.4 ? vec3(0.12, 0.3, 0.07) : (h2 < 0.7 ? vec3(0.36, 0.3, 0.12) : vec3(0.2, 0.12, 0.07));
        float rows = 0.5 + 0.5 * sin(dot(fieldTurn * vDetailWorld.xz, vec2(0.0, 1.0)) * 24.0);
        crop *= 0.88 + 0.24 * rows * near;
        vec2 edge = abs(fract(fieldUv) - 0.5);
        float wobble = (texture2D(detailMap, vDetailWorld.xz * 0.05).r - 0.5) * 0.18;
        float inside = 1.0 - smoothstep(0.36 + wobble, 0.5 + wobble, max(edge.x, edge.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, crop, farm * inside * 0.4);
      }
    }
    // Rocky shores: dark boulders scattered over beach sand on the coasts that have them.
    if (shoreRock > 0.5 && sand > 0.2) {
      float rockNoise = texture2D(detailMap, vDetailWorld.xz * 0.45).r * 0.6 + texture2D(detailMap, vDetailWorld.xz * 0.09).r * 0.4;
      float boulders = smoothstep(0.62, 0.7, rockNoise) * sand * (1.0 - smoothstep(60.0, 220.0, reach));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.036) * (0.8 + 0.6 * texture2D(detailMap, vDetailWorld.xz * 2.0).r), boulders * 0.85);
    }
    // Cities: the photograph is a grey wash at this distance, so built-up ground gets
    // blocks and lots. Streets are dark asphalt between blocks, each lot its own roof
    // or yard tone, the way a real city fabric reads from a few hundred metres up.
    if (urban > 0.5 && detailLevel > 0.3) {
      float cityReach = 1.0 - smoothstep(300.0, 1900.0, reach);
      float fabric = builtUrban * (1.0 - forest * 0.7) * cityReach * smoothstep(0.9, 0.98, n.y);
      if (fabric > 0.02) {
        float ca = cos(urbanAngle);
        float sa = sin(urbanAngle);
        vec2 grid = vec2(ca * vDetailWorld.x + sa * vDetailWorld.z, -sa * vDetailWorld.x + ca * vDetailWorld.z);
        vec2 blockSize = vec2(8.0, 26.0);
        vec2 cell = grid / blockSize;
        vec2 inBlock = fract(cell) * blockSize;
        vec2 edgeDist = min(inBlock, blockSize - inBlock) * 10.0;
        float street = 1.0 - smoothstep(4.0, 9.5, min(edgeDist.x, edgeDist.y));
        vec2 lotCell = floor(grid / vec2(2.2, 3.4) + floor(cell) * 7.31);
        float h = fract(sin(dot(lotCell, vec2(127.1, 311.7))) * 43758.5453);
        float h2 = fract(sin(dot(lotCell, vec2(269.5, 183.3))) * 43758.5453);
        vec3 tone = h2 < 0.45 ? vec3(0.62, 0.6, 0.58) : (h2 < 0.75 ? vec3(0.78, 0.7, 0.6) : vec3(0.5, 0.52, 0.56));
        float lotLevel = 0.72 + 0.5 * h;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * tone * lotLevel * 1.3, fabric * 0.8);
        diffuseColor.rgb *= 1.0 - street * fabric * 0.55;
        float soot = texture2D(detailMap, vDetailWorld.xz * 0.12).r;
        diffuseColor.rgb *= 0.86 + (soot - 0.5) * 0.4 * fabric;
      }
    }
    diffuseColor.rgb += extra * min(detailLevel, 1.0);
  }
`;
