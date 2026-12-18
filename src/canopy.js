/**
 * Rain on the glass: a small canvas laid over the view, drawn only while
 * flying from the cockpit in rain or cloud. Droplets bead up, slide and
 * streak back as airspeed rises, then run off. It is a picture on the glass
 * and changes nothing about the flight.
 */
const MAX_DROPS = 110;

export class CanopyDrops {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "canopy-drops";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.hidden = true;
    document.body.append(this.canvas);
    this.context = this.canvas.getContext("2d");
    this.drops = [];
    this.fade = 0;
    this.carry = 0;
    this.wipe = 0;
    this.wipeAngle = -1;
    this.width = 0;
    this.height = 0;
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    if (w !== this.width || h !== this.height) {
      this.width = this.canvas.width = w;
      this.height = this.canvas.height = h;
      this.scale = ratio;
    }
  }

  /**
   * @param {number} dt seconds
   * @param {number} wet 0..1 how wet the air is (rain, or inside cloud)
   * @param {number} speed 0..1 airspeed as a share of cruise
   * @param {boolean} show cockpit view only
   */
  update(dt, wet, speed, show, wiper = false) {
    const target = show ? wet : 0;
    this.fade += (target - this.fade) * Math.min(1, dt * 2);
    if (this.fade < 0.02 && !this.drops.length) {
      this.canvas.hidden = true;
      return;
    }
    this.canvas.hidden = false;
    this.resize();
    const ctx = this.context;
    ctx.clearRect(0, 0, this.width, this.height);

    // New beads: more in heavier rain.
    this.carry += dt * this.fade * (14 + 30 * this.fade);
    while (this.carry >= 1 && this.drops.length < MAX_DROPS) {
      this.carry -= 1;
      this.drops.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.85,
        r: (2 + Math.random() * (4 + 5 * this.fade)) * this.scale,
        life: 1,
        slide: Math.random() < 0.4,
      });
    }
    this.carry = Math.min(this.carry, 1);

    const streak = 14 + speed * 90;

    // Wiper: in heavy rain a blade sweeps an arc from the bottom of the glass and clears what it passes.
    let blade = null;
    if (wiper && this.fade > 0.6) {
      this.wipe += dt * 3.2;
      const sweep = Math.sin(this.wipe);
      const angle = sweep * 1.0;
      const px = this.width * 0.5;
      const py = this.height * 1.08;
      const reach = this.height * 1.0;
      const lo = Math.min(this.wipeAngle, angle);
      const hi = Math.max(this.wipeAngle, angle);
      if (this.wipeAngle > -1.01) {
        for (let i = this.drops.length - 1; i >= 0; i -= 1) {
          const d = this.drops[i];
          const dx = d.x - px;
          const dy = py - d.y;
          const theta = Math.atan2(dx, dy);
          if (theta >= lo - 0.04 && theta <= hi + 0.04 && Math.hypot(dx, dy) < reach) this.drops.splice(i, 1);
        }
      }
      this.wipeAngle = angle;
      blade = { px, py, reach, angle };
    } else {
      this.wipeAngle = -2;
    }
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const d = this.drops[i];
      // Airflow drags a bead up and across the glass; some run down first.
      d.x += (d.slide ? -8 : 18) * speed * dt * this.scale * (d.r / 4);
      d.y += (d.slide ? 10 : -30) * (0.3 + speed) * dt * this.scale * (d.r / 4);
      d.life -= dt * (0.18 + 0.22 * speed) * (this.fade > 0.05 ? 1 : 3);
      if (d.life <= 0 || d.x < -20 || d.x > this.width + 20 || d.y < -20 || d.y > this.height + 20) {
        this.drops.splice(i, 1);
        continue;
      }
      const a = Math.min(1, d.life * 2) * 0.55;
      const tail = streak * speed * d.r * 0.25;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 1.15 + tail * 0.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(210, 225, 240, ${(a * 0.22).toFixed(3)})`;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(235, 245, 255, ${(a * 0.7).toFixed(3)})`;
      ctx.stroke();
      if (tail > 1) {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - tail * 0.5 * (d.slide ? -0.3 : 1), d.y + tail * (d.slide ? -0.4 : 0.9));
        ctx.strokeStyle = `rgba(235, 245, 255, ${(a * 0.35).toFixed(3)})`;
        ctx.stroke();
      }
    }
    if (blade) {
      ctx.beginPath();
      ctx.moveTo(blade.px, blade.py);
      ctx.lineTo(blade.px + Math.sin(blade.angle) * blade.reach, blade.py - Math.cos(blade.angle) * blade.reach);
      ctx.lineWidth = 5 * this.scale;
      ctx.strokeStyle = "rgba(12, 12, 14, 0.6)";
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
}
