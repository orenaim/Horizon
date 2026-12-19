/**
 * Procedural flight sound: every voice is synthesised with Web Audio, so
 * there is nothing to download and nothing to license.
 *
 * One engine voice per class (piston, turboprop, jet), wind that rises with
 * airspeed, a rolling rumble on the ground, a tyre chirp (or a splash) at
 * touchdown, a stall warning, the hum of the gear and flap motors, and a
 * crash: an explosion, a crunching skid or a heavy splash. The
 * cockpit view hears the same mix through a low-pass, as if through the
 * canopy.
 *
 * The audio context is created on the first "Start flight" click, so the page
 * makes no sound and asks for nothing before the player has pressed a button.
 * Every level change is a short glide (setTargetAtTime), never a jump, which
 * is what keeps the mix free of clicks.
 */

const STORAGE_KEY = "horizon.sound";
const MIX_KEY = "horizon.sound.mix";
const OPTIONS_KEY = "horizon.sound.options";

/** Spoken callouts: off, only in lessons and missions, or always. Radio chatter: off, only in Free flight, or always. */
export const OPTION_DEFAULTS = { callouts: "lessons", radio: "free" };
export const OPTION_CHOICES = { callouts: ["off", "lessons", "on"], radio: ["off", "free", "on"] };

/** Slider defaults, 0..1. Callouts and radio are added with the voice features. */
export const MIX_DEFAULTS = { master: 1, engine: 1, environment: 1, voice: 1, radio: 1 };

/** Most things that can be heard from a distance at once; the rest are silent. */
const MAX_SPATIAL = 6;
/** One-shot sounds (thunks, chirps) that may overlap; a flurry beyond this is dropped. */
const MAX_SHOTS = 14;
const SPEED_OF_SOUND = 340;

// Engine voices by aircraft. `spool` is how quickly the engine follows the
// throttle (seconds to cover ~63 % of a change).
const ENGINE_VOICES = {
  c172: { kind: "piston", spool: 0.12, idleHz: 22, fullHz: 46, level: 0.5, beat: 1.011 },
  a5: { kind: "piston", spool: 0.1, idleHz: 30, fullHz: 62, level: 0.45, beat: 1.017, edge: true },
  tbm: { kind: "turboprop", spool: 0.2, level: 0.5 },
  a380: { kind: "jet", spool: 0.3, level: 0.55, whineHz: [700, 1900], fan: { hz: [150, 330], level: 0.11 }, reverser: true },
  // No engine: the sailplane is just wind, a hiss over the skin, and the vario.
  glider: { kind: "none", spool: 0.1, level: 0 },
  // A turbine whine under the thump of the blades passing, which quickens with load.
  heli: { kind: "rotor", spool: 0.5, level: 0.6 },
  f35: { kind: "jet", spool: 0.2, level: 0.7, whineHz: [1200, 3600], afterburner: true, fan: { hz: [420, 900], level: 0.04 } },
};

function makeNoiseBuffer(context, seconds = 2) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Sparse short clicks, two seconds of them: raindrops on a canopy. */
function makePatterBuffer(context, seconds = 2) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  const tail = Math.floor(context.sampleRate * 0.004);
  for (let i = 0; i < length; i += 1) {
    if (Math.random() < 120 / context.sampleRate) {
      const level = 0.3 + Math.random() * 0.7;
      for (let k = 0; k < tail && i + k < length; k += 1) data[i + k] += level * (Math.random() * 2 - 1) * Math.exp(-k / (tail * 0.3));
    }
  }
  return buffer;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** What each ambient thing sounds like: where it is loud (units of 10 m), how loud, and how far it carries. */
const AMBIENT = {
  jet: { ref: 70, level: 0.8, range: 1400 },
  prop: { ref: 28, level: 0.5, range: 600 },
  heli: { ref: 24, level: 0.7, range: 500 },
  boat: { ref: 8, level: 0.3, range: 90 },
  ship: { ref: 22, level: 0.3, range: 220 },
};

