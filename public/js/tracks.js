// track geometry (double track)
import * as THREE from "three";
import { parts, LANE, colored, PITCH, DROP, toWorld, WATER_Y, LAND_TOP, ELEV, PITCH_UP } from "./geo.js";
import { N, E, S, WEST, HAS, TUNNEL, isWater, idx, stationAt, bitsAt, linkOf, isLevelCrossing, crossingsBusy } from "./world.js";
import { W, H, ZONE } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTracks(ctx) {
  // ---------------------------------------------------------------- track geometry (double track)
  const BALLAST = "#8d877e", SLEEPER = "#6b4f3a", RAIL = "#cfd6dc", STREETBED = "#8f9394", GROOVE = "#5d6366";

  function laneStraight(p, x0, x1, z, street) {
    const len = x1 - x0, cx = (x0 + x1) / 2;
    if (street) {
      p.add(new THREE.BoxGeometry(len, 0.012, 0.26), STREETBED, { x: cx, y: 0.006, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(len, 0.02, 0.02), GROOVE, { x: cx, y: 0.016, z: z + dz });
    } else {
      p.add(new THREE.BoxGeometry(len, 0.045, 0.27), BALLAST, { x: cx, y: 0.0225, z });
      for (let s = x0 + 0.06; s < x1; s += 0.125) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: s, y: 0.056, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(len, 0.028, 0.022), RAIL, { x: cx, y: 0.075, z: z + dz });
    }
  }
  function laneArc(p, radius, street) {
    // quarter circle around (-0.5, 0.5) from the west edge (angle -90°) to the south edge (0°)
    const n = 10, cx = -0.5, cz = 0.5;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = -Math.PI / 2 + ((k + 1) / n) * (Math.PI / 2), am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am)); // box X axis along the tangent
      const at = (rad) => ({ x: cx + rad * Math.cos(am), z: cz + rad * Math.sin(am) });
      const chord = (rad) => 2 * rad * Math.sin((a1 - a0) / 2) + 0.004;
      if (street) {
        const b = at(radius);
        p.add(new THREE.BoxGeometry(chord(radius), 0.012, 0.26), STREETBED, { x: b.x, y: 0.006, z: b.z, ry });
        for (const dr of [-0.07, 0.07]) { const q = at(radius + dr); p.add(new THREE.BoxGeometry(chord(radius + dr), 0.02, 0.02), GROOVE, { x: q.x, y: 0.016, z: q.z, ry }); }
      } else {
        const b = at(radius);
        p.add(new THREE.BoxGeometry(chord(radius) + 0.01, 0.045, 0.27), BALLAST, { x: b.x, y: 0.0225, z: b.z, ry });
        if (k % 2 === 0) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: b.x, y: 0.056, z: b.z, ry });
        for (const dr of [-0.07, 0.07]) { const q = at(radius + dr); p.add(new THREE.BoxGeometry(chord(radius + dr), 0.028, 0.022), RAIL, { x: q.x, y: 0.075, z: q.z, ry }); }
      }
    }
  }
  const GEO = {};
  for (const street of [false, true]) {
    const key = street ? "street" : "ballast";
    GEO[key + "Half"] = (() => { const p = parts(); for (const z of [-LANE, LANE]) laneStraight(p, 0, 0.5, z, street); return p.merge(); })();
    GEO[key + "Arc"] = (() => { const p = parts(); laneArc(p, 0.5 - LANE, street); laneArc(p, 0.5 + LANE, street); return p.merge(); })();
  }
  GEO.buffer = (() => {
    const p = parts();
    for (const z of [-LANE, LANE]) {
      p.add(new THREE.BoxGeometry(0.06, 0.1, 0.24), "#e4403a", { x: -0.02, y: 0.1, z });
      p.add(new THREE.BoxGeometry(0.062, 0.03, 0.242), "#ffffff", { x: -0.02, y: 0.11, z });
    }
    return p.merge();
  })();
  GEO.deck = colored(new THREE.BoxGeometry(1.0, 0.1, 0.9).translate(0, -0.05, 0), "#d7cfc0");
  GEO.deckSquare = colored(new THREE.BoxGeometry(1.0, 0.1, 1.0).translate(0, -0.05, 0), "#d7cfc0");
  GEO.pillar = colored(new THREE.CylinderGeometry(0.07, 0.09, 1, 6).translate(0, 0.5, 0), "#e8e2d6");
  GEO.railing = (() => {
    const p = parts();
    for (const z of [-0.43, 0.43]) {
      p.add(new THREE.BoxGeometry(1.0, 0.025, 0.025), "#f4f1ea", { y: 0.13, z });
      for (const x of [-0.375, -0.125, 0.125, 0.375]) p.add(new THREE.BoxGeometry(0.02, 0.13, 0.02), "#f4f1ea", { x, y: 0.065, z });
    }
    return p.merge();
  })();
  GEO.dash = (() => { const p = parts(); for (const x of [0.12, 0.37]) p.add(new THREE.BoxGeometry(0.14, 0.006, 0.07), "#3c4248", { x, y: 0.003 }); return p.merge(); })();
  GEO.portal = (() => {
    // Where a bridge runs into a tunnel: a granite knoll (think Slussen and the Södermalm cliffs)
    // with the tunnel mouth in its face at the west edge (x = -0.5), opening towards -X.
    const p = parts();
    const rock = "#9b958b", rockDark = "#878177";
    p.add(new THREE.CylinderGeometry(0.5, 0.66, 0.62, 7), rock, { x: 0.14, y: 0.31 });
    p.add(new THREE.CylinderGeometry(0.36, 0.5, 0.2, 6), rockDark, { x: 0.22, y: 0.7, z: 0.08, ry: 0.4 });
    p.add(new THREE.CylinderGeometry(0.46, 0.52, 0.05, 7), "#7fb86a", { x: 0.14, y: 0.635 });
    p.add(new THREE.CylinderGeometry(0.3, 0.36, 0.05, 6), "#8fc27a", { x: 0.22, y: 0.81, z: 0.08, ry: 0.4 });
    for (const [x, z, s] of [[0.3, -0.2, 1], [0.05, 0.3, 0.8], [0.35, 0.3, 0.9]]) {
      p.add(new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.14 * s, 5), "#7a5a3a", { x, y: 0.66 + 0.07 * s, z });
      p.add(new THREE.IcosahedronGeometry(0.13 * s, 0), "#4f9d4a", { x, y: 0.66 + 0.2 * s, z });
    }
    // concrete portal and the dark mouth
    p.add(new THREE.BoxGeometry(0.08, 0.56, 0.9), "#c9c3b7", { x: -0.46, y: 0.28 });
    p.add(new THREE.BoxGeometry(0.1, 0.06, 0.96), "#b3ada1", { x: -0.47, y: 0.57 });
    p.add(new THREE.BoxGeometry(0.02, 0.46, 0.74), "#12161a", { x: -0.505, y: 0.23 });
    return p.merge();
  })();
  const dashMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false });

  let trackGroup = null;
  const ROT = { E: 0, N: Math.PI / 2, W: Math.PI, S: -Math.PI / 2 };
  const BIT = { N, E, S, W: WEST };
  // corner piece base joins W and S; each step of -90° rotates it clockwise
  const CORNERS = [[["W", "S"], 0], [["N", "W"], -Math.PI / 2], [["E", "N"], -Math.PI], [["S", "E"], Math.PI / 2]];

  // open cutting where track ramps down to a tunnel mouth; local +X points at the mouth
  GEO.trough = (() => {
    const p = parts();
    const run = 1 / Math.cos(PITCH);
    p.add(new THREE.BoxGeometry(run, 0.04, 0.9), "#9b958a", { y: -DROP / 2 - 0.02, rz: -PITCH });
    for (const z of [-0.47, 0.47]) {
      p.add(new THREE.BoxGeometry(1.0, DROP + 0.05, 0.05), "#cfc9bd", { y: (-DROP + 0.05) / 2, z });
      p.add(new THREE.BoxGeometry(1.0, 0.03, 0.09), "#e4dfd5", { y: 0.04, z });
    }
    p.add(new THREE.BoxGeometry(0.07, DROP + 0.16, 1.0), "#bdb7ab", { x: 0.535, y: (-DROP + 0.16) / 2 });
    p.add(new THREE.BoxGeometry(0.02, 0.5, 0.82), "#15191c", { x: 0.495, y: -DROP + 0.25 });
    p.add(new THREE.BoxGeometry(0.09, 0.05, 1.04), "#a39d91", { x: 0.535, y: 0.17 });
    return p.merge();
  })();

  // the ramp up to a viaduct: a concrete embankment that climbs the whole tile; local +X points up the ramp
  GEO.rampUp = (() => {
    const p = parts();
    for (let k = 0; k < 4; k++) {
      const h = ELEV * (k + 0.5) / 4 - 0.04;
      p.add(new THREE.BoxGeometry(0.25, h, 0.66), "#cfc9bd", { x: -0.5 + (k + 0.5) * 0.25, y: h / 2 });
    }
    p.add(new THREE.BoxGeometry(1 / Math.cos(PITCH_UP), 0.05, 0.74), "#bdb7ab", { y: ELEV / 2 - 0.035, rz: PITCH_UP });
    return p.merge();
  })();
  GEO.highDeck = colored(new THREE.BoxGeometry(1.0, 0.12, 0.74).translate(0, -0.06, 0), "#cfc9bd");
  GEO.highDeckSquare = colored(new THREE.BoxGeometry(1.0, 0.12, 1.0).translate(0, -0.06, 0), "#cfc9bd");

  // ---------------------------------------------------------------- level crossings
  // Where railway crosses a street: a boom on each side of the rails, red and white, with red lamps.
  // They swing down while a train or tram is near, and cars wait at them.
  const boomPostGeo = (() => {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 6), "#e9e6df", { y: 0.15 });
    p.add(new THREE.BoxGeometry(0.06, 0.05, 0.05), "#2a2f33", { y: 0.26 });
    // the St Andrew's cross on top
    p.add(new THREE.BoxGeometry(0.16, 0.025, 0.006), "#e9e6df", { y: 0.33, rz: Math.PI / 4 });
    p.add(new THREE.BoxGeometry(0.16, 0.025, 0.006), "#e9e6df", { y: 0.33, rz: -Math.PI / 4 });
    return p.merge();
  })();
  const boomArmGeo = (() => {
    const p = parts();
    for (let k = 0; k < 6; k++) p.add(new THREE.BoxGeometry(0.075, 0.022, 0.022), k % 2 ? "#e9e6df" : "#d23b33", { x: 0.04 + k * 0.075 });
    return p.merge();
  })();
  const boomLampMat = new THREE.MeshBasicMaterial({ color: "#ff3b2f" });
  const boomLampGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
  let booms = [];
  const boomsDown = new Set();
  function buildBooms(group) {
    booms = [];
    for (let i = 0; i < W * H; i++) {
      if (!isLevelCrossing(ctx.st, i)) continue;
      const tx = i % W, ty = (i / W) | 0, [wx, wz] = toWorld(tx, ty);
      const ns = (bitsAt(ctx.st, i, 0) & (N | S)) !== 0; // rails run north–south, the street east–west
      const g = new THREE.Group();
      g.position.set(wx, LAND_TOP, wz);
      g.rotation.y = ns ? 0 : Math.PI / 2;
      const arms = [], lamps = [];
      // one on each side of the rails, each closing its own half of the street
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(boomPostGeo, ctx.vcMat);
        post.position.set(side * 0.4, 0, side * 0.44);
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.4, 0.26, side * 0.44);
        pivot.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; // the arm reaches across the carriageway
        const arm = new THREE.Mesh(boomArmGeo, ctx.vcMat);
        pivot.add(arm);
        const lamp = new THREE.Mesh(boomLampGeo, boomLampMat);
        lamp.position.set(side * 0.4, 0.22, side * 0.44 - side * 0.03);
        lamp.visible = false;
        g.add(post, pivot, lamp);
        arms.push(pivot);
        lamps.push(lamp);
      }
      group.add(g);
      booms.push({ i, arms, lamps, a: 0 });
    }
  }
  /** Swing the booms: down (and the lamps blinking) while a vehicle is near. Cars read boomsDown. */
  function updateBooms(t, dt) {
    if (!booms.length || !ctx.st) { boomsDown.clear(); return; }
    const busy = crossingsBusy(ctx.st);
    boomsDown.clear();
    const blink = Math.floor(t * 2.4) % 2 === 0;
    for (const b of booms) {
      const want = busy.has(b.i) ? 1 : 0;
      b.a += Math.max(-dt * 1.2, Math.min(dt * 1.6, want - b.a));
      if (want || b.a > 0.05) boomsDown.add(b.i);
      for (const p of b.arms) p.rotation.z = (1 - b.a) * (Math.PI / 2) * 0.95; // upright when open, flat across when shut
      for (const [k, l] of b.lamps.entries()) l.visible = want > 0 && (k % 2 === 0 ? blink : !blink);
    }
  }

  function buildTrack() {
    if (trackGroup) ctx.world.remove(trackGroup);
    trackGroup = new THREE.Group();
    buildBooms(trackGroup);
    const lists = {};
    // o: { ry, sy, sx, pitch }
    const add = (key, x, y, z, ry = 0, o = {}) => (lists[key] ??= []).push([x, y, z, ry, o.sy ?? 1, o.sx ?? 1, o.pitch ?? 0]);
    const OPP = { N: "S", S: "N", E: "W", W: "E" };
    for (let i = 0; i < W * H; i++) {
      const t = ctx.st.track[i];
      if (!(t & HAS)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const [wx, wz] = toWorld(tx, ty);
      const dirs = ["N", "E", "S", "W"].filter((d) => t & BIT[d]);
      if (t & TUNNEL) {
        const yy = isWater(ctx.st, i) ? WATER_Y + 0.04 : LAND_TOP + 0.002;
        for (const d of dirs) add("dash", wx, yy, wz, ROT[d]);
        // a bridge running straight into a tunnel: the mouth sits in a granite knoll
        for (const d of dirs) {
          const r = linkOf(ctx.st, i, 1, BIT[d]);
          if (r && r.level === 0 && !ctx.ramps.has(r.n)) add("portal", wx, LAND_TOP, wz, ROT[d] + Math.PI);
        }
        continue;
      }
      // a tunnel under this street track: the same, below it
      const below = bitsAt(ctx.st, i, 1);
      if (below & HAS) for (const d of ["N", "E", "S", "W"]) {
        if (!(below & BIT[d])) continue;
        const r = linkOf(ctx.st, i, 1, BIT[d]);
        if (r && r.level === 0 && !ctx.ramps.has(r.n)) add("portal", wx, LAND_TOP, wz, ROT[d] + Math.PI);
      }
      const wet = isWater(ctx.st, i);
      const street = !wet && ctx.st.zone[i] === ZONE.STREET;
      const k = street ? "street" : "ballast";
      const y = LAND_TOP;
      const has = (d) => dirs.includes(d);
      const station = stationAt(ctx.st, tx, ty);
      const straightNS = has("N") && has("S"), straightEW = has("E") && has("W");
      if (ctx.rampsUp.has(i)) {
        // straight ramp up onto the viaduct
        const to = Object.keys(BIT).find((d) => BIT[d] === ctx.rampsUp.get(i));
        add("rampUp", wx, y, wz, ROT[to]);
        const sx = 1 / Math.cos(PITCH_UP);
        add("ballastHalf", wx, y + ELEV / 2, wz, ROT[to], { pitch: PITCH_UP, sx });
        add("ballastHalf", wx, y + ELEV / 2, wz, ROT[OPP[to]], { pitch: -PITCH_UP, sx });
        continue;
      }
      if (ctx.ramps.has(i)) {
        // straight ramp down to the tunnel mouth
        const to = Object.keys(BIT).find((d) => BIT[d] === ctx.ramps.get(i));
        add("trough", wx, y, wz, ROT[to]);
        const sx = 1 / Math.cos(PITCH);
        add("ballastHalf", wx, y - DROP / 2, wz, ROT[to], { pitch: -PITCH, sx });
        add("ballastHalf", wx, y - DROP / 2, wz, ROT[OPP[to]], { pitch: PITCH, sx });
        continue;
      }
      if (dirs.length === 2 && !straightNS && !straightEW) {
        const c = CORNERS.find(([pair]) => has(pair[0]) && has(pair[1]));
        add(k + "Arc", wx, y, wz, c[1]);
      } else if (dirs.length === 3) {
        // T junction: the through route straight, the branch curving off both ways
        const through = straightNS ? ["N", "S"] : ["E", "W"];
        for (const d of through) add(k + "Half", wx, y, wz, ROT[d]);
        for (const [pair, ry] of CORNERS) if (has(pair[0]) && has(pair[1])) add(k + "Arc", wx, y, wz, ry);
      } else {
        for (const d of dirs) add(k + "Half", wx, y, wz, ROT[d]);
        if (dirs.length === 1) add("buffer", wx, y, wz, ROT[dirs[0]]);
      }
      if (wet) {
        const horiz = straightEW && !has("N") && !has("S");
        const vert = straightNS && !has("E") && !has("W");
        const slim = (horiz || vert) && !station;
        add(slim ? "deck" : "deckSquare", wx, y, wz, vert ? Math.PI / 2 : 0);
        for (const off of [-0.3, 0.3]) {
          const px = vert ? wx : wx + off, pz = vert ? wz + off : wz;
          add("pillar", px, -0.9, pz, 0, { sy: y - 0.1 + 0.9 });
        }
        if (slim) add("railing", wx, y, wz, vert ? Math.PI / 2 : 0);
      }
    }
    // the viaduct level: the same rails up on a deck, on pillars. Over a street the pillars stand at
    // its edges so the trams and cars pass underneath; elsewhere, like a bridge, along the middle
    for (let i = 0; i < W * H; i++) {
      const t = bitsAt(ctx.st, i, 2);
      if (!(t & HAS)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const [wx, wz] = toWorld(tx, ty);
      const dirs = ["N", "E", "S", "W"].filter((d) => t & BIT[d]);
      const has = (d) => dirs.includes(d);
      const y = LAND_TOP + ELEV;
      const straightNS = has("N") && has("S"), straightEW = has("E") && has("W");
      if (dirs.length === 2 && !straightNS && !straightEW) {
        const c = CORNERS.find(([pair]) => has(pair[0]) && has(pair[1]));
        add("ballastArc", wx, y, wz, c[1]);
      } else if (dirs.length === 3) {
        const through = straightNS ? ["N", "S"] : ["E", "W"];
        for (const d of through) add("ballastHalf", wx, y, wz, ROT[d]);
        for (const [pair, ry] of CORNERS) if (has(pair[0]) && has(pair[1])) add("ballastArc", wx, y, wz, ry);
      } else {
        for (const d of dirs) add("ballastHalf", wx, y, wz, ROT[d]);
        if (dirs.length === 1) add("buffer", wx, y, wz, ROT[dirs[0]]);
      }
      const vert = straightNS && !has("E") && !has("W"), horiz = straightEW && !has("N") && !has("S");
      const slim = (vert || horiz) && !stationAt(ctx.st, tx, ty, 2);
      add(slim ? "highDeck" : "highDeckSquare", wx, y, wz, vert ? Math.PI / 2 : 0);
      if (slim) add("railing", wx, y, wz, vert ? Math.PI / 2 : 0);
      const wet = isWater(ctx.st, i);
      const base = wet ? -0.9 : LAND_TOP;
      const street = !wet && (ctx.st.zone[i] === ZONE.STREET || (ctx.st.track[i] & HAS));
      const offs = street ? [[vert ? 0.44 : 0, vert ? 0 : 0.44], [vert ? -0.44 : 0, vert ? 0 : -0.44]] : [[vert ? 0 : 0.3, vert ? 0.3 : 0], [vert ? 0 : -0.3, vert ? -0.3 : 0]];
      for (const [ox, oz] of offs) add("pillar", wx + ox, base, wz + oz, 0, { sy: y - 0.12 - base });
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YZX"), sc = new THREE.Vector3();
    for (const [key, list] of Object.entries(lists)) {
      const mat = key === "dash" ? dashMat : ctx.vcMat;
      const mesh = new THREE.InstancedMesh(GEO[key], mat, list.length);
      list.forEach(([x, y, z, ry, sy, sx, pitch], k) => {
        q.setFromEuler(e.set(0, ry, pitch, "YZX"));
        m.compose(new THREE.Vector3(x, y, z), q, sc.set(sx, sy, 1));
        mesh.setMatrixAt(k, m);
      });
      mesh.castShadow = key !== "dash";
      mesh.receiveShadow = true;
      trackGroup.add(mesh);
    }
    ctx.world.add(trackGroup);
  }

  return {
    BIT,
    buildTrack,
    updateBooms,
    boomsDown,
  };
}
