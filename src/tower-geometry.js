import * as THREE from "three";

// Local coordinates in metres. Plans run counterclockwise in (x,z).
export const TAU = 2 * Math.PI;
export const rect = (w, d, x = 0, z = 0) => [
  [x - w / 2, z - d / 2],
  [x + w / 2, z - d / 2],
  [x + w / 2, z + d / 2],
  [x - w / 2, z + d / 2],
];
export function circle(r, n, x = 0, z = 0) {
  return Array.from({ length: n }, (_, i) => [x + r * Math.cos((i * TAU) / n), z + r * Math.sin((i * TAU) / n)]);
}
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const point = ([x, z], y) => [x, y, z];
export const GLASS = 1,
  STONE = 2,
  RIBBON = 3,
  BRONZE = 4,
  GRID = 5,
  METAL = 6;

// One draw per visible building. Window coordinates count bays and storeys,
// independently of the number of polygons used to describe a curved wall.
export function towerMaterial(night) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.name = "Landmark facades";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.vertexShader =
      "attribute vec4 facade; varying vec4 vFacade;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvFacade = facade;");
    shader.fragmentShader =
      `
      varying vec4 vFacade;
      uniform float uNight;
      float roomHash(vec2 p) {
        vec3 h = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
        h += dot(h, h.yzx + 33.33);
        return fract((h.x + h.y) * h.z);
      }
    ` +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `
      vec2 grid = vFacade.xy;
      vec2 aa = clamp(fwidth(grid) * .55, .002, .48);
      float fade = smoothstep(.25, 1.35, max(fwidth(grid.x), fwidth(grid.y)));
      float uplight = vFacade.w;
      float kind = floor(vFacade.z + .5);
      vec3 reflected = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      vec3 skyTint = mix(vec3(.08,.14,.21), vec3(.64,.82,1.), smoothstep(-.48,.10,reflected.y));
      skyTint *= 1. - .50 * smoothstep(.05,.75,reflected.y);
      vec3 finish = diffuseColor.rgb;
      if (kind > .5 && kind < 5.5) {
        vec2 edge = abs(fract(grid) - .5);
        vec2 pane = vec2(.464,.425);
        if (kind == 2.) pane = vec2(.299,.352);
        if (kind == 3.) pane = vec2(.405,.255);
        if (kind == 4.) pane = vec2(.468,.329);
        if (kind == 5.) pane = vec2(.348,.348);
        vec2 mask = 1. - smoothstep(pane-aa, pane+aa, edge);
        float windowMask = mix(mask.x*mask.y, 4.*pane.x*pane.y, fade);
        float seed = roomHash(floor(grid));
        float room = roomHash(floor(grid * vec2(.33333,1.)) + 53.);
        float shade = mix(.72 + .32*seed + .22*room, .96, fade);
        float blinds = (1.-fade)*step(.84, seed)*step(1.4-seed,fract(grid.y));
        vec3 glass = vec3(.059,.101,.137);
        if (kind == 1.) glass = finish * .76;
        if (kind == 4.) glass = vec3(.094,.061,.049);
        vec3 frame = kind == 1. ? finish*1.65 + .055 : finish;
        // Reveal shadows, spandrels, thin metal sash and panel joints.
        float details = 1.-fade;
        float joint = smoothstep(.44,.50,edge.y);
        if (kind == 2. || kind == 5.) {
          float reveal = 1.-smoothstep(pane.x,pane.x+.055,edge.x);
          frame *= 1.-details*(.24*reveal+.10*joint);
          float sash = 1.-smoothstep(.007,.016+aa.y,abs(fract(grid.y)-.62));
          float shadeTop = smoothstep(.59,.88,fract(grid.y));
          glass *= 1.-details*(.43*shadeTop+.44*sash);
          uplight *= .64*(1.-.86*windowMask);
        }
        if (kind == 1.) {
          glass *= 1.-.32*details*smoothstep(.7,.89,fract(grid.y));
          frame *= 1.-.48*joint;
        }
        diffuseColor.rgb = mix(frame, glass*shade + .088*blinds, windowMask);
        float glint = kind == 1. ? .34 : .115;
        totalEmissiveRadiance += skyTint * glint * windowMask * shade * (1.-uNight);
        float lit = mix(step(.71,room)*step(.13,seed)*(.38+.55*seed), .18, fade);
        vec3 light = mix(vec3(1.,.66,.32),vec3(.68,.86,1.),step(.74,roomHash(floor(grid.yx)+12.)));
        totalEmissiveRadiance += light * lit * windowMask * uNight;
      }
      if (kind == 6.) {
        float horizon = smoothstep(-.29,.03,reflected.y);
        diffuseColor.rgb *= .38 + .34*horizon;
        totalEmissiveRadiance += skyTint * .52 * (1.-uNight);
      }
      totalEmissiveRadiance += finish * uNight * uplight;
    `,
      );
  };
  return material;
}

