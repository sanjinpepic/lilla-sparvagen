// landmarks: each city's skyline, from its towers and churches to the cranes and bridges
import { CITY, LANDMARKS, W } from "./map.js";
import * as THREE from "three";
import { toWorld, LAND_TOP, WATER_Y, parts } from "./geo.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createLandmarks(ctx) {
  let wheel = null;
  let landmarkGroup = null, landmarkKey = null;
  // the trains and cars crossing the skyline's bridges: { obj, a0, a1, axis, speed, phase, y }
  let movers = [];
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const mats = new Map();
  const mat = (color, extra) => {
    const k = color + (extra ? JSON.stringify(extra) : "");
    if (!mats.has(k)) mats.set(k, ctx.plainMat(color, extra));
    return mats.get(k);
  };

  // ---------------------------------------------------------------- little building blocks
  // Every helper adds to group g; y is where the part starts (its base), not its centre.
  const mesh = (g, geo, color, x = 0, y = 0, z = 0, extra) => { const m = new THREE.Mesh(geo, mat(color, extra)); m.position.set(x, y, z); g.add(m); return m; };
  const box = (g, w, h, d, color, x = 0, y = 0, z = 0, extra) => mesh(g, new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, extra);
  const cyl = (g, r0, r1, h, color, x = 0, y = 0, z = 0, seg = 12, extra) => mesh(g, new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y + h / 2, z, extra);
  const cone = (g, r, h, color, x = 0, y = 0, z = 0, seg = 4) => { const m = mesh(g, new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z); if (seg === 4) m.rotation.y = Math.PI / 4; return m; };
  const ball = (g, r, color, x, y, z, extra) => mesh(g, new THREE.SphereGeometry(r, 10, 8), color, x, y, z, extra);
  /** A pitched roof: a triangular prism of this span and height, running `len` along x (or z). */
  function gable(g, span, h, len, color, x = 0, y = 0, z = 0, alongZ = false) {
    const s = new THREE.Shape();
    s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, h); s.lineTo(-span / 2, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
    if (!alongZ) geo.rotateY(Math.PI / 2);
    return mesh(g, geo, color, x, y, z);
  }
  /** A row of dark windows on a facade facing +z (or -z), from x0 to x1. */
  function windows(g, x0, x1, step, y, z, w = 0.05, h = 0.08, color = "#2f3a44") {
    for (let x = x0; x <= x1 + 1e-6; x += step) box(g, w, h, 0.01, color, x, y, z);
  }
  /** A thin straight member (cable, strut) from a to b. */
  function strut(g, a, b, r, color) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = mesh(g, new THREE.CylinderGeometry(r, r, len, 4), color);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------------------------------------------------------------- bridge furniture
  // Each adds to a parts() merge: one mesh for the whole bridge however many posts it has.
  /** A line of the same piece every `step` from a0 to a1 along an axis. */
  const along = (axis, a, x, z) => (axis === "x" ? { x: a, z } : { x: z, z: a });
  /** The road on a deck: asphalt, edge lines, dashed lanes, railings on posts, and street lamps. */
  function roadDeck(p, axis, a0, a1, y, half, { lamps = 2 } = {}) {
    const len = a1 - a0, m = (a0 + a1) / 2;
    const long = (w, h, d) => (axis === "x" ? new THREE.BoxGeometry(len, h, d) : new THREE.BoxGeometry(d, h, len));
    p.add(long(0, 0.006, half * 2 - 0.04), "#555b60", { ...along(axis, m, 0, 0), y: y + 0.003 });
    for (const z of [-half + 0.05, half - 0.05]) p.add(long(0, 0.002, 0.012), "#f4f1ea", { ...along(axis, m, 0, z), y: y + 0.007 });
    p.add(long(0, 0.002, 0.03), "#3a3f44", { ...along(axis, m, 0, 0), y: y + 0.007 }); // the barrier strip in the middle
    const dash = axis === "x" ? new THREE.BoxGeometry(0.12, 0.002, 0.01) : new THREE.BoxGeometry(0.01, 0.002, 0.12);
    for (let a = a0 + 0.1; a < a1; a += 0.3) for (const z of [-0.14, 0.14]) p.add(dash, "#f4f1ea", { ...along(axis, a, 0, z), y: y + 0.007 });
    // railings: a top rail and a mid rail on posts
    const post = new THREE.BoxGeometry(0.014, 0.07, 0.014);
    for (const z of [-half + 0.008, half - 0.008]) {
      for (const h of [0.035, 0.07]) p.add(long(0, 0.01, 0.01), "#e3e6e8", { ...along(axis, m, 0, z), y: y + h });
      for (let a = a0 + 0.05; a < a1; a += 0.2) p.add(post, "#c3c8cc", { ...along(axis, a, 0, z), y: y + 0.035 });
    }
    // lamps on alternating sides, arms reaching over the road
    let side = 1;
    for (let a = a0 + lamps / 2; a < a1; a += lamps, side = -side) {
      const z = side * (half - 0.02);
      p.add(new THREE.CylinderGeometry(0.008, 0.01, 0.34, 4), "#6d767a", { ...along(axis, a, 0, z), y: y + 0.17 });
      p.add(axis === "x" ? new THREE.BoxGeometry(0.012, 0.012, 0.12) : new THREE.BoxGeometry(0.12, 0.012, 0.012), "#6d767a", { ...along(axis, a, 0, z - side * 0.06), y: y + 0.34 });
      p.add(new THREE.BoxGeometry(0.04, 0.016, 0.04), "#ffe6a0", { ...along(axis, a, 0, z - side * 0.11), y: y + 0.33 });
    }
  }
  /** A steel truss down each side of a deck: chords top and bottom, verticals and diagonals. */
  function truss(p, axis, a0, a1, yBot, yTop, half, color) {
    const len = a1 - a0, m = (a0 + a1) / 2, h = yTop - yBot, bay = 0.5;
    const long = axis === "x" ? new THREE.BoxGeometry(len, 0.03, 0.03) : new THREE.BoxGeometry(0.03, 0.03, len);
    const diag = Math.hypot(bay, h), ang = Math.atan2(h, bay);
    for (const z of [-half, half]) {
      for (const y of [yBot + 0.015, yTop - 0.015]) p.add(long, color, { ...along(axis, m, 0, z), y });
      let k = 0;
      for (let a = a0; a < a1 - 1e-6; a += bay, k++) {
        p.add(new THREE.BoxGeometry(0.02, h, 0.02), color, { ...along(axis, a, 0, z), y: yBot + h / 2 });
        const tilt = (k % 2 ? 1 : -1) * ang;
        if (axis === "x") p.add(new THREE.BoxGeometry(diag, 0.018, 0.018), color, { x: a + bay / 2, y: yBot + h / 2, z, rz: tilt });
        else p.add(new THREE.BoxGeometry(0.018, 0.018, diag), color, { x: z, y: yBot + h / 2, z: a + bay / 2, rx: tilt });
      }
    }
  }
  /** A little low-poly tree, for the headlands. */
  function tree(p, x, y, z) {
    p.add(new THREE.CylinderGeometry(0.02, 0.03, 0.14, 5), "#6b4a32", { x, y: y + 0.07, z });
    p.add(new THREE.IcosahedronGeometry(0.13, 0), "#5f8f4e", { x, y: y + 0.24, z });
  }
  /** A small car, nose along the axis. */
  function carGeo(color, axis) {
    const q = parts();
    q.add(new THREE.BoxGeometry(0.16, 0.04, 0.08), color, { y: 0.03 });
    q.add(new THREE.BoxGeometry(0.09, 0.035, 0.07), color, { x: -0.01, y: 0.065 });
    q.add(new THREE.BoxGeometry(0.092, 0.025, 0.072), "#2f3a44", { x: -0.01, y: 0.065 });
    const geo = q.merge();
    if (axis === "z") geo.rotateY(Math.PI / 2);
    return geo;
  }
  /** An Öresund train: three silver cars with a dark window band and dark noses. */
  function oresundTrain() {
    const q = parts();
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * 0.5;
      q.add(new THREE.BoxGeometry(0.48, 0.13, 0.11), "#d9dee2", { x, y: 0.075 });
      q.add(new THREE.BoxGeometry(0.44, 0.035, 0.112), "#2b3238", { x, y: 0.1 });
      q.add(new THREE.BoxGeometry(0.48, 0.012, 0.112), "#c8352b", { x, y: 0.035 });
    }
    for (const e of [-1, 1]) q.add(new THREE.BoxGeometry(0.06, 0.11, 0.1), "#3a3f44", { x: e * 0.77, y: 0.065 });
    return q.merge();
  }
  /** Something that travels a bridge, round and round: it appears at one end and goes off the other. */
  function mover(g, geo, axis, a0, a1, dir, speed, phase, o = {}) {
    const m = new THREE.Mesh(geo, vcMat);
    if (axis === "x" && dir > 0) m.rotation.y = Math.PI;
    if (axis === "z" && dir < 0) m.rotation.y = Math.PI;
    m.castShadow = true;
    g.add(m);
    movers.push({ obj: m, axis, a0, a1, dir, speed, phase, ...o });
  }
  /** Move the trains and cars on the skyline's bridges (t in seconds). */
  function updateSkyline(t) {
    for (const v of movers) {
      const f = (t * v.speed + v.phase) % 1;
      const a = v.dir < 0 ? v.a1 - f * (v.a1 - v.a0) : v.a0 + f * (v.a1 - v.a0);
      let y = v.y ?? 0;
      if (v.ramp && a > -v.ramp.rise) y = v.ramp.top * Math.min(1, Math.max(0, -a / v.ramp.rise)); // up the ramp from the street
      if (v.axis === "x") v.obj.position.set(a, y, v.z ?? 0);
      else v.obj.position.set(v.x ?? 0, y, a);
      if (v.ramp) v.obj.rotation.z = a > -v.ramp.rise && a < 0 ? (v.dir < 0 ? -1 : 1) * Math.atan2(v.ramp.top, v.ramp.rise) : 0;
      v.obj.visible = v.hideAbove == null || a < v.hideAbove; // a train in its tunnel is out of sight
    }
  }

  // ---------------------------------------------------------------- the models
  // Each takes an empty group standing on the tile's centre (y = 0 is the ground) and the landmark.
  const BRICK = "#a8503a", COPPER = "#6fa58e", GOLD = "#e8c25a", SLATE = "#4f5a5a", GLASS = "#4c6d86";
  const MODELS = {
    // Stockholm City Hall: red brick round a courtyard, the tower with its lantern and three crowns
    tower(g) {
      box(g, 0.95, 0.5, 0.95, "#b4513a");
      box(g, 0.97, 0.04, 0.97, COPPER, 0, 0.5, 0);
      box(g, 0.5, 0.06, 0.5, "#7d3a2a", -0.1, 0.5, -0.1); // the courtyard, seen from above
      windows(g, -0.38, 0.38, 0.13, 0.3, 0.48, 0.05, 0.1);
      box(g, 0.32, 1.95, 0.32, "#b4513a", 0.28, 0, 0.22);
      for (const dx of [-0.08, 0.08]) box(g, 0.05, 0.5, 0.01, "#2f3a44", 0.28 + dx, 1.3, 0.385);
      box(g, 0.38, 0.06, 0.38, "#d9c9a6", 0.28, 1.95, 0.22);
      box(g, 0.24, 0.3, 0.24, COPPER, 0.28, 2.01, 0.22);
      cone(g, 0.2, 0.32, COPPER, 0.28, 2.31, 0.22);
      cyl(g, 0.012, 0.012, 0.3, GOLD, 0.28, 2.6, 0.22, 5);
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; ball(g, 0.04, GOLD, 0.28 + Math.cos(a) * 0.05, 2.92, 0.22 + Math.sin(a) * 0.05, { metalness: 0.6, roughness: 0.3 }); }
    },
    // Globen: the big white ball on its ring
    globe(g) {
      mesh(g, new THREE.SphereGeometry(0.95, 28, 18), "#fbfbf7", 0, 0.62, 0, { flatShading: false, roughness: 0.5 });
      cyl(g, 1.0, 1.02, 0.1, "#c9ced2", 0, 0, 0, 28);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; box(g, 0.02, 0.02, 0.02, "#8a949b", Math.cos(a) * 0.95, 0.62 + Math.sin(a) * 0.02, Math.sin(a) * 0.95); }
    },
    // the Royal Palace: four long wings round a courtyard, lead roof, the middle of each front stepped out
    palace(g) {
      const c = "#d6c48f", roof = "#7d8583";
      for (const z of [-0.36, 0.36]) { box(g, 0.98, 0.6, 0.26, c, 0, 0, z); box(g, 1.0, 0.04, 0.28, roof, 0, 0.6, z); }
      for (const x of [-0.36, 0.36]) { box(g, 0.26, 0.6, 0.46, c, x, 0, 0); box(g, 0.28, 0.04, 0.46, roof, x, 0.6, 0); }
      box(g, 0.3, 0.66, 0.05, "#e5d8b2", 0, 0, 0.5);
      box(g, 0.32, 0.04, 0.07, roof, 0, 0.66, 0.5);
      for (const y of [0.14, 0.3, 0.45]) { windows(g, -0.42, -0.2, 0.055, y, 0.492, 0.03, 0.07); windows(g, 0.2, 0.42, 0.055, y, 0.492, 0.03, 0.07); }
      box(g, 0.1, 0.16, 0.01, "#3b2f26", 0, 0, 0.526); // the gate
    },
    // Kaknästornet: the tall concrete TV tower on Gärdet
    kaknas(g) {
      box(g, 0.6, 0.12, 0.42, "#9da2a5");
      box(g, 0.24, 2.9, 0.24, "#8e9396");
      for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) box(g, 0.03, 2.9, 0.03, "#7a8084", x, 0, z);
      box(g, 0.44, 0.34, 0.44, "#767d80", 0, 2.6, 0);
      box(g, 0.46, 0.09, 0.46, "#26323c", 0, 2.72, 0);
      box(g, 0.34, 0.08, 0.34, "#8e9396", 0, 2.94, 0);
      cyl(g, 0.02, 0.045, 0.9, "#c8cdd0", 0, 3.02, 0, 6);
      ball(g, 0.035, "#e4403a", 0, 3.94, 0, { emissive: "#e4403a", emissiveIntensity: 0.6 });
    },
    // Riddarholmen church: brick nave and the cast-iron openwork spire
    riddarholmen(g) {
      box(g, 0.36, 0.42, 0.78, BRICK, 0, 0, 0.1);
      gable(g, 0.38, 0.22, 0.78, SLATE, 0, 0.42, 0.1, true);
      box(g, 0.3, 0.95, 0.3, BRICK, 0, 0, -0.34);
      box(g, 0.08, 0.3, 0.01, "#2f3a44", 0, 0.5, -0.185);
      const spire = cone(g, 0.15, 1.25, "#3d454b", 0, 0.95, -0.34, 8);
      spire.rotation.y = Math.PI / 8;
      for (const [y, r] of [[1.12, 0.13], [1.38, 0.1], [1.66, 0.065]]) mesh(g, new THREE.TorusGeometry(r, 0.012, 4, 8).rotateX(Math.PI / 2), "#59636a", 0, y, -0.34);
      cyl(g, 0.008, 0.008, 0.16, GOLD, 0, 2.2, -0.34, 4);
    },
    // the Vasa museum: a dark copper hall with the ship's three masts through the roof
    vasa(g) {
      box(g, 0.86, 0.36, 0.66, "#3d6658");
      gable(g, 0.68, 0.22, 0.86, "#2f5248", 0, 0.36, 0);
      box(g, 0.34, 0.2, 0.2, "#b39a6a", 0.22, 0, 0.42);
      for (const [x, h] of [[-0.24, 1.15], [0.04, 1.4], [0.3, 1.0]]) {
        cyl(g, 0.018, 0.024, h, "#6f5236", x, 0.4, 0, 5);
        for (const f of [0.5, 0.8]) box(g, 0.26 * (1.1 - f * 0.5), 0.016, 0.016, "#6f5236", x, 0.4 + h * f, 0);
      }
    },
    // Kista Science Tower: the triangular glass tower
    kistatower(g) {
      box(g, 0.8, 0.2, 0.8, "#c9d0d4");
      const t = mesh(g, new THREE.CylinderGeometry(0.34, 0.4, 2.7, 3), GLASS, 0, 0.2 + 1.35, 0, { metalness: 0.45, roughness: 0.25 });
      t.rotation.y = Math.PI / 6;
      for (let k = 0; k < 9; k++) { const r = mesh(g, new THREE.CylinderGeometry(0.4 - (k / 9) * 0.06 + 0.004, 0.4 - (k / 9) * 0.06 + 0.004, 0.02, 3), "#e3e9ec", 0, 0.45 + k * 0.29, 0); r.rotation.y = Math.PI / 6; }
      const top = mesh(g, new THREE.CylinderGeometry(0.28, 0.34, 0.12, 3), "#e3e9ec", 0, 2.96, 0);
      top.rotation.y = Math.PI / 6;
    },
    // Katarina church on Södermalm: a yellow cross with the big dome and lantern
    katarina(g) {
      const c = "#e3c27a";
      box(g, 0.84, 0.4, 0.3, c);
      box(g, 0.3, 0.4, 0.84, c);
      gable(g, 0.32, 0.16, 0.84, "#4b5654", 0, 0.4, 0);
      gable(g, 0.32, 0.16, 0.84, "#4b5654", 0, 0.4, 0, true);
      cyl(g, 0.21, 0.21, 0.3, c, 0, 0.42, 0, 8);
      mesh(g, new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#3f4a49", 0, 0.72, 0);
      cyl(g, 0.05, 0.05, 0.12, c, 0, 0.92, 0, 8);
      cone(g, 0.06, 0.14, "#3f4a49", 0, 1.04, 0, 8);
      ball(g, 0.025, GOLD, 0, 1.2, 0);
      windows(g, -0.36, 0.36, 0.18, 0.12, 0.152, 0.05, 0.14);
    },
    // Göteborg's East India House: long, pale yellow, white pilasters, a pediment over the door
    eastindia(g) {
      box(g, 0.96, 0.52, 0.56, "#e6d49a");
      for (let x = -0.44; x <= 0.45; x += 0.16) box(g, 0.035, 0.52, 0.01, "#f6f0dc", x, 0, 0.285);
      for (const y of [0.1, 0.24, 0.38]) windows(g, -0.36, 0.36, 0.16, y, 0.284, 0.05, 0.08);
      gable(g, 0.6, 0.24, 0.98, "#5e6b70", 0, 0.52, 0);
      const ped = new THREE.Shape(); ped.moveTo(-0.17, 0); ped.lineTo(0.17, 0); ped.lineTo(0, 0.1); ped.lineTo(-0.17, 0);
      mesh(g, new THREE.ExtrudeGeometry(ped, { depth: 0.02, bevelEnabled: false }), "#f6f0dc", 0, 0.52, 0.28);
      box(g, 0.1, 0.16, 0.012, "#3b2f26", 0, 0, 0.286);
    },
    // Scandinavium: the arena with the saddle roof, rising at the ends
    scandinavium(g) {
      const R = 0.86, sx = 1, sz = 0.72;
      const saddle = (x, z) => 0.42 + 0.2 * (x / R) ** 2 - 0.1 * (z / (R * sz)) ** 2;
      const wall = new THREE.CylinderGeometry(R, R, 1, 36, 1, true).translate(0, 0.5, 0).scale(sx, 1, sz);
      const p = wall.attributes.position;
      for (let k = 0; k < p.count; k++) if (p.getY(k) > 0.5) p.setY(k, saddle(p.getX(k), p.getZ(k)));
      wall.computeVertexNormals();
      mesh(g, wall, "#d6d9db", 0, 0, 0, { side: THREE.DoubleSide });
      const roof = new THREE.CircleGeometry(R, 36).rotateX(-Math.PI / 2).scale(sx, 1, sz);
      const q = roof.attributes.position;
      for (let k = 0; k < q.count; k++) q.setY(k, saddle(q.getX(k), q.getZ(k)) + 0.005);
      roof.computeVertexNormals();
      mesh(g, roof, "#eef0f0", 0, 0, 0, { side: THREE.DoubleSide });
      const band = new THREE.CylinderGeometry(R + 0.01, R + 0.01, 0.07, 36, 1, true).scale(sx, 1, sz);
      mesh(g, band, "#3d4f5c", 0, 0.2, 0, { side: THREE.DoubleSide });
    },
    // Feskekôrka, the fish church: a fish market hall under a steep slate roof
    feskekorka(g) {
      box(g, 0.74, 0.16, 0.44, "#efe7cf");
      gable(g, 0.5, 0.66, 0.74, "#55606a", 0, 0.16, 0);
      for (const x of [-0.371, 0.371]) {
        const end = new THREE.Shape(); end.moveTo(-0.25, 0); end.lineTo(0.25, 0); end.lineTo(0, 0.66); end.lineTo(-0.25, 0);
        const m = mesh(g, new THREE.ShapeGeometry(end), "#efe7cf", x, 0.16, 0, { side: THREE.DoubleSide });
        m.rotation.y = Math.PI / 2;
        for (const dz of [-0.08, 0, 0.08]) box(g, 0.012, 0.3 - Math.abs(dz) * 1.5, 0.04, "#2f3a44", x + Math.sign(x) * 0.002, 0.2, dz);
      }
      for (const z of [-0.23, 0.23]) box(g, 0.74, 0.02, 0.02, "#c9a24a", 0, 0.16, z); // gutters
      box(g, 0.1, 0.04, 0.012, "#c9a24a", 0.371, 0.88, 0); // the fish on the gable
    },
    // Masthugget church on its rock: brick, with the tall dark helmet over the tower
    masthugg(g) {
      box(g, 0.92, 0.16, 0.92, "#8c8a80");
      box(g, 0.36, 0.4, 0.66, "#8f4a35", 0, 0.16, 0.12);
      gable(g, 0.38, 0.2, 0.66, "#3f4a47", 0, 0.56, 0.12, true);
      box(g, 0.34, 1.0, 0.34, "#8f4a35", 0, 0.16, -0.26);
      for (const dx of [-0.07, 0.07]) box(g, 0.05, 0.22, 0.01, "#2f3a44", dx, 0.86, -0.088);
      cone(g, 0.26, 0.62, "#46524f", 0, 1.16, -0.26);
      cyl(g, 0.008, 0.008, 0.18, GOLD, 0, 1.76, -0.26, 4);
    },
    // a shipyard gantry crane over the dock (the Eriksberg crane, the Kockums crane)
    gantry(g, l) {
      const H = l.big ? 2.2 : 1.45, span = l.big ? 1.7 : 1.2, c = l.color ?? "#c63a2b";
      // two A-frame legs on the quay; the beam reaches out south over the water
      for (const z of [-0.38, 0.3]) {
        strut(g, V(-0.32, 0, z), V(0, H, z), 0.035, c);
        strut(g, V(0.32, 0, z), V(0, H, z), 0.035, c);
        box(g, 0.7, 0.06, 0.08, c, 0, 0, z);
      }
      const z0 = -0.48, zc = z0 + span / 2;
      box(g, 0.16, 0.14, span, c, 0, H, zc);
      box(g, 0.2, 0.03, span, "#3b4248", 0, H + 0.14, zc);
      const tz = z0 + span - 0.25;
      box(g, 0.2, 0.12, 0.16, "#e8e4da", 0, H - 0.12, tz); // the trolley
      cyl(g, 0.006, 0.006, H * 0.55, "#2a2f33", 0, H * 0.33, tz, 4);
      box(g, 0.06, 0.05, 0.06, "#f2a516", 0, H * 0.3, tz);
      if (l.big) box(g, 0.01, 0.1, 0.5, "#1f4e8c", 0.085, H + 0.02, zc); // the yard's name board
    },
    // Götaplatsen: the art museum's tall arcade, and Poseidon in his fountain
    poseidon(g) {
      box(g, 0.9, 0.56, 0.3, "#a9744f", 0, 0, -0.3);
      for (let x = -0.3; x <= 0.31; x += 0.15) box(g, 0.08, 0.36, 0.01, "#3a2e28", x, 0.06, -0.146);
      box(g, 0.92, 0.04, 0.32, "#8d5f41", 0, 0.56, -0.3);
      box(g, 0.9, 0.06, 0.2, "#c9c1b0", 0, 0, -0.06);
      cyl(g, 0.25, 0.27, 0.07, "#bdb6a8", 0, 0, 0.22, 20);
      cyl(g, 0.22, 0.22, 0.01, "#6fb3d0", 0, 0.07, 0.22, 20);
      cyl(g, 0.05, 0.06, 0.3, "#bdb6a8", 0, 0.07, 0.22, 8);
      cyl(g, 0.035, 0.045, 0.3, "#4f8a72", 0, 0.37, 0.22, 6);
      ball(g, 0.035, "#4f8a72", 0, 0.71, 0.22);
      strut(g, V(0.03, 0.6, 0.22), V(0.11, 0.74, 0.22), 0.012, "#4f8a72");
      box(g, 0.025, 0.08, 0.025, "#4f8a72", 0.12, 0.72, 0.22); // the fish
    },
    // Gothia Towers by Korsvägen: three glass towers
    gothia(g) {
      box(g, 0.92, 0.2, 0.92, "#c9cdd0");
      for (const [x, z, h] of [[-0.24, 0.2, 1.7], [0.22, 0.18, 2.0], [0, -0.24, 2.3]]) {
        box(g, 0.28, h, 0.28, "#3f5f78", x, 0.2, z, { metalness: 0.4, roughness: 0.3 });
        for (let y = 0.5; y < h; y += 0.3) box(g, 0.285, 0.015, 0.285, "#dfe5ea", x, 0.2 + y, z);
        box(g, 0.3, 0.05, 0.3, "#eef1f3", x, 0.2 + h, z);
      }
    },
    // Malmöhus: the low brick castle with its two round gun towers, on its green bank
    malmohus(g) {
      box(g, 0.98, 0.03, 0.98, "#7fae6a");
      box(g, 0.66, 0.42, 0.4, "#a24a35", 0, 0, -0.08);
      gable(g, 0.42, 0.18, 0.66, "#6a3a2e", 0, 0.42, -0.08);
      for (const x of [-0.36, 0.36]) {
        cyl(g, 0.17, 0.18, 0.46, "#a24a35", x, 0, 0.14, 16);
        cyl(g, 0.185, 0.185, 0.05, "#7e3a2a", x, 0.46, 0.14, 16);
      }
      windows(g, -0.22, 0.22, 0.11, 0.2, 0.122, 0.05, 0.08);
      box(g, 0.08, 0.14, 0.01, "#3b2f26", 0, 0, 0.122);
    },
    // S:t Petri church: brick gothic, the tall tower with a slim green spire
    stpetri(g) {
      box(g, 0.38, 0.5, 0.74, "#a0503a", 0, 0, 0.12);
      gable(g, 0.4, 0.24, 0.74, "#55605d", 0, 0.5, 0.12, true);
      for (const z of [-0.05, 0.12, 0.29]) for (const x of [-0.191, 0.191]) box(g, 0.01, 0.26, 0.06, "#2f3a44", x, 0.12, z);
      box(g, 0.3, 1.5, 0.3, "#a0503a", 0, 0, -0.32);
      box(g, 0.32, 0.05, 0.32, "#c9b089", 0, 1.5, -0.32);
      const s = cone(g, 0.16, 0.9, COPPER, 0, 1.55, -0.32, 8);
      s.rotation.y = Math.PI / 8;
      ball(g, 0.025, GOLD, 0, 2.48, -0.32);
    },
    // Malmö Arena in Hyllie: a dark oval with light stripes and a low dome
    arena(g) {
      const R = 0.86, sz = 0.76;
      mesh(g, new THREE.CylinderGeometry(R, R, 0.36, 36).scale(1, 1, sz), "#2f3438", 0, 0.18, 0);
      for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; box(g, 0.05, 0.3, 0.02, "#c7ccd0", Math.cos(a) * (R + 0.005), 0.03, Math.sin(a) * (R + 0.005) * sz).rotation.y = -a + Math.PI / 2; }
      mesh(g, new THREE.SphereGeometry(R, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.22, sz), "#9aa1a6", 0, 0.36, 0);
    },
    // Malmö town hall on Stortorget: three stepped gables, red tiles and two green spirelets
    radhus(g) {
      box(g, 0.92, 0.5, 0.46, "#d6c3a0");
      gable(g, 0.48, 0.26, 0.92, "#8b4a38", 0, 0.5, 0);
      for (const x of [-0.3, 0, 0.3]) {
        for (let k = 0; k < 3; k++) box(g, 0.22 - k * 0.06, 0.08, 0.03, "#e3d2b0", x, 0.5 + k * 0.08, 0.225);
        windows(g, x - 0.06, x + 0.06, 0.06, 0.28, 0.232, 0.035, 0.1);
        windows(g, x - 0.06, x + 0.06, 0.06, 0.1, 0.232, 0.035, 0.1);
      }
      for (const x of [-0.44, 0.44]) { cyl(g, 0.04, 0.04, 0.2, "#d6c3a0", x, 0.5, 0.18, 6); cone(g, 0.05, 0.22, "#5e8f7e", x, 0.7, 0.18, 6); }
    },
    // Ribersborg cold bath house: pale wooden pavilions on a pier out into the sound
    kallbad(g) {
      box(g, 1.1, 0.03, 0.12, "#8a6d4f", -0.45, -0.03, 0);
      for (let x = -0.9; x <= 0; x += 0.3) for (const z of [-0.05, 0.05]) cyl(g, 0.015, 0.015, LAND_TOP - WATER_Y + 0.02, "#5e4a38", x, -(LAND_TOP - WATER_Y), z, 4);
      box(g, 0.5, 0.03, 0.5, "#8a6d4f", -0.72, -0.03, 0);
      for (const [x, z, w] of [[-0.86, -0.12, 0.22], [-0.58, -0.12, 0.22], [-0.72, 0.13, 0.46]]) {
        box(g, w, 0.18, 0.2, "#e6efe6", x, 0, z);
        gable(g, 0.22, 0.1, w, "#5f8f86", x, 0.18, z);
      }
      for (const x of [-0.95, -0.49]) box(g, 0.02, 0.12, 0.5, "#e6efe6", x, 0, 0); // the fence round the pools
    },
    // Hyllie water tower: a white saucer on a slim stem
    watertower(g) {
      cyl(g, 0.16, 0.2, 0.08, "#c9cdd0");
      cyl(g, 0.07, 0.11, 1.25, "#e7e9ea", 0, 0.08, 0, 12);
      mesh(g, new THREE.CylinderGeometry(0.56, 0.1, 0.32, 28), "#f2f3f3", 0, 1.33 + 0.16, 0);
      cyl(g, 0.56, 0.56, 0.06, "#d9dcdd", 0, 1.65, 0, 28);
      cyl(g, 0.2, 0.25, 0.06, "#e7e9ea", 0, 1.71, 0, 16);
    },
    // Göteborg's "Lipstick" by the river, red and white
    lipstick(g) {
      for (let k = 0; k < 9; k++) box(g, 0.62, 0.26, 0.62, k % 2 ? "#f4f1ea" : "#c8352b", 0, k * 0.26, 0);
      box(g, 0.66, 0.22, 0.66, "#c8352b", 0, 2.34, 0);
    },
    // Malmö's Turning Torso: nine white cubes, each turned a little more
    torso(g) {
      for (let k = 0; k < 9; k++) {
        const r = (k / 8) * (Math.PI / 2);
        mesh(g, new THREE.BoxGeometry(0.5, 0.34, 0.5), "#eef2f4", 0, 0.2 + k * 0.36, 0).rotation.y = r;
        mesh(g, new THREE.BoxGeometry(0.52, 0.06, 0.52), "#3b5266", 0, 0.38 + k * 0.36, 0).rotation.y = r;
      }
      cyl(g, 0.06, 0.06, 3.3, "#9aa4aa", -0.28, 0, -0.28, 8);
    },
    // the big wheel (Gröna Lund, Liseberg): it turns
    wheel(g) {
      wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 6, 28), mat("#e4403a")));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.8, 0.02).translate(0, 0.4, 0), mat("#f4f1ea"));
        spoke.rotation.z = a;
        wheel.add(spoke);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), mat(["#f2a516", "#2f8ae0", "#3fb35a", "#e0559a", "#ffffff"][k % 5]));
        cab.position.set(Math.sin(-a) * 0.8, Math.cos(a) * 0.8, 0);
        cab.userData.gondola = true;
        wheel.add(cab);
      }
      wheel.position.set(0, 1.0, 0);
      g.add(wheel);
      const legs = mesh(g, new THREE.ConeGeometry(0.48, 1.0, 4, 1, true), "#f4f1ea", 0, 0.5, 0, { side: THREE.DoubleSide });
      legs.scale.set(1, 1, 0.25);
    },
  };

  // ---------------------------------------------------------------- the skyline past the map's edge
  // These stand out in the water beyond the playable map: nothing can be built there.
  const SKYLINE = {
    // Älvsborgsbron: a suspension bridge between two rocky headlands, across the river mouth
    suspension(g, s) {
      const L = s.len, deckY = 1.0, top = 3.0, pyl = L * 0.3, c = "#d9dcdc", steel = "#8d949a";
      const p = parts();
      for (const e of [-1, 1]) { // the headlands, with the anchorages the cables run into
        p.add(new THREE.BoxGeometry(2.4, LAND_TOP - WATER_Y + 0.2, 2.2), "#8c8a80", { y: (LAND_TOP - WATER_Y + 0.2) / 2, z: e * (L / 2 + 0.6) });
        p.add(new THREE.BoxGeometry(1.8, 0.12, 1.6), "#7fa86a", { y: LAND_TOP - WATER_Y + 0.26, z: e * (L / 2 + 0.6) });
        p.add(new THREE.BoxGeometry(1.0, deckY + 0.7, 0.9), "#bfc3c3", { y: (deckY + 0.7) / 2, z: e * (L / 2 + 0.1) });
        for (const x of [-0.6, 0.6]) for (const dz of [0.2, 0.6]) tree(p, x, LAND_TOP - WATER_Y + 0.32, e * (L / 2 + 0.6 + dz));
      }
      // the stiffening girder under the road: a steel box with a truss along each side
      p.add(new THREE.BoxGeometry(0.62, 0.06, L), steel, { y: deckY - 0.12 });
      truss(p, "z", -L / 2, L / 2, deckY - 0.15, deckY, 0.31, steel);
      roadDeck(p, "z", -L / 2, L / 2, deckY, 0.31, { lamps: 1.5 });
      for (const e of [-1, 1]) {
        for (const x of [-0.36, 0.36]) {
          p.add(new THREE.BoxGeometry(0.16, top, 0.16), c, { x, y: top / 2, z: e * pyl });
          p.add(new THREE.BoxGeometry(0.22, 0.3, 0.22), "#bfc3c3", { x, y: 0.15, z: e * pyl }); // the foot in the water
        }
        for (const y of [deckY - 0.2, top - 0.9, top - 0.2]) p.add(new THREE.BoxGeometry(0.88, 0.1, 0.12), c, { y, z: e * pyl });
        p.add(new THREE.BoxGeometry(0.06, 0.06, 0.06), "#e4403a", { x: 0.36, y: top + 0.03, z: e * pyl }); // aircraft warning lamps
        p.add(new THREE.BoxGeometry(0.06, 0.06, 0.06), "#e4403a", { x: -0.36, y: top + 0.03, z: e * pyl });
        for (const z of [e * (pyl + 1.6), e * (pyl + 3)]) if (Math.abs(z) < L / 2) for (const x of [-0.2, 0.2]) p.add(new THREE.BoxGeometry(0.16, deckY - 0.15, 0.2), c, { x, y: (deckY - 0.15) / 2, z });
      }
      for (const x of [-0.36, 0.36]) {
        // the main cables: sagging between the towers, straight down to the anchors beyond
        const pts = [V(x, deckY + 0.6, -L / 2)];
        for (let k = 0; k <= 16; k++) { const t = k / 16, z = -pyl + t * 2 * pyl; pts.push(V(x, top - (1 - (2 * t - 1) ** 2) * (top - deckY - 0.15), z)); }
        pts.push(V(x, deckY + 0.6, L / 2));
        p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.025, 4), steel);
        for (let z = -pyl + 0.4; z < pyl - 0.2; z += 0.4) {
          const t = (z + pyl) / (2 * pyl), y = top - (1 - (2 * t - 1) ** 2) * (top - deckY - 0.15);
          p.add(new THREE.BoxGeometry(0.01, y - deckY - 0.1, 0.01), steel, { x, y: (y + deckY + 0.1) / 2, z });
        }
      }
      g.add(new THREE.Mesh(p.merge(), vcMat));
      // cars both ways over the river
      for (let k = 0; k < 6; k++) {
        const dir = k % 2 ? 1 : -1;
        mover(g, carGeo(["#e4403a", "#f4f1ea", "#2f8ae0", "#3a3f44", "#f2a516", "#3fb35a"][k], "z"), "z", -L / 2 - 0.2, L / 2 + 0.2, dir, 0.022 + (k % 3) * 0.004, k / 6, { x: dir * 0.14 * (k % 3 ? 1 : 0.5) + dir * 0.02, y: deckY + 0.04 });
      }
    },
    // the Öresund bridge: the motorway on top, the railway inside the steel truss below it, low piers
    // all the way out and the cable-stayed span with its two tall pylons. Trains to Copenhagen run under
    // the cars, coming out of the tunnel mouth at the shore.
    cablestay(g, s) {
      const L = s.len, c = "#c9cdd0", steel = "#aab2b8", rise = 4, H = 3.6;
      const base = -(LAND_TOP - WATER_Y); // the water, in this group (it stands on the land)
      const roadY = 0.68, railY = 0.3, half = 0.31;
      const p = parts();
      // the road climbs from the street onto the bridge
      const slope = Math.atan2(roadY, rise), rampLen = Math.hypot(rise, roadY);
      p.add(new THREE.BoxGeometry(rampLen, 0.08, half * 2), "#9aa1a6", { x: -rise / 2, y: roadY / 2 - 0.04, rz: -slope });
      p.add(new THREE.BoxGeometry(rampLen, 0.006, half * 2 - 0.04), "#555b60", { x: -rise / 2, y: roadY / 2 + 0.003, rz: -slope });
      for (const z of [-half + 0.01, half - 0.01]) {
        p.add(new THREE.BoxGeometry(rampLen, 0.012, 0.012), "#e3e6e8", { x: -rise / 2, y: roadY / 2 + 0.07, z, rz: -slope });
        for (let x = -0.1; x > -rise; x -= 0.2) p.add(new THREE.BoxGeometry(0.014, 0.07, 0.014), "#c3c8cc", { x, y: (roadY * -x) / rise + 0.035, z });
      }
      for (let k = 1; k < rise / 0.8; k++) p.add(new THREE.BoxGeometry(0.16, roadY * (k * 0.8) / rise - base, 0.3), c, { x: -k * 0.8, y: (roadY * (k * 0.8) / rise + base) / 2 - 0.04 });
      // the abutment at the end of the ramp: the railway comes out of its tunnel here
      p.add(new THREE.BoxGeometry(0.7, roadY - base, 0.8), "#bfc3c3", { x: -rise + 0.25, y: (roadY + base) / 2 - 0.04 });
      for (const z of [-0.12, 0.12]) p.add(new THREE.BoxGeometry(0.02, 0.2, 0.18), "#1f2428", { x: -rise - 0.1, y: railY + 0.1, z });
      // the deck: road slab on top, rail slab below, a truss down each side between them
      const x0 = -rise - 0.1, x1 = -L;
      const mid = (x0 + x1) / 2, len = x0 - x1;
      p.add(new THREE.BoxGeometry(len, 0.08, half * 2), "#9aa1a6", { x: mid, y: roadY - 0.04 });
      p.add(new THREE.BoxGeometry(len, 0.06, half * 2), "#8a9296", { x: mid, y: railY - 0.03 });
      truss(p, "x", x1, x0, railY, roadY - 0.08, half, steel);
      roadDeck(p, "x", x1, x0, roadY, half, { lamps: 2 });
      // two tracks inside, rails and sleepers
      for (const z of [-0.12, 0.12]) {
        for (const dz of [-0.035, 0.035]) p.add(new THREE.BoxGeometry(len, 0.012, 0.012), "#5d646a", { x: mid, y: railY + 0.02, z: z + dz });
        for (let x = x0 - 0.1; x > x1; x -= 0.3) p.add(new THREE.BoxGeometry(0.04, 0.008, 0.11), "#6d5a48", { x, y: railY + 0.006, z });
      }
      // piers all the way out
      for (let x = -rise - 1; x > -L; x -= 2) {
        p.add(new THREE.BoxGeometry(0.22, railY - 0.06 - base, 0.5), c, { x, y: (railY - 0.06 + base) / 2 });
        p.add(new THREE.BoxGeometry(0.34, 0.06, 0.6), "#bfc3c3", { x, y: base + 0.03 });
      }
      // the cable-stayed span: two pylons, each a pair of tall legs, and fans of stays
      const p1 = -rise - L * 0.25, p2 = p1 - L * 0.22;
      for (const px of [p1, p2]) {
        for (const z of [-0.4, 0.4]) {
          p.add(new THREE.BoxGeometry(0.2, H, 0.16), c, { x: px, y: base + H / 2, z });
          p.add(new THREE.BoxGeometry(0.07, 0.07, 0.07), "#e4403a", { x: px, y: base + H + 0.035, z });
        }
        p.add(new THREE.BoxGeometry(0.22, 0.14, 0.96), c, { x: px, y: railY - 0.13 });
        p.add(new THREE.BoxGeometry(0.4, 0.08, 1.0), "#bfc3c3", { x: px, y: base + 0.04 });
        for (const z of [-0.36, 0.36]) for (let k = 1; k <= 8; k++) for (const dir of [-1, 1]) {
          const a = V(px, base + H - 0.12 - k * 0.11, z), b = V(px + dir * k * 0.55, roadY + 0.04, z * 0.85);
          const d = new THREE.Vector3().subVectors(b, a), l = d.length();
          const geo = new THREE.CylinderGeometry(0.007, 0.007, l, 3);
          geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
          p.add(geo, "#7d858b", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
        }
      }
      g.add(new THREE.Mesh(p.merge(), vcMat));
      // the Öresund trains, both ways, inside the truss; and cars on the motorway above
      for (const [z, dir, phase] of [[0.12, -1, 0], [-0.12, 1, 0.5]]) mover(g, oresundTrain(), "x", x1 - 1, x0 + 0.2, dir, 0.018, phase, { y: railY + 0.012, z, hideAbove: x0 - 0.05 });
      for (let k = 0; k < 8; k++) {
        const dir = k % 2 ? 1 : -1;
        mover(g, carGeo(["#e4403a", "#f4f1ea", "#2f8ae0", "#3a3f44", "#f2a516", "#3fb35a", "#9b59d0", "#f4f1ea"][k], "x"), "x", x1 - 0.5, 0.6, dir, 0.012 + (k % 4) * 0.002, k / 8, { z: -dir * (k % 4 < 2 ? 0.08 : 0.2), y: roadY, ramp: { rise, top: roadY } });
      }
    },
  };

  // How much taller than the model each one stands, so it rises over the five- and six-storey blocks
  // round it (the footprint stays on its own tile).
  const TALL = {
    tower: 1.1, palace: 1.6, kaknas: 1.15, riddarholmen: 1.4, vasa: 1.5, kistatower: 1.15, katarina: 2.1,
    eastindia: 1.8, scandinavium: 1.3, feskekorka: 1.3, masthugg: 1.5, gantry: 1.7, poseidon: 1.7, gothia: 1.25,
    malmohus: 1.6, stpetri: 1.4, arena: 1.4, radhus: 1.8, watertower: 1.4,
  };
  /** What's on the map now: the city, and which of its landmarks stand (older saves may lack some). */
  const keyOf = () => CITY.id + ":" + LANDMARKS.map((l, k) => (ctx.st?.landmark?.[l.y * W + l.x] === k || !ctx.st ? 1 : 0)).join("") + megaKey();
  // ---------------------------------------------------------------- megaprojects
  // While one is being built: hoardings, a hole, a tall yellow crane. Once open, a new landmark.
  const MEGA = {
    site(g) {
      box(g, 0.8, 0.02, 0.8, "#8a6f52", 0, 0, 0); // the dug-out ground
      for (const [w, d, x, z] of [[0.92, 0.03, 0, 0.45], [0.92, 0.03, 0, -0.45], [0.03, 0.92, 0.45, 0], [0.03, 0.92, -0.45, 0]]) box(g, w, 0.12, d, "#e9e4d8", x, 0, z); // the hoardings
      for (const x of [-0.3, 0, 0.3]) box(g, 0.2, 0.05, 0.005, "#c8352b", x, 0.05, 0.453); // a red band with the project's name
      box(g, 0.05, 1.5, 0.05, "#f2b705", 0.25, 0, 0.2); // the crane's mast
      box(g, 0.9, 0.04, 0.04, "#f2b705", 0.05, 1.5, 0.2); // its jib
      box(g, 0.12, 0.08, 0.08, "#3d454c", 0.5, 1.46, 0.2); // the counterweight
      box(g, 0.006, 0.6, 0.006, "#2a2f33", -0.3, 0.9, 0.2); // the hook's cable
      box(g, 0.3, 0.25, 0.3, "#9aa4aa", -0.15, 0, -0.1); // the first floors, in grey concrete
    },
    // a glass station entrance with a white arching canopy (the rail tunnels, the new tunnelbana)
    pavilion(g) {
      box(g, 0.9, 0.02, 0.9, "#d6d0c4", 0, 0, 0);
      box(g, 0.6, 0.28, 0.4, "#9cc2de", 0, 0, 0, { transparent: true, opacity: 0.75, metalness: 0.2, roughness: 0.1 });
      for (let k = 0; k < 9; k++) { const a = Math.PI * (k / 8); box(g, 0.86, 0.02, 0.12, "#f4f4ef", 0, 0.28 + Math.sin(a) * 0.14, Math.cos(a) * 0.36); }
      box(g, 0.04, 0.5, 0.04, "#3d454c", 0.38, 0, 0.38);
      box(g, 0.12, 0.12, 0.02, "#1f5fae", 0.38, 0.5, 0.38);
    },
    // a long low terminal with a sawtooth roof and a glass front (Slussen, Hisingsbron, the new trams)
    terminal(g) {
      box(g, 0.9, 0.22, 0.6, "#c9c2b4", 0, 0, 0);
      box(g, 0.9, 0.16, 0.02, "#9cc2de", 0, 0.03, 0.305, { metalness: 0.2, roughness: 0.15 });
      for (let k = 0; k < 5; k++) box(g, 0.18, 0.07, 0.6, k % 2 ? "#e8e3d6" : "#7f8a91", -0.36 + k * 0.18, 0.22, 0);
      box(g, 0.9, 0.02, 0.2, "#f4f4ef", 0, 0.18, 0.4);
    },
    // a concert hall: stacked, offset boxes in bronze and glass
    concert(g) {
      box(g, 0.8, 0.3, 0.6, "#8a6a48", 0, 0, 0);
      box(g, 0.6, 0.25, 0.5, "#b08a5a", 0.08, 0.3, -0.04);
      box(g, 0.4, 0.3, 0.35, "#d9c7a6", -0.12, 0.55, 0.04);
      box(g, 0.82, 0.1, 0.02, "#9cc2de", 0, 0.08, 0.305);
    },
    // an eco quarter: three small blocks with green roofs, solar panels and trees between
    eco(g) {
      for (const [x, z, h] of [[-0.25, -0.2, 0.45], [0.22, -0.18, 0.6], [0, 0.25, 0.35]]) {
        box(g, 0.34, h, 0.3, "#c9a77f", x, 0, z);
        box(g, 0.36, 0.03, 0.32, "#5f9b4c", x, h, z);
        box(g, 0.14, 0.01, 0.12, "#2f3e5a", x + 0.06, h + 0.04, z);
      }
      for (const [x, z] of [[0.3, 0.3], [-0.35, 0.3]]) { cyl(g, 0.012, 0.016, 0.1, "#6b4a2e", x, 0, z, 5); ball(g, 0.07, "#4f8f3f", x, 0.15, z); }
    },
    // a cable car: a tall pylon, a station hut and a red gondola on its way
    cable(g) {
      box(g, 0.5, 0.2, 0.35, "#e8e3d6", -0.2, 0, 0);
      box(g, 0.52, 0.03, 0.37, "#c8352b", -0.2, 0.2, 0);
      box(g, 0.06, 1.6, 0.06, "#9aa4aa", 0.3, 0, 0);
      box(g, 0.3, 0.04, 0.06, "#9aa4aa", 0.3, 1.6, 0);
      box(g, 0.004, 0.004, 0.9, "#2a2f33", 0.18, 1.58, 0);
      box(g, 0.004, 0.004, 0.9, "#2a2f33", 0.42, 1.58, 0);
      box(g, 0.1, 0.09, 0.09, "#c8352b", 0.18, 1.4, -0.25);
      box(g, 0.004, 0.14, 0.004, "#2a2f33", 0.18, 1.49, -0.25);
    },
  };
  /** The megaprojects' lots: a site while building, the new landmark when open. */
  function megaKey() { return JSON.stringify(Object.entries(ctx.st?.megaprojects ?? {}).map(([id, q]) => [id, q.site, q.done])); }
  function buildMegaprojects(g) {
    const list = ctx.megaList?.() ?? [];
    for (const [id, q] of Object.entries(ctx.st?.megaprojects ?? {})) {
      if (q.site == null) continue;
      const p = list.find((x) => x.id === id);
      const make = q.done ? MEGA[p?.model] : MEGA.site;
      if (!make) continue;
      const grp = new THREE.Group();
      make(grp);
      const [x, z] = toWorld(q.site % W, Math.floor(q.site / W));
      grp.position.set(x, LAND_TOP, z);
      g.add(grp);
    }
  }
  function buildLandmarks() {
    if (landmarkGroup) {
      ctx.world.remove(landmarkGroup);
      landmarkGroup.traverse((o) => o.geometry?.dispose());
    }
    wheel = null;
    movers = [];
    landmarkKey = keyOf();
    const g = new THREE.Group();
    landmarkGroup = g;
    LANDMARKS.forEach((l, k) => {
      if (ctx.st?.landmark && ctx.st.landmark[l.y * W + l.x] !== k) return; // not built in this save
      const make = MODELS[l.type];
      if (!make) return;
      const grp = new THREE.Group();
      make(grp, l);
      grp.scale.y = TALL[l.type] ?? 1;
      const [x, z] = toWorld(l.x, l.y);
      grp.position.set(x, LAND_TOP, z);
      g.add(grp);
    });
    buildMegaprojects(g);
    for (const s of CITY.skyline ?? []) {
      const make = SKYLINE[s.type];
      if (!make) continue;
      const grp = new THREE.Group();
      make(grp, s);
      const [x, z] = toWorld(s.x, s.y);
      grp.position.set(x, s.type === "cablestay" ? LAND_TOP : WATER_Y, z);
      g.add(grp);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // floodlights at night: warm pools of light at the foot of every landmark and up its face,
    // and coloured bulbs round the big wheel
    const pts = [], cols = [], c = new THREE.Color();
    g.updateMatrixWorld(true);
    for (const grp of g.children) {
      const box = new THREE.Box3().setFromObject(grp);
      if (!isFinite(box.min.x)) continue;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, rx = (box.max.x - box.min.x) / 2, rz = (box.max.z - box.min.z) / 2, top = box.max.y;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        pts.push(cx + Math.cos(a) * rx * 0.9, LAND_TOP + 0.12, cz + Math.sin(a) * rz * 0.9); c.set("#ffd79a"); cols.push(c.r, c.g, c.b);
        pts.push(cx + Math.cos(a) * rx * 0.6, LAND_TOP + (top - LAND_TOP) * 0.55, cz + Math.sin(a) * rz * 0.6); c.set("#fff1d0"); cols.push(c.r * 0.7, c.g * 0.7, c.b * 0.7);
      }
    }
    if (wheel && ctx.glowTex) {
      // bulbs on the rim, turning with it
      const wp = [], wc = [];
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; wp.push(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0); c.set(["#ff6b5a", "#ffd24a", "#7fd0ff", "#a8f08a"][k % 4]); wc.push(c.r, c.g, c.b); }
      const wg = new THREE.BufferGeometry();
      wg.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3));
      wg.setAttribute("color", new THREE.Float32BufferAttribute(wc, 3));
      const bulbs = new THREE.Points(wg, lightMat);
      bulbs.frustumCulled = false;
      wheel.add(bulbs);
    }
    if (pts.length && ctx.glowTex) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      lights = new THREE.Points(geo, lightMat);
      lights.frustumCulled = false;
      g.add(lights);
    }
    ctx.world.add(g);
  }
  let lights = null;
  const lightMat = new THREE.PointsMaterial({ size: 0.55, map: ctx.glowTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  function setGlow(v) { lightMat.opacity = v * 0.75; }

  return {
    get group() { return landmarkGroup; },
    buildLandmarks,
    setGlow,
    keyOf,
    updateSkyline,
    get wheel() { return wheel; }, set wheel(v) { wheel = v; },
    get landmarkKey() { return landmarkKey; },
  };
}
