import * as THREE from "three";

/**
 * The sailplane: a slender single-seater with long tapered wings, a T-tail,
 * airbrake paddles on the upper wing, a single main wheel and a nose skid. It is
 * built from primitives (no download), in metres, facing -Z, and drawn at the
 * aircraft's `modelScale`.
 *
 * Also here: the tug that pulls it up on an aerotow launch, and the little panel
 * of dials (airspeed, altitude, variometer) seen from the cockpit.
 */

const WING_HALF_SPAN = 7.5;
const ROOT = 0.3;

// Planform of one wing: leading edge nearly straight, chord tapering from root
// to tip. Both edges are functions of the distance out from the centreline.
const chordAt = (x) => 1.15 - 0.093 * x;
const leadingEdge = (x) => -0.58 + 0.03 * x;
const trailingEdge = (x) => leadingEdge(x) + chordAt(x);

function wingGeometry(thickness = 0.1) {
  const shape = new THREE.Shape();
  shape.moveTo(ROOT, leadingEdge(ROOT));
  shape.lineTo(WING_HALF_SPAN, leadingEdge(WING_HALF_SPAN));
  shape.lineTo(WING_HALF_SPAN, trailingEdge(WING_HALF_SPAN));
  shape.lineTo(ROOT, trailingEdge(ROOT));
  shape.closePath();
  // The shape is drawn in X (span) and Y (chord); lay it flat so chord runs
  // along Z and the extrusion becomes the wing's thickness.
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, thickness * 0.5, 0);
  return geometry;
}

function fuselageGeometry() {
  // [distance from the nose along the axis, radius], nose to tail.
  const profile = [
    [0, 0.0], [0.1, 0.1], [0.4, 0.21], [1.0, 0.3], [1.9, 0.34], [2.9, 0.33],
    [3.9, 0.28], [4.9, 0.2], [5.9, 0.14], [6.7, 0.09], [7.3, 0.05],
  ];
  const points = profile.map(([along, radius]) => new THREE.Vector2(radius, 3.4 - along));
  const geometry = new THREE.LatheGeometry(points, 20);
  // The lathe turns about Y; point its axis down -Z so the nose leads.
  geometry.rotateX(-Math.PI / 2);
  geometry.scale(1, 0.92, 1);
  return geometry;
}

