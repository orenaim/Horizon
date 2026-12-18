// A conformal head-up display for the F-35's cockpit view: pitch ladder and
// horizon, flight path marker, speed, altitude and heading, drawn in green on a
// transparent canvas over the 3D view. Real sim values only. It is a 2D overlay
// redrawn about 30 times a second, only in that cockpit view.

import * as THREE from "three";

const GREEN = "#8dffb0";
const rad = (deg) => (deg * Math.PI) / 180;

export class HeadUpDisplay {
  constructor(after) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "hud-overlay";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;display:none";
    after.insertAdjacentElement("afterend", this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.shown = false;
    this.since = 1;
    this.point = new THREE.Vector3();
    this.width = 0;
    this.height = 0;
  }

  show(on) {
    if (on === this.shown) return;
    this.shown = on;
    this.canvas.style.display = on ? "block" : "none";
    if (!on) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  resize() {
    const w = Math.max(1, Math.round(this.canvas.clientWidth));
    const h = Math.max(1, Math.round(this.canvas.clientHeight));
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /**
   * @param {number} dt
   * @param {object} d FlightData
   * @param {THREE.Camera} camera
   * @param {THREE.Object3D} plane
   * @param {number} gammaDeg flight path angle, degrees (up positive)
   */
  update(dt, d, camera, plane, gammaDeg) {
    this.since += dt;
    if (this.since < 1 / 30) return;
    this.since = 0;
    this.resize();
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.clearRect(0, 0, W, H);

    // Where the aircraft's nose points on screen: the HUD is fixed to the airframe.
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const p = this.point.set(0, 0, -10).applyMatrix4(plane.matrixWorld).project(camera);
    if (p.z > 1 || Math.abs(p.x) > 1.4 || Math.abs(p.y) > 1.4) return;
    const cx = (p.x * 0.5 + 0.5) * W;
    const cy = (-p.y * 0.5 + 0.5) * H;
    const ppd = (H / 2 / Math.tan(rad(camera.fov / 2))) * (Math.PI / 180);
    const dim = 1 - 0.55 * d.night;
    ctx.globalAlpha = dim;
    ctx.strokeStyle = GREEN;
    ctx.fillStyle = GREEN;
    ctx.lineWidth = Math.max(1.5, H / 420);
    ctx.shadowColor = GREEN;
    ctx.shadowBlur = 4;
    const unit = H / 36;
    ctx.font = `600 ${Math.round(unit * 0.95)}px "Barlow Condensed", sans-serif`;
    ctx.textBaseline = "middle";

    // Pitch ladder and horizon, rolled with the aircraft.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad(-d.rollDeg));
    const half = unit * 3.4;
    for (let a = -30; a <= 40; a += 5) {
      const y = -(a - d.pitchDeg) * ppd;
      // Keep the ladder in the middle of the glass, clear of the heading tape and the panel.
      if (y < -H * 0.3 || y > H * 0.2) continue;
      ctx.beginPath();
      if (a === 0) {
        ctx.moveTo(-half * 2.4, y);
        ctx.lineTo(-half * 0.6, y);
        ctx.moveTo(half * 0.6, y);
        ctx.lineTo(half * 2.4, y);
      } else if (a % 10 === 0) {
        const dir = a > 0 ? 1 : -1;
        ctx.moveTo(-half, y + dir * unit * 0.5);
        ctx.lineTo(-half * 0.45, y);
        ctx.lineTo(-half * 0.2, y);
        ctx.moveTo(half, y + dir * unit * 0.5);
        ctx.lineTo(half * 0.45, y);
        ctx.lineTo(half * 0.2, y);
        ctx.fillText(String(Math.abs(a)), half * 1.12, y);
        ctx.textAlign = "right";
        ctx.fillText(String(Math.abs(a)), -half * 1.12, y);
        ctx.textAlign = "left";
      }
      ctx.stroke();
    }
    ctx.restore();

    // Boresight cross and flight path marker.
    ctx.beginPath();
    ctx.moveTo(cx - unit * 0.5, cy);
    ctx.lineTo(cx + unit * 0.5, cy);
    ctx.moveTo(cx, cy - unit * 0.5);
    ctx.lineTo(cx, cy + unit * 0.5);
    ctx.stroke();
    const fy = cy - (gammaDeg - d.pitchDeg) * ppd;
    ctx.beginPath();
    ctx.arc(cx, fy, unit * 0.6, 0, Math.PI * 2);
    ctx.moveTo(cx - unit * 0.6, fy);
    ctx.lineTo(cx - unit * 1.5, fy);
    ctx.moveTo(cx + unit * 0.6, fy);
    ctx.lineTo(cx + unit * 1.5, fy);
    ctx.moveTo(cx, fy - unit * 0.6);
    ctx.lineTo(cx, fy - unit * 1.2);
    ctx.stroke();

    // Speed, altitude, heading, vertical speed.
    const left = cx - W * 0.22;
    const right = cx + W * 0.22;
    const box = (x, y, w, h) => ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(unit * 1.15)}px "Barlow Condensed", sans-serif`;
    box(left, cy, unit * 4.4, unit * 1.9);
    ctx.fillText(String(Math.max(0, Math.round(d.speedKt))), left, cy);
    box(right, cy, unit * 5.4, unit * 1.9);
    ctx.fillText(String(Math.round(d.altFt)), right, cy);
    ctx.font = `600 ${Math.round(unit * 0.8)}px "Barlow Condensed", sans-serif`;
    ctx.fillText("KT", left, cy - unit * 1.6);
    ctx.fillText("FT", right, cy - unit * 1.6);
    const vs = Math.round(d.vsiFpm / 50) * 50;
    ctx.fillText(`VS ${vs >= 0 ? "+" : ""}${vs}`, right, cy + unit * 1.7);

    const top = cy - H * 0.36;
    const heading = d.headingDeg;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - W * 0.12, top - unit * 1.2, W * 0.24, unit * 3);
    ctx.clip();
    const per = W * 0.24 / 40;
    for (let deg = Math.floor((heading - 22) / 5) * 5; deg <= heading + 22; deg += 5) {
      const x = cx + (deg - heading) * per;
      const norm = ((deg % 360) + 360) % 360;
      ctx.beginPath();
      ctx.moveTo(x, top + unit * 0.6);
      ctx.lineTo(x, top + unit * (norm % 10 === 0 ? 0 : 0.3));
      ctx.stroke();
      if (norm % 10 === 0) ctx.fillText(String(norm / 10).padStart(2, "0"), x, top + unit * 1.3);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(cx, top + unit * 0.8);
    ctx.lineTo(cx - unit * 0.3, top + unit * 1.5);
    ctx.lineTo(cx + unit * 0.3, top + unit * 1.5);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }
}
