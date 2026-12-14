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

// Engine voices by aircraft. `spool` is how quickly the engine follows the
// throttle (seconds to cover ~63 % of a change).
const ENGINE_VOICES = {
  c172: { kind: "piston", spool: 0.12, idleHz: 22, fullHz: 46, level: 0.5 },
  a5: { kind: "piston", spool: 0.1, idleHz: 30, fullHz: 62, level: 0.45 },
  tbm: { kind: "turboprop", spool: 0.3, level: 0.5 },
  a380: { kind: "jet", spool: 0.45, level: 0.55, whineHz: [700, 1900] },
  // No engine: the sailplane is just wind, a hiss over the skin, and the vario.
  glider: { kind: "none", spool: 0.1, level: 0 },
  // A turbine whine under the thump of the blades passing, which quickens with load.
  heli: { kind: "rotor", spool: 0.5, level: 0.6 },
  f35: { kind: "jet", spool: 0.3, level: 0.7, whineHz: [1200, 3600], afterburner: true },
};

function makeNoiseBuffer(context, seconds = 2) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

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
    this.voiceId = null;
    this.engine = null;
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

    // master <- cabin low-pass <- every voice
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.cabin = ctx.createBiquadFilter();
    this.cabin.type = "lowpass";
    this.cabin.frequency.value = 18000;
    this.cabin.Q.value = 0.5;
    this.cabin.connect(this.master);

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

    // Stall warning: a reed-like tone for the light aircraft, a beep for the rest.
    this.horn = ctx.createOscillator();
    this.horn.type = "triangle";
    this.horn.frequency.value = 1650;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.horn.connect(this.hornGain).connect(this.cabin);
    this.horn.start();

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
    source.connect(filter).connect(gain).connect(this.cabin);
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
    out.connect(this.cabin);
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
      // A breath of exhaust noise on top.
      const hiss = noise();
      const hissFilter = filter("bandpass", 900, 0.8);
      const hissGain = gain(0.05);
      hiss.connect(hissFilter).connect(hissGain).connect(out);
      engine.parts = { a, b, sub, lfo, tone, hissGain };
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
      engine.parts = { whine, whine2, whineGain, prop, propFilter, propGain, airFilter, airGain };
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
      engine.parts = { slapFilter, slapGain, chop, chopDepth, thump, thumpGain, thumpChop, whine, whine2, whineGain };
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
      if (voice.afterburner) {
        const burn = noise();
        const burnFilter = filter("bandpass", 260, 0.5);
        const burnGain = gain(0);
        burn.connect(burnFilter).connect(burnGain).connect(out);
        engine.parts.burnGain = burnGain;
      }
    }
    this.engine = engine;
    this.voiceId = voiceId;
  }

  /**
   * Per-frame update. `snapshot` carries what the sim already knows:
   * aircraftId, active (flying and not paused), crashed, engineRunning,
   * throttle 0..1, airspeedKt, stallKt, onGround, cockpit, gearPosition,
   * flapPosition.
   */
  update(dt, snapshot) {
    if (!this.context) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const glide = (param, value, time = 0.08) => param.setTargetAtTime(value, now, time);

    const audible = this.enabled && snapshot.active && !snapshot.crashed;
    glide(this.master.gain, audible ? 0.8 : 0, audible ? 0.15 : 0.05);
    // A crash plays out even under the pause menu, and is cut short by Rewind
    // or Restart (which clear the crash) or by switching sound off.
    glide(this.crashBus.gain, this.enabled && snapshot.crashed ? 1 : 0, 0.05);
    if (!snapshot.active) return;

    if (this.voiceId !== snapshot.aircraftId) this.buildEngine(snapshot.aircraftId);
    const engine = this.engine;
    const voice = engine.voice;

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
      glide(p.b.frequency, hz * 2.01, 0.05);
      glide(p.sub.frequency, hz * 0.5, 0.05);
      glide(p.lfo.frequency, hz, 0.05);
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
    } else if (voice.kind === "rotor") {
      // Blades beat faster and harder the more collective is wound on, and
      // sharpen when the machine leans into forward flight.
      const load = snapshot.throttle;
      const beat = 7 + 3 * rpm + 3.5 * load;
      const forward = Math.min(1, snapshot.airspeedKt / 70);
      glide(p.chop.frequency, beat, 0.1);
      glide(p.thumpChop.frequency, beat, 0.1);
      glide(p.thump.frequency, 40 + 22 * rpm, 0.1);
      glide(p.slapFilter.frequency, 200 + 500 * load + 500 * forward, 0.1);
      glide(p.slapGain.gain, 0.3 + 0.5 * load, 0.1);
      glide(p.chopDepth.gain, 0.25 + 0.45 * load + 0.15 * forward, 0.1);
      glide(p.thumpGain.gain, 0.15 + 0.35 * load, 0.1);
      glide(p.whine.frequency, 1100 + 1500 * rpm, 0.2);
      glide(p.whine2.frequency, (1100 + 1500 * rpm) * 1.51, 0.2);
      glide(p.whineGain.gain, 0.03 + 0.06 * rpm * (0.5 + 0.5 * load), 0.2);
    } else if (voice.kind === "jet") {
      const [lo, hi] = voice.whineHz;
      glide(p.whine.frequency, lo + (hi - lo) * rpm, 0.1);
      glide(p.whine2.frequency, (lo + (hi - lo) * rpm) * 1.49, 0.1);
      glide(p.whineGain.gain, 0.06 + 0.04 * rpm);
      glide(p.roarFilter.frequency, 650 + 2800 * rpm * rpm, 0.1);
      glide(p.roarGain.gain, 0.45 + 0.55 * rpm * rpm);
      glide(p.rumbleGain.gain, 0.35 + 0.65 * rpm);
      if (p.burnGain) {
        const burn = snapshot.engineRunning ? Math.max(0, (snapshot.throttle - 0.85) / 0.15) : 0;
        glide(p.burnGain.gain, burn * 0.9, 0.12);
      }
    }

    // Wind: quadratic in airspeed, so it is a whisper on the taxiway and a
    // roar in a fast dive.
    const kt = snapshot.airspeedKt;
    // A glider has no engine to cover it, so the air is louder and brighter.
    const quiet = snapshot.glider ? 1.9 : 1;
    const windLevel = Math.min(1, (kt / 320) ** 2 * quiet) * 0.9;
    glide(this.wind.gain.gain, windLevel, 0.15);
    glide(this.wind.filter.frequency, 380 + kt * (snapshot.glider ? 9 : 6), 0.15);
    glide(this.skinHiss.gain.gain, snapshot.glider ? Math.min(1, (kt / 110) ** 2) * 0.32 : 0, 0.2);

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
    // swells with each gust; rain is a bright hiss on top.
    const windKt = snapshot.windKt ?? 0;
    glide(this.airMove.gain.gain, Math.min(1, windKt / 42) * 0.5 + Math.min(1, (snapshot.gust ?? 0) / 14) * 0.22, 0.3);
    glide(this.airMove.filter.frequency, 260 + windKt * 14, 0.3);
    glide(this.rainHiss.gain.gain, Math.min(1, snapshot.rain ?? 0) * 0.3, 0.4);

    // Wheels on the ground.
    const rolling = snapshot.onGround && !snapshot.onWater ? Math.min(1, kt / 60) : 0;
    glide(this.roll.gain.gain, rolling * 0.55, 0.06);
    glide(this.roll.filter.frequency, 90 + kt * 2.5, 0.1);

    // Stall warning: airborne, within ~8 % of the stall.
    const margin = snapshot.stallKt > 0 ? kt / snapshot.stallKt : 9;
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

    // Gear and flap motors run while either is moving.
    const gearMoving = this.lastGear !== null && Math.abs(snapshot.gearPosition - this.lastGear) > 1e-5;
    const flapsMoving = this.lastFlaps !== null && Math.abs(snapshot.flapPosition - this.lastFlaps) > 1e-4;
    this.lastGear = snapshot.gearPosition;
    this.lastFlaps = snapshot.flapPosition;
    this.motorHold = gearMoving || flapsMoving ? 0.12 : Math.max(0, this.motorHold - dt);
    glide(this.motorGain.gain, this.motorHold > 0 ? 0.05 : 0, 0.05);

    // Through the canopy the world loses its top end.
    glide(this.cabin.frequency, snapshot.cockpit ? 1300 : 18000, 0.12);
  }

  /**
   * Thunder: a sharp crack for a near strike, then a long low roll that dies
   * away. `strength` runs 0..1 from far to close.
   */
  thunder(strength = 0.5) {
    if (!this.context || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const roll = (from, to, peak, length, at, type = "lowpass") => {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      source.start(now + at, Math.random() * 1.5);
      source.stop(now + at + length + 0.1);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(from, now + at);
      filter.frequency.exponentialRampToValueAtTime(to, now + at + length);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(peak, now + at + 0.05 + (1 - strength) * 0.4);
      // Rolling thunder swells and ebbs rather than simply fading.
      for (let t = 0.4; t < length - 0.5; t += 0.5 + Math.random() * 0.6) {
        gain.gain.linearRampToValueAtTime(peak * (0.45 + Math.random() * 0.55) * (1 - t / length), now + at + t);
      }
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
      source.connect(filter).connect(gain).connect(this.cabin);
      source.onended = () => gain.disconnect();
    };
    if (strength > 0.55) roll(5200, 400, 0.9 * strength, 0.5, 0, "bandpass");
    roll(520, 50, 1.1 * (0.4 + strength * 0.6), 3 + strength * 3, 0.05);
  }

  /** Tyre chirp on a runway or field, a splash on water. */
  touchdown(impact) {
    if (!this.context || !this.enabled) return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const strength = Math.min(1, 0.35 + (impact.normalSpeed ?? 0) / 3);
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
    } else {
      filter.type = "bandpass";
      filter.Q.value = 6;
      filter.frequency.setValueAtTime(2600, now);
      filter.frequency.exponentialRampToValueAtTime(1500, now + 0.18);
      gain.gain.linearRampToValueAtTime(0.9 * strength, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    }
    source.connect(filter).connect(gain).connect(this.cabin);
    source.onended = () => gain.disconnect();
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