export function buildGliderModel(scale = 0.1) {
  const glider = new THREE.Group();
  glider.name = "Glider";
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf6f4ec, roughness: 0.22, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xd86627, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.9 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xa9cadb, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false,
  });

  const fuselage = new THREE.Mesh(fuselageGeometry(), white);
  glider.add(fuselage);
  // A stripe down the nose and a skid under it.
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.164, 0.1, 18, 1, true).rotateX(Math.PI / 2), accent);
  stripe.position.set(0, 0, 1.05);
  glider.add(stripe);
  const noseSkid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.9), dark);
  noseSkid.position.set(0, -0.28, -2.9);
  glider.add(noseSkid);
  const tailSkid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.34), dark);
  tailSkid.position.set(0, -0.06, 3.35);
  glider.add(tailSkid);

  // One main wheel under the fuselage, half out of its well.
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 18).rotateZ(Math.PI / 2), rubber);
  wheel.position.set(0, -0.3, -0.35);
  glider.add(wheel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12).rotateZ(Math.PI / 2), dark);
  hub.position.copy(wheel.position);
  glider.add(hub);

  // Canopy: a long bubble over the pilot's head.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glass);
  canopy.scale.set(0.31, 0.27, 0.95);
  canopy.position.set(0, 0.17, -1.55);
  glider.add(canopy);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 24), dark);
  frame.position.set(0, 0.16, -0.62);
  frame.scale.set(1, 0.9, 1);
  glider.add(frame);
  // The pilot: a white helmet and shoulders, seen from outside through the glass.
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.4 }));
  helmet.position.set(0, 0.34, -1.4);
  glider.add(helmet);
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.2), new THREE.MeshStandardMaterial({ color: 0x24475c, roughness: 0.7 }));
  shoulders.position.set(0, 0.2, -1.35);
  glider.add(shoulders);

  // Wings, with a little dihedral and a winglet on each tip.
  const wingGeo = wingGeometry();
  for (const side of [-1, 1]) {
    const half = new THREE.Group();
    half.name = side < 0 ? "wingL" : "wingR";
    half.position.set(0, 0.14, 0.15);
    half.rotation.z = side * 0.055;
    const wing = new THREE.Mesh(wingGeo, white);
    wing.scale.x = side;
    half.add(wing);

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.28), white);
    winglet.position.set(side * (WING_HALF_SPAN + 0.015), 0.16, (leadingEdge(WING_HALF_SPAN) + trailingEdge(WING_HALF_SPAN)) / 2);
    winglet.rotation.z = side * -0.15;
    half.add(winglet);
    const tipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.105, 0.5), accent);
    tipStripe.position.set(side * (WING_HALF_SPAN - 0.45), 0.0, (leadingEdge(WING_HALF_SPAN - 0.45) + trailingEdge(WING_HALF_SPAN - 0.45)) / 2);
    tipStripe.scale.z = 0.8;
    half.add(tipStripe);

    // Aileron: hinged at its own leading edge, so rotation.x deflects it.
    const hingeX = side * 5.3;
    const hingeZ = trailingEdge(5.3) - 0.2;
    const aileron = new THREE.Group();
    aileron.name = side < 0 ? "aileronL" : "aileronR";
    aileron.position.set(hingeX, 0, hingeZ);
    const aileronSurface = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.07, 0.22), white);
    aileronSurface.position.set(0, 0, 0.11);
    aileron.add(aileronSurface);
    half.add(aileron);

    // Airbrake paddle: lies in the wing top, stands up when the brakes are out.
    const brake = new THREE.Group();
    brake.name = side < 0 ? "airbrakeL" : "airbrakeR";
    brake.position.set(side * 2.5, 0.055, trailingEdge(2.5) - 0.42);
    brake.userData.open = 0;
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 0.26), new THREE.MeshStandardMaterial({ color: 0xd9d6cb, roughness: 0.5 }));
    paddle.position.set(0, 0, 0.13);
    brake.add(paddle);
    half.add(brake);
    glider.add(half);
  }

  // T-tail: fin, rudder, and a tailplane on top with an elevator each side.
  const finShape = new THREE.Shape();
  finShape.moveTo(3.0, 0.1);
  finShape.lineTo(3.78, 0.08);
  finShape.lineTo(3.82, 1.28);
  finShape.lineTo(3.58, 1.3);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.06, bevelEnabled: false });
  finGeo.rotateY(-Math.PI / 2);
  finGeo.translate(0.03, 0, 0);
  const fin = new THREE.Mesh(finGeo, white);
  glider.add(fin);
  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.5), accent);
  finStripe.position.set(0, 1.05, 3.5);
  glider.add(finStripe);
  const rudder = new THREE.Group();
  rudder.name = "rudder";
  rudder.position.set(0, 0.5, 3.78);
  const rudderSurface = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.78, 0.26), white);
  rudderSurface.position.set(0, 0.3, 0.1);
  rudder.add(rudderSurface);
  glider.add(rudder);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.04, 0.4), white);
  tailplane.position.set(0, 1.3, 3.58);
  glider.add(tailplane);
  for (const side of [-1, 1]) {
    const elevator = new THREE.Group();
    elevator.name = side < 0 ? "elevatorL" : "elevatorR";
    elevator.position.set(side * 0.65, 1.3, 3.74);
    const surface = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.035, 0.2), white);
    surface.position.set(0, 0, 0.1);
    elevator.add(surface);
    glider.add(elevator);
  }

  glider.userData.controls = {
    aileronL: glider.getObjectByName("aileronL"),
    aileronR: glider.getObjectByName("aileronR"),
    elevatorL: glider.getObjectByName("elevatorL"),
    elevatorR: glider.getObjectByName("elevatorR"),
    rudder: glider.getObjectByName("rudder"),
    airbrakes: [glider.getObjectByName("airbrakeL"), glider.getObjectByName("airbrakeR")],
  };

  const cockpit = buildCockpit();
  glider.add(cockpit.group);
  glider.userData.cockpitInterior = cockpit.group;
  glider.userData.panel = cockpit.panel;
  glider.userData.cockpitEye = new THREE.Vector3(0, 0.47, -1.4);
  glider.userData.cockpitLook = new THREE.Vector3(0, 0.45, -9);

  glider.traverse((node) => {
    if (node.isMesh && node.material !== glass) node.castShadow = true;
  });
  glider.scale.setScalar(scale);
  return glider;
}

