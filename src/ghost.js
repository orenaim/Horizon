/**
 * Ghost flights: record a flight, turn it into a link, and fly beside it later.
 *
 * Everything here runs in the page. A flight is sampled about five times a
 * second, quantised (a metre for position, a degree for angles), stored as
 * second differences and run through the browser's own deflate, and the result
 * goes into the `#` fragment of a link. A fragment is never sent to a server,
 * so the link carries the flight without anyone hosting it.
 *
 * Whatever comes back out of a link is untrusted. `decodeFlight` bounds the
 * size before and after inflating, checks every id against the lists it is
 * given, range-checks every number, and returns an error instead of throwing.
 * Names are cleaned here and only ever shown with `textContent`.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Seconds between recorded samples. */
export const SAMPLE_INTERVAL = 0.2;
const METRES_PER_UNIT = 10;

const wrap = (degrees, range) => {
  const half = range / 2;
  return ((((degrees + half) % range) + range) % range) - half;
};

export const LIMITS = {
  /** Characters in a link's fragment, before decoding. */
  fragment: 24000,
  /** Bytes after inflating. */
  inflated: 160000,
  /** Samples in one flight (ten minutes at the full rate). */
  samples: 3000,
  /** Characters of a display name. */
  name: 24,
  /** The most a flight is allowed to have taken, in seconds. */
  seconds: 7200,
};
/** A fragment over this many characters is sampled lower before it is offered. */
const SHARE_TARGET = 14000;
const RECORD_CAP = 6000;
const VERSION = 1;

export { Reader as ByteReader, Writer as ByteWriter };

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

/** Keeps the samples of the flight in progress. Cheap: a few numbers every fifth of a second. */
export class FlightRecorder {
  constructor() {
    this.reset();
  }

  reset(meta = null) {
    this.meta = meta;
    this.time = 0;
    this.interval = SAMPLE_INTERVAL;
    this.next = 0;
    this.samples = { x: [], y: [], z: [], h: [], p: [], r: [] };
    this.startKnots = 0;
    this.startedOnGround = false;
  }

  get count() {
    return this.samples.x.length;
  }

  /** Call every frame with the time that flew and the aircraft's state. */
  step(dt, state, flying) {
    if (!this.meta || !flying) return;
    this.time += dt;
    while (this.time >= this.next) {
      this.push(state);
      this.next += this.interval;
    }
  }

  push(state) {
    const s = this.samples;
    if (s.x.length >= RECORD_CAP) this.thin();
    if (!s.x.length) this.startKnots = Math.round(state.velocity ?? 0);
    s.x.push(Math.round(state.position.x * METRES_PER_UNIT));
    s.y.push(Math.round(state.position.y * METRES_PER_UNIT));
    s.z.push(Math.round(state.position.z * METRES_PER_UNIT));
    s.h.push(Math.round(THREE.MathUtils.radToDeg(state.heading)) % 360);
    s.p.push(Math.round(THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(state.pitch), -90, 90)));
    s.r.push(Math.round(wrap(THREE.MathUtils.radToDeg(state.roll), 360)));
  }

  /** Very long flights keep every other sample instead of growing without end. */
  thin() {
    for (const key of Object.keys(this.samples)) this.samples[key] = this.samples[key].filter((_, i) => i % 2 === 0);
    this.interval *= 2;
    this.next = Math.ceil(this.time / this.interval) * this.interval;
  }

  /** A rewind took the flight back to `time`. */
  truncate(time) {
    const keep = Math.max(0, Math.floor(time / this.interval) + 1);
    for (const key of Object.keys(this.samples)) this.samples[key].length = Math.min(this.samples[key].length, keep);
    this.time = time;
    this.next = keep * this.interval;
  }
}

// ---------------------------------------------------------------------------
// Bytes
// ---------------------------------------------------------------------------

class Writer {
  constructor() {
    this.bytes = [];
  }

  varint(value) {
    let v = value >>> 0;
    while (v >= 0x80) {
      this.bytes.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    this.bytes.push(v);
  }

  /** Signed values folded so small magnitudes stay short. */
  signed(value) {
    this.varint(value < 0 ? ((-value) << 1) - 1 : value << 1);
  }

  raw(array) {
    for (const byte of array) this.bytes.push(byte);
  }
}

class Reader {
  constructor(bytes) {
    this.bytes = bytes;
    this.at = 0;
  }