export class FlightSound {
  constructor() {
    this.context = null;
    // Storage can throw when the browser blocks site data; sound then
    // defaults to on and the choice lasts for this visit only.
    try {
      this.enabled = localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
      this.enabled = true;
    }
    this.mix = { ...MIX_DEFAULTS };
    try {
      Object.assign(this.mix, JSON.parse(localStorage.getItem(MIX_KEY) ?? "{}"));
    } catch {
      // Defaults.
    }
    for (const key of Object.keys(MIX_DEFAULTS)) this.mix[key] = clamp(Number(this.mix[key]) || 0, 0, 1);
    this.options = { ...OPTION_DEFAULTS };
    try {
      const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? "{}");
      for (const key of Object.keys(OPTION_DEFAULTS)) if (OPTION_CHOICES[key].includes(saved[key])) this.options[key] = saved[key];
    } catch {
      // Defaults.
    }
    this.lastEngine = null;
    this.clackPhase = 0;
    this.voiceId = null;
    this.engine = null;
    // Things heard from a distance, by owner, and where they were last frame.
    this.spatial = new Map();
    this.earPrev = new Map();
    this.shots = 0;
    this.cab = 0;
    this.lastGearEnd = null;
    this.surfaceKey = "";
    this.stat = { updateMs: 0, frames: 0, spatial: 0 };
    this.rpm = 0;
    this.lastGear = null;
    this.lastFlaps = null;
    this.motorHold = 0;
    this.hornPhase = 0;
    // A hidden tab stops the frame loop, which would leave the last engine
    // note droning on; suspend the whole context instead.
    document.addEventListener("visibilitychange", () => {
      if (!this.context) return;
      if (document.hidden) this.context.suspend();
      else this.context.resume();
    });
  }

  /** Call from a user gesture. Safe to call again on every flight start. */
  start() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      this.context = new Context();
      this.build();
    }
    if (this.context.state === "suspended") this.context.resume();
    this.rpm = 0;
    this.lastGear = null;
    this.lastFlaps = null;
  }

  /** Sets one of the Master / Engine / Environment / Voice / Radio levels, 0..1, and remembers it. */
  setMix(key, value) {
    if (!(key in MIX_DEFAULTS)) return;
    this.mix[key] = clamp(Number(value) || 0, 0, 1);
    try {
      localStorage.setItem(MIX_KEY, JSON.stringify(this.mix));
    } catch {
      // Applies for this visit.
    }
  }

  setOption(key, value) {
    if (!OPTION_CHOICES[key]?.includes(value)) return;
    this.options[key] = value;
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(this.options));
    } catch {
      // Applies for this visit.
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    } catch {
      // Not remembered between visits; the toggle still works now.
    }
  }

  build() {
    const ctx = this.context;
    this.noise = makeNoiseBuffer(ctx);
    this.patter = makePatterBuffer(ctx);

    // master <- cabin low-pass <- every voice
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.cabin = ctx.createBiquadFilter();
    this.cabin.type = "lowpass";
    this.cabin.frequency.value = 18000;
    this.cabin.Q.value = 0.5;
    // The cabin has a boom of its own: a low resonance that only the inside hears.
    this.cabinRes = ctx.createBiquadFilter();
    this.cabinRes.type = "peaking";
    this.cabinRes.frequency.value = 105;
    this.cabinRes.Q.value = 2.2;
    this.cabinRes.gain.value = 0;
    this.cabin.connect(this.cabinRes).connect(this.master);
    // Faders for the Engine and Environment sliders. Straight to the cabin filter.
    this.engineBus = ctx.createGain();
    this.engineBus.connect(this.cabin);
    this.envBus = ctx.createGain();
    this.envBus.connect(this.cabin);
    // Cockpit warnings and clicks are inside the cabin, so the canopy filter leaves them alone.
    this.voiceBus = ctx.createGain();
    this.voiceBus.connect(this.master);

    // Crashes play on their own bus, straight to the speakers: the master
    // fades the engine and wind away the moment the aircraft is wrecked, and
    // the camera is outside by then, so the canopy filter doesn't apply. A
    // compressor keeps the explosion loud without clipping.
    this.crashBus = ctx.createGain();
    this.crashBus.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.25;
    this.crashBus.connect(limiter).connect(ctx.destination);

    // Wind: band-passed noise whose centre and level rise with airspeed.
    this.wind = this.noiseVoice("bandpass", 500, 0.7);
    // Weather: the air itself moving past, which gusts, and rain hissing on
    // the skin. Both stay silent in clear weather.
    this.airMove = this.noiseVoice("lowpass", 420, 0.6);
    this.rainHiss = this.noiseVoice("highpass", 2800, 0.3);
    // A bright hiss of air over a clean airframe: most of what a glider sounds like.
    this.skinHiss = this.noiseVoice("highpass", 3200, 0.4);
    // The variometer: a tone that rises in lift and a low drone in heavy sink.
    // It goes straight to the master so the cockpit filter cannot muffle it.
    this.varioTone = ctx.createOscillator();
    this.varioTone.type = "sine";
    this.varioTone.frequency.value = 600;
    this.varioGain = ctx.createGain();
    this.varioGain.gain.value = 0;
    this.varioTone.connect(this.varioGain).connect(this.master);
    this.varioTone.start();
    this.varioPhase = 0;
    // Rolling: low rumble of the wheels on the runway.
    this.roll = this.noiseVoice("lowpass", 160, 0.8);
    // The joints in a concrete runway thump under the wheels; this gates the rumble at that rate.
    this.rollJoint = ctx.createOscillator();
    this.rollJoint.frequency.value = 1;
    this.rollJointDepth = ctx.createGain();
    this.rollJointDepth.gain.value = 0;
    this.rollJoint.connect(this.rollJointDepth).connect(this.roll.gain.gain);
    this.rollJoint.start();
    // Grass swishes and dirt grits: a band of noise over the rumble.
    this.rollGrit = this.noiseVoice("bandpass", 900, 0.8);
    // Air through the open airbrake, and the flutter of a wing at the edge of the stall.
    this.airbrakeHiss = this.noiseVoice("bandpass", 750, 0.6);
    this.flutter = ctx.createOscillator();
    this.flutter.frequency.value = 11;
    this.flutterDepth = ctx.createGain();
    this.flutterDepth.gain.value = 0;
    this.flutter.connect(this.flutterDepth).connect(this.skinHiss.gain.gain);
    this.flutter.start();
    // Gusts: a slow wobble in the wind level.
    this.gustLfo = ctx.createOscillator();
    this.gustLfo.frequency.value = 0.37;
    this.gustDepth = ctx.createGain();
    this.gustDepth.gain.value = 0;
    this.gustLfo.connect(this.gustDepth).connect(this.wind.gain.gain);
    this.gustLfo.start();
    // The hum of a city, a low wash of traffic and machinery, when you are over one.
    this.city = this.noiseVoice("lowpass", 240, 0.6);
    this.cityHigh = this.noiseVoice("bandpass", 1100, 0.5);
    // Rain pattering on the canopy: discrete drops, heard from inside only.
    const patterSource = ctx.createBufferSource();
    patterSource.buffer = this.patter;
    patterSource.loop = true;
    patterSource.start(0, Math.random() * 1.5);
    this.patterFilter = ctx.createBiquadFilter();
    this.patterFilter.type = "bandpass";
    this.patterFilter.frequency.value = 2600;
    this.patterFilter.Q.value = 0.9;
    this.patterGain = ctx.createGain();
    this.patterGain.gain.value = 0;
    patterSource.connect(this.patterFilter).connect(this.patterGain).connect(this.voiceBus);

    // Stall warning: a reed-like tone for the light aircraft, a beep for the rest.
    this.horn = ctx.createOscillator();
    this.horn.type = "triangle";
    this.horn.frequency.value = 1650;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.horn.connect(this.hornGain).connect(this.voiceBus);
    this.horn.start();

    // Overspeed clacker: a harsh rattle, heard through the canopy filter's bypass like the horn.
    this.clack = ctx.createOscillator();
    this.clack.type = "square";
    this.clack.frequency.value = 520;
    this.clackGain = ctx.createGain();
    this.clackGain.gain.value = 0;
    this.clack.connect(this.clackGain).connect(this.voiceBus);
    this.clack.start();
    // The hiss of an open radio channel, only while a transmission plays.
    this.radioBed = ctx.createBufferSource();
    this.radioBed.buffer = this.noise;
    this.radioBed.loop = true;
    this.radioBed.start(0, Math.random() * 1.5);
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = "bandpass";
    bedFilter.frequency.value = 1800;
    bedFilter.Q.value = 0.9;
    this.radioBedGain = ctx.createGain();
    this.radioBedGain.gain.value = 0;
    this.radioBed.connect(bedFilter).connect(this.radioBedGain).connect(this.voiceBus);

    // Gear and flap motor: a buzzy low hum.
    this.motor = ctx.createOscillator();
    this.motor.type = "sawtooth";
    this.motor.frequency.value = 118;
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = "lowpass";
    motorFilter.frequency.value = 600;
    this.motorGain = ctx.createGain();
    this.motorGain.gain.value = 0;
    this.motor.connect(motorFilter).connect(this.motorGain).connect(this.cabin);
    this.motor.start();
  }

  noiseVoice(type, frequency, q) {
    const ctx = this.context;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    // Different start offsets keep two noise voices from sounding identical.
    source.start(0, Math.random() * 1.5);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.envBus);
    return { source, filter, gain };
  }

  /** Builds the engine voice for one aircraft, replacing the previous one. */
  buildEngine(voiceId) {
    const ctx = this.context;
    if (this.engine) {
      const old = this.engine;
      old.out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => {
        for (const node of old.sources) node.stop();
        old.out.disconnect();
      }, 400);
    }
    const voice = ENGINE_VOICES[voiceId] ?? ENGINE_VOICES.c172;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.engineBus);
    const engine = { voice, out, sources: [], parts: {} };

    const osc = (type, frequency) => {
      const node = ctx.createOscillator();
      node.type = type;
      node.frequency.value = frequency;
      node.start();
      engine.sources.push(node);
      return node;
    };
    const filter = (type, frequency, q = 0.7) => {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = q;
      return node;
    };
    const gain = (value) => {
      const node = ctx.createGain();
      node.gain.value = value;
      return node;
    };
    const noise = () => {
      const node = ctx.createBufferSource();
      node.buffer = this.noise;
      node.loop = true;
      node.start(0, Math.random() * 1.5);
      engine.sources.push(node);
      return node;
    };

    if (voice.kind === "none") {
      this.engine = engine;
      this.voiceId = voiceId;
      return;
    }
    if (voice.kind === "piston") {
      // A stack of harmonics on the firing frequency, chopped by a pulse at
      // the same rate: the "brrrm" of a four- or six-cylinder engine.
      const tone = filter("lowpass", 500, 1.2);
      const pulse = gain(0.6);
      const a = osc("sawtooth", voice.idleHz);
      const b = osc("sawtooth", voice.idleHz * 2.01);
      const sub = osc("square", voice.idleHz * 0.5);
      const subGain = gain(0.35);
      a.connect(tone);
      b.connect(gain(0.5)).connect(tone);
      sub.connect(subGain).connect(tone);
      tone.connect(pulse).connect(out);
      const lfo = osc("sine", voice.idleHz);
      const lfoDepth = gain(0.4);
      lfo.connect(lfoDepth).connect(pulse.gain);
      // Prop beat: a second set of cylinders a hair off the first, so the note
      // slowly swells and fades. The little Rotax buzzes harder than the Lycoming.
      const a2 = osc(voice.edge ? "square" : "sawtooth", voice.idleHz * voice.beat);
      a2.connect(gain(0.6)).connect(tone);
      // The blades themselves: a soft pulse at blade-passing rate, strongest under power.
      const blade = osc("sine", voice.idleHz * 2);
      const bladeGain = gain(0.05);
      blade.connect(bladeGain).connect(out);
      // An uneven tick-over that smooths out as the revs rise.
      const rough = osc("sine", 3.3);
      const roughDepth = gain(0.15);
      rough.connect(roughDepth).connect(pulse.gain);
      // A breath of exhaust noise on top.
      const hiss = noise();
      const hissFilter = filter("bandpass", 900, 0.8);
      const hissGain = gain(0.05);
      hiss.connect(hissFilter).connect(hissGain).connect(out);
      engine.parts = { a, a2, b, sub, lfo, tone, hissGain, blade, bladeGain, roughDepth };
    } else if (voice.kind === "turboprop") {
      // Turbine whine over the thrum of a big propeller.
      const whine = osc("triangle", 2400);
      const whine2 = osc("sine", 3610);
      const whineGain = gain(0.08);
      whine.connect(whineGain);
      whine2.connect(gain(0.5)).connect(whineGain);
      whineGain.connect(out);
      const prop = osc("sawtooth", 68);
      const propFilter = filter("lowpass", 300, 1.5);
      const propGain = gain(0.5);
      prop.connect(propFilter).connect(propGain).connect(out);
      const air = noise();
      const airFilter = filter("bandpass", 1200, 0.6);
      const airGain = gain(0.15);
      air.connect(airFilter).connect(airGain).connect(out);
      // Four blades chopping the air: a deep thrum that firms up with the throttle.
      const blade = osc("sine", 120);
      const bladeGain = gain(0.1);
      blade.connect(bladeGain).connect(out);
      const bladeAm = osc("sine", 2.4);
      const bladeAmDepth = gain(0.05);
      bladeAm.connect(bladeAmDepth).connect(bladeGain.gain);
      engine.parts = { whine, whine2, whineGain, prop, propFilter, propGain, airFilter, airGain, blade, bladeGain };
    } else if (voice.kind === "rotor") {
      // Blade slap: low noise gated by a pulse at the blade-passing rate.
      const slap = noise();
      const slapFilter = filter("lowpass", 260, 1.1);
      const slapGain = gain(0.5);
      slap.connect(slapFilter).connect(slapGain).connect(out);
      const chop = osc("sine", 9);
      const chopDepth = gain(0.45);
      chop.connect(chopDepth).connect(slapGain.gain);
      // A deeper thump on the same beat.
      const thump = osc("sine", 52);
      const thumpGain = gain(0.3);
      thump.connect(thumpGain).connect(out);
      const thumpChop = osc("sine", 9);
      const thumpDepth = gain(0.28);
      thumpChop.connect(thumpDepth).connect(thumpGain.gain);
      // Turbine whine over the top.
      const whine = osc("triangle", 1500);
      const whine2 = osc("sine", 2260);
      const whineGain = gain(0.05);
      whine.connect(whineGain);
      whine2.connect(gain(0.5)).connect(whineGain);
      whineGain.connect(out);
      // The sharp crack of a blade meeting the vortex of the one before: only
      // when the helicopter is loaded and moving, and it is what you hear from far away.
      const crack = noise();
      const crackFilter = filter("bandpass", 1900, 1.4);
      const crackGain = gain(0);
      crack.connect(crackFilter).connect(crackGain).connect(out);
      const crackChop = osc("sine", 9);
      const crackDepth = gain(0);
      crackChop.connect(crackDepth).connect(crackGain.gain);
      // The advancing blade runs faster than the retreating one: the beat wobbles once per turn.
      const wobble = osc("sine", 5.5);
      const wobbleDepth = gain(0);
      wobble.connect(wobbleDepth);
      for (const target of [chop, thumpChop, crackChop]) wobbleDepth.connect(target.frequency);
      engine.parts = { slapFilter, slapGain, chop, chopDepth, thump, thumpGain, thumpChop, whine, whine2, whineGain, crackFilter, crackGain, crackChop, crackDepth, wobble, wobbleDepth };
    } else {
      // Jet: a broad roar of filtered noise with a spool tone riding on it.
      const roar = noise();
      const roarFilter = filter("lowpass", 400, 0.6);
      const roarGain = gain(0.6);
      roar.connect(roarFilter).connect(roarGain).connect(out);
      const rumble = noise();
      const rumbleFilter = filter("lowpass", 90, 0.9);
      const rumbleGain = gain(0.6);
      rumble.connect(rumbleFilter).connect(rumbleGain).connect(out);
      const whine = osc("sine", voice.whineHz[0]);
      const whine2 = osc("triangle", voice.whineHz[0] * 1.49);
      const whineGain = gain(0.04);
      whine.connect(whineGain);
      whine2.connect(gain(0.4)).connect(whineGain);
      whineGain.connect(out);
      engine.parts = { roarFilter, roarGain, rumbleGain, whine, whine2, whineGain };
      // The fan: the buzz of a big bypass engine's blades, which a turbofan
      // takes up at the top of the throttle, mixed with a band of fan noise.
      if (voice.fan) {
        const buzz = osc("sawtooth", voice.fan.hz[0]);
        const buzzFilter = filter("bandpass", 900, 2.5);
        const buzzGain = gain(0);
        buzz.connect(buzzFilter).connect(buzzGain).connect(out);
        const buzz2 = osc("sawtooth", voice.fan.hz[0] * 2.003);
        buzz2.connect(gain(0.5)).connect(buzzFilter);
        Object.assign(engine.parts, { buzz, buzz2, buzzFilter, buzzGain });
      }
      // Thrust reversers: the exhaust thrown forward, a blast of broad noise.
      if (voice.reverser) {
        const rev = noise();
        const revFilter = filter("bandpass", 650, 0.5);
        const revGain = gain(0);
        rev.connect(revFilter).connect(revGain).connect(out);
        Object.assign(engine.parts, { revFilter, revGain });
      }
      if (voice.afterburner) {
        const burn = noise();
        const burnFilter = filter("bandpass", 260, 0.5);
        const burnGain = gain(0);
        burn.connect(burnFilter).connect(burnGain).connect(out);
        engine.parts.burnGain = burnGain;
        // The burner is a roar with a ragged edge, a crackle that flickers at the flame.
        const burnHigh = noise();
        const burnHighFilter = filter("bandpass", 2200, 0.7);
        const burnHighGain = gain(0);
        burnHigh.connect(burnHighFilter).connect(burnHighGain).connect(out);
        const flicker = osc("square", 41);
        const flickerDepth = gain(0);
        flicker.connect(flickerDepth).connect(burnHighGain.gain);
        engine.parts.burnHighGain = burnHighGain;
        engine.parts.flickerDepth = flickerDepth;
      }
    }
    this.engine = engine;
    this.voiceId = voiceId;
  }

  /**
   * Per-frame update. `snapshot` carries what the sim already knows:
   * aircraftId, active (flying and not paused), crashed, engineRunning,
   * throttle 0..1, airspeedKt, stallKt, onGround, surface, cockpit,
   * gearPosition, flapPosition, airbrake, rain, gust, `listener` (position and
   * facing of the camera) and `ears` (what is making a noise nearby).
   */
  update(dt, snapshot) {
    if (!this.context) return;
    const started = performance.now();
    const ctx = this.context;
    const now = ctx.currentTime;
    const glide = (param, value, time = 0.08) => param.setTargetAtTime(value, now, time);

    const audible = this.enabled && snapshot.active && !snapshot.crashed;
    glide(this.master.gain, audible ? 0.8 * this.mix.master : 0, audible ? 0.15 : 0.05);
    // A crash plays out even under the pause menu, and is cut short by Rewind
    // or Restart (which clear the crash) or by switching sound off.
    glide(this.crashBus.gain, this.enabled && snapshot.crashed ? this.mix.master : 0, 0.05);
    if (!snapshot.active) {
      this.earPrev.clear();
      this.releaseSpatial(true);
      return;
    }

    if (this.voiceId !== snapshot.aircraftId) this.buildEngine(snapshot.aircraftId);
    const engine = this.engine;
    const voice = engine.voice;
    const kt = snapshot.airspeedKt;

    // Inside the canopy the world loses its top end and gains a boom; outside
    // it is open air. `cab` eases between the two so a camera cut is not a jump.
    this.cab += ((snapshot.cockpit ? 1 : 0) - this.cab) * (1 - Math.exp(-dt / 0.15));
    const cab = this.cab;
    glide(this.cabin.frequency, 18000 - 16700 * cab, 0.12);
    glide(this.cabinRes.gain, 7 * cab, 0.15);
    glide(this.cabinRes.frequency, 85 + (engine.voice.kind === "rotor" ? 30 : 0) + 40 * Math.min(1, this.rpm), 0.2);
    // Engines are louder in your ear, wind and weather a little hushed.
    glide(this.engineBus.gain, this.mix.engine * (0.95 + 0.25 * cab), 0.08);
    glide(this.envBus.gain, this.mix.environment * (1 - 0.3 * cab), 0.08);

    // Engine speed follows the throttle with the engine's own spool lag.
    // Idle is ~25 % of full; a stopped engine winds down to silence.
    // A rotor keeps turning, and so keeps sounding, when the engine has quit.
    const target = voice.kind === "rotor"
      ? snapshot.rotorRpm ?? 0
      : snapshot.engineRunning ? 0.25 + 0.75 * snapshot.throttle : 0;
    const k = 1 - Math.exp(-dt / voice.spool);
    this.rpm += (target - this.rpm) * (snapshot.engineRunning ? k : k * 0.25);
    const rpm = this.rpm;
    const running = rpm > 0.02 ? 1 : 0;
    // Turbines are loud even at idle; a piston settles to a soft tick-over.
    const swell = voice.kind === "piston" ? 2.2 : 3.5;
    glide(engine.out.gain, voice.level * Math.min(1, rpm * swell) * running);
    const p = engine.parts;

    if (voice.kind === "piston") {
      const f = voice.idleHz + (voice.fullHz - voice.idleHz) * ((rpm - 0.25) / 0.75);
      const hz = Math.max(4, f);
      glide(p.a.frequency, hz, 0.05);
      glide(p.a2.frequency, hz * voice.beat, 0.05);
      glide(p.b.frequency, hz * 2.01, 0.05);
      glide(p.sub.frequency, hz * 0.5, 0.05);
      glide(p.lfo.frequency, hz, 0.05);
      glide(p.blade.frequency, hz * 2, 0.05);
      glide(p.bladeGain.gain, 0.02 + 0.2 * snapshot.throttle * snapshot.throttle, 0.1);
      glide(p.roughDepth.gain, 0.2 * (1 - clamp((rpm - 0.25) / 0.4, 0, 1)), 0.2);
      glide(p.tone.frequency, 260 + 1400 * rpm * rpm, 0.05);
      glide(p.hissGain.gain, 0.03 + 0.1 * snapshot.throttle);
    } else if (voice.kind === "turboprop") {
      glide(p.whine.frequency, 1500 + 2200 * rpm, 0.1);
      glide(p.whine2.frequency, (1500 + 2200 * rpm) * 1.504, 0.1);
      glide(p.whineGain.gain, 0.05 + 0.05 * rpm);
      glide(p.prop.frequency, 40 + 45 * rpm, 0.1);
      glide(p.propFilter.frequency, 180 + 900 * snapshot.throttle, 0.1);
      glide(p.propGain.gain, 0.25 + 0.6 * snapshot.throttle);
      glide(p.airFilter.frequency, 700 + 1600 * snapshot.throttle, 0.1);
      glide(p.airGain.gain, 0.06 + 0.25 * snapshot.throttle);
      glide(p.blade.frequency, 100 + 40 * rpm, 0.1);
      glide(p.bladeGain.gain, 0.04 + 0.22 * snapshot.throttle, 0.1);
    } else if (voice.kind === "rotor") {
      // Blades beat faster and harder the more collective is wound on, and
      // sharpen when the machine leans into forward flight.
      const load = snapshot.throttle;
      const beat = 7 + 3 * rpm + 3.5 * load;
      const forward = Math.min(1, kt / 70);
      glide(p.chop.frequency, beat, 0.1);
      glide(p.thumpChop.frequency, beat, 0.1);
      glide(p.crackChop.frequency, beat, 0.1);
      glide(p.thump.frequency, 40 + 22 * rpm, 0.1);
      glide(p.slapFilter.frequency, 200 + 500 * load + 500 * forward, 0.1);
      glide(p.slapGain.gain, 0.3 + 0.5 * load, 0.1);
      glide(p.chopDepth.gain, 0.25 + 0.45 * load + 0.15 * forward, 0.1);
      glide(p.thumpGain.gain, 0.15 + 0.35 * load, 0.1);
      glide(p.whine.frequency, 1100 + 1500 * rpm, 0.2);
      glide(p.whine2.frequency, (1100 + 1500 * rpm) * 1.51, 0.2);
      glide(p.whineGain.gain, 0.03 + 0.06 * rpm * (0.5 + 0.5 * load), 0.2);
      // Blade-vortex slap grows with both collective and speed.
      const slap = rpm * load * (0.25 + 0.75 * forward);
      glide(p.crackGain.gain, 0.12 + 0.5 * slap, 0.1);
      glide(p.crackDepth.gain, 0.1 + 0.55 * slap, 0.1);
      glide(p.crackFilter.frequency, 1500 + 1700 * forward, 0.15);
      glide(p.wobbleDepth.gain, beat * 0.05 * forward, 0.2);
    } else if (voice.kind === "jet") {
      const [lo, hi] = voice.whineHz;
      glide(p.whine.frequency, lo + (hi - lo) * rpm, 0.1);
      glide(p.whine2.frequency, (lo + (hi - lo) * rpm) * 1.49, 0.1);
      glide(p.whineGain.gain, 0.06 + 0.04 * rpm);
      glide(p.roarFilter.frequency, 650 + 2800 * rpm * rpm, 0.1);
      glide(p.roarGain.gain, 0.45 + 0.55 * rpm * rpm);
      glide(p.rumbleGain.gain, 0.35 + 0.65 * rpm);
      if (p.buzz) {
        // Buzz-saw: the fan tips go supersonic and the buzz only shows at high power.
        const [fl, fh] = voice.fan.hz;
        const hz = fl + (fh - fl) * rpm;
        glide(p.buzz.frequency, hz, 0.1);
        glide(p.buzz2.frequency, hz * 2.003, 0.1);
        glide(p.buzzFilter.frequency, 500 + 1800 * rpm, 0.1);
        glide(p.buzzGain.gain, voice.fan.level * clamp((rpm - 0.3) / 0.7, 0, 1) ** 1.5 * running, 0.1);
      }
      if (p.revGain) {
        // Reversers: on the roll-out with the speedbrake out and speed still on.
        const reverse = snapshot.onGround && snapshot.airbrake && snapshot.engineRunning ? clamp((kt - 30) / 60, 0, 1) : 0;
        glide(p.revGain.gain, reverse * 0.9, 0.12);
        glide(p.revFilter.frequency, 500 + 700 * reverse, 0.12);
        glide(p.roarGain.gain, 0.45 + 0.55 * rpm * rpm + 0.5 * reverse, 0.1);
      }
      if (p.burnGain) {
        const burn = snapshot.engineRunning ? Math.max(0, (snapshot.throttle - 0.85) / 0.15) : 0;
        glide(p.burnGain.gain, burn * 0.9, 0.12);
        glide(p.burnHighGain.gain, burn * 0.35, 0.12);
        glide(p.flickerDepth.gain, burn * 0.12, 0.12);
        // The burner lighting is a thump; do it once as the lever passes the gate.
        if (burn > 0.2 && !this.burning) this.thump(60, 28, 0.5, 0.5);
        this.burning = burn > 0.2;
      }
    }

    // Wind: quadratic in airspeed, so it is a whisper on the taxiway and a
    // roar in a fast dive. Gusts wobble it.
    // A glider has no engine to cover it, so the air is louder and brighter.
    const quiet = snapshot.glider ? 1.9 : 1;
    const windLevel = Math.min(1, (kt / 320) ** 2 * quiet) * 0.9;
    glide(this.wind.gain.gain, windLevel, 0.15);
    glide(this.gustDepth.gain, windLevel * clamp((snapshot.gust ?? 0) / 14, 0, 1) * 0.45, 0.4);
    glide(this.gustLfo.frequency, 0.3 + (snapshot.gust ?? 0) * 0.04, 0.5);
    glide(this.wind.filter.frequency, 380 + kt * (snapshot.glider ? 9 : 6), 0.15);
    // Near the stall a wing sheds the flow and the hiss buffets.
    const margin = snapshot.stallKt > 0 ? kt / snapshot.stallKt : 9;
    const nearStall = !snapshot.onGround && margin < 1.25 && kt > 5 ? clamp((1.25 - margin) / 0.2, 0, 1) : 0;
    const hiss = snapshot.glider ? Math.min(1, (kt / 110) ** 2) * 0.32 : 0;
    glide(this.skinHiss.gain.gain, hiss, 0.2);
    glide(this.flutterDepth.gain, snapshot.glider ? hiss * 0.55 * nearStall : 0, 0.1);
    glide(this.flutter.frequency, 9 + 6 * nearStall, 0.2);
    // The airbrake, open: a rush of air over the panels.
    glide(this.airbrakeHiss.gain.gain, snapshot.airbrake && !snapshot.onGround ? Math.min(0.3, 0.05 + (kt / 200) ** 2 * 0.3) : 0, 0.15);

    // Variometer, with the tone in step with the climb: beeps that come faster
    // and higher the stronger the lift, a drone in heavy sink, silence between.
    let varioLevel = 0;
    const climb = snapshot.vario ?? 0;
    if (snapshot.glider && !snapshot.towing && !snapshot.onGround) {
      if (climb > 0.3) {
        this.varioPhase = (this.varioPhase + dt * Math.min(6, 1.6 + climb * 0.9)) % 1;
        varioLevel = this.varioPhase < 0.55 ? 0.11 : 0;
        glide(this.varioTone.frequency, Math.min(1300, 480 + climb * 130), 0.02);
      } else if (climb < -2) {
        varioLevel = 0.06;
        glide(this.varioTone.frequency, 190, 0.05);
      }
    }
    glide(this.varioGain.gain, varioLevel, 0.015);

    // Weather. Wind that blows across the whole aircraft is a low roar that
    // swells with each gust; rain is a bright hiss on top, and, in the cabin,
    // a patter of drops on the glass.
    const windKt = snapshot.windKt ?? 0;
    const rain = Math.min(1, snapshot.rain ?? 0);
    glide(this.airMove.gain.gain, Math.min(1, windKt / 42) * 0.5 + Math.min(1, (snapshot.gust ?? 0) / 14) * 0.22, 0.3);
    glide(this.airMove.filter.frequency, 260 + windKt * 14, 0.3);
    glide(this.rainHiss.gain.gain, rain * 0.3, 0.4);
    glide(this.patterGain.gain, rain * cab * 0.5 * this.mix.environment * (1 - 0.4 * Math.min(1, kt / 200)), 0.3);
    glide(this.patterFilter.frequency, 2300 + 1200 * Math.min(1, kt / 150), 0.3);

    // Wheels on the ground: what they roll on changes the sound.
    this.updateRoll(glide, snapshot, kt);

    // Stall warning: airborne, within ~8 % of the stall.
    const stalling = !snapshot.onGround && margin < 1.08 && kt > 5;
    const light = voice.kind === "piston";
    let horn = 0;
    if (stalling) {
      if (light) {
        horn = 0.09;
      } else {
        this.hornPhase = (this.hornPhase + dt * 3.5) % 1;
        horn = this.hornPhase < 0.55 ? 0.07 : 0;
      }
    } else {
      this.hornPhase = 0;
    }
    this.horn.type = light ? "triangle" : "square";
    glide(this.horn.frequency, light ? 1650 : 880, 0.02);
    glide(this.hornGain.gain, horn, 0.02);

    // Gear and flap motors run while either is moving; the gear thunks home when it arrives.
    const gearMoving = this.lastGear !== null && Math.abs(snapshot.gearPosition - this.lastGear) > 1e-5;
    const flapsMoving = this.lastFlaps !== null && Math.abs(snapshot.flapPosition - this.lastFlaps) > 1e-4;
    if (this.lastGear !== null && gearMoving) this.gearTravel = snapshot.gearPosition > this.lastGear ? 1 : -1;
    else if (this.lastGear !== null && this.gearTravel) {
      // Stopped: locked up or locked down.
      this.thump(this.gearTravel > 0 ? 95 : 70, 38, this.gearTravel > 0 ? 0.55 : 0.4, 0.18);
      if (this.gearTravel > 0) this.chime([988, 1319], 0.14, 0.05);
      this.gearTravel = 0;
    }
    this.lastGear = snapshot.gearPosition;
    this.lastFlaps = snapshot.flapPosition;
    this.motorHold = gearMoving || flapsMoving ? 0.12 : Math.max(0, this.motorHold - dt);
    glide(this.motorGain.gain, this.motorHold > 0 ? 0.05 : 0, 0.05);

    // Cockpit sounds: switch clicks as things start to move, a chime when the
    // gear is down and locked, a clacker when the speed is past the limit.
    if (this.lastEngine !== null && this.lastEngine !== snapshot.engineRunning) this.click(1);
    this.lastEngine = snapshot.engineRunning;
    if (gearMoving && !this.gearWasMoving) this.click(0.8);
    if (flapsMoving && !this.flapsWasMoving) this.click(0.6);
    this.gearWasMoving = gearMoving;
    this.flapsWasMoving = flapsMoving;
    let clack = 0;
    if (snapshot.maxKt > 0 && kt > snapshot.maxKt * 0.99 && !snapshot.onGround) {
      this.clackPhase = (this.clackPhase + dt * 9) % 1;
      clack = this.clackPhase < 0.5 ? 0.06 : 0;
    } else {
      this.clackPhase = 0;
    }
    glide(this.clackGain.gain, clack, 0.004);
    glide(this.radioBedGain.gain, this.radioOn ? 0.04 * this.mix.radio : 0, 0.05);

    this.updateAmbient(dt, glide, snapshot);

    const ms = performance.now() - started;
    this.stat.updateMs += (ms - this.stat.updateMs) * 0.05;
    this.stat.frames += 1;
  }

  /** The rumble of the wheels: smooth concrete, soft grass or loose dirt. */
  updateRoll(glide, snapshot, kt) {
    const surface = snapshot.onGround && !snapshot.onWater ? (snapshot.surface === "pavement" ? "pavement" : snapshot.dirt ? "dirt" : "grass") : "none";
    const rolling = surface === "none" ? 0 : Math.min(1, kt / 60);
    const rough = surface === "pavement" ? 0 : 1;
    glide(this.roll.gain.gain, rolling * (surface === "pavement" ? 0.5 : 0.7), 0.06);
    glide(this.roll.filter.frequency, (surface === "pavement" ? 90 : 140) + kt * (surface === "pavement" ? 2.5 : 4.5), 0.1);
    // One joint every ~25 m on a runway; a lumpy shake on rough ground.
    glide(this.rollJoint.frequency, surface === "pavement" ? Math.max(0.4, kt * 0.0206) : 2 + kt * 0.12, 0.1);
    glide(this.rollJointDepth.gain, rolling * (surface === "pavement" ? 0.22 : 0.3), 0.1);
    glide(this.rollGrit.gain.gain, rolling * rough * (surface === "dirt" ? 0.34 : 0.14), 0.1);
    glide(this.rollGrit.filter.frequency, surface === "dirt" ? 2400 : 700, 0.2);
    // A bump of the nose wheel as the ground changes under you.
    if (surface !== this.surfaceKey) {
      if (this.surfaceKey && surface !== "none" && this.surfaceKey !== "none") this.thump(75, 40, 0.25, 0.12);
      this.surfaceKey = surface;
    }
  }

  /**
   * Things that make a noise out in the world: aircraft and helicopters that
   * pan and bend as they pass, boats and ships at the water's edge, and the
   * low hum of a city below. At most a handful are voiced at once.
   */
  updateAmbient(dt, glide, snapshot) {
    const ctx = this.context;
    const now = ctx.currentTime;
    const listener = snapshot.listener;
    const audible = this.enabled && listener && snapshot.ears;
    // City: only when low enough over built-up ground to hear it.
    const height = snapshot.heightAgl ?? 0;
    const city = audible ? (snapshot.city ?? 0) * (1 - smoothstep(25, 160, height)) * 0.6 : 0;
    glide(this.city.gain.gain, city * 0.5, 0.6);
    glide(this.cityHigh.gain.gain, city * 0.14, 0.6);
    if (!audible) {
      this.releaseSpatial(false);
      return;
    }

    const rx = -listener.fz;
    const rz = listener.fx;
    const heard = [];
    for (const ear of snapshot.ears) {
      const dx = ear.x - listener.x;
      const dy = ear.y - listener.y;
      const dz = ear.z - listener.z;
      const d = Math.hypot(dx, dy, dz);
      const spec = AMBIENT[ear.kind];
      if (d > spec.range) continue;
      heard.push({ ear, spec, d, dx, dz, dy });
    }
    heard.sort((x, y) => x.d - y.d);
    heard.length = Math.min(heard.length, MAX_SPATIAL);

    const keep = new Set();
    for (const h of heard) {
      const { ear, spec, d } = h;
      keep.add(ear.owner);
      let voice = this.spatial.get(ear.owner);
      if (!voice) {
        if (this.spatial.size >= MAX_SPATIAL + 2) continue;
        voice = this.makeAmbient(ear.kind);
        this.spatial.set(ear.owner, voice);
      }
      // How fast the gap is closing, from the last frame (m/s, positive when it opens).
      const prev = this.earPrev.get(ear.owner);
      let doppler = 1;
      if (prev && dt > 0 && now - prev.now < 0.5) {
        const radial = ((d - prev.d) / Math.max(dt, 1e-3)) * 10;
        doppler = clamp(SPEED_OF_SOUND / (SPEED_OF_SOUND + clamp(radial, -230, 230)), 0.75, 1.3);
      }
      this.earPrev.set(ear.owner, { d, now });
      voice.doppler += (doppler - voice.doppler) * 0.25;
      const horizontal = Math.hypot(h.dx, h.dz) || 1;
      const pan = clamp((h.dx * rx + h.dz * rz) / horizontal, -1, 1) * Math.min(1, horizontal / (spec.ref * 0.6));
      // Quieter and duller the farther away, and gone entirely at the edge of earshot.
      const level = spec.level / (1 + (d / spec.ref) ** 1.3) * (1 - smoothstep(spec.range * 0.65, spec.range, d));
      voice.pan.pan.setTargetAtTime(pan, now, 0.06);
      voice.gain.gain.setTargetAtTime(level, now, 0.1);
      voice.filter.frequency.setTargetAtTime(clamp(7500 / (1 + d / (spec.ref * 2.5)), 400, 7500), now, 0.1);
      voice.tune(voice.doppler, ear, snapshot);
    }
    for (const [owner, voice] of this.spatial) {
      if (!keep.has(owner)) {
        this.spatial.delete(owner);
        this.earPrev.delete(owner);
        this.retire(voice);
      }
    }
    this.stat.spatial = this.spatial.size;
  }

  releaseSpatial(immediate) {
    for (const [owner, voice] of this.spatial) {
      this.spatial.delete(owner);
      this.retire(voice, immediate);
    }
    this.stat.spatial = 0;
  }

  retire(voice, quick = false) {
    const ctx = this.context;
    voice.gain.gain.setTargetAtTime(0, ctx.currentTime, quick ? 0.03 : 0.2);
    setTimeout(() => {
      for (const node of voice.sources) {
        try {
          node.stop();
        } catch {
          // Already stopped.
        }
      }
      voice.out.disconnect();
    }, quick ? 250 : 1400);
  }

  /** One ambient voice: a source or two through a low-pass, a level and a pan, into the environment bus. */
  makeAmbient(kind) {
    const ctx = this.context;
    const sources = [];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2000;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    filter.connect(gain).connect(pan).connect(this.envBus);
    const mkNoise = (type, frequency, level, q = 0.7) => {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      source.start(0, Math.random() * 1.5);
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level;
      source.connect(f).connect(g).connect(filter);
      sources.push(source);
      return { source, filter: f, gain: g };
    };
    const mkOsc = (type, frequency, level) => {
      const node = ctx.createOscillator();
      node.type = type;
      node.frequency.value = frequency;
      const g = ctx.createGain();
      g.gain.value = level;
      node.connect(g).connect(filter);
      node.start();
      sources.push(node);
      return { node, gain: g };
    };
    const voice = { kind, sources, filter, gain, pan, out: pan, doppler: 1, tune() {} };
    if (kind === "jet") {
      // A roar, with the whine of the fan on top; it drops as it passes.
      const roar = mkNoise("lowpass", 700, 0.7, 0.6);
      const whine = mkOsc("sawtooth", 260, 0.12);
      voice.tune = (doppler) => {
        roar.source.playbackRate.setTargetAtTime(doppler, ctx.currentTime, 0.1);
        whine.node.frequency.setTargetAtTime(260 * doppler, ctx.currentTime, 0.1);
      };
    } else if (kind === "prop") {
      const body = mkOsc("sawtooth", 88, 0.35);
      const beat = mkOsc("sawtooth", 88 * 1.013, 0.3);
      const air = mkNoise("bandpass", 600, 0.2, 0.8);
      voice.tune = (doppler) => {
        const t = ctx.currentTime;
        body.node.frequency.setTargetAtTime(88 * doppler, t, 0.1);
        beat.node.frequency.setTargetAtTime(88 * 1.013 * doppler, t, 0.1);
        air.source.playbackRate.setTargetAtTime(doppler, t, 0.1);
      };
    } else if (kind === "heli") {
      // Blades slapping at ~11 Hz, a noise gated on the beat, with a thump underneath.
      const slap = mkNoise("lowpass", 420, 0.5, 1);
      const thump = mkOsc("sine", 52, 0.4);
      const gate = ctx.createOscillator();
      gate.frequency.value = 11;
      const gateDepth = ctx.createGain();
      gateDepth.gain.value = 0.45;
      gate.connect(gateDepth).connect(slap.gain.gain);
      gate.start();
      sources.push(gate);
      voice.tune = (doppler) => {
        const t = ctx.currentTime;
        gate.frequency.setTargetAtTime(11 * doppler, t, 0.1);
        thump.node.frequency.setTargetAtTime(52 * doppler, t, 0.1);
        slap.source.playbackRate.setTargetAtTime(doppler, t, 0.1);
      };
    } else if (kind === "boat") {
      // An outboard burbling along.
      const burble = mkNoise("lowpass", 300, 0.6, 1.2);
      const motor = mkOsc("sawtooth", 46, 0.35);
      const gate = ctx.createOscillator();
      gate.frequency.value = 6;
      const gateDepth = ctx.createGain();
      gateDepth.gain.value = 0.3;
      gate.connect(gateDepth).connect(burble.gain.gain);
      gate.start();
      sources.push(gate);
      voice.tune = (doppler) => motor.node.frequency.setTargetAtTime(46 * doppler, ctx.currentTime, 0.15);
    } else {
      // A ship's engines: a deep, steady throb.
      mkOsc("sawtooth", 33, 0.45);
      mkNoise("lowpass", 140, 0.5, 0.8);
    }
    return voice;
  }

  /** A switch: a dry click and a faint tick under it. `strength` 0..1. */
  click(strength = 1) {
    if (!this.context || !this.enabled || this.shots >= MAX_SHOTS) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2400;
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16 * strength, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    source.connect(filter).connect(gain).connect(this.voiceBus);
    source.start(now, Math.random() * 1.5, 0.05);
    this.shots += 1;
    source.onended = () => {
      this.shots -= 1;
      gain.disconnect();
    };
  }

  /** Two (or more) soft bell tones in turn: the gear-down chime, the callout fallback, a mission ping. */
  chime(notes, gap = 0.14, level = 0.06) {
    if (!this.context || !this.enabled || this.shots >= MAX_SHOTS) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    notes.forEach((hz, i) => {
      const t = now + i * gap;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      const peak = level * this.mix.voice;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(this.voiceBus);
      osc.start(t);
      osc.stop(t + 0.55);
      this.shots += 1;
      osc.onended = () => {
        this.shots -= 1;
        gain.disconnect();
      };
    });
  }

  /** A subtle autopilot-style ping for mission progress. */
  ping() {
    this.chime([1568], 0, 0.035);
  }

  /** A burst of radio static: a transmission keying on or off. */
  squelch() {
    if (!this.context || !this.enabled || this.shots >= MAX_SHOTS) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2000;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09 * this.mix.radio, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    source.connect(filter).connect(gain).connect(this.voiceBus);
    source.start(now, Math.random() * 1.5, 0.12);
    this.shots += 1;
    source.onended = () => {
      this.shots -= 1;
      gain.disconnect();
    };
  }

  /** A short low thud: a gear lock, a bump, a burner lighting. Falls from `from` to `to` Hz. */
  thump(from, to, peak, length) {
    if (!this.context || !this.enabled || this.shots >= MAX_SHOTS) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    // A knock of noise on the front, so it reads as metal and not a sine.
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const knock = ctx.createBiquadFilter();
    knock.type = "bandpass";
    knock.frequency.value = 900;
    const knockGain = ctx.createGain();
    knockGain.gain.setValueAtTime(peak * 0.5, now);
    knockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    source.connect(knock).connect(knockGain).connect(this.engineBus);
    source.start(now, Math.random() * 1.5, 0.08);
    osc.connect(gain).connect(this.engineBus);
    osc.start(now);
    osc.stop(now + length + 0.05);
    this.shots += 1;
    osc.onended = () => {
      this.shots -= 1;
      gain.disconnect();
      knockGain.disconnect();
    };
  }

  /**
   * Thunder: a sharp crack for a near strike, then a long low roll that dies
   * away. `strength` runs 0..1 from far to close.
   */
  thunder(strength = 0.5, direction = Math.random() * 2 - 1) {
    if (!this.context || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    // The storm is somewhere off to one side. A far strike is also duller and thinner.
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp(direction, -1, 1) * (0.4 + 0.6 * (1 - strength));
    pan.connect(this.envBus);
    setTimeout(() => pan.disconnect(), 9000);
    const dull = 0.45 + 0.55 * strength;
    const roll = (from, to, peak, length, at, type = "lowpass") => {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      source.start(now + at, Math.random() * 1.5);
      source.stop(now + at + length + 0.1);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(from * dull, now + at);
      filter.frequency.exponentialRampToValueAtTime(to, now + at + length);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(peak, now + at + 0.05 + (1 - strength) * 0.4);
      // Rolling thunder swells and ebbs rather than simply fading.
      for (let t = 0.4; t < length - 0.5; t += 0.5 + Math.random() * 0.6) {
        gain.gain.linearRampToValueAtTime(peak * (0.45 + Math.random() * 0.55) * (1 - t / length), now + at + t);
      }
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
      source.connect(filter).connect(gain).connect(pan);
      source.onended = () => gain.disconnect();
    };
    if (strength > 0.55) roll(5200, 400, 0.9 * strength, 0.5, 0, "bandpass");
    roll(520, 50, 1.1 * (0.4 + strength * 0.6), 3 + strength * 3, 0.05);
  }

  /**
   * Touchdown: a chirp of tyre on pavement, a dull thud on grass or dirt, a
   * splash on water. A heavy landing is a heavier thump, scaled by sink rate.
   */
  touchdown(impact) {
    if (!this.context || !this.enabled || this.shots >= MAX_SHOTS) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const sink = impact.normalSpeed ?? 0;
    const strength = Math.min(1, 0.35 + sink / 3);
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.start(now, Math.random() * 1.5, 0.6);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    if (impact.surface === "water") {
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(300, now + 0.5);
      gain.gain.linearRampToValueAtTime(0.5 * strength, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    } else if (impact.surface === "pavement") {
      filter.type = "bandpass";
      filter.Q.value = 6;
      filter.frequency.setValueAtTime(2600, now);
      filter.frequency.exponentialRampToValueAtTime(1500, now + 0.18);
      gain.gain.linearRampToValueAtTime(0.9 * strength, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else {
      // Soft ground: no chirp, a muffled thud and a puff of dust.
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(200, now + 0.3);
      gain.gain.linearRampToValueAtTime(0.7 * strength, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    }
    source.connect(filter).connect(gain).connect(this.engineBus);
    source.onended = () => gain.disconnect();
    // The airframe taking the weight: deeper and longer the harder it lands.
    if (impact.surface !== "water") this.thump(110, 36, Math.min(1.1, 0.18 + sink * 0.35), 0.15 + Math.min(0.35, sink * 0.12));
  }

  /**
   * One sound per crash, matching what the crash looks like: a destroyed
   * aircraft on land explodes (a boom, a falling roar and the crackle of the
   * fire), a wreck that survives in one piece crunches and scrapes to a stop,
   * and anything that comes down on water hits with a heavy splash.
   */
  crash(impact) {
    if (!this.context || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    if (ctx.state === "suspended") ctx.resume();
    this.crashBus.gain.cancelScheduledValues(now);
    this.crashBus.gain.setValueAtTime(1, now);

    const destroyed = impact.outcome === "destroyed";
    const speed = Math.min(1, (impact.normalSpeed ?? 0) / 25 + (impact.groundSpeedKt ?? 0) / 400);
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this.crashBus);

    // A burst of noise through a filter whose cutoff falls as it decays.
    const burst = ({ type = "lowpass", q = 0.7, from, to, peak, attack = 0.004, length, at = 0 }) => {
      const t = now + at;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      source.start(t, Math.random() * 1.5);
      source.stop(t + length + 0.05);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + length);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      source.connect(filter).connect(gain).connect(out);
    };

    // A low sine that drops in pitch: the thump you feel more than hear.
    const thump = ({ from, to, peak, length, at = 0 }) => {
      const t = now + at;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + length);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + length + 0.05);
    };

    let length;
    if (impact.surface === "water") {
      // The hit, the sheet of water thrown up, and the spray falling back.
      thump({ from: 90, to: 32, peak: 0.9, length: 0.7 });
      burst({ from: 3200, to: 220, peak: 0.9, attack: 0.01, length: 1.4 });
      burst({ type: "bandpass", q: 1.2, from: 2400, to: 900, peak: 0.25, attack: 0.4, length: 2.2, at: 0.35 });
      length = 2.6;
    } else if (destroyed) {
      // The boom, a roar that rolls down from bright to dull, a long rumble,
      // then the fire crackling for a few seconds.
      thump({ from: 110, to: 26, peak: 1, length: 1.6 });
      burst({ from: 6000, to: 90, peak: 1, attack: 0.003, length: 2.4 });
      burst({ from: 400, to: 60, q: 0.5, peak: 0.7, attack: 0.08, length: 4.5, at: 0.05 });
      const crackle = ctx.createBufferSource();
      crackle.buffer = this.noise;
      crackle.loop = true;
      const start = now + 0.6;
      const end = start + 3.6;
      crackle.start(start, Math.random() * 1.5);
      crackle.stop(end + 0.05);
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = "highpass";
      crackleFilter.frequency.value = 1800;
      const crackleGain = ctx.createGain();
      crackleGain.gain.setValueAtTime(0, now);
      // Short random pops, fading as the fire settles.
      for (let t = start; t < end; t += 0.025 + Math.random() * 0.11) {
        const fade = 1 - (t - start) / (end - start);
        crackleGain.gain.setValueAtTime(0, t);
        crackleGain.gain.linearRampToValueAtTime((0.12 + Math.random() * 0.25) * fade, t + 0.003);
        crackleGain.gain.linearRampToValueAtTime(0, t + 0.012 + Math.random() * 0.02);
      }
      crackle.connect(crackleFilter).connect(crackleGain).connect(out);
      length = 5;
    } else {
      // In one piece: a crunch of metal, then a scrape that slows to a stop.
      const scrape = 0.6 + 1.6 * speed;
      thump({ from: 80, to: 35, peak: 0.75, length: 0.5 });
      burst({ type: "bandpass", q: 0.9, from: 2600, to: 500, peak: 0.85, attack: 0.003, length: 0.45 });
      burst({ type: "bandpass", q: 3, from: 1800, to: 500, peak: 0.5, attack: 0.05, length: scrape, at: 0.12 });
      length = scrape + 0.4;
    }

    setTimeout(() => out.disconnect(), (length + 0.5) * 1000);
  }
}
