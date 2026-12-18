/**
 * "Copy performance report": a block of plain text a player can paste into a
 * message so real-device numbers can be gathered without any telemetry.
 *
 * Nothing here is sent anywhere. The text is built in the page, put on the
 * clipboard when the browser allows it, and otherwise shown in a dialog for a
 * manual copy. It holds the build, the graphics setting, the screen and GPU
 * the browser reports, what was loaded, and how the last 30 seconds of flying
 * went. It does not hold a name, an account, a location or an IP address.
 */

/** Frame times of the last `seconds` of flying, oldest first. */
export class FrameLog {
  constructor(seconds = 30) {
    this.seconds = seconds;
    this.times = [];
    this.total = 0;
  }

  /** @param {number} dt Seconds since the previous frame while flying. */
  push(dt) {
    if (!(dt > 0)) return;
    this.times.push(dt);
    this.total += dt;
    let drop = 0;
    while (this.total > this.seconds && drop < this.times.length - 1) this.total -= this.times[drop++];
    if (drop) this.times.splice(0, drop);
  }

  clear() {
    this.times = [];
    this.total = 0;
  }

  /** Average and slow-end numbers for the window, or null before any flying. */
  summary() {
    const n = this.times.length;
    if (!n || this.total <= 0) return null;
    const sorted = [...this.times].sort((a, b) => a - b);
    const at = (p) => sorted[Math.min(n - 1, Math.floor(p * n))];
    const slow = sorted.filter((dt) => dt > 1 / 30).length;
    return {
      seconds: this.total,
      frames: n,
      avgFps: n / this.total,
      avgMs: (this.total / n) * 1000,
      p5Fps: 1 / at(0.95),
      p95Ms: at(0.95) * 1000,
      worstMs: sorted[n - 1] * 1000,
      slow,
    };
  }
}

/** What the browser says the graphics card is. Some browsers hide it. */
export function gpuName(renderer) {
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return String(name || "hidden by the browser");
  } catch {
    return "unavailable";
  }
}

const f = (value, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits) : "n/a");

/**
 * @param {object} input
 * @param {object} input.world   FlightWorld (renderer, qualityLevel, lightId, weather).
 * @param {object} input.quality QualityManager.
 * @param {FrameLog} input.frames
 * @param {string} input.build
 * @param {string} input.area
 * @param {string} input.aircraft
 */
export function buildReport({ world, quality, frames, build, area, aircraft }) {
  const renderer = world.renderer;
  const canvas = renderer.domElement;
  const info = renderer.info;
  const s = frames.summary();
  const choice = quality.mode === "auto" ? `Auto (currently ${quality.auto})` : quality.mode;
  const lines = [
    "Horizon performance report",
    `Build: ${build}`,
    `Graphics: ${choice}, drawing at ${world.qualityLevel}`,
    quality.mode === "auto"
      ? `Auto: started at ${quality.history[0]?.from ?? quality.auto}, ${quality.history.length ? `stepped down ${quality.history.map((h) => `${h.from} to ${h.to} after ${h.atSeconds} s of flying`).join("; ")}` : "no step-downs this visit"}`
      : "Auto: off (level chosen by the player)",
    `Screen: ${window.innerWidth}x${window.innerHeight} CSS px, devicePixelRatio ${f(window.devicePixelRatio, 2)}, canvas ${canvas.width}x${canvas.height} (render ratio ${f(renderer.getPixelRatio(), 2)})`,
    `GPU: ${gpuName(renderer)}`,
    `Browser: ${navigator.userAgent}`,
    `Device: ${navigator.hardwareConcurrency ?? "?"} threads, ${navigator.deviceMemory ? `${navigator.deviceMemory} GB memory hint` : "memory hint unavailable"}, ${window.matchMedia?.("(pointer: coarse)").matches ? "touch" : "mouse"}`,
    `Scene: ${area}, ${aircraft}, ${world.lightId} light, ${world.weather?.id ?? "clear"} weather`,
    s
      ? `Last ${Math.round(s.seconds)} s of flying: avg ${f(s.avgFps)} fps (${f(s.avgMs)} ms), slowest 5% ${f(s.p5Fps)} fps (${f(s.p95Ms)} ms), worst ${f(s.worstMs, 0)} ms, ${s.slow} of ${s.frames} frames over 33 ms`
      : "Last 30 s of flying: no flying yet, so no frame times",
    `Renderer: ${info.render.calls} draw calls, ${Math.round(info.render.triangles / 1000)}k triangles, ${info.memory.geometries} geometries, ${info.memory.textures} textures`,
    "Made in this page and copied by you; nothing was sent anywhere.",
  ];
  return lines.join("\n");
}

/** Puts text on the clipboard. Resolves false when the browser will not allow it. */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the older route.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    Object.assign(area.style, { position: "fixed", opacity: "0", top: "0", left: "0" });
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