// Indexed, flat-shaded faces. Collision slices are taken from the same plans
// as the full-detail walls and never recreated when the LOD switches.
export class TowerMesh {
  positions = [];
  colors = [];
  facades = [];
  indices = [];
  solids = [];
  palette = new Map();

  constructor(detail) {
    this.detail = detail;
  }

  face(vertices, color, kind = 0, glow = 0, uv) {
    if (!this.palette.has(color)) this.palette.set(color, new THREE.Color(color).toArray());
    const rgb = this.palette.get(color);
    const start = this.positions.length / 3;
    for (let i = 0; i < vertices.length; i++) {
      this.positions.push(...vertices[i]);
      this.colors.push(...rgb);
      this.facades.push(uv?.[i][0] ?? 0, uv?.[i][1] ?? 0, kind, glow);
      if (i >= 2) this.indices.push(start, start + i - 1, start + i);
    }
  }

  solid(plan, low, high) {
    if (this.detail) this.solids.push({ plan, low, high });
  }

  // A loft between corresponding floor plans. A continuous UV belt keeps
  // individual panes the same width around rounded corners and tapered walls.
  walls(
    a,
    b,
    low,
    high,
    color,
    { kind = 0, bay = 2.4, floor = 3.8, glow = 0, belt = false, roof = 0x767779, slices = 0, bottom = false } = {},
  ) {
    let u = 0;
    const row = Math.round(low / floor);
    const floors = Math.max(1, Math.round((high - low) / floor));
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      const width = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]) / bay;
      const w = belt ? width(a[i], a[j]) : Math.max(1, Math.round(width(a[i], a[j])));
      const v = belt ? w : (width(b[i], b[j]) / Math.max(0.001, width(a[i], a[j]))) * w;
      const inset = (w - v) / 2;
      this.face([point(a[i], low), point(b[i], high), point(b[j], high), point(a[j], low)], color, kind, glow, [
        [u, row],
        [u + inset, row + floors],
        [u + w - inset, row + floors],
        [u + w, row],
      ]);
      u += belt ? w : Math.ceil(w) + 3;
    }
    if (roof !== null) this.face(b.map((p) => point(p, high)).reverse(), roof);
    if (bottom)
      this.face(
        a.map((p) => point(p, low)),
        color,
      );
    for (let i = 0; i < slices; i++) {
      const plan = a.map((p, j) => mix(p, b[j], (i + 0.5) / slices));
      this.solid(plan, low + ((high - low) * i) / slices, low + ((high - low) * (i + 1)) / slices);
    }
  }

  block(w, d, low, high, color, x = 0, z = 0, options = {}) {
    const plan = rect(w, d, x, z);
    this.walls(plan, plan, low, high, color, { roof: color, ...options });
  }

  round(r, top, low, high, color, x = 0, z = 0, options = {}) {
    const n = options.n ?? (this.detail ? 24 : 10);
    this.walls(circle(r, n, x, z), circle(top, n, x, z), low, high, color, { roof: color, belt: true, ...options });
  }

  // Square-section rails, structural members, fins and trim.
  beam(p, q, width, color, glow = 0) {
    const axis = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)).normalize();
    const a = new THREE.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.99) a.set(1, 0, 0);
    a.cross(axis)
      .normalize()
      .multiplyScalar(width / 2);
    const b = axis.clone().cross(a);
    const ends = [p, q].map((end) =>
      [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([i, j]) => new THREE.Vector3(...end).addScaledVector(a, i).addScaledVector(b, j).toArray()),
    );
    const [start, end] = ends;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.face([start[i], start[j], end[j], end[i]], color, 0, glow);
    }
    this.face(start.reverse(), color, 0, glow);
    this.face(end, color, 0, glow);
  }

  rail(plan, y, width, color, glow = 0) {
    plan.forEach((p, i) => this.beam(point(p, y), point(plan[(i + 1) % plan.length], y), width, color, glow));
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute("facade", new THREE.Float32BufferAttribute(this.facades, 4));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}
