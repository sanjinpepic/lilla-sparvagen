// stations
import { parts, LANE, toWorld, LAND_TOP, WATER_Y } from "./geo.js";
import * as THREE from "three";
import { WEST, S, N, E, idx, AIRCRAFT, AIR_DEST, garageStreet, bitsAt, isStreetJunction } from "./world.js";

/** How a station's platform lies on its tile: { m (track bits), vertical, corner (a rotation, or
 * null), crossing }. A stop on a street crossing keeps the cross street open whatever the track does
 * there; a bend gets the curved platform only where the track just bends (no branch or crossing). */
export function platformLayout(st, s) {
  const i = idx(s.x, s.y);
  const m = bitsAt(st, i, s.high ? 2 : s.under ? 1 : 0) & 15;
  const vertical = !!((m & N && m & S) || ((m & (N | S)) && !(m & (E | WEST))));
  const crossing = !s.high && !s.under && st.zone[i] === ZONE.STREET && isStreetJunction(st, i);
  const pairs = [[WEST, S, 0], [N, WEST, -Math.PI / 2], [E, N, -Math.PI], [S, E, Math.PI / 2]];
  const bend = !s.under && !crossing && [N, S, E, WEST].filter((b) => m & b).length === 2;
  const corner = bend ? pairs.find(([a, b]) => m & a && m & b)?.[2] ?? null : null;
  return { m, vertical, corner, crossing };
}
import { W, ZONE, CITY, CITIES } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createStations(ctx) {
  // ---------------------------------------------------------------- stations
  let stationGroup = null;
  const kioskGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(0.42, 0.26, 0.3), "#d8e4ea", { y: 0.13 });
    p.add(new THREE.BoxGeometry(0.44, 0.04, 0.34), "#4b5560", { y: 0.28 });
    p.add(new THREE.BoxGeometry(0.16, 0.2, 0.01), "#2a3a46", { y: 0.11, z: 0.155 });
    p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6), "#4b5560", { x: 0.3, y: 0.425 });
    p.add(new THREE.CylinderGeometry(0.12, 0.12, 0.025, 20), "#1f5fae", { x: 0.3, y: 0.92, rx: Math.PI / 2 });
    for (const zz of [0.014, -0.014]) {
      p.add(new THREE.BoxGeometry(0.13, 0.03, 0.006), "#ffffff", { x: 0.3, y: 0.965, z: zz });
      p.add(new THREE.BoxGeometry(0.03, 0.13, 0.006), "#ffffff", { x: 0.3, y: 0.915, z: zz });
    }
    return p.merge();
  })();
  const portalGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(0.27, 0.25, 0.05), "#4b5560", { y: 0.125 });
    p.add(new THREE.BoxGeometry(0.19, 0.19, 0.052), "#1b232b", { y: 0.1 });
    p.add(new THREE.BoxGeometry(0.19, 0.014, 0.054), "#ffe7a8", { y: 0.212 });
    p.add(new THREE.BoxGeometry(0.012, 0.012, 0.13), "#4b5560", { y: 0.34, z: 0.07 }); // the bracket
    p.add(new THREE.CylinderGeometry(0.06, 0.06, 0.014, 20), "#1f5fae", { y: 0.34, z: 0.13, rz: Math.PI / 2 });
    for (const xx of [0.008, -0.008]) {
      p.add(new THREE.BoxGeometry(0.004, 0.022, 0.07), "#ffffff", { x: xx, y: 0.36, z: 0.13 });
      p.add(new THREE.BoxGeometry(0.004, 0.07, 0.022), "#ffffff", { x: xx, y: 0.335, z: 0.13 });
    }
    return p.merge();
  })();
  // the plain stop's shelter in the style of its day: a timber canopy with a gable in 1904, a
  // concrete slab on stout posts in the fifties and sixties, steel and glass from the nineties on
  const eraOf = () => (ctx.st?.mode === "career" ? ctx.st.era ?? 1 : ctx.st?.look ?? 4);
  const SHELTER = [null, "wood", "concrete", "concrete", "glass"];
  const platformGeos = {};
  const platformGeoFor = (style) => platformGeos[style] ??= (() => {
    const p = parts();
    for (const side of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.96, 0.1, 0.14), style === "wood" ? "#cdbfa8" : "#e9e4da", { y: 0.05, z: side * 0.43 });
      p.add(new THREE.BoxGeometry(0.96, 0.012, 0.025), style === "wood" ? "#f4f1ea" : "#f2c24a", { y: 0.105, z: side * 0.37 });
      if (style === "wood") {
        for (const x of [-0.3, 0.3]) p.add(new THREE.BoxGeometry(0.026, 0.32, 0.026), "#6b4a2e", { x, y: 0.26, z: side * 0.46 });
        for (const x of [-0.3, 0.3]) p.add(new THREE.BoxGeometry(0.1, 0.018, 0.018), "#6b4a2e", { x: x + 0.04, y: 0.38, z: side * 0.46, rz: 0.7 }); // the knee braces
        for (const t of [-1, 1]) p.add(new THREE.BoxGeometry(0.8, 0.02, 0.12), "#2f5a3e", { y: 0.44, z: side * 0.44 + t * 0.05, rx: -t * 0.35 }); // a green gabled roof
        p.add(new THREE.BoxGeometry(0.8, 0.03, 0.012), "#f4f1ea", { y: 0.41, z: side * 0.44 - side * 0.1 }); // fretwork trim along the eave
        p.add(new THREE.BoxGeometry(0.2, 0.02, 0.05), "#8a6a4a", { y: 0.15, z: side * 0.46 }); // a bench
      } else if (style === "concrete") {
        for (const x of [-0.3, 0.3]) p.add(new THREE.BoxGeometry(0.05, 0.32, 0.05), "#a9a59c", { x, y: 0.26, z: side * 0.46 });
        p.add(new THREE.BoxGeometry(0.82, 0.05, 0.2), "#b8b3a8", { y: 0.44, z: side * 0.44 });
        p.add(new THREE.BoxGeometry(0.4, 0.16, 0.02), "#9c968b", { y: 0.2, z: side * 0.52 }); // a windbreak wall
        p.add(new THREE.BoxGeometry(0.2, 0.025, 0.05), "#c96a3a", { y: 0.15, z: side * 0.48 }); // an orange plastic bench
      } else {
        for (const x of [-0.3, 0.3]) p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5), "#4b5560", { x, y: 0.26, z: side * 0.46 });
        p.add(new THREE.BoxGeometry(0.78, 0.025, 0.17), "#e7ecef", { y: 0.43, z: side * 0.44 });
        p.add(new THREE.BoxGeometry(0.5, 0.24, 0.008), "#cfe1ec", { y: 0.24, z: side * 0.52 }); // the glass back
        p.add(new THREE.BoxGeometry(0.06, 0.18, 0.02), "#2a2f33", { x: 0.33, y: 0.2, z: side * 0.5 }); // a departures screen
        p.add(new THREE.BoxGeometry(0.2, 0.02, 0.05), "#8a6a4a", { y: 0.15, z: side * 0.48 });
      }
    }
    p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), style === "wood" ? "#2a2f33" : "#4b5560", { x: 0.44, y: 0.37, z: 0.47 });
    if (style === "wood") p.add(new THREE.CylinderGeometry(0.06, 0.06, 0.016, 16), "#f4f1ea", { x: 0.44, y: 0.62, z: 0.47, rz: Math.PI / 2 }); // an enamel disc
    else p.add(new THREE.BoxGeometry(0.02, 0.09, 0.16), "#1f5fae", { x: 0.44, y: 0.62, z: 0.47 });
    return p.merge();
  })();
  // a stop on a street crossing: the cross street runs through, so just painted waiting areas level
  // with the road (a yellow edge line, a cross-hatch) and a stop sign on the corner, nothing in the way
  const crossingPlatformGeo = (() => {
    const p = parts();
    for (const side of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.96, 0.006, 0.12), "#d9d4c8", { y: 0.004, z: side * 0.43 });
      p.add(new THREE.BoxGeometry(0.96, 0.008, 0.02), "#f2c24a", { y: 0.005, z: side * 0.37 });
      for (const x of [-0.3, 0, 0.3]) p.add(new THREE.BoxGeometry(0.1, 0.008, 0.012), "#f4f1ea", { x, y: 0.006, z: side * 0.43, ry: Math.PI / 4 });
    }
    p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), "#4b5560", { x: 0.47, y: 0.27, z: 0.48 });
    p.add(new THREE.BoxGeometry(0.02, 0.09, 0.16), "#1f5fae", { x: 0.47, y: 0.52, z: 0.48 });
    return p.merge();
  })();

  // platform round the outside of a bend; base orientation is the W–S corner, centred on (-0.5, 0.5)
  const OUTER = 0.5 + LANE + 0.23;
  const curvePlatformGeo = (() => {
    const p = parts();
    const n = 8, cx = -0.5, cz = 0.5;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = a0 + Math.PI / 2 / n, am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am));
      const at = (r) => ({ x: cx + r * Math.cos(am), z: cz + r * Math.sin(am) });
      const chord = (r) => 2 * r * Math.sin((a1 - a0) / 2) + 0.01;
      const b = at(OUTER);
      p.add(new THREE.BoxGeometry(chord(OUTER), 0.1, 0.13), "#e9e4da", { x: b.x, y: 0.05, z: b.z, ry });
      const e = at(OUTER - 0.06);
      p.add(new THREE.BoxGeometry(chord(OUTER - 0.06), 0.012, 0.025), "#f2c24a", { x: e.x, y: 0.105, z: e.z, ry });
      if (k >= 2 && k <= 5) {
        const c = at(OUTER + 0.01);
        p.add(new THREE.BoxGeometry(chord(OUTER) + 0.02, 0.025, 0.17), "#e7ecef", { x: c.x, y: 0.43, z: c.z, ry });
        if (k === 2 || k === 5) { const q = at(OUTER + 0.03); p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5), "#4b5560", { x: q.x, y: 0.26, z: q.z }); }
      }
    }
    const sgn = { x: cx + (OUTER + 0.05) * Math.cos(-Math.PI / 4), z: cz + (OUTER + 0.05) * Math.sin(-Math.PI / 4) };
    p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), "#4b5560", { x: sgn.x + 0.12, y: 0.37, z: sgn.z - 0.12 });
    p.add(new THREE.BoxGeometry(0.02, 0.09, 0.16), "#1f5fae", { x: sgn.x + 0.12, y: 0.62, z: sgn.z - 0.12, ry: Math.PI / 4 });
    return p.merge();
  })();

  // Upgraded stations look the part, in the local style: copper and brick in Gamla stan,
  // steel and glass downtown, timber in the new districts, red wood out in the villas.
  const STATION_STYLE = {
    old: { roof: "#5f9c86", wall: "#c8553d", trim: "#f1e3c2", glass: "#bfe3d6" },
    city: { roof: "#59636b", wall: "#e8d6a8", trim: "#ffffff", glass: "#cfe6f2" },
    modern: { roof: "#f4f4ef", wall: "#c9a77f", trim: "#3b4248", glass: "#dff1f6" },
    tech: { roof: "#dfe9f0", wall: "#9cc2de", trim: "#3b4248", glass: "#d6ecff" },
    suburb: { roof: "#4a4a4a", wall: "#efe3c4", trim: "#3d454c", glass: "#d5e8f0" },
    villa: { roof: "#3d3d3d", wall: "#b23a2a", trim: "#f4f1ea", glass: "#d5e8f0" },
    park: { roof: "#6d4a2a", wall: "#efe7d2", trim: "#2f7a3e", glass: "#d9efdf" },
  };
  const glassMats = new Map();
  const glassMat = (c) => {
    if (!glassMats.has(c)) glassMats.set(c, new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.38, roughness: 0.15, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    return glassMats.get(c);
  };
  const tierGeoCache = new Map();
  const bench = (p, x, z, ry = 0) => { p.add(new THREE.BoxGeometry(0.16, 0.022, 0.045), "#8a6a4a", { x, y: 0.15, z, ry }); p.add(new THREE.BoxGeometry(0.16, 0.05, 0.01), "#8a6a4a", { x, y: 0.18, z: z + (z > 0 ? 0.022 : -0.022), ry }); };
  const clock = (p, x, y, z, ry = 0) => { p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.018, 14), "#ffffff", { x, y, z, rx: Math.PI / 2, ry }); p.add(new THREE.TorusGeometry(0.05, 0.007, 4, 14), "#2a2f33", { x, y, z, ry }); };

  /** Extra pieces for an upgraded straight station (on top of the basic platform). */
  function straightTier(tier, kind) {
    const key = `s${tier}${kind}`;
    if (tierGeoCache.has(key)) return tierGeoCache.get(key);
    const c = STATION_STYLE[kind] ?? STATION_STYLE.city;
    const p = parts();
    for (const side of [-1, 1]) {
      // full-length canopy on more columns, benches, a ticket machine and a back wall
      p.add(new THREE.BoxGeometry(0.98, 0.03, 0.2), c.roof, { y: 0.455, z: side * 0.45 });
      p.add(new THREE.BoxGeometry(0.98, 0.04, 0.02), c.trim, { y: 0.43, z: side * 0.35 });
      for (const x of [-0.45, 0, 0.45]) p.add(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), c.trim, { x, y: 0.27, z: side * 0.48 });
      p.add(new THREE.BoxGeometry(0.98, 0.16, 0.015), c.wall, { y: 0.18, z: side * 0.5 });
      bench(p, -0.22, side * 0.46);
      bench(p, 0.22, side * 0.46);
      p.add(new THREE.BoxGeometry(0.05, 0.13, 0.04), "#ff7a59", { x: 0.36, y: 0.165, z: side * 0.46 });
      clock(p, 0, 0.36, side * 0.36);
    }
    if (tier >= 2) {
      // a grand train shed over both tracks, with a clock tower
      for (let k = 0; k <= 6; k++) p.add(new THREE.TorusGeometry(0.53, 0.014, 4, 20, Math.PI), c.trim, { x: -0.48 + k * 0.16, y: 0.12, ry: Math.PI / 2 });
      p.add(new THREE.BoxGeometry(0.98, 0.02, 0.02), c.trim, { y: 0.65 });
      for (const side of [-1, 1]) p.add(new THREE.BoxGeometry(0.98, 0.05, 0.06), c.wall, { y: 0.14, z: side * 0.52 });
      p.add(new THREE.BoxGeometry(0.13, 0.95, 0.13), c.wall, { x: -0.4, y: 0.47, z: 0.5 });
      p.add(new THREE.ConeGeometry(0.11, 0.2, 4), c.roof, { x: -0.4, y: 1.05, z: 0.5, ry: Math.PI / 4 });
      clock(p, -0.4, 0.82, 0.57);
      clock(p, -0.4, 0.82, 0.43);
      p.add(new THREE.BoxGeometry(0.02, 0.11, 0.32), "#1f5fae", { x: 0.5, y: 0.6 });
    }
    const out = { geo: p.merge(), glass: null };
    if (tier >= 2) out.glass = new THREE.CylinderGeometry(0.535, 0.535, 0.98, 20, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.12, 0);
    tierGeoCache.set(key, out);
    return out;
  }
  /** Upgraded underground entrances: a small ticket hall, then a glass pavilion. */
  function kioskTier(tier, kind) {
    const key = `k${tier}${kind}`;
    if (tierGeoCache.has(key)) return tierGeoCache.get(key);
    const c = STATION_STYLE[kind] ?? STATION_STYLE.city;
    const p = parts();
    p.add(new THREE.BoxGeometry(0.9, 0.012, 0.8), "#cfc7b4", { y: 0.006 });
    if (tier === 1) {
      p.add(new THREE.BoxGeometry(0.22, 0.28, 0.3), c.wall, { x: -0.3, y: 0.14 });
      p.add(new THREE.BoxGeometry(0.26, 0.03, 0.34), c.roof, { x: -0.3, y: 0.295 });
      bench(p, 0.05, 0.3);
    } else {
      p.add(new THREE.BoxGeometry(0.8, 0.05, 0.6), c.roof, { y: 0.42 });
      for (const [x, z] of [[-0.38, -0.28], [0.38, -0.28], [-0.38, 0.28], [0.38, 0.28]]) p.add(new THREE.BoxGeometry(0.04, 0.4, 0.04), c.trim, { x, y: 0.2, z });
      p.add(new THREE.BoxGeometry(0.8, 0.14, 0.02), c.wall, { y: 0.07, z: -0.29 });
      clock(p, 0, 0.32, 0.31);
      p.add(new THREE.BoxGeometry(0.3, 0.012, 0.16), "#3b4248", { x: 0.12, y: 0.47, z: 0.0 });
    }
    const out = { geo: p.merge(), glass: tier >= 2 ? new THREE.BoxGeometry(0.74, 0.34, 0.54).translate(0, 0.21, 0) : null };
    tierGeoCache.set(key, out);
    return out;
  }
  /** Upgraded bend stations: canopy all along, then a station house in the free corner. */
  function curveTier(tier, kind) {
    const key = `c${tier}${kind}`;
    if (tierGeoCache.has(key)) return tierGeoCache.get(key);
    const c = STATION_STYLE[kind] ?? STATION_STYLE.city;
    const p = parts();
    const n = 8, cx = -0.5, cz = 0.5;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = a0 + Math.PI / 2 / n, am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am));
      const r = OUTER + 0.01;
      p.add(new THREE.BoxGeometry(2 * r * Math.sin((a1 - a0) / 2) + 0.03, 0.03, 0.2), c.roof, { x: cx + r * Math.cos(am), y: 0.455, z: cz + r * Math.sin(am), ry });
      if (k % 2 === 0) p.add(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 6), c.trim, { x: cx + (r + 0.04) * Math.cos(am), y: 0.27, z: cz + (r + 0.04) * Math.sin(am) });
    }
    const bx = 0.3, bz = -0.3, size = tier >= 2 ? 0.3 : 0.2, bh = tier >= 2 ? 0.42 : 0.26;
    p.add(new THREE.BoxGeometry(size, bh, size), c.wall, { x: bx, y: bh / 2, z: bz, ry: Math.PI / 4 });
    p.add(new THREE.ConeGeometry(size * 0.85, 0.16, 4), c.roof, { x: bx, y: bh + 0.08, z: bz });
    if (tier >= 2) {
      p.add(new THREE.BoxGeometry(0.09, 0.85, 0.09), c.wall, { x: bx + 0.12, y: 0.42, z: bz - 0.12, ry: Math.PI / 4 });
      p.add(new THREE.ConeGeometry(0.08, 0.16, 4), c.roof, { x: bx + 0.12, y: 0.93, z: bz - 0.12 });
      clock(p, bx + 0.07, 0.72, bz - 0.07, Math.PI / 4);
    }
    const out = { geo: p.merge(), glass: null };
    tierGeoCache.set(key, out);
    return out;
  }

  // a brick tram hall over the track, doors open at both ends
  const depotGeo = (() => {
    const p = parts();
    for (const side of [-1, 1]) {
      p.add(new THREE.BoxGeometry(1.0, 0.62, 0.08), "#a8513a", { y: 0.31, z: side * 0.46 });
      for (const x of [-0.36, 0, 0.36]) p.add(new THREE.BoxGeometry(0.16, 0.2, 0.012), "#3b5266", { x, y: 0.4, z: side * 0.505 });
    }
    for (const end of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.04, 0.62, 0.2), "#a8513a", { x: end * 0.48, y: 0.31, z: 0.33 });
      p.add(new THREE.BoxGeometry(0.04, 0.62, 0.2), "#a8513a", { x: end * 0.48, y: 0.31, z: -0.33 });
      p.add(new THREE.BoxGeometry(0.04, 0.14, 0.92), "#a8513a", { x: end * 0.48, y: 0.55, z: 0 });
      p.add(new THREE.BoxGeometry(0.02, 0.05, 0.5), "#f2c24a", { x: end * 0.5, y: 0.66, z: 0 });
    }
    for (const side of [-1, 1]) p.add(new THREE.BoxGeometry(1.04, 0.04, 0.56), "#4b5459", { y: 0.78, z: side * 0.24, rx: side * 0.52 });
    p.add(new THREE.BoxGeometry(1.04, 0.05, 0.06), "#6b4b3a", { y: 0.9 });
    return p.merge();
  })();
  // a bus garage: a long low hall with roller doors facing the street, a forecourt and a sign
  const garageGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(0.86, 0.34, 0.62), "#d9cfbd", { y: 0.17, z: -0.12 });
    p.add(new THREE.BoxGeometry(0.9, 0.04, 0.66), "#59636b", { y: 0.36, z: -0.12 });
    for (const x of [-0.27, 0, 0.27]) p.add(new THREE.BoxGeometry(0.22, 0.24, 0.012), "#8a949b", { x, y: 0.12, z: 0.195 }); // the roller doors
    for (const x of [-0.27, 0, 0.27]) for (let k = 1; k < 6; k++) p.add(new THREE.BoxGeometry(0.22, 0.004, 0.014), "#6f7a82", { x, y: k * 0.04, z: 0.196 });
    p.add(new THREE.BoxGeometry(0.9, 0.006, 0.26), "#bdb7aa", { y: 0.003, z: 0.33 }); // the forecourt
    p.add(new THREE.BoxGeometry(0.3, 0.07, 0.012), "#d23b2e", { y: 0.3, z: 0.2 }); // the sign
    p.add(new THREE.BoxGeometry(0.24, 0.025, 0.014), "#ffffff", { y: 0.3, z: 0.2 });
    return p.merge();
  })();
  function buildDepots() {
    for (const d of ctx.st.depots ?? []) {
      if (d.under) continue; // down in the tunnel: nothing shows in the street (the track view marks it)
      if (d.bus) {
        // facing the street it opens onto
        const street = garageStreet(ctx.st, d.x, d.y);
        const [wx, wz] = toWorld(d.x, d.y);
        const g = new THREE.Group();
        g.add(new THREE.Mesh(garageGeo, ctx.vcMat));
        g.position.set(wx, LAND_TOP, wz);
        if (street != null) { const dx = (street % W) - d.x, dy = Math.floor(street / W) - d.y; g.rotation.y = Math.atan2(dx, dy); }
        g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        stationGroup.add(g);
        continue;
      }
      const i = idx(d.x, d.y);
      const m4 = ctx.st.track[i] & 15;
      const vertical = (m4 & (N | S)) && !(m4 & (E | WEST));
      const [wx, wz] = toWorld(d.x, d.y);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(depotGeo, ctx.vcMat), ctx.glowPoints([[-0.5, 0.62, 0], [0.5, 0.62, 0]], ctx.stationGlowMat));
      g.position.set(wx, LAND_TOP, wz);
      if (vertical) g.rotation.y = Math.PI / 2;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      stationGroup.add(g);
    }
  }

  // ---------------------------------------------------------------- bus stops and bus routes
  const busStopGeos = {};
  const busStopGeoFor = (style) => busStopGeos[style] ??= (() => {
    const p = parts();
    if (style === "wood") {
      for (const x of [-0.16, 0.16]) p.add(new THREE.BoxGeometry(0.024, 0.3, 0.024), "#6b4a2e", { x, y: 0.15, z: 0.4 });
      p.add(new THREE.BoxGeometry(0.36, 0.02, 0.16), "#2f5a3e", { y: 0.3, z: 0.42, rx: 0.15 });
      p.add(new THREE.BoxGeometry(0.34, 0.2, 0.014), "#8a6a4a", { y: 0.16, z: 0.47 }); // board back
      p.add(new THREE.BoxGeometry(0.2, 0.03, 0.06), "#8a6a4a", { y: 0.08, z: 0.43 });
      p.add(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 5), "#2a2f33", { x: 0.26, y: 0.21, z: 0.38 });
      p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14), "#f4f1ea", { x: 0.26, y: 0.42, z: 0.38, rz: Math.PI / 2 });
    } else if (style === "concrete") {
      for (const x of [-0.15, 0.15]) p.add(new THREE.BoxGeometry(0.04, 0.3, 0.04), "#a9a59c", { x, y: 0.15, z: 0.4 });
      p.add(new THREE.BoxGeometry(0.38, 0.04, 0.16), "#b8b3a8", { y: 0.31, z: 0.41 });
      p.add(new THREE.BoxGeometry(0.34, 0.18, 0.02), "#9c968b", { y: 0.12, z: 0.47 });
      p.add(new THREE.BoxGeometry(0.2, 0.025, 0.06), "#c96a3a", { y: 0.08, z: 0.43 });
      p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), "#3d454c", { x: 0.26, y: 0.21, z: 0.38 });
      p.add(new THREE.BoxGeometry(0.02, 0.1, 0.1), "#d23b2e", { x: 0.26, y: 0.42, z: 0.38 });
    } else {
      p.add(new THREE.BoxGeometry(0.34, 0.02, 0.14), "#9aa4aa", { y: 0.3, z: 0.4 });          // shelter roof
      p.add(new THREE.BoxGeometry(0.34, 0.26, 0.012), "#cfe1ec", { y: 0.15, z: 0.46 });        // glass back
      for (const x of [-0.16, 0.16]) p.add(new THREE.BoxGeometry(0.02, 0.3, 0.02), "#3d454c", { x, y: 0.15, z: 0.4 });
      p.add(new THREE.BoxGeometry(0.2, 0.03, 0.06), "#8a6a4a", { y: 0.08, z: 0.43 });          // bench
      p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), "#3d454c", { x: 0.26, y: 0.21, z: 0.38 });
      p.add(new THREE.BoxGeometry(0.02, 0.1, 0.1), "#d23b2e", { x: 0.26, y: 0.42, z: 0.38 });   // the red bus sign
    }
    return p.merge();
  })();
  function pierModel(s) {
    const g = new THREE.Group();
    const [wx, wz] = toWorld(s.x, s.y);
    const bx = (s.berth ?? idx(s.x, s.y + 1)) % W, by = ((s.berth ?? idx(s.x, s.y + 1)) / W) | 0;
    const dx = bx - s.x, dy = by - s.y; // towards the water
    const p = parts();
    const drop = LAND_TOP - WATER_Y;
    // the hut: Falu red with white corners and a dark roof, and a blue sign with a white boat
    p.add(new THREE.BoxGeometry(0.24, 0.2, 0.26), "#9e2f25", { x: -0.18, y: 0.1 });
    for (const [cx, cz] of [[-0.06, -0.13], [-0.06, 0.13], [-0.3, -0.13], [-0.3, 0.13]]) p.add(new THREE.BoxGeometry(0.02, 0.2, 0.02), "#f4f1ea", { x: cx, y: 0.1, z: cz });
    p.add(new THREE.BoxGeometry(0.03, 0.08, 0.1), "#2a3a46", { x: -0.055, y: 0.12 }); // ticket window
    const gable = new THREE.Shape([new THREE.Vector2(-0.15, 0), new THREE.Vector2(0.15, 0), new THREE.Vector2(0, 0.1)]);
    p.add(new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15), "#3a3f44", { x: -0.18, y: 0.2 });
    p.add(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), "#d9dde0", { x: 0.2, y: 0.21, z: 0.3 });
    p.add(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 16), "#1f4e8c", { x: 0.2, y: 0.42, z: 0.3, rx: Math.PI / 2 });
    p.add(new THREE.BoxGeometry(0.07, 0.022, 0.014), "#ffffff", { x: 0.2, y: 0.41, z: 0.3 });
    p.add(new THREE.BoxGeometry(0.02, 0.03, 0.014), "#ffffff", { x: 0.2, y: 0.435, z: 0.3 });
    // the quay edge: bollards
    for (const z of [-0.36, 0.36]) p.add(new THREE.CylinderGeometry(0.03, 0.035, 0.06, 8), "#2b3035", { x: 0.44, y: 0.03, z });
    // the gangway down to the pontoon, with handrails
    const run = 0.22, ang = Math.atan2(drop - 0.06, run);
    p.add(new THREE.BoxGeometry(Math.hypot(run, drop - 0.06), 0.014, 0.12), "#8a6a45", { x: 0.5 + run / 2, y: -(drop - 0.06) / 2, rz: -ang });
    for (const z of [-0.065, 0.065]) p.add(new THREE.BoxGeometry(Math.hypot(run, drop - 0.06), 0.008, 0.008), "#d9dde0", { x: 0.5 + run / 2, y: -(drop - 0.06) / 2 + 0.06, z, rz: -ang });
    // the pontoon, floating at the water line, with a lamp post
    p.add(new THREE.BoxGeometry(0.16, 0.05, 0.62), "#6b5a45", { x: 0.8, y: -drop + 0.03 });
    p.add(new THREE.BoxGeometry(0.17, 0.008, 0.63), "#b98a5a", { x: 0.8, y: -drop + 0.058 });
    for (const z of [-0.27, 0.27]) p.add(new THREE.CylinderGeometry(0.014, 0.016, 0.03, 8), "#2b3035", { x: 0.86, y: -drop + 0.075, z });
    p.add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), "#2b3035", { x: 0.76, y: -drop + 0.16, z: -0.25 });
    g.add(new THREE.Mesh(p.merge(), ctx.vcMat), ctx.glowPoints([[0.76, -drop + 0.27, -0.25], [-0.05, 0.16, 0]], ctx.stationGlowMat));
    g.position.set(wx, LAND_TOP, wz);
    g.rotation.y = Math.atan2(-dy, dx);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function busStopModel(s) {
    const g = new THREE.Group();
    const [wx, wz] = toWorld(s.x, s.y);
    g.add(new THREE.Mesh(busStopGeoFor(SHELTER[eraOf()] ?? "glass"), ctx.vcMat), ctx.glowPoints([[0, 0.28, 0.4]], ctx.stationGlowMat));
    g.position.set(wx, LAND_TOP, wz);
    // face the street: shelters sit along the side of the road
    const ew = (x, y) => ctx.st.zone[idx(x, y)] === ZONE.STREET;
    if (ew(s.x, s.y - 1) || ew(s.x, s.y + 1)) g.rotation.y = Math.PI / 2;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  /** A coloured stripe along each bus route, so you can see where the buses go. */
  function busRoutes() {
    const g = new THREE.Group();
    for (const l of ctx.st.lines) {
      if (l.ferry && l.path?.length > 1) {
        const fp = parts();
        for (let k = 1; k < l.path.length; k++) {
          const [ax, ay] = l.path[k - 1], [bx, by] = l.path[k];
          const [x0, z0] = toWorld(ax, ay), [x1, z1] = toWorld(bx, by);
          for (const f of [0.25, 0.75]) fp.add(new THREE.BoxGeometry(ay === by ? 0.22 : 0.05, 0.004, ay === by ? 0.05 : 0.22), l.color, { x: x0 + (x1 - x0) * f, y: 0, z: z0 + (z1 - z0) * f });
        }
        const fm = new THREE.Mesh(fp.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false }));
        fm.position.y = WATER_Y + 0.006;
        fm.renderOrder = 2;
        g.add(fm);
        continue;
      }
      if (!l.bus || !l.path || l.path.length < 2) continue;
      const p = parts();
      for (let k = 1; k < l.path.length; k++) {
        const [ax, ay] = l.path[k - 1], [bx, by] = l.path[k];
        const [x0, z0] = toWorld(ax, ay), [x1, z1] = toWorld(bx, by);
        const horiz = ay === by;
        p.add(new THREE.BoxGeometry(horiz ? 1.04 : 0.07, 0.006, horiz ? 0.07 : 1.04), l.color, { x: (x0 + x1) / 2, y: 0.012, z: (z0 + z1) / 2 });
      }
      const m = new THREE.Mesh(p.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false }));
      m.position.y = LAND_TOP;
      m.renderOrder = 2;
      g.add(m);
    }
    return g;
  }

  // ---------------------------------------------------------------- the airport
  const airportGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(6, 0.02, 0.7), "#4a4f55", { x: 3.5, y: 0.01, z: 1 }); // runway
    for (let k = 0; k < 10; k++) p.add(new THREE.BoxGeometry(0.28, 0.012, 0.05), "#f4f4f4", { x: 0.9 + k * 0.55, y: 0.025, z: 1 });
    p.add(new THREE.BoxGeometry(6, 0.015, 0.25), "#5f656b", { x: 3.5, y: 0.012, z: 0.35 }); // taxiway
    p.add(new THREE.BoxGeometry(2.0, 0.32, 0.55), "#e8edf0", { x: 2.0, y: 0.16, z: -0.05 }); // terminal
    p.add(new THREE.BoxGeometry(2.02, 0.12, 0.57), "#3b5266", { x: 2.0, y: 0.22, z: -0.05 });
    p.add(new THREE.BoxGeometry(2.1, 0.04, 0.62), "#9aa4aa", { x: 2.0, y: 0.34, z: -0.05 });
    p.add(new THREE.CylinderGeometry(0.1, 0.12, 0.9, 8), "#e8edf0", { x: 4.1, y: 0.45, z: -0.1 }); // tower
    p.add(new THREE.CylinderGeometry(0.2, 0.17, 0.16, 8), "#3b5266", { x: 4.1, y: 0.95, z: -0.1 });
    p.add(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 8), "#9aa4aa", { x: 4.1, y: 1.05, z: -0.1 });
    for (const x of [0.6, 6.4]) p.add(new THREE.BoxGeometry(0.06, 0.03, 0.7), "#f2c24a", { x, y: 0.03, z: 1 });
    return p.merge();
  })();
  function airportModel(s) {
    const g = new THREE.Group();
    const [wx, wz] = toWorld(s.x, s.y);
    g.add(new THREE.Mesh(airportGeo, ctx.vcMat), ctx.glowPoints([[2, 0.4, 0.25], [4.1, 1.0, -0.1], [0.6, 0.06, 1], [6.4, 0.06, 1]], ctx.stationGlowMat));
    g.add(new THREE.Mesh(kioskGeo, ctx.vcMat));
    g.position.set(wx, LAND_TOP, wz);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  // planes: one model per aircraft type, in the airline's navy and brass, landing and taking off in a loop.
  // The nose points along +X; the model is built at a common size and scaled by the type's size.
  const BODY = "#f4f6f8", WING = "#dfe5ea", NAVY = "#16324f", BRASS = "#d2a447", DARK = "#3a4148";
  function planeModel(type) {
    const a = AIRCRAFT[type] ?? AIRCRAFT.a320;
    const p = parts();
    const L = a.kind === "prop" ? 0.78 : 0.9, r = a.kind === "jumbo" ? 0.075 : 0.062;
    p.add(new THREE.CylinderGeometry(r, r * 0.9, L, 12).rotateZ(Math.PI / 2), BODY, {});
    p.add(new THREE.ConeGeometry(r, 0.14, 12).rotateZ(-Math.PI / 2), BODY, { x: L / 2 + 0.07 });
    p.add(new THREE.ConeGeometry(r * 0.9, 0.2, 12).rotateZ(Math.PI / 2), BODY, { x: -L / 2 - 0.1, y: 0.012 });
    p.add(new THREE.BoxGeometry(L * 0.86, 0.014, r * 2 + 0.004), NAVY, { y: 0.018 }); // the window band
    p.add(new THREE.BoxGeometry(L * 0.86, 0.008, r * 2 + 0.006), BRASS, { y: -0.004 });
    if (a.kind === "jumbo") { // the hump
      p.add(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 10).rotateZ(Math.PI / 2), BODY, { x: L / 2 - 0.16, y: 0.055 });
      p.add(new THREE.SphereGeometry(0.055, 10, 8), BODY, { x: L / 2 + 0.01, y: 0.055 });
    }
    // wings: straight on the propeller planes, swept back on the jets
    const span = a.kind === "prop" ? 1.0 : 0.96;
    if (a.kind === "prop") p.add(new THREE.BoxGeometry(0.16, 0.018, span), WING, { x: 0.05, y: a.engines === 2 && a.seats < 40 ? 0.05 : -0.01 });
    else for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(0.2, 0.018, span / 2), WING, { x: -0.05, y: -0.02, z: sg * span / 4, ry: sg * 0.42 });
    // the tail: a navy fin with a brass stripe, and the tailplane
    p.add(new THREE.BoxGeometry(0.16, 0.19, 0.016), NAVY, { x: -L / 2 - 0.05, y: 0.1 });
    p.add(new THREE.BoxGeometry(0.1, 0.03, 0.017), BRASS, { x: -L / 2 - 0.05, y: 0.12 });
    p.add(new THREE.BoxGeometry(0.1, 0.014, 0.34), WING, { x: -L / 2 - 0.06, y: a.kind === "tailjet" ? 0.19 : 0.02 });
    // engines
    const zs = a.engines === 4 ? [-0.36, -0.2, 0.2, 0.36] : [-0.2, 0.2];
    if (a.kind === "prop") {
      const wy = a.seats < 40 ? 0.05 : -0.01;
      for (const z of zs) {
        p.add(new THREE.CylinderGeometry(0.03, 0.026, 0.16, 8).rotateZ(Math.PI / 2), BODY, { x: 0.1, y: wy - 0.01, z });
        p.add(new THREE.CylinderGeometry(0.075, 0.075, 0.006, 14).rotateZ(Math.PI / 2), DARK, { x: 0.185, y: wy - 0.01, z }); // the propeller, a blur
      }
    } else if (a.kind === "tailjet") {
      for (const sg of [-1, 1]) p.add(new THREE.CylinderGeometry(0.032, 0.028, 0.16, 10).rotateZ(Math.PI / 2), WING, { x: -L / 2 + 0.05, y: 0.04, z: sg * (r + 0.035) });
    } else {
      for (const z of zs) p.add(new THREE.CylinderGeometry(a.kind === "jumbo" ? 0.034 : 0.04, 0.034, 0.15, 10).rotateZ(Math.PI / 2), WING, { x: 0.05 - Math.abs(z) * 0.35, y: -0.06, z });
    }
    return p.merge();
  }
  const planeGeos = new Map();
  const planeGeo = (type) => { if (!planeGeos.has(type)) planeGeos.set(type, planeModel(type)); return planeGeos.get(type); };
  let planes = [], planeKey = "";
  function syncPlanes() {
    const ap = ctx.st.airport && ctx.st.stations.find((q) => q.id === ctx.st.airport);
    const air = (ctx.st.links ?? []).filter((l) => l.mode === "air" && (l.planes?.length ?? 0) > 0);
    const key = ap ? air.map((l) => l.to + ":" + l.planes.map((p) => p.type).join("+")).join(",") : "";
    if (key === planeKey) return;
    planeKey = key;
    for (const pl of planes) ctx.scene.remove(pl.mesh);
    planes = [];
    if (!ap) return;
    const here = CITY.region;
    for (const l of air) {
      // which way the flight goes: towards the other city on the map of Sweden, else the destination's compass bearing
      const there = CITIES[l.to]?.region;
      const bearing = there ? Math.atan2(there.y - here.y, there.x - here.x) : ((AIR_DEST[l.to]?.dir ?? 0) * Math.PI) / 180;
      for (const p of l.planes) {
        const mesh = new THREE.Mesh(planeGeo(p.type), ctx.vcMat);
        mesh.scale.setScalar(AIRCRAFT[p.type]?.size ?? 1);
        mesh.castShadow = true;
        ctx.scene.add(mesh);
        planes.push({ mesh, bearing, ph: (planes.length * 0.37) % 1 });
      }
    }
  }
  const pv = new THREE.Vector3();
  function updatePlanes(t) {
    syncPlanes();
    if (!planes.length) return;
    const ap = ctx.st.stations.find((q) => q.id === ctx.st.airport);
    if (!ap) return;
    const [ax, az] = toWorld(ap.x, ap.y);
    const r0 = new THREE.Vector3(ax + 0.6, LAND_TOP + 0.08, az + 1), r1 = new THREE.Vector3(ax + 6.4, LAND_TOP + 0.08, az + 1);
    for (const pl of planes) {
      const u = (t / 40 + pl.ph) % 1;
      const far = new THREE.Vector3(Math.cos(pl.bearing) * 40, 9, Math.sin(pl.bearing) * 40).add(r0);
      let pos, look;
      if (u < 0.32) { const k = u / 0.32; pos = pv.copy(far).lerp(r0, k * (2 - k)); look = r0; }          // approach and land
      else if (u < 0.45) { const k = (u - 0.32) / 0.13; pos = pv.copy(r0).lerp(r1, 1 - (1 - k) * (1 - k)); look = r1; } // roll out
      else if (u < 0.55) { pos = pv.copy(r1); look = r0; }                                               // turn round at the end
      else if (u < 0.7) { const k = (u - 0.55) / 0.15; pos = pv.copy(r1).lerp(r0, k * k); look = r0; }     // take-off roll
      else { const k = (u - 0.7) / 0.3; const out = new THREE.Vector3(Math.cos(pl.bearing + Math.PI) * 40, 9, Math.sin(pl.bearing + Math.PI) * 40).add(r0); pos = pv.copy(r0).lerp(out, k * k); look = out; } // climb away
      pl.mesh.position.copy(pos);
      const dx = look.x - pos.x, dz = look.z - pos.z;
      if (Math.abs(dx) + Math.abs(dz) > 1e-3) pl.mesh.rotation.y = Math.atan2(-dz, dx);
      pl.mesh.visible = pos.y < 8.5;
    }
  }

  // ---------------------------------------------------------------- the Grand Central
  // Modelled on Stockholm Central (1871): a long hall with rows of tall arched windows, a pavilion
  // at each end, a grand entrance with a clock tower in the middle, and copper roofs gone green.
  // Göteborg C and Malmö C get their own stone, roofs and entrance. The front (+z) faces the city.
  const HALL_STYLE = {
    stockholm: { wall: "#d9b77e", trim: "#f0e2c0", roof: "#6fa58e", base: "#9c8566" },
    goteborg: { wall: "#cdb48c", trim: "#efe6d2", roof: "#55646d", base: "#8d7a62" },
    malmo: { wall: "#a8503d", trim: "#e9d6b6", roof: "#4a5960", base: "#6d3a2e" },
  };
  const hallCache = new Map();
  function grandHall(cityId) {
    if (hallCache.has(cityId)) return hallCache.get(cityId);
    const c = HALL_STYLE[cityId] ?? HALL_STYLE.stockholm, p = parts();
    const WIN = "#2f3a44";
    p.add(new THREE.BoxGeometry(2.86, 0.06, 0.88), c.base, { y: 0.03 });
    // the long hall, its cornice and its copper roof (two slopes)
    p.add(new THREE.BoxGeometry(2.2, 0.44, 0.7), c.wall, { y: 0.28 });
    p.add(new THREE.BoxGeometry(2.22, 0.04, 0.72), c.trim, { y: 0.5 });
    for (const sd of [-1, 1]) p.add(new THREE.BoxGeometry(2.2, 0.025, 0.42), c.roof, { y: 0.6, z: sd * 0.16, rx: sd * 0.55 });
    // tall arched windows along the front and back, and a row of small ones above
    for (let x = -0.98; x <= 0.99; x += 0.18) {
      if (Math.abs(x) < 0.3) continue;
      for (const z of [0.352, -0.352]) {
        p.add(new THREE.BoxGeometry(0.08, 0.2, 0.01), WIN, { x, y: 0.24, z });
        p.add(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2), WIN, { x, y: 0.34, z });
        p.add(new THREE.BoxGeometry(0.06, 0.06, 0.01), WIN, { x, y: 0.43, z });
      }
    }
    // the end pavilions, a little taller, with pyramid roofs
    for (const sx of [-1.24, 1.24]) {
      p.add(new THREE.BoxGeometry(0.4, 0.54, 0.84), c.wall, { x: sx, y: 0.33 });
      p.add(new THREE.BoxGeometry(0.42, 0.04, 0.86), c.trim, { x: sx, y: 0.6 });
      p.add(new THREE.ConeGeometry(0.33, 0.24, 4).rotateY(Math.PI / 4), c.roof, { x: sx, y: 0.74 });
      for (const z of [0.422, -0.422]) for (const dx of [-0.1, 0.1]) p.add(new THREE.BoxGeometry(0.07, 0.22, 0.01), WIN, { x: sx + dx, y: 0.3, z });
    }
    // the grand entrance: a taller block with an arched doorway, and the clock tower above it
    p.add(new THREE.BoxGeometry(0.56, 0.66, 0.8), c.wall, { y: 0.39 });
    p.add(new THREE.BoxGeometry(0.58, 0.05, 0.82), c.trim, { y: 0.72 });
    p.add(new THREE.BoxGeometry(0.22, 0.24, 0.01), WIN, { y: 0.18, z: 0.402 });
    p.add(new THREE.CylinderGeometry(0.11, 0.11, 0.01, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2), WIN, { y: 0.3, z: 0.402 });
    p.add(new THREE.BoxGeometry(0.44, 0.08, 0.01), c.trim, { y: 0.5, z: 0.402 }); // the name board
    const clock = (y, z, r = 0.075) => {
      p.add(new THREE.CylinderGeometry(r, r, 0.012, 18).rotateX(Math.PI / 2), "#f6f2e6", { y, z });
      p.add(new THREE.BoxGeometry(0.006, r * 0.66, 0.004), "#20262b", { y: y + r * 0.2, z: z + 0.008 });
      p.add(new THREE.BoxGeometry(r * 0.53, 0.006, 0.004), "#20262b", { x: r * 0.21, y, z: z + 0.008 });
    };
    let clockAt = [0, 0.93, 0.14];
    if (cityId === "goteborg") {
      // Göteborg C (1858): no tower, a pediment with the clock over the entrance, flags on the roof
      p.add(new THREE.CylinderGeometry(0.34, 0.34, 0.8, 3).rotateX(-Math.PI / 2).scale(1, 0.42, 1), c.trim, { y: 0.82 });
      clock(0.8, 0.41, 0.06);
      clockAt = [0, 0.8, 0.42];
      for (const sx of [-1.24, 1.24]) {
        p.add(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), "#d9dcdc", { x: sx, y: 1.0 });
        p.add(new THREE.BoxGeometry(0.1, 0.06, 0.004), sx < 0 ? "#1f5fae" : "#f2c84a", { x: sx + 0.05, y: 1.1 });
      }
    } else if (cityId === "malmo") {
      // Malmö C (1891): brick with white stone bands, a stepped gable with the clock and a little lantern,
      // and the new glass hall at the east end
      for (let k = 0; k < 4; k++) p.add(new THREE.BoxGeometry(0.5 - k * 0.11, 0.1, 0.08), k % 2 ? c.trim : c.wall, { y: 0.79 + k * 0.1, z: 0.36 });
      clock(0.86, 0.405, 0.065);
      clockAt = [0, 0.86, 0.42];
      p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), c.trim, { y: 1.22, z: 0.36 });
      p.add(new THREE.ConeGeometry(0.07, 0.14, 8), c.roof, { y: 1.35, z: 0.36 });
      for (const y of [0.16, 0.42]) p.add(new THREE.BoxGeometry(2.21, 0.02, 0.712), c.trim, { y });
      p.add(new THREE.BoxGeometry(0.42, 0.34, 0.2), "#8fb3c4", { x: 0.98, y: 0.17, z: 0.5 });
      p.add(new THREE.BoxGeometry(0.46, 0.02, 0.24), "#e6e9ea", { x: 0.98, y: 0.35, z: 0.5 });
    } else {
      // Stockholm Central: the clock tower with its pyramid roof and spire
      p.add(new THREE.BoxGeometry(0.24, 0.3, 0.24), c.wall, { y: 0.9 });
      clock(0.93, 0.125);
      p.add(new THREE.ConeGeometry(0.2, 0.3, 4).rotateY(Math.PI / 4), c.roof, { y: 1.2 });
      p.add(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 4), "#c9a24a", { y: 1.41 }); // the spire
    }
    // out front: Stockholm's T-bana sign, elsewhere a street clock; and a bus shelter
    p.add(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), "#4b5560", { x: 0.62, y: 0.25, z: 0.56 });
    if (cityId === "stockholm" || !HALL_STYLE[cityId]) {
      p.add(new THREE.BoxGeometry(0.12, 0.12, 0.02), "#1d5fae", { x: 0.62, y: 0.52, z: 0.56 });
      p.add(new THREE.BoxGeometry(0.07, 0.016, 0.022), "#ffffff", { x: 0.62, y: 0.55, z: 0.56 });
      p.add(new THREE.BoxGeometry(0.016, 0.07, 0.022), "#ffffff", { x: 0.62, y: 0.52, z: 0.56 });
    } else {
      p.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14).rotateX(Math.PI / 2), "#2b3238", { x: 0.62, y: 0.54, z: 0.56 });
      for (const dz of [-0.016, 0.016]) p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.002, 14).rotateX(Math.PI / 2), "#f6f2e6", { x: 0.62, y: 0.54, z: 0.56 + dz });
    }
    p.add(new THREE.BoxGeometry(0.46, 0.02, 0.16), "#59636b", { x: -0.8, y: 0.26, z: 0.56 });
    for (const dx of [-0.2, 0.2]) p.add(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 5), "#4b5560", { x: -0.8 + dx, y: 0.13, z: 0.6 });
    const out = { geo: p.merge(), glow: [[0, 0.3, 0.42], [-0.7, 0.26, 0.37], [0.7, 0.26, 0.37], clockAt] };
    hallCache.set(cityId, out);
    return out;
  }

  return {
    grandHall,
    kioskGeo,
    portalGeo,
    get platformGeo() { return platformGeoFor(SHELTER[eraOf()] ?? "glass"); },
    crossingPlatformGeo,
    OUTER,
    curvePlatformGeo,
    STATION_STYLE,
    glassMat,
    straightTier,
    kioskTier,
    curveTier,
    buildDepots,
    pierModel,
    busStopModel,
    busRoutes,
    airportModel,
    updatePlanes,
    get stationGroup() { return stationGroup; }, set stationGroup(v) { stationGroup = v; },
  };
}
