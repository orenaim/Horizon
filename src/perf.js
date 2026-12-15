
/**
 * Developer performance overlay, shown only when the page is opened with
 * `?perf=1`. It reads what the renderer already counts, so it costs a few
 * microseconds a frame, and nothing at all when the flag is absent.
 *
 * Shows frames per second, frame time (and its 1 % worst), draw calls,
 * triangles, texture memory, and a log of the worst frames with where the
 * aircraft was. `window.horizonPerf` exposes the same numbers to scripts.
 */
export function perfRequested() {
  try {
    return new URLSearchParams(window.location.search).get("perf") === "1";
  } catch {
    return false;
  }
}

const WINDOW = 240;

export class PerfOverlay {
  constructor(world) {
    this.world = world;
    this.frames = [];
    this.worst = [];
    this.texturesMb = 0;
    this.textureAt = 0;
    this.element = document.createElement("pre");
    this.element.setAttribute("aria-hidden", "true");
    Object.assign(this.element.style, {
      position: "fixed",
      right: "0.5rem",
      top: "0.5rem",
      zIndex: "9999",
      margin: "0",
      padding: "0.5rem 0.65rem",
      font: "11px/1.35 ui-monospace, Menlo, monospace",
      color: "#d8f5d0",
      background: "rgba(8, 14, 18, 0.82)",
      pointerEvents: "none",
      whiteSpace: "pre",
    });
    document.body.append(this.element);
    window.horizonPerf = this;
    this.shown = 0;
  }

  /** A small button under the readout, for the performance report. */
  addButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    Object.assign(button.style, {
      position: "fixed",
      right: "0.5rem",
      top: "0.5rem",
      zIndex: "10000",
      font: "11px ui-monospace, Menlo, monospace",
      color: "#d8f5d0",
      background: "rgba(8, 14, 18, 0.9)",
      border: "1px solid rgba(216, 245, 208, 0.4)",
      padding: "0.2rem 0.5rem",
      cursor: "pointer",
    });
    this.button = button;
    button.addEventListener("click", onClick);
    document.body.append(button);
    this.placeButton();
  }

  /** Sits just under the readout, whatever height that is. */
  placeButton() {
    if (this.button) this.button.style.top = `${this.element.offsetHeight + 12}px`;
  }

  /** Call once per frame, after rendering, with the time spent in the frame's own work (ms). */
  frame(cpuMs) {
    const info = this.world.renderer.info;
    // The gap between frames, uncapped, is what the player feels.
    const stamp = performance.now();
    const ms = this.last ? stamp - this.last : 16.7;
    this.last = stamp;
    this.cpu = this.cpu === undefined ? cpuMs : this.cpu * 0.9 + cpuMs * 0.1;
    this.frames.push(ms);
    if (this.frames.length > WINDOW) this.frames.shift();
    this.calls = info.render.calls;
    this.triangles = info.render.triangles;
    if (this.world.running && !this.world.paused && ms > 33) {
      const p = this.world.state.position;
      this.worst.push({ ms: Math.round(ms), x: Math.round(p.x), y: Math.round(p.y * 10), z: Math.round(p.z), calls: this.calls });
      this.worst.sort((a, b) => b.ms - a.ms);
      this.worst.length = Math.min(this.worst.length, 5);
    }
    const now = performance.now();
    if (now - this.shown < 500) return;
    this.shown = now;
    if (now - this.textureAt > 3000) {
      this.textureAt = now;
      this.texturesMb = this.measureTextures();
    }
    const stats = this.stats();
    this.element.textContent = [
      `${stats.fps.toFixed(0)} fps   ${stats.mean.toFixed(1)} ms   p99 ${stats.p99.toFixed(1)} ms   cpu ${this.cpu.toFixed(1)} ms`,
      `calls ${this.calls}   tris ${(this.triangles / 1000).toFixed(0)}k`,
      `geo ${info.memory.geometries}   tex ${info.memory.textures} (~${this.texturesMb.toFixed(0)} MB)`,
      `quality ${this.world.qualityLevel ?? "-"}   dpr ${this.world.renderer.getPixelRatio().toFixed(2)}`,
      ...this.worst.map((w) => `slow ${w.ms} ms @ ${w.x},${w.y},${w.z} (${w.calls})`),
    ].join("\n");
    this.placeButton();
  }

  stats() {
    const sorted = [...this.frames].sort((a, b) => a - b);
    const mean = sorted.reduce((sum, v) => sum + v, 0) / Math.max(1, sorted.length);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] ?? 0;
    return { cpu: this.cpu, mean, median, p99, fps: 1000 / Math.max(mean, 0.001), medianFps: 1000 / Math.max(median, 0.001), calls: this.calls, triangles: this.triangles };
  }

  reset() {
    this.frames.length = 0;
    this.worst.length = 0;
  }

  /** Rough texture memory: every distinct texture in the scene at four bytes a texel, a third more for mips. */
  measureTextures() {
    const seen = new Set();
    let bytes = 0;
    const add = (texture) => {
      if (!texture || seen.has(texture.uuid)) return;
      seen.add(texture.uuid);
      const image = texture.image;
      const width = image?.width ?? image?.videoWidth ?? 0;
      const height = image?.height ?? 0;
      bytes += width * height * 4 * (texture.generateMipmaps ? 1.33 : 1);
    };
    this.world.scene.traverse((node) => {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (!material) continue;
        for (const key of Object.keys(material)) {
          const value = material[key];
          if (value && value.isTexture) add(value);
        }
        if (material.uniforms) for (const key of Object.keys(material.uniforms)) {
          const value = material.uniforms[key]?.value;
          if (value && value.isTexture) add(value);
        }
      }
    });
    return bytes / 1048576;
  }
}

