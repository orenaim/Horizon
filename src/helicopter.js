import * as THREE from "three";
import { InstrumentPanel } from "./instruments.js";

/**
 * The light utility helicopter: a bubble cabin, a tapered tail boom with a fin
 * and tail rotor, a four-blade main rotor and a pair of skids. Built from
 * primitives (no download), in metres, facing -Z, drawn at the aircraft's
 * `modelScale`.
 *
 * The rotor is drawn as a few thin blades plus one transparent disc, so a
 * spinning rotor costs two cheap meshes however fast it turns: at flight speed
 * the blades fade and the disc takes over, which is what a rotor looks like.
 */

const ROTOR_RADIUS = 5.3;
const SKID_Y = -1.32;

export function buildHelicopterModel(scale = 0.1) {
  const heli = new THREE.Group();
  heli.name = "Helicopter";
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xe9eef0, roughness: 0.3, metalness: 0.08, clearcoat: 0.5 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xd9482b, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x4b545a, roughness: 0.4, metalness: 0.6 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x9ec3d4, roughness: 0.04, transparent: true, opacity: 0.28, depthWrite: false,
  });

  // Lower fuselage and the bubble canopy over the cabin.
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), paint);
  belly.scale.set(1.0, 0.78, 2.1);
  belly.position.set(0, -0.35, 0.1);
  heli.add(belly);
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glass);
  bubble.scale.set(0.96, 0.82, 1.5);
  bubble.position.set(0, 0.1, -0.85);
  heli.add(bubble);
  const roofBlock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.9), paint);
  roofBlock.position.set(0, 0.62, 0.75);
  heli.add(roofBlock);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 3.0), accent);
    stripe.position.set(side * 0.985, -0.3, 0.1);
    heli.add(stripe);
  }

  // Engine fairing and rotor mast.
  const engine = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 1.6), dark);
  engine.position.set(0, 1.02, 0.85);
  heli.add(engine);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 8), metal);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0, 1.05, 1.8);
  heli.add(exhaust);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.55, 10), metal);
  mast.position.set(0, 1.5, 0.55);
  heli.add(mast);

  // Tail boom: tapers from the cabin to the fin.
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.4, 5.6, 12), paint);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.25, 4.1);
  heli.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.85), accent);
  fin.position.set(0, 0.9, 6.55);
  fin.rotation.x = 0.28;
  heli.add(fin);
  const stabiliser = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.45), paint);
  stabiliser.position.set(0, 0.3, 6.0);
  heli.add(stabiliser);

  // Skids with two cross tubes each.
  const tube = (length, radius = 0.045) => new THREE.CylinderGeometry(radius, radius, length, 8);
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(tube(3.3), metal);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(side * 0.98, SKID_Y, -0.1);
    heli.add(skid);
    const toe = new THREE.Mesh(tube(0.55), metal);
    toe.rotation.set(Math.PI / 2 - 0.9, 0, 0);
    toe.position.set(side * 0.98, SKID_Y + 0.17, -1.9);
    heli.add(toe);
    for (const z of [-0.85, 0.85]) {
      const strut = new THREE.Mesh(tube(1.1), metal);
      strut.rotation.z = side * 0.32;
      strut.position.set(side * 0.82, SKID_Y + 0.52, z);
      heli.add(strut);
    }
  }

  // Main rotor: blades, a blur disc and a hub, all spun together on one pivot.
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.85, 0.55);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x20262a, roughness: 0.5, transparent: true });
  const blades = [];
  for (let i = 0; i < 4; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(ROTOR_RADIUS, 0.03, 0.3), bladeMat);
    blade.position.x = ROTOR_RADIUS / 2;
    const arm = new THREE.Group();
    arm.rotation.y = (i / 4) * Math.PI * 2;
    arm.add(blade);
    rotor.add(arm);
    blades.push(blade);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 10), metal);
  rotor.add(hub);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(ROTOR_RADIUS, 40),
    new THREE.MeshBasicMaterial({ color: 0x2b3236, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  disc.rotation.x = -Math.PI / 2;
  rotor.add(disc);
  heli.add(rotor);

  // Tail rotor on the fin: two short blades and a small blur disc.
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.14, 1.0, 6.65);
  const tailBlades = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, 0.12), bladeMat);
  tailRotor.add(tailBlades);
  const tailDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 20),
    new THREE.MeshBasicMaterial({ color: 0x2b3236, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  tailDisc.rotation.y = Math.PI / 2;
  tailRotor.add(tailDisc);
  heli.add(tailRotor);

  // Nothing that spins or hangs out of the cabin counts as airframe when the
  // skids are measured: the rotor disc is ten metres across.
  for (const group of [rotor, tailRotor]) group.traverse((node) => { node.userData.noBounds = true; });

  // Landing light under the nose, driven by the same switch as the others.
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
  lamp.position.set(0, -0.95, -1.55);
  heli.add(lamp);

  // Cockpit: instrument panel and cyclic, seen from the bubble view.
  const cockpit = new THREE.Group();
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.3), dark);
  dash.position.set(0, -0.12, -1.45);
  cockpit.add(dash);
  const glare = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.4), dark);
  glare.position.set(0, -0.02, -1.42);
  cockpit.add(glare);
  const cyclic = new THREE.Group();
  cyclic.position.set(0, -0.15, -0.55);
  const cyclicStick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.6, 8), dark);
  cyclicStick.position.y = 0.3;
  cyclic.add(cyclicStick);
  cockpit.add(cyclic);
  // A tilted instrument face on the dash with five live, backlit dials: airspeed,
  // altitude, rotor speed, torque and vertical speed (the same Gauge as the airplanes').
  const instruments = new InstrumentPanel();
  const face = new THREE.Group();
  face.position.set(0, 0.3, -1.25);
  face.rotation.x = -0.35;
  const faceBase = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.2, 0.03), dark);
  faceBase.position.z = -0.02;
  face.add(faceBase);
  [["AIRSPEED", -0.38], ["ALT", -0.19], ["ROTOR", 0], ["TORQUE", 0.19], ["VSI", 0.38]].forEach(([kind, x]) => {
    const gauge = instruments.add(kind, 128);
    const bezel = new THREE.Mesh(new THREE.CircleGeometry(0.088, 20), new THREE.MeshBasicMaterial({ color: 0x2a2f31 }));
    bezel.position.set(x, 0, 0.0);
    face.add(bezel);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.078, 24), gauge.material);
    dial.position.set(x, 0, 0.002);
    face.add(dial);
  });
  cockpit.add(face);
  heli.userData.instruments = instruments;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.6), dark);
  seat.position.set(0, -0.28, 0.15);
  cockpit.add(seat);
  heli.add(cockpit);

  heli.userData.controls = {
    rotor, blades, disc, tailRotor, tailBlades, tailDisc, cyclic, lamp,
    rotorPhase: 0,
  };
  heli.userData.cockpitInterior = cockpit;
  heli.userData.cockpitEye = new THREE.Vector3(0, 0.42, -0.55);
  heli.userData.cockpitLook = new THREE.Vector3(0, 0.3, -9);
  heli.userData.helicopter = true;
  // Skid ends and the tail, where the machine actually touches things.
  heli.userData.fixedContactPoints = [
    new THREE.Vector3(0, SKID_Y - 0.05, 0),
    new THREE.Vector3(-0.98, SKID_Y - 0.05, -1.7),
    new THREE.Vector3(0.98, SKID_Y - 0.05, -1.7),
    new THREE.Vector3(-0.98, SKID_Y - 0.05, 1.5),
    new THREE.Vector3(0.98, SKID_Y - 0.05, 1.5),
    new THREE.Vector3(0, 0.3, 6.6),
  ];

  heli.traverse((node) => {
    if (node.isMesh && node.material !== glass && !node.material.transparent) node.castShadow = true;
  });
  heli.scale.setScalar(scale);
  return heli;
}

/**
 * Spins the rotors. `rate` is the rotor's speed as a fraction of flight speed
 * (0 stopped, 1 full); the blades blur into a disc as it rises.
 */
export function spinRotors(controls, dt, rate) {
  if (!controls?.rotor) return;
  const radiansPerSecond = rate * 38;
  controls.rotorPhase = (controls.rotorPhase + radiansPerSecond * dt) % (Math.PI * 2);
  controls.rotor.rotation.y = controls.rotorPhase;
  controls.tailRotor.rotation.x = controls.rotorPhase * 3.4;
  // Slow blades read as blades; fast ones as a faint disc.
  const blur = THREE.MathUtils.smoothstep(rate, 0.15, 0.7);
  controls.blades[0].material.opacity = 1 - 0.8 * blur;
  controls.disc.material.opacity = 0.2 * blur;
  controls.tailDisc.material.opacity = 0.22 * blur;
  controls.tailBlades.visible = blur < 0.9;
}
