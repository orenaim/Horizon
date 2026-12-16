import * as THREE from "three";

/**
 * A wingman: a friendly lead aircraft of the same type that flies an area's
 * hero line (the route a tour takes, landmark to landmark) at a sensible speed.
 *
 * The leader is kinematic, like a ghost flight's replay: a smooth path, a
 * position along it, and an attitude worked out from the path's own curvature.
 * It is never an obstacle (nothing here collides), and it is never lost: if you
 * fall far behind it circles where it is and waits, then carries on once you
 * are back. Formation is measured here (metres, tight or loose) for the
 * mission's stars and for the radio's praise; the radio is text only.
 *
 *   begin({ spec, aircraftId, start, route, landmarks, formation, areaName })
 *   update(dt)   once a frame
 *   info         what the mission goal and the HUD read
 */

const KT = 0.0514444; // knots to world units per second
const METRES_PER_UNIT = 10;
const DEG = Math.PI / 180;
const GRAVITY = 0.98; // world units per second squared
const BANK = 28 * DEG;
const PATH_SPACING = 6;
/** Lead speed as a share of the aircraft's cruise. */
const LEAD_SPEED = 0.8;
/** Terrain clearance for the lead's line: 700 ft, in world units. */
const CLEARANCE = 21;
const CLIMB_SLOPE = 0.09;

const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerp = (a, b, t) => a + (b - a) * t;
const bearingOf = (dx, dz) => (Math.atan2(dx, -dz) / DEG + 360) % 360;
const turnTo = (from, to) => ((to - from + 540) % 360) - 180;

export const FORMATION = { loose: 350, tight: 200 };

export class Wingman {
  /**
   * @param {object} world FlightWorld
   * @param {(aircraftId: string) => THREE.Object3D} buildPlane builds an aircraft model
   */
  constructor(world, buildPlane) {
    this.world = world;
    this.buildPlane = buildPlane;
    this.plane = null;
    this.path = null;
    this.onRadio = null;
    this.info = { active: false };
    this.lights = null;
  }

  get active() {
    return Boolean(this.plane);
  }

  /**
   * The pose that puts the player in formation: abreast of the lead's right
   * wing, a little behind, in knots and degrees as `startTrimmed` takes them.
   */
  formPose(path = this.path) {
    const h = path.heading0;
    // A C172 sits 10 units back and 6 abeam; bigger aircraft need more room.
    const grow = Math.max(1, (this.spanM ?? 0) / 53);
    const back = 10 * grow;
    const side = 6 * grow;
    return {
      x: path.xs[0] - Math.sin(h) * back + Math.cos(h) * side,
      z: path.zs[0] + Math.cos(h) * back + Math.sin(h) * side,
      y: path.ys[0] - 0.5,
      heading: ((h / DEG) + 360) % 360,
      speed: Math.round(path.spec.cruise * LEAD_SPEED),
    };
  }