/** What the pilot sees: a coaming, a small panel with three dials, a stick and a seat back. */
function buildCockpit() {
  const group = new THREE.Group();
  group.name = "gliderCockpit";
  const dark = new THREE.MeshStandardMaterial({ color: 0x15191c, roughness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2b3238, roughness: 0.55 });

  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.26), dark);
  pod.position.set(0, 0.29, -2.3);
  pod.rotation.x = 0.3;
  group.add(pod);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.03), trim);
  rail.position.set(0, 0.355, -2.2);
  group.add(rail);

  const panel = new GliderPanel();
  const dials = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), new THREE.MeshBasicMaterial({ map: panel.texture, toneMapped: false }));
  dials.position.set(0, 0.318, -2.2);
  dials.rotation.x = -0.5;
  group.add(dials);

  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.36, 8), trim);
  stick.position.set(0, 0.2, -1.8);
  stick.rotation.x = -0.2;
  group.add(stick);
  const grip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), dark);
  grip.position.set(0, 0.38, -1.84);
  group.add(grip);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.06), trim);
  seat.position.set(0, 0.24, -1.15);
  seat.rotation.x = -0.35;
  group.add(seat);
  // Two canopy bows, so the bubble reads as glass held by a frame.
  for (const z of [-2.35, -0.92]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.01, 6, 20, Math.PI), dark);
    bow.position.set(0, 0.17, z);
    bow.scale.set(1, 1.05, 1);
    group.add(bow);
  }
  group.visible = false;
  return { group, panel };
}

/** Airspeed, altitude and variometer dials drawn on a canvas, refreshed a few times a second. */
export class GliderPanel {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.context = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.last = -1;
    this.draw(0, 0, 0);
  }

  update(time, speedKt, altitudeFt, vario) {
    if (time - this.last < 0.1) return;
    this.last = time;
    this.draw(speedKt, altitudeFt, vario);
    this.texture.needsUpdate = true;
  }

  draw(speedKt, altitudeFt, vario) {
    const c = this.context;
    c.fillStyle = "#0d1114";
    c.fillRect(0, 0, 512, 256);
    const dial = (cx, label, value, min, max, sweep, format, tick) => {
      const r = 76;
      c.save();
      c.translate(cx, 128);
      c.fillStyle = "#171d21";
      c.beginPath();
      c.arc(0, 0, r + 6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#8c9aa3";
      c.lineWidth = 2;
      c.fillStyle = "#c9d3d9";
      c.font = "600 13px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const start = -Math.PI / 2 - sweep / 2;
      for (let t = 0; t <= tick; t += 1) {
        const f = t / tick;
        const a = start + sweep * f;
        c.beginPath();
        c.moveTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
        c.lineTo(Math.cos(a) * (r - 14), Math.sin(a) * (r - 14));
        c.stroke();
        if (t % 2 === 0) c.fillText(format(min + (max - min) * f), Math.cos(a) * (r - 27), Math.sin(a) * (r - 27));
      }
      c.fillStyle = "#e9b04a";
      c.font = "600 12px sans-serif";
      c.fillText(label, 0, 34);
      const f = THREE.MathUtils.clamp((value - min) / (max - min), 0, 1);
      const a = start + sweep * f;
      c.strokeStyle = "#f6f1e4";
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12));
      c.stroke();
      c.restore();
    };
    dial(86, "KT", speedKt, 20, 140, Math.PI * 1.5, (v) => Math.round(v), 12);
    dial(256, "VARIO m/s", vario, -5, 5, Math.PI * 1.5, (v) => (v > 0 ? `+${Math.round(v)}` : Math.round(v)), 10);
    dial(426, "x100 ft", (altitudeFt / 100) % 100, 0, 100, Math.PI * 2 * 0.92, (v) => Math.round(v / 10), 10);
  }
}