  varint() {
    let value = 0;
    let shift = 0;
    for (;;) {
      if (this.at >= this.bytes.length || shift > 28) throw new Error("ran out of data");
      const byte = this.bytes[this.at++];
      value += (byte & 0x7f) * 2 ** shift;
      if (byte < 0x80) return value;
      shift += 7;
    }
  }

  signed() {
    const v = this.varint();
    return v % 2 ? -(v + 1) / 2 : v / 2;
  }

  take(count) {
    if (count < 0 || this.at + count > this.bytes.length) throw new Error("ran out of data");
    const out = this.bytes.subarray(this.at, this.at + count);
    this.at += count;
    return out;
  }
}


async function deflate(bytes) {
  const stream = new CompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

async function inflate(bytes, cap) {
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > cap) {
      reader.cancel().catch(() => {});
      throw new Error("too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

const toBase64Url = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

const fromBase64Url = (text) => {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
};

// ---------------------------------------------------------------------------
// Names and headers
// ---------------------------------------------------------------------------

/** Keeps a display name short, one line and free of control and direction characters. */
export function cleanName(value) {
  return String(value ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.name);
}

export const displayName = (name) => cleanName(name) || "A pilot";

const finite = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;

// ---------------------------------------------------------------------------
// Encoding
// ---------------------------------------------------------------------------

function packSamples(samples, stride) {
  const pick = (list) => (stride === 1 ? list : list.filter((_, i) => i % stride === 0));
  const channels = ["x", "y", "z", "h", "p", "r"].map((key) => pick(samples[key]));
  const writer = new Writer();
  writer.varint(channels[0].length);
  channels.forEach((values, index) => {
    // Positions use second differences (a steady climb is all zeros); angles use
    // first differences wrapped the short way round.
    const position = index < 3;
    let previous = 0;
    let velocity = 0;
    values.forEach((value, i) => {
      if (i === 0) {
        writer.signed(value);
        previous = value;
        return;
      }
      if (position) {
        const step = value - previous;
        writer.signed(step - velocity);
        velocity = step;
      } else {
        writer.signed(wrap(value - previous, 360));
      }
      previous = value;
    });
  });
  return writer.bytes;
}

/**
 * Builds the fragment text for a flight, sampling lower if it would be long.
 *
 * @param {FlightRecorder} recorder
 * @param {object} meta a, c, l, w, m (ids), t seconds, s stars, n name, g on-ground start
 * @returns {Promise<{fragment: string, stride: number, samples: number, seconds: number, notice: string}|null>}
 */
export async function encodeFlight(recorder, meta) {
  const count = recorder.count;
  if (count < 3) return null;
  const compress = typeof CompressionStream !== "undefined";
  let stride = Math.max(1, Math.ceil(count / LIMITS.samples));
  let notice = stride > 1 ? "A long flight, so it is sampled more coarsely." : "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const header = {
      v: VERSION,
      a: meta.a,
      c: meta.c,
      l: meta.l,
      w: meta.w,
      m: meta.m ?? "",
      n: cleanName(meta.n),
      t: Math.round(meta.t * 10) / 10,
      s: meta.s ?? 0,
      k: recorder.startKnots,
      g: meta.g ? 1 : 0,
      i: Math.round(recorder.interval * stride * 1000),
    };
    const head = new TextEncoder().encode(JSON.stringify(header));
    const writer = new Writer();
    writer.varint(head.length);
    writer.raw(head);
    writer.raw(packSamples(recorder.samples, stride));
    let body = Uint8Array.from(writer.bytes);
    let flag = 0;
    if (compress) {
      body = await deflate(body);
      flag = 1;
    }
    const out = new Uint8Array(body.length + 1);
    out[0] = flag;
    out.set(body, 1);
    const fragment = toBase64Url(out);
    if (fragment.length <= SHARE_TARGET || attempt === 4) {
      return {
        fragment,
        stride,
        samples: Math.ceil(count / stride),
        seconds: ((count - 1) * recorder.interval),
        notice: attempt && !notice ? "A long flight, so it is sampled more coarsely." : notice,
      };
    }
    stride *= 2;
    notice = "A long flight, so it is sampled more coarsely.";
  }
  return null;
}

/** A fragment's bytes, or null when it is not one. */
export function fragmentBytes(fragment) {
  try {
    if (typeof fragment !== "string" || !fragment.length || fragment.length > LIMITS.fragment) return null;
    if (!/^[A-Za-z0-9_-]+$/.test(fragment)) return null;
    return fromBase64Url(fragment);
  } catch {
    return null;
  }
}

export const bytesFragment = toBase64Url;

// ---------------------------------------------------------------------------
// Decoding (untrusted input)
// ---------------------------------------------------------------------------

/**
 * @param {string} fragment text after `#ghost=`
 * @param {{areas: Set<string>, aircraft: Set<string>, lights: Set<string>, weathers: Set<string>, mission: (id: string) => boolean}} known
 * @returns {Promise<{ghost?: Ghost, error?: string}>}
 */
export async function decodeFlight(fragment, known) {
  try {
    if (typeof fragment !== "string" || !fragment.length) return { error: "empty" };
    if (fragment.length > LIMITS.fragment) return { error: "too long" };
    if (!/^[A-Za-z0-9_-]+$/.test(fragment)) return { error: "not a flight" };
    return await decodeBytes(fromBase64Url(fragment), known);
  } catch {
    return { error: "malformed" };
  }
}

/** The same, from the raw bytes a fragment holds (a crew link carries several). */
export async function decodeBytes(all, known) {
  try {
    if (!(all instanceof Uint8Array) || all.length < 8 || all.length > LIMITS.fragment) return { error: "too short or long" };
    let body;
    if (all[0] === 1) {
      if (typeof DecompressionStream === "undefined") return { error: "unsupported browser" };
      body = await inflate(all.subarray(1), LIMITS.inflated);
    } else if (all[0] === 0) {
      body = all.subarray(1);
      if (body.length > LIMITS.inflated) return { error: "too large" };
    } else {
      return { error: "unknown format" };
    }
    const reader = new Reader(body);
    const headLength = reader.varint();
    if (headLength < 2 || headLength > 2000) return { error: "bad header" };
    const header = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(reader.take(headLength)));
    const checked = checkHeader(header, known);
    if (!checked) return { error: "bad setup" };

    const count = reader.varint();
    if (count < 3 || count > LIMITS.samples) return { error: "bad length" };
    const channels = [];
    for (let index = 0; index < 6; index += 1) {
      const values = new Array(count);
      let previous = 0;
      let velocity = 0;
      for (let i = 0; i < count; i += 1) {
        const step = reader.signed();
        let value;
        if (i === 0) value = step;
        else if (index < 3) {
          velocity += step;
          value = previous + velocity;
        } else if (index === 3 || index === 5) value = wrap(previous + step, 360);
        else value = previous + step;
        values[i] = value;
        previous = value;
      }
      channels.push(values);
    }
    if (reader.at !== body.length) return { error: "extra data" };
    const [x, y, z, h, p, r] = channels;
    const limit = 5_000_000;
    for (let i = 0; i < count; i += 1) {
      if (!finite(x[i], -limit, limit) || !finite(z[i], -limit, limit) || !finite(y[i], -500, 30000)) return { error: "position out of range" };
      if (!finite(p[i], -360, 360) || !finite(r[i], -360, 360) || !finite(h[i], -360, 360)) return { error: "angle out of range" };
    }
    return { ghost: new Ghost(checked, { x, y, z, h, p, r }) };
  } catch {
    return { error: "malformed" };
  }
}

function checkHeader(header, known) {
  if (!header || typeof header !== "object" || Array.isArray(header)) return null;
  if (header.v !== VERSION) return null;
  if (typeof header.a !== "string" || !known.areas.has(header.a)) return null;
  if (typeof header.c !== "string" || !known.aircraft.has(header.c)) return null;
  if (typeof header.l !== "string" || !known.lights.has(header.l)) return null;
  if (typeof header.w !== "string" || !known.weathers.has(header.w)) return null;
  const mission = header.m ?? "";
  if (typeof mission !== "string" || mission.length > 60 || (mission && !known.mission(mission))) return null;
  if (!finite(header.t, 0, LIMITS.seconds)) return null;
  if (!Number.isInteger(header.s) || header.s < 0 || header.s > 3) return null;
  if (!finite(header.k, 0, 800)) return null;
  if (header.g !== 0 && header.g !== 1) return null;
  if (!Number.isInteger(header.i) || header.i < 100 || header.i > 12800) return null;
  return {
    area: header.a,
    aircraft: header.c,
    light: header.l,
    weather: header.w,
    mission,
    name: cleanName(header.n),
    seconds: header.t,
    stars: header.s,
    knots: header.k,
    onGround: header.g === 1,
    interval: header.i / 1000,
  };
}

// ---------------------------------------------------------------------------
// Playback
// ---------------------------------------------------------------------------

/** A recorded flight that can be asked where it was at any moment. */
export class Ghost {
  constructor(meta, channels) {
    this.meta = meta;
    this.interval = meta.interval;
    const n = channels.x.length;
    this.count = n;
    this.x = Float32Array.from(channels.x, (v) => v / METRES_PER_UNIT);
    this.y = Float32Array.from(channels.y, (v) => v / METRES_PER_UNIT);
    this.z = Float32Array.from(channels.z, (v) => v / METRES_PER_UNIT);
    this.h = Float32Array.from(channels.h, (v) => THREE.MathUtils.degToRad(v));
    this.p = Float32Array.from(channels.p, (v) => THREE.MathUtils.degToRad(v));
    this.r = Float32Array.from(channels.r, (v) => THREE.MathUtils.degToRad(v));
    this.duration = (n - 1) * this.interval;
  }

