/**
 * Things an aircraft can fly into: building footprints, bridge towers and the
 * crowns of the landmark towers.
 *
 * Each solid is an upright prism: a footprint (an oriented rectangle or a
 * polygon), a base and a top in world height. They sit in a coarse grid of
 * 200 m cells, so asking "is this point inside anything?" touches a handful of
 * candidates however big the loaded city is. Solids belong to a group (a
 * building tile, a bridge, ...), so a group can be swapped out as tiles stream
 * in and out without disturbing the rest.
 *
 * Everything is in world units (ten metres), the same frame as the terrain.
 */

const CELL = 20;

const cellKey = (cx, cz) => `${cx},${cz}`;

export class Solids {
  constructor() {
    this.cells = new Map();
    this.groups = new Map();
  }

  clear() {
    this.cells.clear();
    this.groups.clear();
  }

  /** Drops every solid of a group. */
  removeGroup(name) {
    const list = this.groups.get(name);
    if (!list) return;
    for (const solid of list) {
      for (const key of solid.cells) {
        const cell = this.cells.get(key);
        if (!cell) continue;
        cell.delete(solid);
        if (!cell.size) this.cells.delete(key);
      }
    }
    this.groups.delete(name);
  }

  /** Corners are [x, z] pairs; `shrink` pulls the footprint in a little, `lower` the top down. */
  addPolygon(group, corners, base, top, { shrink = 0, lower = 0 } = {}) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of corners) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      cx += x / corners.length;
      cz += z / corners.length;
    }
    let polygon = corners;
    if (shrink > 0) {
      polygon = corners.map(([x, z]) => {
        const d = Math.hypot(x - cx, z - cz) || 1;
        const k = Math.max(0, d - shrink) / d;
        return [cx + (x - cx) * k, cz + (z - cz) * k];
      });
    }
    this.insert(group, { polygon, minX, maxX, minZ, maxZ, base, top: top - lower, cells: [] });
  }

  /** An oriented box: centre, half sizes and a yaw about the vertical (turning x toward -z). */
  addBox(group, { x, z, yaw = 0, hw, hd, base, top }) {
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const corners = [
      [x - rx * hw - fx * hd, z - rz * hw - fz * hd],
      [x + rx * hw - fx * hd, z + rz * hw - fz * hd],
      [x + rx * hw + fx * hd, z + rz * hw + fz * hd],
      [x - rx * hw + fx * hd, z - rz * hw + fz * hd],
    ];
    this.addPolygon(group, corners, base, top);
  }

  insert(group, solid) {
    const x0 = Math.floor(solid.minX / CELL);
    const x1 = Math.floor(solid.maxX / CELL);
    const z0 = Math.floor(solid.minZ / CELL);
    const z1 = Math.floor(solid.maxZ / CELL);
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        const key = cellKey(cx, cz);
        let cell = this.cells.get(key);
        if (!cell) this.cells.set(key, (cell = new Set()));
        cell.add(solid);
        solid.cells.push(key);
      }
    }
    let list = this.groups.get(group);
    if (!list) this.groups.set(group, (list = []));
    list.push(solid);
  }

  /**
   * The top of the tallest solid whose footprint holds (x, z) and which the
   * height `y` is inside or level with the top of, or null when there is none.
   * Heights below a solid's base do not count: a bridge's tower cross-bars
   * are only there between their own heights.
   */
  topAt(x, z, y) {
    const cell = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!cell) return null;
    let best = null;
    for (const solid of cell) {
      if (x < solid.minX || x > solid.maxX || z < solid.minZ || z > solid.maxZ) continue;
      if (y > solid.top + 0.05 || y < solid.base) continue;
      if (best !== null && solid.top <= best) continue;
      if (inside(solid.polygon, x, z)) best = solid.top;
    }
    return best;
  }
}

/** Even-odd test of a point against a polygon. */
function inside(polygon, x, z) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}