/** A single-engine tug, drawn with the same primitives, in metres facing -Z. */
export function buildTugModel(scale = 0.1) {
  const tug = new THREE.Group();
  tug.name = "Tug";
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf1c232, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 4.2, 6, 14).rotateX(Math.PI / 2), yellow);
  tug.add(body);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.14, 1.5), white);
  wing.position.set(0, 0.55, -0.3);
  tug.add(wing);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.1), dark);
  strut.position.set(2.3, 0.1, -0.2);
  tug.add(strut);
  const strut2 = strut.clone();
  strut2.position.x = -2.3;
  tug.add(strut2);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 1.2), yellow);
  fin.position.set(0, 0.95, 3.1);
  tug.add(fin);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.09, 0.9), white);
  tailplane.position.set(0, 0.3, 3.1);
  tug.add(tailplane);
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), dark);
  cabin.scale.set(0.9, 0.7, 1.4);
  cabin.position.set(0, 0.5, -0.5);
  tug.add(cabin);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.05), dark);
  prop.position.set(0, 0, -2.75);
  prop.name = "tugProp";
  tug.add(prop);
  const gearL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10).rotateZ(Math.PI / 2), dark);
  gearL.position.set(-0.8, -0.6, -0.7);
  tug.add(gearL);
  const gearR = gearL.clone();
  gearR.position.x = 0.8;
  tug.add(gearR);
  tug.traverse((node) => { if (node.isMesh) node.castShadow = true; });
  tug.scale.setScalar(scale);
  return tug;
}

/**
 * The tow: a tug ahead of the glider on a rope. It follows the glider's own
 * path (the launch is scripted), and on release breaks away to one side.
 */
export class TowTug {
  constructor(scene) {
    this.scene = scene;
    this.model = buildTugModel(0.1);
    this.model.visible = false;
    this.model.rotation.order = "YXZ";
    scene.add(this.model);
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
    this.rope = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x1b1b1b }));
    this.rope.frustumCulled = false;
    this.rope.visible = false;
    scene.add(this.rope);
    this.phase = "off";
    this.breakAway = 0;
    this.position = new THREE.Vector3();
    this.heading = 0;
    this.gamma = 0;
    // Rope length in world units (60 m), and where the rope ends on each aircraft.
    this.length = 6;
  }

  show(on) {
    this.phase = on ? "tow" : "off";
    this.breakAway = 0;
    this.model.visible = on;
    this.rope.visible = on;
  }

  release() {
    if (this.phase !== "tow") return;
    this.phase = "away";
    this.breakAway = 0;
    this.rope.visible = false;
  }

  /** Called every frame with the glider's pose while a tow is on or just ended. */
  update(dt, glider) {
    if (this.phase === "off") return;
    const { position, heading, gamma, pitch } = glider;
    const forward = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
    if (this.phase === "tow") {
      // The tug sits on the glider's flight path, a rope-length ahead and a touch high.
      const along = new THREE.Vector3(forward.x * Math.cos(gamma), Math.sin(gamma), forward.z * Math.cos(gamma));
      this.position.copy(position).addScaledVector(along, this.length + 0.36).add(new THREE.Vector3(0, 0.12, 0));
      this.heading = heading;
      this.gamma = gamma;
      this.model.position.copy(this.position);
      this.model.rotation.set(gamma * 0.9, -heading, 0);
      const hook = position.clone().add(new THREE.Vector3(forward.x * 0.34, -0.01 + Math.sin(pitch) * 0.2, forward.z * 0.34));
      const tail = this.position.clone().addScaledVector(along, 0.32).add(new THREE.Vector3(0, -0.04, 0));
      const points = this.rope.geometry.attributes.position;
      points.setXYZ(0, hook.x, hook.y, hook.z);
      points.setXYZ(1, tail.x, tail.y, tail.z);
      points.needsUpdate = true;
    } else {
      // Released: the tug dives away to the left and is gone after a few seconds.
      this.breakAway += dt;
      this.heading -= dt * 0.35;
      this.gamma = THREE.MathUtils.lerp(this.gamma, -0.22, 1 - Math.exp(-dt * 1.2));
      const speed = 3.4;
      this.position.x += Math.sin(this.heading) * Math.cos(this.gamma) * speed * dt;
      this.position.z -= Math.cos(this.heading) * Math.cos(this.gamma) * speed * dt;
      this.position.y += Math.sin(this.gamma) * speed * dt;
      this.model.position.copy(this.position);
      this.model.rotation.set(this.gamma, -this.heading, -0.5);
      if (this.breakAway > 9) this.show(false);
    }
    const prop = this.model.getObjectByName("tugProp");
    if (prop) prop.rotation.z += dt * 60;
  }
}