  /** Builds one from a recorder's own samples, for the personal-best ghost. */
  static fromRecorder(recorder, meta) {
    const s = recorder.samples;
    return new Ghost({ ...meta, interval: recorder.interval, knots: recorder.startKnots }, s);
  }

  /** Writes the pose at `time` seconds into `out`. Holds the last pose after the end. */
  sample(time, out) {
    const f = THREE.MathUtils.clamp(time / this.interval, 0, this.count - 1);
    const i = Math.min(this.count - 2, Math.floor(f));
    const u = f - i;
    const at = (list, k) => list[THREE.MathUtils.clamp(k, 0, this.count - 1)];
    // Catmull-Rom through the position samples keeps turns round rather than faceted.
    const spline = (list) => {
      const p0 = at(list, i - 1);
      const p1 = list[i];
      const p2 = list[i + 1];
      const p3 = at(list, i + 2);
      return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
    };
    const turn = (list) => {
      const a = list[i];
      let d = list[i + 1] - a;
      d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      return a + d * u;
    };
    out.x = spline(this.x);
    out.y = spline(this.y);
    out.z = spline(this.z);
    out.heading = turn(this.h);
    out.pitch = this.p[i] + (this.p[i + 1] - this.p[i]) * u;
    out.roll = turn(this.r);
    return out;
  }

