/**
 * Spoken callouts and radio chatter, through the browser's own speech
 * synthesis. Nothing is downloaded and nothing leaves the device (the voice is
 * whatever the operating system provides). If speech is unavailable the
 * callouts fall back to a short chime and the radio stays silent.
 *
 * Speech cannot be routed through Web Audio, so the "radio" is the squelch
 * click either side of a transmission and a bed of static under it, with the
 * voice a little faster and lower than the callouts.
 */

const CALLOUT_GAP = 7; // seconds before the same callout can repeat
const FT_PER_M = 3.28084;

const speechAvailable = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";

/** The runway end that points most nearly into the wind. */
function bestEnd(airport, windFrom, windKt) {
  const ends = airport.ends ?? [];
  if (!ends.length) return airport.runway ?? null;
  if (!(windKt >= 3)) return airport.runway ?? ends[0].ident;
  let best = ends[0];
  let bestDiff = 999;
  for (const end of ends) {
    const heading = ((end.heading * 180) / Math.PI + 360) % 360;
    const diff = Math.abs(((heading - windFrom + 540) % 360) - 180);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = end;
    }
  }
  return best.ident;
}

const spoken = (text) => text.replace(/\b(\d)(\d)([LRC])\b/g, "$1 $2 $3").replace(/\b0?(\d)([LRC])\b/g, "$1 $2");
const digits = (n, width = 3) => String(Math.round(n)).padStart(width, "0").split("").join(" ");

export class VoiceCues {
  constructor(sound) {
    this.sound = sound;
    this.last = new Map();
    this.reset();
    this.speaking = null;
    this.voice = null;
    if (speechAvailable()) {
      const pick = () => {
        const voices = window.speechSynthesis.getVoices();
        this.voice = voices.find((v) => /^en[-_](US|GB)/i.test(v.lang) && v.localService) ?? voices.find((v) => /^en/i.test(v.lang)) ?? null;
      };
      pick();
      window.speechSynthesis.addEventListener?.("voiceschanged", pick);
    }
  }

  /** A fresh flight: the radio calls and the "minimums" latch start over. */
  reset() {
    this.departed = false;
    this.approached = false;
    this.belowMinimums = false;
    this.wasGround = true;
    this.cancel();
  }

  cancel() {
    if (speechAvailable()) window.speechSynthesis.cancel();
    this.speaking = null;
    this.sound.radioOn = false;
  }

  /** Says `text`. Radio lines never interrupt a callout, and a callout cuts a radio line off. */
  say(text, { radio = false } = {}) {
    const sound = this.sound;
    if (!sound.enabled || !sound.context) return false;
    if (!speechAvailable()) return false;
    if (this.speaking === "callout" && radio) return false;
    if (this.speaking === "radio" && !radio) this.cancel();
    if (this.speaking) return false;
    const utterance = new window.SpeechSynthesisUtterance(text);
    if (this.voice) utterance.voice = this.voice;
    utterance.lang = this.voice?.lang ?? "en-US";
    utterance.volume = Math.min(1, (radio ? sound.mix.radio * 0.8 : sound.mix.voice) * sound.mix.master);
    utterance.rate = radio ? 1.12 : 1.0;
    utterance.pitch = radio ? 0.85 : 1;
    if (utterance.volume <= 0.01) return false;
    this.speaking = radio ? "radio" : "callout";
    if (radio) {
      sound.squelch();
      sound.radioOn = true;
    }
    const done = () => {
      if (this.speaking !== (radio ? "radio" : "callout")) return;
      this.speaking = null;
      if (radio) {
        sound.radioOn = false;
        sound.squelch();
      }
    };
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
    return true;
  }

  callout(name, text, now) {
    if (now - (this.last.get(name) ?? -99) < CALLOUT_GAP) return;
    this.last.set(name, now);
    // With no speech available a short descending chime stands in.
    if (!this.say(text)) {
      if (!speechAvailable()) this.sound.chime([784, 587], 0.16, 0.07);
    }
  }

  /**
   * Per frame. `s`: time, active, lesson (a lesson or mission is running), free
   * (Free flight), airborne, aglFt, sinkFpm, speedKt, stallMargin, bankDeg,
   * gearDown, retractable, glider, helicopter, wind {from, kt}, airport {name,
   * distanceM, ends, runway}.
   */
  update(dt, s) {
    const sound = this.sound;
    if (!s.active || !sound.enabled) {
      if (this.speaking) this.cancel();
      return;
    }
    const now = s.time;
    const callouts = sound.options.callouts === "on" || (sound.options.callouts === "lessons" && s.lesson);
    if (callouts && s.airborne) {
      const sink = s.sinkFpm;
      if (s.aglFt < 400 && sink > 1500) this.callout("pull", "Pull up", now);
      else if (s.aglFt < 1000 && sink > 1000 && !s.glider) this.callout("sink", "Sink rate", now);
      if (s.stallMargin < 1.08 && s.speedKt > 5) this.callout("stall", "Stall", now);
      if (Math.abs(s.bankDeg) > 45 && !s.helicopter) this.callout("bank", "Bank angle", now);
      if (s.retractable && !s.gearDown && s.aglFt < 800 && sink > 200 && s.airport && s.airport.distanceM < 8000) this.callout("gear", "Gear", now);
      // Minimums: once, as you sink through 200 ft on an approach; re-armed above 400.
      if (s.aglFt < 200 && sink > 200 && s.airport && s.airport.distanceM < 6000 && !this.belowMinimums) {
        this.belowMinimums = true;
        this.callout("minimums", "Minimums", now);
      } else if (s.aglFt > 400) {
        this.belowMinimums = false;
      }
    }

    const radio = sound.options.radio === "on" || (sound.options.radio === "free" && s.free);
    if (radio && s.airport) {
      const { airport, wind } = s;
      const windText = wind.kt >= 2 ? `wind ${digits(wind.from)} at ${Math.round(wind.kt)}` : "wind calm";
      const rolling = !s.airborne && s.speedKt > 25;
      if (!this.departed && rolling && airport.distanceM < 2500) {
        this.departed = true;
        const runway = airport.runway;
        this.say(`${airport.name} tower. ${windText}. Runway ${spoken(String(runway))}, cleared for takeoff.`, { radio: true });
      }
      if (!this.approached && s.airborne && s.aglFt < 3500 && s.aglFt > 300 && s.sinkFpm > 100
        && airport.distanceM > 2500 && airport.distanceM < 9000) {
        this.approached = true;
        const runway = bestEnd(airport, wind.from, wind.kt);
        this.say(`${airport.name} information. ${windText}. Landing runway ${spoken(String(runway))}. Report final.`, { radio: true });
      }
    }
    this.wasGround = !s.airborne;
  }
}

export { FT_PER_M };
