import * as THREE from "three";
import { CanopyDrops } from "./canopy.js";
import { AirfieldGround, AirportScenery, loadAirports } from "./airports.js";
import { asset } from "./asset.js";
import { LIGHT_PRESETS, LandingLight, NightLights, applyLightPreset, skyUniforms } from "./daylight.js";
import { classifyImpact, CrashEffects, CrashSequence, OUTCOME, LANDING_LENIENCY } from "./crash.js";
import { buildC172Model } from "./c172.js";
import { makeFlightData } from "./instruments.js";
import { HeadUpDisplay } from "./hud.js";
import { preloadC172, c172Source, buildC172FromModel } from "./c172-glb.js";
import { LANDMARKS, LandmarkCallouts, landmarkToWorld } from "./landmarks.js";
import { enableModelInspector } from "./model-inspector.js";
import { FlightSchool, LESSONS, formatLessonTime, loadProgress, againstRunway, GLIDEPATH, FEET_PER_METRE } from "./school.js";
import { buildGliderModel, TowTug } from "./glider.js";
import { buildHelicopterModel, spinRotors } from "./helicopter.js";
import { Helipads } from "./helipads.js";
import { Life } from "./life.js";
import { BayScenery } from "./bay-scenery.js";
import { NewYorkScenery } from "./new-york-scenery.js";
import { GroundDetail } from "./ground-detail.js";
import { Trees } from "./trees.js";
import { Roads } from "./roads.js";
import { Rivers } from "./rivers.js";
import { AIR_GLSL, AirFog, CLOUD_SHADE_GLSL, CLOUD_SHADE_UNIFORMS, installAtmosphere } from "./atmosphere.js";

installAtmosphere();
import { Buildings } from "./buildings.js";
import { Solids } from "./solids.js";
import { Traffic } from "./traffic.js";
import { CityGlow } from "./city-glow.js";
import { Wingman } from "./wingman.js";
import { PerfOverlay, perfRequested } from "./perf.js";
import { QualityManager } from "./quality.js";
import { FrameLog, buildReport, copyText } from "./report.js";
import { FlightRecorder, Ghost, GhostFlight, decodeFlight, displayName, encodeFlight, cleanName } from "./ghost.js";
import { SHARE_TOP, addRuns, boardRuns, byTime, decodeCrew, encodeCrew } from "./crew.js";
import { LiftField, SoaringVisuals } from "./soaring.js";
import { Weather, WEATHER, weatherById } from "./weather.js";
import { Career, RANKS, STREAK_MILESTONES } from "./career.js";
import { dailyMission, dateKey } from "./daily.js";
import { MISSIONS, MissionRunner, describeTourStops, loadMissionProgress, starText } from "./missions.js";
import { buildTbm930Model } from "./tbm930.js";
import { preloadTbm930, tbm930Source, buildTbm930FromModel } from "./tbm930-glb.js";
import { buildF35Model } from "./f35.js";
import { preloadF35, f35Source, buildF35FromModel } from "./f35-glb.js";
import { buildA380Model } from "./a380.js";
import { FlightSound, OPTION_CHOICES } from "./sound.js";
import { VoiceCues } from "./voice.js";
import { preloadA380, a380Source, buildA380FromModel } from "./a380-glb.js";
import "./styles.css";

const AIRCRAFT = {
  c172: {
    name: "Cessna 172",
    code: "C172",
    type: "Piston trainer",
    cruise: 122,
    takeoff: 55,
    maxSpeed: 165,
    power: 18,
    lift: 0.0058,
    color: 0xf3eee2,
    accent: 0xd86627,
    scale: 1,
    modelScale: 0.1,
    chaseDistance: 1.28,
    chaseHeight: 0.33,
    cockpitOffset: 0.22,
    steerRadius: 1.2,
    flapTravel: 6,
    // Fixed gear, so its drag is already in the clean figure. No
    // speedbrake either — the technique is a forward slip.
    gearDrag: 0,
    flapDrag: 0.5,
    airbrakeDrag: 0.3,
    brakingG: 0.3,
    fuelCapacity: 53,
    fuelUnit: "US gal",
    fuelKind: "100LL avgas",
    fuelCapacityLabel: "usable",
    fuelPrecision: 0,
    cruiseFuelBurn: 9.5,
    idleFuelBurn: 1.1,
    maxFuelBurn: 12.5,
    fuelBurnCurve: 0.9,
  },
  tbm: {
    name: "Daher TBM 930",
    code: "TBM",
    type: "Turboprop",
    cruise: 330,
    takeoff: 75,
    maxSpeed: 360,
    power: 36,
    lift: 0.0046,
    color: 0xe8e9e3,
    accent: 0x173b55,
    scale: 1.2,
    // The downloaded model is in metres, like the C172's. The built stand-in
    // is drawn in its own units and needs its own factor to come out the same
    // 12.8 m across.
    modelScale: 0.1,
    builtModelScale: 0.18,
    chaseDistance: 1.9,
    chaseHeight: 0.6,
    cockpitOffset: 0.25,
    steerRadius: 1.3,
    flapTravel: 7,
    gearTravel: 7,
    gearDrag: 0.45,
    flapDrag: 0.55,
    airbrakeDrag: 0.35,
    brakingG: 0.32,
    fuelCapacity: 291,
    fuelUnit: "US gal",
    fuelKind: "Jet A",
    fuelCapacityLabel: "usable",
    fuelPrecision: 0,
    cruiseFuelBurn: 60,
    idleFuelBurn: 18,
    maxFuelBurn: 72,
    fuelBurnCurve: 1.1,
  },
  a5: {
    name: "Icon A5",
    code: "A5",
    type: "Amphibious sport",
    cruise: 95,
    takeoff: 48,
    maxSpeed: 120,
    power: 15,
    lift: 0.0065,
    color: 0xf0eee5,
    accent: 0xc75e29,
    scale: 0.85,
    modelScale: 0.22,
    chaseDistance: 2,
    chaseHeight: 0.8,
    cockpitOffset: 0.2,
    steerRadius: 1.2,
    flapTravel: 6,
    gearDrag: 0.3,
    flapDrag: 0.5,
    airbrakeDrag: 0.3,
    brakingG: 0.3,
    fuelCapacity: 20,
    fuelUnit: "US gal",
    fuelKind: "Mogas / avgas",
    fuelCapacityLabel: "usable",
    fuelPrecision: 1,
    cruiseFuelBurn: 4.5,
    idleFuelBurn: 0.6,
    maxFuelBurn: 5.4,
    fuelBurnCurve: 0.9,
  },
  a380: {
    name: "Airbus A380",
    code: "A380",
    type: "Wide-body jet",
    cruise: 488,
    takeoff: 150,
    maxSpeed: 550,
    power: 62,
    lift: 0.0029,
    color: 0xe9eced,
    accent: 0x164a70,
    scale: 3.2,
    modelScale: 0.1,
    chaseDistance: 17,
    chaseHeight: 4.6,
    cockpitOffset: 1.8,
    steerRadius: 5.2,
    flapTravel: 18,
    gearTravel: 14,
    // Twenty-two wheels in the breeze, very large flaps, and spoiler
    // panels across most of the upper wing.
    gearDrag: 0.6,
    flapDrag: 0.75,
    airbrakeDrag: 1.1,
    brakingG: 0.35,
    loadLimit: 2.5,
    controlRate: 0.34,
    // Forty-six degrees. Airliner autopilots hold 25-30°, but hand-flown the
    // limit is structural, and 46° pulls only 1.4 g against a 2.5 g airframe.
    maxBank: 0.8,
    maxPitch: 0.24,
    // Seventy-two metres of fuselage behind the main gear: rotate too far and
    // the tail skid finds the runway first.
    groundPitch: 0.14,
    fuelCapacity: 320000,
    fuelUnit: "L",
    fuelKind: "Jet A",
    fuelCapacityLabel: "maximum",
    fuelPrecision: 0,
    cruiseFuelBurn: 15000,
    idleFuelBurn: 2500,
    maxFuelBurn: 22000,
    fuelBurnCurve: 1.2,
  },
  f35: {
    name: "Lockheed Martin F-35A",
    code: "F-35",
    type: "Stealth fighter",
    // Mach 1.6 at altitude; approach and rotation both sit near 150 kt.
    cruise: 470,
    takeoff: 150,
    maxSpeed: 1000,
    power: 71,
    lift: 0.0031,
    color: 0x5b636c,
    accent: 0x2f353b,
    scale: 1.6,
    modelScale: 0.1,
    chaseDistance: 2.4,
    chaseHeight: 0.62,
    cockpitOffset: 0.45,
    steerRadius: 2.0,
    flapTravel: 5,
    gearTravel: 6,
    // No dedicated airbrake panel: the flaperons and rudders deflect
    // together to do the job.
    gearDrag: 0.5,
    flapDrag: 0.55,
    airbrakeDrag: 0.9,
    brakingG: 0.36,
    // Nine g, and a roll rate to match: this is the only aircraft here that
    // can be rolled through 360 degrees in about a second and a half.
    loadLimit: 9,
    controlRate: 1.7,
    // 77 degrees of bank is about four and a half g, which is the sustained
    // turn this aircraft is actually flown at.
    maxBank: 1.35,
    maxPitch: 0.52,
    // About eleven degrees, which is where the tail would touch.
    groundPitch: 0.19,
    fuelCapacity: 18498,
    fuelUnit: "lb",
    fuelKind: "JP-8",
    fuelCapacityLabel: "internal",
    fuelPrecision: 0,
    cruiseFuelBurn: 7400,
    idleFuelBurn: 1200,
    maxFuelBurn: 30000,
    fuelBurnCurve: 2.4,
  },
  glider: {
    name: "Sailplane",
    code: "GLIDER",
    type: "Glider",
    glider: true,
    // No engine: `cruise` is the speed the stick trims to (best glide, about
    // 30:1), `takeoff` the stall, and `power` only sets the size of the drag
    // so the glide comes out right.
    cruise: 55,
    takeoff: 34,
    maxSpeed: 135,
    power: 11.4,
    lift: 0.0068,
    color: 0xf6f4ec,
    accent: 0xd86627,
    scale: 1,
    modelScale: 0.1,
    chaseDistance: 1.7,
    chaseHeight: 0.42,
    cockpitOffset: 0.2,
    steerRadius: 1.2,
    flapTravel: 6,
    // One wheel that does not retract, and big paddles on the upper wing.
    fixedGear: true,
    gearDrag: 0,
    flapDrag: 0.3,
    airbrakeDrag: 4,
    brakingG: 0.25,
    loadLimit: 5,
    controlRate: 0.5,
    maxBank: 0.85,
    maxPitch: 0.3,
    fuelCapacity: 0,
    fuelUnit: "L",
    fuelKind: "No engine",
    fuelCapacityLabel: "",
    fuelPrecision: 0,
    cruiseFuelBurn: 1,
    idleFuelBurn: 0,
    maxFuelBurn: 0,
    fuelBurnCurve: 1,
  },
  heli: {
    name: "Utility Helicopter",
    code: "HELI",
    type: "Light helicopter",
    helicopter: true,
    // `cruise` is the fastest the cyclic asks for; `takeoff` is only used as
    // the speed below which the sound and HUD call it a hover.
    cruise: 100,
    takeoff: 20,
    maxSpeed: 120,
    power: 10,
    lift: 0.005,
    color: 0xe9eef0,
    accent: 0xd9482b,
    scale: 1,
    modelScale: 0.1,
    chaseDistance: 1.8,
    chaseHeight: 0.55,
    cockpitOffset: 0.2,
    steerRadius: 1.2,
    flapTravel: 6,
    // Skids do not retract.
    fixedGear: true,
    gearDrag: 0,
    flapDrag: 0,
    airbrakeDrag: 0,
    brakingG: 0.4,
    loadLimit: 2.5,
    controlRate: 0.6,
    maxBank: 0.4,
    maxPitch: 0.3,
    fuelCapacity: 400,
    fuelUnit: "L",
    fuelKind: "Jet A-1",
    fuelCapacityLabel: "usable",
    fuelPrecision: 0,
    cruiseFuelBurn: 150,
    idleFuelBurn: 60,
    maxFuelBurn: 230,
    fuelBurnCurve: 1,
  },
};

// --- Flight model constants -------------------------------------------------
// One world unit is ten metres, so 9.81 m/s² is 0.981 units/s².
// Body axes, reused every frame rather than allocated per look-around.
const SKY_RADIUS = 15000;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

const KNOTS_TO_WORLD = 0.0514444;
const GRAVITY_WORLD = 0.981;

const HEAD_FEEL_KEY = "horizon.cockpit.v1";
/** Seat position and the head-motion comfort toggle (off by default), kept on this device only. */
function loadHeadFeel() {
  const fresh = { enabled: false, seatUp: 0, seatFwd: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(HEAD_FEEL_KEY) ?? "{}") ?? {};
    return {
      enabled: saved.enabled === true,
      seatUp: Number.isFinite(saved.seatUp) ? THREE.MathUtils.clamp(saved.seatUp, -0.08, 0.08) : 0,
      seatFwd: Number.isFinite(saved.seatFwd) ? THREE.MathUtils.clamp(saved.seatFwd, -0.1, 0.1) : 0,
    };
  } catch {
    return fresh;
  }
}
// The collective setting at which the rotor just carries the machine's weight.
const HELI_HOVER_COLLECTIVE = 0.58;
const CL_MAX = 1.6;
const CL_PER_RADIAN = 4.5;
const INDUCED_DRAG = 2;
// How far below the flight path the nose may be commanded with the stick held
// fully forward, measured in the lift it gives away: 0.5 means the wing is held
// to half the lift it trims at, 4 means it may unload completely.
//
// Wings level there is no turn to protect and the nose goes where it is pointed.
// Past a few degrees of bank the wing is made to keep half its trimmed lift,
// because a fully unloaded wing has nothing left to curve a turn with — which is
// what used to leave a banked descent flying straight ahead.
const PUSHOVER_UNLOAD_LEVEL = 4;
const PUSHOVER_UNLOAD_BANKED = 0.5;
const PUSHOVER_BANK_RANGE = [0.1, 0.35];
// Reset on approach: speed as a multiple of the stall (rotation) speed, a
// three-degree glidepath, ninety seconds out, and the height the final is
// raised to keep over any terrain beneath it (30 m).
const APPROACH_SPEED_FACTOR = 1.25;
const APPROACH_GLIDEPATH = THREE.MathUtils.degToRad(3);
const APPROACH_SECONDS = 90;
const APPROACH_CLEARANCE = 3;
// Tyres and bearings, as a fraction of g. Enough that an aircraft rolling at
// idle eventually stops instead of coasting down the runway forever.
const ROLLING_RESISTANCE_G = 0.018;
// Ceiling on how fast an aircraft can be yawed round on its wheels, so a
// steering input at speed cannot spin it.
const GROUND_STEER_LIMIT = 0.42;
// How close a contact point has to be to the surface to count as touching it.
// A roof is a landing surface, not a wall, below this speed and sink rate.
const ROOF_BAND = 0.2;
const ROOF_MAX_KT = 20;
const ROOF_MAX_SINK = 3;
const CONTACT_BAND = 0.012;
// Furthest an aircraft already rolling will follow the ground down in a single
// frame — the step at a pavement edge, not a cliff. 2 m.
const ROLL_FOLLOW_DROP = 0.2;
// Extra deceleration on rough ground, as a fraction of g, fading out below
// 15 kt so an aircraft can still be taxied back onto the pavement.
const ROUGH_DRAG_G = 0.3;

const aeroCache = new Map();

function formatFuelAmount(spec, amount) {
  return `${amount.toLocaleString(undefined, {
    minimumFractionDigits: spec.fuelPrecision,
    maximumFractionDigits: spec.fuelPrecision,
  })} ${spec.fuelUnit}`;
}

function formatEndurance(hours) {
  const totalMinutes = Math.max(0, Math.round(hours * 12) * 5);
  const wholeHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!wholeHours) return `${minutes} min`;
  return minutes ? `${wholeHours} h ${minutes} min` : `${wholeHours} h`;
}

/**
 * Derives a point-mass aerodynamic model from the numbers already quoted for
 * each aircraft, so the handling stays tied to the published figures.
 *
 * The lift constant is set from the stall speed: at the takeoff speed with the
 * wing at maximum lift the aircraft can just hold itself up. Drag is set from
 * the top speed: at full throttle in level flight, thrust and drag balance
 * there. Everything else follows.
 */
function aeroModel(spec) {
  let model = aeroCache.get(spec.code);
  if (model) return model;
  const stall = spec.takeoff * KNOTS_TO_WORLD;
  const cruise = spec.cruise * KNOTS_TO_WORLD;
  const top = spec.maxSpeed * KNOTS_TO_WORLD;
  const liftK = GRAVITY_WORLD / (stall * stall * CL_MAX);
  const thrustMax = spec.power * 0.012;
  model = {
    liftK,
    // Lift coefficient with the nose on the flight path, set so that cruising
    // speed needs roughly no back pressure.
    clTrim: THREE.MathUtils.clamp(GRAVITY_WORLD / (liftK * cruise * cruise), 0.1, 0.8),
    dragK: thrustMax / (top * top),
    thrustMax,
    loadLimit: spec.loadLimit ?? 3.6,
  };
  aeroCache.set(spec.code, model);
  return model;
}

// The elevation model carries no bathymetry — open water is recorded as exactly
// zero or as a nodata fill — so the sea bed is drawn as a shallow grade just far
// enough under the water plane to stay hidden. Dropping it onto a deep flat
// skirt instead makes every coastal sample a two-hundred-metre cliff, and at one
// sample per 140 m those cliffs are the stepped rectangular walls that show up
// where the draped photograph meets the rendered ocean.
const SEABED_DEPTH = 0.45;
// The surveyed elevation at which the grid is taken to be dry. A metre of
// margin keeps hydro-flattened river mouths and reef flats out of the land
// mask that the shore distance and the shore apron are both built from.
const WATERLINE_METRES = 1;

// Sea level as far as anything resting on the surface is concerned: the height
// the aircraft floats at over open water, and the height the sea bed is held at
// once it comes within reach of the shore.
const WATER_SURFACE = -0.06;
// Sea bed within reach of the shore is held at that level instead of following
// the grade down. Where the elevation grid and the photograph disagree about
// the exact shoreline — and at one sample per 140 m against one pixel per 18 m
// they disagree along the whole coast — the water plane would otherwise slice
// through the mesh a cell early and bite rectangular notches out of the
// photographed beach. Carrying the ground out past the survey's coastline moves
// the visible waterline onto the photograph's alpha edge, which is eight times
// finer. The apron itself is never seen: it only ever carries photographed sea,
// which `shadeShoreline` dissolves.
//
// Two samples of slack cover the disagreement without bridging the narrowest
// water the grid still resolves.
const SHORE_APRON_SAMPLES = 2;

/**
 * Wind waves and the light off them, shared by the ocean and by lakes shaded
 * into the ground. Positions are world units (ten metres each).
 *
 * The surface is a spectrum of 24 wave trains, each at its deep-water speed.
 * Waves too fine for a pixel to resolve are not drawn; their slope is handed to
 * the sun glint as roughness instead, which is what stretches the glint into a
 * long glitter path toward the horizon rather than letting far water shimmer.
 */
const WATER_GLSL = /* glsl */ `
  uniform float waveLayers;
  float waveHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float waveNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(waveHash(i), waveHash(i + vec2(1.0, 0.0)), u.x),
      mix(waveHash(i + vec2(0.0, 1.0)), waveHash(i + vec2(1.0, 1.0)), u.x),
      u.y);
  }

  // Gusts: broad patches where the wind is stronger roughen the chop, the
  // darker cat's paws you see drifting across water from the air: a few hundred
  // metres across, inside broader swathes of stronger and lighter wind.
  float waveGust(vec2 p, vec2 wind, float time) {
    vec2 drift = wind * time * 0.015;
    float broad = waveNoise(p * 0.0012 - drift);
    float paws = waveNoise(p * 0.02 + vec2(broad * 3.0) - drift * 4.0);
    return 0.45 + 1.1 * mix(broad, paws * paws * 1.6, 0.5);
  }

  // Filtered surface normal. \`longest\` is the first wavelength and \`scale\` the
  // sea state; \`variance\` returns the slope of everything too fine to draw and
  // \`crest\` the height of the metre-to-ten-metre chop, for whitecaps.
  vec3 waveNormal(vec2 p, float time, vec2 wind, float longest, float scale,
      float gust, out float variance, out float crest) {
    // How much water this pixel covers. A wave is only drawn while it spans
    // several pixels; below that it aliases.
    float footprint = max(length(dFdx(p)), length(dFdy(p)));
    // A noise term warps the longer waves so they do not read as a regular
    // corduroy stretching to the horizon.
    float wander = waveNoise(p * 0.006) * 4.0 + waveNoise(p * 0.023) * 2.0;
    vec2 slope = vec2(0.0);
    float crestSum = 0.0;
    float crestCount = 0.0;
    float wavelength = longest;
    variance = 0.0;
    for (int i = 0; i < 24; i++) {
      float fi = float(i);
      if (fi >= waveLayers) break;
      // A wave too fine for the pixel to resolve only adds roughness to the
      // glint; skip its trigonometry (most of a distant sea).
      float resolved = smoothstep(3.0 * footprint, 10.0 * footprint, wavelength);
      float base = 0.1 * scale * mix(0.25, 1.0, smoothstep(0.0, 8.0, fi));
      float gusting = smoothstep(4.0, 12.0, fi);
      if (resolved <= 0.0) {
        float skipped = base * mix(1.0, gust, gusting * 0.25);
        variance += 0.108 * skipped * skipped;
        if (wavelength < 3.0 && wavelength > 0.3) {
          crestSum += 0.26;
          crestCount += 1.0;
        }
        wavelength *= 0.8;
        continue;
      }
      // Directions fan out up to about 70° either side of the wind, more widely
      // for short waves. Golden-ratio steps keep neighbouring layers from lining
      // up into a single visible grain.
      float angle = (fract(fi * 0.6180339 + 0.37) - 0.5) * (1.6 + fi * 0.04);
      vec2 dir = vec2(
        wind.x * cos(angle) - wind.y * sin(angle),
        wind.x * sin(angle) + wind.y * cos(angle));
      float k = 6.2831853 / wavelength;
      // Deep-water dispersion, ω = √(gk), with k in metres: long waves outrun
      // the chop riding on them.
      float omega = sqrt(9.81 * k * 0.1);
      // The longest waves are gentle, and from altitude any steeper reads as a
      // regular corduroy. The chop follows the gusts; the long waves do not.
      float steepness = base * mix(1.0, gust, gusting);
      float phase = dot(p, dir) * k - omega * time + fi * 1.7 + wander * (0.3 + fi * 0.05);
      // exp(sin − 1) sharpens the crests and flattens the troughs, the shape of
      // a real wind sea rather than a pure sine.
      float shape = exp(sin(phase) - 1.0);
      // Real waves travel in groups that build and die away over a dozen
      // wavelengths. Without that, the few long trains drawn from altitude are
      // each one perfect wave across the whole sea, and they print the same
      // hammered texture everywhere. The short chop is already broken up by
      // the gusts, and skipping it keeps the cost down.
      if (i < 12) {
        // A group is about five wavelengths long and moves at half the wave
        // speed, as deep-water groups do.
        float groupScale = k * 0.03;
        vec2 group = p * groupScale + vec2(fi * 7.31, fi * 3.17)
          - dir * time * omega * 0.5 / k * groupScale;
        float envelope = waveNoise(group);
        steepness *= 0.15 + 1.7 * envelope * envelope;
      }
      slope += dir * shape * cos(phase) * steepness * resolved;
      // The glint's roughness takes the average sea, not each group and gust
      // at full strength. The glint's brightness swings with roughness, so
      // patchy roughness prints the glitter as white blotches rather than the
      // one smooth path real glitter makes. The gusts keep a light touch.
      // 0.108 is the mean of (cos·e^(sin−1))² over a cycle.
      float averaged = base * mix(1.0, gust, gusting * 0.25);
      variance += 0.108 * averaged * averaged * (1.0 - resolved);
      if (wavelength < 3.0 && wavelength > 0.3) {
        crestSum += mix(0.26, shape, resolved);
        crestCount += 1.0;
      }
      wavelength *= 0.8;
    }
    crest = crestSum / max(crestCount, 1.0);
    // Ripples finer than the last layer are never drawn, and carry a good share
    // of the slope, so the glint always has some width.
    variance += 0.012 * mix(1.0, gust, 0.25) * scale * scale;
    return normalize(vec3(-slope.x, 1.0, -slope.y));
  }

  // Light leaving the surface: the water's own colour, the sky it reflects and
  // the sun glint. Grazing angles reflect sky, steep angles show the water
  // (Schlick, water's 2% at normal incidence), and the reflected ray reads the
  // same gradient the sky dome draws. The constant term stands in for skylight
  // scattered back out of the water, which keeps deep water from crushing to
  // black overhead. The glint is a Beckmann microfacet lobe: close in the
  // roughness is only the ripples, so it breaks into sparkles on each drawn
  // wave; far out the unresolved waves widen it into one path.
  vec3 waterLight(vec3 water, vec3 N, vec3 V, float roughness, vec3 skyTop,
      vec3 skyBottom, vec3 sun, float sunIntensity) {
    float NoV = max(dot(N, V), 0.0);
    // Unresolved facets tilt toward the viewer on average, so rough water
    // mirrors less of the bright horizon and more of the sky above it. This
    // is what makes gusts read as darker patches on a calm lake.
    float spread = sqrt(roughness);
    float fresnel = 0.02 + 0.98 * pow(1.0 - min(NoV + spread * 0.35, 1.0), 5.0);
    vec3 R = reflect(-V, N);
    float skyHeight = clamp(R.y + spread * 0.6, 0.0, 1.0) * 0.5 + 0.5;
    vec3 sky = mix(skyBottom, skyTop, smoothstep(0.15, 0.82, skyHeight));
    vec3 color = mix(water, sky, fresnel) + skyTop * 0.035;

    vec3 H = normalize(sun + V);
    float NoH = max(dot(N, H), 1e-3);
    float NoH2 = NoH * NoH;
    float beckmann = exp((NoH2 - 1.0) / (NoH2 * roughness))
      / (3.14159 * roughness * NoH2 * NoH2);
    float glintFresnel = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float glint = beckmann * glintFresnel / (4.0 * max(NoV, 0.08)) * step(0.0, dot(N, sun));
    // Soft-clamped: linear while the glitter is faint, easing toward a ceiling
    // so the sun's path stays bright without burning out to flat white.
    float g = glint * sunIntensity;
    g = g / (1.0 + g / 14.0);
    return color + g * vec3(1.0, 0.97, 0.9);
  }
`;

/** Cloud shadow strength and coverage (lower is more) by weather. */
const CLOUD_SHADOWS = {
  clear: { strength: 0.45, cover: 0.76 },
  scattered: { strength: 0.7, cover: 0.58 },
  overcast: { strength: 0.25, cover: 0.4 },
  windy: { strength: 0.65, cover: 0.6 },
  storm: { strength: 0.25, cover: 0.36 },
  fog: { strength: 0.2, cover: 0.5 },
};

/** How much high cirrus each weather leaves in the sky. */
const CIRRUS = { clear: 1, scattered: 0.6, overcast: 0.15, windy: 0.8, storm: 0, fog: 0.3 };

/** Haze density by area: humid trade-wind air, dry desert air, clean alpine air, coastal marine air. */
const AIR_CHARACTER = { hawaii: 1.5, moab: 0.7, "grand-canyon": 0.7, tahoe: 0.8, rainier: 0.8, "grand-teton": 0.8, "sf-bay": 1.3, "new-york": 1.2 };

/** How much the weather builds the sea on top of the area's own wind. */
const SEA_STATE = { clear: 1, scattered: 1.05, overcast: 1.15, windy: 1.5, storm: 2, fog: 0.9 };
/** Lakes sit calmer than open water: little fetch, so little sea. */
const LAKE_CALM = 0.5;

/**
 * Downwind direction and sea-state scale from an area's conditions line, so
 * the water agrees with the wind the briefing reports. Tuned so Hawaiʻi's
 * six-knot trades are a scale of one.
 */
function surfaceWind(region) {
  const [, fromDeg = 0, knots = 6] =
    region?.conditions?.match(/Wind (\d+)° \/ (\d+) kt/)?.map(Number) ?? [];
  // Waves run away from where the wind comes from. North is −z, east is +x.
  const toward = THREE.MathUtils.degToRad(fromDeg + 180);
  return {
    direction: new THREE.Vector2(Math.sin(toward), -Math.cos(toward)),
    scale: THREE.MathUtils.clamp(0.7 + knots * 0.05, 0.6, 1.4),
  };
}

/** Drawn height in world units for a surveyed elevation in metres. */
function drawnSurface(metres, verticalScale) {
  const above = metres - WATERLINE_METRES;
  if (above > 0) return above * verticalScale;
  return -SEABED_DEPTH + above * verticalScale * 0.25;
}

/**
 * Drops the triangles of a coarse far-terrain grid that a finer mesh already
 * covers, so the two are not both drawn over the same ground.
 *
 * The test is per triangle and requires every corner to be inside, which leaves
 * the kept ring overlapping the fine mesh by up to one coarse cell. That is
 * deliberate: trimming flush instead would leave a half-kilometre crack of open
 * sky between the two, and an overlap is settled by a polygon offset.
 */
function openTerrainHole(geometry, centreX, centreZ, covered) {
  const position = geometry.attributes.position;
  const index = geometry.getIndex();
  const inside = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) + centreX;
    const z = position.getZ(i) + centreZ;
    inside[i] = covered.some(({ bounds }) =>
      x > bounds[0] && x < bounds[2] && z > bounds[1] && z < bounds[3]) ? 1 : 0;
  }
  const kept = [];
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t);
    const b = index.getX(t + 1);
    const c = index.getX(t + 2);
    if (inside[a] && inside[b] && inside[c]) continue;
    kept.push(a, b, c);
  }
  geometry.setIndex(kept);
}

/**
 * Drawn height of one specific terrain grid at a world point, or null if the
 * point is outside it. Used to settle the two grids against each other at their
 * shared boundary, where each has its own idea of the ground.
 */
function drawnHeightIn(terrain, x, z) {
  const { metadata, heights, bounds } = terrain;
  const [samplesX, samplesY] = metadata.samples;
  if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3]) return null;
  const sampleX = ((x - bounds[0]) / (bounds[2] - bounds[0])) * (samplesX - 1);
  const sampleY = ((z - bounds[1]) / (bounds[3] - bounds[1])) * (samplesY - 1);
  const x0 = Math.floor(sampleX);
  const y0 = Math.floor(sampleY);
  const x1 = Math.min(samplesX - 1, x0 + 1);
  const y1 = Math.min(samplesY - 1, y0 + 1);
  const tx = sampleX - x0;
  const ty = sampleY - y0;
  const at = (column, row) => drawnSurface(heights[row * samplesX + column], metadata.verticalScale);
  const north = THREE.MathUtils.lerp(at(x0, y0), at(x1, y0), tx);
  const south = THREE.MathUtils.lerp(at(x0, y1), at(x1, y1), tx);
  return THREE.MathUtils.lerp(north, south, ty);
}

/** Flags every grid sample lying within `reach` samples of dry land. */
function nearShoreMask(heights, samplesX, samplesY, reach) {
  const mask = new Uint8Array(samplesX * samplesY);
  for (let y = 0; y < samplesY; y += 1) {
    for (let x = 0; x < samplesX; x += 1) {
      if (heights[y * samplesX + x] <= WATERLINE_METRES) continue;
      const y0 = Math.max(0, y - reach);
      const y1 = Math.min(samplesY - 1, y + reach);
      const x0 = Math.max(0, x - reach);
      const x1 = Math.min(samplesX - 1, x + reach);
      for (let ny = y0; ny <= y1; ny += 1) mask.fill(1, ny * samplesX + x0, ny * samplesX + x1 + 1);
    }
  }
  return mask;
}

const TERRAIN_SOURCES = [
  { id: "oahu", metadata: "/terrain/oahu-terrain.json", heights: "/terrain/oahu-dem.f32" },
  { id: "kauai", metadata: "/terrain/kauai-terrain.json", heights: "/terrain/kauai-dem.f32" },
];

/** [west, north, east, south] in the shared world x/z frame. */
function terrainWorldBounds(metadata) {
  if (metadata.worldBounds) return metadata.worldBounds;
  const [width, depth] = metadata.worldSize;
  return [-width / 2, -depth / 2, width / 2, depth / 2];
}

// Flyable areas. Each one is its own world: the Colorado Plateau is four
// thousand kilometres from Oʻahu, far enough that a shared frame would spend
// the precision a float32 position attribute has to spare, and there is nothing
// to fly between them anyway. So only one area's scenery is resident at a time
// and every area is centred on its own origin.
//
// Areas still listed as `built: false` are here because the roster is part of
// the pitch, and because seeing where the map is going is worth more than
// hiding it until the terrain lands. Adding one means: bake its DEM,
// orthoimagery and airfields with the scripts in `scripts/`, fill in `terrains`,
// `airports`, `airfields` and an `orbit` for the setup camera, and flip `built`.
// Every area here is covered by the same public-domain USGS sources the Hawaiʻi
// pipeline already uses, so none of them need a new data source.
const REGIONS = [
  {
    id: "hawaii",
    name: "Hawaiʻi",
    place: "Oʻahu + Kauaʻi",
    state: "HI",
    built: true,
    // Where the setup camera circles while the menu is open, in world units.
    orbit: { centre: [-180, 80, 260], radius: 4300, height: 2100 },
    terrains: [
      { id: "oahu", metadata: "/terrain/oahu-terrain.json", heights: "/terrain/oahu-dem.f32" },
      { id: "kauai", metadata: "/terrain/kauai-terrain.json", heights: "/terrain/kauai-dem.f32" },
    ],
    airports: "/airports/hawaii-airports.json",
    airfields: [
      { code: "PHNL", locale: "Oʻahu", name: "Daniel K. Inouye International", runway: "08L" },
      { code: "PHJR", locale: "Oʻahu", name: "Kalaeloa Airport", runway: "04R" },
      { code: "PHDH", locale: "Oʻahu", name: "Dillingham Airfield", runway: "08" },
      { code: "PHLI", locale: "Kauaʻi", name: "Līhuʻe Airport", runway: "03" },
      { code: "PHPA", locale: "Kauaʻi", name: "Port Allen Airport", runway: "09" },
    ],
    // An ocean, which brings the water shader, the shore-distance field and the
    // shore apron with it.
    sea: true,
    air: { top: 0x4da8d5, bottom: 0xa9d3df, fog: 0xa9d3df, density: 0.00016 },
    map: { surround: "#5ba1b8" },
    time: "08:40 HST",
    visibility: "12 km visibility",
    conditions: "Clear · 26°C · Wind 078° / 6 kt",
    heading: "Honolulu",
    blurb: "Climb east over Waikīkī, turn around Diamond Head, and follow the windward coast.",
    // Air start from the first departure begins here instead, on the area's
    // hero line with the landmark in frame (degrees true, feet above sea level).
    // Each pose was checked against the baked elevation model for at least
    // 1,000 ft of clearance at the start and for several kilometres ahead.
    scenic: { lat: 21.266, lon: -157.848, altitudeFt: 1500, heading: 103, place: "Diamond Head", line: "Off Waikīkī with Diamond Head ahead" },
  },
  {
    id: "grand-canyon",
    name: "Grand Canyon",
    place: "Colorado Plateau",
    state: "AZ",
    built: true,
    orbit: { centre: [210, 160, -900], radius: 3600, height: 1350 },
    // Detail first: `sampleTerrain` takes the first mesh whose bounds contain
    // the point, and the flight model has to land on the fine one.
    terrains: [
      {
        id: "grand-canyon",
        metadata: "/terrain/grand-canyon-terrain.json",
        heights: "/terrain/grand-canyon-dem.f32",
      },
      {
        id: "grand-canyon-far",
        metadata: "/terrain/grand-canyon-far-terrain.json",
        heights: "/terrain/grand-canyon-far-dem.f32",
        far: true,
      },
    ],
    airports: "/airports/grand-canyon-airports.json",
    airfields: [
      { code: "KGCN", locale: "Tusayan", name: "Grand Canyon National Park Airport", runway: "03" },
    ],
    sea: false,
    // With no coast to end on, the survey needs the far mesh above to reach the
    // horizon. Any inland area added later needs one too.
    // Desert air is far clearer than the trade-wind haze over Hawaiʻi, and the
    // horizon takes its colour from dust rather than sea spray.
    air: { top: 0x3d7cc4, bottom: 0xd9c8a8, fog: 0xd2c0a2, density: 0.00014 },
    // Cumulus base is tuned for a sea-level island. The plateau alone is two
    // kilometres up, so the whole field is lifted to sit over the rim rather
    // than inside the canyon.
    cloudBase: 260,
    // Canyon floor through red rock to a pale rim.
    map: {
      surround: "#8d7f66",
      ramp: [[96, 84, 72], [148, 92, 66], [176, 124, 86], [186, 168, 128], [198, 196, 176]],
    },
    time: "09:20 MST",
    visibility: "Unlimited",
    conditions: "Clear · 21°C · Wind 210° / 8 kt",
    heading: "Grand Canyon",
    blurb: "Depart Tusayan, cross the rim four minutes out, and follow the gorge west past Hermit Creek.",
    scenic: { lat: 35.985, lon: -111.975, altitudeFt: 8500, heading: 320, place: "Grandview Point", line: "Over the South Rim with the gorge opening ahead" },
  },
  {
    id: "grand-teton",
    name: "Grand Teton",
    place: "Jackson Hole",
    state: "WY",
    built: true,
    orbit: { centre: [-150, 250, -100], radius: 2400, height: 1850 },
    terrains: [
      {
        id: "grand-teton",
        metadata: "/terrain/grand-teton-terrain.json",
        heights: "/terrain/grand-teton-dem.f32",
      },
      {
        id: "grand-teton-far",
        metadata: "/terrain/grand-teton-far-terrain.json",
        heights: "/terrain/grand-teton-far-dem.f32",
        far: true,
      },
    ],
    airports: "/airports/grand-teton-airports.json",
    airfields: [
      { code: "KJAC", locale: "Jackson Hole", name: "Jackson Hole Airport", runway: "01" },
      { code: "KDIJ", locale: "Teton Valley", name: "Driggs-Reed Memorial Airport", runway: "04" },
    ],
    sea: false,
    // The Wyoming/Idaho line, which the box crosses eight kilometres in from
    // its western edge. Idaho is the darker of the two here — the opposite sign
    // to Tahoe's, which is why the step is measured rather than assumed.
    seam: { worldX: -2011, feather: 60 },
    // Jackson Lake, the reservoir filling the north end of the valley. Taken
    // from the survey, not the map: 3DEP reports a dead-flat 2055.5 m over
    // seventy-six square kilometres, eight and a half metres below full pool,
    // because the reservoir was drawn down when it was flown.
    waterLevelM: 2055.5,
    // Thin mountain air, and the range is high enough that the sky reads darker
    // than anywhere else on the roster.
    air: { top: 0x2a63ae, bottom: 0xc6d6de, fog: 0xc0d0dc, density: 0.00012 },
    // The valley floor alone is two kilometres up and the summits another two
    // above that.
    cloudBase: 340,
    // Alpine forest through bare granite to permanent snow.
    map: {
      surround: "#5c6660",
      water: "#33648a",
      ramp: [[78, 98, 82], [96, 120, 88], [146, 146, 122], [190, 188, 180], [238, 240, 244]],
    },
    time: "07:05 MDT",
    visibility: "Unlimited",
    conditions: "Clear · 6°C · Wind 200° / 5 kt",
    heading: "Jackson Hole",
    blurb: "Depart Jackson Hole, run the east face north to Jackson Lake, and cross the pass into Teton Valley.",
    scenic: { lat: 43.62, lon: -110.74, altitudeFt: 9500, heading: 0, place: "Grand Teton", line: "Up the valley with the Grand Teton off the left" },
  },
  {
    id: "tahoe",
    name: "Lake Tahoe",
    place: "Sierra Nevada",
    state: "CA · NV",
    built: true,
    orbit: { centre: [-389, 190, 223], radius: 2800, height: 1700 },
    terrains: [
      { id: "tahoe", metadata: "/terrain/tahoe-terrain.json", heights: "/terrain/tahoe-dem.f32" },
      {
        id: "tahoe-far",
        metadata: "/terrain/tahoe-far-terrain.json",
        heights: "/terrain/tahoe-far-dem.f32",
        far: true,
      },
    ],
    // The California/Nevada line runs straight down the middle of this box, and
    // NAIP is flown per state. Only where it is declared, not how big the step
    // is — `measureSeamOffset` reads that off each mosaic at load.
    seam: { worldX: -148, feather: 60 },
    airports: "/airports/tahoe-airports.json",
    airfields: [
      { code: "KTVL", locale: "South Lake Tahoe", name: "Lake Tahoe Airport", runway: "18" },
      { code: "KTRK", locale: "Truckee", name: "Truckee Tahoe Airport", runway: "11" },
      { code: "KMEV", locale: "Minden", name: "Minden-Tahoe Airport", runway: "16" },
      { code: "KCXP", locale: "Carson City", name: "Carson Airport", runway: "09" },
    ],
    // The lake is a lake, not a sea: it sits at 1,897 m, so the ocean plane and
    // everything hung off it stay switched off and the water is simply the
    // photograph draped on a flat piece of terrain.
    sea: false,
    // The surveyed surface, not the nominal one: 3DEP reports the lake as a
    // dead-flat 1897.89 m across sixty-five thousand samples, and the shading
    // band is only a couple of metres wide.
    waterLevelM: 1897.9,
    // Sierra air at two kilometres is the clearest of the three, and the
    // horizon is blue rather than dusty.
    air: { top: 0x2c6cb4, bottom: 0xc2d4de, fog: 0xbccdda, density: 0.00012 },
    // The lake surface alone is nearly two kilometres up and Freel Peak another
    // one and a half above that.
    cloudBase: 300,
    // Forested valley through granite to snow, and the lake in cobalt.
    map: {
      surround: "#55625c",
      water: "#2f5f80",
      ramp: [[74, 96, 80], [96, 122, 84], [150, 148, 116], [188, 184, 170], [228, 230, 234]],
    },
    time: "06:45 PDT",
    visibility: "Unlimited",
    conditions: "Clear · 9°C · Wind 250° / 7 kt",
    heading: "Lake Tahoe",
    blurb: "Climb out of South Lake Tahoe, cross to Emerald Bay, and follow the west shore north to Truckee.",
    scenic: { lat: 38.97, lon: -120.05, altitudeFt: 9200, heading: 250, place: "Emerald Bay", line: "Across the lake with Emerald Bay ahead" },
  },
  {
    id: "rainier",
    name: "Mount Rainier",
    place: "Cascade Range",
    state: "WA",
    built: true,
    orbit: { centre: [990, 280, -192], radius: 2500, height: 1450 },
    terrains: [
      { id: "rainier", metadata: "/terrain/rainier-terrain.json", heights: "/terrain/rainier-dem.f32" },
      {
        id: "rainier-far",
        metadata: "/terrain/rainier-far-terrain.json",
        heights: "/terrain/rainier-far-dem.f32",
        far: true,
      },
    ],
    airports: "/airports/rainier-airports.json",
    airfields: [
      { code: "KPLU", locale: "Puyallup", name: "Pierce County–Thun Field", runway: "17" },
      { code: "55S", locale: "Packwood", name: "Packwood Airport", runway: "01" },
      { code: "39P", locale: "Morton", name: "Strom Field", runway: "07" },
    ],
    // No seam — the box is wholly inside Washington. No lake either: the largest
    // flat water is Alder Lake at five square kilometres, small enough to read
    // fine photographed.
    sea: false,
    // Marine air rather than desert: hazier than anything else on the roster,
    // and the horizon greys off rather than warming.
    air: { top: 0x3f7fbe, bottom: 0xc3d2d8, fog: 0xbdccd2, density: 0.00016 },
    // Low enough that the summit stands well above the cloud field, which is the
    // whole point of the mountain.
    cloudBase: 110,
    // Conifer through alpine meadow to permanent snow and ice.
    map: {
      surround: "#43544c",
      water: "#2f5468",
      ramp: [[62, 86, 74], [74, 104, 78], [120, 132, 104], [176, 182, 172], [248, 250, 252]],
    },
    time: "09:15 PDT",
    visibility: "16 km visibility",
    conditions: "Clear · 14°C · Wind 230° / 6 kt",
    heading: "Mount Rainier",
    blurb: "Climb out of Thun Field, cross the Carbon and the Puyallup, and circle the summit before running the crest south to Packwood.",
    scenic: { lat: 46.82, lon: -121.87, altitudeFt: 12000, heading: 85, place: "Mount Rainier", line: "West of the summit with the mountain off the left" },
  },
  {
    id: "moab",
    name: "Moab",
    place: "Canyonlands",
    state: "UT",
    built: true,
    orbit: { centre: [-1250, 150, 950], radius: 1900, height: 1150 },
    terrains: [
      { id: "moab", metadata: "/terrain/moab-terrain.json", heights: "/terrain/moab-dem.f32" },
      {
        id: "moab-far",
        metadata: "/terrain/moab-far-terrain.json",
        heights: "/terrain/moab-far-dem.f32",
        far: true,
      },
    ],
    airports: "/airports/moab-airports.json",
    airfields: [
      { code: "KCNY", locale: "Moab", name: "Canyonlands Regional Airport", runway: "03" },
      { code: "UT53", locale: "Spanish Valley", name: "Sky Ranch Airport", runway: "12" },
    ],
    sea: false,
    // No seam: the box is wholly inside Utah, so the mosaic is one exposure.
    // No lake either — the Green and the Colorado are a hundred metres wide and
    // cut too deep to read as flat at ninety-metre samples.
    // The horizon tone is kept close to neutral rather than pushed orange:
    // mixing a warm tan into the blue overhead passes through a muddy purple on
    // the way, which is what the gradient spends most of its span on when the
    // camera is looking down at the ground.
    air: { top: 0x4a86c8, bottom: 0xd9cdb4, fog: 0xd3c3a6, density: 0.00012 },
    // The slickrock benches are already a kilometre and a half up.
    cloudBase: 250,
    // River green through red rock to pale slickrock.
    map: {
      surround: "#7d6a55",
      water: "#3c5f52",
      ramp: [[86, 78, 70], [140, 74, 52], [178, 104, 66], [196, 150, 110], [214, 196, 170]],
    },
    time: "08:10 MDT",
    visibility: "Unlimited",
    conditions: "Clear · 24°C · Wind 300° / 7 kt",
    heading: "Canyonlands",
    blurb: "Leave Canyonlands Field south down the Colorado, cross Island in the Sky, and pick up the Green above the confluence.",
    scenic: { lat: 38.5, lon: -109.7, altitudeFt: 7000, heading: 225, place: "Dead Horse Point", line: "Above the Colorado with Dead Horse Point ahead" },
  },
  {
    id: "sf-bay",
    name: "San Francisco Bay",
    place: "Golden Gate",
    state: "CA",
    built: true,
    orbit: { centre: [-1500, 60, -600], radius: 3800, height: 1800 },
    terrains: [
      { id: "sf-bay", metadata: "/terrain/sf-bay-terrain.json", heights: "/terrain/sf-bay-dem.f32" },
      {
        id: "sf-bay-far",
        metadata: "/terrain/sf-bay-far-terrain.json",
        heights: "/terrain/sf-bay-far-dem.f32",
        far: true,
      },
    ],
    airports: "/airports/sf-bay-airports.json",
    airfields: [
      { code: "KSFO", locale: "San Francisco", name: "San Francisco International", runway: "28L" },
      { code: "KOAK", locale: "Oakland", name: "Oakland International", runway: "30" },
      { code: "KSQL", locale: "San Carlos", name: "San Carlos Airport", runway: "30" },
      { code: "KDVO", locale: "Novato", name: "Gnoss Field", runway: "31" },
    ],
    // Salt water, so the ocean plane, the shoreline and the ferries come with it.
    // The far mesh carries the Sierra foothills and the Central Valley to the
    // horizon; its seabed lies under the ocean plane like any other.
    sea: true,
    scenery: "/scenery/sf-bay-scenery.json",
    air: { top: 0x4a8fc4, bottom: 0xb9d0dc, fog: 0xb9d0dc, density: 0.00017 },
    map: {
      surround: "#5a93ad",
      ramp: [[92, 104, 74], [150, 142, 98], [178, 152, 106], [176, 166, 136], [204, 200, 182]],
    },
    time: "08:30 PDT",
    visibility: "10 km visibility",
    conditions: "Clear · 17°C · Wind 280° / 9 kt",
    heading: "The Golden Gate",
    blurb: "Climb out over the Pacific, cross the Golden Gate, and follow the bay past Alcatraz to the Bay Bridge.",
    scenic: { lat: 37.8215, lon: -122.515, altitudeFt: 1100, heading: 82, place: "Golden Gate Bridge", line: "Over the Marin Headlands with the Golden Gate ahead" },
  },
  {
    id: "new-york",
    name: "New York Harbor",
    place: "Statue of Liberty",
    state: "NY",
    built: true,
    orbit: { centre: [80, 60, -60], radius: 2600, height: 1500 },
    terrains: [
      { id: "new-york", metadata: "/terrain/new-york-terrain.json", heights: "/terrain/new-york-dem.f32" },
      {
        id: "new-york-far",
        metadata: "/terrain/new-york-far-terrain.json",
        heights: "/terrain/new-york-far-dem.f32",
        far: true,
      },
    ],
    airports: "/airports/new-york-airports.json",
    airfields: [
      { code: "KJFK", locale: "New York", name: "John F. Kennedy International", runway: "04L" },
      { code: "KLGA", locale: "Queens", name: "LaGuardia", runway: "04" },
      { code: "KEWR", locale: "Newark", name: "Newark Liberty International", runway: "04L" },
      { code: "KTEB", locale: "Teterboro", name: "Teterboro Airport", runway: "06" },
    ],
    // Salt water, so the ocean plane, the shoreline and the ferries come with it.
    sea: true,
    scenery: "/scenery/new-york-scenery.json",
    air: { top: 0x4f86b8, bottom: 0xc0cdd6, fog: 0xc0cdd6, density: 0.00019 },
    map: {
      surround: "#5b8aa3",
      ramp: [[96, 108, 90], [150, 148, 120], [170, 164, 140], [182, 178, 160], [208, 204, 190]],
    },
    time: "18:10 EDT",
    visibility: "12 km visibility",
    conditions: "Clear · 21°C · Wind 250° / 8 kt",
    heading: "The Hudson corridor",
    blurb: "Take off from Teterboro or Newark, or start over Lady Liberty, and follow the Hudson past the Manhattan skyline to the George Washington Bridge.",
    // Start 1.2 km south and a little west, so the statue is ahead on the nose and not under the wing.
    scenic: { lat: 40.6785, lon: -74.0465, altitudeFt: 1100, heading: 8, place: "Statue of Liberty", line: "South of the Statue of Liberty with the statue ahead and Manhattan beyond", hoverOnWater: true },
  },
];

// The departure roster for whichever area is resident. Positions, headings and
// the selectable runway list are filled in from that area's baked airport data
// once it loads; `resetAirports` seeds the entries so the picker has something
// to show in the meantime. Rebuilt in place on every area change, because the
// UI and the flight model both hold on to this array.
const AIRPORTS = [];

// Student Pilot wings: a pair of swept wings either side of a roundel, drawn
// in the interface's own navy and orange.
const WINGS_SVG = `<svg class="wings-icon" viewBox="0 0 64 28" aria-hidden="true" focusable="false">
  <path d="M30 14 C22 12 12 9 2 3 C6 12 14 19 30 21 Z" fill="currentColor"/>
  <path d="M34 14 C42 12 52 9 62 3 C58 12 50 19 34 21 Z" fill="currentColor"/>
  <circle cx="32" cy="14" r="5.5" fill="var(--orange)"/>
  <circle cx="32" cy="14" r="2" fill="var(--paper)"/>
</svg>`;

function resetAirports(region) {
  AIRPORTS.length = 0;
  for (const field of region.airfields ?? []) {
    AIRPORTS.push({ ...field, x: 0, z: 0, heading: 0, ends: [], lines: [] });
  }
}

const aircraftSilhouettes = {
  c172: `
    <path d="M8 17 Q11 13 22 13 L53 14 L84 18 L108 19 L114 21 L107 23 L56 25 L21 26 Q10 25 8 21 Z"/>
    <path d="M25 9 L82 9 L78 14 L27 15 Z"/>
    <path d="M91 19 L101 5 L108 6 L108 20 Z"/>
    <path d="M91 19 L116 14 L117 16 L105 21 Z"/>
    <path d="M37 14 L57 25 M22 25 L18 34 M68 25 L72 34" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="17" cy="35" r="3.2"/>
    <circle cx="73" cy="35" r="3.2"/>
    <path d="M18 14 L32 14 L36 20 L17 20 Z M38 14 L49 15 L51 20 L38 20 Z" fill="var(--silhouette-cutout)"/>
    <path d="M3 9 L3 29 M1 19 L7 19" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  `,
  tbm: `
    <path d="M8 18 Q11 13 25 12 L62 13 L92 17 L109 19 L115 21 L107 23 L62 25 L23 25 Q11 24 8 21 Z"/>
    <path d="M42 21 L75 30 L69 32 L47 25 Z"/>
    <path d="M91 18 L102 4 L109 5 L108 20 Z"/>
    <path d="M93 19 L117 13 L118 15 L106 21 Z"/>
    <path d="M22 13 L39 13 L44 19 L18 19 Z" fill="var(--silhouette-cutout)"/>
    <path d="M3 7 L3 31 M1 10 L5 28 M1 28 L5 10" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>
  `,
  a5: `
    <path d="M8 19 Q12 14 27 14 L57 16 L70 19 L98 20 L113 22 L104 24 L69 25 L57 29 L23 29 Q12 27 8 23 Z"/>
    <path d="M25 12 L75 9 L82 13 L58 17 L27 16 Z"/>
    <path d="M94 20 L104 8 L111 9 L108 22 Z"/>
    <path d="M97 20 L118 15 L119 17 L108 22 Z"/>
    <path d="M24 15 Q31 8 47 9 Q57 10 62 17 L51 18 L29 17 Z" fill="currentColor"/>
    <path d="M29 15 Q34 11 45 11 Q53 12 57 16 L48 16 L32 16 Z" fill="var(--silhouette-cutout)"/>
    <path d="M61 16 L65 8 L74 8 L77 18 Z"/>
    <path d="M78 3 L78 23 M74 5 L82 21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M15 28 Q23 35 49 34 L59 29" fill="none" stroke="currentColor" stroke-width="1.8"/>
  `,
  a380: `
    <path d="M6 18 Q10 11 27 10 L70 11 L97 16 L113 19 L118 21 L112 24 L72 26 L25 27 Q10 26 6 22 Z"/>
    <path d="M42 19 L81 33 L73 36 L49 26 Z"/>
    <path d="M94 17 L105 2 L113 4 L110 21 Z"/>
    <path d="M96 18 L119 12 L120 15 L109 22 Z"/>
    <path d="M19 12 L46 12 L53 17 L15 17 Z M18 19 L71 19 L76 21 L16 21 Z" fill="var(--silhouette-cutout)"/>
    <path d="M48 25 Q51 28 56 28 L62 27 L62 31 Q60 34 55 34 L51 33 Q48 30 48 25 Z"/>
    <path d="M68 28 Q71 31 76 31 L82 30 L82 34 Q80 37 75 37 L71 36 Q68 33 68 28 Z"/>
  `,
  glider: `
    <path d="M3 21 Q7 17 20 17 L62 18 L98 19 L117 17 L118 19 L98 22 L62 23 L20 24 Q7 24 3 21 Z"/>
    <path d="M14 18 Q22 12 36 15 L38 18 Z" fill="var(--silhouette-cutout)"/>
    <path d="M2 14 L118 12 L118 14 L40 19 L2 17 Z"/>
    <path d="M100 19 L112 4 L116 5 L112 20 Z"/>
    <path d="M98 11 L119 10 L119 13 L98 14 Z"/>
    <path d="M10 25 L26 25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="32" cy="26" r="2.1"/>
  `,
  heli: `
    <path d="M26 18 Q36 11 52 12 L64 14 L68 22 Q66 29 50 30 L34 30 Q24 28 26 18 Z"/>
    <path d="M66 17 L112 17 L112 20 L68 24 Z"/>
    <path d="M108 8 L112 8 L114 22 L110 22 Z"/>
    <path d="M12 8 L98 6 L98 8 L12 10 Z"/>
    <path d="M52 8 L56 8 L56 13 L52 13 Z"/>
    <path d="M30 18 Q34 14 42 14 L44 21 L30 21 Z" fill="var(--silhouette-cutout)"/>
    <path d="M24 35 L66 35" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M34 30 L33 35 M56 30 L57 35" fill="none" stroke="currentColor" stroke-width="1.6"/>
  `,
  f35: `
    <path d="M4 20 L18 16 L40 14 L66 14 L92 16 L108 18 L114 21 L108 24 L90 26 L64 27 L34 26 L14 24 Z"/>
    <path d="M27 14 Q33 6 46 6 Q58 6 62 14 Z"/>
    <path d="M39 21 L88 34 L74 36 L43 25 Z"/>
    <path d="M89 23 L110 31 L101 33 L87 26 Z"/>
    <path d="M84 14 L96 2 L101 3 L95 15 Z"/>
    <path d="M91 14 L103 3 L107 5 L101 15 Z"/>
    <path d="M107 17 L115 18 L115 24 L107 25 Z"/>
    <path d="M28 18 L44 18 L47 23 L28 23 Z" fill="var(--silhouette-cutout)"/>
    <path d="M6 20 L34 19" fill="none" stroke="var(--silhouette-cutout)" stroke-width="1.1"/>
  `,
};

const planeSvg = (id) => `
  <svg
    class="aircraft-silhouette aircraft-silhouette--${id}"
    viewBox="0 0 120 42"
    aria-hidden="true"
    focusable="false"
  >
    <g fill="currentColor" stroke-linejoin="round">
      ${aircraftSilhouettes[id]}
    </g>
  </svg>`;

document.querySelector("#app").innerHTML = `
  <div class="shell">
    <div id="world" class="world" aria-label="Three-dimensional flight view"></div>
    <div id="cockpitFrame" class="cockpit-frame" aria-hidden="true"></div>

    <main id="main-content" class="setup">
      <section class="setup-panel" aria-labelledby="setup-title">
        <header class="brand">
          <span class="brand-mark" aria-hidden="true"></span>
          <span class="brand-name">Horizon</span>
        </header>

        <div class="setup-heading">
          <div class="mode-switch" role="group" aria-label="Mode">
            <button type="button" class="mode-option" data-mode="free" aria-pressed="true">Free flight</button>
            <button type="button" class="mode-option" data-mode="school" aria-pressed="false">Flight school</button>
            <button type="button" class="mode-option" data-mode="missions" aria-pressed="false">Missions</button>
          </div>
          <h1 id="setup-title">Wheels up.</h1>
        </div>

        <form class="setup-form" id="flightForm">
          <fieldset class="choice-group" data-school-only hidden>
            <legend class="section-label">Lessons · Cessna 172 · Honolulu</legend>
            <div class="career" id="careerPanel" aria-label="Pilot progress">
              <span class="rank-badge" id="rankBadge" aria-hidden="true"></span>
              <div class="career-copy">
                <div class="career-title"><strong id="rankName">Student</strong><span id="rankPoints"></span><span class="wings-badge" id="setupWings" hidden>${WINGS_SVG}<span>Wings earned</span></span></div>
                <div class="career-meter" id="rankMeter" role="progressbar" aria-labelledby="rankName" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="rankFill"></span></div>
                <p class="career-goal" id="careerGoal"></p>
              </div>
            </div>
            <button type="button" class="continue-button" id="continueLesson"></button>
            <div class="lesson-list">
              ${LESSONS.map((lesson, index) => `
                <label class="choice">
                  <input type="radio" name="lesson" value="${lesson.id}" ${index === 0 ? "checked" : ""} />
                  <span class="lesson-option">
                    <span class="lesson-number" aria-hidden="true">${lesson.number}</span>
                    <span class="lesson-copy">
                      <strong class="lesson-title">${lesson.title}</strong>
                      <span class="lesson-summary">${lesson.summary}</span>
                    </span>
                    <span class="lesson-status" data-lesson-status="${lesson.id}"></span>
                  </span>
                </label>
              `).join("")}
            </div>
          </fieldset>

          <fieldset class="choice-group" data-missions-only hidden>
            <legend class="section-label">Missions</legend>
            <button type="button" class="continue-button" id="continueMission"></button>
            <label class="choice daily-choice">
              <input type="radio" name="mission" value="daily" />
              <span class="lesson-option mission-option daily-option">
                <span class="lesson-number" aria-hidden="true" id="dailyIcon">◎</span>
                <span class="lesson-copy">
                  <span class="mission-meta" id="dailyKicker">Today's flight</span>
                  <strong class="lesson-title" id="dailyTitle"></strong>
                  <span class="lesson-summary" id="dailyPitch"></span>
                  <span class="mission-meta" id="dailyMeta"></span>
                  <span class="daily-streak" id="dailyStreak"></span>
                </span>
                <span class="lesson-status mission-stars" id="dailyStars"></span>
              </span>
            </label>
            <p class="recommended-row" id="recommendedRow"></p>
            <div class="lesson-list">
              ${(() => {
                const row = (mission) => `
                <label class="choice">
                  <input type="radio" name="mission" value="${mission.id}" ${MISSIONS.indexOf(mission) === 0 ? "checked" : ""} />
                  <span class="lesson-option mission-option">
                    <span class="lesson-number" aria-hidden="true">${{ tour: "◎", delivery: "▲", soar: "↗", rescue: "✚", follow: "⇉", engineout: "!" }[mission.type]}</span>
                    <span class="lesson-copy">
                      <strong class="lesson-title">${mission.title}<span class="mission-chip" data-mission-chip="${mission.id}" hidden>Recommended next</span></strong>
                      <span class="lesson-summary">${mission.pitch}</span>
                      <span class="mission-meta">${REGIONS.find(({ id }) => id === mission.area).name} · ${AIRCRAFT[mission.aircraft].name} · ${LIGHT_PRESETS.find(({ id }) => id === mission.light).label}${mission.weather ? ` · ${weatherById(mission.weather).label}` : ""}</span>
                      <span class="mission-note" data-mission-note="${mission.id}" hidden></span>
                    </span>
                    <span class="lesson-status mission-stars" data-mission-stars="${mission.id}"></span>
                  </span>
                </label>`;
                const tiers = RANKS.slice(1).map((rank, tier) => {
                  const group = MISSIONS.filter((mission) => mission.type !== "engineout" && mission.rank === tier + 1);
                  return group.length ? `<p class="tier-label"><span>${rank.name} tier</span></p>${group.map(row).join("")}` : "";
                });
                const drills = MISSIONS.filter((mission) => mission.type === "engineout");
                return [...tiers, drills.length ? `<p class="tier-label"><span>Emergency training</span></p>${drills.map(row).join("")}` : ""].join("");
              })()}
            </div>
          </fieldset>

          <fieldset class="choice-group flight-log" data-missions-only hidden>
            <legend class="section-label">Flight log</legend>
            <p class="flight-log-summary" id="flightLogSummary"></p>
            <ol class="flight-log-list" id="flightLogList"></ol>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">01 · Area</legend>
            <div class="area-grid">
              ${REGIONS.map((region, index) => `
                <label class="choice">
                  <input type="radio" name="area" value="${region.id}" ${index === 0 ? "checked" : ""} />
                  <span class="area-option">
                    <span class="area-name">${region.name}</span>
                    <span class="area-place">${region.place} · ${region.state}</span>
                    ${region.built ? "" : `<span class="area-flag">Soon</span>`}
                  </span>
                </label>
              `).join("")}
            </div>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">02 · Departure</legend>
            <div class="location-row">
              <div class="airport-picker">
                <button class="select-like" id="airportButton" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="airportList" aria-label="Choose departure">
                  <span class="airport-copy">
                    <strong class="airport-code" id="airportCode">PHNL · Runway 08L</strong>
                    <span class="airport-name" id="airportName">Daniel K. Inouye International</span>
                  </span>
                  <span class="cycle-icon" aria-hidden="true"></span>
                </button>
                <ul class="airport-list" id="airportList" role="listbox" aria-label="Departures" hidden></ul>
              </div>
              <div class="start-row">
                <button class="toggle" id="runwayButton" type="button" aria-label="Use runway start or change departure runway" aria-pressed="true">
                  <span aria-hidden="true">⇥</span> Runway
                </button>
                <button class="toggle" id="airStartButton" type="button" aria-pressed="false">
                  <span aria-hidden="true">↗</span> Air start
                </button>
                <button class="toggle" id="wingmanButton" type="button" aria-pressed="false" title="A lead aircraft flies the area's best route; form up on its wing">
                  <span aria-hidden="true">⇉</span> Wingman
                </button>
                <button class="toggle heli-start" id="padStartButton" type="button" aria-pressed="false" hidden>
                  <span aria-hidden="true">Ⓗ</span> Helipad
                </button>
              </div>
            </div>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">03 · Aircraft</legend>
            <div class="aircraft-strip">
              ${Object.entries(AIRCRAFT).map(([id, plane], index) => `
                <label class="choice">
                  <input type="radio" name="aircraft" value="${id}" ${index === 0 ? "checked" : ""} />
                  <span class="aircraft-option">
                    ${planeSvg(id)}
                    <span class="aircraft-label" title="${plane.code} · ${plane.type}">
                      <span class="aircraft-code">${plane.code}</span>
                      <span class="aircraft-type">${plane.type}</span>
                    </span>
                  </span>
                </label>
              `).join("")}
            </div>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">04 · Light</legend>
            <div class="light-strip" role="radiogroup" aria-label="Time of day">
              ${LIGHT_PRESETS.map((preset, index) => `
                <label class="choice">
                  <input type="radio" name="light" value="${preset.id}" ${index === 0 ? "checked" : ""} />
                  <span class="light-option" data-light="${preset.id}">
                    <span class="light-swatch" aria-hidden="true"></span>
                    <span class="light-name">${preset.label}</span>
                  </span>
                </label>
              `).join("")}
            </div>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">05 · Weather</legend>
            <div class="light-strip weather-strip" role="radiogroup" aria-label="Weather">
              ${WEATHER.map((entry, index) => `
                <label class="choice">
                  <input type="radio" name="weather" value="${entry.id}" ${index === 0 ? "checked" : ""} />
                  <span class="light-option weather-option" data-weather="${entry.id}" title="${entry.blurb}">
                    <span class="light-swatch weather-swatch" aria-hidden="true"></span>
                    <span class="light-name">${entry.label}</span>
                  </span>
                </label>
              `).join("")}
            </div>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">06 · Fuel</legend>
            <div class="fuel-planner">
              <div class="fuel-summary">
                <span>
                  <small id="fuelKind">100LL avgas</small>
                  <strong id="fuelAmount">53 US gal</strong>
                </span>
                <output id="fuelPercent" for="fuelRange">100%</output>
              </div>
              <input
                id="fuelRange"
                name="fuel"
                type="range"
                min="0"
                max="100"
                step="1"
                value="100"
                aria-label="Fuel load percentage"
                aria-describedby="fuelDetails"
              />
              <div class="fuel-scale" aria-hidden="true">
                <span>Empty</span>
                <span id="fuelCapacity">53 US gal usable</span>
              </div>
              <p id="fuelDetails" class="fuel-details">About 5 h 35 min at cruise power.</p>
            </div>
          </fieldset>

          <fieldset class="choice-group" data-free-only>
            <legend class="section-label">Explorer</legend>
            <div class="explorer-row">
              <button type="button" class="career-link" id="atlasButton">Atlas</button>
              <button type="button" class="career-link" id="logbookButton">Logbook</button>
            </div>
          </fieldset>

          <label class="race-best" id="raceBestRow" hidden>
            <input id="raceBest" type="checkbox">
            <span>Race my best run <span id="raceBestTime"></span></span>
          </label>
          <button type="button" class="career-link crew-open" id="crewButton" hidden>Crew board</button>
          <div class="launch-row">
            <button class="launch" id="launchButton" type="submit">
              <span id="launchLabel">Start flight</span>
              <span aria-hidden="true">→</span>
            </button>
            <span class="condition">
              <strong id="conditionTime">08:40 HST</strong>
              <span id="conditionVisibility">12 km visibility</span>
            </span>
          </div>
        </form>

        <footer class="setup-footer">
          <span>
            USGS terrain · Preview ·
            <button type="button" class="credits-link" data-credits-open>Credits</button>
          </span>
        </footer>
      </section>

      <div class="preview-veil" aria-hidden="true"></div>

      <div class="preview-copy" aria-hidden="true">
        <span class="status-chip" id="previewConditions">Clear · 26°C · Wind 078° / 6 kt</span>
        <h2 id="previewHeading">Honolulu</h2>
        <p id="previewBlurb">Climb east over Waikīkī, turn around Diamond Head, and follow the windward coast.</p>
      </div>

      <dialog class="credits" data-credits>
        <h2>Credits</h2>
        <dl>
          <dt>Terrain</dt>
          <dd>USGS 3DEP seamless 1/3 arc-second elevation. Public domain.</dd>

          <dt>Imagery</dt>
          <dd>USGS NAIP Plus orthoimagery via The National Map. Public domain.</dd>

          <dt>Airports</dt>
          <dd>
            Runway and airfield data from
            <a href="https://ourairports.com/" target="_blank" rel="noopener">OurAirports</a>.
            Public domain. Structures from
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>
            contributors, licensed ODbL 1.0.
          </dd>

          <dt>Roads, rivers and buildings</dt>
          <dd>
            Road, railway, river and building data from
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>
            contributors, licensed ODbL 1.0. The derived data in <code>public/land</code> stays under that licence.
          </dd>

          <dt>Statue of Liberty</dt>
          <dd>
            <a href="https://sketchfab.com/3d-models/statue-of-liberty-84094e8d5e724b5c882cf576ca12e44e" target="_blank" rel="noopener">“Statue Of Liberty”</a>
            by Gravity Jack, licensed
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
            Adapted with new shading, torch lighting and distance detail, mounted on the pedestal and Fort Wood from
            <a href="https://immersivemap.dev/models/9644/12322/statue-of-liberty/" target="_blank" rel="noopener">ImmersiveMap contributors</a> (CC0).
          </dd>

          <dt>Cessna 172</dt>
          <dd>
            <a href="https://skfb.ly/pwATP" target="_blank" rel="noopener">“FREE Cessna 172SP”</a>
            by NLM, licensed
            <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
            Modified: ground equipment removed, cabin door closed, glazing retuned,
            lift struts added, control surfaces split and hinged.
          </dd>

          <dt>Daher TBM 930</dt>
          <dd>
            <a href="https://sketchfab.com/3d-models/daher-tbm-930-ba21567b779040038081f084fc528a44" target="_blank" rel="noopener">“Daher TBM 930”</a>
            by helijah, licensed
            <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
            Modified: converted from the original OBJ with its parts kept separate,
            ventral fins removed,
            control surfaces and undercarriage hinged, glazing retuned.
          </dd>

          <dt>F-35A Lightning II</dt>
          <dd>
            <a href="https://sketchfab.com/3d-models/f-35a-lightning-ii-a06d6113cfb44a0aa7b8f17106aca9c4" target="_blank" rel="noopener">“F-35A Lightning II”</a>
            by shangus930, licensed
            <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
            Modified: undercarriage split and hung, control surfaces hinged,
            canopy glazing retuned.
          </dd>

          <dt>Airbus A380</dt>
          <dd>
            <a href="https://sketchfab.com/3d-models/airbus-a380full-interior-hd-3155062bc0e545f897e8d766dbe7299e" target="_blank" rel="noopener">“Airbus A380(full interior hd)”</a>
            by Raakesh.Madan, licensed
            <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
            Modified: cabin fit-out removed, glazing retuned, undercarriage split
            and hung on its trunnions.
          </dd>
        </dl>
        <button type="button" class="credits-close" data-credits-close>Close</button>
      </dialog>
    </main>

    <section id="hud" class="hud" aria-label="Flight information">
      <div class="startup-card" id="startupCard" hidden role="group" aria-label="Start-up">
        <p class="startup-kicker">Cold and dark</p>
        <p class="startup-line" id="startupLine"></p>
        <div class="startup-actions">
          <button id="startupNext" type="button">Battery on</button>
          <button id="startupSkip" type="button" class="is-quiet">Skip start-up</button>
        </div>
      </div>
      <div class="checklist-card" id="checklistCard" hidden role="dialog" aria-label="Checklist">
        <div class="checklist-head"><strong>Checklist</strong><button id="checklistClose" type="button" class="is-quiet">Close (K)</button></div>
        <ul id="checklistItems"></ul>
      </div>
      <div class="wind-cue" id="windCue" hidden aria-live="off"><span class="wind-cue-arrow" id="windCueArrow" aria-hidden="true">↓</span><span id="windCueText"></span></div>
      <div class="hud-top">
        <div class="flight-brand">
          <span class="brand-mark" aria-hidden="true"></span>
          <span><strong id="flightAircraft">C172</strong> · <span id="flightRegion">OʻAHU + KAUAʻI</span> <span id="flightMode">FREE FLIGHT</span></span>
        </div>
        <div class="hud-actions">
          <button class="hud-button hud-button--release" id="releaseButton" type="button" hidden>Release tow · T</button>
          <button class="hud-button" id="cameraButton" type="button">Camera · Chase</button>
          <button class="hud-button" id="pauseButton" type="button">Pause</button>
        </div>
      </div>
      <div class="vario" id="vario" hidden role="img" aria-label="Variometer">
        <div class="vario-scale" aria-hidden="true">
          <span class="vario-tick" style="--at: 0%">+5</span>
          <span class="vario-tick" style="--at: 25%">+2.5</span>
          <span class="vario-tick vario-tick--zero" style="--at: 50%">0</span>
          <span class="vario-tick" style="--at: 75%">−2.5</span>
          <span class="vario-tick" style="--at: 100%">−5</span>
          <span class="vario-needle" id="varioNeedle"></span>
        </div>
        <div class="vario-readout"><strong id="varioValue">+0.0</strong><small>m/s</small></div>
      </div>
      <div class="telemetry">
        <span class="metric"><span class="metric-value" id="speedValue">000</span><span class="metric-label">KIAS</span></span>
        <span class="metric"><span class="metric-value" id="altitudeValue">0000</span><span class="metric-label">Feet</span></span>
        <span class="metric"><span class="metric-value" id="headingValue">082</span><span class="metric-label">Heading</span></span>
        <span class="metric metric--wind" id="windMetric" hidden><span class="metric-value"><span class="wind-arrow" id="windArrow" aria-hidden="true">↓</span> <span id="windValue">00</span></span><span class="metric-label" id="windLabel">Wind</span></span>
        <span class="metric metric--powered"><span class="metric-value" id="throttleValue">00</span><span class="metric-label"><span class="hint-plane">Throttle %</span><span class="hint-heli">Power %</span></span></span>
        <span class="metric metric--fuel metric--powered" id="fuelMetric"><span class="metric-value" id="fuelValue">100</span><span class="metric-label">Fuel %</span></span>
        <span class="metric hint-fixed"><span class="metric-value" id="flapsValue">0</span><span class="metric-label">Flaps °</span></span>
        <span class="metric hint-fixed"><span class="metric-value" id="gearValue">Down</span><span class="metric-label">Gear</span></span>
        <span class="metric hint-heli-metric"><span class="metric-value" id="rotorValue">100</span><span class="metric-label">Rotor %</span></span>
        <span class="metric hint-fixed"><span class="metric-value" id="brakeValue">Off</span><span class="metric-label">Brakes</span></span>
      </div>

      <div class="touch touch--left" id="touchLeft" aria-label="Attitude controls">
        <div class="tilt-pad" id="tiltPad">
          <button class="touch-key tilt-up" type="button" data-axis="pitch" data-value="1" aria-label="Pitch up">▲</button>
          <button class="touch-key tilt-left" type="button" data-axis="roll" data-value="1" aria-label="Roll left">◀</button>
          <span class="tilt-hub" aria-hidden="true"></span>
          <button class="touch-key tilt-right" type="button" data-axis="roll" data-value="-1" aria-label="Roll right">▶</button>
          <button class="touch-key tilt-down" type="button" data-axis="pitch" data-value="-1" aria-label="Pitch down">▼</button>
        </div>
        <div class="touch-row">
          <button class="touch-toggle" id="gyroButton" type="button" aria-pressed="false">Tilt&nbsp;device</button>
          <button class="touch-toggle touch-toggle--minor" id="gyroLevelButton" type="button" hidden>Set&nbsp;level</button>
        </div>
      </div>

      <div class="touch touch--right" id="touchRight" aria-label="Engine and configuration controls">
        <div class="touch-stack">
          <button class="touch-key touch-key--wide" type="button" data-axis="throttle" data-value="1" aria-label="Increase throttle"><span class="hint-plane">Thr</span><span class="hint-heli">Coll</span>&nbsp;▲</button>
          <button class="touch-key touch-key--wide" type="button" data-axis="throttle" data-value="-1" aria-label="Decrease throttle"><span class="hint-plane">Thr</span><span class="hint-heli">Coll</span>&nbsp;▼</button>
        </div>
        <div class="touch-stack touch-stack--fixed">
          <button class="touch-key touch-key--wide" type="button" data-action="flaps-down" aria-label="Extend flaps">Flap&nbsp;▼</button>
          <button class="touch-key touch-key--wide" type="button" data-action="flaps-up" aria-label="Retract flaps">Flap&nbsp;▲</button>
        </div>
        <div class="touch-stack touch-stack--fixed">
          <button class="touch-toggle" id="touchGear" type="button" data-action="gear" aria-pressed="true">Gear</button>
          <button class="touch-toggle" id="touchBrake" type="button" data-action="brakes" aria-pressed="false">Brakes</button>
        </div>
      </div>
    </section>

    <aside id="controlHint" class="control-hint" aria-label="Flight controls">
      <span class="hint-item"><span class="key">W S</span> <span class="hint-plane">Pitch</span><span class="hint-heli">Forward / back</span></span>
      <span class="hint-item"><span class="key">A D</span> <span class="hint-plane">Roll</span><span class="hint-heli">Slide left / right</span></span>
      <span class="hint-item"><span class="key">Q E</span> <span class="hint-plane">Rudder</span><span class="hint-heli">Turn</span></span>
      <span class="hint-item hint-powered"><span class="key">↑ ↓</span> <span class="hint-plane">Throttle</span><span class="hint-heli">Climb / descend</span></span>
      <span class="hint-item hint-fixed"><span class="key">F V</span> Flaps</span>
      <span class="hint-item hint-fixed"><span class="key">B</span> <span class="hint-powered">Brakes</span><span class="hint-glider">Airbrakes</span></span>
      <span class="hint-item hint-glider"><span class="key">T</span> Release tow</span>
      <span class="hint-item"><span class="key">C</span> Camera · drag to orbit</span>
    </aside>

    <button id="miniMapButton" class="mini-map" type="button" aria-label="Open navigation map and pause flight">
      <canvas id="miniMapCanvas" aria-hidden="true"></canvas>
      <span class="mini-map-label"><strong>Nav map</strong><span>Tap to expand</span></span>
      <span class="mini-map-north" aria-hidden="true">N</span>
    </button>

    <section id="mapOverlay" class="map-overlay" aria-labelledby="map-title" aria-hidden="true">
      <header class="map-header">
        <div>
          <span class="eyebrow">Flight paused · Navigation</span>
          <h2 id="map-title">Oʻahu + Kauaʻi flight map</h2>
        </div>
        <button id="closeMapButton" class="map-close" type="button">Resume flight <span aria-hidden="true">→</span></button>
      </header>
      <div class="map-stage">
        <canvas id="fullMapCanvas" role="img" aria-label="Map of the flying area showing the aircraft and nearby airports"></canvas>
        <div class="map-controls" id="mapControls">
          <span class="map-controls-desktop"><kbd>Drag</kbd> pan <kbd>Scroll</kbd> or <kbd>+</kbd><kbd>−</kbd> zoom <kbd>C</kbd> / double-click centre on aircraft <kbd>0</kbd> reset <kbd>Esc</kbd> resume</span>
          <span class="map-controls-touch">Drag to pan · pinch to zoom · double-tap to centre on aircraft · tap Resume to fly</span>
        </div>
        <div class="map-key" aria-hidden="true">
          <span><i class="key-aircraft"></i>Aircraft</span>
          <span><i class="key-airport"></i>Airport</span>
        </div>
      </div>
      <footer class="map-readout">
        <span><small>Position</small><strong id="mapPositionValue">—</strong></span>
        <span><small>Heading</small><strong id="mapHeadingValue">000°</strong></span>
        <span><small>Altitude</small><strong id="mapAltitudeValue">0 ft</strong></span>
        <span><small>Air speed</small><strong id="mapSpeedValue">0 KIAS</strong></span>
      </footer>
    </section>

    <aside id="pausePanel" class="pause-panel" aria-labelledby="pause-title">
      <div>
        <span class="eyebrow">Flight paused</span>
        <h2 id="pause-title">Hold your position.</h2>
      </div>
      <div class="pause-actions">
        <button id="resumeButton" type="button">Resume flight</button>
        <button id="rewindButton" type="button">Rewind five seconds</button>
        <button id="resetButton" type="button">Reset on runway</button>
        <button id="approachButton" type="button">Reset on approach</button>
        <button id="soundButton" type="button" aria-pressed="true">Sound · On</button>
        <details class="sound-panel" id="soundPanel">
          <summary>Sound mix</summary>
          <label class="sound-slider"><span>Master</span><input type="range" min="0" max="100" step="1" data-mix="master" aria-label="Master volume" /></label>
          <label class="sound-slider"><span>Engine</span><input type="range" min="0" max="100" step="1" data-mix="engine" aria-label="Engine volume" /></label>
          <label class="sound-slider"><span>Environment</span><input type="range" min="0" max="100" step="1" data-mix="environment" aria-label="Environment volume" /></label>
          <label class="sound-slider"><span>Voice</span><input type="range" min="0" max="100" step="1" data-mix="voice" aria-label="Voice and callout volume" /></label>
          <label class="sound-slider"><span>Radio</span><input type="range" min="0" max="100" step="1" data-mix="radio" aria-label="Radio chatter volume" /></label>
          <button id="calloutsButton" type="button">Callouts · Lessons</button>
          <button id="radioButton" type="button">Radio chatter · Free flight</button>
        </details>
        <button id="turbulenceButton" type="button" aria-pressed="false">Calm turbulence · Off</button>
        <button id="qualityButton" type="button">Graphics · Auto</button>
        <button id="cloudsButton" type="button">Clouds · High</button>
        <button id="windCueButton" type="button">Wind cue · Lessons</button>
        <button id="landingAssistButton" type="button" aria-pressed="false">Landing assist · Off</button>
        <button id="headMotionButton" type="button" aria-pressed="false">Camera feel · Off</button>
        <button id="startupModeButton" type="button" aria-pressed="false">Start-up · Skip</button>
        <button id="checklistButton" type="button">Checklist (K)</button>
        <button id="reportButton" type="button">Copy performance report</button>
        <button id="shareButton" type="button">Share flight</button>
        <button id="heliModeButton" class="heli-only" type="button" aria-pressed="false">Handling · Stabilised</button>
        <button id="assistButton" class="glider-only" type="button" aria-pressed="false">Soaring assist · Off</button>
        <button id="exitButton" type="button">Return to flight setup</button>
      </div>
    </aside>
    <aside id="crashPanel" class="crash-panel" aria-labelledby="crash-title" aria-hidden="true">
      <div class="crash-heading">
        <span class="eyebrow" id="crashKicker">Flight ended</span>
        <h2 id="crash-title">Aircraft destroyed</h2>
        <p class="crash-cause" id="crashCause"></p>
      </div>
      <dl class="crash-stats">
        <div><dt>Impact</dt><dd id="crashImpact">—</dd></div>
        <div><dt>Descent</dt><dd id="crashDescent">—</dd></div>
        <div><dt>Speed</dt><dd id="crashSpeed">—</dd></div>
        <div><dt>Bank</dt><dd id="crashBank">—</dd></div>
      </dl>
      <div class="pause-actions">
        <button id="crashRewindButton" type="button">Rewind and try again</button>
        <button id="crashResetButton" type="button">Restart on runway</button>
        <button id="crashExitButton" type="button">Return to flight setup</button>
      </div>
    </aside>
    <div id="crashVignette" class="crash-vignette" aria-hidden="true"></div>
    <div id="ghostChip" class="ghost-chip" role="status" hidden>
      <span class="ghost-chip-name" id="ghostChipName"></span>
      <span class="ghost-chip-read" id="ghostChipRead"></span>
    </div>
    <div id="ghostTag" class="ghost-tag" aria-hidden="true" hidden></div>
    <dialog id="shareDialog" class="report-dialog share-dialog" aria-labelledby="share-title">
      <h2 id="share-title">Share this flight</h2>
      <p id="shareSummary"></p>
      <label class="share-name">Name on the ghost (optional)
        <input id="shareName" type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="A pilot">
      </label>
      <p id="shareStatus" class="share-status" role="status" hidden></p>
      <textarea id="shareLink" readonly rows="4" hidden></textarea>
      <div class="pause-actions">
        <button id="shareCopy" type="button">Copy link</button>
        <button id="shareClose" type="button">Close</button>
      </div>
      <p class="share-fine">The flight travels inside the link itself. Nothing is uploaded, and only whoever you send it to can open it.</p>
    </dialog>
    <dialog id="crewDialog" class="report-dialog share-dialog crew-dialog" aria-labelledby="crew-title">
      <span class="eyebrow" id="crewKicker">Crew board</span>
      <h2 id="crew-title"></h2>
      <ol class="crew-rows" id="crewRows"></ol>
      <p class="crew-empty" id="crewEmpty" hidden>No runs yet. Fly it, share a flight, or paste a friend's link below.</p>
      <label class="share-name">Add a run from a link
        <input id="crewPaste" type="text" autocomplete="off" spellcheck="false" placeholder="Paste a Horizon link">
      </label>
      <p id="crewStatus" class="share-status" role="status" hidden></p>
      <textarea id="crewLink" readonly rows="3" hidden></textarea>
      <div class="pause-actions">
        <button id="crewAdd" type="button">Add from link</button>
        <button id="crewShare" type="button">Share board</button>
        <button id="crewClose" type="button">Close</button>
      </div>
    </dialog>
    <dialog id="streakDialog" class="report-dialog streak-dialog" aria-labelledby="streak-title">
      <span class="streak-flame" id="streakFlame" aria-hidden="true"></span>
      <p class="streak-days" id="streak-title"></p>
      <p class="streak-line" id="streakLine"></p>
      <p class="streak-extra" id="streakExtra" hidden></p>
      <div class="pause-actions"><button id="streakClose" type="button">Keep flying</button></div>
    </dialog>
    <dialog id="inviteDialog" class="report-dialog share-dialog" aria-labelledby="invite-title">
      <span class="eyebrow" id="inviteKicker"></span>
      <h2 id="invite-title"></h2>
      <p id="inviteText"></p>
      <div class="pause-actions">
        <button id="inviteGo" type="button">Fly it</button>
        <button id="inviteClose" type="button">Not now</button>
      </div>
    </dialog>
    <dialog id="reportDialog" class="report-dialog" aria-labelledby="report-title">
      <h2 id="report-title">Performance report</h2>
      <p>Your browser would not let the page copy this, so select it all and copy it yourself. Nothing was sent anywhere.</p>
      <textarea id="reportText" readonly rows="11"></textarea>
      <div class="pause-actions">
        <button id="reportSelect" type="button">Select all</button>
        <button id="reportClose" type="button">Close</button>
      </div>
    </dialog>
    <div id="landmarkCallout" class="landmark-callout" role="status" aria-live="polite">
      <span class="landmark-kicker" data-landmark-kicker hidden></span>
      <span class="landmark-name" data-landmark-name></span>
      <span class="landmark-fact" data-landmark-fact></span>
    </div>
    <div id="lessonStrip" class="lesson-strip" role="status" aria-live="polite">
      <span class="eyebrow" data-lesson-kicker></span>
      <p class="lesson-line" data-lesson-line></p>
      <div class="lesson-goal">
        <span class="lesson-ring" data-lesson-ring aria-hidden="true"></span>
        <span class="lesson-label" data-lesson-label></span>
        <strong class="lesson-value" data-lesson-value></strong>
      </div>
      <div class="approach-cue" data-lesson-cue hidden>
        <span class="cue-chip" data-cue-path hidden></span>
        <span class="cue-chip" data-cue-speed hidden></span>
        <span class="cue-prompt" data-cue-prompt hidden></span>
      </div>
    </div>
    <div class="assist-cue approach-cue" id="assistCue" hidden aria-live="polite">
      <span class="cue-chip" data-assist-path hidden></span>
      <span class="cue-chip" data-assist-speed hidden></span>
      <span class="cue-prompt" data-assist-prompt hidden></span>
    </div>
    <aside id="lessonCard" class="lesson-card" aria-labelledby="lesson-card-title" aria-hidden="true">
      <div class="crash-heading">
        <span class="eyebrow" id="lessonCardKicker">Lesson passed</span>
        <h2 id="lesson-card-title">Takeoff</h2>
        <p class="crash-cause" id="lessonCardCause"></p>
      </div>
      <div class="wings-badge is-large" id="lessonCardWings" hidden>${WINGS_SVG}<span>Student Pilot</span></div>
      <div class="rank-up" id="lessonCardRank" hidden>
        <span class="rank-badge is-large" id="lessonCardRankBadge" aria-hidden="true"></span>
        <p><strong id="lessonCardRankName"></strong><span id="lessonCardRankLine"></span></p>
      </div>
      <dl class="crash-stats" id="lessonCardStats">
        <div><dt>Time</dt><dd id="lessonCardTime">—</dd></div>
        <div><dt>Best</dt><dd id="lessonCardBest">—</dd></div>
      </dl>
      <div class="pause-actions">
        <button id="lessonPrimaryButton" type="button">Next lesson</button>
        <button id="lessonAgainButton" type="button">Fly again</button>
        <button id="lessonFreeButton" type="button">Free flight from here</button>
        <button id="lessonListButton" type="button">Back to lessons</button>
      </div>
    </aside>
    <dialog id="atlas" class="logbook atlas" aria-labelledby="atlas-title">
      <header class="logbook-head">
        <div>
          <span class="eyebrow">Explorer's Atlas</span>
          <h2 id="atlas-title">Places you've found</h2>
        </div>
        <button type="button" id="atlasClose">Close</button>
      </header>
      <div class="logbook-body">
        <div class="atlas-tabs" id="atlasTabs" role="tablist" aria-label="Areas"></div>
        <div class="atlas-page" id="atlasPage" role="tabpanel"></div>
      </div>
      <footer class="logbook-foot atlas-foot"><span id="atlasSummary"></span></footer>
    </dialog>
    <dialog id="logbook" class="logbook" aria-labelledby="logbook-title">
      <header class="logbook-head">
        <div>
          <span class="eyebrow">Logbook</span>
          <h2 id="logbook-title">Your flying</h2>
        </div>
        <button type="button" id="logbookClose">Close</button>
      </header>
      <div class="logbook-body">
        <div class="logbook-rank" id="logbookRank"></div>
        <dl class="logbook-totals" id="logbookTotals"></dl>
        <h3 class="section-label">Milestones</h3>
        <ul class="logbook-milestones" id="logbookMilestones"></ul>
        <h3 class="section-label">Flights</h3>
        <ol class="logbook-rows" id="logbookRows"></ol>
      </div>
      <footer class="logbook-foot">
        <button type="button" class="quiet" id="resetCareerButton">Reset career…</button>
        <div class="reset-confirm" id="resetConfirm" hidden>
          <p>This clears your rank, logbook, Flight school lessons and mission stars. It can't be undone.</p>
          <button type="button" id="resetConfirmYes">Reset everything</button>
          <button type="button" id="resetConfirmNo">Keep my career</button>
        </div>
      </footer>
    </dialog>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
    <div id="radio" class="radio" role="status" aria-live="polite"><span class="radio-tag">Lead</span><span id="radioText"></span></div>
  </div>
`;

// Scratch colours for the per-frame cloud light, so it allocates nothing.
const CLOUD_LIGHT = {
  dayColour: new THREE.Color(),
  dayShade: new THREE.Color(),
  goldColour: new THREE.Color(1.15, 0.78, 0.45),
  duskShade: new THREE.Color(0.35, 0.32, 0.4),
  nightColour: new THREE.Color(0.2, 0.24, 0.34),
  nightShade: new THREE.Color(0.05, 0.06, 0.1),
};

class FlightWorld {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9acfe3);
    this.scene.fog = new AirFog(0xa9d3df, 0.00016);
    // Near plane at 20 cm: a fighter's instrument panel and canopy sit well
    // inside a metre of the pilot's eye, and would otherwise be clipped away.
    // The logarithmic depth buffer keeps precision across the range.
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.02, 20000);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      logarithmicDepthBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.append(this.renderer.domElement);

    this.clock = new THREE.Clock();
    this.keys = new Set();
    // Continuous control from anything that is not the keyboard: the on-screen
    // tilt pad, or the device's own orientation. Merged with the keys each
    // frame rather than replacing them, so a Bluetooth keyboard on an iPad
    // keeps working alongside the touch controls.
    this.stick = { pitch: 0, roll: 0, throttle: 0 };
    // Helicopter handling: false is Stabilised (auto-level, holds a hover), true is Manual.
    this.heliManual = false;
    this.hoverTime = 0;
    this.hoverDone = false;
    // Clock, wind and sky for every lake shaded into the ground; the ocean has
    // its own copies, since a ShaderMaterial clones what it is given.
    this.waterUniforms = {
      waterTime: { value: 0 },
      waterWind: { value: new THREE.Vector2(0, 1) },
      waterState: { value: 1 },
      waterSkyTop: { value: new THREE.Color() },
      waterSkyBottom: { value: new THREE.Color() },
      // Strength of the sun (or moon) glint on lakes; the ocean has its own.
      waterGlint: { value: 10 },
      // How many wave trains the shader sums (the Graphics setting).
      waveLayers: { value: 24 },
      // Foam along lake shores (the Graphics setting; 0 turns it off).
      waterFoam: { value: 1 },
    };
    // Sea state follows the weather's wind; the area's own wind sets the base.
    this.windScale = 1;
    this.cloudShadeUniforms = CLOUD_SHADE_UNIFORMS;
    // Lake sun direction and colours, shared by every lake material so a light
    // preset can regrade them without tracking the materials.
    this.lakeSun = { value: new THREE.Vector3(-45, 75, -30).normalize() };
    this.lakeDeep = { value: new THREE.Color(0x14405e) };
    this.lakeShallow = { value: new THREE.Color(0x2f8fa8) };
    // Where the sun stands relative to the aircraft; see `updateSun`.
    this.sunOffset = new THREE.Vector3(-45, 95, -30);
    this.lightId = "default";
    this.running = false;
    this.paused = false;
    this.cameraMode = "chase";
    this.chaseOrbit = {
      yaw: 0,
      pitch: 0,
      targetYaw: 0,
      targetPitch: 0,
      dragging: false,
      pointerId: null,
      lastX: 0,
      lastY: 0,
      lastInputAt: -Infinity,
    };
    // Looking around from the left seat. Held where you leave it rather than
    // recentred on a timer the way the chase camera is: on final you want to
    // keep your eyes on the runway through the side window, and having the view
    // swing forward again on its own is the opposite of useful.
    this.cockpitView = { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 };
    // Seat position and head motion: local to this browser, never part of the
    // flight, a ghost or a replay.
    this.headFeel = loadHeadFeel();
    this.feel = {
      primed: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, pitch: 0, yaw: 0,
      lastX: 0, lastY: 0, lastZ: 0, velX: 0, velY: 0, velZ: 0, accX: 0, accY: 0, accZ: 0,
      ox: 0, oy: 0, oz: 0, lastAirborne: false, lastSink: 0, lastHeading: 0, turnRate: 0, slip: 0, clock: 0, seatSaved: true,
    };
    this.feelAcc = new THREE.Vector3();
    this.feelQuat = new THREE.Quaternion();
    this.feelEye = new THREE.Vector3();
    this.threshold = { x: 0, z: 0 };
    this.flightData = makeFlightData();
    this.instrumentOptions = { reflections: true, interval: 1 / 20 };
    this.mapData = { base: null, west: 0, north: 0, worldWidth: 0, worldDepth: 0, airports: null, x: 0, z: 0 };
    this.kollsman = 29.92;
    this.navMap = null;
    this.padSeen = false;
    this.hud = null;
    this.startup = null;
    this.avionics = 1;
    this.avionicsTarget = 1;
    this.rpmShown = 0;
    this.checkItems = [];
    this.checkSummary = { done: true, count: 0, total: 0, next: "" };
    this.wantsColdStart = null;
    this.onStartupChange = null;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.aircraftId = "c172";
    this.airportIndex = 0;
    this.airStart = false;
    this.history = [];
    this.state = this.freshState();
    this.terrains = [];
    this.islands = new Map();
    this.worldBounds = null;
    this.mapBounds = null;

    this.buildEnvironment();
    this.plane = this.buildAircraft(AIRCRAFT.c172);
    this.measureAirframe(this.plane);
    this.prepareGear(this.plane);
    this.scene.add(this.plane);
    this.previewOrbit = 0;
    // The setup camera circles the selected area. Areas whose scenery has not
    // been built yet have nothing to circle, so the last built one stays on
    // screen behind the veil the setup screen draws over it.
    this.previewCircuit = REGIONS.find(({ built }) => built).orbit;
    this.bind();
    this.resize();
    // Let construction finish before the first render so the UI and debug
    // handles remain available even if a GPU driver rejects a new asset.
    requestAnimationFrame(() => this.animate());
  }

  freshState() {
    const spec = AIRCRAFT[this.aircraftId] ?? AIRCRAFT.c172;
    return {
      position: new THREE.Vector3(-18, 0.6, 26),
      velocity: 0,
      heading: THREE.MathUtils.degToRad(82),
      pitch: 0,
      roll: 0,
      // Flight path angle: where the aircraft is going, as opposed to where the
      // nose is pointing.
      gamma: 0,
      throttle: 0,
      flaps: 10,
      gear: true,
      // Undercarriage travel: 0 stowed, 1 down and locked.
      gearPosition: 1,
      // Commanded detent versus where the panels actually are. Aerodynamics and
      // geometry both follow the second, so lift and drag arrive as the flaps
      // travel rather than the instant the key is pressed.
      flapPosition: 10,
      aileron: 0,
      // Speedbrake in the air, wheel brakes on the ground.
      airbrake: false,
      verticalSpeed: 0,
      fuel: spec.fuelCapacity,
      engineRunning: true,
      // Pitch attitude the stick holds when it is let go. Zero in normal flight;
      // "Reset on approach" trims it to the approach attitude so a hands-off
      // final stays on the glidepath, and it is cleared at touchdown.
      pitchTrim: 0,
      // Helicopter only: ground velocity, collective lever (0..1), yaw rate
      // and rotor speed (1 is flight speed).
      vx: 0,
      vz: 0,
      collective: 0.58,
      yawRate: 0,
      rotorRpm: 0.5,
    };
  }

  buildEnvironment() {
    const hemi = new THREE.HemisphereLight(0xdaf4ff, 0x6d7258, 2.2);
    this.scene.add(hemi);
    this.hemi = hemi;

    const sun = new THREE.DirectionalLight(0xfff1cf, 4.2);
    sun.position.set(-45, 75, -30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -90;
    sun.shadow.camera.right = 90;
    sun.shadow.camera.top = 90;
    sun.shadow.camera.bottom = -90;
    sun.shadow.camera.far = 400;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun, sun.target);
    // The shadow volume is a few hundred metres across, so it travels with the
    // aircraft instead of sitting over the middle of the ocean.
    this.sun = sun;

    this.addOcean(sun);
    // Built up front so the impact frame has nothing to allocate or compile.
    this.crashEffects = new CrashEffects(this.scene);

    const terrain = new THREE.PlaneGeometry(118, 72, 150, 92);
    terrain.rotateX(-Math.PI / 2);
    const position = terrain.attributes.position;
    const colors = [];
    const color = new THREE.Color();
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const coast = Math.exp(-((x / 50) ** 8 + (z / 27) ** 8));
      const ridgeA = 13 * Math.exp(-(((x - 13) / 23) ** 2 + ((z + 3) / 6) ** 2));
      const ridgeB = 9 * Math.exp(-(((x + 17) / 18) ** 2 + ((z - 4) / 7) ** 2));
      const valleys = 1.4 * Math.sin(x * 0.42) * Math.cos(z * 0.5);
      const y = Math.max(-0.45, coast * (0.35 + ridgeA + ridgeB + valleys * coast) - 0.28);
      position.setY(i, y);
      if (y < 0.05) color.set(0xc4b77a);
      else if (y < 2) color.set(0x5e8a45);
      else if (y < 7) color.set(0x426c3e);
      else color.set(0x5f6e55);
      const shade = 0.9 + Math.sin(x * 1.7 + z * 0.8) * 0.035;
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
    terrain.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    terrain.computeVertexNormals();
    const island = new THREE.Mesh(
      terrain,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    );
    island.receiveShadow = true;
    this.scene.add(island);
    // Stands in until an area's real terrain arrives, and comes back whenever
    // one is released so the menu is never looking at empty sky.
    this.placeholder = island;
    this.island = island;

    this.addHonolulu();
    this.addClouds();
    // The C172's exterior is a downloaded model rather than built geometry, so
    // it is fetched alongside the scenery and swapped in when it lands. Until
    // then the built model flies, which keeps the menu usable on a slow link.
    preloadC172().then((source) => {
      if (source && this.aircraftId === "c172") this.selectAircraft("c172");
    });

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(SKY_RADIUS, 36, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          topColor: { value: new THREE.Color(0x4da8d5) },
          // Matches the fog the ocean fades into, so the two meet without a
          // visible line at the horizon.
          bottomColor: { value: new THREE.Color(0xa9d3df) },
          ...skyUniforms(),
          airSun: { value: new THREE.Vector3(0, 1, 0) },
          airFog: { value: new THREE.Color() },
          cirrusAmount: { value: 1 },
          cirrusDrift: { value: new THREE.Vector2() },
          haloAmount: { value: 1 },
          rayAmount: { value: 1 },
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          uniform vec3 sunDir;
          uniform vec3 glowColor;
          uniform float glowStrength;
          uniform float sunDisc;
          uniform float starAmount;
          uniform vec3 moonDir;
          uniform float moonStrength;
          uniform float horizonFirst;
          uniform vec3 airSun;
          uniform vec3 airFog;
          uniform float cirrusAmount;
          uniform vec2 cirrusDrift;
          uniform float haloAmount;
          uniform float rayAmount;
          varying vec3 vPos;
          ${AIR_GLSL}
          float hash13(vec3 p) {
            p = fract(p * 0.1031);
            p += dot(p, p.zyx + 31.32);
            return fract((p.x + p.y) * p.z);
          }
          float skyHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float skyNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
              mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          void main() {
            #include <logdepthbuf_fragment>
            vec3 d = normalize(vPos);
            float h = d.y * .5 + .5;
            float t = smoothstep(.15, .82, h);
            // Presets run the gradient up from the horizon itself, so a sunset
            // is orange where the sky meets the sea and not half-way up.
            if (horizonFirst > 0.) t = pow(smoothstep(.5, 1., h), horizonFirst);
            // The horizon takes the same haze tint the land fades into.
            vec3 horizon = bottomColor * mix(vec3(1.0), airTint(d, airSun) * airDepthTint(1.0), 1.0 - smoothstep(0.0, 0.45, max(d.y, 0.0)));
            vec3 color = mix(horizon, topColor, t);
            // At the horizon the sky is exactly the haze the far land and sea fade into.
            color = mix(color, airFog * airTint(d, airSun) * airDepthTint(1.0), 1.0 - smoothstep(0.0, 0.1, max(d.y, 0.0)));
            // Light presets only: a warm bloom low on the sun's side of the
            // sky, the sun itself, then stars and the moon. All of it is zero
            // in the area's default light, which leaves the gradient above.
            if (glowStrength > 0.0 || sunDisc > 0.0 || starAmount > 0.0 || moonStrength > 0.0) {
              float toSun = max(dot(d, sunDir), 0.0);
              float low = 1.0 - smoothstep(0.0, 0.55, d.y);
              color += glowColor * glowStrength * (pow(toSun, 5.0) * 0.9 * low + pow(toSun, 40.0) * 0.5 * (1.0 - smoothstep(0.0, 0.7, d.y)));
              color += vec3(1.0, 0.93, 0.8) * sunDisc * smoothstep(0.99985, 0.99996, toSun) * 4.0;
              // Bloom round the disc and a faint 22-degree halo, as light scatters in thin high cloud.
              float halo = smoothstep(0.915, 0.93, toSun) * (1.0 - smoothstep(0.93, 0.965, toSun));
              color += vec3(1.0, 0.9, 0.75) * sunDisc * (pow(toSun, 320.0) * 0.5 + pow(toSun, 36.0) * 0.1 + halo * 0.035 * haloAmount);
              if (starAmount > 0.0 && d.y > 0.0) {
                vec3 p = d * 170.0;
                vec3 cell = floor(p);
                float pick = hash13(cell);
                vec3 centre = vec3(hash13(cell + 7.1), hash13(cell + 13.7), hash13(cell + 29.3)) * 0.5 + 0.25;
                float dist = length(fract(p) - centre);
                float star = step(0.992, pick) * smoothstep(0.34, 0.0, dist) * (0.35 + 0.65 * hash13(cell + 3.3));
                float aboveHorizon = smoothstep(0.03, 0.3, d.y);
                color += vec3(0.85, 0.9, 1.0) * star * starAmount * aboveHorizon * 1.4;
              }
              if (moonStrength > 0.0) {
                float m = dot(d, moonDir);
                color += vec3(0.86, 0.9, 1.0) * moonStrength * (smoothstep(0.99985, 0.99992, m) * 1.6 + pow(max(m, 0.0), 900.0) * 0.35 + pow(max(m, 0.0), 60.0) * 0.05);
              }
            }
            // Crepuscular rays: pale shafts fanning out from a low sun.
            if (rayAmount > 0.0 && sunDisc > 0.0 && sunDir.y < 0.45 && d.y > -0.02) {
              vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
              vec3 above = cross(sunDir, right);
              float angle = atan(dot(d, above), dot(d, right));
              float shafts = skyNoise(vec2(angle * 9.0, 0.5)) * 0.6 + skyNoise(vec2(angle * 23.0, 1.7)) * 0.4;
              shafts = smoothstep(0.38, 0.9, shafts);
              float lowSun = 1.0 - smoothstep(0.04, 0.45, sunDir.y);
              float spread = pow(max(dot(d, sunDir), 0.0), 3.0);
              color += vec3(1.0, 0.8, 0.55) * shafts * spread * lowSun * 0.11 * rayAmount * smoothstep(-0.02, 0.1, d.y);
            }
            // Thin high cirrus: fine streaks stretched along the wind, lit warm
            // on the sun's side, gone at night.
            if (cirrusAmount > 0.0 && d.y > 0.03) {
              vec2 uv = d.xz / (d.y + 0.12) * 1.5 + cirrusDrift;
              float n = skyNoise(uv * vec2(0.8, 3.6)) * 0.6 + skyNoise(uv * vec2(2.1, 8.5) + 4.1) * 0.4;
              float streak = smoothstep(0.5, 0.85, n) * smoothstep(0.03, 0.22, d.y);
              float day = 1.0 - clamp(starAmount * 0.95, 0.0, 1.0);
              float lit = pow(max(dot(d, sunDir), 0.0), 3.0);
              vec3 cirrus = vec3(0.95, 0.97, 1.0) + glowColor * glowStrength * (0.15 + 0.6 * lit);
              color = mix(color, cirrus, streak * 0.3 * cirrusAmount * day);
            }
            gl_FragColor = vec4(color, 1.0);
          }`,
      }),
    );
    this.sky = sky;
    this.scene.add(sky);

    // What the area's own light looks like, kept so the "Default" preset can
    // put it back exactly. Sky and haze colours are refreshed per area by
    // `applyAtmosphere`.
    const ocean = this.ocean.material.uniforms;
    this.lightBase = {
      hemi: { sky: hemi.color.clone(), ground: hemi.groundColor.clone(), intensity: hemi.intensity },
      sun: { color: sun.color.clone(), intensity: sun.intensity },
      sunOffset: this.sunOffset.clone(),
      oceanSun: ocean.sunDirection.value.clone(),
      lakeSun: ocean.sunDirection.value.clone(),
      oceanGlint: ocean.sunIntensity.value,
      exposure: this.renderer.toneMappingExposure,
      sky: { top: new THREE.Color(), bottom: new THREE.Color() },
      fog: { color: new THREE.Color(), density: 0 },
      water: {
        shallow: ocean.shallowColor.value.clone(),
        shelf: ocean.shelfColor.value.clone(),
        deep: ocean.deepColor.value.clone(),
        foam: ocean.foamColor.value.clone(),
        lakeDeep: this.lakeDeep.value.clone(),
        lakeShallow: this.lakeShallow.value.clone(),
      },
    };
    this.nightLights = new NightLights(this);
    this.solids = new Solids();
    this.helipads = new Helipads(this);
    // Flights are recorded quietly; a ghost, when there is one, is replayed against the same clock.
    this.life = new Life(this);
    this.bayScenery = new BayScenery(this);
    this.nyScenery = new NewYorkScenery(this);
    this.groundDetail = new GroundDetail();
    this.trees = new Trees(this);
    this.roads = new Roads(this);
    this.traffic = new Traffic(this, this.roads);
    this.rivers = new Rivers(this);
    this.buildings = new Buildings(this);
    this.cityGlow = new CityGlow(this);
    this.wingman = new Wingman(this, (id) => this.buildAircraft(AIRCRAFT[id]));
    this.recorder = new FlightRecorder();
    this.ghost = new GhostFlight(this, (id) => this.buildAircraft(AIRCRAFT[id]));
    // `?perf=1` only: a developer overlay of frame time and renderer counts.
    this.perf = perfRequested() ? new PerfOverlay(this) : null;
    this.landingLight = new LandingLight(this);
    this.weather = new Weather(this);
    // Aerotow: set while a glider is being pulled up, null otherwise.
    this.tow = null;
    this.tug = new TowTug(this.scene);
    this.vario = 0;
    // Soaring: the lift field the glider flies in, and the cumulus that marks it.
    this.lift = new LiftField(this);
    this.soaringVisuals = new SoaringVisuals(this, this.lift);
    this.liftNow = 0;
    this.liftMode = null;
    this.onLift = null;
    this.liftSeconds = 0;
  }

  /**
   * Keeps the cockpit readable after dark by lifting the aircraft's own
   * materials, and nothing else. A scene-wide ambient light did this once and
   * lit the terrain imagery outside the windows like midday.
   */
  updateCockpitGlow() {
    const level = this.cameraMode === "cockpit" && this.plane ? (this.nightLevel ?? 0) * 0.16 : 0;
    if (level === this.cockpitGlowLevel && this.plane === this.cockpitGlowPlane) return;
    // Back out of an aircraft that has been swapped for another, then apply.
    this.cockpitGlowLevel = level;
    this.cockpitGlowPlane = this.plane;
    this.plane?.traverse((object) => {
      const list = object.material ? [].concat(object.material) : [];
      for (const material of list) {
        if (!material.emissive || material.userData.isLight) continue;
        material.userData.baseEmissive ??= material.emissive.clone();
        material.emissive.copy(material.userData.baseEmissive);
        // Moon and sky light on pale surfaces reads as a grey cockpit; pull them
        // down in the dark (cockpit view only) and restore them by day.
        material.userData.baseColor ??= material.color.clone();
        material.color.copy(material.userData.baseColor);
        if (level > 0 && !material.emissiveMap) material.color.multiplyScalar(1 - (level / 0.16) * 0.5);
        // A faint warm cabin lamp: dim, amber-red, and scaled down for pale
        // surfaces so a white cowl does not glow grey in the dark.
        if (level > 0 && !material.emissiveMap) {
          const c = material.color;
          const pale = Math.max(c.r, c.g, c.b) > 0.6 ? 0.6 : 1;
          material.emissive.setRGB(c.r * 1, c.g * 0.62, c.b * 0.45).multiplyScalar(level * 0.3 * pale).add(material.userData.baseEmissive);
        }
      }
    });
  }

  /** Sets the time of day: one of the Light row's presets, or "default". */
  setLight(id) {
    applyLightPreset(this, id);
  }

  /** Runway lights are drawn bigger and brighter the darker it gets. */
  setRunwayLightBoost(level) {
    this.runwayLightLevel = level;
    this.airports?.group.traverse((object) => {
      if (object.name === "lights" && object.material) object.material.size = 0.4 * (1 + level * 1.8);
    });
  }

  addHonolulu() {
    const city = new THREE.Group();
    const buildingMaterial = new THREE.MeshStandardMaterial({ color: 0xd4d0bf, roughness: 0.82 });
    const hotelMaterial = new THREE.MeshStandardMaterial({ color: 0xe4d6bd, roughness: 0.78 });
    for (let i = 0; i < 150; i += 1) {
      const x = -13 + (i % 25) * 0.8 + Math.sin(i * 5.1) * 0.2;
      const z = 14 + Math.floor(i / 25) * 0.75;
      const h = 0.35 + ((i * 17) % 9) * 0.16;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.34 + (i % 3) * 0.08, h, 0.34 + (i % 4) * 0.05),
        i % 7 === 0 ? hotelMaterial : buildingMaterial,
      );
      mesh.position.set(x, h / 2 + 0.12, z);
      mesh.castShadow = i % 3 === 0;
      city.add(mesh);
    }
    this.city = city;
    this.scene.add(city);
  }

  /**
   * Swaps the resident area. Areas are separate coordinate frames, so this is a
   * teardown and a rebuild rather than an addition: the previous area's meshes,
   * textures and airfields are released before the new ones are fetched.
   */
  async loadScenery(region) {
    // A second area picked while the first is still in flight must not have its
    // scenery half-overwritten by the load it interrupted.
    const token = Symbol(region.id);
    this.sceneryToken = token;
    this.releaseScenery();
    this.region = region;
    this.groundDetail.setUrban(region.id === "new-york" || region.id === "sf-bay", region.id === "new-york" ? 29 : 0);
    this.groundDetail.setShoreRock(region.id === "hawaii" || region.id === "sf-bay" || region.id === "new-york");
    this.groundDetail.setFarmland(region.id === "grand-teton" || region.id === "moab" || region.id === "hawaii");
    this.applyAtmosphere(region);

    try {
      const terrains = await Promise.all(
        region.terrains.map(async (source) => {
          const [metadataResponse, heightResponse] = await Promise.all([
            fetch(asset(source.metadata)),
            fetch(asset(source.heights)),
          ]);
          if (!metadataResponse.ok || !heightResponse.ok) {
            throw new Error(`${source.id} terrain responded ${metadataResponse.status}/${heightResponse.status}`);
          }
          const metadata = await metadataResponse.json();
          const heights = new Float32Array(await heightResponse.arrayBuffer());
          const [samplesX, samplesY] = metadata.samples;
          if (heights.length !== samplesX * samplesY) {
            throw new Error(`${source.id} terrain sample count is invalid`);
          }
          return {
            id: source.id,
            far: Boolean(source.far),
            metadata,
            heights,
            bounds: terrainWorldBounds(metadata),
          };
        }),
      );
      if (this.sceneryToken !== token) return;
      this.terrains = terrains;

      // The first mesh listed carries the area's projection, which is the frame
      // its airports and imagery were baked against.
      const reference = terrains[0];
      this.terrainMetadata = reference.metadata;
      this.terrainHeights = reference.heights;
      const union = (list) => list.reduce(
        ([west, north, east, south], terrain) => [
          Math.min(west, terrain.bounds[0]),
          Math.min(north, terrain.bounds[1]),
          Math.max(east, terrain.bounds[2]),
          Math.max(south, terrain.bounds[3]),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
      );
      this.worldBounds = union(terrains);
      // Far terrain exists to fill the horizon, not to be flown over. Framing
      // the navigation map on it would shrink the surveyed area to a smudge in
      // the middle of two hundred kilometres of context.
      this.mapBounds = union(terrains.filter(({ far }) => !far));

      // The graded airfields have to exist before the terrain mesh is built so
      // that the visible ground and the surface the aircraft rolls along are
      // generated from exactly the same height function.
      const airportData = await loadAirports(region.airports).catch((error) => {
        console.warn("Airport data unavailable; flying without airfields.", error);
        return null;
      });
      if (this.sceneryToken !== token) return;
      if (airportData) this.airfieldGround = new AirfieldGround(airportData.airports);

      for (const terrain of terrains) {
        const { metadata, heights, bounds } = terrain;
        const [samplesX, samplesY] = metadata.samples;
        const [worldWidth, worldDepth] = metadata.worldSize;
        const centreX = (bounds[0] + bounds[2]) / 2;
        const centreZ = (bounds[1] + bounds[3]) / 2;
        const geometry = new THREE.PlaneGeometry(worldWidth, worldDepth, samplesX - 1, samplesY - 1);
        geometry.rotateX(-Math.PI / 2);
        const position = geometry.attributes.position;
        // Shared with `sampleTerrain`, so the surface the decals and the flight
        // model see is the surface that was drawn.
        // Inland areas have no coastline to reconcile, so no apron either.
        const nearShore = region.sea
          ? nearShoreMask(heights, samplesX, samplesY, SHORE_APRON_SAMPLES)
          : null;
        terrain.nearShore = nearShore;
        // The hole cut below leaves the far grid overlapping the fine one by up
        // to a cell, and the two disagree about the ground by as much as three
        // hundred metres where the Kaibab escarpment crosses the boundary — a
        // half-kilometre coarse sample cannot follow it. Left alone the overlap
        // floats above the fine mesh as a grey shelf. Deferring to the fine
        // grid wherever it has an opinion settles the seam onto one surface.
        const covered = terrain.far ? terrains.filter(({ far }) => !far) : [];
        for (let i = 0; i < position.count; i += 1) {
          const worldX = position.getX(i) + centreX;
          const worldZ = position.getZ(i) + centreZ;
          let natural = drawnSurface(heights[i], metadata.verticalScale);
          for (const fine of covered) {
            const settled = drawnHeightIn(fine, worldX, worldZ);
            if (settled !== null) natural = settled;
          }
          if (nearShore?.[i]) natural = Math.max(natural, WATER_SURFACE);
          position.setY(
            i,
            this.airfieldGround
              ? this.airfieldGround.heightAt(worldX, worldZ, natural)
              : natural,
          );
        }
        if (terrain.far) openTerrainHole(geometry, centreX, centreZ, terrains.filter((t) => !t.far));
        geometry.computeVertexNormals();
        // Surveyed elevation travels with the mesh so the shader can tell
        // photographed sea from photographed shadow. See `shadeShoreline`.
        geometry.setAttribute("elevation", new THREE.BufferAttribute(heights.slice(), 1));

        const island = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            color: 0x8e9a76,
            roughness: 0.96,
            metalness: 0,
            // The hole is cut a cell wide so the two meshes overlap rather than
            // crack; the offset settles which of them wins in that overlap.
            ...(terrain.far
              ? { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }
              : {}),
          }),
        );
        island.position.set(centreX, 0, centreZ);
        island.receiveShadow = !terrain.far;
        island.name = terrain.id;
        this.islands.set(terrain.id, island);
        this.scene.add(island);
      }
      this.island = this.islands.values().next().value;
      if (region.sea) {
        terrains.slice(0, 2).forEach((terrain, index) => this.buildShoreDistance(terrain, index));
      }
      // Procedural blocks no longer align once the real georeferenced terrain is active.
      this.city.visible = false;
      this.placeholder.visible = false;

      this.loadImagery(region, token);

      if (airportData) {
        this.airports = new AirportScenery(airportData);
        this.scene.add(this.airports.group);
        this.airports.setClutter(this.graphicsLevel?.apronClutter ?? true);
        this.publishRunways(airportData);
        this.nightLights.build(region, this.terrainMetadata, airportData.airports);
        this.setRunwayLightBoost(this.nightLevel ?? 0);
      }
      this.helipads.build(region, this.terrainMetadata);
      this.helipads.setLevel(this.nightLevel ?? 0);
      this.trees.setBlockers(airportData?.airports, this.helipads.pads);
      this.roads.load(asset(`/land/${region.id}-land.json`));
      this.traffic.clear();
      this.traffic.taxis = region.id === "new-york" ? 0.22 : 0.015;
      this.rivers.load(asset(`/land/${region.id}-land.json`));
      this.buildings.load(region, asset(`/land/${region.id}-land.json`));
      this.life.build(region, airportData?.airports ?? []);
      if (region.scenery) {
        const scenery = region.id === "new-york" ? this.nyScenery : this.bayScenery;
        scenery.setDetail(this.graphicsLevel?.life ?? 1);
        scenery.build(region, this.terrainMetadata, asset(region.scenery));
      }
      updateAirport();
      // The navigation map is drawn from the elevation grids, so it has to be
      // redrawn for the new frame.
      flightMap.ready = false;
    } catch (error) {
      console.warn(`${region.name} scenery could not be loaded.`, error);
    }
  }

  /** Drops everything the previous area put in the scene. */
  releaseScenery() {
    // Surround skirts share their terrain's material, so materials are
    // collected and released once rather than per mesh.
    const materials = new Set();
    const drop = (mesh) => {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      materials.add(mesh.material);
    };
    for (const island of this.islands.values()) drop(island);
    this.islands.clear();
    for (const mesh of this.scene.children.filter(({ name }) => name?.startsWith("scenery-"))) {
      drop(mesh);
    }
    for (const material of materials) {
      // `alphaMap` is the shared feather mask, which outlives any one area.
      material.map?.dispose();
      material.dispose();
    }
    if (this.airports) {
      this.scene.remove(this.airports.group);
      this.airports.dispose?.();
      this.airports = null;
    }
    this.nightLights?.clear();
    this.helipads?.clear();
    this.life?.clear();
    this.bayScenery?.clear();
    this.nyScenery?.clear();
    this.trees?.clear();
    this.roads?.clear();
    this.rivers?.clear();
    this.buildings?.clear();
    this.airfieldGround = null;
    this.seam = null;
    this.terrains = [];
    this.worldBounds = null;
    this.mapBounds = null;
    this.terrainMetadata = null;
    this.terrainHeights = null;
    // The shore-distance fields are built per area and live in the ocean's
    // uniforms rather than on any mesh, so nothing else would reclaim them.
    for (const key of ["shoreMapA", "shoreMapB"]) {
      const uniform = this.ocean.material.uniforms[key];
      uniform.value?.dispose();
      uniform.value = null;
    }
    this.ocean.material.uniforms.shoreCount.value = 0;
    this.placeholder.visible = true;
  }

  /** Sea, sky and haze for the resident area. */
  applyAtmosphere(region) {
    const { top, bottom, fog } = region.air;
    // Each area's air has its own character: Hawaii's is humid, the desert's dry.
    const density = region.air.density * (AIR_CHARACTER[region.id] ?? 1);
    this.scene.fog.color.setHex(fog);
    this.scene.fog.density = density;
    this.sky.material.uniforms.topColor.value.setHex(top);
    this.sky.material.uniforms.bottomColor.value.setHex(bottom);
    this.lightBase.sky.top.setHex(top);
    this.lightBase.sky.bottom.setHex(bottom);
    this.lightBase.fog.color.setHex(fog);
    this.lightBase.fog.density = density;
    const wind = surfaceWind(region);
    const water = this.waterUniforms;
    water.waterSkyTop.value.setHex(top);
    water.waterSkyBottom.value.setHex(bottom);
    water.waterWind.value.copy(wind.direction);
    this.windScale = wind.scale;
    const ocean = this.ocean.material.uniforms;
    ocean.skyTop.value.setHex(top);
    ocean.skyBottom.value.setHex(bottom);
    ocean.windDirection.value.copy(wind.direction);
    this.applySeaState();
    this.ocean.visible = Boolean(region.sea);
    this.clouds.position.y = region.cloudBase ?? 0;
    if (this.weather.extra) this.weather.extra.position.y = (region.cloudBase ?? 0) + 40;
    this.weather.updateWindDirection();
    this.lift.reset();
    // The chosen time of day is graded against this area's colours.
    this.setLight(this.lightId);
  }

  /** Applies the baked USGS orthoimagery to the terrain and each airfield. */
  async loadImagery(region, token) {
    let manifest;
    try {
      const response = await fetch(asset("/imagery/manifest.json"));
      if (!response.ok) return;
      manifest = await response.json();
    } catch {
      return;
    }

    const loader = new THREE.TextureLoader();
    const load = (name) =>
      new Promise((resolve, reject) => loader.load(asset(`/imagery/${name}.jpg`), resolve, undefined, reject));

    // One manifest covers every area, so take only the layers belonging to the
    // one being loaded.
    for (const layer of manifest.layers.filter(({ region: id }) => id === region.id)) {
      let texture;
      try {
        texture = await load(layer.name);
      } catch {
        continue;
      }
      // Each texture takes a network round trip, so the area can have been
      // swapped out from under this loop between any two of them.
      if (this.sceneryToken !== token) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(this.quality?.anisotropy ?? 16, this.renderer.capabilities.getMaxAnisotropy());
      // Below High the photographs are drawn smaller: a quarter of the memory at half the side.
      const cap = this.textureCap();
      const side = Math.max(texture.image.width, texture.image.height);
      if (cap && side > cap) {
        const scale = cap / side;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(texture.image.width * scale);
        canvas.height = Math.round(texture.image.height * scale);
        const context = canvas.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(texture.image, 0, 0, canvas.width, canvas.height);
        texture.image = canvas;
        texture.needsUpdate = true;
      }

      const ground = this.islands.get(layer.name);
      if (layer.kind === "ground") {
        if (!ground) continue;
        ground.material.map = texture;
        ground.material.color.set(0xffffff);
        // Nothing inland is near enough to the waterline for the shoreline test
        // to fire, so an area without a coast gets the inland treatment instead.
        if (region.sea) this.shadeShoreline(ground.material);
        else {
          const terrain = this.terrains.find(({ id }) => id === layer.name);
          // Each mosaic is a separate export with its own exposure, so each is
          // measured against its own frame. The detail mesh's figure is kept
          // for the airfield insets, which lie wholly on one side of the line
          // and so have no step of their own to read.
          const offset = region.seam
            ? this.measureSeamOffset(texture.image, layer.bounds, region.seam.worldX)
            : null;
          // How much of this mesh lies east of the line decides how the
          // correction is split between the two sides.
          const [west, , east] = layer.bounds;
          const seam = offset
            ? { offset, share: (east - region.seam.worldX) / (east - west) }
            : null;
          if (seam && !terrain?.far) this.seam = seam;
          this.shadeGround(ground.material, region, terrain, seam);
        }
        this.groundDetail.apply(ground.material);
        if (!this.terrains.find(({ id }) => id === layer.name)?.far) this.trees.addSource(region, layer, texture.image);
        ground.material.needsUpdate = true;
        continue;
      }
      this.scene.add(this.buildImageryDecal(layer, texture, region));
    }
  }

  /**
   * Dissolves photographed sea out of the draped orthophoto so the rendered
   * ocean takes over at the real waterline.
   *
   * The elevation grid behind the terrain resolves a sample every 140 m, while
   * the photograph resolves one every 18 m. Wherever those two disagree about
   * where the shore is — and along a fractal coastline they disagree constantly
   * — a cell the survey calls land carries a photograph of open water, and the
   * result is the ragged navy staircase that used to edge the island. Deciding
   * per fragment from the photograph itself moves the visible waterline onto
   * the finer of the two sources.
   *
   * Colour alone cannot make the call: a shaded windward valley is every bit as
   * dark and nearly as blue as deep water, and a purely photometric test eats
   * the whole Koʻolau range. Water is therefore only ever removed near the
   * waterline, where the survey agrees it is plausible.
   */
  shadeShoreline(material) {
    // Fully transparent fragments are dropped rather than blended so they leave
    // the depth buffer alone and the ocean beneath them stays addressable.
    material.transparent = true;
    material.alphaTest = 0.02;
    // Programs are cached on the material's parameters, which say nothing about
    // an injected shader, so the key has to declare the injection itself.
    material.customProgramCacheKey = () => "shoreline";
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute float elevation;
          varying float vElevation;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vElevation = elevation;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying float vElevation;`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          {
            // Wet sand: the strip of ground just above the waterline is darker.
            diffuseColor.rgb *= mix(1.0, 0.7, smoothstep(1.2, 2.0, vElevation) * (1.0 - smoothstep(3.0, 6.0, vElevation)));
            // The thresholds below were read off the JPEG, so the comparison is
            // made on gamma-encoded values rather than the linear ones the rest
            // of the shader works in.
            vec3 photo = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545));
            float luma = dot(photo, vec3(0.299, 0.587, 0.114));
            float peak = max(photo.r, max(photo.g, photo.b));

            // Outside the flown footprint the mosaic is filled with black.
            float nodata = 1.0 - smoothstep(0.05, 0.09, peak);
            // Water absorbs red first and green second, so open sea is the one
            // thing in the frame that is dark and strongly blue-led. Foliage in
            // shadow is dark but green-led; wet sand and cloud shadow are dark
            // but grey.
            float blueLed = smoothstep(0.0, 0.03, photo.b - photo.g)
              * smoothstep(0.30, 0.50, (photo.b - photo.r) / max(photo.b, 0.004));
            // Reef turquoise stays: it is bright, and it reads far better than
            // anything the water shader can invent at that scale.
            float dark = 1.0 - smoothstep(0.306, 0.439, luma);
            float sea = max(nodata, blueLed * dark);

            // Only near the waterline. Ten metres clears every beach, harbour
            // and reef flat; by thirty the photograph is trusted outright.
            sea *= 1.0 - smoothstep(10.0, 30.0, vElevation);
            diffuseColor.a *= 1.0 - sea;
          }`,
        );
    };
  }

  /**
   * Measures a mosaic's exposure step across a state line, in 0–255 levels.
   *
   * NAIP is flown per state, so an area straddling a border gets two exposures
   * butted together. How big the step is cannot be assumed — Nevada is brighter
   * than California over Tahoe, Idaho is darker than Wyoming over the Tetons —
   * and it cannot be taken from block means either, because the land genuinely
   * differs across a border: measuring Tahoe in 2.6 km blocks reports anything
   * from 25 to 70 levels depending on where the blocks fall, most of it the
   * Carson Range rather than the camera.
   *
   * So the step is read as a discontinuity. For each row, the median of a short
   * run either side of the line; then the median of those differences. Short
   * runs keep the land comparable, and the medians reject the rows where it is
   * not.
   */
  measureSeamOffset(image, bounds, seamWorldX) {
    const [west, , east] = bounds;
    const column = Math.round(((seamWorldX - west) / (east - west)) * (image.width - 1));
    const RUN = 30;
    const GAP = 3;
    if (column - GAP - RUN < 0 || column + GAP + RUN >= image.width) return null;

    const canvas = document.createElement("canvas");
    canvas.width = RUN * 2;
    canvas.height = image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, column - GAP - RUN, 0, RUN, image.height, 0, 0, RUN, image.height);
    context.drawImage(image, column + GAP, 0, RUN, image.height, RUN, 0, RUN, image.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);

    const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];
    const differences = [[], [], []];
    for (let row = 0; row < image.height; row += 1) {
      const side = [[[], [], []], [[], [], []]];
      let water = 0;
      for (let k = 0; k < RUN * 2; k += 1) {
        const offset = (row * canvas.width + k) * 4;
        const half = k < RUN ? 0 : 1;
        const [r, g, b] = [data[offset], data[offset + 1], data[offset + 2]];
        if (b > g && b > r) water += 1;
        side[half][0].push(r);
        side[half][1].push(g);
        side[half][2].push(b);
      }
      // A row that is mostly lake says nothing about how the land was exposed.
      if (water > RUN * 0.4) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        differences[channel].push(median(side[1][channel]) - median(side[0][channel]));
      }
    }
    if (differences[0].length < image.height * 0.15) return null;
    return differences.map(median);
  }

  /**
   * Fixes up a draped orthophoto: the mosaic's exposure seams, and any lake
   * that is better shaded than photographed. Both are per-area, and both are
   * skipped entirely when the area needs neither.
   *
   * **Seams.** NAIP is flown per state, so an area straddling a state line gets
   * two exposures butted together. Over Lake Tahoe the California/Nevada line
   * runs down the middle of the box and the join is a hard vertical step of
   * about thirty-five levels in every channel. The correction is a subtraction
   * rather than a gain because that is what the measurement says: the two sides
   * differ in mean by thirty-odd levels while their standard deviations match
   * within ten percent, so the exposure is offset, not scaled. A gain that
   * matched the means would flatten Nevada's contrast by a third.
   *
   * **Lakes.** The orthophoto over Tahoe is the worst frame in any of the
   * mosaics: vertical scan banding, that exposure step through the middle, and
   * a scatter of sun-glare blooms, all draped on a perfectly flat surface with
   * nothing to distract from any of it. The survey is what identifies the water
   * — a lake is the one part of a mountain DEM that is exactly level — so
   * fragments within a couple of metres of the known surface get a calm alpine
   * surface instead of the photograph.
   */
  shadeGround(material, region, terrain, seam) {
    const lake = region.waterLevelM && !terrain?.far ? region.waterLevelM : null;
    if (!seam && !lake) return;
    material.customProgramCacheKey = () => `ground:${seam ? "seam" : ""}:${lake ? "lake" : ""}`;
    material.onBeforeCompile = (shader) => {
      if (seam) {
        shader.uniforms.seamX = { value: region.seam.worldX };
        shader.uniforms.seamFeather = { value: region.seam.feather };
        shader.uniforms.seamOffset = {
          value: new THREE.Vector3(...seam.offset.map((level) => level / 255)),
        };
        shader.uniforms.seamShare = { value: seam.share };
      }
      if (lake) {
        shader.uniforms.lakeLevel = { value: lake };
        shader.uniforms.lakeDeep = this.lakeDeep;
        shader.uniforms.lakeShallow = this.lakeShallow;
        // Lakes in the area's own light keep the glint direction they have
        // always had; presets set their own through `applyLightPreset`.
        if (this.lightId === "default") {
          this.lightBase.lakeSun.copy(this.sun.position).normalize();
          this.lakeSun.value.copy(this.lightBase.lakeSun);
        }
        shader.uniforms.lakeSun = this.lakeSun;
        // Shared with the ocean, so every lake follows the same clock, wind
        // and sky without the ground materials having to be tracked.
        Object.assign(shader.uniforms, this.waterUniforms);
      }
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vGround;
          ${lake ? "attribute float elevation;\n          varying float vElevation;" : ""}`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vGround = (modelMatrix * vec4(position, 1.0)).xyz;
          ${lake ? "vElevation = elevation;" : ""}`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vGround;
          ${seam ? "uniform float seamX;\n          uniform float seamFeather;\n          uniform vec3 seamOffset;\n          uniform float seamShare;" : ""}
          ${lake ? `uniform float lakeLevel;
          uniform vec3 lakeDeep;
          uniform vec3 lakeShallow;
          uniform vec3 lakeSun;
          uniform float waterGlint;
          uniform float waterTime;
          uniform vec2 waterWind;
          uniform float waterState;
          uniform float waterFoam;
          uniform vec3 waterSkyTop;
          uniform vec3 waterSkyBottom;
          varying float vElevation;
          ${WATER_GLSL}` : ""}`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          ${seam ? `{
            // Both sides move, in proportion to how much of the frame the other
            // one covers, so the step closes without dragging the whole scene
            // to whichever exposure happens to be on the smaller side of the
            // line. The offset was read off eight-bit pixels, so it is applied
            // to the gamma-encoded value rather than the linear one.
            float east = smoothstep(seamX - seamFeather, seamX + seamFeather, vGround.x);
            float amount = mix(seamShare, seamShare - 1.0, east);
            vec3 photo = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545));
            diffuseColor.rgb = pow(clamp(photo + seamOffset * amount, 0.0, 1.0), vec3(2.2));
          }` : ""}
`,
        );
      if (lake) {
        // The lake replaces the lit photograph rather than the photograph
        // itself: its sky reflection and sun glint are light leaving the
        // surface, which the ground's diffuse lighting would only dim.
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `{
            // Two metres of tolerance covers the survey's own noise over water
            // without reaching the shelving ground at the edge.
            float water = 1.0 - smoothstep(1.0, 3.0, abs(vElevation - lakeLevel));
            if (water > 0.0) {
              vec3 V = normalize(cameraPosition - vGround);
              vec2 p = vGround.xz;
              // A lake has no swell: fetch-limited chop, twelve metres down.
              float gust = waveGust(p, waterWind, waterTime);
              float roughness;
              float crest;
              vec3 N = waveNormal(p, waterTime, waterWind, 1.2, waterState, gust, roughness, crest);
              // The shallows show only where the bed has started to rise, which
              // the survey reports as the surface creeping above true level.
              float shelf = smoothstep(0.0, 1.6, vElevation - lakeLevel);
              // Broad mottling so open water is never one flat tone.
              vec3 body = mix(lakeDeep, lakeShallow, shelf)
                * (0.9 + 0.2 * waveNoise(p * 0.004 + waterTime * 0.004));
              vec3 surface = waterLight(body, N, V, roughness,
                waterSkyTop, waterSkyBottom, lakeSun, waterGlint);
              // Gentle lapping where the lake meets the shore, only as lively
              // as the lake is rough.
              float edge = smoothstep(0.02, 0.3, water) * (1.0 - smoothstep(0.3, 0.8, water));
              float lap = smoothstep(0.4, 0.8, waveNoise(p * 0.4 - vec2(0.0, waterTime * 0.12))
                + 0.25 * sin(waterTime * 0.9 + p.x * 0.07 + p.y * 0.05));
              surface = mix(surface, vec3(0.9, 0.94, 0.95), edge * lap * (0.3 + 0.3 * waterState) * waterFoam);
              outgoingLight = mix(outgoingLight, surface, water);
            }
            // Wet sand: the strip of ground just above the waterline is darker.
            float above = vElevation - lakeLevel;
            outgoingLight *= mix(1.0, 0.72, smoothstep(2.6, 3.2, above) * (1.0 - smoothstep(4.0, 6.5, above)));
          }
          #include <opaque_fragment>`,
        );
      }
    };
  }

  /**
   * A ground-conforming patch of high-resolution imagery. It follows the same
   * height function as the terrain, so it drapes over the graded airfield and
   * the natural ground around it alike.
   */
  buildImageryDecal(layer, texture, region) {
    const [west, north, east, south] = layer.bounds;
    const centreX = (west + east) / 2;
    const centreZ = (north + south) / 2;
    const segments = 192;
    const geometry = new THREE.PlaneGeometry(east - west, south - north, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    // RGBA vertex colours. The photograph is kept over dry land and over graded
    // pavement — including a runway built out on a reef — but dissolved over
    // open water, where the simulated sea reads far better than the near-black
    // deep water a colour-infrared orthophoto records.
    const tint = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i) + centreX;
      const z = position.getZ(i) + centreZ;
      // Following the drawn surface sinks the inset with the sea bed instead of
      // leaving it hovering at the waterline over open water.
      position.setY(i, this.getSurfaceHeight(x, z) + 0.005);
      const land = THREE.MathUtils.smoothstep(
        this.sampleElevation(x, z),
        WATERLINE_METRES,
        WATERLINE_METRES + 3,
      );
      const paved = this.airfieldGround
        ? THREE.MathUtils.smoothstep(this.airfieldGround.coverageAt(x, z), 0.35, 0.8)
        : 0;
      tint.set([1, 1, 1, Math.max(land, paved)], i * 4);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(tint, 4));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: texture,
        vertexColors: true,
        // The inset is a separate NAIP export, so its exposure never quite
        // matches the island mosaic or the water plane. Fading the border out
        // hides both joins.
        alphaMap: this.featherTexture(),
        transparent: true,
        roughness: 0.96,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.position.set(centreX, 0, centreZ);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    mesh.name = `scenery-imagery-${layer.name}`;
    // An inset lies wholly on one side of a state line, so correcting it the
    // same way as the ground keeps a Nevada airfield from sitting thirty levels
    // brighter than the ground now balanced around it.
    if (region?.seam && this.seam) this.shadeGround(mesh.material, region, null, this.seam);
    return mesh;
  }

  /** Soft-edged alpha mask shared by every imagery inset. */
  featherTexture() {
    if (this.feather) return this.feather;
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    context.fillStyle = "#000";
    context.fillRect(0, 0, size, size);
    context.filter = `blur(${size * 0.045}px)`;
    context.fillStyle = "#fff";
    const inset = size * 0.075;
    context.fillRect(inset, inset, size - inset * 2, size - inset * 2);
    this.feather = new THREE.CanvasTexture(canvas);
    return this.feather;
  }

  /** Exposes every paved runway end to the departure picker and the nav map. */
  publishRunways(airportData) {
    for (const airport of AIRPORTS) {
      const source = airportData.airports.find(({ code }) => code === airport.code);
      if (!source) continue;
      airport.ends = [];
      airport.lines = [];
      for (const runway of source.runways) {
        if (runway.water) continue;
        airport.lines.push([...runway.ends[0].world, ...runway.ends[1].world]);
        for (const end of runway.ends) {
          const start = this.airports.runwayStart(airport.code, end.ident);
          if (start) airport.ends.push({ ident: end.ident, ...start });
        }
      }
      airport.ends.sort((a, b) => a.ident.localeCompare(b.ident, undefined, { numeric: true }));
      const preferred = airport.ends.findIndex(({ ident }) => ident === airport.runway);
      airport.selected = preferred === -1 ? 0 : preferred;
      if (airport.ends.length) this.applyRunway(airport, airport.ends[airport.selected]);
    }
    updateAirport();
  }

  applyRunway(airport, end) {
    airport.runway = end.ident;
    airport.x = end.position.x;
    airport.z = end.position.z;
    airport.heading = (THREE.MathUtils.radToDeg(end.heading) + 360) % 360;
    airport.elevation = end.position.y;
  }

  /**
   * Bilinear DEM lookup. `mapSample` turns a raw elevation in metres into a
   * world height and is applied per sample, before interpolation, so callers
   * that want the visible surface and callers that want the flyable surface
   * both stay consistent with the terrain mesh right up to the shoreline. It
   * also receives whether the sample sits inside the shore apron, which the
   * drawn mesh lifts clear of the water plane.
   */
  sampleTerrain(x, z, mapSample, graded = true) {
    if (!this.terrains.length) return 0;
    const terrain = this.terrains.find(({ bounds }) =>
      x >= bounds[0] && x <= bounds[2] && z >= bounds[1] && z <= bounds[3]);
    if (!terrain) {
      const natural = mapSample(0, this.terrainMetadata, 0);
      return graded && this.airfieldGround
        ? this.airfieldGround.heightAt(x, z, natural)
        : natural;
    }
    const { metadata, heights, bounds, nearShore } = terrain;
    const [samplesX, samplesY] = metadata.samples;
    const sampleX = THREE.MathUtils.clamp(
      ((x - bounds[0]) / (bounds[2] - bounds[0])) * (samplesX - 1),
      0,
      samplesX - 1,
    );
    const sampleY = THREE.MathUtils.clamp(
      ((z - bounds[1]) / (bounds[3] - bounds[1])) * (samplesY - 1),
      0,
      samplesY - 1,
    );
    const x0 = Math.floor(sampleX);
    const y0 = Math.floor(sampleY);
    const x1 = Math.min(samplesX - 1, x0 + 1);
    const y1 = Math.min(samplesY - 1, y0 + 1);
    const tx = sampleX - x0;
    const ty = sampleY - y0;
    const i00 = y0 * samplesX + x0;
    const i10 = y0 * samplesX + x1;
    const i01 = y1 * samplesX + x0;
    const i11 = y1 * samplesX + x1;
    const north = THREE.MathUtils.lerp(
      mapSample(heights[i00], metadata, nearShore?.[i00] ?? 0),
      mapSample(heights[i10], metadata, nearShore?.[i10] ?? 0),
      tx,
    );
    const south = THREE.MathUtils.lerp(
      mapSample(heights[i01], metadata, nearShore?.[i01] ?? 0),
      mapSample(heights[i11], metadata, nearShore?.[i11] ?? 0),
      tx,
    );
    const natural = THREE.MathUtils.lerp(north, south, ty);
    return graded && this.airfieldGround
      ? this.airfieldGround.heightAt(x, z, natural)
      : natural;
  }

  /**
   * Height of the ground the aircraft rolls on. Open water is the sea surface,
   * and over an airfield this is the top of the pavement rather than the graded
   * earth underneath it.
   */
  /**
   * Open water at (x, z): the height of its surface, or null on land. The sea
   * is level at zero; a lake sits at its surveyed height.
   */
  /** The roadway height on a landmark bridge's deck or approach, or null away from one. */
  bridgeDeckAt(x, z) {
    return this.bayScenery?.bridges?.deckAt(x, z) ?? this.nyScenery?.bridges?.deckAt(x, z) ?? null;
  }

  waterAt(x, z) {
    const region = this.region;
    if (!region || !this.terrains.length) return null;
    const ground = this.getTerrainHeight(x, z);
    if (region.sea) return ground <= WATER_SURFACE + 0.01 ? 0 : null;
    if (!region.waterLevelM || !this.terrainMetadata) return null;
    const scale = this.terrainMetadata.verticalScale;
    const surface = drawnSurface(region.waterLevelM, scale);
    return Math.abs(ground - surface) < 2 * scale ? surface : null;
  }

  getTerrainHeight(x, z) {
    const ground = this.sampleTerrain(x, z, (metres, metadata) =>
      Math.max(drawnSurface(metres, metadata.verticalScale), WATER_SURFACE));
    const rolling = this.airfieldGround?.rollingHeightAt(x, z, ground) ?? ground;
    // A helipad's flat surface stands in for the slope beneath it.
    return this.helipads?.heightAt(x, z, rolling) ?? rolling;
  }

  /**
   * Height of the ground as it is drawn: the sea bed sits below the surface,
   * except across the shore apron, which the mesh holds at the waterline.
   */
  getSurfaceHeight(x, z) {
    return this.sampleTerrain(x, z, (metres, metadata, nearShore) => {
      const drawn = drawnSurface(metres, metadata.verticalScale);
      return nearShore ? Math.max(drawn, WATER_SURFACE) : drawn;
    });
  }

  /** Raw surveyed elevation in metres, before any airfield grading. */
  sampleElevation(x, z) {
    return this.sampleTerrain(x, z, (metres) => metres, false);
  }


  /**
   * The open ocean. A flat lit plane reads as a sheet of plastic from the air,
   * so the surface is shaded from the cues that actually carry over water: wind
   * waves and the sun glitter off them (see `WATER_GLSL`), depth graded by
   * distance to the nearest land, whitecaps, and surf breaking along the shore.
   */
  addOcean(sun) {
    const direction = sun.position.clone().normalize();
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          shoreMapA: { value: null },
          shoreMapB: { value: null },
          shoreBoundsA: { value: new THREE.Vector4(0, 0, 1, 1) },
          shoreBoundsB: { value: new THREE.Vector4(0, 0, 1, 1) },
          shoreCount: { value: 0 },
          eye: { value: new THREE.Vector3() },
          sunDirection: { value: direction },
          sunIntensity: { value: 10 },
          // Set per area from its reported wind by `applyAtmosphere`.
          windDirection: { value: new THREE.Vector2(0, 1) },
          seaState: { value: 1 },
          time: { value: 0 },
          shallowColor: { value: new THREE.Color(0x35ccb0) },
          shelfColor: { value: new THREE.Color(0x2298b8) },
          deepColor: { value: new THREE.Color(0x1a6392) },
          // The sky dome's own gradient, so the water reflects the sky it sits
          // under. `applyAtmosphere` keeps the two in step.
          skyTop: { value: new THREE.Color(0x4da8d5) },
          skyBottom: { value: new THREE.Color(0xa9d3df) },
          foamColor: { value: new THREE.Color(0xeaf5f6) },
          waveLayers: { value: 24 },
          waterFoam: { value: 1 },
          // Lit towns that streak across the water at night: x, z, radius, strength.
          cityLights: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
          cityLevel: { value: 0 },
        },
      ]),
      vertexShader: `
        #include <common>
        // The renderer uses a logarithmic depth buffer; a custom shader has to
        // opt in or its depth will not compare against anything else.
        #include <logdepthbuf_pars_vertex>
        #include <fog_pars_vertex>
        varying vec3 vWorldPosition;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorldPosition = world.xyz;
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        #include <fog_pars_fragment>
        uniform sampler2D shoreMapA;
        uniform sampler2D shoreMapB;
        uniform vec4 shoreBoundsA;
        uniform vec4 shoreBoundsB;
        uniform float shoreCount;
        uniform vec3 eye;
        uniform vec3 sunDirection;
        uniform float sunIntensity;
        uniform vec2 windDirection;
        uniform float seaState;
        uniform float time;
        uniform vec3 shallowColor;
        uniform vec3 shelfColor;
        uniform vec3 deepColor;
        uniform vec3 skyTop;
        uniform vec3 skyBottom;
        uniform vec3 foamColor;
        uniform vec4 cityLights[6];
        uniform float cityLevel;
        uniform float waterFoam;
        ${CLOUD_SHADE_GLSL}
        varying vec3 vWorldPosition;
        ${WATER_GLSL}

        void main() {
          #include <logdepthbuf_fragment>
          vec3 V = normalize(eye - vWorldPosition);
          vec2 p = vWorldPosition.xz;

          // Open ocean: waves from 250 m swell down to 1.5 m chop.
          float gust = waveGust(p, windDirection, time);
          float roughness;
          float crest;
          vec3 N = waveNormal(p, time, windDirection, 25.0, seaState, gust, roughness, crest);

          // Distance to the nearest land, normalised over six kilometres.
          float shore = 1.0;
          vec2 shoreUvA = (p - shoreBoundsA.xy) / (shoreBoundsA.zw - shoreBoundsA.xy);
          if (shoreCount > 0.5 && shoreUvA.x >= 0.0 && shoreUvA.x <= 1.0 &&
              shoreUvA.y >= 0.0 && shoreUvA.y <= 1.0) {
            shore = texture2D(shoreMapA, shoreUvA).r;
          }
          vec2 shoreUvB = (p - shoreBoundsB.xy) / (shoreBoundsB.zw - shoreBoundsB.xy);
          if (shoreCount > 1.5 && shoreUvB.x >= 0.0 && shoreUvB.x <= 1.0 &&
              shoreUvB.y >= 0.0 && shoreUvB.y <= 1.0) {
            shore = texture2D(shoreMapB, shoreUvB).r;
          }
          // Break the coarse elevation grid up so the shelf edge is not blocky.
          float grain = waveNoise(p * 0.05) * 0.35 + waveNoise(p * 0.011) * 0.65;
          float depth = clamp(shore + (grain - 0.5) * 0.035, 0.0, 1.0);

          // Hawaiʻi's fringing reefs run a few hundred metres to a couple of
          // kilometres out, also about the finest the 140 m elevation grids
          // behind this can resolve.
          vec3 water = mix(shallowColor, shelfColor, smoothstep(0.02, 0.18, depth));
          water = mix(water, deepColor, smoothstep(0.15, 0.55, depth));
          // Broad mottling so open water is never one flat tone.
          water *= 0.92 + 0.16 * waveNoise(p * 0.004 + time * 0.004);

          vec3 color = waterLight(water, N, V, roughness, skyTop, skyBottom,
            sunDirection, sunIntensity);

          // City-light streaks: a lit shore reflects as long, broken columns
          // pointing at the viewer, stronger at a grazing look than from above.
          if (cityLevel > 0.01) {
            float grazing = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0) * 0.8 + 0.2;
            float streaks = 0.0;
            for (int i = 0; i < 6; i++) {
              vec4 c = cityLights[i];
              if (c.w <= 0.0) continue;
              vec2 d = p - c.xy;
              vec2 toEye = normalize(eye.xz - c.xy + vec2(1e-3));
              float eyeAlong = length(eye.xz - c.xy);
              float along = dot(d, toEye);
              float across = dot(d, vec2(-toEye.y, toEye.x));
              float body = exp(-across * across / (c.z * c.z * 0.12))
                * smoothstep(-0.25 * c.z, 0.1 * c.z, along)
                * exp(-max(along, 0.0) / (c.z * 0.9))
                * (1.0 - smoothstep(eyeAlong, eyeAlong + 0.3 * c.z, along));
              // Ripples break the column into glints.
              float ripple = smoothstep(0.35, 1.0, waveNoise(vec2(across * 0.06, along * 0.03) + time * 0.5)
                + 0.5 * dot(N.xz, toEye) * 6.0);
              streaks += body * ripple * c.w;
            }
            color += vec3(1.0, 0.72, 0.4) * streaks * grazing * cityLevel * 0.2;
          }

          // Cloud shadows slide across the water too.
          color *= mix(1.0, cloudShadeWorld(vWorldPosition), 0.85);

          // Whitecaps: the tallest crests of the chop break where the gusts
          // are strongest. Six knots of trade wind only just breaks the odd
          // crest; once the chop is too fine to draw, the caps fade out.
          float capNoise = waveNoise(p * 1.3 + windDirection * time * 0.3);
          float caps = smoothstep(0.7, 0.85, crest * (0.55 + 0.3 * gust) * seaState + capNoise * 0.1);
          caps *= smoothstep(1.1, 1.4, gust * seaState);
          color = mix(color, foamColor, caps * 0.8 * waterFoam);

          // Surf: a broken band of white water along the shoreline.
          float surf = 1.0 - smoothstep(0.0, 0.055, depth);
          float breaking = waveNoise(p * 0.09 - time * 0.05) * 0.6
            + waveNoise(p * 0.32 + time * 0.08) * 0.4;
          float foam = smoothstep(0.5, 0.95, surf * (0.55 + breaking * 0.8));
          color = mix(color, foamColor, clamp(foam, 0.0, 1.0) * mix(0.55, 1.0, waterFoam));

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
      fog: true,
    });

    // Sized so its far corners stay inside the camera's far plane; any larger
    // and the frustum clips the sheet into a visible arc short of the horizon.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000, 1, 1), material);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.12;
    water.name = "ocean";
    this.ocean = water;
    this.scene.add(water);
  }

  /**
   * Distance from every terrain sample to the nearest land, as a texture the
   * ocean shader reads for depth colour and surf. A two-pass chamfer transform
   * over the elevation grid is enough; the source is only a sample every 140 m,
   * so the shader dithers the result rather than trusting the edge exactly.
   */
  buildShoreDistance(terrain, slot) {
    const { metadata, heights, bounds } = terrain;
    const [samplesX, samplesY] = metadata.samples;
    const [worldWidth, worldDepth] = metadata.worldSize;
    const stepX = worldWidth / (samplesX - 1);
    const stepY = worldDepth / (samplesY - 1);
    const diagonal = Math.hypot(stepX, stepY);
    const distance = new Float32Array(samplesX * samplesY);
    const FAR = 1e9;

    for (let i = 0; i < distance.length; i += 1) {
      distance[i] = heights[i] > WATERLINE_METRES ? 0 : FAR;
    }
    const relax = (index, from, cost) => {
      const candidate = distance[from] + cost;
      if (candidate < distance[index]) distance[index] = candidate;
    };
    for (let y = 0; y < samplesY; y += 1) {
      for (let x = 0; x < samplesX; x += 1) {
        const index = y * samplesX + x;
        if (x > 0) relax(index, index - 1, stepX);
        if (y > 0) relax(index, index - samplesX, stepY);
        if (x > 0 && y > 0) relax(index, index - samplesX - 1, diagonal);
        if (x < samplesX - 1 && y > 0) relax(index, index - samplesX + 1, diagonal);
      }
    }
    for (let y = samplesY - 1; y >= 0; y -= 1) {
      for (let x = samplesX - 1; x >= 0; x -= 1) {
        const index = y * samplesX + x;
        if (x < samplesX - 1) relax(index, index + 1, stepX);
        if (y < samplesY - 1) relax(index, index + samplesX, stepY);
        if (x < samplesX - 1 && y < samplesY - 1) relax(index, index + samplesX + 1, diagonal);
        if (x > 0 && y < samplesY - 1) relax(index, index + samplesX - 1, diagonal);
      }
    }

    // One byte per sample across a six-kilometre range, which is finer than the
    // grid it came from.
    const range = 600;
    const data = new Uint8Array(distance.length);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.round(THREE.MathUtils.clamp(distance[i] / range, 0, 1) * 255);
    }
    const texture = new THREE.DataTexture(data, samplesX, samplesY, THREE.RedFormat);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;

    const uniforms = this.ocean.material.uniforms;
    const mapUniform = slot === 0 ? uniforms.shoreMapA : uniforms.shoreMapB;
    const boundsUniform = slot === 0 ? uniforms.shoreBoundsA : uniforms.shoreBoundsB;
    mapUniform.value = texture;
    boundsUniform.value.set(bounds[0], bounds[1], bounds[2], bounds[3]);
    uniforms.shoreCount.value = Math.max(uniforms.shoreCount.value, slot + 1);
  }

  /**
   * Sea state from the area's wind and the weather on top of it: a lake stays
   * glassy in clear air and only ripples up in Windy and Storm; open water
   * builds a real sea.
   */
  applySeaState() {
    const factor = SEA_STATE[this.weather?.id] ?? 1;
    this.ocean.material.uniforms.seaState.value = this.windScale * factor;
    this.waterUniforms.waterState.value = this.windScale * LAKE_CALM * Math.pow(factor, 1.3);
  }

  updateOcean(dt) {
    this.waterUniforms.waterTime.value += dt;
    if (!this.ocean.visible) return;
    const uniforms = this.ocean.material.uniforms;
    uniforms.time.value = this.waterUniforms.waterTime.value;
    uniforms.eye.value.copy(this.camera.position);
    // Keep the finite water sheet under the aircraft across the 175 km
    // inter-island gap; shader coordinates remain absolute world positions.
    this.ocean.position.x = this.camera.position.x;
    this.ocean.position.z = this.camera.position.z;
  }

  /**
   * A 2x2 atlas of soft cumulus puffs. Each cell is built from overlapping
   * lobes so the silhouette is irregular, then the alpha is tightened and the
   * underside darkened, which is what stops a billboard reading as a ball.
   */
  createCloudAtlas() {
    const cell = 256;
    const canvas = document.createElement("canvas");
    canvas.width = cell * 2;
    canvas.height = cell * 2;
    const context = canvas.getContext("2d", { willReadFrequently: true });

    for (let variant = 0; variant < 4; variant += 1) {
      const originX = (variant % 2) * cell;
      const originY = Math.floor(variant / 2) * cell;
      context.save();
      context.beginPath();
      context.rect(originX, originY, cell, cell);
      context.clip();
      const lobes = 26 + Math.floor(Math.random() * 14);
      for (let i = 0; i < lobes; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.pow(Math.random(), 0.55) * cell * 0.19;
        const x = originX + cell / 2 + Math.cos(angle) * distance;
        // Bias lobes upward so the puff is domed on top and flatter beneath.
        const y = originY + cell * 0.56 + Math.sin(angle) * distance * 0.7;
        const radius = cell * (0.08 + Math.random() * 0.12);
        const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, "rgba(255,255,255,.28)");
        gradient.addColorStop(0.42, "rgba(255,255,255,.13)");
        gradient.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = gradient;
        context.fillRect(originX, originY, cell, cell);
      }
      context.restore();
    }

    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    for (let variant = 0; variant < 4; variant += 1) {
      const originX = (variant % 2) * cell;
      const originY = Math.floor(variant / 2) * cell;
      for (let y = 0; y < cell; y += 1) {
        for (let x = 0; x < cell; x += 1) {
          const index = ((originY + y) * canvas.width + originX + x) * 4;
          const nx = (x / cell) * 2 - 1;
          const ny = (y / cell) * 2 - 1;
          // Only trim the outermost ring, so the lobed edge survives.
          const vignette = THREE.MathUtils.clamp(
            (1 - Math.hypot(nx, ny * 0.95)) / 0.28,
            0,
            1,
          );
          // A sub-one exponent lifts the mid densities, so overlapping puffs
          // build a solid core instead of staying hazy.
          const alpha = Math.min(1, Math.pow(data[index + 3] / 255, 0.85) * 1.7) * vignette;
          const shade = 1 - 0.46 * THREE.MathUtils.clamp((y / cell) * 1.5 - 0.36, 0, 1);
          const value = Math.round(255 * shade);
          data[index] = value;
          data[index + 1] = value;
          data[index + 2] = value;
          data[index + 3] = Math.round(alpha * 255);
        }
      }
    }
    context.putImageData(image, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    // The atlas carries a shading factor and a density, not scene colour.
    texture.colorSpace = THREE.LinearSRGBColorSpace;
    texture.anisotropy = 4;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  }

  /**
   * Trade-wind cumulus: every puff is a camera-facing billboard, and the whole
   * field is one instanced draw call that drifts downwind.
   */
  addClouds() {
    const span = 7600;
    const geometry = this.createCloudGeometry(64, span);
    this.buildCloudMaterial(geometry, span);
  }

  /** One field of cumulus as instanced billboards: `count` clouds across `span` units. */
  createCloudGeometry(count, span) {
    const sun = new THREE.Vector3(-45, 95, -30).normalize();
    const lit = new THREE.Color(0xfffdf6);
    const shadow = new THREE.Color(0x6b7e9c);
    const random = (min, max) => min + Math.random() * (max - min);

    const centres = [];
    const offsets = [];
    const scales = [];
    const tints = [];
    const normals = [];
    const rises = [];
    const cells = [];
    const flips = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let c = 0; c < count; c += 1) {
      const centre = new THREE.Vector3(
        random(-span / 2, span / 2),
        random(88, 152),
        random(-span / 2, span / 2),
      );
      const width = random(45, 130);
      const height = width * random(0.5, 0.78);
      const puffs = Math.round(random(34, 56));

      // Two to four lobes give the cloud structure instead of one round mass.
      const lobes = [];
      for (let l = 0; l < 2 + Math.floor(Math.random() * 3); l += 1) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * width * 0.35;
        lobes.push({
          x: Math.cos(angle) * distance,
          z: Math.sin(angle) * distance * 0.7,
          radius: width * random(0.3, 0.5),
          top: random(0.6, 1),
        });
      }

      for (let p = 0; p < puffs; p += 1) {
        const lobe = lobes[Math.floor(Math.random() * lobes.length)];
        const angle = Math.random() * Math.PI * 2;
        const radial = Math.sqrt(Math.random());
        // Cumulus taper: a wide flat base narrowing to a lumpy top.
        const rise = Math.pow(Math.random(), 1.8) * lobe.top;
        const taper = 1 - 0.6 * rise;
        // Heavily overlapping puffs merge into one mass; larger, sparser ones
        // read individually as bubbles.
        const size = width * random(0.4, 0.62) * (1 - 0.18 * rise);
        const flatten = size * (0.62 + 0.34 * rise) * random(0.9, 1.08);
        scales.push(size, flatten);

        // Lift each puff by its own half-height, most strongly at the bottom of
        // the cloud, so the lower edges line up into the flat base that trade
        // cumulus sit on rather than trailing off into fuzz.
        const offset = new THREE.Vector3(
          lobe.x + Math.cos(angle) * radial * lobe.radius * taper,
          rise * height + flatten * 0.42 * (1 - rise),
          lobe.z + Math.sin(angle) * radial * lobe.radius * taper * 0.72,
        );
        centres.push(centre.x, centre.y, centre.z);
        offsets.push(offset.x, offset.y, offset.z);

        // Lit live in the shader from the sun's real direction: each puff keeps
        // which way it faces out of its cloud and how high in it it sits.
        const facingDir = offset.lengthSq() > 1e-6 ? offset.clone().normalize() : up;
        normals.push(facingDir.x, facingDir.y, facingDir.z);
        rises.push(rise);
        const jitter = random(-0.025, 0.025);
        tints.push(1 + jitter, 1 + jitter, 1 + jitter);

        const variant = Math.floor(Math.random() * 4);
        cells.push((variant % 2) * 0.5, Math.floor(variant / 2) * 0.5);
        flips.push(Math.random() < 0.5 ? -1 : 1);
      }
    }

    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.attributes.position);
    geometry.setAttribute("uv", quad.attributes.uv);
    const instanced = (values, size) =>
      new THREE.InstancedBufferAttribute(new Float32Array(values), size);
    geometry.setAttribute("instanceCentre", instanced(centres, 3));
    geometry.setAttribute("instanceOffset", instanced(offsets, 3));
    geometry.setAttribute("instanceScale", instanced(scales, 2));
    geometry.setAttribute("instanceTint", instanced(tints, 3));
    geometry.setAttribute("instanceNormal", instanced(normals, 3));
    geometry.setAttribute("instanceRise", instanced(rises, 1));
    geometry.setAttribute("instanceCell", instanced(cells, 2));
    geometry.setAttribute("instanceFlip", instanced(flips, 1));
    geometry.instanceCount = flips.length;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 120, 0), span);
    return geometry;
  }

  buildCloudMaterial(geometry, span) {
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { map: { value: null }, cloudTint: { value: new THREE.Vector3(1, 1, 1) }, opacity: { value: 0.96 }, drift: { value: new THREE.Vector2() }, span: { value: span }, puffSun: { value: new THREE.Vector3(-0.4, 0.85, -0.27) }, puffSunColor: { value: new THREE.Color(1, 0.99, 0.95) }, puffShadeColor: { value: new THREE.Color(0.42, 0.49, 0.61) }, puffStrength: { value: 1 } },
      ]),
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        #include <fog_pars_vertex>
        attribute vec3 instanceCentre;
        attribute vec3 instanceOffset;
        attribute vec2 instanceScale;
        attribute vec3 instanceTint;
        attribute vec2 instanceCell;
        attribute float instanceFlip;
        attribute vec3 instanceNormal;
        attribute float instanceRise;
        uniform vec3 puffSun;
        uniform vec3 puffSunColor;
        uniform vec3 puffShadeColor;
        uniform float puffStrength;
        varying float vSilver;
        uniform vec2 drift;
        uniform float span;
        varying vec2 vUv;
        varying vec3 vTint;
        void main() {
          // Wrap whole clouds, never individual puffs, or they would tear apart.
          vec3 centre = instanceCentre;
          float halfSpan = span * 0.5;
          centre.x = mod(centre.x + drift.x + halfSpan, span) - halfSpan;
          centre.z = mod(centre.z + drift.y + halfSpan, span) - halfSpan;
          vec4 mvPosition = modelViewMatrix * vec4(centre + instanceOffset, 1.0);
          mvPosition.xy += position.xy * instanceScale;
          vUv = vec2(instanceFlip > 0.0 ? uv.x : 1.0 - uv.x, uv.y) * 0.5 + instanceCell;
          // Bright tops, grey flat bases, and light that follows the sun.
          float facing = dot(instanceNormal, puffSun);
          float lit = clamp(0.5 + 0.5 * facing, 0.0, 1.0);
          lit = mix(lit, 1.0, 0.25 * instanceRise);
          float height = smoothstep(0.0, 0.55, instanceRise);
          float exposure = clamp(lit * (0.45 + 0.55 * height) + 0.15 * instanceRise, 0.0, 1.0);
          vec3 shaded = mix(puffShadeColor, puffSunColor, pow(exposure, 0.8));
          vTint = mix(vec3(1.0), shaded, puffStrength) * instanceTint;
          // Looking toward the sun, thin edges light up silver.
          vec3 viewDir = normalize(transpose(mat3(viewMatrix)) * mvPosition.xyz);
          vSilver = pow(max(dot(viewDir, puffSun), 0.0), 5.0) * (0.35 + 0.65 * (1.0 - height));
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        #include <fog_pars_fragment>
        uniform sampler2D map;
        uniform vec3 cloudTint;
        uniform float opacity;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vSilver;
        uniform vec3 puffSunColor;
        void main() {
          #include <logdepthbuf_fragment>
          vec4 texel = texture2D(map, vUv);
          float alpha = texel.a * opacity;
          if (alpha < 0.004) discard;
          float edge = 1.0 - smoothstep(0.25, 0.85, texel.a);
          vec3 cloudColour = vTint * cloudTint * texel.r + puffSunColor * vSilver * edge * 0.55;
          gl_FragColor = vec4(cloudColour, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    material.uniforms.map.value = this.createCloudAtlas();

    this.clouds = new THREE.Mesh(geometry, material);
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 2;
    this.cloudSpan = span;
    // Trade wind from 078° at 6 kt, so the air travels towards 258°.
    const bearing = THREE.MathUtils.degToRad(258);
    this.cloudDrift = new THREE.Vector2(Math.sin(bearing), -Math.cos(bearing)).multiplyScalar(0.31);
    this.scene.add(this.clouds);
  }

  /**
   * Lens-shaped caps stacked over the summits of Rainier and the Grand Teton:
   * the smooth, still clouds that form where moist wind is lifted over a peak.
   * Built once per area from the cloud puff atlas, flattened and wide, and lit
   * like the cumulus. They do not drift.
   */
  ensureLenticulars() {
    const peaks = {
      rainier: { lat: 46.8523, lon: -121.7603 },
      "grand-teton": { lat: 43.7411, lon: -110.8024 },
    };
    const id = this.region?.id;
    if (this.lenticularFor === id || !this.terrainMetadata) return;
    this.lenticularFor = id;
    if (this.lenticular) {
      this.scene.remove(this.lenticular);
      this.lenticular.geometry.dispose();
      this.lenticular.material.dispose();
      this.lenticular = null;
    }
    const peak = peaks[id];
    if (!peak) return;
    const at = landmarkToWorld(this.terrainMetadata, peak);
    const top = Math.max(this.getTerrainHeight(at.x, at.z), 0);
    const centres = [];
    const offsets = [];
    const scales = [];
    const tints = [];
    const normals = [];
    const rises = [];
    const cells = [];
    const flips = [];
    const caps = 3;
    for (let c = 0; c < caps; c += 1) {
      const height = top + 16 + c * 14;
      const width = 130 - c * 28;
      const puffs = 15;
      for (let p = 0; p < puffs; p += 1) {
        const angle = Math.random() * Math.PI * 2;
        const radial = Math.sqrt(Math.random()) * width * 0.5;
        centres.push(at.x, height, at.z);
        offsets.push(Math.cos(angle) * radial, (Math.random() - 0.5) * 3, Math.sin(angle) * radial * 0.7);
        const size = width * (0.5 + Math.random() * 0.25);
        scales.push(size, size * 0.3);
        tints.push(1, 1, 1);
        normals.push(0, 1, 0);
        rises.push(0.55 + Math.random() * 0.3);
        const variant = Math.floor(Math.random() * 4);
        cells.push((variant % 2) * 0.5, Math.floor(variant / 2) * 0.5);
        flips.push(Math.random() < 0.5 ? -1 : 1);
      }
    }
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.attributes.position);
    geometry.setAttribute("uv", quad.attributes.uv);
    const instanced = (values, size) => new THREE.InstancedBufferAttribute(new Float32Array(values), size);
    geometry.setAttribute("instanceCentre", instanced(centres, 3));
    geometry.setAttribute("instanceOffset", instanced(offsets, 3));
    geometry.setAttribute("instanceScale", instanced(scales, 2));
    geometry.setAttribute("instanceTint", instanced(tints, 3));
    geometry.setAttribute("instanceNormal", instanced(normals, 3));
    geometry.setAttribute("instanceRise", instanced(rises, 1));
    geometry.setAttribute("instanceCell", instanced(cells, 2));
    geometry.setAttribute("instanceFlip", instanced(flips, 1));
    geometry.instanceCount = flips.length;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(at.x, top + 60, at.z), 400);
    // Its own copy of the material, so it can stay put while the cumulus drift.
    const material = this.clouds.material.clone();
    material.uniforms.drift.value = new THREE.Vector2();
    material.uniforms.span.value = 1e6;
    this.lenticular = new THREE.Mesh(geometry, material);
    this.lenticular.frustumCulled = false;
    this.lenticular.renderOrder = 2;
    this.lenticular.visible = !this.weather.preset?.hideCumulus;
    this.scene.add(this.lenticular);
  }

  /** Points the cumulus puffs' light at the live sun (or moon), and warms or cools it with the hour. */
  updateCloudLight(direction) {
    if (!this.clouds) return;
    const u = this.clouds.material.uniforms;
    u.puffSun.value.copy(direction).normalize();
    const sunY = u.puffSun.value.y;
    const day = THREE.MathUtils.smoothstep(sunY, -0.06, 0.18);
    const warm = THREE.MathUtils.clamp(1 - sunY * 1.8, 0, 1) * day;
    // Daylight: white tops warming to gold as the sun drops; shade goes blue-grey, then dusk-blue.
    const c = CLOUD_LIGHT;
    c.dayColour.setRGB(1, 0.99, 0.95).lerp(c.goldColour, warm * 0.8);
    c.dayShade.setRGB(0.42, 0.49, 0.61).lerp(c.duskShade, warm * 0.5);
    u.puffSunColor.value.copy(c.nightColour).lerp(c.dayColour, day);
    u.puffShadeColor.value.copy(c.nightShade).lerp(c.dayShade, day);
    u.puffStrength.value = 1;
    this.ensureLenticulars();
    if (this.lenticular) {
      const l = this.lenticular.material.uniforms;
      l.puffSun.value.copy(u.puffSun.value);
      l.puffSunColor.value.copy(u.puffSunColor.value);
      l.puffShadeColor.value.copy(u.puffShadeColor.value);
      l.cloudTint.value.copy(u.cloudTint.value);
      l.puffStrength.value = 1;
      this.lenticular.visible = this.clouds.visible;
    }
  }

  updateClouds(dt) {
    if (!this.clouds) return;
    const drift = this.clouds.material.uniforms.drift.value;
    drift.addScaledVector(this.cloudDrift, dt);
    // Keep the offset small so the shader's wrap stays precise over long flights.
    drift.x %= this.cloudSpan;
    drift.y %= this.cloudSpan;
  }

  buildC172() {
    const aircraft = new THREE.Group();
    aircraft.name = "C172S";
    const white = new THREE.MeshPhysicalMaterial({
      color: 0xeee9dc,
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.55,
      clearcoatRoughness: 0.24,
    });
    const orange = new THREE.MeshStandardMaterial({ color: 0xcf6328, roughness: 0.38 });
    const navy = new THREE.MeshStandardMaterial({ color: 0x17394e, roughness: 0.35 });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x426f80,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.28,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1,
    });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x202629, roughness: 0.9 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x9ba3a1, roughness: 0.26, metalness: 0.72 });
    const redLight = new THREE.MeshBasicMaterial({ color: 0xff3b26 });
    const greenLight = new THREE.MeshBasicMaterial({ color: 0x42e28b });

    const loft = (rings, material) => {
      const radial = 18;
      const vertices = [];
      const indices = [];
      const normals = [];
      for (const ring of rings) {
        for (let j = 0; j < radial; j += 1) {
          const angle = (j / radial) * Math.PI * 2;
          vertices.push(
            Math.cos(angle) * ring.rx,
            ring.y + Math.sin(angle) * ring.ry,
            ring.z,
          );
        }
      }
      for (let i = 0; i < rings.length - 1; i += 1) {
        for (let j = 0; j < radial; j += 1) {
          const next = (j + 1) % radial;
          const a = i * radial + j;
          const b = i * radial + next;
          const c = (i + 1) * radial + next;
          const d = (i + 1) * radial + j;
          indices.push(a, b, d, b, c, d);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      return mesh;
    };

    // C172S proportions: 8.3 m long, 11 m wingspan, represented at 0.6 world units/metre.
    const fuselage = loft([
      { z: -2.5, rx: 0.08, ry: 0.08, y: 0.05 },
      { z: -2.35, rx: 0.38, ry: 0.34, y: 0.02 },
      { z: -1.72, rx: 0.53, ry: 0.58, y: 0.11 },
      { z: -0.82, rx: 0.62, ry: 0.76, y: 0.28 },
      { z: 0.32, rx: 0.61, ry: 0.78, y: 0.3 },
      { z: 1.05, rx: 0.5, ry: 0.62, y: 0.25 },
      { z: 2.15, rx: 0.27, ry: 0.32, y: 0.22 },
      { z: 2.48, rx: 0.1, ry: 0.13, y: 0.22 },
    ], white);
    aircraft.add(fuselage);

    const makeSurface = (points, thickness, material) => {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
      shape.closePath();
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: true,
        bevelSize: 0.025,
        bevelThickness: 0.025,
        bevelSegments: 2,
      });
      geometry.center();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      return mesh;
    };

    const leftWing = makeSurface([[0, -0.74], [2.74, -0.48], [3.25, 0.42], [0, 0.74]], 0.12, white);
    leftWing.rotation.set(Math.PI / 2, 0, -THREE.MathUtils.degToRad(1.7));
    leftWing.position.set(-1.62, 1.12, -0.04);
    aircraft.add(leftWing);
    const rightWing = leftWing.clone();
    rightWing.position.x = 1.62;
    rightWing.rotation.z = THREE.MathUtils.degToRad(1.7);
    aircraft.add(rightWing);

    const wingStripeL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.018, 0.13), orange);
    wingStripeL.position.set(-1.9, 1.2, 0.42);
    wingStripeL.rotation.z = -THREE.MathUtils.degToRad(1.7);
    aircraft.add(wingStripeL);
    const wingStripeR = wingStripeL.clone();
    wingStripeR.position.x = 1.9;
    wingStripeR.rotation.z *= -1;
    aircraft.add(wingStripeR);

    const makeControl = (name, width, depth, position, material = white) => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.copy(position);
      const surface = new THREE.Mesh(new THREE.BoxGeometry(width, 0.055, depth), material);
      surface.position.z = depth * 0.42;
      surface.castShadow = true;
      pivot.add(surface);
      aircraft.add(pivot);
      return pivot;
    };
    makeControl("aileronL", 1.23, 0.32, new THREE.Vector3(-2.45, 1.15, 0.5));
    makeControl("aileronR", 1.23, 0.32, new THREE.Vector3(2.45, 1.15, 0.5));
    makeControl("flapL", 1.15, 0.42, new THREE.Vector3(-0.95, 1.14, 0.46));
    makeControl("flapR", 1.15, 0.42, new THREE.Vector3(0.95, 1.14, 0.46));

    const tailplane = makeSurface([[0, -0.32], [1.36, -0.18], [1.52, 0.24], [0, 0.35]], 0.08, white);
    tailplane.rotation.x = Math.PI / 2;
    tailplane.position.set(-0.76, 0.51, 2.08);
    aircraft.add(tailplane);
    const tailplaneR = tailplane.clone();
    tailplaneR.position.x = 0.76;
    aircraft.add(tailplaneR);
    makeControl("elevatorL", 1.25, 0.28, new THREE.Vector3(-0.75, 0.52, 2.33));
    makeControl("elevatorR", 1.25, 0.28, new THREE.Vector3(0.75, 0.52, 2.33));

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.16, 1.38);
    finShape.lineTo(0.55, 1.55);
    finShape.lineTo(0.82, 0.12);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.09, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 });
    finGeo.center();
    const fin = new THREE.Mesh(finGeo, white);
    fin.rotation.y = Math.PI / 2;
    fin.position.set(0, 1.0, 1.83);
    fin.castShadow = true;
    aircraft.add(fin);
    const rudderPivot = new THREE.Group();
    rudderPivot.name = "rudder";
    rudderPivot.position.set(0, 1.04, 2.31);
    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 0.32), orange);
    rudder.position.set(0, 0.12, 0.13);
    rudderPivot.add(rudder);
    aircraft.add(rudderPivot);

    const addWindow = (x, y, z, sx, sy, rotationY = 0) => {
      const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), glass);
      windowMesh.position.set(x, y, z);
      windowMesh.rotation.y = rotationY;
      aircraft.add(windowMesh);
    };
    addWindow(-0.57, 0.58, -0.72, 0.62, 0.48, -Math.PI / 2);
    addWindow(0.57, 0.58, -0.72, 0.62, 0.48, Math.PI / 2);
    addWindow(-0.58, 0.59, 0.02, 0.6, 0.5, -Math.PI / 2);
    addWindow(0.58, 0.59, 0.02, 0.6, 0.5, Math.PI / 2);
    const windshieldL = new THREE.Mesh(new THREE.PlaneGeometry(0.51, 0.53), glass);
    windshieldL.position.set(-0.28, 0.62, -1.17);
    windshieldL.rotation.set(-0.13, -0.23, 0);
    aircraft.add(windshieldL);
    const windshieldR = windshieldL.clone();
    windshieldR.position.x = 0.28;
    windshieldR.rotation.y *= -1;
    aircraft.add(windshieldR);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 2.65), orange);
    stripe.position.set(0, 0.08, -0.15);
    stripe.scale.x = 1.01;
    aircraft.add(stripe);
    const lowerStripe = new THREE.Mesh(new THREE.BoxGeometry(1.19, 0.055, 2.9), navy);
    lowerStripe.position.set(0, -0.06, 0);
    aircraft.add(lowerStripe);

    const strutBetween = (a, b, radius = 0.035, material = metal) => {
      const direction = b.clone().sub(a);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
      mesh.castShadow = true;
      aircraft.add(mesh);
      return mesh;
    };
    strutBetween(new THREE.Vector3(-0.5, -0.2, 0.15), new THREE.Vector3(-2.1, 1.1, 0.05), 0.045);
    strutBetween(new THREE.Vector3(0.5, -0.2, 0.15), new THREE.Vector3(2.1, 1.1, 0.05), 0.045);

    const makeWheel = (x, y, z, radius, width) => {
      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.TorusGeometry(radius, width, 8, 18), rubber);
      tire.rotation.y = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.44, radius * 0.44, width * 2.1, 12), metal);
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(tire, hub);
      wheelGroup.position.set(x, y, z);
      aircraft.add(wheelGroup);
      return wheelGroup;
    };
    strutBetween(new THREE.Vector3(-0.42, -0.28, 0.15), new THREE.Vector3(-0.88, -0.83, 0.38), 0.04);
    strutBetween(new THREE.Vector3(0.42, -0.28, 0.15), new THREE.Vector3(0.88, -0.83, 0.38), 0.04);
    makeWheel(-0.9, -0.88, 0.4, 0.2, 0.065);
    makeWheel(0.9, -0.88, 0.4, 0.2, 0.065);
    strutBetween(new THREE.Vector3(0, -0.2, -1.75), new THREE.Vector3(0, -0.74, -2.05), 0.035);
    makeWheel(0, -0.79, -2.08, 0.15, 0.052);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 18), white);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -2.65;
    aircraft.add(spinner);
    const propPivot = new THREE.Group();
    propPivot.name = "propeller";
    propPivot.position.z = -2.86;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.85, 0.045), navy);
    blade.geometry.translate(0, 0, 0);
    propPivot.add(blade);
    aircraft.add(propPivot);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.35, 8), rubber);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.28, -0.38, -1.98);
    aircraft.add(exhaust);

    const leftNav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), redLight);
    leftNav.position.set(-3.2, 1.19, -0.02);
    aircraft.add(leftNav);
    const rightNav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), greenLight);
    rightNav.position.set(3.2, 1.19, -0.02);
    aircraft.add(rightNav);

    aircraft.userData.controls = {
      aileronL: aircraft.getObjectByName("aileronL"),
      aileronR: aircraft.getObjectByName("aileronR"),
      flapL: aircraft.getObjectByName("flapL"),
      flapR: aircraft.getObjectByName("flapR"),
      elevatorL: aircraft.getObjectByName("elevatorL"),
      elevatorR: aircraft.getObjectByName("elevatorR"),
      rudder: aircraft.getObjectByName("rudder"),
      propeller: aircraft.getObjectByName("propeller"),
    };
    aircraft.traverse((node) => {
      if (node.isMesh) node.castShadow = true;
    });
    aircraft.scale.setScalar(AIRCRAFT.c172.modelScale);
    return aircraft;
  }

  buildAircraft(spec) {
    const aircraft = this.buildAirframe(spec);
    // An aircraft's attitude is yaw, then pitch, then roll, each about the body
    // axes left by the one before — Euler order YXZ. Three's default is XYZ,
    // which applies pitch about the *world* X axis instead: fine pointing north,
    // but on any other heading pulling back rolls the aircraft as much as it
    // pitches it. The flight model already works in YXZ; this keeps what is
    // drawn in step with it.
    aircraft.rotation.order = "YXZ";
    return aircraft;
  }

  buildAirframe(spec) {
    if (spec.code === "GLIDER") return buildGliderModel(spec.modelScale);
    if (spec.code === "HELI") return buildHelicopterModel(spec.modelScale);
    if (spec.code === "C172") {
      const source = c172Source();
      return source
        ? buildC172FromModel(source, AIRCRAFT.c172.modelScale)
        : buildC172Model(AIRCRAFT.c172.modelScale);
    }
    if (spec.code === "TBM") {
      const source = tbm930Source();
      return source
        ? buildTbm930FromModel(source, AIRCRAFT.tbm.modelScale)
        : buildTbm930Model(AIRCRAFT.tbm.builtModelScale);
    }
    if (spec.code === "F-35") {
      const source = f35Source();
      return source
        ? buildF35FromModel(source, AIRCRAFT.f35.modelScale)
        : buildF35Model(AIRCRAFT.f35.modelScale);
    }
    if (spec.code === "A380") {
      const source = a380Source();
      return source
        ? buildA380FromModel(source, AIRCRAFT.a380.modelScale)
        : buildA380Model(AIRCRAFT.a380.modelScale);
    }
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: spec.color, roughness: 0.32, metalness: 0.08 });
    const accentMat = new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.42 });
    const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x17313d, roughness: 0.16, metalness: 0.25 });
    const s = spec.scale;
    const jet = spec.code === "A380";

    const fuselage = new THREE.Mesh(
      new THREE.CapsuleGeometry((jet ? 0.42 : 0.24) * s, (jet ? 3.8 : 2.2) * s, 8, 16),
      bodyMat,
    );
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    group.add(fuselage);

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry((jet ? 5.4 : 3.5) * s, 0.08 * s, (jet ? 1.35 : 0.65) * s),
      bodyMat,
    );
    wing.position.z = 0.15 * s;
    wing.castShadow = true;
    group.add(wing);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5 * s, 0.06 * s, 0.5 * s), bodyMat);
    tail.position.z = 1.55 * s;
    group.add(tail);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.7 * s, 0.65 * s), accentMat);
    fin.position.set(0, 0.35 * s, 1.65 * s);
    group.add(fin);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.28 * s, 12, 8), darkMat);
    cockpit.scale.set(1, 0.65, 1.4);
    cockpit.position.set(0, 0.17 * s, -1.1 * s);
    group.add(cockpit);

    const engineCount = jet ? 4 : spec.code === "TBM" ? 1 : 1;
    for (let i = 0; i < engineCount; i += 1) {
      const engine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 0.6 * s, 12),
        darkMat,
      );
      engine.rotation.x = Math.PI / 2;
      if (jet) {
        const side = i < 2 ? -1 : 1;
        const outer = i % 2 ? 1.6 : 0.85;
        engine.position.set(side * outer * s, -0.2 * s, 0.05 * s);
      } else {
        engine.position.set(0, 0, -1.55 * s);
      }
      group.add(engine);
    }

    group.rotation.order = "YXZ";
    group.traverse((node) => {
      if (node.isMesh) node.castShadow = true;
    });
    group.scale.setScalar(spec.modelScale);
    return group;
  }

  bind() {
    window.addEventListener("resize", () => this.resize());
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (event) => {
      if (
        !this.running
        || this.paused
        || !(this.cameraMode === "chase" || this.cameraMode === "cockpit")
        || event.button !== 0
      ) return;

      const orbit = this.chaseOrbit;
      orbit.dragging = true;
      orbit.pointerId = event.pointerId;
      orbit.lastX = event.clientX;
      orbit.lastY = event.clientY;
      orbit.lastInputAt = performance.now();
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-camera-dragging");
      event.preventDefault();
    });
    canvas.addEventListener("pointermove", (event) => {
      const orbit = this.chaseOrbit;
      if (!orbit.dragging || orbit.pointerId !== event.pointerId) return;

      const deltaX = event.clientX - orbit.lastX;
      const deltaY = event.clientY - orbit.lastY;
      orbit.lastX = event.clientX;
      orbit.lastY = event.clientY;
      if (this.cameraMode === "cockpit") {
        // Turning your head, so the sign is inverted against the chase camera:
        // there you swing the camera around the aircraft, here you look left by
        // dragging left. Limits are roughly what a neck allows — far enough to
        // see behind the wing, not so far that lookAt gimbals near vertical.
        const view = this.cockpitView;
        view.targetYaw = THREE.MathUtils.clamp(view.targetYaw + deltaX * 0.005, -2.7, 2.7);
        view.targetPitch = THREE.MathUtils.clamp(view.targetPitch - deltaY * 0.004, -1.1, 1.1);
      } else {
        orbit.targetYaw = THREE.MathUtils.clamp(
          orbit.targetYaw - deltaX * 0.006,
          -Math.PI,
          Math.PI,
        );
        orbit.targetPitch = THREE.MathUtils.clamp(
          orbit.targetPitch + deltaY * 0.0045,
          -0.18,
          1.05,
        );
      }
      orbit.lastInputAt = performance.now();
      event.preventDefault();
    });
    const endCameraDrag = (event) => {
      const orbit = this.chaseOrbit;
      if (!orbit.dragging || orbit.pointerId !== event.pointerId) return;
      orbit.dragging = false;
      orbit.pointerId = null;
      orbit.lastInputAt = performance.now();
      canvas.classList.remove("is-camera-dragging");
    };
    canvas.addEventListener("pointerup", endCameraDrag);
    canvas.addEventListener("pointercancel", endCameraDrag);
    window.addEventListener("keydown", (event) => {
      if (["ArrowUp", "ArrowDown", " "].includes(event.key)) event.preventDefault();
      this.keys.add(event.key.toLowerCase());
      if (event.repeat) return;
      if (event.key.toLowerCase() === "c" && this.running && !mapOpen) toggleCamera();
      if (event.key === "Escape" && mapOpen) closeExpandedMap();
      else if (event.key.toLowerCase() === "p" || event.key === "Escape") togglePause();
      if (event.key.toLowerCase() === "g") this.toggleGear();
      if (event.key.toLowerCase() === "l" && this.running && this.nightLevel > 0.3) {
        showToast(this.landingLight.toggle() ? "Landing light on" : "Landing light off");
      }
      if (event.key.toLowerCase() === "f") this.adjustFlaps(10);
      if (event.key.toLowerCase() === "v") this.adjustFlaps(-10);
      if (event.key.toLowerCase() === "b") this.toggleBrakes();
      if (event.key.toLowerCase() === "t" && this.running) this.releaseTow();
      if (event.key.toLowerCase() === "r" && this.running) rewind();
      if (event.key === "Enter" && this.running && this.startup && !event.target.closest?.("button")) this.advanceStartup();
      if (event.key.toLowerCase() === "k" && this.running) toggleChecklist();
      if (event.key.toLowerCase() === "x" && this.running && this.cameraMode === "cockpit") {
        this.cockpitView.targetYaw = 0;
        this.cockpitView.targetPitch = 0;
        showToast("View centred");
      }
    });
    window.addEventListener("keyup", (event) => {
      const key = event.key.toLowerCase();
      this.keys.delete(key);
      if (["pageup", "pagedown", "home", "end"].includes(key)) this.saveHeadFeel();
    });
    window.addEventListener("gamepadconnected", () => { this.padSeen = true; });
  }

  // ---------------------------------------------------------------------
  // Discrete controls
  //
  // Shared by the keyboard and the on-screen buttons so the two cannot drift
  // apart — the fixed-gear warning and the brake wording are part of the
  // action, not of one input path.
  // ---------------------------------------------------------------------

  toggleGear() {
    if (!this.running) return;
    if (AIRCRAFT[this.aircraftId].code === "C172") {
      showToast("The C172 has fixed landing gear");
      return;
    }
    if (AIRCRAFT[this.aircraftId].fixedGear) {
      showToast("The sailplane's wheel stays down");
      return;
    }
    // Squat switch: with weight on the wheels the gear will not retract, as on
    // the real thing. A G pressed a moment before liftoff (or a thumb brushing
    // the touch button) used to drop the aircraft onto its belly. Lowering the
    // gear is always allowed.
    if (this.state.gear && !this.airborne) {
      showToast("Gear stays down on the ground");
      return;
    }
    this.state.gear = !this.state.gear;
  }

  adjustFlaps(step) {
    if (!this.running) return;
    this.state.flaps = THREE.MathUtils.clamp(this.state.flaps + step, 0, 30);
  }

  toggleBrakes() {
    if (!this.running) return;
    this.state.airbrake = !this.state.airbrake;
    // The same control is wheel brakes on the ground and a speedbrake in the
    // air, so it has to say which one it just did.
    const ground = !this.airborne;
    const brake = AIRCRAFT[this.aircraftId].glider ? "Airbrakes" : "Speedbrake";
    showToast(this.state.airbrake
      ? (ground ? "Wheel brakes on" : `${brake} extended`)
      : (ground ? "Wheel brakes released" : `${brake} retracted`));
  }

  /** Pushes a graphics level into everything it governs. High is what the game always was. */
  applyQuality(level, id) {
    this.qualityLevel = id;
    this.quality = level;
    this.pixelRatioCap = level.pixelRatio;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, level.pixelRatio) * (level.renderScale ?? 1));
    this.camera.far = level.far;
    this.camera.updateProjectionMatrix();
    // The dome must stay inside the far plane or its edge shows as a blob.
    this.sky?.scale.setScalar(Math.min(1, (level.far * 0.9) / SKY_RADIUS));
    // Medium redraws the shadow map every other frame; High and Low leave it automatic.
    this.shadowEvery = level.shadowEvery ?? 1;
    this.renderer.shadowMap.autoUpdate = this.shadowEvery === 1;
    const sun = this.sun;
    const shadows = level.shadowMap > 0;
    if (sun.castShadow !== shadows) sun.castShadow = shadows;
    if (shadows && sun.shadow.mapSize.x !== level.shadowMap) {
      sun.shadow.mapSize.set(level.shadowMap, level.shadowMap);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    for (const island of this.islands.values()) {
      const map = island.material.map;
      if (map && map.anisotropy !== level.anisotropy) {
        map.anisotropy = Math.min(level.anisotropy, this.renderer.capabilities.getMaxAnisotropy());
        map.needsUpdate = true;
      }
    }
    this.instrumentOptions.reflections = level.glassReflections !== false;
    this.instrumentOptions.interval = level.instrumentInterval ?? 1 / 20;
    this.nightLights.setDensity(level.nightLights);
    this.nightLights.setStreaks(level.waterGlints ?? 1);
    this.waterUniforms.waveLayers.value = level.waveLayers ?? 24;
    this.waterUniforms.waterFoam.value = level.waterFoam ?? 1;
    this.ocean.material.uniforms.waterFoam.value = level.waterFoam ?? 1;
    this.ocean.material.uniforms.waveLayers.value = level.waveLayers ?? 24;
    this.life.setDensity(level.life);
    this.life.setWakes(level.waterWakes ?? 1);
    this.groundDetail.setLevel(level.detail ?? 1);
    this.trees.setLevel(level.trees ?? 1, level.treeReach ?? 1);
    this.buildings.setLevel({ reach: level.buildingReach ?? 400, keep: level.buildingKeep ?? 1 });
    this.roads.setLevel({ reach: level.roadReach ?? 500, marks: level.roadMarks ?? true, lamps: level.roadLamps ?? 1, cars: level.roadCars ?? 1 });
    this.traffic.setLevel(level.roadCars ?? 1);
    this.cityGlow.setLevel(level.nightLights ?? 1);
    this.rivers.setLevel({ reach: level.riverReach ?? 1500, banks: level.riverBanks ?? true });
    this.graphicsLevel = level;
    this.airports?.setClutter(level.apronClutter ?? true);
    this.bayScenery.setDetail(level.life);
    this.nyScenery.setDetail(level.life);
    this.weather.setRainScale(level.rain);
    this.resize();
  }

  /** The largest side a photographed texture may have at this level; 0 is no limit. */
  textureCap() {
    return this.quality?.textureCap ?? 0;
  }

  resize() {
    const { clientWidth, clientHeight } = this.container;
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(clientWidth, clientHeight, false);
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.resetChaseOrbit(true);
    this.renderer.domElement.classList.toggle(
      "is-camera-orbitable",
      this.running && (mode === "chase" || mode === "cockpit"),
    );
    this.camera.near = mode === "cockpit" ? 0.012 : 0.1;
    this.camera.fov = mode === "cockpit" ? 82 : 58;
    this.camera.updateProjectionMatrix();
  }

  resetChaseOrbit(immediate = false) {
    this.cockpitView.targetYaw = 0;
    this.cockpitView.targetPitch = 0;
    if (immediate) {
      this.cockpitView.yaw = 0;
      this.cockpitView.pitch = 0;
    }
    const orbit = this.chaseOrbit;
    orbit.targetYaw = 0;
    orbit.targetPitch = 0;
    orbit.lastInputAt = -Infinity;
    if (immediate) {
      orbit.yaw = 0;
      orbit.pitch = 0;
    }
    if (orbit.pointerId !== null && this.renderer.domElement.hasPointerCapture(orbit.pointerId)) {
      this.renderer.domElement.releasePointerCapture(orbit.pointerId);
    }
    orbit.dragging = false;
    orbit.pointerId = null;
    this.renderer.domElement.classList.remove("is-camera-dragging");
  }

  selectAircraft(id) {
    this.resetChaseOrbit(true);
    this.aircraftId = id;
    this.scene.remove(this.plane);
    this.plane = this.buildAircraft(AIRCRAFT[id]);
    this.measureAirframe(this.plane);
    this.prepareGear(this.plane);
    this.scene.add(this.plane);
    // The A380's exterior is a downloaded model as well, but at twenty
    // megabytes it is fetched when the aircraft is picked rather than at boot
    // alongside the C172's. Until it lands the built airframe stands in.
    if (id === "a380" && !a380Source()) {
      preloadA380().then(() => this.upgradeAirframe());
    } else if (id === "f35" && !f35Source()) {
      preloadF35().then(() => this.upgradeAirframe());
    } else if (id === "tbm" && !tbm930Source()) {
      preloadTbm930().then(() => this.upgradeAirframe());
    }
  }

  /**
   * Swaps a built airframe for the downloaded one once it has arrived. Run when
   * the download lands and again at the start of a flight: one that lands with
   * the aircraft already flying is left until the next departure rather than
   * rebuilt under the pilot.
   */
  upgradeAirframe() {
    if (this.running) return;
    if (this.aircraftId === "a380" && a380Source() && !this.plane.userData.modelRoot) {
      this.selectAircraft("a380");
    } else if (this.aircraftId === "f35" && f35Source() && !this.plane.userData.modelRoot) {
      this.selectAircraft("f35");
    } else if (this.aircraftId === "tbm" && tbm930Source() && !this.plane.userData.modelRoot) {
      this.selectAircraft("tbm");
    }
  }

  /**
   * Records the extremities of the airframe once, so ground contact can be
   * tested at the wingtips, nose and tail instead of only at the centre. A
   * banked aircraft touches down on a wingtip well before its centre arrives.
   */
  /**
   * Works out how each undercarriage unit should swing up, from the geometry
   * that is already there rather than from per-aircraft data. Each unit pivots
   * about the top of its own leg: the forward-most unit is the nose gear and
   * folds forward, the rest fold inboard, which is how nearly every retractable
   * aircraft does it.
   */
  prepareGear(plane) {
    const controls = plane.userData.controls;
    const assemblies = controls?.gearAssemblies ?? [];
    // A downloaded aircraft can bring an authored retraction sequence. Its
    // trunnions, door timing and nested armatures are already part of the clip,
    // so there is nothing useful to derive from a bounding box here.
    if (!assemblies.length || controls.setGearPosition) return;
    // Measure in the model's own units, before the display scale.
    const scale = plane.scale.x;
    plane.scale.setScalar(1);
    plane.updateWorldMatrix(true, true);

    const boxes = assemblies.map((assembly) => new THREE.Box3().setFromObject(assembly));
    let noseIndex = 0;
    boxes.forEach((box, i) => {
      if (box.getCenter(new THREE.Vector3()).z < boxes[noseIndex].getCenter(new THREE.Vector3()).z) {
        noseIndex = i;
      }
    });

    assemblies.forEach((assembly, i) => {
      const centre = boxes[i].getCenter(new THREE.Vector3());
      // Trunnion: top of the leg, on the unit's own centreline. An airframe
      // that brought its own — a downloaded model knows where its legs hinge,
      // and in what frame — keeps it.
      const pivot = new THREE.Vector3(centre.x, boxes[i].max.y, centre.z);
      assembly.userData.retract = assembly.userData.retract ?? (i === noseIndex
        ? { pivot, axis: new THREE.Vector3(1, 0, 0), angle: Math.PI * 0.5 }
        : { pivot, axis: new THREE.Vector3(0, 0, 1), angle: -Math.sign(centre.x || 1) * Math.PI * 0.5 });
      assembly.userData.restPosition = assembly.position.clone();
      assembly.userData.restQuaternion = assembly.quaternion.clone();
    });

    plane.scale.setScalar(scale);
    plane.updateWorldMatrix(true, true);
  }

  /** Drives the undercarriage between stowed and down. */
  updateGear(dt) {
    const controls = this.plane.userData.controls;
    const assemblies = controls?.gearAssemblies ?? [];
    const spec = AIRCRAFT[this.aircraftId];
    const target = this.state.gear ? 1 : 0;
    const rate = dt / (spec.gearTravel ?? 5);
    // The position runs even when the model has no gear to draw (the A5):
    // the HUD and the belly contact read it, and a switch that never left
    // "Down" hid a raised gear until the next touchdown wrote the plane off.
    this.state.gearPosition = THREE.MathUtils.clamp(
      this.state.gearPosition + THREE.MathUtils.clamp(target - this.state.gearPosition, -rate, rate),
      0,
      1,
    );
    if (!assemblies.length && !controls?.setGearPosition) return;

    const stowed = 1 - this.state.gearPosition;
    if (controls.setGearPosition) {
      controls.setGearPosition(this.state.gearPosition);
      return;
    }
    for (const assembly of assemblies) {
      const retract = assembly.userData.retract;
      // Anything without derived geometry falls back to appearing when down.
      if (!retract) {
        assembly.visible = this.state.gearPosition > 0.5;
        continue;
      }
      assembly.visible = this.state.gearPosition > 0.001;
      if (!assembly.visible) continue;
      const turn = new THREE.Quaternion().setFromAxisAngle(retract.axis, retract.angle * stowed);
      // Rotate about the trunnion without re-parenting the assembly.
      assembly.quaternion.copy(turn).multiply(assembly.userData.restQuaternion);
      assembly.position.copy(retract.pivot).sub(retract.pivot.clone().applyQuaternion(turn));
    }
  }

  measureAirframe(plane) {
    // Built by hand rather than with setFromObject, which ignores visibility
    // and would let an exhaust plume stretch the airframe metres past its tail.
    const box = new THREE.Box3();
    const local = new THREE.Box3();
    plane.updateWorldMatrix(true, true);
    plane.traverse((node) => {
      if (!node.isMesh || node.userData.noBounds) return;
      if (node.parent?.userData.noBounds) return;
      node.geometry.computeBoundingBox();
      local.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
      box.union(local);
    });
    const size = box.getSize(new THREE.Vector3());
    const halfSpan = size.x / 2;
    const halfLength = size.z / 2;
    const belly = -box.min.y;
    // Belly with the gear stowed, so a gear-up arrival touches the fuselage
    // rather than a wheel that is no longer hanging there.
    const gearAssemblies = plane.userData.controls?.gearAssemblies ?? [];
    const wasVisible = gearAssemblies.map((assembly) => assembly.visible);
    gearAssemblies.forEach((assembly) => { assembly.visible = false; });
    const clean = new THREE.Box3();
    plane.traverse((node) => {
      if (!node.isMesh || node.userData.noBounds || !node.visible) return;
      let parent = node.parent;
      while (parent && parent !== plane) {
        if (!parent.visible) return;
        parent = parent.parent;
      }
      node.geometry.computeBoundingBox();
      local.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
      clean.union(local);
    });
    gearAssemblies.forEach((assembly, i) => { assembly.visible = wasVisible[i]; });
    plane.userData.bellyGearDown = belly;
    plane.userData.bellyGearUp = clean.isEmpty() ? belly : -clean.min.y;

    // A model that knows where it touches the ground says so (a helicopter's
    // rotor would otherwise make it ten metres wide).
    if (plane.userData.fixedContactPoints) {
      const scale = plane.scale.x;
      plane.userData.contactPoints = plane.userData.fixedContactPoints.map((point) => point.clone().multiplyScalar(scale));
      plane.userData.contactPoints[0].y = -belly;
      return;
    }
    plane.userData.contactPoints = [
      new THREE.Vector3(0, -belly, 0),
      new THREE.Vector3(-halfSpan, 0, 0),
      new THREE.Vector3(halfSpan, 0, 0),
      new THREE.Vector3(0, 0, -halfLength),
      new THREE.Vector3(0, 0, halfLength),
    ];
  }

  start(airportIndex, airStart, fuelFraction = this.startFuelFraction ?? 1) {
    this.clearCrash();
    this.upgradeAirframe();
    this.startPad = null;
    this.tow = null;
    this.tug.show(false);
    this.vario = 0;
    // Counts flights, so anything kept "once per flight" knows when to forget.
    this.flightNumber = (this.flightNumber ?? 0) + 1;
    this.running = true;
    this.paused = false;
    this.airborne = airStart;
    this.resetChaseOrbit(true);
    this.renderer.domElement.classList.toggle("is-camera-orbitable", this.cameraMode === "chase");
    this.airportIndex = airportIndex;
    this.airStart = airStart;
    this.startFuelFraction = THREE.MathUtils.clamp(fuelFraction, 0, 1);
    const spec = AIRCRAFT[this.aircraftId];
    const airport = AIRPORTS[airportIndex];
    this.state = this.freshState();
    const groundHeight = this.getTerrainHeight(airport.x, airport.z);
    // Sit on the wheels rather than at a fixed clearance: an A380's undercarriage
    // holds it four times higher off the tarmac than a light aircraft's.
    const stance = -Math.min(...(this.plane.userData.contactPoints ?? []).map((point) => point.y), 0);
    this.state.position.set(
      airport.x,
      airStart ? groundHeight + 80 : groundHeight + stance + 0.004,
      airport.z,
    );
    this.state.heading = THREE.MathUtils.degToRad(airport.heading);
    this.state.velocity = airStart ? AIRCRAFT[this.aircraftId].takeoff * 0.55 : 0;
    this.state.fuel = spec.fuelCapacity * this.startFuelFraction;
    this.state.engineRunning = this.state.fuel > 0;
    this.state.engineFailed = false;
    this.state.throttle = airStart && this.state.engineRunning ? 0.68 : 0;
    this.state.gear = spec.code === "C172" || spec.fixedGear || !airStart;
    // Start with the undercarriage already where the switch says, rather than
    // watching it cycle for five seconds after every air start.
    this.state.gearPosition = this.state.gear ? 1 : 0;
    this.state.flaps = airStart || spec.glider || spec.helicopter ? 0 : 10;
    this.state.flapPosition = this.state.flaps;
    if (spec.helicopter) {
      // On the pad, rotor turning at idle; in the air, already at flight speed.
      this.state.velocity = 0;
      this.state.throttle = 0.3;
      this.state.rotorRpm = airStart ? 1 : 0.5;
      this.hoverTime = 0;
      this.hoverDone = false;
    }
    this.history = [];
    this.startup = null;
    this.avionics = 1;
    this.avionicsTarget = 1;
    if (!airStart && (spec.glider || this.state.engineRunning) && this.wantsColdStart?.()) this.beginColdStart();
    else this.onStartupChange?.();
    this.placeChaseCamera();
  }

  /**
   * Optional cold-and-dark start. The only things it changes are the engine
   * flag (off until the start sequence finishes), the parking brake and how
   * much of the cockpit is powered; flight physics are untouched.
   */
  beginColdStart() {
    const spec = AIRCRAFT[this.aircraftId];
    const kind = spec.glider ? "glider" : spec.helicopter ? "heli" : "plane";
    this.startup = { step: 0, crank: 0, spool: 0, kind };
    if (kind !== "glider") {
      // No engine, no battery on a sailplane: its start-up is a set of checks.
      this.state.engineRunning = false;
      this.state.throttle = 0;
      if (kind === "plane") this.state.airbrake = true;
      if (kind === "heli") this.state.rotorRpm = 0;
      this.avionics = 0;
      this.avionicsTarget = 0;
      this.rpmShown = 0;
    }
    this.onStartupChange?.();
  }

  advanceStartup() {
    const up = this.startup;
    if (!up || up.step >= 3 || up.crank > 0) return;
    if (up.kind === "glider") {
      up.step += 1;
      if (up.step >= 3) up.spool = 0.4;
    } else if (up.step === 0) {
      this.avionicsTarget = 1;
      up.step = 1;
    } else if (up.step === 1 && up.kind === "plane") {
      up.step = 2;
    } else {
      up.crank = 2.2;
    }
    this.onStartupChange?.();
  }

  skipStartup() {
    if (!this.startup) return;
    this.avionicsTarget = 1;
    this.avionics = 1;
    if (this.startup.kind !== "glider") this.state.engineRunning = this.state.fuel > 0;
    if (this.startup.kind === "heli") this.state.rotorRpm = Math.max(this.state.rotorRpm, 0.5);
    this.startup = null;
    this.onStartupChange?.();
  }

  updateStartup(dt) {
    this.avionics += (this.avionicsTarget - this.avionics) * Math.min(1, dt * 3);
    const up = this.startup;
    if (!up) return;
    if (up.kind === "glider" && up.step < 3) {
      // The tug waits for the checks.
      return;
    }
    if (up.crank > 0) {
      up.crank -= dt;
      if (up.crank <= 0) {
        up.crank = 0;
        up.step = 3;
        up.spool = 4;
        this.state.engineRunning = this.state.fuel > 0;
        this.onStartupChange?.();
      }
    } else if (up.step === 3) {
      up.spool -= dt;
      if (up.spool <= 0) {
        this.startup = null;
        this.onStartupChange?.();
      }
    }
  }

  /** The short pre-flight list for this aircraft, each item read from the real state. */
  checklist() {
    const state = this.state;
    const spec = AIRCRAFT[this.aircraftId];
    const items = this.checkItems;
    items.length = 0;
    const add = (label, done) => items.push({ label, done });
    if (spec.glider) {
      add("Airbrakes closed", !state.airbrake);
      add("Wheel down and locked", true);
      add("Release handle ready (T)", true);
    } else if (spec.helicopter) {
      add("Engine running", Boolean(state.engineRunning));
      add("Rotor at flight speed", state.rotorRpm > 0.95);
      add("Brakes released", !state.airbrake);
    } else {
      add("Battery on, instruments alive", this.avionics > 0.9);
      add("Engine running", Boolean(state.engineRunning));
      add("Fuel above a quarter", state.fuel > spec.fuelCapacity * 0.25);
      add("Flaps 10° or less for takeoff", state.flaps <= 10);
      add(this.airborne ? "Speedbrake in" : "Brakes released", !state.airbrake);
      if (!spec.fixedGear && spec.code !== "C172") add("Gear down", state.gear);
      else add("Pitch trim near neutral", Math.abs(state.pitchTrim) < 0.02);
      if ((this.nightLevel ?? 0) > 0.3 && !spec.glider) add("Landing light on (L)", Boolean(this.landingLight?.on));
    }
    return items;
  }

  /** Allocation-light digest of the checklist for the lesson and the HUD. */
  checklistSummary() {
    const items = this.checklist();
    const summary = this.checkSummary;
    summary.total = items.length;
    summary.count = 0;
    summary.next = "";
    for (const item of items) {
      if (item.done) summary.count += 1;
      else if (!summary.next) summary.next = item.label;
    }
    summary.done = summary.count === summary.total;
    return summary;
  }

  /**
   * Starts on the skids on a helipad, rotor idling, facing the way it opens.
   * Reset on runway brings the helicopter back to the same pad.
   */
  startOnPad(pad, fuelFraction = this.startFuelFraction) {
    this.start(this.airportIndex, false, fuelFraction);
    const stance = -Math.min(...(this.plane.userData.contactPoints ?? []).map((point) => point.y), 0);
    this.state.position.set(pad.x, this.getTerrainHeight(pad.x, pad.z) + stance + 0.004, pad.z);
    this.state.heading = THREE.MathUtils.degToRad(pad.heading ?? 0);
    this.startPad = pad;
    this.placeChaseCamera();
  }

  reset() {
    this.recorder.reset(this.recorder.meta);
    if (AIRCRAFT[this.aircraftId].helicopter && this.startPad && this.startPad.area === this.region?.id) {
      this.startOnPad(this.startPad);
      return;
    }
    // A glider on the runway is always at the start of a tow.
    if (AIRCRAFT[this.aircraftId].glider) {
      this.startTow(this.airportIndex);
      return;
    }
    this.start(this.airportIndex, false, this.startFuelFraction);
  }

  /**
   * Aerotow launch: the glider sits on the runway behind a tug, is pulled
   * along it and up to release height on a script, and is the pilot's the
   * moment the release is pulled (or after a safety margin, automatically).
   */
  startTow(airportIndex) {
    this.start(airportIndex, false, 0);
    this.tow = { phase: "roll", heading: this.state.heading, climb: 0.21, ready: false, t: 0 };
    this.tug.show(true);
  }

  releaseTow() {
    if (!this.running || !this.tow || this.tow.phase === "roll" || this.tow.phase === "released") return false;
    const state = this.state;
    const agl = (state.position.y - this.getTerrainHeight(state.position.x, state.position.z)) * 10;
    if (agl < 120) {
      showToast("Too low to release");
      return false;
    }
    this.tow.phase = "released";
    this.tug.release();
    // Trim for level flight at the speed the tug left it at, then the pilot flies.
    const spec = AIRCRAFT[this.aircraftId];
    const aero = aeroModel(spec);
    const airspeed = Math.max(state.velocity * KNOTS_TO_WORLD, 0.1);
    const lifting = GRAVITY_WORLD / (aero.liftK * airspeed * airspeed);
    state.pitchTrim = THREE.MathUtils.clamp((lifting - aero.clTrim) / CL_PER_RADIAN, -0.3, 0.3);
    this.onTowReleased?.();
    return true;
  }

  /** The scripted part of a tow, run inside the flight model once its own update is done. */
  applyTow(dt) {
    const tow = this.tow;
    const state = this.state;
    tow.t += dt;
    // The tug flies the runway heading; a crosswind moves the pair, not the nose.
    state.heading = tow.heading;
    const TOW_SPEED = 62;
    if (tow.phase === "roll") {
      state.velocity = Math.min(TOW_SPEED, state.velocity + 3.6 * dt);
      state.roll = 0;
      if (state.velocity >= 47) tow.phase = "climb";
      return;
    }
    state.velocity += (TOW_SPEED - state.velocity) * Math.min(1, dt * 0.8);
    // The climb steepens when the ground ahead rises toward the path.
    let need = 0;
    const px = state.position.x;
    const pz = state.position.z;
    const sin = Math.sin(tow.heading);
    const cos = -Math.cos(tow.heading);
    for (const d of [20, 40, 70, 110, 160, 230]) {
      need = Math.max(need, (this.getTerrainHeight(px + sin * d, pz + cos * d) + 7 - state.position.y) / d);
    }
    const target = THREE.MathUtils.clamp(Math.max(tow.climb, need), tow.climb, 0.3);
    state.gamma += (target - state.gamma) * Math.min(1, dt * 0.9);
    state.pitch += (state.gamma + 0.07 - state.pitch) * Math.min(1, dt * 3);
    state.roll += (0 - state.roll) * Math.min(1, dt * 2);
    const agl = (state.position.y - this.getTerrainHeight(px, pz)) * 10;
    if (!tow.ready && agl >= 600) {
      tow.ready = true;
      this.onTowReady?.();
    }
    if (agl >= 760) this.releaseTow();
  }

  /** Advances the lift field's clock, redraws the thermals' cumulus and raises the first-time hint. */
  updateSoaring(dt) {
    const glider = AIRCRAFT[this.aircraftId].glider && this.running && !this.crashed;
    if (!glider) {
      if (this.soaringVisuals.cumulus.visible) this.soaringVisuals.cumulus.visible = false;
      if (this.soaringVisuals.markers.visible) this.soaringVisuals.markers.visible = false;
      return;
    }
    this.soaringVisuals.cumulus.visible = true;
    this.soaringVisuals.markers.visible = this.soaringVisuals.assist;
    if (this.paused) return;
    this.lift.tick(dt);
    this.soaringVisuals.update(dt, this.state.position);
    this.liftSeconds = this.liftNow > 1 && this.airborne ? this.liftSeconds + dt : Math.max(0, this.liftSeconds - dt * 2);
    if (this.liftSeconds > 1.5) {
      this.liftSeconds = 0;
      this.onLift?.(this.liftMode);
    }
  }

  updateTow(dt) {
    const state = this.state;
    if (!this.running || this.crashed) {
      if (this.tug.phase !== "off") this.tug.show(false);
    } else {
      this.tug.update(dt, { position: state.position, heading: state.heading, gamma: state.gamma, pitch: state.pitch });
    }
    // The cockpit dials only need drawing when they can be seen.
    const panel = this.plane.userData.panel;
    if (panel && this.cameraMode === "cockpit" && this.running) {
      panel.update(performance.now() / 1000, state.velocity, Math.max(0, state.position.y) * 32.8084, this.vario);
    }
    if (this.running && !this.paused) this.updateStartup(dt);
    if (this.cameraMode === "cockpit" && this.running && !this.paused) this.driveInstruments(dt);
    this.updateHud(dt);
  }

  /**
   * Puts the aircraft on a stabilised final to the departure runway: on a
   * three-degree glidepath, gear down, landing flap, and trimmed at approach
   * speed with the power that holds it there.
   */
  resetOnApproach(seconds = APPROACH_SECONDS) {
    this.recorder.reset(this.recorder.meta);
    if (AIRCRAFT[this.aircraftId].helicopter) {
      // A helicopter has no final to fly: hover a little above the pad.
      const airport = AIRPORTS[this.airportIndex];
      this.startTrimmed(this.airportIndex, {
        x: airport.x, z: airport.z, heading: airport.heading, speed: 0,
        y: this.getTerrainHeight(airport.x, airport.z) + 4,
      });
      return;
    }
    this.start(this.airportIndex, true, this.startFuelFraction);
    const spec = AIRCRAFT[this.aircraftId];
    const aero = aeroModel(spec);
    const airport = AIRPORTS[this.airportIndex];
    const state = this.state;

    // Stall in this model is the rotation speed, so approach is flown at
    // 1.25 Vs rather than at the book figure.
    const speed = spec.takeoff * APPROACH_SPEED_FACTOR;
    const airspeed = speed * KNOTS_TO_WORLD;
    state.flaps = 30;
    state.flapPosition = 30;
    state.gear = true;
    state.gearPosition = 1;
    state.velocity = speed;
    state.roll = 0;

    // Back out along the extended centreline from the touchdown point. Where
    // terrain rises under the final, the path is steepened to clear it rather
    // than flying the aircraft into the hillside.
    const distance = airspeed * seconds;
    const back = new THREE.Vector3(-Math.sin(state.heading), 0, Math.cos(state.heading));
    const aimY = this.getTerrainHeight(airport.x, airport.z);
    let startY = aimY + distance * Math.tan(APPROACH_GLIDEPATH);
    for (let i = 3; i <= 20; i += 1) {
      const f = i / 20;
      const ground = this.getTerrainHeight(airport.x + back.x * distance * f, airport.z + back.z * distance * f);
      startY = Math.max(startY, aimY + (ground + APPROACH_CLEARANCE - aimY) / f);
    }
    state.position.set(airport.x + back.x * distance, startY, airport.z + back.z * distance);
    const gamma = -Math.max(APPROACH_GLIDEPATH, Math.atan2(startY - aimY, distance));
    state.gamma = gamma;

    // Trim for the path actually flown: the wing carries the weight at this
    // speed and descent angle, and the power balances the drag of the landing
    // configuration against the descent. These are the same lift and drag terms
    // updateFlight() uses, so the aircraft is in equilibrium the moment it is
    // handed over.
    const lifting = GRAVITY_WORLD * Math.cos(gamma) / (aero.liftK * airspeed * airspeed);
    const alpha = (lifting - state.flapPosition * 0.008 - aero.clTrim) / CL_PER_RADIAN;
    state.pitch = gamma + THREE.MathUtils.clamp(alpha, -0.3, 0.3);
    // A neutral stick commands a level attitude, which on this path is a pitch
    // down of several degrees for most types: hands off, the aircraft used to
    // dive below the glidepath and run away in speed. Trim the stick to hold
    // the approach attitude instead.
    state.pitchTrim = state.pitch;
    const configDrag = (spec.gearDrag ?? 0.5) + (spec.flapDrag ?? 0.55);
    const drag = aero.dragK * airspeed * airspeed * (1 + INDUCED_DRAG * lifting * lifting + configDrag);
    state.throttle = state.engineRunning
      ? THREE.MathUtils.clamp((drag + GRAVITY_WORLD * Math.sin(gamma)) / aero.thrustMax, 0, 1)
      : 0;
    this.placeChaseCamera();
  }

  /**
   * Starts in level flight at a chosen pose, trimmed so it stays there hands
   * off: the wing carries the weight at this speed, the stick rests at that
   * attitude and the power balances the drag. Shared by anything that hands
   * the player an aircraft already flying (Flight school lessons, for one).
   *
   * @param {number} airportIndex The departure, kept for Reset on runway.
   * @param {{x: number, z: number, y: number, heading: number, speed: number}} pose
   *   World position, heading in degrees and indicated speed in knots.
   */
  startTrimmed(airportIndex, { x, z, y, heading, speed }, fuelFraction = this.startFuelFraction) {
    this.start(airportIndex, true, fuelFraction);
    const spec = AIRCRAFT[this.aircraftId];
    if (spec.helicopter) {
      // A hover: no speed, level, the collective at the setting that holds it.
      this.state.position.set(x, y, z);
      this.state.heading = THREE.MathUtils.degToRad(heading);
      this.state.collective = HELI_HOVER_COLLECTIVE;
      this.state.throttle = 0.45;
      this.placeChaseCamera();
      return;
    }
    const aero = aeroModel(spec);
    const state = this.state;
    const airspeed = speed * KNOTS_TO_WORLD;
    state.position.set(x, y, z);
    state.heading = THREE.MathUtils.degToRad(heading);
    state.velocity = speed;
    state.roll = 0;
    state.gamma = 0;
    state.flaps = 0;
    state.flapPosition = 0;
    // The same lift and drag terms updateFlight() uses, so the aircraft is in
    // equilibrium the moment it is handed over.
    const lifting = GRAVITY_WORLD / (aero.liftK * airspeed * airspeed);
    const alpha = (lifting - aero.clTrim) / CL_PER_RADIAN;
    state.pitch = THREE.MathUtils.clamp(alpha, -0.3, 0.3);
    state.pitchTrim = state.pitch;
    const configDrag = state.gear ? spec.gearDrag ?? 0.5 : 0;
    const drag = aero.dragK * airspeed * airspeed * (1 + INDUCED_DRAG * lifting * lifting + configDrag);
    state.throttle = state.engineRunning ? THREE.MathUtils.clamp(drag / aero.thrustMax, 0, 1) : 0;
    this.history = [];
    this.placeChaseCamera();
  }

  placeChaseCamera() {
    const spec = AIRCRAFT[this.aircraftId];
    const forward = new THREE.Vector3(Math.sin(this.state.heading), 0, -Math.cos(this.state.heading));
    this.camera.position.copy(this.state.position)
      .addScaledVector(forward, -spec.chaseDistance)
      .add(new THREE.Vector3(0, spec.chaseHeight, 0));
  }

  snapshot() {
    return {
      position: this.state.position.clone(),
      velocity: this.state.velocity,
      heading: this.state.heading,
      pitch: this.state.pitch,
      roll: this.state.roll,
      gamma: this.state.gamma,
      throttle: this.state.throttle,
      flaps: this.state.flaps,
      flapPosition: this.state.flapPosition,
      gear: this.state.gear,
      gearPosition: this.state.gearPosition,
      aileron: this.state.aileron,
      airbrake: this.state.airbrake,
      verticalSpeed: this.state.verticalSpeed,
      fuel: this.state.fuel,
      engineRunning: this.state.engineRunning,
      pitchTrim: this.state.pitchTrim,
      vx: this.state.vx,
      vz: this.state.vz,
      collective: this.state.collective,
      yawRate: this.state.yawRate,
      rotorRpm: this.state.rotorRpm,
      tow: this.tow ? { ...this.tow } : null,
      recT: this.recorder.time,
    };
  }

  rewind() {
    if (!this.history.length) return false;
    this.clearCrash();
    // Step back far enough to undo the approach that ended the flight, not just
    // the instant of contact.
    const steps = this.crashImpact ? 320 : 250;
    const { tow, recT, ...state } = this.history[Math.max(0, this.history.length - steps)];
    this.recorder.truncate(recT ?? 0);
    this.state = { ...state, position: state.position.clone() };
    this.tow = tow ? { ...tow } : null;
    this.tug.show(Boolean(this.tow && this.tow.phase !== "released"));
    this.history.length = Math.max(0, this.history.length - steps);
    this.airborne = true;
    return true;
  }

  updateFlight(dt) {
    if (!this.running || this.paused || this.crashed) return;
    const spec = AIRCRAFT[this.aircraftId];
    if (spec.helicopter) {
      this.updateHelicopter(dt, spec);
      return;
    }
    const controlRate = spec.controlRate ?? 0.62;
    const aero = aeroModel(spec);
    const clampAxis = (value) => THREE.MathUtils.clamp(value, -1, 1);
    const targetPitch = clampAxis(
      (this.keys.has("w") ? 1 : 0) - (this.keys.has("s") ? 1 : 0) + this.stick.pitch);
    const targetRoll = clampAxis(
      (this.keys.has("a") ? 1 : 0) - (this.keys.has("d") ? 1 : 0) + this.stick.roll);
    // Positive rudder yaws the nose right (heading increases), so Q (left) is -1.
    const rudder = (this.keys.has("e") ? 1 : 0) - (this.keys.has("q") ? 1 : 0);
    if (this.state.engineRunning) {
      const throttleInput = clampAxis(
        (this.keys.has("arrowup") ? 1 : 0) - (this.keys.has("arrowdown") ? 1 : 0) + this.stick.throttle);
      if (throttleInput !== 0) {
        this.state.throttle = THREE.MathUtils.clamp(
          this.state.throttle + dt * 0.35 * throttleInput, 0, 1);
      }

      const burnRate = THREE.MathUtils.lerp(
        spec.idleFuelBurn,
        spec.maxFuelBurn,
        this.state.throttle ** spec.fuelBurnCurve,
      );
      this.state.fuel = Math.max(0, this.state.fuel - (burnRate * dt) / 3600);
      if (this.state.fuel <= 0) {
        this.state.engineRunning = false;
        this.state.throttle = 0;
        this.onFuelExhausted?.();
      }
    } else {
      this.state.throttle = 0;
    }

    // Tail-strike protection: with a long tail arm, full nose-up authority on
    // the runway would drag the tail before the wing ever flew. Real fly-by-wire
    // limits rotation on the ground for exactly this reason, and the limit is
    // released the moment the aircraft is airborne.
    const maxPitch = spec.maxPitch ?? 0.32;
    const maxBank = spec.maxBank ?? 0.72;
    // Full authority is also earned with airspeed rather than handed over the
    // instant the wheels leave: commanding thirty degrees at rotation speed is a
    // departure, not a climb.
    const groundLimit = Math.min(maxPitch, spec.groundPitch ?? maxPitch);
    const pitchAuthority = this.airborne
      ? THREE.MathUtils.lerp(
        groundLimit,
        maxPitch,
        THREE.MathUtils.smoothstep(this.state.velocity, spec.takeoff, spec.takeoff * 1.8),
      )
      : groundLimit;
    // Pitch is commanded as an attitude, but the flight path can only follow the
    // nose as fast as the wing can bend it round. Left unbounded the nose snaps
    // tens of degrees below gamma in a fifth of a second and stays there, and
    // the angle of attack sits pinned at its negative clamp for seconds on end:
    // the wing unloads completely, so a banked descent stops turning at all.
    // Bounding the command relative to the flight path makes full forward stick
    // an unload rather than a bunt. A steep dive still develops — the floor
    // travels down with gamma, so the nose follows the path down instead of
    // outrunning it — but the wing keeps enough of its lift to curve a turn.
    const unload = THREE.MathUtils.lerp(
      PUSHOVER_UNLOAD_LEVEL,
      PUSHOVER_UNLOAD_BANKED,
      THREE.MathUtils.smoothstep(Math.abs(this.state.roll), ...PUSHOVER_BANK_RANGE),
    );
    const pitchFloor = this.state.gamma - (unload * aero.clTrim) / CL_PER_RADIAN;
    // Full deflection always reaches the same limits; trim only moves where the
    // stick rests between them.
    const trim = THREE.MathUtils.clamp(this.state.pitchTrim ?? 0, -pitchAuthority, pitchAuthority);
    const pitchCommand = targetPitch >= 0
      ? THREE.MathUtils.lerp(trim, pitchAuthority, targetPitch)
      : THREE.MathUtils.lerp(trim, -pitchAuthority, -targetPitch);
    this.state.pitch = THREE.MathUtils.lerp(
      this.state.pitch,
      // On the wheels the nosewheel holds the nose on the runway: forward stick
      // cannot push it below level, so a nose-down input on the takeoff roll
      // no longer drives the nose through the tarmac. Rotation is unchanged.
      this.airborne ? Math.max(pitchCommand, pitchFloor) : Math.max(pitchCommand, 0),
      dt * controlRate * 2.8,
    );

    // On the ground the undercarriage holds the aircraft level: the ailerons
    // still deflect, but the wheels stop it banking, so lateral input steers
    // instead of rolling. Commanding bank on the runway used to dig a wingtip
    // into the tarmac.
    const onGround = !this.airborne;
    const bankCommand = targetRoll * maxBank;
    this.state.roll = THREE.MathUtils.lerp(
      this.state.roll,
      onGround ? 0 : bankCommand,
      dt * controlRate * (onGround ? 4 : 2.5),
    );
    // The control surfaces follow the stick even when the aircraft cannot bank.
    this.state.aileron = onGround ? bankCommand : this.state.roll;

    // Flaps run out at a fixed rate rather than snapping between detents.
    const flapRate = (30 / (spec.flapTravel ?? 8)) * dt;
    this.state.flapPosition += THREE.MathUtils.clamp(
      this.state.flaps - this.state.flapPosition,
      -flapRate,
      flapRate,
    );

    // --- Longitudinal model -------------------------------------------------
    // Speed comes from the balance of thrust, drag and the component of gravity
    // along the flight path, not from the throttle setting directly. That is
    // what makes a closed throttle a glide rather than a car coasting to a
    // halt, and what makes a nose-down attitude build speed as it descends.
    const airspeed = Math.max(this.state.velocity * KNOTS_TO_WORLD, 0.001);
    const gamma = this.state.gamma;

    // Angle of attack is the difference between where the nose points and where
    // the aircraft is actually going.
    const alpha = THREE.MathUtils.clamp(this.state.pitch - gamma, -0.3, 0.3);
    // Assisted flight: part of the extra lift a real pilot would pull in to hold
    // altitude through a bank is added for you. Steep banks still descend.
    const bankHelp = 1 + 0.7 * (1 / Math.max(Math.cos(this.state.roll), 0.2) - 1);
    // The assist only ever adds to lift the wing is already making. Applied to a
    // negative coefficient it would deepen it instead, so a pushover in a bank
    // would pull *harder* the further it was banked.
    const clAlpha = aero.clTrim + CL_PER_RADIAN * alpha;
    const lifting = THREE.MathUtils.clamp(
      (clAlpha > 0 ? clAlpha * bankHelp : clAlpha) + this.state.flapPosition * 0.008,
      -0.5,
      CL_MAX,
    );
    const liftAccel = Math.min(
      aero.liftK * airspeed * airspeed * lifting,
      GRAVITY_WORLD * aero.loadLimit,
    );
    // Configuration drag. Gear and flaps are how an aircraft is actually slowed
    // down on approach, and a speedbrake is how a jet loses speed without
    // trading away altitude; a clean airframe with the throttle closed simply
    // keeps what it has.
    const configDrag = (this.state.gear ? spec.gearDrag ?? 0.5 : 0)
      + (this.state.flapPosition / 30) * (spec.flapDrag ?? 0.55)
      + (this.state.airbrake ? spec.airbrakeDrag ?? 0.8 : 0);
    const dragAccel = aero.dragK * airspeed * airspeed
      * (1 + INDUCED_DRAG * lifting * lifting + configDrag);
    const thrustAccel = this.state.engineRunning ? this.state.throttle * aero.thrustMax : 0;

    const along = thrustAccel - dragAccel - GRAVITY_WORLD * Math.sin(gamma);
    this.state.velocity = Math.max(0, this.state.velocity + (along * dt) / KNOTS_TO_WORLD);

    // On the ground the wheels do the work: rolling resistance always, and the
    // brakes when they are applied.
    if (!this.airborne) {
      const braking = this.state.airbrake ? spec.brakingG ?? 0.34 : 0;
      const decel = (ROLLING_RESISTANCE_G + braking) * GRAVITY_WORLD;
      this.state.velocity = Math.max(0, this.state.velocity - (decel * dt) / KNOTS_TO_WORLD);
    }

    if (onGround) {
      // Steered nosewheel. A wheel held at an angle carves a fixed radius, so
      // the yaw rate follows ground speed — slow but tight while taxiing. The
      // deflection washes out as speed builds, because a tiller that stayed
      // fully authoritative at rotation speed would simply swerve the aircraft
      // off the runway; past that the rudder is doing the work.
      const steer = rudder - targetRoll;
      const authority = 1 - 0.85 * THREE.MathUtils.smoothstep(this.state.velocity, 15, 70);
      const radius = spec.steerRadius ?? 3;
      const yawRate = THREE.MathUtils.clamp(
        (airspeed / radius) * steer * authority,
        -GROUND_STEER_LIMIT,
        GROUND_STEER_LIMIT,
      );
      this.state.heading += yawRate * dt;
      // Lift still curves the flight path, but only upward: the wheels stop it
      // going the other way. This is what lets the aircraft fly off the runway
      // once the wing is doing enough work.
      if (airspeed > 0.15) {
        const turning = liftAccel * Math.cos(this.state.roll) - GRAVITY_WORLD * Math.cos(gamma);
        this.state.gamma = THREE.MathUtils.clamp(gamma + (turning / airspeed) * dt, 0, 1.3);
      } else {
        this.state.gamma = 0;
      }
    } else {
      // Lift in excess of weight curves the flight path upward; a shortfall
      // lets it fall away, which is what a stall feels like from the cockpit.
      if (airspeed > 0.15) {
        const turning = liftAccel * Math.cos(this.state.roll) - GRAVITY_WORLD * Math.cos(gamma);
        this.state.gamma = THREE.MathUtils.clamp(gamma + (turning / airspeed) * dt, -1.3, 1.3);
        // Only lift the wing is actually carrying curves the turn. Pushing over
        // snaps the nose below the flight path faster than gamma can follow, and
        // the resulting angle of attack is briefly negative; taken signed, that
        // inverts the lift vector and banking left would turn right until gamma
        // caught up. An unloaded wing should simply stop turning.
        this.state.heading += (-Math.max(liftAccel, 0) * Math.sin(this.state.roll) / airspeed) * dt;
      }
      this.state.heading += rudder * 0.18 * dt * controlRate;
    }

    if (this.tow && this.tow.phase !== "released") {
      // The tow waits while the glider's start-up checks are still open.
      if (this.startup?.kind === "glider" && this.startup.step < 3) this.state.velocity = 0;
      else this.applyTow(dt);
    }
    const speedWorld = this.state.velocity * KNOTS_TO_WORLD;
    this.state.verticalSpeed = speedWorld * Math.sin(this.state.gamma);
    const overGround = speedWorld * Math.cos(this.state.gamma);
    this.state.position.x += Math.sin(this.state.heading) * overGround * dt;
    this.state.position.z -= Math.cos(this.state.heading) * overGround * dt;
    this.state.position.y += this.state.verticalSpeed * dt;
    // A Flight school lesson can lean on the aircraft with a steady wind. It is
    // null outside lessons, and only moves an aircraft that is flying.
    if (this.lessonWind && this.airborne) {
      this.state.position.x += this.lessonWind.x * dt;
      this.state.position.z += this.lessonWind.z * dt;
    } else if (this.airborne && this.weather.active) {
      // The weather's wind carries the aircraft over the ground: it changes
      // ground speed and drift but not the airspeed the wings feel. Bumps are
      // a vertical push and a small roll, which the controls easily absorb.
      const weather = this.weather;
      this.state.position.x += weather.windVelocity.x * dt;
      this.state.position.z += weather.windVelocity.y * dt;
      this.state.position.y += weather.vertical * dt;
      this.state.roll += weather.rollKick * dt;
    }

    // A glider lives on rising air: ridge lift and thermals move it straight up.
    this.liftNow = 0;
    if (AIRCRAFT[this.aircraftId].glider && this.airborne && (!this.tow || this.tow.phase === "released")) {
      const air = this.lift.sample(this.state.position.x, this.state.position.y, this.state.position.z);
      this.liftNow = air.total;
      this.liftMode = air.thermal > Math.abs(air.ridge) ? "thermal" : "ridge";
      this.state.position.y += (air.total / 10) * dt;
    }

    this.updateGear(dt);

    if (this.resolveImpact(overGround, dt)) return;

    this.plane.position.copy(this.state.position);
    // Aircraft meshes face local -Z; negate world heading so the nose follows the flight vector.
    this.plane.rotation.set(this.state.pitch + this.weather.pitchKick, -this.state.heading, this.state.roll);
    // Every surface is optional: a jet has no propeller, and its flaperons do
    // the work of both ailerons and flaps on a single panel.
    const controls = this.plane.userData.controls;
    if (controls) {
      const flapAngle = THREE.MathUtils.degToRad(this.state.flapPosition);
      const roll = (this.state.aileron ?? this.state.roll) * 0.45;
      const pitch = -this.state.pitch * 0.65;
      if (controls.aileronL) controls.aileronL.rotation.x = -roll;
      if (controls.aileronR) controls.aileronR.rotation.x = roll;
      if (controls.flaperonL) controls.flaperonL.rotation.x = flapAngle - roll;
      if (controls.flaperonR) controls.flaperonR.rotation.x = flapAngle + roll;
      if (controls.elevatorL) controls.elevatorL.rotation.x = pitch;
      if (controls.elevatorR) controls.elevatorR.rotation.x = pitch;
      if (controls.rudder) controls.rudder.rotation.y = rudder * 0.35;
      if (controls.flapL) controls.flapL.rotation.x = flapAngle;
      if (controls.flapR) controls.flapR.rotation.x = flapAngle;
      if (controls.slatL) controls.slatL.rotation.x = -flapAngle * 0.75;
      if (controls.slatR) controls.slatR.rotation.x = -flapAngle * 0.75;
      if (controls.propeller && this.state.engineRunning) {
        controls.propeller.rotation.z += dt * (12 + this.state.throttle * 95);
      } else if (controls.propeller && this.state.engineFailed) {
        // A dead engine's propeller windmills in the airstream, slower as the speed falls.
        controls.propeller.rotation.z += dt * this.state.velocity * 0.3;
      }
      if (controls.yokeL) controls.yokeL.rotation.z = this.state.roll * 0.72;
      if (controls.yokeR) controls.yokeR.rotation.z = this.state.roll * 0.72;
      if (controls.sideStick) {
        controls.sideStick.rotation.z = this.state.roll * 0.34;
        controls.sideStick.rotation.x = -this.state.pitch * 0.5;
      }
      if (controls.throttle) {
        const lever = controls.throttle.userData;
        controls.throttle.position.z = (lever.restZ ?? -1.255) + this.state.throttle * (lever.travelZ ?? 0.055);
      }
      if (controls.afterburner) {
        controls.afterburner.setThrust(this.state.engineRunning ? this.state.throttle : 0, dt);
      }
    }
    // Airbrake paddles stand up from the wing; the variometer is the climb rate
    // smoothed over about a second, in metres per second.
    if (controls?.airbrakes) {
      for (const brake of controls.airbrakes) {
        brake.userData.open += ((this.state.airbrake ? 1 : 0) - brake.userData.open) * Math.min(1, dt * 5);
        brake.rotation.x = brake.userData.open * 1.2;
      }
    }
    this.vario += (this.state.verticalSpeed * 10 + this.liftNow - this.vario) * Math.min(1, dt / 0.8);
    if (this.history.length > 900) this.history.shift();
    this.history.push(this.snapshot());
  }

  /**
   * The helicopter's own flight model, used instead of the fixed-wing one.
   *
   * Stabilised (the default) is a velocity-command system: the cyclic asks for a
   * ground velocity, the collective for a climb rate, the pedals for a turn,
   * and letting go of everything holds the hover. Manual is the real thing in
   * outline: the collective sets rotor thrust, the cyclic tilts it, and
   * nothing is held for you.
   */
  updateHelicopter(dt, spec) {
    const state = this.state;
    const { clamp, lerp, smoothstep } = THREE.MathUtils;
    const key = (name) => (this.keys.has(name) ? 1 : 0);
    // Forward and right are positive, whatever the airplane keys mean.
    const forwardIn = clamp(key("w") - key("s") + this.stick.pitch, -1, 1);
    const rightIn = -clamp(key("a") - key("d") + this.stick.roll, -1, 1);
    const pedal = key("e") - key("q");
    const collectiveIn = clamp(key("arrowup") - key("arrowdown") + this.stick.throttle, -1, 1);
    const manual = this.heliManual;
    const running = state.engineRunning;
    const position = state.position;
    const skidY = this.plane.userData.contactPoints?.[0]?.y ?? -0.14;
    const aglM = Math.max(0, (position.y + skidY - this.getTerrainHeight(position.x, position.z)) * 10);

    // Engine, fuel and rotor speed. The rotor idles slowly on the pad until the
    // pilot asks for something, then comes up to flight speed in a couple of seconds.
    const speedWorld = Math.hypot(state.vx, state.vz);
    const load = running ? clamp(0.2 + state.collective * 0.6 + 0.2 * Math.min(1, speedWorld / (60 * KNOTS_TO_WORLD)), 0, 1) : 0;
    state.throttle = load;
    if (running) {
      state.fuel = Math.max(0, state.fuel - (lerp(spec.idleFuelBurn, spec.maxFuelBurn, load) * dt) / 3600);
      if (state.fuel <= 0) {
        state.engineRunning = false;
        state.throttle = 0;
        this.onFuelExhausted?.();
      }
    }
    const wantsLift = this.airborne || Math.abs(collectiveIn) > 0.02 || state.rotorRpm > 0.9;
    const rpmTarget = state.engineRunning ? (wantsLift ? 1 : 0.5) : 0;
    if (state.engineRunning && rpmTarget > state.rotorRpm) {
      // Spooling up from idle takes a few seconds, not an instant: a steady climb
      // in rotor speed (and in the sound that follows it), easing in at the top.
      // Lift is gated on this, so the machine does not leave the pad until the
      // rotor is nearly at flight speed.
      state.rotorRpm += Math.min(ROTOR_SPOOL_RATE, (rpmTarget - state.rotorRpm) * 1.2) * dt;
    } else {
      state.rotorRpm += (rpmTarget - state.rotorRpm) * Math.min(1, dt * (state.engineRunning ? 0.9 : 0.12));
    }
    // With the engine out the spinning rotor still carries the autorotation.
    const spool = state.engineRunning ? smoothstep(state.rotorRpm, 0.7, 0.97) : 1;

    // Wind: the weather's, or a lesson's.
    let windX = 0;
    let windZ = 0;
    if (this.lessonWind) {
      windX = this.lessonWind.x;
      windZ = this.lessonWind.z;
    } else if (this.weather.active) {
      windX = this.weather.windVelocity.x;
      windZ = this.weather.windVelocity.y;
    }

    const sin = Math.sin(state.heading);
    const cos = Math.cos(state.heading);
    const fwdX = sin;
    const fwdZ = -cos;
    const rightX = cos;
    const rightZ = sin;
    const airborne = this.airborne;

    // --- Vertical -----------------------------------------------------------
    let vs = state.verticalSpeed;
    let thrust = 0;
    if (!manual) {
      let target;
      if (!state.engineRunning) target = -0.32;
      else target = collectiveIn >= 0 ? collectiveIn * 0.55 : collectiveIn * 0.4;
      if (target > 0) target *= spool;
      // Gentle ground effect: the closer to the ground, the slower the descent
      // it will allow, so a "let go and sink" landing is always a soft one.
      target = Math.max(target, -(0.08 + 0.04 * aglM));
      if (!airborne && (target < 0.03 || spool < 1)) target = Math.min(target, 0);
      vs += (target - vs) * Math.min(1, dt * 2.2);
      state.collective = HELI_HOVER_COLLECTIVE + clamp(vs / 0.55, -1, 1) * 0.3;
    } else {
      state.collective = clamp(state.collective + collectiveIn * dt * 0.22, 0, 1);
      thrust = state.engineRunning
        ? (0.3 + state.collective * 1.2) * spool * (1 + 0.1 * Math.exp(-aglM / 5))
        : 0.55 + 0.25 * state.collective;
      const tilt = Math.max(Math.cos(state.pitch) * Math.cos(state.roll), 0.5);
      vs += (GRAVITY_WORLD * (thrust * tilt - 1) - vs * 0.6) * dt;
      // On the skids the ground carries the weight.
      if (!airborne && vs < 0) vs = 0;
    }

    // --- Horizontal and attitude -------------------------------------------
    const pitchRate = Math.min(1, dt * (manual ? 1.6 : 3));
    if (!airborne) {
      // Skids grip: the machine stays put, level, and turns on the spot.
      const grip = Math.exp(-dt * 5);
      state.vx *= grip;
      state.vz *= grip;
      state.pitch += (0 - state.pitch) * Math.min(1, dt * 4);
      state.roll += (0 - state.roll) * Math.min(1, dt * 4);
    } else if (!manual) {
      const toWorld = KNOTS_TO_WORLD;
      const forwardSpeed = forwardIn >= 0 ? forwardIn * spec.cruise : forwardIn * 30;
      const sideSpeed = rightIn * 40;
      const hold = 0.88;
      const targetX = (fwdX * forwardSpeed + rightX * sideSpeed) * toWorld + windX * (1 - hold);
      const targetZ = (fwdZ * forwardSpeed + rightZ * sideSpeed) * toWorld + windZ * (1 - hold);
      const rate = Math.min(1, dt * (forwardIn || rightIn ? 0.7 : 1.4));
      state.vx += (targetX - state.vx) * rate;
      state.vz += (targetZ - state.vz) * rate;
      const along = state.vx * fwdX + state.vz * fwdZ;
      const across = state.vx * rightX + state.vz * rightZ;
      const leanForward = clamp(along / (60 * toWorld), -1, 1) * 0.3;
      const leanRight = clamp(across / (35 * toWorld), -1, 1) * 0.28;
      state.pitch += (-leanForward - state.pitch) * pitchRate;
      state.roll += (-leanRight - state.roll) * pitchRate;
    } else {
      const maxTilt = 0.45;
      state.pitch += (-forwardIn * maxTilt - state.pitch) * pitchRate;
      state.roll += (-rightIn * maxTilt - state.roll) * pitchRate;
      const aForward = -GRAVITY_WORLD * thrust * Math.sin(state.pitch) * Math.cos(state.roll);
      const aRight = -GRAVITY_WORLD * thrust * Math.sin(state.roll);
      const drag = 0.09;
      state.vx += ((fwdX * aForward + rightX * aRight) - (state.vx - windX) * drag) * dt;
      state.vz += ((fwdZ * aForward + rightZ * aRight) - (state.vz - windZ) * drag) * dt;
    }

    // --- Yaw ------------------------------------------------------------------
    // Manual feels the rotor's torque: more collective swings the nose, and
    // the pedals have to answer it. Stabilised does that for you.
    const torque = manual && state.engineRunning ? -(state.collective - HELI_HOVER_COLLECTIVE) * 0.5 : 0;
    const yawTarget = pedal * (manual ? 1 : 0.9) + (airborne ? torque : 0);
    state.yawRate += (yawTarget - state.yawRate) * Math.min(1, dt * (manual ? 1.5 : 3.5));
    state.heading += state.yawRate * dt * (airborne ? 1 : 0.5);

    // --- Move -----------------------------------------------------------------
    position.x += state.vx * dt;
    position.z += state.vz * dt;
    position.y += vs * dt;
    if (airborne && this.weather.active && !this.lessonWind) {
      position.y += this.weather.vertical * dt * (manual ? 1 : 0.5);
      state.roll += this.weather.rollKick * dt;
    }
    const overGround = Math.hypot(state.vx, state.vz);
    state.verticalSpeed = vs;
    state.velocity = overGround / KNOTS_TO_WORLD;
    state.gamma = clamp(Math.atan2(vs, Math.max(overGround, 0.02)), -1.3, 1.3);
    state.aileron = state.roll;

    this.updateGear(dt);
    if (this.resolveImpact(overGround, dt)) return;
    // Resting on the skids is not sinking.
    vs = state.verticalSpeed;

    // Hovering: off the ground, almost still, for a few seconds.
    const hovering = this.airborne && aglM > 3 && state.velocity < 8 && Math.abs(vs) < 0.1;
    this.hoverTime = hovering ? this.hoverTime + dt : 0;
    if (this.hoverTime >= 4 && !this.hoverDone) {
      this.hoverDone = true;
      this.onHover?.();
    }

    this.plane.position.copy(position);
    this.plane.rotation.set(state.pitch + this.weather.pitchKick, -state.heading, state.roll);
    const controls = this.plane.userData.controls;
    if (controls) {
      spinRotors(controls, dt, state.rotorRpm);
      // From the cockpit the blurred rotor would be a dark smear across the sky.
      controls.disc.visible = this.cameraMode !== "cockpit";
      if (controls.cyclic) {
        controls.cyclic.rotation.x = -forwardIn * 0.3;
        controls.cyclic.rotation.z = -rightIn * 0.3;
      }
    }
    this.vario += (vs * 10 - this.vario) * Math.min(1, dt / 0.8);
    if (this.history.length > 900) this.history.shift();
    this.history.push(this.snapshot());
  }

  /** Upward normal of the terrain, from four height samples around a point. */
  terrainNormal(x, z) {
    const step = 1.5;
    return new THREE.Vector3(
      this.getTerrainHeight(x - step, z) - this.getTerrainHeight(x + step, z),
      step * 2,
      this.getTerrainHeight(x, z - step) - this.getTerrainHeight(x, z + step),
    ).normalize();
  }

  /** What the aircraft is about to arrive on. */
  surfaceAt(x, z) {
    if (this.sampleElevation(x, z) <= WATERLINE_METRES) return "water";
    if (this.airfieldGround && this.airfieldGround.coverageAt(x, z) > 0.6) return "pavement";
    if (this.helipads?.onPad(x, z)) return "pavement";
    return "rough";
  }

  /**
   * Handles contact with the ground or a structure. Returns true when the
   * flight is over, in which case the caller stops updating it.
   *
   * The judgement uses closing speed along the surface normal rather than rate
   * of descent, so a level run into rising ground is scored as the impact it is
   * instead of as a gentle arrival.
   */
  resolveImpact(speedWorld, dt = 0) {
    const { position } = this.state;
    // Small, because contact is measured at the airframe's extremities: the
    // belly point already sits at the bottom of the tyres.
    const clearance = 0.004;

    // Test every extremity, not just the centre, and take whichever is deepest
    // into the surface: that is the part that actually struck.
    const points = this.plane.userData.contactPoints;
    // The belly contact rides up as the gear stows.
    if (points && this.plane.userData.bellyGearUp !== undefined) {
      points[0].y = -THREE.MathUtils.lerp(
        this.plane.userData.bellyGearUp,
        this.plane.userData.bellyGearDown,
        this.state.gearPosition,
      );
    }
    const attitude = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.state.pitch, -this.state.heading, this.state.roll, "YXZ"),
    );
    let contact = null;
    // Starts below zero so that an aircraft resting exactly on its wheels still
    // registers as touching. A strict "penetrating" test declared a parked
    // aircraft airborne, which handed lateral input back to the ailerons and
    // let it bank into the runway.
    let deepest = -Infinity;
    let hitObstacle = false;
    const sample = new THREE.Vector3();
    for (const offset of points ?? []) {
      sample.copy(offset).applyQuaternion(attitude).add(position);
      const groundHere = this.getTerrainHeight(sample.x, sample.z);
      const structure = this.airfieldGround?.obstacleHeightAt(sample.x, sample.z) ?? 0;
      let structureTop = structure > 0 ? groundHere + structure : groundHere;
      // Buildings and towers: anything solid under this point of the airframe.
      let solidTop = this.solids.topAt(sample.x, sample.z, sample.y);
      if (solidTop !== null && solidTop > structureTop) structureTop = solidTop;
      else solidTop = null;
      const surfaceTop = structureTop;
      const penetration = surfaceTop + clearance - sample.y;
      if (penetration > deepest) {
        deepest = penetration;
        contact = sample.clone();
        hitObstacle = structureTop > groundHere && sample.y < structureTop + clearance;
        // Settling gently onto a roof is a landing, not a collision.
        if (hitObstacle && solidTop !== null && structureTop - sample.y < ROOF_BAND
          && speedWorld < ROOF_MAX_KT * KNOTS_TO_WORLD && -this.state.verticalSpeed * 10 < ROOF_MAX_SINK) hitObstacle = false;
      }
    }

    // A rolling aircraft does not leave the ground just because the surface
    // fell away beneath it: it follows the step down at the pavement edge.
    const rolling = !this.airborne && this.state.verticalSpeed <= 0;
    if (!contact || deepest < -(rolling ? ROLL_FOLLOW_DROP : CONTACT_BAND)) {
      this.airborne = true;
      this.offRunway = false;
      this.lastSurface = null;
      return false;
    }
    // An aircraft already rolling follows the surface down as well as up —
    // pavement is drawn proud of the earth around it, so a wheel that only ever
    // rose would climb off the runway edge and be reported as flying. One
    // arriving from the air is only ever lifted, so a touchdown cannot snap it
    // downward. The contact band bounds how far either can move in a frame.
    // Wheels hold the aircraft up, not down: it follows the surface while
    // settling or rolling level, but a climbing aircraft is never pulled back.
    const settling = !this.airborne && this.state.verticalSpeed <= 0;
    const lift = settling ? deepest : Math.max(0, deepest);

    const helicopter = AIRCRAFT[this.aircraftId].helicopter;
    // A helicopter moves where its velocity says, not where its nose points.
    const velocity = helicopter
      ? new THREE.Vector3(this.state.vx, this.state.verticalSpeed, this.state.vz)
      : new THREE.Vector3(
        Math.sin(this.state.heading) * speedWorld,
        this.state.verticalSpeed,
        -Math.cos(this.state.heading) * speedWorld,
      );
    // A wall is taken head-on; open ground is taken along its slope.
    const normal = hitObstacle
      ? new THREE.Vector3(-velocity.x, 0, -velocity.z).normalize()
      : this.terrainNormal(contact.x, contact.z);
    const closing = Math.max(0, -velocity.dot(normal));

    const impact = classifyImpact({
      // World units are ten metres, so closing speed converts straight across.
      normalSpeed: closing * 10,
      groundSpeedKt: this.state.velocity,
      bankDeg: Math.abs(THREE.MathUtils.radToDeg(this.state.roll)),
      // Skids take a nose-low flare in their stride: forward flight leans the
      // whole machine over, and that is not a nose-first arrival.
      pitchDeg: Math.max(THREE.MathUtils.radToDeg(this.state.pitch), helicopter ? -12 : -90),
      gearDown: this.state.gear,
      surface: hitObstacle ? "obstacle" : this.surfaceAt(contact.x, contact.z),
      // World units per second to feet per minute.
      sinkFpm: Math.max(0, -this.state.verticalSpeed) * 10 * 196.85,
      leniency: LANDING_LENIENCY[this.aircraftId] ?? 1,
      amphibious: this.aircraftId === "a5",
    });

    if (impact.surface === "pavement") this.offRunway = false;
    if (impact.rolloff) {
      // Dirt and grass drag hard on the wheels. The braking fades with speed so
      // a slow aircraft can still be taxied back.
      const drag = ROUGH_DRAG_G * GRAVITY_WORLD * Math.min(1, this.state.velocity / 15);
      this.state.velocity = Math.max(0, this.state.velocity - (drag * dt) / KNOTS_TO_WORLD);
      if (!this.offRunway && this.lastSurface === "pavement") {
        this.offRunway = true;
        this.onRunOff?.(impact);
      }
    }
    if (impact.waterRun) {
      // An amphibian on the water: the hull drags it to a stop, harder the faster it goes.
      const drag = 0.2 * GRAVITY_WORLD * Math.min(1, this.state.velocity / 12);
      this.state.velocity = Math.max(0, this.state.velocity - (drag * dt) / KNOTS_TO_WORLD);
    }
    this.lastSurface = impact.surface;

    if (impact.outcome === OUTCOME.WRECK || impact.outcome === OUTCOME.DESTROYED) {
      position.y += lift;
      this.beginCrash(impact, velocity, contact);
      return true;
    }

    // Survivable arrival: lift by however far the lowest part of the airframe
    // went under, so a raised nose does not leave the tail pinned to the runway.
    // The flight path flattens onto the ground rather than continuing downward.
    position.y += lift;
    if (this.state.verticalSpeed < 0) this.state.verticalSpeed = 0;
    if (this.state.gamma < 0) this.state.gamma = 0;
    if (this.airborne) {
      this.airborne = false;
      // On the wheels a released stick goes back to holding the nose level.
      this.state.pitchTrim = 0;
      this.onTouchdown?.(impact);
    }
    return false;
  }

  beginCrash(impact, velocity, contact) {
    if (this.crash) return;
    this.crashed = true;
    this.crashImpact = impact;
    this.state.throttle = 0;
    this.state.velocity = 0;
    this.plane.position.copy(this.state.position);
    this.plane.rotation.set(this.state.pitch, -this.state.heading, this.state.roll);
    this.crash = new CrashSequence({
      scene: this.scene,
      plane: this.plane,
      impact,
      velocity,
      groundAt: (x, z) => this.getTerrainHeight(x, z),
      wind: this.cloudDrift,
      effects: this.crashEffects,
      contact,
    });
    this.crashOrbit = Math.random() * Math.PI * 2;
    // Starts near where the chase camera was, then backs off to frame the wreck.
    this.crashCameraDistance = Math.max(4, AIRCRAFT[this.aircraftId].chaseDistance * 2.2);
    this.onCrash?.(impact);
  }

  /** Clears a wreck and rebuilds an intact aircraft ready to fly again. */
  clearCrash() {
    if (!this.crash) return;
    this.crash.dispose();
    this.crash = null;
    this.crashed = false;
    this.crashImpact = null;
    this.scene.remove(this.plane);
    this.plane = this.buildAircraft(AIRCRAFT[this.aircraftId]);
    this.measureAirframe(this.plane);
    this.prepareGear(this.plane);
    this.scene.add(this.plane);
  }

  /**
   * Cinematic view of the wreck: pulls back from the impact, drifts around it,
   * and shakes hard on the initial blast.
   */
  updateCrashCamera(dt) {
    const target = this.crash.focus;
    this.crashOrbit += dt * 0.22;
    const pullBack = this.crash.destroyed ? 17 : 11;
    this.crashCameraDistance = THREE.MathUtils.lerp(
      this.crashCameraDistance,
      pullBack,
      1 - Math.exp(-dt * 1.3),
    );
    const radius = this.crashCameraDistance;
    const desired = new THREE.Vector3(
      target.x + Math.sin(this.crashOrbit) * radius,
      target.y + radius * 0.42,
      target.z + Math.cos(this.crashOrbit) * radius,
    );
    desired.y = Math.max(desired.y, this.getTerrainHeight(desired.x, desired.z) + 2);
    this.camera.up.set(0, 1, 0);
    this.camera.position.lerp(desired, 1 - Math.exp(-dt * 1.6));

    const shake = this.crash.shake;
    if (shake > 0.002 && !this.reducedMotion.matches) {
      this.camera.position.x += (Math.random() - 0.5) * shake * 2.2;
      this.camera.position.y += (Math.random() - 0.5) * shake * 2.2;
      this.camera.position.z += (Math.random() - 0.5) * shake * 2.2;
    }
    this.camera.lookAt(target);
  }

  updateCamera(dt) {
    if (this.crash) {
      this.plane.visible = !this.crash.destroyed;
      this.updateCrashCamera(dt);
      return;
    }
    if (!this.running) {
      this.previewOrbit += dt * 0.035;
      const { centre, radius, height } = this.previewCircuit;
      const target = new THREE.Vector3(...centre);
      // Lower and closer than the framing was drawn for, so the ground, not the haze, fills the view.
      this.camera.position.set(
        target.x + Math.sin(this.previewOrbit) * radius * 0.6,
        height * 0.62,
        target.z + Math.cos(this.previewOrbit) * radius * 0.6,
      );
      this.camera.lookAt(target);
      this.plane.visible = false;
      return;
    }
    // An aircraft can carry its interior either as a separate group that is
    // swapped in for the cockpit view, or modelled into the airframe itself —
    // in which case the airframe simply stays drawn.
    const hasInterior =
      this.plane.userData.interiorBuiltIn || Boolean(this.plane.userData.cockpitInterior);
    this.plane.visible = this.cameraMode !== "cockpit" || hasInterior;
    if (this.plane.userData.cockpitInterior) {
      this.plane.userData.cockpitInterior.visible = this.cameraMode === "cockpit";
    }
    if (this.plane.userData.exterior && this.plane.userData.hideExteriorInCockpit) {
      this.plane.userData.exterior.visible = this.cameraMode !== "cockpit";
    }
    // One mesh or several: a painted propeller carries its stripes as a
    // separate layer, and both have to fade together.
    const blades = this.plane.userData.controls?.propellerBlade;
    for (const propellerBlade of blades ? [blades].flat() : []) {
      const inCockpit = this.cameraMode === "cockpit";
      propellerBlade.material.opacity = inCockpit ? 0.22 : 1;
      propellerBlade.material.depthWrite = !inCockpit;
    }
    const forward = new THREE.Vector3(Math.sin(this.state.heading), 0, -Math.cos(this.state.heading));
    const spec = AIRCRAFT[this.aircraftId];
    if (this.cameraMode === "chase") {
      this.camera.up.set(0, 1, 0);
      const right = new THREE.Vector3(Math.cos(this.state.heading), 0, Math.sin(this.state.heading));
      const orbit = this.chaseOrbit;
      const resetDue = (
        !orbit.dragging
        && performance.now() - orbit.lastInputAt >= 5000
      );
      if (resetDue) {
        orbit.targetYaw = 0;
        orbit.targetPitch = 0;
      }

      if (resetDue && this.reducedMotion.matches) {
        orbit.yaw = 0;
        orbit.pitch = 0;
      } else {
        const response = orbit.dragging ? 18 : resetDue ? 2.8 : 10;
        const amount = 1 - Math.exp(-dt * response);
        orbit.yaw = THREE.MathUtils.lerp(orbit.yaw, orbit.targetYaw, amount);
        orbit.pitch = THREE.MathUtils.lerp(orbit.pitch, orbit.targetPitch, amount);
      }

      const horizontalDistance = spec.chaseDistance * Math.cos(orbit.pitch);
      // Orbit the aircraft itself, not a point farther down its flight path.
      // Keeping both the camera radius and look target on the same anchor
      // makes the plane stay locked to the centre of the screen while dragging.
      const orbitAnchor = this.state.position.clone();
      const desired = orbitAnchor.clone()
        .addScaledVector(forward, -Math.cos(orbit.yaw) * horizontalDistance)
        .addScaledVector(right, Math.sin(orbit.yaw) * horizontalDistance)
        .add(new THREE.Vector3(
          0,
          spec.chaseHeight + Math.sin(orbit.pitch) * spec.chaseDistance,
          0,
        ));
      const cameraResponse = orbit.dragging ? 12 : resetDue ? 4.5 : 5;
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * cameraResponse));
      this.camera.lookAt(orbitAnchor);
      // A hint of speed in the lens when camera feel is on; cosmetic only.
      const wantFov = 58 + (this.headFeel.enabled ? THREE.MathUtils.clamp(this.state.velocity / spec.maxSpeed, 0, 1) * 6 : 0);
      if (Math.abs(this.camera.fov - wantFov) > 0.05) {
        this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 2);
        this.camera.updateProjectionMatrix();
      }
    } else if (this.plane.userData.cockpitEye) {
      this.plane.updateMatrixWorld(true);
      const view = this.cockpitView;
      const glance = this.readGlance(dt);
      const settle = 1 - Math.exp(-dt * (glance.active ? 16 : 14));
      view.yaw = THREE.MathUtils.lerp(view.yaw, view.targetYaw + glance.yaw, settle);
      view.pitch = THREE.MathUtils.lerp(view.pitch, view.targetPitch + glance.pitch, settle);
      this.updateHeadFeel(dt);
      const feel = this.feel;
      const comfort = this.headFeel.enabled;

      const base = this.plane.userData.cockpitEye;
      // Seat position and (when comfort allows) the head's own motion, in the
      // aircraft's axes: x right, y up, z aft.
      const eye = this.feelEye.copy(base);
      eye.x += comfort ? feel.ox : 0;
      eye.y += this.headFeel.seatUp + (comfort ? feel.oy : 0);
      eye.z -= this.headFeel.seatFwd;
      eye.z += comfort ? feel.oz : 0;
      // Swing the line of sight about the eye in body axes, so "left" means the
      // left window whatever attitude the aircraft is in. Pitch first about the
      // body lateral axis, then yaw about the body vertical: the same order a
      // head turns, and it keeps the horizon level as you look around.
      const sight = this.plane.userData.cockpitLook.clone().sub(base)
        .applyAxisAngle(AXIS_X, view.pitch + (comfort ? feel.pitch : 0))
        .applyAxisAngle(AXIS_Y, view.yaw + (comfort ? feel.yaw : 0));

      const cockpit = this.plane.localToWorld(eye.clone());
      const look = this.plane.localToWorld(eye.clone().add(sight));
      const up = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(this.plane.getWorldQuaternion(new THREE.Quaternion()));
      this.camera.position.copy(cockpit);
      this.camera.up.copy(up);
      this.camera.lookAt(look);
    } else {
      const cockpit = this.state.position.clone()
        .addScaledVector(forward, spec.cockpitOffset)
        .add(new THREE.Vector3(0, spec.cockpitOffset * 0.35, 0));
      this.camera.position.copy(cockpit);
      const look = cockpit.clone().addScaledVector(forward, 20);
      look.y += Math.sin(this.state.pitch) * 4;
      this.camera.up.set(-Math.sin(this.state.roll), Math.cos(this.state.roll), 0);
      this.camera.lookAt(look);
    }
  }

  /** Held keys and the right stick glance the head about without disturbing a dragged view. */
  readGlance(dt) {
    const out = this.glanceOut ??= { yaw: 0, pitch: 0, active: false };
    const keys = this.keys;
    let yaw = 0;
    let pitch = 0;
    let active = false;
    if (keys.has("arrowleft")) { yaw -= 1.35; active = true; }
    if (keys.has("arrowright")) { yaw += 1.35; active = true; }
    if (keys.has("u")) { pitch += 0.7; active = true; }
    // Instrument glance: look down at the panel.
    if (keys.has("i")) { pitch -= 0.42; active = true; }
    if (keys.has("n") && this.airports?.nearestThreshold(this.state.position.x, this.state.position.z, this.threshold)) {
      // Quick glance: hold N to look at the nearest runway end, release to come back.
      const state = this.state;
      const dx = this.threshold.x - state.position.x;
      const dz = this.threshold.z - state.position.z;
      let relative = Math.atan2(dx, -dz) - state.heading;
      relative = Math.atan2(Math.sin(relative), Math.cos(relative));
      const ground = Math.max(this.getTerrainHeight(this.threshold.x, this.threshold.z), 0);
      yaw = THREE.MathUtils.clamp(relative, -2.4, 2.4);
      pitch = THREE.MathUtils.clamp(Math.atan2(ground - state.position.y, Math.hypot(dx, dz)) - state.pitch, -1, 0.3);
      active = true;
    }
    if (this.padSeen) {
      const pad = navigator.getGamepads?.()[0];
      if (pad && pad.axes.length >= 4) {
        if (Math.abs(pad.axes[2]) > 0.2) { yaw += pad.axes[2] * 2.2; active = true; }
        if (Math.abs(pad.axes[3]) > 0.2) { pitch -= pad.axes[3] * 0.9; active = true; }
      }
    }
    // Seat: Page Up / Page Down for height, Home / End for forward and back.
    const head = this.headFeel;
    const step = dt * 0.05;
    if (keys.has("pageup")) { head.seatUp = THREE.MathUtils.clamp(head.seatUp + step, -0.08, 0.08); this.feel.seatSaved = false; }
    if (keys.has("pagedown")) { head.seatUp = THREE.MathUtils.clamp(head.seatUp - step, -0.08, 0.08); this.feel.seatSaved = false; }
    if (keys.has("home")) { head.seatFwd = THREE.MathUtils.clamp(head.seatFwd + step, -0.1, 0.1); this.feel.seatSaved = false; }
    if (keys.has("end")) { head.seatFwd = THREE.MathUtils.clamp(head.seatFwd - step, -0.1, 0.1); this.feel.seatSaved = false; }
    out.yaw = yaw;
    out.pitch = pitch;
    out.active = active;
    return out;
  }

  saveHeadFeel() {
    this.feel.seatSaved = true;
    try {
      localStorage.setItem(HEAD_FEEL_KEY, JSON.stringify(this.headFeel));
    } catch {
      // Still applies for this visit.
    }
  }

  /**
   * The head's own motion in the cockpit: it lags a little behind the
   * aircraft's acceleration (pulled down in a turn or pull-up, thrown aside by
   * a skid, shaken by a touchdown, the engine and storm air). Entirely a camera
   * effect measured from the flight, off unless "Head motion" is on.
   */
  updateHeadFeel(dt) {
    const f = this.feel;
    if (!this.headFeel.enabled || dt <= 0) {
      if (f.primed) {
        f.primed = false;
        f.x = f.y = f.z = f.vx = f.vy = f.vz = 0;
        f.ox = f.oy = f.oz = f.pitch = f.yaw = 0;
      }
      return;
    }
    const step = Math.min(dt, 0.05);
    const state = this.state;
    const pos = state.position;
    if (!f.primed) {
      f.lastX = pos.x; f.lastY = pos.y; f.lastZ = pos.z;
      f.velX = f.velY = f.velZ = 0;
      f.accX = f.accY = f.accZ = 0;
      f.lastAirborne = this.airborne;
      f.primed = true;
      return;
    }
    const vx = (pos.x - f.lastX) / step;
    const vy = (pos.y - f.lastY) / step;
    const vz = (pos.z - f.lastZ) / step;
    f.lastX = pos.x; f.lastY = pos.y; f.lastZ = pos.z;
    const clampA = (v) => THREE.MathUtils.clamp(v, -60, 60);
    const lp = Math.min(1, step * 9);
    f.accX += (clampA((vx - f.velX) / step) - f.accX) * lp;
    f.accY += (clampA((vy - f.velY) / step) - f.accY) * lp;
    f.accZ += (clampA((vz - f.velZ) / step) - f.accZ) * lp;
    f.velX = vx; f.velY = vy; f.velZ = vz;

    // Proper acceleration (what the seat feels), in the aircraft's axes, in g.
    const a = this.feelAcc.set(f.accX, f.accY + GRAVITY_WORLD, f.accZ);
    this.plane.getWorldQuaternion(this.feelQuat).invert();
    a.applyQuaternion(this.feelQuat).multiplyScalar(1 / GRAVITY_WORLD);
    a.y -= 1;
    const clamp = THREE.MathUtils.clamp;
    const tx = clamp(-a.x * 0.03, -0.05, 0.05);
    const ty = clamp(-a.y * 0.022, -0.045, 0.045);
    const tz = clamp(-a.z * 0.02, -0.04, 0.04);

    // Touchdown: a short jolt scaled by how hard the wheels arrived.
    if (this.airborne) f.lastSink = state.verticalSpeed * 10;
    else if (f.lastAirborne) f.vy -= clamp(Math.abs(f.lastSink) * 0.12, 0.05, 0.5);
    f.lastAirborne = this.airborne;

    const w = 8;
    const damp = 2 * 0.45 * w;
    f.vx += (w * w * (tx - f.x) - damp * f.vx) * step;
    f.vy += (w * w * (ty - f.y) - damp * f.vy) * step;
    f.vz += (w * w * (tz - f.z) - damp * f.vz) * step;
    f.x += f.vx * step;
    f.y += f.vy * step;
    f.z += f.vz * step;

    f.clock += step;
    const t = f.clock;
    const spec = AIRCRAFT[this.aircraftId];
    const running = state.engineRunning && !spec.glider ? 1 : 0;
    const buzz = running * (0.0003 + 0.0006 * clamp(state.throttle, 0, 1));
    const buffet = clamp(this.weather?.rain ?? 0, 0, 1) * clamp(state.velocity / 120, 0.2, 1);
    f.ox = f.x + Math.sin(t * 143) * buzz + buffet * 0.004 * (Math.sin(t * 9.1) + 0.7 * Math.sin(t * 14.3 + 1.3));
    f.oy = f.y + Math.sin(t * 187 + 0.6) * buzz + buffet * 0.005 * (Math.sin(t * 7.7 + 0.4) + 0.6 * Math.sin(t * 12.9));
    f.oz = f.z;
    f.pitch = ty * 0.5 + buffet * 0.004 * Math.sin(t * 8.3);
    f.yaw = -tx * 0.3 + buffet * 0.004 * Math.sin(t * 6.7 + 2);
  }

  /** The F-35's head-up display: shown in its cockpit view only. */
  updateHud(dt) {
    const wanted = this.running && !this.paused && this.cameraMode === "cockpit" && AIRCRAFT[this.aircraftId].code === "F-35" && this.avionics > 0.5;
    if (!wanted) {
      this.hud?.show(false);
      return;
    }
    this.hud ??= new HeadUpDisplay(this.renderer.domElement);
    const fresh = !this.hud.shown;
    this.hud.show(true);
    if (fresh) this.driveInstruments(0);
    this.hud.update(dt, this.flightData, this.camera, this.plane, this.state.gamma * 180 / Math.PI);
  }

  /** Fills the shared FlightData from the real sim state and redraws the cockpit's live dials and screens. */
  driveInstruments(dt) {
    const ud = this.plane.userData;
    const gauges = ud.instruments;
    const glass = ud.glass;
    const hudOn = this.hud?.shown;
    if (!gauges && !glass && !hudOn) return;
    const state = this.state;
    const spec = AIRCRAFT[this.aircraftId];
    const d = this.flightData;
    const f = this.feel;
    const toDeg = 180 / Math.PI;
    d.speedKt = state.velocity;
    d.altFt = Math.max(0, state.position.y) * 32.8084;
    d.pitchDeg = state.pitch * toDeg;
    // The sim's roll is negative to the right; the instruments want right positive.
    d.rollDeg = -state.roll * toDeg;
    d.headingDeg = (((state.heading * toDeg) % 360) + 360) % 360;
    // Turn rate from the heading change, smoothed; the ball from what a
    // coordinated turn at this bank and speed would need.
    if (dt > 0) {
      const change = Math.atan2(Math.sin(state.heading - f.lastHeading), Math.cos(state.heading - f.lastHeading));
      const rate = (change / Math.min(dt, 0.1)) * toDeg;
      f.turnRate += (THREE.MathUtils.clamp(rate, -30, 30) - f.turnRate) * Math.min(1, dt * 6);
      const speed = Math.max(20, state.velocity) * 0.5144;
      const want = Math.tan(THREE.MathUtils.clamp(-state.roll, -1.2, 1.2)) - (speed * f.turnRate / toDeg) / 9.81;
      f.slip += (THREE.MathUtils.clamp(want, -0.2, 0.2) - f.slip) * Math.min(1, dt * 4);
    }
    f.lastHeading = state.heading;
    d.turnRate = f.turnRate;
    d.slip = f.slip;
    d.vsiFpm = (spec.glider ? this.vario : state.verticalSpeed * 10) * 196.85;
    const throttle = THREE.MathUtils.clamp(state.throttle, 0, 1);
    d.throttle = throttle;
    d.engineOn = Boolean(state.engineRunning) && !spec.glider;
    const up = this.startup;
    const rpmTarget = up && up.crank > 0 ? 210 : d.engineOn ? 800 + 1900 * Math.pow(throttle, 0.8) : 0;
    this.rpmShown += (rpmTarget - this.rpmShown) * Math.min(1, dt * (up ? 1.1 : 8));
    d.rpm = this.rpmShown;
    d.rotorPct = (state.rotorRpm ?? 1) * 100;
    d.torquePct = throttle * 100;
    d.power = this.avionics;
    d.fuelFrac = spec.fuelCapacity ? THREE.MathUtils.clamp(state.fuel / spec.fuelCapacity, 0, 1) : 0;
    d.oilPsi = d.engineOn ? 38 + 52 * THREE.MathUtils.clamp(d.rpm / 2700, 0, 1) : 0;
    d.night = this.nightLevel ?? 0;
    // Kollsman knob: [ lowers, ] raises.
    if (this.keys.has("[")) this.kollsman = Math.max(28.5, this.kollsman - dt * 0.3);
    if (this.keys.has("]")) this.kollsman = Math.min(31, this.kollsman + dt * 0.3);
    d.kollsman = Math.round(this.kollsman * 100) / 100;

    const options = this.instrumentOptions;
    gauges?.update(dt, d, options);
    if (glass) {
      const nav = this.navMap;
      if (nav?.ready && nav.mapBounds) {
        const map = this.mapData;
        const [west, north, east, south] = nav.mapBounds;
        map.base = nav.baseCanvas;
        map.west = west;
        map.north = north;
        map.worldWidth = east - west;
        map.worldDepth = south - north;
        map.airports = AIRPORTS;
        map.x = state.position.x;
        map.z = state.position.z;
        glass.mfd?.setMap(map);
      }
      for (let i = 0; i < glass.screens.length; i += 1) glass.screens[i].update(dt, d, options);
    }
  }

  updateSun() {
    const focus = this.running ? this.state.position : this.camera.position;
    this.sun.position.set(focus.x + this.sunOffset.x, focus.y + this.sunOffset.y, focus.z + this.sunOffset.z);
    this.sun.target.position.set(focus.x, focus.y, focus.z);
    this.sun.target.updateMatrixWorld();
    if (this.sky) this.sky.position.copy(this.camera.position);
    if (this.airports) {
      // Windsocks follow the weather's wind (or a lesson's): downwind, filling with speed.
      let vx = 0;
      let vz = 0;
      if (this.lessonWind) {
        vx = this.lessonWind.x;
        vz = this.lessonWind.z;
      } else if (this.weather?.active) {
        vx = this.weather.windVelocity.x;
        vz = this.weather.windVelocity.y;
      }
      const knots = (Math.hypot(vx, vz) * 10) / 0.5144;
      const toward = Math.atan2(vx, -vz);
      if (this.region?.id === "new-york") this.airports.cull(this.camera.position.x, this.camera.position.z, 1300);
      this.airports.setWind(THREE.MathUtils.radToDeg(toward) + 180, knots, this.waterUniforms.waterTime.value);
    }
    // The haze leans toward wherever the light is: the glow's own direction
    // when a Light preset places one, otherwise the sun.
    if (this.scene.fog?.setSun) {
      const sky = this.sky?.material.uniforms;
      const direction = sky && sky.glowStrength.value > 0 ? sky.sunDir.value : this.sunOffset;
      this.scene.fog.setSun(direction);
      if (sky) {
        const detail = this.graphicsLevel?.skyDetail ?? 1;
        sky.cirrusAmount.value = (CIRRUS[this.weather?.id] ?? 1) * detail;
        sky.haloAmount.value = detail;
        sky.rayAmount.value = this.graphicsLevel?.godRays ?? 1;
        this.updateCloudShadows(direction);
        this.updateCloudLight(direction);
        this.updateSunGlare(direction);
        const time = this.waterUniforms.waterTime.value;
        sky.cirrusDrift.value.set(time * 0.0016, time * 0.0007);
        sky.airSun.value.copy(direction).normalize();
        // The land is fogged after tone mapping, in display colours; the sky is
        // written raw, so it is handed the display value to match.
        sky.airFog.value.copy(this.scene.fog.color).convertLinearToSRGB();
      }
    }
  }

  /** A warm bloom over the screen where the sun is, when it is in front of the camera. */
  updateSunGlare(direction) {
    if (!this.sunGlare) {
      const glare = document.createElement("div");
      glare.id = "sunGlare";
      glare.setAttribute("aria-hidden", "true");
      Object.assign(glare.style, {
        position: "fixed",
        left: "0",
        top: "0",
        width: "120vmax",
        height: "120vmax",
        marginLeft: "-60vmax",
        marginTop: "-60vmax",
        pointerEvents: "none",
        opacity: "0",
        mixBlendMode: "screen",
        zIndex: "1",
        background: "radial-gradient(circle, rgba(255,236,200,0.42) 0%, rgba(255,205,150,0.14) 6%, rgba(255,180,120,0.04) 20%, rgba(255,180,120,0) 40%)",
      });
      document.body.appendChild(glare);
      this.sunGlare = glare;
    }
    const level = this.graphicsLevel?.sunGlare ?? 1;
    const day = 1 - Math.min(1, (this.nightLevel ?? 0) * 1.5);
    const forward = this._glareForward ?? (this._glareForward = new THREE.Vector3());
    const sun = this._glareSun ?? (this._glareSun = new THREE.Vector3());
    this.camera.getWorldDirection(forward);
    sun.copy(direction).normalize();
    const facing = forward.dot(sun);
    let opacity = 0;
    if (level > 0 && day > 0 && this.running && facing > 0.8) {
      const cockpit = this.cameraMode === "cockpit" ? 1 : 0.5;
      // A low sun glares more than a high one, and cloud in front of it softens it.
      const low = 1 - THREE.MathUtils.smoothstep(sun.y, 0.1, 0.8) * 0.5;
      opacity = THREE.MathUtils.smoothstep(facing, 0.8, 0.995) * cockpit * low * day * 0.55;
    }
    if (opacity > 0.004) {
      const point = sun.multiplyScalar(5000).add(this.camera.position).project(this.camera);
      const x = (point.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-point.y * 0.5 + 0.5) * window.innerHeight;
      this.sunGlare.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    }
    const text = opacity.toFixed(3);
    if (this.sunGlare.style.opacity !== text) this.sunGlare.style.opacity = text;
  }

  /** Drives the cloud-shadow mask: how strong, how much of the ground, where the sun slants it, and which way it drifts. */
  updateCloudShadows(sunDirection) {
    const weather = this.weather;
    const scale = CLOUD_SHADE_UNIFORMS.cloudShadeA.value.z;
    const config = CLOUD_SHADOWS[weather?.id] ?? CLOUD_SHADOWS.clear;
    const level = this.graphicsLevel?.cloudShadows ?? 1;
    const day = 1 - Math.min(1, (this.nightLevel ?? 0) * 1.2);
    const length = sunDirection.length() || 1;
    const sunY = Math.max(sunDirection.y / length, 0.15);
    const deck = (weather?.cloudBase ?? 0) + (weather?.preset?.deck?.base ?? 0) + 15;
    CLOUD_SHADE_UNIFORMS.cloudShadeA.value.x = config.strength * level * day * (this.running ? 1 : 0);
    CLOUD_SHADE_UNIFORMS.cloudShadeA.value.y = deck;
    CLOUD_SHADE_UNIFORMS.cloudShadeA.value.w = config.cover;
    const drift = weather?.drift;
    CLOUD_SHADE_UNIFORMS.cloudShadeB.value.set(
      drift ? -drift.x * scale : 0,
      drift ? -drift.y * scale : 0,
      sunDirection.x / length / sunY,
      sunDirection.z / length / sunY,
    );
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    // A hidden tab has nothing to show: skip the work, and let the clock's next
    // delta be the short one the cap already handles.
    if (document.hidden) {
      this.clock.getDelta();
      return;
    }
    const began = performance.now();
    // Graphics Auto watches the real time between frames while a flight is under way.
    if (this.lastFrameAt && this.running && !this.paused) this.onFrameTime?.((began - this.lastFrameAt) / 1000);
    this.lastFrameAt = began;
    let dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.crash && !this.paused) {
      // A brief hit-stop for weight, not a long slow-motion replay: dragging it
      // out makes the explosion feel like it arrives late.
      const ramp = THREE.MathUtils.smoothstep(this.crash.elapsed, 0.06, 0.5);
      dt *= this.reducedMotion.matches ? 1 : THREE.MathUtils.lerp(0.55, 1, ramp);
      this.crash.update(dt);
    }
    this.crashEffects.update(dt);
    this.updateFlight(dt);
    this.onFrame?.(dt);
    this.recorder.step(dt, this.state, this.running && !this.paused && !this.crashed);
    this.updateCamera(dt);
    if (this.ghost.active) this.onGhost?.(this.ghost.update(this.recorder.time));
    this.life.update(this.paused ? 0 : dt);
    this.bayScenery.update(this.clock?.elapsedTime ?? performance.now() / 1000);
    this.nyScenery.update(this.clock?.elapsedTime ?? performance.now() / 1000);
    this.trees.update(this.paused ? 0 : dt);
    this.roads.update(this.paused ? 0 : dt);
    this.traffic.update(this.paused ? 0 : dt);
    this.rivers.update();
    this.buildings.update(this.paused ? 0 : dt);
    this.cityGlow.update();
    if (this.wingman.active) {
      if (!this.running) this.wingman.end();
      else if (!this.paused) this.wingman.update(dt);
    }
    this.updateSun();
    this.updateClouds(dt);
    this.weather.update(dt);
    // Rain and cloud bead on the glass in the cockpit view.
    if (!this.canopyDrops) this.canopyDrops = new CanopyDrops();
    this.canopyDrops.update(
      dt,
      Math.min(1, Math.max(this.weather.rain, this.weather.inCloud * 0.7, this.weather.id === "overcast" && this.state.position.y > 0 ? 0.3 : 0)),
      Math.min(1, this.state.velocity / 60),
      this.cameraMode === "cockpit" && this.running && !this.paused && this.weather.active,
      this.weather.rain > 0.6 && this.qualityLevel !== "low" && !AIRCRAFT[this.aircraftId]?.glider,
    );
    this.updateTow(dt);
    this.updateSoaring(dt);
    this.nightLights.update(dt);
    this.landingLight.update();
    this.updateCockpitGlow();
    this.updateOcean(dt);
    if (this.shadowEvery > 1) {
      this.shadowTick = ((this.shadowTick ?? 0) + 1) % this.shadowEvery;
      this.renderer.shadowMap.needsUpdate = this.shadowTick === 0;
    }
    // The setup preview looks down from many kilometres up; thin the haze for that
    // one frame so the ground shows, and put it back for the flight.
    const fog = this.scene.fog;
    const keptDensity = fog.density;
    if (!this.running) fog.density = keptDensity * 0.15;
    this.renderer.render(this.scene, this.camera);
    fog.density = keptDensity;
    this.perf?.frame(performance.now() - began);
  }
}

class FlightMap {
  constructor(flightWorld, miniCanvas, fullCanvas) {
    this.world = flightWorld;
    this.miniCanvas = miniCanvas;
    this.fullCanvas = fullCanvas;
    this.baseCanvas = document.createElement("canvas");
    this.ready = false;
    // The expanded map can be zoomed and panned; `cu`/`cv` are the map point at the centre of the view.
    this.view = { zoom: 1, cu: 0.5, cv: 0.5 };
    this.pointers = new Map();
    this.bindFullMap();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  resetView() {
    this.view = { zoom: 1, cu: 0.5, cv: 0.5 };
  }

  /** Zooms to `zoom` (1..8) keeping the map point under (px, py), in canvas pixels, where it is. */
  zoomAt(zoom, px, py) {
    const view = this.view;
    const next = Math.min(8, Math.max(1, zoom));
    const frame = this.fullFrame;
    if (frame) {
      const u = view.cu + (px - frame.width / 2) / (frame.mapW0 * view.zoom);
      const v = view.cv + (py - frame.height / 2) / (frame.mapH0 * view.zoom);
      view.cu = u - (px - frame.width / 2) / (frame.mapW0 * next);
      view.cv = v - (py - frame.height / 2) / (frame.mapH0 * next);
    }
    view.zoom = next;
    this.clampView();
  }

  clampView() {
    const view = this.view;
    const half = 0.5 / view.zoom;
    view.cu = view.zoom <= 1 ? 0.5 : Math.min(1 - half, Math.max(half, view.cu));
    view.cv = view.zoom <= 1 ? 0.5 : Math.min(1 - half, Math.max(half, view.cv));
  }

  centreOnAircraft() {
    const { u, v } = this.coordinates();
    this.view.zoom = Math.max(this.view.zoom, 3);
    this.view.cu = u;
    this.view.cv = v;
    this.clampView();
  }

  /** Drag to pan, wheel or pinch to zoom, double-click or double-tap to centre, keys for the rest. */
  bindFullMap() {
    const canvas = this.fullCanvas;
    const local = (event) => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    canvas.style.touchAction = "none";
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const at = local(event);
      this.zoomAt(this.view.zoom * Math.exp(-event.deltaY * 0.0015), at.x, at.y);
    }, { passive: false });
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, local(event));
      this.pinch = null;
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!this.pointers.has(event.pointerId)) return;
      const previous = this.pointers.get(event.pointerId);
      const now = local(event);
      this.pointers.set(event.pointerId, now);
      const frame = this.fullFrame;
      if (!frame) return;
      if (this.pointers.size === 1) {
        this.view.cu -= (now.x - previous.x) / (frame.mapW0 * this.view.zoom);
        this.view.cv -= (now.y - previous.y) / (frame.mapH0 * this.view.zoom);
        this.clampView();
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoomAt(this.view.zoom * (distance / this.pinch), (a.x + b.x) / 2, (a.y + b.y) / 2);
        this.pinch = distance;
      }
    });
    const lift = (event) => {
      this.pointers.delete(event.pointerId);
      this.pinch = null;
    };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("dblclick", () => this.centreOnAircraft());
    window.addEventListener("keydown", (event) => {
      if (!mapOpen || event.ctrlKey || event.metaKey) return;
      const frame = this.fullFrame;
      const key = event.key.toLowerCase();
      const step = 0.12 / this.view.zoom;
      if (key === "+" || key === "=") this.zoomAt(this.view.zoom * 1.4, (frame?.width ?? 0) / 2, (frame?.height ?? 0) / 2);
      else if (key === "-" || key === "_") this.zoomAt(this.view.zoom / 1.4, (frame?.width ?? 0) / 2, (frame?.height ?? 0) / 2);
      else if (key === "c") this.centreOnAircraft();
      else if (key === "0") this.resetView();
      else if (key === "arrowleft") this.view.cu -= step;
      else if (key === "arrowright") this.view.cu += step;
      else if (key === "arrowup") this.view.cv -= step;
      else if (key === "arrowdown") this.view.cv += step;
      else return;
      this.clampView();
      event.preventDefault();
    });
  }

  buildBaseMap() {
    if (!this.world.terrains.length || !this.world.mapBounds) return false;
    // Framed on the surveyed area, not on any far terrain drawn behind it.
    const [west, north, east, south] = this.world.mapBounds;
    const worldWidth = east - west;
    const worldDepth = south - north;
    const width = 1200;
    const height = Math.round(width * worldDepth / worldWidth);
    this.baseCanvas.width = width;
    this.baseCanvas.height = height;
    const context = this.baseCanvas.getContext("2d");
    const region = this.world.region;
    context.fillStyle = region?.map?.surround ?? "#5ba1b8";
    context.fillRect(0, 0, width, height);

    // An area with no coast spends the whole sea-to-summit ramp above the top
    // stop, so the shading is stretched over the elevations it actually has.
    const [floor, ceiling] = region?.sea === false
      ? this.world.terrains.reduce(
        ([low, high], { metadata }) => [
          Math.min(low, metadata.elevationRange[0]),
          Math.max(high, metadata.elevationRange[1]),
        ],
        [Infinity, -Infinity],
      )
      : [0, 0];
    const inland = region?.sea === false;
    const lake = region?.waterLevelM ?? null;
    const waterInk = new THREE.Color(region?.map?.water ?? "#2f5f80");
    const lakeColor = [waterInk.r, waterInk.g, waterInk.b].map((c) => Math.round(Math.sqrt(c) * 255));
    const stops = region?.map?.ramp
      ?? [[96, 84, 72], [148, 92, 66], [176, 124, 86], [186, 168, 128], [198, 196, 176]];

    // Far terrain lies almost entirely outside the frame; drawing it would be
    // a two-hundred-kilometre image scaled down to a few pixels of overlap.
    for (const terrain of this.world.terrains.filter(({ far }) => !far)) {
      const [sourceWidth, sourceHeight] = terrain.metadata.samples;
      const source = document.createElement("canvas");
      source.width = sourceWidth;
      source.height = sourceHeight;
      const sourceContext = source.getContext("2d");
      const image = sourceContext.createImageData(sourceWidth, sourceHeight);
      for (let index = 0; index < terrain.heights.length; index += 1) {
        const elevation = terrain.heights[index];
        const previous = index > sourceWidth ? terrain.heights[index - sourceWidth] : elevation;
        let color;
        // A lake at altitude reads as low ground on an elevation ramp, so an
        // area that has one names its surface and it is drawn as water.
        if (inland && lake !== null && Math.abs(elevation - lake) < 3) color = lakeColor;
        else if (inland) {
          // Canyon floor through red rock to a pale rim.
          const t = THREE.MathUtils.clamp((elevation - floor) / (ceiling - floor), 0, 1);
          const scaled = t * (stops.length - 1);
          const low = Math.min(stops.length - 2, Math.floor(scaled));
          const blend = scaled - low;
          color = stops[low].map((channel, k) => Math.round(channel + (stops[low + 1][k] - channel) * blend));
        // The USGS seamless DEM uses exactly 0 m for ocean/no-data across much
        // of each source tile. Match the 3D waterline on the navigation map.
        } else if (elevation <= WATERLINE_METRES) color = [91, 161, 184];
        else if (elevation < 35) color = [207, 207, 148];
        else if (elevation < 180) color = [141, 170, 117];
        else if (elevation < 420) color = [106, 145, 101];
        else if (elevation < 700) color = [92, 124, 91];
        else color = [105, 107, 91];
        const contour = elevation > 0 && Math.floor(elevation / 100) !== Math.floor(previous / 100);
        const offset = index * 4;
        image.data[offset] = color[0] - (contour ? 18 : 0);
        image.data[offset + 1] = color[1] - (contour ? 18 : 0);
        image.data[offset + 2] = color[2] - (contour ? 14 : 0);
        image.data[offset + 3] = 255;
      }
      sourceContext.putImageData(image, 0, 0);
      const bounds = terrain.bounds;
      context.drawImage(
        source,
        ((bounds[0] - west) / worldWidth) * width,
        ((bounds[1] - north) / worldDepth) * height,
        ((bounds[2] - bounds[0]) / worldWidth) * width,
        ((bounds[3] - bounds[1]) / worldDepth) * height,
      );
    }
    this.mapBounds = this.world.mapBounds;
    this.ready = true;
    return true;
  }

  sizeCanvas(canvas) {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { context, width: bounds.width, height: bounds.height };
  }

  coordinates() {
    const [west, north, east, south] = this.mapBounds ?? this.world.mapBounds;
    const worldWidth = east - west;
    const worldDepth = south - north;
    return {
      u: (this.world.state.position.x - west) / worldWidth,
      v: (this.world.state.position.z - north) / worldDepth,
      worldWidth,
      worldDepth,
      west,
      north,
    };
  }

  drawAircraft(context, x, y, heading, size) {
    context.save();
    context.translate(x, y);
    context.rotate(heading);
    context.shadowColor = "rgba(11, 39, 57, .35)";
    context.shadowBlur = size * 0.7;
    context.fillStyle = "#fffaf0";
    context.strokeStyle = "#e86534";
    context.lineWidth = Math.max(2, size * 0.14);
    context.beginPath();
    context.moveTo(0, -size);
    context.lineTo(size * 0.56, size * 0.7);
    context.lineTo(0, size * 0.4);
    context.lineTo(-size * 0.56, size * 0.7);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  drawAirports(context, project, expanded) {
    context.save();
    context.textAlign = "center";
    context.textBaseline = "top";
    context.strokeStyle = "#173d52";
    context.lineWidth = expanded ? 3 : 2;
    context.lineCap = "round";
    for (const airport of AIRPORTS) {
      const point = project(airport.x, airport.z);
      if (!point || point.x < -20 || point.y < -20) continue;
      // Every paved runway is drawn to scale, so the map matches the airfield.
      for (const [x1, z1, x2, z2] of airport.lines) {
        const from = project(x1, z1);
        const to = project(x2, z2);
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
      }
      if (!airport.lines.length) {
        context.beginPath();
        context.moveTo(point.x, point.y - (expanded ? 11 : 7));
        context.lineTo(point.x, point.y + (expanded ? 11 : 7));
        context.stroke();
      }
      if (expanded) {
        context.fillStyle = "#173d52";
        context.font = "700 11px Inter, sans-serif";
        context.fillText(airport.code, point.x, point.y + 16);
      }
    }
    context.restore();
  }

  /** The next stop of a mission: a ring, with a line from the aircraft pointing the way. */
  drawMissionMarker(context, project, expanded) {
    const marker = missionMarker;
    if (!marker) return;
    const target = project(marker.x, marker.z);
    const { position } = this.world.state;
    const from = project(position.x, position.z);
    context.save();
    context.strokeStyle = "#d86627";
    context.fillStyle = "rgba(216,102,39,.25)";
    context.lineWidth = expanded ? 3 : 2;
    context.setLineDash([6, 6]);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(target.x, target.y);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.arc(target.x, target.y, expanded ? 12 : 8, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.restore();
  }

  drawMini() {
    const { context, width, height } = this.sizeCanvas(this.miniCanvas);
    context.fillStyle = this.world.region?.map?.surround ?? "#5ba1b8";
    context.fillRect(0, 0, width, height);
    if (!this.ready) {
      context.fillStyle = "#fff";
      context.font = "600 11px Inter, sans-serif";
      context.fillText("LOADING TERRAIN", 16, height / 2);
      return;
    }
    const { u, v, worldWidth, worldDepth, west, north } = this.coordinates();
    const viewWidth = 1800;
    const viewDepth = viewWidth * height / width;
    const sourceWidth = this.baseCanvas.width * viewWidth / worldWidth;
    const sourceHeight = this.baseCanvas.height * viewDepth / worldDepth;
    const sourceX = Math.max(0, Math.min(this.baseCanvas.width - sourceWidth, u * this.baseCanvas.width - sourceWidth / 2));
    const sourceY = Math.max(0, Math.min(this.baseCanvas.height - sourceHeight, v * this.baseCanvas.height - sourceHeight / 2));
    context.drawImage(this.baseCanvas, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
    const project = (x, z) => ({
      x: (((x - west) / worldWidth) * this.baseCanvas.width - sourceX) / sourceWidth * width,
      y: (((z - north) / worldDepth) * this.baseCanvas.height - sourceY) / sourceHeight * height,
    });
    this.drawAirports(context, project, false);
    this.drawMissionMarker(context, project, false);
    const aircraft = project(this.world.state.position.x, this.world.state.position.z);
    this.drawAircraft(context, aircraft.x, aircraft.y, this.world.state.heading, 10);
  }

  drawFull() {
    const { context, width, height } = this.sizeCanvas(this.fullCanvas);
    context.fillStyle = this.world.region?.map?.surround ?? "#5ba1b8";
    context.fillRect(0, 0, width, height);
    if (!this.ready) return;
    const scale = Math.min(width / this.baseCanvas.width, height / this.baseCanvas.height);
    const mapW0 = this.baseCanvas.width * scale;
    const mapH0 = this.baseCanvas.height * scale;
    this.fullFrame = { width, height, mapW0, mapH0 };
    const mapWidth = mapW0 * this.view.zoom;
    const mapHeight = mapH0 * this.view.zoom;
    const left = width / 2 - this.view.cu * mapWidth;
    const top = height / 2 - this.view.cv * mapHeight;
    context.drawImage(this.baseCanvas, left, top, mapWidth, mapHeight);
    context.strokeStyle = "rgba(255,255,255,.22)";
    context.lineWidth = 1;
    for (let step = 0.2; step < 1; step += 0.2) {
      context.beginPath();
      context.moveTo(left + mapWidth * step, top);
      context.lineTo(left + mapWidth * step, top + mapHeight);
      context.stroke();
      context.beginPath();
      context.moveTo(left, top + mapHeight * step);
      context.lineTo(left + mapWidth, top + mapHeight * step);
      context.stroke();
    }
    const { u, v, worldWidth, worldDepth, west, north } = this.coordinates();
    const project = (x, z) => ({
      x: left + ((x - west) / worldWidth) * mapWidth,
      y: top + ((z - north) / worldDepth) * mapHeight,
    });
    this.drawAirports(context, project, true);
    this.drawMissionMarker(context, project, true);
    this.drawAircraft(context, left + u * mapWidth, top + v * mapHeight, this.world.state.heading, 15);
  }

  updateReadout() {
    const { x, z } = this.world.state.position;
    const bounds = this.world.terrainMetadata.sourceBounds;
    const [referenceWidth, referenceDepth] = this.world.terrainMetadata.worldSize;
    const longitude = bounds[0] + (x / referenceWidth + 0.5) * (bounds[2] - bounds[0]);
    const latitude = bounds[3] - (z / referenceDepth + 0.5) * (bounds[3] - bounds[1]);
    const heading = (Math.round(THREE.MathUtils.radToDeg(this.world.state.heading)) % 360 + 360) % 360;
    document.querySelector("#mapPositionValue").textContent = `${latitude.toFixed(4)}° N · ${Math.abs(longitude).toFixed(4)}° W`;
    document.querySelector("#mapHeadingValue").textContent = `${heading.toString().padStart(3, "0")}°`;
    document.querySelector("#mapAltitudeValue").textContent = `${Math.round(Math.max(0, this.world.state.position.y) * 32.8084).toLocaleString()} ft`;
    document.querySelector("#mapSpeedValue").textContent = `${Math.round(this.world.state.velocity)} KIAS`;
  }

  frame() {
    if (!this.ready) this.buildBaseMap();
    if (this.world.running) {
      this.drawMini();
      if (mapOpen) {
        this.drawFull();
        this.updateReadout();
      }
    }
    requestAnimationFrame(this.frame);
  }
}

const world = new FlightWorld(document.querySelector("#world"));
const setup = document.querySelector(".setup");
const hud = document.querySelector("#hud");
const cockpitFrame = document.querySelector("#cockpitFrame");
const controlHint = document.querySelector("#controlHint");
const pausePanel = document.querySelector("#pausePanel");
const miniMapButton = document.querySelector("#miniMapButton");
const mapOverlay = document.querySelector("#mapOverlay");
const closeMapButton = document.querySelector("#closeMapButton");
const toast = document.querySelector("#toast");
const flightMap = new FlightMap(world, document.querySelector("#miniMapCanvas"), document.querySelector("#fullMapCanvas"));
world.navMap = flightMap;
const landmarkCallouts = new LandmarkCallouts(world, document.querySelector("#landmarkCallout"), () => AIRPORTS);
landmarkCallouts.onShow = (place) => {
  school.landmarkSeen(place.name);
  const area = activeRegion().id;
  const { fresh, area: page } = career.stamp(`landmark:${area}:${place.name}`, area);
  if (!fresh) return null;
  refreshCareer();
  announceCareer([], 4500);
  if (page) areaCompleted(page);
  return place.hidden ? "Hidden discovery · added to your Atlas" : "New in your Atlas";
};
let regionId = REGIONS[0].id;
let airportIndex = 0;
let airStart = false;
// Free flight with a lead aircraft to follow: an air start on the area's hero line.
let wingmanOn = false;
// Graphics quality manager, created once the weather controls exist.
let quality = null;
// A helicopter can also start on one of the area's helipads.
let padStart = false;
let padIndex = 0;
let mapOpen = false;
// "free" or "school": which kind of flight the setup screen is preparing.
let mode = "free";
let currentLesson = null;
let currentMission = null;
let lessonCardOpen = false;
let hintTimer;
let toastTimer;
const fuelSelections = Object.fromEntries(Object.keys(AIRCRAFT).map((id) => [id, 100]));

const activeRegion = () => REGIONS.find(({ id }) => id === regionId) ?? REGIONS[0];

// Air starts hand over in level cruise, trimmed. Speed is a multiple of the
// type's takeoff (stall) speed, so every aircraft starts comfortably flying
// rather than below the stall.
const AIR_START_SPEED_FACTOR = 1.6;
// Over an airport, the aircraft starts this high above the field (800 m).
const AIRPORT_AIR_START_AGL = 80;
const AIR_START_MIN_CLEARANCE_FT = 1000;
// A helicopter's hover start: 60 m over an airport, 300 ft over a scenic spot.
const HELI_START_AGL = 6;
// Rotor speed gained per second while spooling up from idle: idle to flight speed in about six seconds.
const ROTOR_SPOOL_RATE = 0.09;
const HELI_SCENIC_AGL = 300;
const FEET_PER_UNIT = 32.8084;

/**
 * The area's hand-picked air start, used from its first departure; any other
 * departure starts above its own airport. Null until the scenery is loaded.
 */
function scenicAirStart() {
  const region = activeRegion();
  if (airportIndex !== 0 || !region.scenic || !world.terrainMetadata) return null;
  return region.scenic;
}

/**
 * A soaring start puts the glider where there is something to climb: on the
 * windward side of a ridge when the wind is up, otherwise a short glide from
 * the strongest thermal nearby. Null when the air offers nothing (night,
 * overcast), in which case the ordinary air start is used.
 */
function soaringPoseAt(x, z, { ridgeRadius = 0, thermalRadius = 0, speed }) {
  const lift = world.lift;
  if (ridgeRadius && lift.wind() >= 3) {
    const ridge = lift.findRidge(x, z, ridgeRadius);
    if (ridge) {
      return {
        x: ridge.x - lift.dir.x * 6,
        z: ridge.z - lift.dir.y * 6,
        y: ridge.ground + 22,
        heading: ridge.heading,
        speed,
        why: "ridge",
      };
    }
  }
  if (thermalRadius && lift.heat >= 0.2) {
    const thermal = lift.findThermal(x, z, thermalRadius);
    if (thermal) {
      // A short glide from the strongest thermal nearby, heading for its core.
      const heading = (THREE.MathUtils.radToDeg(Math.atan2(x - thermal.x, -(z - thermal.z))) + 360) % 360;
      const back = THREE.MathUtils.degToRad(heading);
      const y = thermal.ground + 45;
      const centre = lift.centreAt(thermal, y);
      return {
        x: centre.x - Math.sin(back) * thermal.radius * 3,
        z: centre.y + Math.cos(back) * thermal.radius * 3,
        y,
        heading,
        speed,
        why: "thermal",
      };
    }
  }
  return null;
}

function soaringPose(speed) {
  const airport = AIRPORTS[airportIndex];
  return soaringPoseAt(airport.x, airport.z, { ridgeRadius: 700, thermalRadius: 800, speed });
}

/** Where an air start puts the aircraft: world position, heading and speed. */
function airStartPose(aircraftId) {
  const helicopter = Boolean(AIRCRAFT[aircraftId].helicopter);
  const speed = helicopter ? 0 : AIRCRAFT[aircraftId].takeoff * AIR_START_SPEED_FACTOR;
  const soaring = AIRCRAFT[aircraftId].glider && airportIndex === 0 && world.terrainMetadata ? soaringPose(speed) : null;
  if (soaring) return soaring;
  const scenic = scenicAirStart();
  if (!scenic) {
    const airport = AIRPORTS[airportIndex];
    return {
      x: airport.x,
      z: airport.z,
      y: world.getTerrainHeight(airport.x, airport.z) + (helicopter ? HELI_START_AGL : AIRPORT_AIR_START_AGL),
      heading: airport.heading,
      speed,
    };
  }
  const { x, z } = landmarkToWorld(world.terrainMetadata, scenic);
  // The poses were chosen with room to spare, but never hand over closer to
  // the ground than the minimum, whatever the elevation model says here.
  let ground = 0;
  for (let ring = 0; ring <= 2; ring += 1) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      // Rings 30 and 60 units out (300 and 600 m).
      ground = Math.max(ground, world.getTerrainHeight(
        x + Math.cos(angle) * ring * 30, z + Math.sin(angle) * ring * 30));
    }
  }
  // A helicopter hovers low over the spot, close enough to see the detail.
  if (helicopter) {
    // Where the spot is open water, hover over the nearest pad on the shore instead.
    const pads = world.helipads?.pads ?? [];
    // Not in New York: the nearest pad there is downtown, among the towers, with the statue out of sight.
    if (!scenic.hoverOnWater && world.surfaceAt(x, z) === "water" && pads.length) {
      const pad = pads.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
      return { x: pad.x, z: pad.z, y: pad.y + HELI_SCENIC_AGL / FEET_PER_UNIT, heading: scenic.heading, speed };
    }
    return { x, z, y: ground + HELI_SCENIC_AGL / FEET_PER_UNIT, heading: scenic.heading, speed };
  }
  const y = Math.max(scenic.altitudeFt, AIR_START_MIN_CLEARANCE_FT) / FEET_PER_UNIT;
  return {
    x,
    z,
    y: Math.max(y, ground + AIR_START_MIN_CLEARANCE_FT / FEET_PER_UNIT),
    heading: scenic.heading,
    speed,
  };
}

function updateStartModeButtons() {
  const glider = Boolean(AIRCRAFT[selectedAircraftId()].glider);
  const heli = Boolean(AIRCRAFT[selectedAircraftId()].helicopter);
  const runwayButton = document.querySelector("#runwayButton");
  const airButton = document.querySelector("#airStartButton");
  runwayButton.innerHTML = glider ? '<span aria-hidden="true">⇥</span> Tow launch'
    : heli ? '<span aria-hidden="true">⇥</span> On the ground' : '<span aria-hidden="true">⇥</span> Runway';
  airButton.innerHTML = glider ? '<span aria-hidden="true">↗</span> Soaring start'
    : heli ? '<span aria-hidden="true">↗</span> Hover start' : '<span aria-hidden="true">↗</span> Air start';
  const padButton = document.querySelector("#padStartButton");
  const hasPads = heli && (world.helipads?.pads.length ?? 0) > 0;
  padButton.hidden = !hasPads;
  if (!hasPads) padStart = false;
  const wingmanButton = document.querySelector("#wingmanButton");
  wingmanButton.hidden = glider;
  if (glider) wingmanOn = false;
  wingmanButton.setAttribute("aria-pressed", String(wingmanOn));
  document.querySelector("#runwayButton").setAttribute("aria-pressed", String(!airStart && !padStart && !wingmanOn));
  document.querySelector("#airStartButton").setAttribute("aria-pressed", String(airStart && !wingmanOn));
  padButton.setAttribute("aria-pressed", String(padStart));
}

const radioBox = document.querySelector("#radio");
const radioText = document.querySelector("#radioText");
let radioTimer;
// The lead's calls are text over a quiet pill; a follow mission shows them in its own strip instead.
world.wingman.onRadio = (text) => {
  if (missions.active && missions.mission.type === "follow") return;
  radioText.textContent = text;
  radioBox.classList.add("is-visible");
  clearTimeout(radioTimer);
  radioTimer = setTimeout(() => radioBox.classList.remove("is-visible"), 7000);
};

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

/** Moves the whole setup screen — copy, preview and departure — to an area. */
/** Area-only weather (Karl's fog) is offered in its own area and nowhere else. */
function syncWeatherRow() {
  for (const entry of WEATHER) {
    if (!entry.areas) continue;
    const label = document.querySelector(`input[name="weather"][value="${entry.id}"]`)?.closest("label");
    if (!label) continue;
    const here = entry.areas.includes(regionId);
    label.hidden = !here;
    const input = label.querySelector("input");
    if (!here && input.checked) {
      const clear = document.querySelector('input[name="weather"][value="clear"]');
      clear.checked = true;
    }
  }
}

function selectRegion(id) {
  regionId = id;
  syncWeatherRow();
  quality?.settling();
  padStart = false;
  padIndex = 0;
  const region = activeRegion();
  if (region.orbit) world.previewCircuit = region.orbit;
  // Areas are separate worlds, so this swaps the scenery rather than adding to
  // it. The picker is reseeded straight away and filled in properly once the
  // area's baked airfields land.
  if (region.built) {
    resetAirports(region);
    airportIndex = 0;
    world.loadScenery(region);
  }

  document.querySelector("#conditionTime").textContent = region.time;
  document.querySelector("#conditionVisibility").textContent = region.visibility;
  document.querySelector("#previewConditions").textContent = region.conditions;
  document.querySelector("#previewHeading").textContent = region.heading;
  document.querySelector("#previewBlurb").textContent = region.blurb;
  document.querySelector("#map-title").textContent = `${region.place} flight map`;
  document.documentElement.style.setProperty("--map-surround", region.map?.surround ?? "#5ba1b8");
  // The preview is still circling whichever area was built last, so an area
  // without scenery is veiled rather than passed off as its own.
  setup.classList.toggle("is-unbuilt", !region.built);
  syncLight();
  updateAirport();
}

function updateAirport() {
  document.querySelector("#airportList")?.setAttribute("hidden", "");
  document.querySelector("#airportButton")?.setAttribute("aria-expanded", "false");
  const region = activeRegion();
  const airport = AIRPORTS[airportIndex] ?? null;
  const code = document.querySelector("#airportCode");
  const name = document.querySelector("#airportName");
  const runwayButton = document.querySelector("#runwayButton");
  const launchButton = document.querySelector("#launchButton");

  if (!region.built || !airport) {
    code.textContent = "No runways yet";
    name.textContent = `${region.name} scenery is still being built`;
    document.querySelector("#airportButton").disabled = true;
    runwayButton.disabled = true;
    runwayButton.title = "";
    document.querySelector("#airStartButton").disabled = true;
    launchButton.disabled = true;
    document.querySelector("#launchLabel").textContent = `${region.name} is not flyable yet`;
    return;
  }

  // With Air start chosen, the departure line says where you will be flying
  // rather than which runway you won't be using.
  const scenic = airStart ? scenicAirStart() : null;
  const pad = padStart ? world.helipads?.pads[padIndex % world.helipads.pads.length] : null;
  if (pad) {
    code.textContent = `Helipad · ${pad.name}`;
    name.textContent = `${{ hospital: "Hospital", lodge: "Lodge", viewpoint: "Viewpoint" }[pad.kind]} · lit at night`;
  } else if (scenic) {
    code.textContent = `Air start · ${scenic.place}`;
    name.textContent = `${scenic.line} · ${scenic.altitudeFt.toLocaleString("en-US")} ft`;
  } else if (airStart) {
    code.textContent = `Air start · Over ${airport.code}`;
    name.textContent = `${airport.locale} · ${(Math.round(AIRPORT_AIR_START_AGL * FEET_PER_UNIT / 100) * 100).toLocaleString("en-US")} ft above ${airport.name}`;
  } else {
    code.textContent = `${airport.code} · Runway ${airport.runway}`;
    name.textContent = `${airport.locale} · ${airport.name}`;
  }
  // An area with one airfield has nothing to cycle to, but dimming the button
  // the way an unavailable one is dimmed reads as "no departure here" rather
  // than "this is the only one".
  const airportButton = document.querySelector("#airportButton");
  // With a helipad start the button cycles pads, so a one-airfield area still has somewhere to go.
  const cycles = padStart ? (world.helipads?.pads.length ?? 0) > 1 : AIRPORTS.length > 1;
  airportButton.disabled = !cycles;
  airportButton.classList.toggle("is-sole", !cycles);
  runwayButton.disabled = false;
  runwayButton.setAttribute(
    "aria-label",
    airport.ends.length > 1
      ? "Use runway start or change departure runway"
      : "Use runway start",
  );
  runwayButton.title = airport.ends.length
    ? `Runways: ${airport.ends.map(({ ident }) => ident).join(", ")}`
    : "Loading runway data";
  document.querySelector("#airStartButton").disabled = false;
  launchButton.disabled = false;
  document.querySelector("#launchLabel").textContent = "Start flight";
  updateStartModeButtons();
  if (mode === "school") updateSchoolLaunch();
  if (mode === "missions") updateMissionLaunch();
}

function selectedAircraftId() {
  return document.querySelector('input[name="aircraft"]:checked')?.value ?? "c172";
}

function updateFuelPlanner() {
  const id = selectedAircraftId();
  const spec = AIRCRAFT[id];
  // A glider has no tank: the whole row steps aside rather than show an empty one.
  const fuelGroup = document.querySelector("#fuelRange").closest("fieldset");
  fuelGroup.hidden = Boolean(spec.glider) || mode !== "free";
  const percentage = fuelSelections[id];
  const amount = spec.fuelCapacity * percentage / 100;
  const range = document.querySelector("#fuelRange");

  range.value = percentage;
  range.style.setProperty("--fuel-fill", `${percentage}%`);
  document.querySelector("#fuelKind").textContent = spec.fuelKind;
  document.querySelector("#fuelAmount").textContent = formatFuelAmount(spec, amount);
  document.querySelector("#fuelPercent").textContent = `${percentage}%`;
  document.querySelector("#fuelCapacity").textContent = `${formatFuelAmount(spec, spec.fuelCapacity)} ${spec.fuelCapacityLabel}`;
  document.querySelector("#fuelDetails").textContent = amount > 0
    ? `About ${formatEndurance(amount / spec.cruiseFuelBurn)} at cruise power.`
    : "No usable fuel — the engine will remain off.";
}

function toggleCamera() {
  world.setCameraMode(world.cameraMode === "chase" ? "cockpit" : "chase");
  const cockpit = world.cameraMode === "cockpit";
  document.body.classList.toggle("is-cockpit", cockpit);
  cockpitFrame.classList.toggle("is-visible", cockpit);
  document.querySelector("#cameraButton").textContent = `Camera · ${cockpit ? "Cockpit" : "Chase"}`;
  showToast(cockpit ? "Cockpit view" : "Elevated chase view");
}

function setPaused(paused, showPanel = true) {
  if (!world.running) return;
  world.paused = paused;
  pausePanel.classList.toggle("is-visible", paused && showPanel);
  document.querySelector("#pauseButton").textContent = paused ? "Paused" : "Pause";
}

function togglePause() {
  if (lessonCardOpen) return;
  setPaused(!world.paused);
}

function openExpandedMap() {
  if (!world.running || mapOpen) return;
  mapOpen = true;
  setPaused(true, false);
  flightMap.resetView();
  mapOverlay.classList.add("is-visible");
  mapOverlay.setAttribute("aria-hidden", "false");
  hud.setAttribute("inert", "");
  closeMapButton.focus();
}

function closeExpandedMap() {
  if (!mapOpen) return;
  mapOpen = false;
  mapOverlay.classList.remove("is-visible");
  mapOverlay.setAttribute("aria-hidden", "true");
  hud.removeAttribute("inert");
  setPaused(false, false);
  miniMapButton.focus();
}

function rewind() {
  if (lessonCardOpen) return;
  const recovered = world.rewind();
  if (recovered) {
    school.rewound();
    missions.rewound();
  }
  hideCrashPanel();
  if (recovered) showToast("Rewound five seconds");
  else showToast("Fly a little longer before rewinding");
  setPaused(false);
}

const crashPanel = document.querySelector("#crashPanel");
const crashVignette = document.querySelector("#crashVignette");
let crashPanelTimer;

const CRASH_COPY = {
  wreck: {
    kicker: "Airframe written off",
    title: "You walked away.",
    tone: "survived",
  },
  destroyed: {
    kicker: "Non-survivable impact",
    title: "Aircraft destroyed.",
    tone: "lost",
  },
};

function hideCrashPanel() {
  clearTimeout(crashPanelTimer);
  crashPanel.classList.remove("is-visible");
  crashPanel.setAttribute("aria-hidden", "true");
  crashVignette.classList.remove("is-visible");
  hud.removeAttribute("inert");
}

function showCrashPanel(impact) {
  const copy = CRASH_COPY[impact.outcome] ?? CRASH_COPY.destroyed;
  crashPanel.dataset.tone = copy.tone;
  document.querySelector("#crashKicker").textContent = copy.kicker;
  document.querySelector("#crash-title").textContent = copy.title;
  const cause = impact.cause.charAt(0).toUpperCase() + impact.cause.slice(1);
  document.querySelector("#crashCause").textContent = `${cause}.`;
  document.querySelector("#crashImpact").textContent = `${impact.normalSpeed.toFixed(1)} m/s`;
  // Descent is quoted the way a vertical speed indicator reads it.
  const descent = Math.round(Math.abs(world.state.verticalSpeed) * 1968.5 / 50) * 50;
  document.querySelector("#crashDescent").textContent = `${descent.toLocaleString()} ft/min`;
  document.querySelector("#crashSpeed").textContent = `${Math.round(impact.groundSpeedKt)} kt`;
  document.querySelector("#crashBank").textContent = `${Math.round(impact.bankDeg)}°`;

  crashVignette.classList.add("is-visible");
  clearTimeout(crashPanelTimer);
  // Let the crash play before the panel interrupts it.
  crashPanelTimer = setTimeout(() => {
    crashPanel.classList.add("is-visible");
    crashPanel.setAttribute("aria-hidden", "false");
    hud.setAttribute("inert", "");
    document.querySelector("#crashRewindButton").focus();
  }, 2600);
}

world.onCrash = (impact) => {
  sound.crash(impact);
  showCrashPanel(impact);
};
world.onTouchdown = (impact) => {
  school.arrived(impact);
  missions.arrived(impact);
  sound.touchdown(impact);
  if (impact.outcome === "hard") showToast("Hard landing");
  stampAirport(impact);
  announceCareer(career.landed({
    sinkFpm: impact.normalSpeed * FPM_PER_MPS,
    night: world.lightId === "night",
    storm: world.weather.id === "storm",
    aircraft: world.aircraftId,
    area: activeRegion().id,
  }), 1800);
};

world.onRunOff = () => showToast("Ran off the runway");

const sound = new FlightSound();
const soundButton = document.querySelector("#soundButton");
function updateSoundButton() {
  soundButton.textContent = `Sound · ${sound.enabled ? "On" : "Off"}`;
  soundButton.setAttribute("aria-pressed", String(sound.enabled));
}
updateSoundButton();
document.querySelectorAll("#soundPanel [data-mix]").forEach((input) => {
  input.value = String(Math.round(sound.mix[input.dataset.mix] * 100));
  input.addEventListener("input", () => sound.setMix(input.dataset.mix, Number(input.value) / 100));
});
const voiceCues = new VoiceCues(sound);
const OPTION_LABELS = {
  callouts: ["Callouts", { off: "Off", lessons: "Lessons", on: "On" }, "#calloutsButton"],
  radio: ["Radio chatter", { off: "Off", free: "Free flight", on: "Always" }, "#radioButton"],
};
function updateVoiceButtons() {
  for (const [key, [name, labels, selector]] of Object.entries(OPTION_LABELS)) {
    document.querySelector(selector).textContent = `${name} · ${labels[sound.options[key]]}`;
  }
}
updateVoiceButtons();
for (const [key, [, , selector]] of Object.entries(OPTION_LABELS)) {
  document.querySelector(selector).addEventListener("click", () => {
    const choices = OPTION_CHOICES[key];
    sound.setOption(key, choices[(choices.indexOf(sound.options[key]) + 1) % choices.length]);
    updateVoiceButtons();
  });
}
soundButton.addEventListener("click", () => {
  sound.setEnabled(!sound.enabled);
  if (!sound.enabled) voiceCues.cancel();
  updateSoundButton();
});

// Assists and quality for the weather, remembered between visits.
const WEATHER_PREFS = "horizon.weather.v1";
function loadWeatherPrefs() {
  try {
    return JSON.parse(localStorage.getItem(WEATHER_PREFS) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
const weatherPrefs = loadWeatherPrefs();
function saveWeatherPrefs() {
  try {
    localStorage.setItem(WEATHER_PREFS, JSON.stringify(weatherPrefs));
  } catch {
    // Not remembered between visits; the toggles still work now.
  }
}
// Phones and small laptops start on the lighter clouds unless told otherwise.
const lowEnd = window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
// Graphics Auto owns the clouds' detail unless the player has chosen one themselves.
world.weather.quality = weatherPrefs.clouds ?? "high";
world.weather.autoQuality = false;
world.weather.calm = Boolean(weatherPrefs.calm);
const turbulenceButton = document.querySelector("#turbulenceButton");
// Soaring assist and the first-time "Lift!" hint, remembered between visits.
const SOARING_PREFS = "horizon.soaring.v1";
let soaringPrefs = {};
try {
  soaringPrefs = JSON.parse(localStorage.getItem(SOARING_PREFS) ?? "{}") ?? {};
} catch {
  soaringPrefs = {};
}
function saveSoaringPrefs() {
  try {
    localStorage.setItem(SOARING_PREFS, JSON.stringify(soaringPrefs));
  } catch {
    // Not remembered between visits; the toggle still works now.
  }
}
const assistButton = document.querySelector("#assistButton");
function updateAssistButton() {
  assistButton.textContent = `Soaring assist · ${world.soaringVisuals.assist ? "On" : "Off"}`;
  assistButton.setAttribute("aria-pressed", String(world.soaringVisuals.assist));
}
world.soaringVisuals.setAssist(Boolean(soaringPrefs.assist));
updateAssistButton();
assistButton.addEventListener("click", () => {
  world.soaringVisuals.setAssist(!world.soaringVisuals.assist);
  soaringPrefs.assist = world.soaringVisuals.assist;
  saveSoaringPrefs();
  updateAssistButton();
});
const HELI_PREFS = "horizon.helicopter.v1";
const heliModeButton = document.querySelector("#heliModeButton");
function updateHeliModeButton() {
  heliModeButton.textContent = `Handling · ${world.heliManual ? "Manual" : "Stabilised"}`;
  heliModeButton.setAttribute("aria-pressed", String(world.heliManual));
}
try {
  world.heliManual = JSON.parse(localStorage.getItem(HELI_PREFS) ?? "{}")?.manual === true;
} catch {
  world.heliManual = false;
}
updateHeliModeButton();
heliModeButton.addEventListener("click", () => {
  world.heliManual = !world.heliManual;
  try {
    localStorage.setItem(HELI_PREFS, JSON.stringify({ manual: world.heliManual }));
  } catch { /* the choice lasts for this visit */ }
  updateHeliModeButton();
});
world.onHover = () => announceCareer([career.milestone("first-hover")].filter(Boolean));
world.onLift = (mode) => {
  if (soaringPrefs.hinted) return;
  soaringPrefs.hinted = true;
  saveSoaringPrefs();
  showToast(mode === "ridge"
    ? "Lift! Rising air off the slope. Fly along it to climb."
    : "Lift! A thermal. Bank and circle inside it to climb.");
};
const cloudsButton = document.querySelector("#cloudsButton");
function updateWeatherButtons() {
  turbulenceButton.textContent = `Calm turbulence · ${world.weather.calm ? "On" : "Off"}`;
  turbulenceButton.setAttribute("aria-pressed", String(world.weather.calm));
  cloudsButton.textContent = `Clouds · ${world.weather.quality === "low" ? "Low" : "High"}`;
}
updateWeatherButtons();
turbulenceButton.addEventListener("click", () => {
  world.weather.calm = !world.weather.calm;
  weatherPrefs.calm = world.weather.calm;
  saveWeatherPrefs();
  updateWeatherButtons();
});
// Graphics quality: Auto, High, Medium or Low (src/quality.js).
let qualityStarted = false;
quality = new QualityManager((level, id) => {
  world.applyQuality(level, id);
  if (!weatherPrefs.clouds) {
    if (qualityStarted) world.weather.setQuality(level.clouds);
    else world.weather.quality = level.clouds;
    updateWeatherButtons();
  }
}, (message) => showToast(message));
qualityStarted = true;
const frameLog = new FrameLog(30);
world.onFrameTime = (dt) => {
  quality.sample(dt);
  frameLog.push(dt);
};

// "Copy performance report": plain text on the clipboard, or in a dialog to copy by hand.
const BUILD_ID = typeof __BUILD_ID__ === "undefined" ? "dev" : __BUILD_ID__;
const reportDialog = document.querySelector("#reportDialog");
async function copyPerformanceReport() {
  const text = buildReport({
    world,
    quality,
    frames: frameLog,
    build: BUILD_ID,
    area: activeRegion().name ?? activeRegion().id,
    aircraft: AIRCRAFT[world.aircraftId].name,
  });
  if (await copyText(text)) {
    showToast("Performance report copied");
    return text;
  }
  const field = document.querySelector("#reportText");
  field.value = text;
  if (!reportDialog.open) reportDialog.showModal();
  field.focus();
  field.select();
  return text;
}
document.querySelector("#reportButton").addEventListener("click", copyPerformanceReport);
document.querySelector("#reportSelect").addEventListener("click", () => document.querySelector("#reportText").select());
document.querySelector("#reportClose").addEventListener("click", () => reportDialog.close());
world.perf?.addButton("Copy report", copyPerformanceReport);
if (import.meta.env.DEV) window.copyPerformanceReport = copyPerformanceReport;
const qualityButton = document.querySelector("#qualityButton");
function updateQualityControls() {
  qualityButton.textContent = `Graphics · ${quality.describe()}`;
  for (const button of document.querySelectorAll("[data-quality]")) {
    button.setAttribute("aria-pressed", String(button.dataset.quality === quality.mode));
  }
}
quality.onChange(updateQualityControls);
updateQualityControls();
qualityButton.addEventListener("click", () => quality.cycle());

// Wind cue near a runway on approach: "lessons" (default), "on", or "off".
const WIND_CUE_KEY = "horizon.windCue.v1";
const WIND_CUE_MODES = ["lessons", "on", "off"];
let windCueMode = (() => {
  try {
    const saved = localStorage.getItem(WIND_CUE_KEY);
    return WIND_CUE_MODES.includes(saved) ? saved : "lessons";
  } catch {
    return "lessons";
  }
})();
const headMotionButton = document.querySelector("#headMotionButton");
function updateHeadMotionButton() {
  headMotionButton.textContent = `Camera feel · ${world.headFeel.enabled ? "On" : "Off"}`;
  headMotionButton.setAttribute("aria-pressed", String(world.headFeel.enabled));
}
updateHeadMotionButton();
headMotionButton.addEventListener("click", () => {
  world.headFeel.enabled = !world.headFeel.enabled;
  world.saveHeadFeel();
  updateHeadMotionButton();
});
const STARTUP_KEY = "horizon.startup.v1";
let coldStartPref = (() => {
  try { return localStorage.getItem(STARTUP_KEY) === "cold"; } catch { return false; }
})();
let lessonColdStart = false;
// Cold start applies to Free flight only when asked for (Skip is the default),
// and always to its own lesson. Missions, challenges and replays never get it.
let lessonStarting = false;
world.wantsColdStart = () => lessonStarting
  ? lessonColdStart
  : currentLesson
    ? currentLesson.start.coldStart === true
    : coldStartPref && !currentMission && !(typeof challenge !== "undefined" && challenge);
const startupCard = document.querySelector("#startupCard");
const startupNext = document.querySelector("#startupNext");
const startupModeButton = document.querySelector("#startupModeButton");
function updateStartupModeButton() {
  startupModeButton.textContent = `Start-up · ${coldStartPref ? "Cold start" : "Skip"}`;
  startupModeButton.setAttribute("aria-pressed", String(coldStartPref));
}
updateStartupModeButton();
startupModeButton.addEventListener("click", () => {
  coldStartPref = !coldStartPref;
  try { localStorage.setItem(STARTUP_KEY, coldStartPref ? "cold" : "skip"); } catch { /* still applies this visit */ }
  updateStartupModeButton();
  showToast(coldStartPref ? "Next ground start begins cold and dark" : "Start-up skipped on the next start");
});
function renderStartup() {
  const up = world.startup;
  startupCard.hidden = !up || up.step >= 3;
  if (startupCard.hidden) return;
  const spec = AIRCRAFT[world.aircraftId];
  const piston = spec.code === "C172";
  let lines = [
    "Everything is dark. Switch the battery on.",
    piston ? "Set the magnetos to BOTH." : "Switch fuel and ignition on.",
    "Clear the prop, then start the engine.",
  ];
  let buttons = ["Battery on", piston ? "Magnetos both" : "Ignition on", "Start engine"];
  if (up.kind === "heli") {
    lines = ["Everything is dark. Switch the battery on.", "Rotor brake off, area clear. Start the engine."];
    buttons = ["Battery on", "Start engine"];
  } else if (up.kind === "glider") {
    lines = ["Canopy closed and latched.", "Ballast and trim set.", "Tow hook checked: the release works."];
    buttons = ["Canopy latched", "Ballast and trim set", "Tow hook checked"];
  }
  const cranking = up.crank > 0;
  document.querySelector("#startupLine").textContent = cranking ? "Cranking…" : lines[up.step];
  startupNext.textContent = cranking ? "Cranking…" : buttons[up.step];
  document.querySelector(".startup-kicker").textContent = up.kind === "glider" ? "Before launch" : "Cold and dark";
  startupNext.disabled = cranking;
}
world.onStartupChange = renderStartup;
startupNext.addEventListener("click", () => world.advanceStartup());
document.querySelector("#startupSkip").addEventListener("click", () => world.skipStartup());

const checklistCard = document.querySelector("#checklistCard");
function renderChecklist() {
  const list = document.querySelector("#checklistItems");
  const items = world.checklist();
  list.replaceChildren(...items.map((item) => {
    const li = document.createElement("li");
    li.className = item.done ? "is-done" : "";
    li.textContent = `${item.done ? "✓" : "○"} ${item.label}`;
    return li;
  }));
}
function toggleChecklist(open = checklistCard.hidden) {
  checklistCard.hidden = !open;
  if (open) renderChecklist();
}
document.querySelector("#checklistClose").addEventListener("click", () => toggleChecklist(false));
document.querySelector("#checklistButton").addEventListener("click", () => {
  pausePanel.classList.remove("is-visible");
  if (world.paused) togglePause();
  toggleChecklist(true);
});
setInterval(() => { if (!checklistCard.hidden) renderChecklist(); }, 400);
const windCueButton = document.querySelector("#windCueButton");
function updateWindCueButton() {
  windCueButton.textContent = `Wind cue · ${{ lessons: "Lessons", on: "On", off: "Off" }[windCueMode]}`;
}
updateWindCueButton();
windCueButton.addEventListener("click", () => {
  windCueMode = WIND_CUE_MODES[(WIND_CUE_MODES.indexOf(windCueMode) + 1) % WIND_CUE_MODES.length];
  try {
    localStorage.setItem(WIND_CUE_KEY, windCueMode);
  } catch {
    // Still applies for this visit.
  }
  updateWindCueButton();
});

// ---------------------------------------------------------------------------
// Landing assist: the same approach coaching the landing lessons show (glidepath,
// speed, flare), for Free flight and missions. Off by default; the choice is kept.
// ---------------------------------------------------------------------------

const LANDING_ASSIST_KEY = "horizon.landingAssist.v1";
let landingAssist = (() => {
  try {
    return localStorage.getItem(LANDING_ASSIST_KEY) === "on";
  } catch {
    return false;
  }
})();
const landingAssistButton = document.querySelector("#landingAssistButton");
function updateLandingAssistButton() {
  landingAssistButton.textContent = `Landing assist · ${landingAssist ? "On" : "Off"}`;
  landingAssistButton.setAttribute("aria-pressed", String(landingAssist));
}
updateLandingAssistButton();
landingAssistButton.addEventListener("click", () => {
  landingAssist = !landingAssist;
  try {
    localStorage.setItem(LANDING_ASSIST_KEY, landingAssist ? "on" : "off");
  } catch {
    // Still applies for this visit.
  }
  updateLandingAssistButton();
});

/** Where each aircraft's flare cue starts, in feet above the runway. */
const ASSIST_FLARE_FT = { c172: 40, tbm: 50, a5: 30, f35: 60, a380: 70, glider: 25 };
const assistCue = document.querySelector("#assistCue");
const assistPath = assistCue.querySelector("[data-assist-path]");
const assistSpeed = assistCue.querySelector("[data-assist-speed]");
const assistPrompt = assistCue.querySelector("[data-assist-prompt]");

function setAssistChip(element, state, text) {
  element.hidden = !text;
  if (!text) return;
  element.dataset.state = state;
  if (element.textContent !== text) element.textContent = text;
}

/** Shows glidepath, speed and flare cues while lined up on a runway at landing height. */
function updateLandingAssist(state) {
  let cue = null;
  const spec = AIRCRAFT[world.aircraftId];
  if (landingAssist && !currentLesson && world.running && !world.paused && world.airborne && !spec.helicopter) {
    const agl = (state.position.y - Math.max(0, world.getTerrainHeight(state.position.x, state.position.z))) * 10 * FEET_PER_METRE;
    let best = null;
    for (const airport of AIRPORTS) {
      for (const end of airport.ends ?? []) {
        const runway = { x: end.position.x, z: end.position.z, heading: end.heading };
        const { along, across } = againstRunway(runway, state.position.x, state.position.z);
        const distance = -along;
        if (distance < 0 || distance > 9000 || Math.abs(across) > distance * 0.25 + 200) continue;
        const turn = Math.abs(((THREE.MathUtils.radToDeg(state.heading - end.heading) + 540) % 360) - 180);
        if (turn > 30) continue;
        if (!best || distance < best.distance) best = { distance, end };
      }
    }
    if (best && agl < 2500) {
      const target = spec.takeoff * APPROACH_SPEED_FACTOR;
      const ideal = best.distance * GLIDEPATH * FEET_PER_METRE;
      const off = agl - ideal;
      const band = Math.max(40, ideal * 0.15);
      const path = agl < 60 ? null : off > band ? "high" : off < -band ? "low" : "on";
      const speed = state.velocity > target + 8 ? "fast" : state.velocity < target - 6 ? "slow" : "good";
      const flare = agl < (ASSIST_FLARE_FT[world.aircraftId] ?? 40);
      cue = { path, speed, prompt: flare ? "Flare · ease the nose up, power to idle" : null };
    }
  }
  assistCue.hidden = !cue;
  if (!cue) return;
  setAssistChip(assistPath, cue.path === "on" ? "ok" : "warn", cue.path ? `Path · ${cue.path === "on" ? "on path" : cue.path}` : "");
  setAssistChip(assistSpeed, cue.speed === "good" ? "ok" : "warn", `Speed · ${cue.speed}`);
  assistPrompt.hidden = !cue.prompt;
  if (cue.prompt && assistPrompt.textContent !== cue.prompt) assistPrompt.textContent = cue.prompt;
}

/** Updates the approach wind cue: shown near a runway you are lined up on, low and slow enough to be landing. */
function updateWindCue(state) {
  const cue = document.querySelector("#windCue");
  const wanted = windCueMode === "on" || (windCueMode === "lessons" && Boolean(currentLesson));
  let info = null;
  const weather = world.weather;
  if (wanted && world.airports && state.position.y - Math.max(world.getTerrainHeight(state.position.x, state.position.z), 0) < 70) {
    let from = 0;
    let kt = 0;
    if (world.lessonWind) {
      from = (THREE.MathUtils.radToDeg(Math.atan2(world.lessonWind.x, -world.lessonWind.z)) + 180 + 360) % 360;
      kt = (Math.hypot(world.lessonWind.x, world.lessonWind.z) * 10) / 0.5144;
    } else if (weather.active) {
      from = weather.windDegrees;
      kt = weather.windKt;
    }
    info = world.airports.approachWind(state.position.x, state.position.z, state.heading, from, kt);
    if (info) info.relative = from + 180 - THREE.MathUtils.radToDeg(state.heading);
  }
  cue.hidden = !info;
  if (!info) return;
  document.querySelector("#windCueArrow").style.transform = `rotate(${Math.round(info.relative + 180)}deg)`;
  const head = Math.round(info.head);
  const cross = Math.round(Math.abs(info.cross));
  const sideWord = info.cross >= 0 ? "right" : "left";
  document.querySelector("#windCueText").textContent =
    `RWY ${info.ident} · ${head >= 0 ? `${head} kt headwind` : `${-head} kt tailwind`}${cross >= 1 ? ` · ${cross} kt crosswind from ${sideWord}` : ""}`;
}
for (const button of document.querySelectorAll("[data-quality]")) {
  button.addEventListener("click", () => quality.setMode(button.dataset.quality));
}
cloudsButton.addEventListener("click", () => {
  world.weather.setQuality(world.weather.quality === "low" ? "high" : "low");
  weatherPrefs.clouds = world.weather.quality;
  saveWeatherPrefs();
  updateWeatherButtons();
});
world.weather.onThunder = (strength) => sound.thunder(strength);
const soundListener = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };
const soundForward = new THREE.Vector3();
let soundCity = 0;
let soundCityAt = 0;
world.onTowReady = () => showToast("2,000 ft · release with T");
world.onTowReleased = () => showToast("Released · you're flying");
document.querySelector("#releaseButton").addEventListener("click", () => world.releaseTow());

world.onFrame = (dt) => {
  const state = world.state;
  const onGround = !world.airborne;
  updateVoice(dt, state, onGround);
  updateLandingAssist(state);
  sound.update(dt, {
    aircraftId: world.aircraftId,
    active: world.running && !world.paused,
    crashed: world.crashed,
    engineRunning: state.engineRunning,
    throttle: state.throttle,
    airspeedKt: state.velocity,
    stallKt: AIRCRAFT[world.aircraftId].takeoff,
    onGround,
    onWater: onGround && world.surfaceAt(state.position.x, state.position.z) === "water",
    cockpit: world.cameraMode === "cockpit",
    gearPosition: state.gearPosition,
    flapPosition: state.flapPosition,
    vario: world.vario,
    glider: Boolean(AIRCRAFT[world.aircraftId].glider),
    helicopter: Boolean(AIRCRAFT[world.aircraftId].helicopter),
    rotorRpm: state.rotorRpm,
    climb: state.verticalSpeed * 10,
    towing: Boolean(world.tow && world.tow.phase !== "released"),
    windKt: world.weather.active ? world.weather.windKt : 0,
    rain: world.weather.rain,
    gust: world.weather.gustKt,
    airbrake: state.airbrake,
    maxKt: AIRCRAFT[world.aircraftId].maxSpeed,
    surface: onGround ? world.surfaceAt(state.position.x, state.position.z) : "none",
    dirt: world.region?.id === "moab" || world.region?.id === "grand-canyon",
    ...soundWorld(dt, state),
  });
};

let lastMissionLeg = null;
/** Spoken callouts and radio lines, and the soft ping when a mission waypoint is passed. */
function updateVoice(dt, state, onGround) {
  const spec = AIRCRAFT[world.aircraftId];
  const leg = missions.goal?.next ?? null;
  if (leg !== null && lastMissionLeg !== null && leg > lastMissionLeg) sound.ping();
  lastMissionLeg = leg;
  let airport = null;
  let best = Infinity;
  for (const field of AIRPORTS) {
    if (!field.ends?.length) continue;
    const d = Math.hypot(field.x - state.position.x, field.z - state.position.z) * 10;
    if (d < best) {
      best = d;
      airport = field;
    }
  }
  const weather = world.weather;
  const agl = (state.position.y - Math.max(0, world.getTerrainHeight(state.position.x, state.position.z))) * 10;
  voiceCues.update(dt, {
    active: world.running && !world.paused && !world.crashed,
    time: performance.now() / 1000,
    lesson: Boolean(currentLesson || currentMission),
    free: !currentLesson && !currentMission,
    airborne: !onGround,
    aglFt: agl * 3.28084,
    sinkFpm: -state.verticalSpeed * 10 * 196.85,
    speedKt: state.velocity,
    stallMargin: spec.takeoff > 0 ? state.velocity / spec.takeoff : 9,
    bankDeg: THREE.MathUtils.radToDeg(state.roll ?? 0),
    gearDown: state.gearPosition > 0.9,
    retractable: !spec.fixedGear && !spec.glider && !spec.helicopter,
    glider: Boolean(spec.glider),
    helicopter: Boolean(spec.helicopter),
    wind: weather.active ? { from: weather.windDegrees, kt: weather.windKt } : { from: 0, kt: 0 },
    airport: airport ? { name: airport.name, distanceM: best, ends: airport.ends, runway: airport.runway } : null,
  });
}

/** What the sound needs to know about the world around the camera: where it is, what is nearby, how built-up the ground is. */
function soundWorld(dt, state) {
  const camera = world.camera;
  camera.getWorldDirection(soundForward);
  const flat = Math.hypot(soundForward.x, soundForward.z) || 1;
  soundListener.x = camera.position.x;
  soundListener.y = camera.position.y;
  soundListener.z = camera.position.z;
  soundListener.fx = soundForward.x / flat;
  soundListener.fz = soundForward.z / flat;
  soundCityAt -= dt;
  if (soundCityAt <= 0) {
    soundCityAt = 0.5;
    soundCity = world.buildings.densityAt(state.position.x, state.position.z);
  }
  return {
    listener: soundListener,
    ears: world.life.ears ?? [],
    city: soundCity,
    heightAgl: (state.position.y - Math.max(0, world.getTerrainHeight(state.position.x, state.position.z))) * 10,
  };
}
world.onFuelExhausted = () => showToast("Fuel exhausted · engine shut down");

document.querySelectorAll('input[name="aircraft"]').forEach((input) => {
  input.addEventListener("change", () => {
    world.selectAircraft(input.value);
    updateFuelPlanner();
    updateStartModeButtons();
  });
});

document.querySelector("#fuelRange").addEventListener("input", (event) => {
  fuelSelections[selectedAircraftId()] = Number(event.currentTarget.value);
  updateFuelPlanner();
});

// `?inspect=1` walks around the C172; pass an aircraft id for another model.
const inspecting = new URLSearchParams(location.search).get("inspect");
if (inspecting !== null) {
  const id = AIRCRAFT[inspecting] ? inspecting : "c172";
  const preload = id === "a380" ? preloadA380 : id === "f35" ? preloadF35 : id === "tbm" ? preloadTbm930 : preloadC172;
  preload().then(() => {
    world.selectAircraft(id);
    enableModelInspector(world);
  });
}

const creditsDialog = document.querySelector("[data-credits]");
document.querySelector("[data-credits-open]").addEventListener("click", () => {
  creditsDialog.showModal();
});
document.querySelector("[data-credits-close]").addEventListener("click", () => {
  creditsDialog.close();
});

for (const input of document.querySelectorAll('input[name="area"]')) {
  input.addEventListener("change", (event) => selectRegion(event.currentTarget.value));
}
syncWeatherRow();

// The departure control opens a list of every departure in the area, rather
// than stepping through them one click at a time.
const airportButton = document.querySelector("#airportButton");
const airportList = document.querySelector("#airportList");

function departureChoices() {
  if (padStart && world.helipads?.pads.length) {
    const kinds = { hospital: "Hospital", lodge: "Lodge", viewpoint: "Viewpoint" };
    return world.helipads.pads.map((pad) => ({ code: `Helipad · ${pad.name}`, name: kinds[pad.kind] ?? "Helipad", selected: false }))
      .map((item, index) => ({ ...item, index, selected: index === padIndex % world.helipads.pads.length }));
  }
  return AIRPORTS.map((airport, index) => ({
    code: `${airport.code} · Runway ${airport.runway}`,
    name: `${airport.locale} · ${airport.name}`,
    index,
    selected: index === airportIndex,
  }));
}

function closeAirportList({ focus = false } = {}) {
  if (airportList.hidden) return;
  airportList.hidden = true;
  airportButton.setAttribute("aria-expanded", "false");
  if (focus) airportButton.focus();
}

function openAirportList() {
  const rows = departureChoices().map((choice) => {
    const item = document.createElement("li");
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", String(choice.selected));
    item.tabIndex = -1;
    item.dataset.index = String(choice.index);
    item.innerHTML = `<strong></strong><span></span>`;
    item.firstChild.textContent = choice.code;
    item.lastChild.textContent = choice.name;
    return item;
  });
  airportList.replaceChildren(...rows);
  airportList.hidden = false;
  airportButton.setAttribute("aria-expanded", "true");
  const current = airportList.querySelector('[aria-selected="true"]') ?? rows[0];
  current?.scrollIntoView({ block: "nearest" });
  current?.focus({ preventScroll: true });
}

function chooseDeparture(index) {
  if (padStart && world.helipads?.pads.length) padIndex = index;
  else airportIndex = index;
  closeAirportList({ focus: true });
  updateAirport();
}

airportButton.addEventListener("click", () => {
  if (airportList.hidden) openAirportList();
  else closeAirportList();
});
airportList.addEventListener("click", (event) => {
  const item = event.target.closest("[role=option]");
  if (item) chooseDeparture(Number(item.dataset.index));
});
airportList.addEventListener("keydown", (event) => {
  const items = [...airportList.children];
  const at = items.indexOf(document.activeElement);
  const move = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
  if (move !== undefined) {
    event.preventDefault();
    items[Math.max(0, Math.min(items.length - 1, move))]?.focus();
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    if (at >= 0) chooseDeparture(Number(items[at].dataset.index));
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeAirportList({ focus: true });
  } else if (event.key === "Tab") {
    closeAirportList();
  }
});
document.addEventListener("pointerdown", (event) => {
  if (!airportList.hidden && !event.target.closest(".airport-picker")) closeAirportList();
});

document.querySelector("#runwayButton").addEventListener("click", () => {
  const airport = AIRPORTS[airportIndex];
  const wasAirStart = airStart || padStart || wingmanOn;
  airStart = false;
  wingmanOn = false;
  padStart = false;
  updateStartModeButtons();
  if (wasAirStart) {
    updateAirport();
    return;
  }
  if (airport.ends.length < 2) return;
  airport.selected = ((airport.selected ?? 0) + 1) % airport.ends.length;
  world.applyRunway(airport, airport.ends[airport.selected]);
  updateAirport();
});

document.querySelector("#wingmanButton").addEventListener("click", () => {
  wingmanOn = !wingmanOn;
  updateStartModeButtons();
});

document.querySelector("#airStartButton").addEventListener("click", () => {
  airStart = true;
  wingmanOn = false;
  padStart = false;
  updateAirport();
});

document.querySelector("#padStartButton").addEventListener("click", () => {
  wingmanOn = false;
  padStart = true;
  airStart = false;
  updateAirport();
});

/** Swaps the setup screen for the flight view once an aircraft is in place. */
const FIRST_HINT_KEY = "horizon.hint.cockpit.v1";
/** Once ever: where the cold start option and the checklist live. */
function showFirstFlightHint() {
  try {
    if (localStorage.getItem(FIRST_HINT_KEY)) return;
    localStorage.setItem(FIRST_HINT_KEY, "1");
  } catch {
    return;
  }
  setTimeout(() => showToast("Tip: Pause menu has Cold start · K opens the checklist"), 4000);
}

function enterFlight(aircraftId, modeLabel, message) {
  showFirstFlightHint();
  startRecording(aircraftId);
  attachGhost();
  sound.start();
  voiceCues.reset();
  quality.settling();
  document.body.classList.toggle("is-glider", Boolean(AIRCRAFT[aircraftId].glider));
  document.body.classList.toggle("is-heli", Boolean(AIRCRAFT[aircraftId].helicopter));
  setup.classList.add("is-hidden");
  setup.setAttribute("aria-hidden", "true");
  hud.classList.add("is-visible");
  miniMapButton.classList.add("is-visible");
  document.querySelector("#flightAircraft").textContent = AIRCRAFT[aircraftId].code;
  document.querySelector("#flightRegion").textContent = activeRegion().place.toUpperCase();
  document.querySelector("#flightMode").textContent = modeLabel;
  controlHint.classList.add("is-visible");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => controlHint.classList.remove("is-visible"), 7500);
  if (message) showToast(message);
  // First flight in this aircraft or area is a milestone; say so once the flight's own message has been read.
  announceCareer(career.flew(aircraftId, activeRegion().id), 3000);
}

document.querySelector("#flightForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!activeRegion().built) return;
  if (mode === "school") {
    startLesson(selectedLesson());
    return;
  }
  if (mode === "missions") {
    startMission(selectedMission());
    return;
  }
  const aircraftId = new FormData(event.currentTarget).get("aircraft");
  const fuelFraction = fuelSelections[aircraftId] / 100;
  world.selectAircraft(aircraftId);
  setFlightWeather(document.querySelector('input[name="weather"]:checked')?.value ?? "clear");
  const scenic = airStart ? scenicAirStart() : null;
  const glider = Boolean(AIRCRAFT[aircraftId].glider);
  world.wingman.end();
  const hero = wingmanOn && !glider ? heroLine(activeRegion().id) : null;
  const lead = hero ? leadFlight(hero, aircraftId) : null;
  const pose = airStart && !lead ? airStartPose(aircraftId) : null;
  const soaringWhy = pose?.why ?? null;
  const pad = padStart && AIRCRAFT[aircraftId].helicopter ? world.helipads.pads[padIndex % world.helipads.pads.length] : null;
  if (lead) world.startTrimmed(0, lead, fuelFraction);
  else if (pad) world.startOnPad(pad, fuelFraction);
  else if (airStart) world.startTrimmed(airportIndex, pose, fuelFraction);
  else if (glider) world.startTow(airportIndex);
  else world.start(airportIndex, false, fuelFraction);
  enterFlight(aircraftId, glider ? "SOARING" : "FREE FLIGHT", glider
    ? (airStart ? (soaringWhy === "ridge" ? "Wind on the slope · fly along the ridge to climb"
      : soaringWhy === "thermal" ? "Thermal ahead · watch the vario and the cumulus"
        : "No engine · find lift, or glide home") : "Tow launch · release with T at 2,000 ft")
    : fuelFraction <= 0
      ? "No usable fuel · engine off"
      : lead ? "Wingman ahead · form up off its right wing"
      : scenic ? scenic.line
        : airStart ? `Airborne over ${AIRPORTS[airportIndex].code}`
          : AIRCRAFT[aircraftId].helicopter ? "Hold ↑ to raise the collective and lift off"
            : "Increase throttle to begin your takeoff roll");
});

// ---------------------------------------------------------------------------
// Flight school
// ---------------------------------------------------------------------------

const lessonCard = document.querySelector("#lessonCard");
const school = new FlightSchool(world, document.querySelector("#lessonStrip"), {
  onPass: showLessonPassed,
  onFail: showLessonFailed,
});

function schoolAirportIndex() {
  return AIRPORTS.findIndex(({ code, ends }) => code === "PHNL" && ends.length);
}

function selectedLesson() {
  const id = document.querySelector('input[name="lesson"]:checked')?.value;
  return LESSONS.find((lesson) => lesson.id === id) ?? LESSONS[0];
}

function updateSchoolLaunch() {
  const ready = activeRegion().id === "hawaii" && schoolAirportIndex() !== -1;
  document.querySelector("#launchButton").disabled = !ready;
  document.querySelector("#launchLabel").textContent = ready
    ? `Start lesson ${selectedLesson().number}`
    : "Loading Honolulu…";
  updateContinueLesson();
  if (ready && pendingContinue === "lesson") {
    pendingContinue = null;
    startLesson(selectedLesson());
  }
}

/** A Continue pressed while its scenery was still loading; it starts once the area is ready. */
let pendingContinue = null;

/** One shortcut above the school list: the next lesson in order, started directly. */
function updateContinueLesson() {
  const button = document.querySelector("#continueLesson");
  const required = LESSONS.filter(({ optional }) => !optional);
  const finished = required.every(({ id }) => school.passed(id));
  const next = school.nextUp();
  const started = required.some(({ id }) => school.passed(id));
  const ready = activeRegion().id === "hawaii" && schoolAirportIndex() !== -1;
  button.dataset.replay = String(finished);
  // A lesson cannot start until Honolulu has loaded; say so rather than doing nothing.
  button.textContent = finished
    ? "Replay a lesson"
    : !ready ? "Loading Honolulu…"
      : `${started ? "Continue" : "Start"}: Lesson ${next.number} – ${next.title}`;
  button.title = button.textContent;
}

function updateContinueMission() {
  const button = document.querySelector("#continueMission");
  const finished = MISSIONS.every(({ id }) => missions.done(id));
  const next = career.recommended() ?? missions.nextUp();
  const started = MISSIONS.some(({ id }) => missions.done(id));
  const replay = finished && !career.recommended();
  const ready = missionReady(next);
  button.dataset.replay = String(replay);
  button.textContent = replay ? "Replay a mission"
    : !ready ? `Loading ${REGIONS.find(({ id }) => id === next.area).name}…`
      : `${started ? "Continue" : "Start"}: ${next.title}`;
  button.title = button.textContent;
}

document.querySelector("#continueLesson").addEventListener("click", (event) => {
  const lesson = event.currentTarget.dataset.replay === "true" ? null : school.nextUp();
  if (!lesson) {
    document.querySelector('input[name="lesson"]:checked')?.scrollIntoView({ block: "center" });
    document.querySelector('input[name="lesson"]:checked')?.focus();
    return;
  }
  const input = document.querySelector(`input[name="lesson"][value="${lesson.id}"]`);
  if (input) input.checked = true;
  // Still loading: start the moment Honolulu is ready.
  if (!document.querySelector("#launchButton").disabled) startLesson(lesson);
  else pendingContinue = "lesson";
});

document.querySelector("#continueMission").addEventListener("click", (event) => {
  if (event.currentTarget.dataset.replay === "true") {
    document.querySelector('input[name="mission"]:checked')?.scrollIntoView({ block: "center" });
    document.querySelector('input[name="mission"]:checked')?.focus();
    return;
  }
  const next = career.recommended() ?? missions.nextUp();
  const input = document.querySelector(`input[name="mission"][value="${next.id}"]`);
  if (input) {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // Another area, or still loading: start the moment the scenery is ready.
  if (!document.querySelector("#launchButton").disabled) startMission(selectedMission());
  else pendingContinue = "mission";
});

function refreshLessonList({ pickNext = false } = {}) {
  updateWings();
  updateContinueLesson();
  for (const lesson of LESSONS) {
    const status = document.querySelector(`[data-lesson-status="${lesson.id}"]`);
    const best = school.best(lesson.id);
    status.textContent = school.passed(lesson.id) ? `${school.perfect(lesson.id) ? "★ " : "✓ "}${best != null ? formatLessonTime(best) : ""}` : "";
    status.classList.toggle("is-passed", school.passed(lesson.id));
    status.setAttribute("aria-label", school.passed(lesson.id) ? (school.perfect(lesson.id) ? "Passed with a perfect landing" : "Passed") : "");
  }
  if (pickNext) {
    const next = school.nextUp();
    const input = document.querySelector(`input[name="lesson"][value="${next.id}"]`);
    if (input) input.checked = true;
  }
}

/** The chosen time of day, or the area's own light for lessons. */
function syncLight() {
  const chosen = document.querySelector('input[name="light"]:checked')?.value ?? "default";
  world.setLight(mode === "school" ? "default" : mode === "missions" ? selectedMission().light : chosen);
  const preset = LIGHT_PRESETS.find(({ id }) => id === (mode === "missions" ? selectedMission().light : chosen));
  if (preset && preset.id !== "default" && mode !== "school") {
    document.querySelector("#conditionTime").textContent = preset.label;
  } else {
    document.querySelector("#conditionTime").textContent = activeRegion().time;
  }
}

for (const input of document.querySelectorAll('input[name="light"]')) {
  input.addEventListener("change", syncLight);
}

function setMode(next) {
  mode = next;
  pendingContinue = null;
  syncLight();
  const schoolMode = mode === "school";
  const missionMode = mode === "missions";
  for (const button of document.querySelectorAll(".mode-option")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
  for (const element of document.querySelectorAll("[data-free-only]")) element.hidden = schoolMode || missionMode;
  for (const element of document.querySelectorAll("[data-school-only]")) element.hidden = !schoolMode;
  updateFuelPlanner();
  for (const element of document.querySelectorAll("[data-missions-only]")) element.hidden = !missionMode;
  document.querySelector("#setup-title").textContent = schoolMode ? "Learn to fly." : missionMode ? "Build hours." : "Wheels up.";
  if (missionMode) {
    refreshMissionList({ pickNext: true });
    followMissionArea();
    return;
  }
  if (schoolMode) {
    refreshLessonList({ pickNext: true });
    // Every lesson flies out of Honolulu.
    if (regionId !== "hawaii") {
      const area = document.querySelector('input[name="area"][value="hawaii"]');
      if (area) area.checked = true;
      selectRegion("hawaii");
      return;
    }
  }
  updateAirport();
}

/** Labels the recovery buttons for what they do in the current mode. */
function updatePauseLabels() {
  const lesson = Boolean(currentLesson || currentMission);
  const noun = currentMission ? "mission" : "lesson";
  document.querySelector("#resetButton").textContent = lesson ? `Restart ${noun}` : "Reset on runway";
  document.querySelector("#approachButton").hidden = lesson;
  document.querySelector("#shareButton").hidden = Boolean(currentLesson);
  document.querySelector("#crashRewindButton").textContent = lesson ? `Try ${noun} again` : "Rewind and try again";
  document.querySelector("#crashResetButton").textContent = lesson ? "Rewind five seconds" : "Restart on runway";
}

// Runways a lesson has borrowed, so leaving the lesson hands them back.
let lessonRunwayRestore = new Map();

function lessonAirport(code) {
  const index = AIRPORTS.findIndex((airport) => airport.code === code && airport.ends.length);
  return index === -1 ? null : { index, airport: AIRPORTS[index] };
}

/** Sets the weather for the flight about to start; only a change rebuilds the sky. */
function setFlightWeather(id, options) {
  const world_ = world.weather;
  if (world_.id === id && (options?.windFrom ?? null) === (world_.windOverride ?? null)) return;
  world_.set(id, options);
}

function startLesson(lesson) {
  setFlightWeather("clear");
  const home = lessonAirport("PHNL");
  if (!home) return;
  const place = lesson.start.airport ? lessonAirport(lesson.start.airport) : home;
  if (!place) return;
  const { index, airport } = place;
  const identity = lesson.start.runway ?? "08R";
  let end = airport.ends.find(({ ident }) => ident === identity) ?? airport.ends[airport.selected ?? 0];
  // Remember the pilot's own runway so leaving the lesson hands it back.
  if (!lessonRunwayRestore.has(airport)) lessonRunwayRestore.set(airport, airport.selected ?? 0);
  if (lesson.start.water) {
    // A water lane is not in the runway picker; build its end from the airport data.
    const lane = world.airports.runwayStart(airport.code, identity);
    if (lane) end = { ident: identity, ...lane };
  } else {
    airport.selected = airport.ends.indexOf(end);
  }
  world.applyRunway(airport, end);
  airportIndex = index;
  const lessonAircraft = lesson.aircraft ?? "c172";
  const aircraft = document.querySelector(`input[name="aircraft"][value="${lessonAircraft}"]`);
  if (aircraft) aircraft.checked = true;
  world.selectAircraft(lessonAircraft);
  updateFuelPlanner();
  closeLessonCard();
  hideCrashPanel();
  pausePanel.classList.remove("is-visible");

  let lessonSetup = {};
  const startKind = lesson.start.kind;
  if (startKind === "air" && lesson.start.nav) {
    // Flies between two named places: start over one, aimed at the other.
    const places = LANDMARKS[activeRegion().id] ?? [];
    const find = (name) => places.find((landmark) => landmark.name === name);
    const from = landmarkToWorld(world.terrainMetadata, find(lesson.start.nav.from));
    const target = find(lesson.start.nav.to);
    const to = landmarkToWorld(world.terrainMetadata, target);
    const heading = (Math.atan2(to.x - from.x, -(to.z - from.z)) * 180) / Math.PI;
    world.startTrimmed(index, {
      x: from.x,
      z: from.z,
      y: lesson.start.altitudeFt / FEET_PER_UNIT,
      // Aimed 25° off, so finding the way means turning toward it.
      heading: (heading + 25 + 360) % 360,
      speed: lesson.start.speed,
    }, 1);
    lessonSetup = {
      target: { name: target.name, ...to, startMetres: Math.hypot(to.x - from.x, to.z - from.z) * 10 },
    };
  } else if (startKind === "air") {
    const { east, south, altitudeFt, heading, speed } = lesson.start;
    // Offsets are metres east and south of the threshold; 1 world unit = 10 m.
    world.startTrimmed(index, {
      x: airport.x + east / 10,
      z: airport.z + south / 10,
      y: altitudeFt / FEET_PER_UNIT,
      heading,
      speed,
    }, 1);
    lessonSetup = { heading, altitude: altitudeFt, cruisePower: world.state.throttle };
  } else if (startKind === "approach") {
    world.airportIndex = index;
    world.resetOnApproach(lesson.start.seconds);
    lessonSetup = {
      runway: { x: airport.x, z: airport.z, heading: world.state.heading },
      targetSpeed: world.state.velocity,
    };
  } else {
    lessonColdStart = Boolean(lesson.start.coldStart);
    lessonStarting = true;
    world.start(index, false, 1);
    lessonStarting = false;
    lessonColdStart = false;
    if (lesson.wings) {
      // The checkride ends at Honolulu, wherever it began.
      const destination = lessonAirport("PHNL");
      const target = destination.airport;
      lessonSetup = {
        destination: {
          x: target.x,
          z: target.z,
          lines: target.lines,
          startMetres: Math.hypot(target.x - airport.x, target.z - airport.z) * 10,
        },
      };
    }
  }
  document.querySelector("#pauseButton").textContent = "Pause";
  currentLesson = lesson;
  school.begin(lesson, lessonSetup);
  updatePauseLabels();
  enterFlight(lessonAircraft, "FLIGHT SCHOOL");
  // The instrument-scan lesson is flown from the seat, reading the PFD.
  if (lesson.start.cockpit && world.cameraMode !== "cockpit") toggleCamera();
}

/** Leaves the lesson but keeps flying: the aircraft is yours now. */
function continueFreeFlight() {
  school.end();
  missions.end();
  currentLesson = null;
  currentMission = null;
  updatePauseLabels();
  closeLessonCard();
  world.paused = false;
  document.querySelector("#flightMode").textContent = "FREE FLIGHT";
  showToast("Free flight · the sky is yours");
}

function openLessonCard({ kicker, tone, title, cause, stats, actions, rankUp = null }) {
  showRankUpInCard(rankUp);
  lessonCard.dataset.tone = tone;
  document.querySelector("#lessonCardKicker").textContent = kicker;
  document.querySelector("#lesson-card-title").textContent = title;
  document.querySelector("#lessonCardCause").textContent = cause;
  const statsList = document.querySelector("#lessonCardStats");
  statsList.hidden = !stats;
  if (stats) {
    document.querySelector("#lessonCardTime").textContent = stats.time;
    document.querySelector("#lessonCardBest").textContent = stats.best;
  }
  const row = lessonCard.querySelector(".pause-actions");
  row.replaceChildren(...actions.map(([label, action]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }));
  // Freeze the moment rather than fly on under the card.
  world.paused = true;
  lessonCardOpen = true;
  lessonCard.classList.add("is-visible");
  lessonCard.setAttribute("aria-hidden", "false");
  hud.setAttribute("inert", "");
  row.firstElementChild?.focus();
}

function closeLessonCard() {
  if (!lessonCardOpen) return;
  lessonCardOpen = false;
  lessonCard.classList.remove("is-visible");
  lessonCard.setAttribute("aria-hidden", "true");
  hud.removeAttribute("inert");
}

function backToLessons() {
  closeLessonCard();
  document.querySelector("#exitButton").click();
}

function updateWings() {
  document.querySelector("#setupWings").hidden = !school.hasWings();
}

function showLessonPassed(lesson, { time, best, newBest, detail, perfect }) {
  const rankUp = career.lessonPassed(lesson, { time, aircraft: lesson.aircraft ?? "c172" });
  refreshCareer();
  const following = LESSONS[LESSONS.indexOf(lesson) + 1];
  const next = following?.optional ? undefined : following;
  const actions = [];
  if (next) actions.push(["Next lesson", () => startLesson(next)]);
  actions.push(["Fly again", () => startLesson(lesson)]);
  actions.push(["Free flight from here", continueFreeFlight]);
  actions.push(["Back to lessons", backToLessons]);
  const lastLesson = !next;
  updateWings();
  document.querySelector("#lessonCardWings").hidden = !lesson.wings;
  const wrapUp = lesson.wings
    ? "That's your Student Pilot wings. Take her anywhere you like."
    : lastLesson ? "That's every lesson. Take her anywhere you like." : `Next up: ${next.title.toLowerCase()}.`;
  openLessonCard({
    kicker: lesson.wings ? "You're a pilot" : perfect ? `Lesson ${lesson.number} · Perfect landing` : `Lesson ${lesson.number} passed`,
    tone: "survived",
    title: lesson.wings ? "Student Pilot" : lesson.title,
    cause: detail ? `${detail} ${wrapUp}` : wrapUp,
    stats: { time: formatLessonTime(time), best: newBest ? "New best" : formatLessonTime(best) },
    actions,
    rankUp,
  });
}

function showLessonFailed(lesson, reason) {
  document.querySelector("#lessonCardWings").hidden = true;
  openLessonCard({
    kicker: `Lesson ${lesson.number} · Not quite`,
    tone: "retry",
    title: lesson.title,
    cause: reason,
    stats: null,
    actions: [
      ["Try again", () => startLesson(lesson)],
      ["Free flight from here", continueFreeFlight],
      ["Back to lessons", backToLessons],
    ],
  });
}


// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

const missions = new MissionRunner(world, document.querySelector("#lessonStrip"), {
  onPass: showMissionPassed,
  onFail: showMissionFailed,
});


// ---------------------------------------------------------------------------
// Pilot career
//
// Ranks, the mission ladder and the logbook. All of it is read from the progress
// Flight school and Missions already keep, plus the milestones and totals the
// Career records. Nothing is locked; the career only recommends.
// ---------------------------------------------------------------------------

const FPM_PER_MPS = 196.85;
const career = new Career({
  school,
  missions,
  aircraft: Object.entries(AIRCRAFT).map(([id, spec]) => ({ id, name: spec.name })),
  areas: REGIONS.filter(({ built }) => built).map(({ id, name, airfields }) => ({ id, name, airfields })),
});

/** An epaulette: one bar per rank above Student, a plain ring for a Student. */
function rankBadgeSvg(index) {
  const bar = 4.5;
  const gap = 3;
  const total = index * bar + Math.max(0, index - 1) * gap;
  const bars = Array.from({ length: index }, (_, i) =>
    `<rect x="9" y="${(28 - total) / 2 + i * (bar + gap)}" width="22" height="${bar}" rx="1.2" fill="currentColor"/>`).join("");
  const ring = index === 0 ? '<circle cx="20" cy="14" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/>' : "";
  return `<svg viewBox="0 0 40 28" focusable="false"><rect x="1" y="1" width="38" height="26" rx="5" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.55"/>${bars}${ring}</svg>`;
}

function refreshCareer() {
  updateWings();
  const progress = career.progress();
  const index = RANKS.indexOf(progress.rank);
  document.querySelector("#rankBadge").innerHTML = rankBadgeSvg(index);
  document.querySelector("#rankName").textContent = progress.rank.name;
  document.querySelector("#rankPoints").textContent = progress.next
    ? `${progress.points} of ${progress.to} points`
    : `${progress.points} points`;
  const percent = Math.round(progress.fraction * 100);
  document.querySelector("#rankFill").style.width = `${percent}%`;
  document.querySelector("#rankMeter").setAttribute("aria-valuenow", String(percent));
  document.querySelector("#careerGoal").textContent = career.schoolGoal();
}

const aircraftName = (id) => AIRCRAFT[id]?.name ?? id;
const areaName = (id) => REGIONS.find((region) => region.id === id)?.name ?? id;

function showRankUpInCard(rank) {
  const element = document.querySelector("#lessonCardRank");
  element.hidden = !rank;
  if (!rank) return;
  document.querySelector("#lessonCardRankBadge").innerHTML = rankBadgeSvg(RANKS.indexOf(rank));
  document.querySelector("#lessonCardRankName").textContent = `Rank up · ${rank.name}`;
  document.querySelector("#lessonCardRankLine").textContent = rank.line;
}

// Toasts that follow a result card or a flight's own message, one at a time.
let careerToastTimer = 0;
const careerToasts = [];
function announceCareer(titles = [], delay = 0) {
  const rank = career.checkRankUp();
  careerToasts.push(...titles.map((title) => `Milestone · ${title}`));
  if (rank) careerToasts.push(`Rank up · ${rank.name}. ${rank.line}`);
  if (!careerToasts.length || careerToastTimer) return;
  const next = () => {
    const message = careerToasts.shift();
    if (!message) {
      careerToastTimer = 0;
      return;
    }
    showToast(message);
    careerToastTimer = setTimeout(next, 3200);
  };
  careerToastTimer = setTimeout(next, delay);
}

// Time and distance flown, and the first 1,000 ft of soaring climb.
let careerClock = performance.now();
let careerSinceSave = 0;
let soarLow = Infinity;
let soarDone = false;
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(1, (now - careerClock) / 1000);
  careerClock = now;
  if (!world.running || world.paused || world.crashed) return;
  if (world.airborne) {
    career.flying(dt, world.state.velocity * 0.514444 * dt);
    careerSinceSave += dt;
    if (careerSinceSave > 15) {
      careerSinceSave = 0;
      career.flush();
    }
  }
  const gliding = AIRCRAFT[world.aircraftId].glider && world.airborne && (!world.tow || world.tow.phase === "released");
  if (!gliding) {
    soarLow = Infinity;
    return;
  }
  soarLow = Math.min(soarLow, world.state.position.y);
  if (!soarDone && world.state.position.y - soarLow >= 1000 / FEET_PER_UNIT) {
    soarDone = true;
    announceCareer([career.milestone("soaring-climb")].filter(Boolean));
  }
}, 500);
window.addEventListener("pagehide", () => career.flush());
refreshCareer();

// Explorer's Atlas -------------------------------------------------------

/** A touchdown on an airfield's pavement stamps that airfield. */
function stampAirport(impact) {
  if (impact.surface !== "pavement") return;
  const { x, z } = world.state.position;
  let nearest = null;
  let distance = Infinity;
  for (const airport of AIRPORTS) {
    if (!airport.ends?.length) continue;
    const d = Math.hypot(x - airport.x, z - airport.z) * 10;
    if (d < distance) {
      nearest = airport;
      distance = d;
    }
  }
  if (!nearest || distance > 4500) return;
  const area = activeRegion().id;
  const { fresh, area: page } = career.stamp(`airport:${nearest.code}`, area);
  if (!fresh) return;
  careerToasts.push(`New in your Atlas · ${nearest.name}`);
  refreshCareer();
  if (page) areaCompleted(page);
}

// A finished page is told in a toast at once and as a card once the aircraft is
// standing still, outside any lesson or mission, so it never interrupts a flight.
const pendingAreas = [];
function areaCompleted(page) {
  careerToasts.push(`Area complete · ${page.name}`);
  pendingAreas.push(page);
}

setInterval(() => {
  if (!pendingAreas.length || !world.running || world.crashed || world.paused || world.airborne) return;
  if (world.state.velocity > 3 || currentLesson || currentMission || lessonCardOpen) return;
  const page = pendingAreas.shift();
  openLessonCard({
    kicker: "Area complete",
    tone: "survived",
    title: page.name,
    cause: `Every place on this page of your Atlas is found: ${page.total} in all. That page is yours now.`,
    stats: null,
    actions: [["Keep flying", () => {
      closeLessonCard();
      world.paused = false;
    }]],
  });
}, 1000);

const atlas = document.querySelector("#atlas");
let atlasArea = null;

function renderAtlas() {
  const pages = career.areas.map(({ id }) => career.page(id));
  atlasArea = pages.some(({ id }) => id === atlasArea) ? atlasArea : activeRegion().id;
  document.querySelector("#atlasTabs").innerHTML = pages.map((page) => `<button type="button" role="tab" class="atlas-tab" data-area="${page.id}" aria-selected="${page.id === atlasArea}">${page.name}<span>${page.done}/${page.total}${page.completed ? " ★" : ""}</span></button>`).join("");
  const page = pages.find(({ id }) => id === atlasArea);
  const label = { landmark: "Landmark", hidden: "Hidden discovery", airport: "Airport" };
  document.querySelector("#atlasPage").innerHTML = `
    <div class="atlas-heading"><h3>${page.name}</h3><span>${page.done} of ${page.total} found</span>${page.completed ? '<span class="atlas-badge">★ Area complete</span>' : ""}</div>
    <ul class="atlas-list">${page.slots.map((slot) => slot.stamp
      ? `<li class="is-found"><span class="atlas-kind">${label[slot.kind]}</span><strong>${slot.name}</strong><span>${slot.fact}</span><span class="atlas-date">${slot.stamp.date ? formatLogDate(slot.stamp.date) : "Earlier"}</span></li>`
      : `<li><span class="atlas-kind">${slot.kind === "airport" ? label.airport : label.landmark}</span><strong>???</strong><span>${slot.hint}</span><span class="atlas-date"></span></li>`).join("")}</ul>`;
  const total = pages.reduce((sum, entry) => sum + entry.total, 0);
  const found = pages.reduce((sum, entry) => sum + entry.done, 0);
  document.querySelector("#atlasSummary").textContent = `${found} of ${total} places found · ${pages.filter(({ completed }) => completed).length} of ${pages.length} areas complete`;
}

document.querySelector("#atlasButton").addEventListener("click", () => {
  atlasArea = activeRegion().id;
  renderAtlas();
  atlas.showModal();
});
document.querySelector("#atlasClose").addEventListener("click", () => atlas.close());
document.querySelector("#atlasTabs").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-area]");
  if (!tab) return;
  atlasArea = tab.dataset.area;
  renderAtlas();
  document.querySelector(`#atlasTabs [data-area="${atlasArea}"]`)?.focus();
});

// Logbook ---------------------------------------------------------------

const logbook = document.querySelector("#logbook");

function formatLogDate(iso) {
  if (!iso) return "Earlier";
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatFlightTime(seconds) {
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min` : `${minutes} min`;
}

function renderLogbook() {
  const progress = career.progress();
  document.querySelector("#logbookRank").innerHTML = `<span class="rank-badge">${rankBadgeSvg(RANKS.indexOf(progress.rank))}</span><p><strong>${progress.rank.name}</strong><span>${career.nextGoal()}</span></p>`;
  const totals = career.totals();
  const best = totals.bestLanding;
  document.querySelector("#logbookTotals").innerHTML = [
    ["Flight time", formatFlightTime(totals.flightSec)],
    ["Distance", `${Math.round(totals.distanceM / 1852).toLocaleString("en-US")} nm`],
    ["Landings", String(totals.landings)],
    ["Best landing", best ? `${best.fpm} fpm` : "—"],
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");

  const earned = career.earned();
  document.querySelector("#logbookMilestones").innerHTML = career.milestoneList().map(({ id, title }) => {
    const got = earned.get(id);
    const flame = id.startsWith("streak-") ? `<span class="flame">${FLAME_SVG}</span>` : "";
    return `<li class="${got ? "is-earned" : ""}"><span>${flame}${title}</span><span>${got ? formatLogDate(got.date) : "—"}</span></li>`;
  }).join("");

  const { logged, earlier } = career.rows();
  const row = (entry) => {
    const result = [entry.stars != null ? starText(entry.stars) : "", entry.time != null ? formatLessonTime(entry.time) : ""].filter(Boolean).join(" · ");
    return `<li><span class="log-date">${formatLogDate(entry.date)}</span><span class="log-what"><strong>${entry.title}</strong><span>${aircraftName(entry.aircraft)} · ${areaName(entry.area)}</span></span><span class="log-result">${result}</span></li>`;
  };
  const rows = [...logged, ...earlier].map(row).join("");
  document.querySelector("#logbookRows").innerHTML = rows || '<li class="log-empty">Nothing logged yet. Your lessons and missions will appear here.</li>';
}

function openLogbook() {
  renderLogbook();
  document.querySelector("#resetConfirm").hidden = true;
  document.querySelector("#resetCareerButton").hidden = false;
  logbook.showModal();
}

document.querySelector("#logbookButton").addEventListener("click", openLogbook);
document.querySelector("#logbookClose").addEventListener("click", () => logbook.close());
document.querySelector("#resetCareerButton").addEventListener("click", () => {
  document.querySelector("#resetCareerButton").hidden = true;
  document.querySelector("#resetConfirm").hidden = false;
  document.querySelector("#resetConfirmNo").focus();
});
document.querySelector("#resetConfirmNo").addEventListener("click", () => {
  document.querySelector("#resetConfirm").hidden = true;
  document.querySelector("#resetCareerButton").hidden = false;
  document.querySelector("#resetCareerButton").focus();
});
document.querySelector("#resetConfirmYes").addEventListener("click", () => {
  career.reset();
  school.progress = loadProgress();
  missions.progress = loadMissionProgress();
  soarDone = false;
  refreshLessonList({ pickNext: true });
  refreshMissionList({ pickNext: true });
  updateWings();
  refreshCareer();
  renderLogbook();
  document.querySelector("#resetConfirm").hidden = true;
  document.querySelector("#resetCareerButton").hidden = false;
  showToast("Career reset");
});

/** What the nav map draws for the mission's next stop; null when there is none. */
let missionMarker = null;
world.setMissionMarker = (marker) => {
  missionMarker = marker;
};

// Daily Flight: derived from the local date alone, so everyone on a date gets the same flight.
let dailyCache = null;
const dailyFor = (key) => dailyMission(key, REGIONS.filter(({ built }) => built).map(({ id, name, airfields }) => ({ id, name, airfields })));
function todaysFlight() {
  const key = dateKey();
  if (dailyCache?.date !== key) {
    dailyCache = dailyFor(key);
  }
  return dailyCache;
}

const FLAME_SVG = '<svg viewBox="0 0 16 20" width="12" height="15" aria-hidden="true" focusable="false"><path d="M8 1c1 3.5 5 5.5 5 10.5A5 5 0 0 1 8 17a5 5 0 0 1-5-5.500c0-2 1-3 2-4 0 2 1 2.800 2 2.800C6.500 7 6.500 3.500 8 1Z" fill="currentColor"/></svg>';

function refreshDaily() {
  const flight = todaysFlight();
  const result = career.dailyResult(flight.date);
  const streak = career.streak(flight.date);
  const [year, month, day] = flight.date.split("-").map(Number);
  document.querySelector("#dailyKicker").textContent = `Today's flight · ${new Date(year, month - 1, day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}`;
  document.querySelector("#dailyIcon").textContent = { tour: "◎", delivery: "▲", soar: "↗" }[flight.type];
  document.querySelector("#dailyTitle").textContent = flight.title;
  document.querySelector("#dailyPitch").textContent = flight.pitch;
  document.querySelector("#dailyMeta").textContent = `${REGIONS.find(({ id }) => id === flight.area).name} · ${AIRCRAFT[flight.aircraft].name} · ${LIGHT_PRESETS.find(({ id }) => id === flight.light).label}${flight.weather ? ` · ${weatherById(flight.weather).label}` : ""}`;
  document.querySelector("#dailyStars").textContent = result ? starText(result.stars) : "";
  document.querySelector("#dailyStreak").innerHTML = streak
    ? `<span class="flame">${FLAME_SVG}</span>${streak}-day streak${result ? "" : " · fly today to keep it"}`
    : result ? "" : "Fly today's flight to start a streak";
}

function selectedMission() {
  const id = document.querySelector('input[name="mission"]:checked')?.value;
  if (id === "daily") return todaysFlight();
  return MISSIONS.find((mission) => mission.id === id) ?? MISSIONS[0];
}

/** The mission's airfield, with the runway it names and where that runway starts. */
function missionField(spec) {
  const found = lessonAirport(spec.code);
  if (!found) return null;
  const end = found.airport.ends.find(({ ident }) => ident === spec.runway);
  if (!end) return null;
  return { ...found, end };
}

const missionNoun = (mission) => ({ tour: "tour", delivery: "delivery", soar: "soaring flight", rescue: "rescue", follow: "formation flight", engineout: "emergency drill" })[mission.type];

function missionReady(mission) {
  if (activeRegion().id !== mission.area || !activeRegion().built || !world.terrainMetadata) return false;
  if (mission.type === "tour" || mission.type === "soar" || mission.type === "follow") return true;
  if (mission.type === "engineout") return mission.sites.filter((site) => site.code).every((site) => missionField(site));
  if (mission.type === "rescue") {
    const pads = world.helipads;
    const needed = [mission.start.pad, ...mission.stages.map((stage) => stage.pad)].filter(Boolean);
    return Boolean(pads?.pads.length) && needed.every((name) => pads.find(name));
  }
  return Boolean(missionField(mission.from) && missionField(mission.to));
}

function updateMissionLaunch() {
  const mission = selectedMission();
  const ready = missionReady(mission);
  document.querySelector("#launchButton").disabled = !ready;
  document.querySelector("#launchLabel").textContent = ready
    ? `Start ${missionNoun(mission)}`
    : `Loading ${REGIONS.find(({ id }) => id === mission.area).name}…`;
  updateContinueMission();
  if (ready && pendingContinue === "mission") {
    pendingContinue = null;
    startMission(mission);
    return;
  }
  const code = document.querySelector("#airportCode");
  const name = document.querySelector("#airportName");
  if (mission.type === "delivery") {
    code.textContent = `${mission.from.code} → ${mission.to.code}`;
    name.textContent = `Runway ${mission.from.runway} to runway ${mission.to.runway}`;
  } else if (mission.type === "rescue") {
    code.textContent = mission.start.pad ? `Helipad · ${mission.start.pad}` : `Hover start · ${REGIONS.find(({ id }) => id === mission.area)?.place ?? "air"}`;
    name.textContent = `${mission.stages.length} stages · ${mission.stages.at(-1).name}`;
  } else if (mission.type === "engineout") {
    code.textContent = `Emergency training · ${AIRCRAFT[mission.aircraft].name}`;
    name.textContent = mission.failSec ? "The engine quits without warning" : "No engine: spot landing";
  } else if (mission.type === "soar") {
    code.textContent = `Soaring start · ${AIRCRAFT[mission.aircraft].name}`;
    name.textContent = mission.aloftSec ? "Stay aloft, no engine" : mission.targetAltFt || mission.climbFt ? "Climb on thermals" : `Glide to ${mission.target}`;
  } else {
    code.textContent = `Air start · ${mission.route[0]}`;
    name.textContent = `${mission.route.length} stops · ${mission.route.at(-1)}`;
  }
}

/** Missions live in several areas, so choosing one brings its area's scenery in. */
function followMissionArea() {
  const mission = selectedMission();
  syncLight();
  if (regionId !== mission.area) {
    const area = document.querySelector(`input[name="area"][value="${mission.area}"]`);
    if (area) area.checked = true;
    selectRegion(mission.area);
    return;
  }
  updateAirport();
}

function refreshMissionList({ pickNext = false } = {}) {
  let flown = 0;
  let stars = 0;
  for (const mission of MISSIONS) {
    const count = missions.stars(mission.id);
    const status = document.querySelector(`[data-mission-stars="${mission.id}"]`);
    status.textContent = missions.done(mission.id) ? starText(count) : "";
    status.setAttribute("aria-label", missions.done(mission.id) ? `${count} of 3 stars` : "");
    status.classList.toggle("is-passed", missions.done(mission.id));
    if (missions.done(mission.id)) flown += 1;
    stars += count;
  }
  document.querySelector("#flightLogSummary").textContent = flown
    ? `${flown} of ${MISSIONS.length} flown · ${stars} of ${MISSIONS.length * 3} stars`
    : `No flights logged yet · ${MISSIONS.length * 3} stars to earn`;
  const rows = MISSIONS.filter(({ id }) => missions.done(id)).map((mission) => {
    const item = document.createElement("li");
    const best = missions.best(mission.id);
    item.innerHTML = `<span>${mission.title}</span><span>${starText(missions.stars(mission.id))}</span><span>${formatLessonTime(best)}</span>`;
    return item;
  });
  document.querySelector("#flightLogList").replaceChildren(...rows);
  refreshDaily();
  // The ladder: a recommended row and soft rank notes. Nothing here locks a mission.
  const recommended = career.recommended();
  const rankIndex = career.rankIndex();
  for (const mission of MISSIONS) {
    document.querySelector(`[data-mission-chip="${mission.id}"]`).hidden = mission !== recommended;
    const note = document.querySelector(`[data-mission-note="${mission.id}"]`);
    note.hidden = mission.rank <= rankIndex;
    note.textContent = mission.rank > rankIndex ? `Recommended rank: ${RANKS[mission.rank].name}` : "";
  }
  document.querySelector("#recommendedRow").textContent = recommended
    ? `Recommended next: ${recommended.title}. Any mission is open to you.`
    : "";
  updateContinueMission();
  if (pickNext) {
    const next = recommended ?? missions.nextUp();
    const input = document.querySelector(`input[name="mission"][value="${next.id}"]`);
    if (input) input.checked = true;
  }
}

/**
 * Puts a lead aircraft at the start of a hero line (a follow mission's route, or an
 * area's tour) and returns the pose that puts the player in formation on it.
 */
function heroLine(areaId) {
  return MISSIONS.find((mission) => mission.area === areaId && mission.type === "follow")
    ?? MISSIONS.find((mission) => mission.area === areaId && mission.type === "tour") ?? null;
}

function leadFlight(mission, aircraftId) {
  const stops = describeTourStops(mission, LANDMARKS[mission.area] ?? [], (landmark) => landmarkToWorld(world.terrainMetadata, landmark));
  const from = landmarkToWorld(world.terrainMetadata, mission.start);
  let ground = 0;
  for (let ring = 0; ring <= 2; ring += 1) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      ground = Math.max(ground, world.getTerrainHeight(from.x + Math.cos(angle) * ring * 30, from.z + Math.sin(angle) * ring * 30));
    }
  }
  const start = { x: from.x, z: from.z, y: Math.max(mission.start.altitudeFt / FEET_PER_UNIT, ground + AIR_START_MIN_CLEARANCE_FT / FEET_PER_UNIT) };
  const landmarks = (LANDMARKS[mission.area] ?? []).filter((entry) => !entry.hidden).map((entry) => ({ name: entry.name, ...landmarkToWorld(world.terrainMetadata, entry) }));
  world.wingman.begin({
    spec: AIRCRAFT[aircraftId],
    aircraftId,
    start,
    route: stops,
    landmarks,
    formation: mission.formation,
    areaName: mission.daily ? "" : activeRegion().name,
  });
  return world.wingman.formPose();
}

/** Best-glide speed (knots) and glide ratio, for the engine-out coaching and the reachable-site cue. */
const GLIDE = {
  // Worked out from each aircraft's own drag model, so the hint is the speed that really glides furthest here.
  c172: { bestKt: 80, ratio: 9 },
  tbm: { bestKt: 105, ratio: 11 },
  glider: { bestKt: 55, ratio: 27 },
};

/** The engine quits: it winds down through the usual engine-off path, the prop windmills, and a calm caption says so. */
function failEngine() {
  world.state.engineRunning = false;
  world.state.engineFailed = true;
  world.state.throttle = 0;
  showToast("Engine failure");
}

function startMission(mission, options = {}) {
  if (!missionReady(mission)) return;
  world.wingman.end();
  setFlightWeather(mission.weather ?? "clear", { windFrom: mission.windFrom });
  closeLessonCard();
  hideCrashPanel();
  pausePanel.classList.remove("is-visible");
  const aircraftId = mission.aircraft;
  const aircraftInput = document.querySelector(`input[name="aircraft"][value="${aircraftId}"]`);
  if (aircraftInput) aircraftInput.checked = true;
  world.selectAircraft(aircraftId);
  updateFuelPlanner();
  world.setLight(mission.light);
  const cruise = AIRCRAFT[aircraftId].cruise;
  const targetSpeed = AIRCRAFT[aircraftId].takeoff * 1.3;
  let setup;

  if (mission.type === "soar") {
    const spot = landmarkToWorld(world.terrainMetadata, mission.start);
    const speed = Math.round(AIRCRAFT[aircraftId].takeoff * AIR_START_SPEED_FACTOR);
    const target = mission.target ? (LANDMARKS[mission.area] ?? []).find(({ name }) => name === mission.target) : null;
    const destination = target ? landmarkToWorld(world.terrainMetadata, target) : null;
    let pose = null;
    if (mission.start.mode === "ridge") pose = soaringPoseAt(spot.x, spot.z, { ridgeRadius: (mission.start.radiusM ?? 6000) / 10, speed });
    else if (mission.start.mode === "thermal") pose = soaringPoseAt(spot.x, spot.z, { thermalRadius: (mission.start.radiusM ?? 6000) / 10, speed });
    if (!pose) {
      const headingTo = destination ? Math.atan2(destination.x - spot.x, -(destination.z - spot.z)) * 180 / Math.PI : mission.start.heading ?? 0;
      let ground = 0;
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        for (const ring of [0, 30, 60]) ground = Math.max(ground, world.getTerrainHeight(spot.x + Math.cos(angle) * ring, spot.z + Math.sin(angle) * ring));
      }
      pose = {
        x: spot.x, z: spot.z, heading: (headingTo + 360) % 360, speed,
        y: Math.max((mission.start.altitudeFt ?? 8000) / FEET_PER_UNIT, ground + AIR_START_MIN_CLEARANCE_FT / FEET_PER_UNIT),
      };
    }
    if (destination && mission.start.mode === "fixed") pose.heading = (Math.atan2(destination.x - pose.x, -(destination.z - pose.z)) * 180 / Math.PI + 360) % 360;
    world.startTrimmed(0, pose, 1);
    setup = { destination, targetName: mission.target, targetSpeed };
  } else if (mission.type === "engineout") {
    const spot = landmarkToWorld(world.terrainMetadata, mission.start);
    const glide = GLIDE[aircraftId];
    const sites = mission.sites.map((site) => {
      if (site.code) {
        const field = missionField(site);
        return { name: `${field.airport.code} runway ${site.runway}`, x: field.end.position.x, z: field.end.position.z };
      }
      const at = landmarkToWorld(world.terrainMetadata, site);
      return { name: site.name, x: at.x, z: at.z };
    });
    world.startTrimmed(0, {
      x: spot.x,
      z: spot.z,
      y: world.getTerrainHeight(spot.x, spot.z) + mission.start.altitudeFt / FEET_PER_UNIT,
      heading: mission.start.heading,
      speed: glide.bestKt + 15,
    }, 1);
    setup = {
      targetSpeed,
      sites,
      glide,
      noFail: !mission.failSec,
      failEngine: mission.failSec ? () => failEngine() : null,
      assist: () => landingAssist,
      // Flat enough to land on: little relief within a couple of hundred metres, and not water.
      flatAt: (x, z) => {
        if (world.surfaceAt(x, z) === "water") return false;
        let low = Infinity;
        let high = -Infinity;
        for (let i = 0; i < 8; i += 1) {
          const angle = (i / 8) * Math.PI * 2;
          for (const ring of [8, 16]) {
            const h = world.getTerrainHeight(x + Math.cos(angle) * ring, z + Math.sin(angle) * ring);
            low = Math.min(low, h);
            high = Math.max(high, h);
          }
        }
        return high - low < 0.6;
      },
      seed: `${mission.id}:${mission.date ?? ""}`,
    };
  } else if (mission.type === "rescue") {
    const pads = world.helipads;
    const stages = mission.stages.map((stage) => {
      if (stage.kind === "land") {
        const pad = pads.find(stage.pad);
        return { ...stage, x: pad.x, z: pad.z, groundM: pad.y * 10 };
      }
      const spot = landmarkToWorld(world.terrainMetadata, stage);
      return { ...stage, x: spot.x, z: spot.z, groundM: world.getTerrainHeight(spot.x, spot.z) * 10 };
    });
    if (mission.start.pad) {
      world.startOnPad(pads.find(mission.start.pad), 1);
    } else {
      const from = landmarkToWorld(world.terrainMetadata, mission.start);
      world.startTrimmed(0, {
        x: from.x,
        z: from.z,
        y: world.getTerrainHeight(from.x, from.z) + mission.start.agl / FEET_PER_UNIT,
        heading: mission.start.heading ?? 0,
        speed: 0,
      }, 1);
    }
    setup = { stages, targetSpeed };
  } else if (mission.type === "follow") {
    const pose = leadFlight(mission, aircraftId);
    world.startTrimmed(0, pose, 1);
    setup = { formation: mission.formation, targetSpeed };
  } else if (mission.type === "tour") {
    const stops = describeTourStops(mission, LANDMARKS[mission.area] ?? [], (landmark) => landmarkToWorld(world.terrainMetadata, landmark));
    const from = landmarkToWorld(world.terrainMetadata, mission.start);
    let ground = 0;
    for (let ring = 0; ring <= 2; ring += 1) {
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        ground = Math.max(ground, world.getTerrainHeight(from.x + Math.cos(angle) * ring * 30, from.z + Math.sin(angle) * ring * 30));
      }
    }
    const first = stops[0];
    world.startTrimmed(0, {
      x: from.x,
      z: from.z,
      y: Math.max(mission.start.altitudeFt / FEET_PER_UNIT, ground + AIR_START_MIN_CLEARANCE_FT / FEET_PER_UNIT),
      heading: (Math.atan2(first.x - from.x, -(first.z - from.z)) * 180 / Math.PI + 360) % 360,
      speed: Math.round(cruise * 0.85),
    }, 1);
    setup = { waypoints: stops, targetSpeed };
  } else {
    const origin = missionField(mission.from);
    const target = missionField(mission.to);
    // The pilot's own runway is handed back when the mission ends.
    if (!lessonRunwayRestore.has(origin.airport)) lessonRunwayRestore.set(origin.airport, origin.airport.selected ?? 0);
    origin.airport.selected = origin.airport.ends.indexOf(origin.end);
    world.applyRunway(origin.airport, origin.end);
    airportIndex = origin.index;
    world.start(origin.index, false, 1);
    setup = {
      toName: target.airport.name,
      targetSpeed,
      destination: {
        x: target.end.position.x,
        z: target.end.position.z,
        lines: target.airport.lines,
        ident: target.end.ident,
        runway: { x: target.end.position.x, z: target.end.position.z, heading: target.end.heading },
      },
    };
  }
  document.querySelector("#pauseButton").textContent = "Pause";
  currentLesson = null;
  currentMission = mission;
  missions.begin(mission, setup);
  radioBox.classList.remove("is-visible");
  if (mission.daily) missions.kicker.textContent = `Today's flight · ${mission.title}`;
  updatePauseLabels();
  chooseChallenge(mission, options.challenge);
  enterFlight(aircraftId, { tour: "TOUR", delivery: "DELIVERY", soar: "SOARING", rescue: "RESCUE", follow: "WINGMAN", engineout: "EMERGENCY" }[mission.type], mission.brief && (mission.type === "soar" || mission.type === "rescue" || mission.type === "engineout") ? mission.brief : undefined);
  syncLight();
}

function missionStars(stars, labels) {
  return stars.map((earned, index) => `${earned ? "★" : "☆"} ${labels[index]}`).join("  ·  ");
}

function showMissionPassed(mission, { time, best, newBest, stars, count, detail }) {
  const rankUp = career.missionFlown(mission, { time, count });
  if (mission.type === "rescue") announceCareer([career.milestone("first-rescue")].filter(Boolean), 3500);
  const daily = mission.daily ? career.dailyDone(mission, count) : null;
  const dailyRank = daily?.first ? career.checkRankUp() : null;
  refreshCareer();
  const next = mission.daily ? null : MISSIONS[MISSIONS.indexOf(mission) + 1];
  const labels = mission.type === "follow"
    ? ["Flew the line with the lead", `Within ${mission.formation.loose} m for ${Math.round(mission.formation.looseShare * 100)}% of it`, `Within ${mission.formation.tight} m for ${Math.round(mission.formation.tightShare * 100)}% of it`]
    : mission.type === "engineout"
    ? ["Walked away", "Landed on a runway or flat open ground", "Gentle touchdown"]
    : mission.type === "tour"
    ? ["Finished the tour", "Within par time", "Kept clear of the terrain"]
    : mission.type === "rescue"
      ? ["Rescue complete", "Within par time", "Smooth landing on the pad"]
    : mission.type === "soar"
      ? ["Finished the flight", mission.gainFt != null ? `Climbed ${mission.gainFt.toLocaleString("en-US")} ft` : "Within par time", "Kept clear of the ground"]
      : ["Landed safely", "Good landing", "Within par time"];
  const actions = [];
  if (next) actions.push(["Next mission", () => {
    missionBack(next);
  }]);
  const raced = challenge && challenge.ghost.meta.mission === mission.id ? challenge : null;
  const beat = raced ? raced.ghost.meta.seconds - time > 0.5 : false;
  const mine = beat && world.recorder.count >= 5 ? myRunGhost(time, count) : null;
  if (raced) actions.push(["Rematch", () => startMission(mission, { challenge: raced })]);
  if (mine) actions.push(["Beat my own run", () => startMission(mission, { challenge: { ghost: mine, kind: "own" } })]);
  if (!raced) actions.push(["Fly again", () => startMission(mission)]);
  // A follow flight lasts as long as the lead's line, so a time board means nothing.
  if (mission.type !== "follow") {
    actions.push(["Share flight", () => openShare({ seconds: time, stars: count })]);
    actions.push(["Crew board", () => openCrew(mission)]);
  }
  actions.push(["Free flight from here", continueFreeFlight]);
  actions.push(["Back to missions", backToLessons]);
  const race = ghostComparison(mission, time, count);
  rememberBest(mission, time, count);
  openLessonCard({
    kicker: `${mission.daily ? "Today's flight" : { tour: "Tour", delivery: "Delivery", soar: "Flight", rescue: "Rescue", follow: "Formation", engineout: "Emergency" }[mission.type]} complete · ${starText(count)}`,
    tone: "survived",
    title: mission.title,
    cause: `${missionStars(stars, labels)}\n${detail}${race ? `\n${race}` : ""}${daily ? `\n${daily.first ? `Today's flight done: +${daily.award} points, ${daily.streak}-day streak.` : "Today's flight was already done. No new points, but the stars are yours."}` : ""}`,
    stats: { time: formatLessonTime(time), best: newBest ? "New best" : formatLessonTime(best) },
    actions,
    rankUp: rankUp ?? dailyRank,
  });
  if (daily?.milestone) setTimeout(() => showStreak(daily.milestone, count === 3), 900);
}

/** The run just flown, as a ghost to beat next time. */
function myRunGhost(time, count) {
  const meta = world.recorder.meta;
  if (!meta) return null;
  return Ghost.fromRecorder(world.recorder, {
    area: meta.a,
    aircraft: meta.c,
    light: meta.l,
    weather: meta.w,
    mission: meta.m,
    name: "",
    seconds: time,
    stars: count,
    onGround: Boolean(meta.g),
  });
}

function showMissionFailed(mission, reason) {
  openLessonCard({
    kicker: `${{ tour: "Tour", delivery: "Delivery", soar: "Flight", rescue: "Rescue", follow: "Formation", engineout: "Emergency" }[mission.type]} · Not quite`,
    tone: "retry",
    title: mission.title,
    cause: reason,
    stats: null,
    actions: [
      ["Try again", () => startMission(mission)],
      ["Free flight from here", continueFreeFlight],
      ["Back to missions", backToLessons],
    ],
  });
}

/** Starts the next mission, moving to its area first when it lives elsewhere. */
function missionBack(next) {
  if (next.area === activeRegion().id) {
    startMission(next);
    return;
  }
  const input = document.querySelector(`input[name="mission"][value="${next.id}"]`);
  if (input) input.checked = true;
  backToLessons();
}

for (const button of document.querySelectorAll(".mode-option")) {
  button.addEventListener("click", () => setMode(button.dataset.mode));
}
for (const input of document.querySelectorAll('input[name="lesson"]')) {
  input.addEventListener("change", updateAirport);
}
for (const input of document.querySelectorAll('input[name="mission"]')) {
  input.addEventListener("change", () => {
    syncLight();
    followMissionArea();
  });
}

// ---------------------------------------------------------------------------
// Touch controls
// ---------------------------------------------------------------------------

/**
 * Wires one on-screen control.
 *
 * Held keys set an axis for as long as a finger is down; tapped keys fire once.
 * Either way the pointer is captured, so a finger that slides off the button
 * still delivers its `pointerup` here — without that, dragging off a held
 * control leaves the axis stuck on and the aircraft rolls into the ground.
 */
function bindTouchControl(button, { onPress, onRelease }) {
  const release = (event) => {
    if (!button.classList.contains("is-held")) return;
    button.classList.remove("is-held");
    try {
      if (button.hasPointerCapture?.(event.pointerId)) button.releasePointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone; letting go is all that mattered.
    }
    onRelease?.();
  };
  button.addEventListener("pointerdown", (event) => {
    // A second finger arriving on an already-held button would double-fire.
    if (button.classList.contains("is-held")) return;
    event.preventDefault();
    button.classList.add("is-held");
    onPress?.();
    // Capture last, and defensively: it throws NotFoundError when the pointer
    // is no longer active, which can happen between the browser queueing the
    // event and this handler running. Doing it before `onPress` would swallow
    // the press, and would leave `is-held` set with no release to clear it —
    // wedging the button shut for good.
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // Not capturable. Release still arrives through pointerup or pointercancel.
    }
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  // Losing capture to a system gesture — the iOS control centre swipe, a call
  // arriving — has to count as letting go.
  button.addEventListener("lostpointercapture", release);
  // Buttons stay out of the tab order: they exist for fingers, and the same
  // actions already have keys.
  button.tabIndex = -1;
}

for (const button of document.querySelectorAll(".touch [data-axis]")) {
  const axis = button.dataset.axis;
  const value = Number(button.dataset.value);
  bindTouchControl(button, {
    onPress: () => { world.stick[axis] = value; },
    onRelease: () => { if (world.stick[axis] === value) world.stick[axis] = 0; },
  });
}

const touchActions = {
  "flaps-down": () => world.adjustFlaps(10),
  "flaps-up": () => world.adjustFlaps(-10),
  gear: () => world.toggleGear(),
  brakes: () => world.toggleBrakes(),
};
for (const button of document.querySelectorAll(".touch [data-action]")) {
  bindTouchControl(button, { onPress: touchActions[button.dataset.action] });
}

// Gear and brakes are states rather than momentary actions, so the buttons
// track the model — including a gear command the C172 refuses.
const touchGear = document.querySelector("#touchGear");
const touchBrake = document.querySelector("#touchBrake");
setInterval(() => {
  if (!world.running) return;
  touchGear.setAttribute("aria-pressed", String(world.state.gear));
  touchBrake.setAttribute("aria-pressed", String(world.state.airbrake));
}, 120);

// ---------------------------------------------------------------------------
// Tilt-to-fly
//
// The device's own attitude drives pitch and roll. Three things make this
// usable rather than a novelty:
//
//   Permission. iOS 13 and later refuse orientation events unless asked from
//   inside a user gesture, and the promise must be created in the tap itself —
//   awaiting anything first loses the gesture and the prompt never appears.
//
//   A captured neutral. Nobody flies holding a tablet flat on its back, so the
//   attitude at the moment of calibration becomes zero and everything is
//   measured against it.
//
//   Screen rotation. `beta` and `gamma` are reported in the device's own frame,
//   which stops matching the screen the moment it rotates, so they are turned
//   back into screen axes before use.
// ---------------------------------------------------------------------------

const gyroButton = document.querySelector("#gyroButton");
const gyroLevelButton = document.querySelector("#gyroLevelButton");
const touchLeft = document.querySelector("#touchLeft");

// Degrees of tilt away from neutral for full deflection, and the slack around
// neutral that a hand cannot help but wander through.
const GYRO_RANGE_DEGREES = 28;
const GYRO_DEADZONE_DEGREES = 3;
// Which way each axis answers a tilt. See the mapping in `onDeviceOrientation`.
const GYRO_PITCH_SENSE = 1;
const GYRO_ROLL_SENSE = -1;

const gyro = { active: false, neutral: null, latest: null };

/**
 * Device orientation expressed in screen axes, whichever way it is held.
 *
 * Returned in a fixed convention: `pitch` is degrees the top of the screen is
 * tilted back toward the reader, `roll` is degrees the right of the screen is
 * dipped. In portrait those are `beta` and `gamma` directly — the spec's
 * rotations are intrinsic Z-X'-Y'', so a positive `beta` lifts the top of the
 * device and a positive `gamma` swings the screen normal to the right, which
 * puts the right edge down. Rotating the screen permutes the two.
 */
function screenTilt({ beta, gamma }) {
  const angle = screen.orientation?.angle ?? window.orientation ?? 0;
  switch (angle) {
    case 90: return { pitch: -gamma, roll: beta };
    case 180: return { pitch: -beta, roll: -gamma };
    case 270:
    case -90: return { pitch: gamma, roll: -beta };
    default: return { pitch: beta, roll: gamma };
  }
}

function onDeviceOrientation(event) {
  if (event.beta == null || event.gamma == null) return;
  gyro.latest = screenTilt(event);
  if (!gyro.active || !gyro.neutral) return;
  const away = (value) => {
    const past = Math.abs(value) - GYRO_DEADZONE_DEGREES;
    if (past <= 0) return 0;
    return THREE.MathUtils.clamp((Math.sign(value) * past) / GYRO_RANGE_DEGREES, -1, 1);
  };
  // Held like a yoke: lean the device back to raise the nose, dip an edge to
  // bank that way. The flight model reads positive pitch as nose up and
  // positive roll as left wing down, so the roll sense is opposite to the
  // screen convention above and the pitch sense matches it.
  //
  // These two signs are the part that could not be checked without hardware.
  // If an axis flies backwards on a real device, flip the one constant.
  world.stick.pitch = GYRO_PITCH_SENSE * away(gyro.latest.pitch - gyro.neutral.pitch);
  world.stick.roll = GYRO_ROLL_SENSE * away(gyro.latest.roll - gyro.neutral.roll);
}

function calibrateGyro() {
  if (!gyro.latest) return false;
  gyro.neutral = { ...gyro.latest };
  world.stick.pitch = 0;
  world.stick.roll = 0;
  return true;
}

function stopGyro(message) {
  gyro.active = false;
  gyro.neutral = null;
  window.removeEventListener("deviceorientation", onDeviceOrientation);
  world.stick.pitch = 0;
  world.stick.roll = 0;
  gyroButton.setAttribute("aria-pressed", "false");
  gyroLevelButton.hidden = true;
  touchLeft.classList.remove("is-gyro");
  if (message) showToast(message);
}

async function startGyro() {
  if (typeof DeviceOrientationEvent === "undefined") {
    showToast("This device has no tilt sensor");
    return;
  }
  // Must be requested straight out of the tap, before any await.
  const ask = DeviceOrientationEvent.requestPermission?.();
  if (ask) {
    let granted = false;
    try {
      granted = (await ask) === "granted";
    } catch {
      granted = false;
    }
    if (!granted) {
      showToast("Motion access refused — using the tilt pad");
      return;
    }
  }

  window.addEventListener("deviceorientation", onDeviceOrientation);
  gyro.active = true;
  gyroButton.setAttribute("aria-pressed", "true");
  gyroLevelButton.hidden = false;
  touchLeft.classList.add("is-gyro");

  // The first reading can be a frame or two behind the listener, so calibrate
  // once one has actually arrived rather than against nothing.
  const settle = setInterval(() => {
    if (!gyro.active) return clearInterval(settle);
    if (calibrateGyro()) {
      clearInterval(settle);
      showToast("Tilt control on — hold as you are, then fly");
    }
  }, 60);
  setTimeout(() => {
    clearInterval(settle);
    if (gyro.active && !gyro.neutral) stopGyro("No tilt readings — using the tilt pad");
  }, 1500);
}

gyroButton.addEventListener("click", () => {
  if (gyro.active) stopGyro("Tilt control off");
  else startGyro();
});

gyroLevelButton.addEventListener("click", () => {
  showToast(calibrateGyro() ? "Level set" : "No tilt reading yet");
});

// A rotated screen means the axes it was calibrated against no longer apply.
screen.orientation?.addEventListener?.("change", () => {
  if (gyro.active) {
    gyro.neutral = null;
    setTimeout(() => {
      if (gyro.active && calibrateGyro()) showToast("Screen rotated — level reset");
    }, 250);
  }
});

// Leaving the flight must not strand a control on.
function releaseTouchControls() {
  world.stick.pitch = 0;
  world.stick.roll = 0;
  world.stick.throttle = 0;
  for (const held of document.querySelectorAll(".touch .is-held")) held.classList.remove("is-held");
}
window.addEventListener("blur", releaseTouchControls);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) releaseTouchControls();
});

document.querySelector("#cameraButton").addEventListener("click", toggleCamera);
document.querySelector("#pauseButton").addEventListener("click", togglePause);
miniMapButton.addEventListener("click", openExpandedMap);
closeMapButton.addEventListener("click", closeExpandedMap);
document.querySelector("#resumeButton").addEventListener("click", () => setPaused(false));
document.querySelector("#rewindButton").addEventListener("click", rewind);
document.querySelector("#resetButton").addEventListener("click", () => {
  if (currentLesson) {
    startLesson(currentLesson);
    return;
  }
  if (currentMission) {
    startMission(currentMission);
    return;
  }
  world.reset();
  hideCrashPanel();
  setPaused(false);
  showToast("Reset on runway");
});
document.querySelector("#approachButton").addEventListener("click", () => {
  world.resetOnApproach();
  hideCrashPanel();
  setPaused(false);
  const airport = AIRPORTS[world.airportIndex];
  showToast(`On final · Runway ${airport.runway} · ${Math.round(world.state.velocity)} kt`);
});
document.querySelector("#crashRewindButton").addEventListener("click", () => {
  if (currentLesson) startLesson(currentLesson);
  else if (currentMission) startMission(currentMission);
  else rewind();
});
document.querySelector("#crashResetButton").addEventListener("click", () => {
  if (currentLesson || currentMission) {
    rewind();
    return;
  }
  world.reset();
  hideCrashPanel();
  setPaused(false);
  showToast("Reset on runway");
});
document.querySelector("#crashExitButton").addEventListener("click", () => {
  document.querySelector("#exitButton").click();
});
document.querySelector("#exitButton").addEventListener("click", () => {
  career.flush();
  refreshCareer();
  refreshMissionList();
  school.end();
  missions.end();
  currentLesson = null;
  currentMission = null;
  // The setup screen's preview always shows the area as it normally is.
  setFlightWeather("clear");
  closeLessonCard();
  updatePauseLabels();
  if (lessonRunwayRestore.size) {
    for (const [airport, selected] of lessonRunwayRestore) {
      airport.selected = selected;
      world.applyRunway(airport, airport.ends[selected]);
    }
    lessonRunwayRestore.clear();
    updateAirport();
  }
  if (mode === "school") {
    refreshLessonList({ pickNext: true });
    updateAirport();
  }
  if (mode === "missions") {
    refreshMissionList({ pickNext: true });
    updateAirport();
  }
  world.clearCrash();
  hideCrashPanel();
  world.running = false;
  world.paused = false;
  document.querySelector("#pauseButton").textContent = "Pause";
  world.setCameraMode("chase");
  document.body.classList.remove("is-cockpit");
  cockpitFrame.classList.remove("is-visible");
  pausePanel.classList.remove("is-visible");
  mapOpen = false;
  mapOverlay.classList.remove("is-visible");
  mapOverlay.setAttribute("aria-hidden", "true");
  hud.removeAttribute("inert");
  miniMapButton.classList.remove("is-visible");
  hud.classList.remove("is-visible");
  setup.classList.remove("is-hidden");
  setup.removeAttribute("aria-hidden");
});

// ---------------------------------------------------------------------------
// Ghost flights: record, share by link, fly beside or race a friend's run
// ---------------------------------------------------------------------------

const GHOST_NAME_KEY = "horizon.ghostname.v1";
const BEST_KEY = "horizon.bests.v1";
/** The ghost being flown against: { ghost, kind: "link" | "best" }. Kept until the flight is left. */
let challenge = null;
const bestGhosts = new Map();
const ghostChip = document.querySelector("#ghostChip");
const ghostTag = document.querySelector("#ghostTag");
let ghostTextAt = 0;

function startRecording(aircraftId) {
  if (currentLesson) {
    world.recorder.reset(null);
    return;
  }
  world.recorder.reset({
    a: activeRegion().id,
    c: aircraftId,
    l: world.lightId,
    w: world.weather.id,
    m: currentMission?.id ?? "",
    g: !world.airborne,
  });
}

function attachGhost() {
  if (challenge) world.ghost.set(challenge.ghost);
  else world.ghost.clear();
  ghostChip.hidden = !challenge;
  ghostTag.hidden = true;
}

const ghostLabel = () => (challenge?.kind === "best" ? "Your best run" : challenge?.kind === "own" ? "Your last run" : `${displayName(challenge?.ghost.meta.name)}'s ghost`);
const roughMetres = (metres) => (metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres / 10) * 10} m`);

world.onGhost = (info) => {
  if (!challenge || !info.active) return;
  // The readout is for flying; it steps aside for the pause menu and cards.
  ghostChip.hidden = world.paused;
  if (world.paused) {
    ghostTag.hidden = true;
    return;
  }
  const now = performance.now();
  ghostTag.hidden = !info.visible;
  if (info.visible) {
    ghostTag.style.transform = `translate3d(${((info.x + 1) / 2) * innerWidth}px, ${((1 - info.y) / 2) * innerHeight}px, 0) translate(-50%, -100%)`;
  }
  if (now - ghostTextAt < 250) return;
  ghostTextAt = now;
  const where = `${roughMetres(info.metres)} ${info.ahead ? "ahead" : "behind"}`;
  let timing = "";
  if (info.finished) timing = " · finished";
  else if (info.lead !== null) {
    const seconds = Math.round(Math.abs(info.lead));
    timing = seconds < 1 ? " · level" : info.lead > 0 ? ` · you are ${seconds} s behind` : ` · you are ${seconds} s ahead`;
  }
  document.querySelector("#ghostChipName").textContent = ghostLabel();
  document.querySelector("#ghostChipRead").textContent = `${where}${timing}`;
  ghostTag.textContent = `${ghostLabel()} · ${roughMetres(info.metres)}`;
};

// What a link is allowed to name.
const missionIdKnown = (id) => MISSIONS.some((mission) => mission.id === id) || /^daily-20\d\d-\d\d-\d\d$/.test(id);
function knownIds() {
  return {
    areas: new Set(REGIONS.filter(({ built }) => built).map(({ id }) => id)),
    aircraft: new Set(Object.keys(AIRCRAFT)),
    lights: new Set(LIGHT_PRESETS.map(({ id }) => id)),
    weathers: new Set(WEATHER.map(({ id }) => id)),
    mission: missionIdKnown,
  };
}
const missionFor = (id) => (id.startsWith("daily-") ? dailyFor(id.slice(6)) : MISSIONS.find((mission) => mission.id === id) ?? null);

// --- Sharing ---------------------------------------------------------------

const shareDialog = document.querySelector("#shareDialog");
const shareName = document.querySelector("#shareName");
const shareStatus = document.querySelector("#shareStatus");
const shareLink = document.querySelector("#shareLink");
let shareContext = null;

function snapshotRecorder(recorder) {
  const samples = {};
  for (const key of Object.keys(recorder.samples)) samples[key] = recorder.samples[key].slice();
  return { count: recorder.count, samples, interval: recorder.interval, startKnots: recorder.startKnots };
}

const clockText = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

function openShare({ seconds, stars = 0 } = {}) {
  const meta = world.recorder.meta;
  if (currentLesson || !meta || world.recorder.count < 5) {
    showToast("Fly a little first, then share it");
    return;
  }
  shareContext = { snap: snapshotRecorder(world.recorder), meta: { ...meta }, seconds: seconds ?? world.recorder.time, stars };
  const region = REGIONS.find(({ id }) => id === meta.a);
  document.querySelector("#shareSummary").textContent = `${AIRCRAFT[meta.c].name} over ${region?.name ?? "the world"}, ${clockText(shareContext.seconds)}${stars ? `, ${starText(stars)}` : ""}.`;
  try {
    shareName.value = localStorage.getItem(GHOST_NAME_KEY) ?? "";
  } catch {
    shareName.value = "";
  }
  shareStatus.hidden = true;
  shareLink.hidden = true;
  if (!shareDialog.open) shareDialog.showModal();
  shareName.focus();
}

async function copyShareLink() {
  if (!shareContext) return;
  const name = cleanName(shareName.value);
  try {
    localStorage.setItem(GHOST_NAME_KEY, name);
  } catch {
    // The name is only a convenience.
  }
  const { meta, snap, seconds, stars } = shareContext;
  const encoded = await encodeFlight(snap, { ...meta, n: name, t: seconds, s: stars });
  if (!encoded) {
    shareStatus.textContent = "There is not enough of a flight to share yet.";
    shareStatus.hidden = false;
    return;
  }
  const url = `${location.origin}${location.pathname}#ghost=${encoded.fragment}`;
  const size = `${(url.length / 1024).toFixed(1)} KB`;
  const copied = await copyText(url);
  shareStatus.textContent = `${copied ? "Link copied. Paste it to a friend." : "Your browser would not copy it, so select the link below and copy it yourself."} (${size}${encoded.notice ? `. ${encoded.notice}` : ""})`;
  shareStatus.hidden = false;
  shareLink.value = url;
  shareLink.hidden = copied;
  if (copied) showToast("Flight link copied");
  else {
    shareLink.focus();
    shareLink.select();
  }
}

document.querySelector("#shareButton").addEventListener("click", () => openShare());
document.querySelector("#shareCopy").addEventListener("click", copyShareLink);
document.querySelector("#shareClose").addEventListener("click", () => shareDialog.close());

// --- Opening a link --------------------------------------------------------

const inviteDialog = document.querySelector("#inviteDialog");
let inviteGhost = null;

let inviteAction = null;
function showInvite({ kicker, title, text, ghost = null, action = null }) {
  for (const other of document.querySelectorAll("dialog")) if (other !== inviteDialog && other.open) other.close();
  inviteGhost = ghost;
  inviteAction = action ?? (ghost ? { label: "Fly it", run: () => flyGhost(ghost) } : null);
  document.querySelector("#inviteKicker").textContent = kicker;
  document.querySelector("#invite-title").textContent = title;
  document.querySelector("#inviteText").textContent = text;
  document.querySelector("#inviteGo").hidden = !inviteAction;
  document.querySelector("#inviteGo").textContent = inviteAction?.label ?? "";
  document.querySelector("#inviteClose").textContent = inviteAction ? "Not now" : "Close";
  if (!inviteDialog.open) inviteDialog.showModal();
  (inviteAction ? document.querySelector("#inviteGo") : document.querySelector("#inviteClose")).focus();
}

const LINK_ERROR = {
  kicker: "Flight link",
  title: "That link did not open.",
  text: "It may have been cut short, changed on the way, or made by a different version of Horizon. Ask your friend for a fresh link.",
};

async function openGhostLink() {
  // Only links of ours are touched; any other fragment is left alone.
  if (!/^#(ghost|crew)(=|&|$)/.test(location.hash)) return;
  const match = /^#(ghost|crew)=([A-Za-z0-9_-]+)$/.exec(location.hash);
  // The flight is not wanted in the address bar, history or a reload.
  history.replaceState(null, "", `${location.pathname}${location.search}`);
  if (!match) {
    showInvite(LINK_ERROR);
    return;
  }
  if (match[1] === "crew") {
    const result = await ingestCrew(match[2]);
    if (result.error) {
      showInvite(LINK_ERROR);
      return;
    }
    const mission = missionFor(result.key);
    const top = result.top;
    showInvite({
      kicker: "Crew board",
      title: mission.title,
      text: `${result.added ? `${result.added} new run${result.added === 1 ? "" : "s"} added` : result.slow ? "Not quick enough to make the board" : "Nothing new in this one"}, ${result.total} on the board. Quickest: ${displayName(top.n)}, ${clockText(top.t)}.`,
      action: { label: "Open board", run: () => openCrew(mission) },
    });
    return;
  }
  const result = await ingestGhost(match[2]);
  if (result.error) {
    showInvite(LINK_ERROR);
    return;
  }
  const { ghost, mission } = result;
  const meta = ghost.meta;
  const region = REGIONS.find(({ id }) => id === meta.area);
  const who = displayName(meta.name);
  const light = LIGHT_PRESETS.find(({ id }) => id === meta.light)?.label.toLowerCase();
  const what = mission ? mission.title : `${AIRCRAFT[meta.aircraft].name} flight over ${region.name}`;
  showInvite({
    kicker: mission ? (mission.daily ? "Today's flight" : "A challenge") : "A flight to join",
    title: `${who}'s ${what}`,
    text: `${clockText(meta.seconds)}${mission && meta.stars ? `, ${starText(meta.stars)}` : ""}. ${AIRCRAFT[meta.aircraft].name} in ${region.name}, ${light} light, ${weatherById(meta.weather).label.toLowerCase()} weather. ${mission ? "Race the ghost?" : "Fly alongside the ghost?"}${result.added ? " It is on your crew board." : ""}`,
    ghost,
  });
}

/** Reads a ghost link's fragment and, for a mission, puts the run on that mission's crew board. */
async function ingestGhost(fragment) {
  const { ghost } = await decodeFlight(fragment, knownIds());
  const mission = ghost?.meta.mission ? missionFor(ghost.meta.mission) : null;
  if (!ghost || (ghost.meta.mission && (!mission || mission.area !== ghost.meta.area))) return { error: true };
  let added = 0;
  let slow = 0;
  if (mission) ({ added, slow } = addRuns(mission.id, [{ n: ghost.meta.name, t: ghost.meta.seconds, s: ghost.meta.stars, f: fragment }]));
  return { ghost, mission, added, slow };
}

/** Reads a board link's fragment and merges its runs into that challenge's board. */
async function ingestCrew(fragment) {
  const crew = await decodeCrew(fragment, knownIds());
  if (crew.error) return { error: true };
  const mission = missionFor(crew.key);
  if (!mission || !REGIONS.some(({ id, built }) => id === mission.area && built)) return { error: true };
  const { added, slow, total } = addRuns(crew.key, crew.runs);
  return { key: crew.key, added, slow, total, top: [...crew.runs].sort(byTime)[0] };
}

async function waitFor(test, ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    if (test()) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

async function flyGhost(ghost) {
  const meta = ghost.meta;
  if (world.running) document.querySelector("#exitButton").click();
  challenge = { ghost, kind: "link" };
  const radio = document.querySelector(`input[name="area"][value="${meta.area}"]`);
  if (radio) radio.checked = true;
  if (regionId !== meta.area) selectRegion(meta.area);
  showToast(`Loading ${activeRegion().name}…`);
  const ready = await waitFor(() => world.region?.id === meta.area && world.terrainMetadata && world.airports?.group, 45000);
  if (!ready) {
    challenge = null;
    showToast("The area took too long to load. Try the link again.");
    return;
  }
  const mission = meta.mission ? missionFor(meta.mission) : null;
  if (mission && mission.area === meta.area && missionReady(mission)) {
    startMission(mission);
    return;
  }
  startGhostFreeFlight(ghost);
}

function startGhostFreeFlight(ghost) {
  const meta = ghost.meta;
  const spec = AIRCRAFT[meta.aircraft];
  const input = document.querySelector(`input[name="aircraft"][value="${meta.aircraft}"]`);
  if (input) input.checked = true;
  world.selectAircraft(meta.aircraft);
  updateFuelPlanner();
  setFlightWeather(meta.weather);
  world.setLight(meta.light);
  const x = ghost.x[0];
  const z = ghost.z[0];
  let index = 0;
  let nearest = Infinity;
  AIRPORTS.forEach((airport, i) => {
    const d = Math.hypot(airport.x - x, airport.z - z);
    if (airport.ends.length && d < nearest) {
      nearest = d;
      index = i;
    }
  });
  airportIndex = index;
  const heading = ((THREE.MathUtils.radToDeg(ghost.h[0]) % 360) + 360) % 360;
  const pad = spec.helicopter && meta.onGround
    ? world.helipads.pads.reduce((best, p) => (!best || Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best), null)
    : null;
  if (pad) world.startOnPad(pad, 1);
  else if (meta.onGround) {
    const airport = AIRPORTS[index];
    const turn = (end) => Math.abs((((end.heading - heading) % 360) + 540) % 360 - 180);
    const end = airport.ends.reduce((best, e) => (turn(e) < turn(best) ? e : best), airport.ends[0]);
    airport.selected = airport.ends.indexOf(end);
    world.applyRunway(airport, end);
    if (spec.glider) world.startTow(index);
    else world.start(index, false, 1);
  } else {
    world.startTrimmed(index, { x, z, y: ghost.y[0], heading, speed: meta.knots || Math.round(spec.takeoff * AIR_START_SPEED_FACTOR) }, 1);
  }
  syncLight();
  enterFlight(meta.aircraft, "GHOST FLIGHT", `Flying with ${displayName(meta.name)}'s ghost`);
}

document.querySelector("#inviteGo").addEventListener("click", () => {
  const action = inviteAction;
  inviteDialog.close();
  action?.run();
});
document.querySelector("#inviteClose").addEventListener("click", () => inviteDialog.close());
document.querySelector("#exitButton").addEventListener("click", () => {
  challenge = null;
  setTimeout(updateRaceBest, 0);
  world.ghost.clear();
  world.recorder.reset(null);
  ghostChip.hidden = true;
  ghostTag.hidden = true;
});
window.addEventListener("hashchange", openGhostLink);

// --- Races and personal bests ----------------------------------------------

function loadBests() {
  try {
    const bests = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}");
    return bests && typeof bests === "object" ? bests : {};
  } catch {
    return {};
  }
}

/** Keeps this run if it is the quickest the pilot has flown on this mission. */
async function rememberBest(mission, time, stars) {
  const meta = world.recorder.meta;
  if (!meta || meta.m !== mission.id || world.recorder.count < 5) return;
  const bests = loadBests();
  if (bests[mission.id] && bests[mission.id].t <= time) return;
  const encoded = await encodeFlight(snapshotRecorder(world.recorder), { ...meta, n: "", t: time, s: stars });
  if (!encoded) return;
  bests[mission.id] = { t: Math.round(time * 10) / 10, s: stars, f: encoded.fragment };
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch {
    // Storage full or blocked: the personal best is simply not kept.
  }
  bestGhosts.delete(mission.id);
}

/** Chooses the ghost for a mission about to start: a link's challenge if it is for this mission, else the pilot's best if asked for. */
function chooseChallenge(mission, forced = null) {
  if (forced) {
    challenge = forced;
    return;
  }
  if (challenge?.kind === "link" && challenge.ghost.meta.mission === mission.id) return;
  const best = document.querySelector("#raceBest").checked ? bestGhosts.get(mission.id) : null;
  challenge = best ? { ghost: best, kind: "best" } : null;
}

function ghostComparison(mission, time, count) {
  if (!challenge || challenge.ghost.meta.mission !== mission.id) return "";
  const meta = challenge.ghost.meta;
  const who = challenge.kind === "best" ? "your best run" : challenge.kind === "own" ? "your last run" : `${displayName(meta.name)}'s ghost`;
  const gap = meta.seconds - time;
  const verdict = Math.abs(gap) < 0.5
    ? `A dead heat with ${who}.`
    : gap > 0
      ? `You beat ${who} by ${Math.round(gap)} s.`
      : `${who.charAt(0).toUpperCase()}${who.slice(1)} was ${Math.round(-gap)} s quicker.`;
  return `${verdict} Stars: you ${starText(count)}, ghost ${starText(meta.stars)}.`;
}

async function updateRaceBest() {
  const row = document.querySelector("#raceBestRow");
  const mission = mode === "missions" ? selectedMission() : null;
  const crewButton = document.querySelector("#crewButton");
  crewButton.hidden = !mission;
  if (mission) {
    const count = crewEntries(mission).length;
    crewButton.textContent = count ? `Crew board · ${count} run${count === 1 ? "" : "s"}` : "Crew board";
  }
  const best = mission ? loadBests()[mission.id] : null;
  row.hidden = !best;
  if (!best) return;
  document.querySelector("#raceBestTime").textContent = `(${formatLessonTime(best.t)})`;
  if (!bestGhosts.has(mission.id)) {
    const { ghost } = await decodeFlight(String(best.f ?? ""), knownIds());
    if (ghost) bestGhosts.set(mission.id, ghost);
    else row.hidden = true;
  }
}
for (const input of document.querySelectorAll('input[name="mission"]')) input.addEventListener("change", updateRaceBest);
for (const button of document.querySelectorAll(".mode-option")) button.addEventListener("click", () => setTimeout(updateRaceBest, 0));
updateRaceBest();
openGhostLink();

// --- Crew board --------------------------------------------------------------

const crewDialog = document.querySelector("#crewDialog");
const crewStatus = document.querySelector("#crewStatus");
const crewLink = document.querySelector("#crewLink");
let crewMission = null;

/** The board for a challenge: every run you have been sent or opened, plus your own best, quickest first. */
function crewEntries(mission) {
  const runs = boardRuns(mission.id).map((run) => ({ ...run, you: false }));
  const best = loadBests()[mission.id];
  if (best && typeof best.f === "string" && Number.isFinite(best.t)) runs.push({ n: "You", t: best.t, s: best.s ?? 0, f: best.f, you: true });
  return runs.sort(byTime);
}

function crewMessage(text) {
  crewStatus.textContent = text;
  crewStatus.hidden = !text;
}

function renderCrew() {
  const mission = crewMission;
  const entries = crewEntries(mission);
  document.querySelector("#crew-title").textContent = mission.title;
  document.querySelector("#crewKicker").textContent = mission.daily ? `Crew board · today's flight` : "Crew board";
  document.querySelector("#crewEmpty").hidden = entries.length > 0;
  document.querySelector("#crewShare").disabled = entries.length === 0;
  document.querySelector("#crewRows").replaceChildren(...entries.map((entry, index) => {
    const row = document.createElement("li");
    row.className = entry.you ? "is-you" : "";
    const rank = document.createElement("span");
    rank.className = "crew-rank";
    rank.textContent = String(index + 1);
    const who = document.createElement("span");
    who.className = "crew-name";
    who.textContent = entry.you ? "You" : displayName(entry.n);
    const result = document.createElement("span");
    result.className = "crew-result";
    result.textContent = `${entry.s ? `${starText(entry.s)} ` : ""}${clockText(entry.t)}`;
    const race = document.createElement("button");
    race.type = "button";
    race.textContent = "Race";
    race.setAttribute("aria-label", `Race ${entry.you ? "your best run" : `${displayName(entry.n)}'s run`}`);
    race.addEventListener("click", () => raceCrewEntry(entry));
    row.append(rank, who, result, race);
    return row;
  }));
}

function openCrew(mission) {
  crewMission = mission;
  crewLink.hidden = true;
  crewMessage("");
  document.querySelector("#crewPaste").value = "";
  renderCrew();
  if (!crewDialog.open) crewDialog.showModal();
}

async function raceCrewEntry(entry) {
  const mission = crewMission;
  const { ghost } = await decodeFlight(entry.f, knownIds());
  if (!ghost) {
    crewMessage("That run could not be loaded.");
    return;
  }
  if (!missionReady(mission)) {
    crewMessage(`Choose ${areaName(mission.area)} in flight setup first, then race from there.`);
    return;
  }
  crewDialog.close();
  closeLessonCard();
  startMission(mission, { challenge: { ghost, kind: entry.you ? "best" : "link" } });
}

/** Adds whatever a pasted Horizon link holds. */
async function addFromPaste() {
  const text = document.querySelector("#crewPaste").value;
  const match = /#(ghost|crew)=([A-Za-z0-9_-]+)/.exec(text);
  if (!match) {
    crewMessage("That does not look like a Horizon flight or board link.");
    return;
  }
  if (match[1] === "crew") {
    const result = await ingestCrew(match[2]);
    if (result.error) return crewMessage("That link did not open.");
    const other = result.key !== crewMission.id;
    crewMessage(`${!result.added && result.slow ? "Not quick enough to make the board" : `${result.added} new run${result.added === 1 ? "" : "s"} added`}${other ? ` for ${missionFor(result.key).title}` : ""}.`);
  } else {
    const result = await ingestGhost(match[2]);
    if (result.error) return crewMessage("That link did not open.");
    if (!result.mission) return crewMessage("That is a free flight, not a mission run, so it has no board. Open it to fly beside it.");
    const other = result.mission.id !== crewMission.id;
    crewMessage(`${result.added ? `Added ${displayName(result.ghost.meta.name)}'s run` : result.slow ? `${displayName(result.ghost.meta.name)}'s run is not quick enough to make the board` : "Already on the board"}${other ? ` for ${result.mission.title}` : ""}.`);
  }
  document.querySelector("#crewPaste").value = "";
  renderCrew();
  updateRaceBest();
}

async function shareCrew() {
  const mission = crewMission;
  let own = "A pilot";
  try {
    own = cleanName(localStorage.getItem(GHOST_NAME_KEY) ?? "") || "A pilot";
  } catch {
    // The saved name is a convenience only.
  }
  const top = crewEntries(mission).slice(0, SHARE_TOP).map((entry) => ({ n: entry.you ? own : entry.n, f: entry.f }));
  const packed = encodeCrew(mission.id, top);
  if (!packed) {
    crewMessage("There is nothing to bundle yet.");
    return;
  }
  const url = `${location.origin}${location.pathname}#crew=${packed.fragment}`;
  const copied = await copyText(url);
  crewMessage(`${copied ? "Board link copied. Anyone who opens it adds these runs to theirs." : "Your browser would not copy it, so select the link below and copy it yourself."} (${packed.runs} run${packed.runs === 1 ? "" : "s"}, ${(url.length / 1024).toFixed(1)} KB)`);
  crewLink.value = url;
  crewLink.hidden = copied;
  if (copied) showToast("Board link copied");
  else {
    crewLink.focus();
    crewLink.select();
  }
}

document.querySelector("#crewButton").addEventListener("click", () => openCrew(selectedMission()));
document.querySelector("#crewAdd").addEventListener("click", addFromPaste);
document.querySelector("#crewShare").addEventListener("click", shareCrew);
document.querySelector("#crewClose").addEventListener("click", () => crewDialog.close());
document.querySelector("#crewPaste").addEventListener("keydown", (event) => {
  if (event.key === "Enter") addFromPaste();
});

// --- Streak celebrations -----------------------------------------------------

const STREAK_LINES = {
  3: "Three days running.",
  7: "A week of flying.",
  14: "A fortnight in the air.",
  30: "A month of flying. Quietly impressive.",
};
const streakDialog = document.querySelector("#streakDialog");

function showStreak(days, perfect) {
  document.querySelector("#streakFlame").innerHTML = FLAME_SVG;
  document.querySelector("#streak-title").textContent = `${days}-day streak`;
  document.querySelector("#streakLine").textContent = STREAK_LINES[days] ?? "";
  const extra = document.querySelector("#streakExtra");
  extra.hidden = !perfect;
  extra.textContent = perfect ? "And three stars today, too." : "";
  if (!streakDialog.open) streakDialog.showModal();
  document.querySelector("#streakClose").focus();
}
document.querySelector("#streakClose").addEventListener("click", () => streakDialog.close());

if (import.meta.env.DEV) window.ghostDebug = { get challenge() { return challenge; }, openShare, flyGhost, bestGhosts, openCrew, showStreak };

// Handy for inspecting scenery from the console while iterating on it.
if (import.meta.env.DEV) window.horizon = { sound, voiceCues, career, ui: { dailyFor, startLesson, startMission, showMissionPassed, showLessonPassed, areaCompleted }, world, flightMap, AIRPORTS, AIRCRAFT, school, missions, weather: world.weather };

setInterval(() => {
  if (!world.running) return;
  const state = world.state;
  document.querySelector("#speedValue").textContent = Math.round(state.velocity).toString().padStart(3, "0");
  document.querySelector("#altitudeValue").textContent = Math.round(Math.max(0, state.position.y) * 32.8084).toString().padStart(4, "0");
  document.querySelector("#headingValue").textContent = ((Math.round(THREE.MathUtils.radToDeg(state.heading)) % 360 + 360) % 360).toString().padStart(3, "0");
  const weather = world.weather;
  const windMetric = document.querySelector("#windMetric");
  windMetric.hidden = !weather.active;
  if (weather.active) {
    document.querySelector("#windValue").textContent = Math.round(weather.windKt).toString().padStart(2, "0");
    document.querySelector("#windLabel").textContent = `Wind ${Math.round(weather.windDegrees).toString().padStart(3, "0")}° kt`;
    // The arrow points where the air is going, relative to the nose.
    const relative = weather.windDegrees + 180 - THREE.MathUtils.radToDeg(state.heading);
    document.querySelector("#windArrow").style.transform = `rotate(${Math.round(relative + 180)}deg)`;
  }
  updateWindCue(state);
  const glider = Boolean(AIRCRAFT[world.aircraftId].glider);
  document.body.classList.toggle("is-glider", glider);
  document.body.classList.toggle("is-heli", Boolean(AIRCRAFT[world.aircraftId].helicopter));
  if (AIRCRAFT[world.aircraftId].helicopter) document.querySelector("#rotorValue").textContent = Math.round(state.rotorRpm * 100).toString().padStart(2, "0");
  document.querySelector("#vario").hidden = !glider;
  if (glider) {
    const vario = world.vario;
    document.querySelector("#varioValue").textContent = `${vario >= 0.05 ? "+" : vario <= -0.05 ? "−" : ""}${Math.abs(vario).toFixed(1)}`;
    document.querySelector("#vario").classList.toggle("is-climbing", vario > 0.1);
    document.querySelector("#vario").classList.toggle("is-sinking", vario < -0.1);
    document.querySelector("#varioNeedle").style.setProperty("--at", `${50 - THREE.MathUtils.clamp(vario, -5, 5) * 10}%`);
  }
  const towing = Boolean(world.tow && world.tow.phase !== "released");
  const releaseButton = document.querySelector("#releaseButton");
  releaseButton.hidden = !towing;
  releaseButton.classList.toggle("is-ready", Boolean(world.tow?.ready));
  document.querySelector("#throttleValue").textContent = Math.round(state.throttle * 100).toString().padStart(2, "0");
  const spec = AIRCRAFT[world.aircraftId];
  const fuelPercentage = spec.fuelCapacity > 0 ? state.fuel / spec.fuelCapacity * 100 : 0;
  document.querySelector("#fuelValue").textContent = fuelPercentage <= 0
    ? "00"
    : fuelPercentage >= 99.95 ? "100" : fuelPercentage.toFixed(1);
  const fuelMetric = document.querySelector("#fuelMetric");
  fuelMetric.classList.toggle("is-low", fuelPercentage > 0 && fuelPercentage <= 15);
  fuelMetric.classList.toggle("is-empty", !state.engineRunning);
  fuelMetric.setAttribute(
    "aria-label",
    state.engineRunning
      ? `Fuel ${fuelPercentage.toFixed(1)} percent`
      : "Fuel empty, engine off",
  );
  document.querySelector("#flapsValue").textContent = Math.round(state.flapPosition);
  document.querySelector("#gearValue").textContent = state.gearPosition >= 0.999
    ? "Down"
    : state.gearPosition <= 0.001 ? "Up" : "Transit";
  document.querySelector("#brakeValue").textContent = state.airbrake ? "On" : "Off";
}, 100);

updateFuelPlanner();
selectRegion(regionId);