  /**
   * How many seconds the ghost took to reach the place nearest to (x, z),
   * searching near `around` seconds so a loop that returns to its start is not
   * mistaken for its beginning.
   */
  timeNear(x, z, around) {
    const span = Math.ceil(45 / this.interval);
    const centre = Math.round(around / this.interval);
    const from = Math.max(0, centre - span);
    const to = Math.min(this.count - 1, centre + span);
    let best = Infinity;
    let at = from;
    for (let i = from; i <= to; i += 1) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return { time: at * this.interval, metres: Math.sqrt(best) * METRES_PER_UNIT };
  }
}

// ---------------------------------------------------------------------------
// The ghost in the world
// ---------------------------------------------------------------------------

/**
 * One translucent mesh for the whole aircraft. The real model is built once,
 * its visible meshes are baked into a single geometry, and that is drawn with
 * a flat translucent material: one draw call whatever the aircraft, so the ghost
 * costs the same at Low as at High.
 */
function bakeGhost(plane) {
  plane.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(plane.matrixWorld).invert();
  const hidden = plane.userData.cockpitInterior;
  const parts = [];
  plane.traverse((node) => {
    if (!node.isMesh || node.isSkinnedMesh || node.isInstancedMesh) return;
    for (let up = node; up; up = up.parent) {
      if (up === hidden || up.visible === false) return;
    }
    const geometry = (node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone());
    for (const name of Object.keys(geometry.attributes)) if (name !== "position") geometry.deleteAttribute(name);
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, node.matrixWorld));
    parts.push(geometry);
  });
  const merged = parts.length ? mergeGeometries(parts, false) : null;
  parts.forEach((part) => part.dispose());
  if (!merged) return null;
  const light = simplify(merged, 25000);
  light.computeVertexNormals();
  return light;
}

/**
 * Vertex clustering: snaps vertices to a grid, averages each cell and drops the
 * triangles that collapse. A detailed model (the Cessna's is 175k triangles) is
 * far more than a translucent silhouette needs.
 */