  /**
   * Lays the hero line and puts the lead at the start of it.
   * `start` is { x, z, y }; `route` and `landmarks` are { name, x, z } in world units.
   */
  begin({ spec, aircraftId, start, route, landmarks = [], formation = FORMATION, areaName = "" }) {
    this.end();
    const path = this.lay(spec, start, route);
    this.path = path;
    this.formation = { ...FORMATION, ...formation };
    this.landmarks = landmarks.map((entry) => ({ ...entry, called: false }));
    this.areaName = areaName;

    const plane = this.buildPlane(aircraftId);
    plane.rotation.order = "YXZ";
    plane.frustumCulled = false;
    this.world.scene.add(plane);
    this.plane = plane;
    this.prepare(plane, spec);
    this.buildLights(plane);

    this.speed = spec.cruise * LEAD_SPEED * KT;
    this.s = 0;
    this.mode = "lead";
    this.lap = 0;
    this.orbit = null;
    this.bank = 0;
    this.pitch = 0;
    this.time = 0;
    this.behind = 0;
    this.tightFor = 0;
    this.closeFor = 0;
    this.sinceSaid = 99;
    this.said = { text: "", age: 99 };
    this.cooldown = { praise: 0, close: 0, call: 0 };
    this.arrived = false;
    this.finished = false;
    this.pose = { x: path.xs[0], y: path.ys[0], z: path.zs[0], heading: path.heading0 };
    this.place(this.pose.x, this.pose.y, this.pose.z, path.heading0, 0, 0);
    this.say(`Lead here. Form up off my right wing${areaName ? ` and I'll show you ${areaName}` : ""}.`, 2);
    this.info = { active: true, metres: 0, state: "lead", progress: 0 };
  }

  end() {
    if (this.plane) {
      this.world.scene.remove(this.plane);
      this.plane.traverse((node) => {
        if (node.isMesh) node.geometry?.dispose?.();
      });
    }
    if (this.lights) {
      this.world.scene.remove(this.lights);
      this.lights.geometry.dispose();
      this.lights = null;
    }
    this.plane = null;
    this.path = null;
    this.info = { active: false };
  }

  // -- the line --------------------------------------------------------------

  lay(spec, start, route) {
    const world = this.world;
    const points = [new THREE.Vector3(start.x, 0, start.z), ...route.map((stop) => new THREE.Vector3(stop.x, 0, stop.z))];
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const length = curve.getLength();
    const count = Math.max(8, Math.ceil(length / PATH_SPACING));
    const spaced = curve.getSpacedPoints(count);
    const xs = new Float32Array(spaced.length);
    const zs = new Float32Array(spaced.length);
    const ys = new Float32Array(spaced.length);
    const ground = (x, z) => Math.max(world.getTerrainHeight(x, z), 0);
    for (let i = 0; i < spaced.length; i += 1) {
      const p = spaced[i];
      xs[i] = p.x;
      zs[i] = p.z;
      // The highest ground within a kilometre either side of the line.
      let high = ground(p.x, p.z);
      const next = spaced[Math.min(spaced.length - 1, i + 1)];
      const prev = spaced[Math.max(0, i - 1)];
      const nx = -(next.z - prev.z);
      const nz = next.x - prev.x;
      const norm = Math.hypot(nx, nz) || 1;
      for (const offset of [-10, 10]) high = Math.max(high, ground(p.x + (nx / norm) * offset, p.z + (nz / norm) * offset));
      ys[i] = Math.max(start.y, high + CLEARANCE);
    }
    // Start climbing before the ridge and come down gradually after it.
    const spacing = length / count;
    const step = CLIMB_SLOPE * spacing;
    for (let i = ys.length - 2; i >= 0; i -= 1) ys[i] = Math.max(ys[i], ys[i + 1] - step);
    for (let i = 1; i < ys.length; i += 1) ys[i] = Math.max(ys[i], ys[i - 1] - step);
    for (let pass = 0; pass < 3; pass += 1) {
      const copy = Float32Array.from(ys);
      for (let i = 1; i < ys.length - 1; i += 1) ys[i] = Math.max(copy[i], (copy[i - 1] + copy[i] + copy[i + 1]) / 3);
    }
    const heading0 = Math.atan2(xs[Math.min(3, xs.length - 1)] - xs[0], -(zs[Math.min(3, zs.length - 1)] - zs[0]));
    return { xs, zs, ys, spacing, length, spec, heading0, last: spaced.length - 1 };
  }

  /** Position and heading (radians) a distance `s` along the line. */
  at(s, out = {}) {
    const { xs, zs, ys, spacing, last } = this.path;
    const f = Math.min(Math.max(s / spacing, 0), last - 1e-4);
    const i = Math.floor(f);
    const t = f - i;
    out.x = lerp(xs[i], xs[i + 1], t);
    out.z = lerp(zs[i], zs[i + 1], t);
    out.y = lerp(ys[i], ys[i + 1], t);
    out.heading = Math.atan2(xs[i + 1] - xs[i], -(zs[i + 1] - zs[i]));
    return out;
  }

  // -- the model -------------------------------------------------------------

  prepare(plane, spec) {
    const controls = plane.userData.controls;
    // Retractable gear is up in the air.
    if (!(spec.fixedGear || spec.code === "C172")) {
      if (controls?.setGearPosition) controls.setGearPosition(0);
      for (const assembly of controls?.gearAssemblies ?? []) assembly.visible = false;
    }
    // Nobody sits in the lead's cockpit.
    plane.traverse((node) => {
      if (node.userData?.cockpitInterior) node.visible = false;
    });
    this.propeller = controls?.propeller ?? null;
    const box = new THREE.Box3().setFromObject(plane);
    const size = box.getSize(new THREE.Vector3());
    this.span = Math.max(0.3, size.x / (plane.scale.x || 1) / 2);
    this.tail = Math.max(0.3, size.z / (plane.scale.z || 1) / 2);
    // Wingspan in metres: the slot and the "too close" line grow with the aircraft.
    this.spanM = size.x * METRES_PER_UNIT;
    this.rotor = spec.helicopter ? controls : null;
  }

  buildLights(plane) {
    const positions = new Float32Array(9);
    const colors = new Float32Array([0.1, 1, 0.2, 1, 0.1, 0.1, 1, 1, 1]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.3, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
    const material = new THREE.PointsMaterial({
      size: 7,
      sizeAttenuation: false,
      vertexColors: true,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.lights = new THREE.Points(geometry, material);
    this.lights.frustumCulled = false;
    this.lights.renderOrder = 4;
    this.lights.visible = false;
    this.world.scene.add(this.lights);
  }

  place(x, y, z, heading, pitch, roll) {
    const plane = this.plane;
    plane.position.set(x, y, z);
    plane.rotation.set(pitch, -heading, roll);
    plane.visible = true;
  }

  // -- radio -----------------------------------------------------------------

  /** Priority 2 speaks over anything; 1 over a call; 0 only into silence. */
  say(text, priority = 1) {
    const quiet = this.sinceSaid > (priority >= 2 ? 0 : priority === 1 ? 4 : 8);
    if (!quiet) return false;
    this.sinceSaid = 0;
    this.said = { text, age: 0 };
    this.onRadio?.(text);
    return true;
  }

  callLandmarks(pose) {
    if (this.cooldown.call > 0) return;
    for (const mark of this.landmarks) {
      if (mark.called) continue;
      const dx = mark.x - pose.x;
      const dz = mark.z - pose.z;
      const metres = Math.hypot(dx, dz) * METRES_PER_UNIT;
      if (metres > 3600) continue;
      const rel = turnTo(pose.heading / DEG, bearingOf(dx, dz));
      mark.called = true;
      const where = Math.abs(rel) < 25 ? "dead ahead" : rel >= 25 && rel <= 150 ? "off the right wing" : rel <= -25 && rel >= -150 ? "off the left wing" : null;
      if (!where) continue;
      if (this.say(`${mark.name} ${where}.`, 0)) this.cooldown.call = 9;
      else mark.called = false;
      return;
    }
  }

  // -- frame -----------------------------------------------------------------

  update(dt) {
    const path = this.path;
    if (!path || !this.plane) return this.info;
    const world = this.world;
    this.time += dt;
    this.sinceSaid += dt;
    this.said.age += dt;
    for (const key of Object.keys(this.cooldown)) this.cooldown[key] = Math.max(0, this.cooldown[key] - dt);

    const me = world.state.position;
    const pose = this.pose;
    const dx = pose.x - me.x;
    const dy = pose.y - me.y;
    const dz = pose.z - me.z;
    const metres = Math.hypot(dx, dy, dz) * METRES_PER_UNIT;
    const myHeading = world.state.heading;
    const ahead = (pose.x - me.x) * Math.sin(myHeading) - (pose.z - me.z) * Math.cos(myHeading) >= 0;

    if (this.mode === "lead") {
      // A little slower when you are a way back, so closing up is possible.
      const slow = 1 - 0.18 * smooth(500, 1200, metres) * (ahead ? 1 : 0);
      this.s = Math.min(path.length, this.s + this.speed * slow * dt);
      this.behind = metres > 1800 && ahead ? this.behind + dt : Math.max(0, this.behind - dt * 2);
      this.at(this.s, pose);
      // Attitude from the curve ahead of us.
      const probe = this.at(Math.min(path.length, this.s + this.speed * 1.5), {});
      const rate = wrapPi(probe.heading - pose.heading) / 1.5;
      const bank = -Math.atan((this.speed * rate) / GRAVITY);
      this.bank = lerp(this.bank, Math.max(-BANK, Math.min(BANK, bank)), Math.min(1, dt * 1.5));
      const climb = Math.atan2(probe.y - pose.y, Math.max(0.1, this.speed * 1.5));
      this.pitch = lerp(this.pitch, Math.max(-0.2, Math.min(0.25, climb)), Math.min(1, dt * 1.2));
      this.callLandmarks(pose);
      if (this.behind > 4) this.startOrbit(pose, "wait");
      else if (this.s >= path.length) this.startOrbit(pose, "end");
    } else {
      this.flyOrbit(dt, metres, pose);
    }

    this.place(pose.x, pose.y, pose.z, pose.heading, this.pitch, this.bank);
    if (this.propeller) this.propeller.rotation.z += dt * 55;

    // Formation: how close, for how long.
    const tight = metres <= this.formation.tight;
    const close = metres < Math.max(35, (this.spanM ?? 0) * 0.5);
    if (this.mode === "lead") {
      this.tightFor = tight ? this.tightFor + dt : 0;
      this.closeFor = close ? this.closeFor + dt : 0;
      if (this.tightFor > 20 && this.cooldown.praise <= 0 && this.say("Nice and tight. Hold it right there.", 1)) {
        this.cooldown.praise = 80;
        this.tightFor = 0;
      }
      if (this.closeFor > 1.2 && this.cooldown.close <= 0 && this.say("Easy, give me a little room.", 1)) this.cooldown.close = 40;
    }

    this.arrived = this.mode === "end" && metres < 1500;
    if (this.arrived && !this.finished) {
      this.finished = true;
      this.say("That's the line. Good flying.", 2);
    }
    this.lightUp(pose);
    this.info = {
      active: true,
      state: this.mode,
      metres,
      tight,
      loose: metres <= this.formation.loose,
      ahead,
      progress: Math.min(1, this.s / path.length),
      arrived: this.arrived,
      said: this.said.age < 8 ? this.said.text : "",
      x: pose.x,
      y: pose.y,
      z: pose.z,
    };
    return this.info;
  }

  startOrbit(pose, mode) {
    // Left-hand circle that is tangent to the line where it begins and ends.
    const radius = (this.speed * this.speed) / (GRAVITY * Math.tan(BANK));
    this.orbit = { x: pose.x, y: pose.y, z: pose.z, h0: pose.heading, radius, phase: 0 };
    this.mode = mode;
    if (mode === "wait") this.say("You've dropped back. I'll circle here, no rush.", 2);
    else this.say("That's the end of the line. I'll hold here.", 1);
  }

  flyOrbit(dt, metres, pose) {
    const o = this.orbit;
    o.phase += (this.speed / o.radius) * dt;
    const h = o.h0 - o.phase;
    // Centre sits to the left of the start; the position runs round it.
    const cx = o.x - Math.cos(o.h0) * o.radius;
    const cz = o.z - Math.sin(o.h0) * o.radius;
    pose.x = cx + Math.cos(h) * o.radius;
    pose.z = cz + Math.sin(h) * o.radius;
    pose.y = o.y;
    pose.heading = h;
    this.bank = lerp(this.bank, BANK, Math.min(1, dt * 1.5));
    this.pitch = lerp(this.pitch, 0, Math.min(1, dt));
    if (o.phase >= Math.PI * 2) {
      o.phase -= Math.PI * 2;
      if (this.mode === "wait" && metres < 1100) {
        this.mode = "lead";
        this.behind = 0;
        this.orbit = null;
        this.at(this.s, pose);
        this.say("There you are. Rolling out, on we go.", 2);
      }
    }
  }

  lightUp(pose) {
    const lights = this.lights;
    if (!lights) return;
    const night = this.world.nightLevel ?? 0;
    lights.visible = night > 0.04;
    if (!lights.visible) return;
    lights.material.opacity = Math.min(1, night * 1.2);
    const plane = this.plane;
    plane.updateMatrixWorld(true);
    const at = lights.geometry.attributes.position;
    const point = new THREE.Vector3();
    const spots = [
      [this.span * 0.97, 0.05, 0.1],
      [-this.span * 0.97, 0.05, 0.1],
      [0, 0.3, this.tail * 0.9],
    ];
    spots.forEach((spot, i) => {
      point.set(...spot);
      plane.localToWorld(point);
      at.setXYZ(i, point.x, point.y, point.z);
    });
    const flash = (this.time * 1.1) % 1 < 0.12 ? 1 : 0.15;
    lights.geometry.attributes.color.setXYZ(2, flash, flash, flash);
    lights.geometry.attributes.color.needsUpdate = true;
    at.needsUpdate = true;
  }
}

function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