function simplify(geometry, budget) {
  const source = geometry.attributes.position.array;
  const triangles = source.length / 9;
  if (triangles <= budget) return geometry;
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  // Coarser until the result fits, starting from roughly 1/120 of the aircraft's size.
  let cell = size.length() / 120;
  for (let pass = 0; pass < 4; pass += 1) {
    const index = new Map();
    const sums = [];
    const cellOf = new Uint32Array(source.length / 3);
    const min = geometry.boundingBox.min;
    for (let v = 0; v < cellOf.length; v += 1) {
      const x = source[v * 3];
      const y = source[v * 3 + 1];
      const z = source[v * 3 + 2];
      const key = (Math.floor((x - min.x) / cell) * 2048 + Math.floor((y - min.y) / cell)) * 2048 + Math.floor((z - min.z) / cell);
      let id = index.get(key);
      if (id === undefined) {
        id = sums.length;
        index.set(key, id);
        sums.push([0, 0, 0, 0]);
      }
      const sum = sums[id];
      sum[0] += x;
      sum[1] += y;
      sum[2] += z;
      sum[3] += 1;
      cellOf[v] = id;
    }
    const out = [];
    for (let t = 0; t < triangles; t += 1) {
      const a = cellOf[t * 3];
      const b = cellOf[t * 3 + 1];
      const c = cellOf[t * 3 + 2];
      if (a === b || b === c || a === c) continue;
      for (const id of [a, b, c]) {
        const sum = sums[id];
        out.push(sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]);
      }
    }
    if (out.length / 9 <= budget || pass === 3) {
      geometry.dispose();
      const result = new THREE.BufferGeometry();
      result.setAttribute("position", new THREE.BufferAttribute(new Float32Array(out), 3));
      return result;
    }
    cell *= 1.6;
  }
  return geometry;
}

const GHOST_COLOUR = 0xbfe6ff;

export class GhostFlight {
  /**
   * @param {object} world FlightWorld: scene, camera, state, recorder
   * @param {(aircraftId: string) => THREE.Object3D} buildPlane builds an aircraft model
   */
  constructor(world, buildPlane) {
    this.world = world;
    this.buildPlane = buildPlane;
    this.ghost = null;
    this.mesh = null;
    this.out = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
    this.screen = new THREE.Vector3();
    this.material = new THREE.MeshLambertMaterial({
      color: GHOST_COLOUR,
      emissive: 0x44688a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.info = { active: false };
  }

  get active() {
    return Boolean(this.ghost);
  }

  set(ghost) {
    this.clear();
    if (!ghost) return;
    const plane = this.buildPlane(ghost.meta.aircraft);
    const geometry = bakeGhost(plane);
    plane.traverse((node) => {
      if (node.isMesh) node.geometry?.dispose?.();
    });
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.scale.copy(plane.scale);
    mesh.rotation.order = "YXZ";
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    this.world.scene.add(mesh);
    this.mesh = mesh;
    this.ghost = ghost;
    this.seen = 0;
  }

  clear() {
    if (this.mesh) {
      this.world.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    this.mesh = null;
    this.ghost = null;
    this.info = { active: false };
  }

  /** Moves the ghost to `time` and works out how it stands against the player. */
  update(time) {
    const { ghost, mesh } = this;
    if (!ghost || !mesh) return this.info;
    const pose = ghost.sample(time, this.out);
    mesh.position.set(pose.x, pose.y, pose.z);
    mesh.rotation.set(pose.pitch, -pose.heading, pose.roll);
    mesh.visible = true;

    const me = this.world.state.position;
    const dx = pose.x - me.x;
    const dz = pose.z - me.z;
    const dy = pose.y - me.y;
    const metres = Math.hypot(dx, dy, dz) * METRES_PER_UNIT;
    const heading = this.world.state.heading;
    const ahead = dx * Math.sin(heading) - dz * Math.cos(heading) >= 0;
    const near = ghost.timeNear(me.x, me.z, time);
    // Seconds the ghost needed to reach where you are now, against the time you have taken.
    const lead = near.metres < 800 ? time - near.time : null;
    this.screen.set(pose.x, pose.y + 0.6, pose.z).project(this.world.camera);
    this.info = {
      active: true,
      metres,
      ahead,
      lead,
      finished: time >= ghost.duration,
      x: this.screen.x,
      y: this.screen.y,
      visible: this.screen.z > -1 && this.screen.z < 1 && Math.abs(this.screen.x) < 1.1 && Math.abs(this.screen.y) < 1.1,
    };
    return this.info;
  }
}
