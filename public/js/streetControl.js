// Traffic control, zebra crossings and the city's signals
import * as THREE from "three";
import { parts, toWorld, LAND_TOP } from "./geo.js";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { drivable, idx, isOpenDistrict, isStreetJunction, stationAt, HAS, signalPhase } from "./world.js";
import { MODEL } from "./fleet.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createStreetControl(ctx) {
  // ---- traffic control on the streets: signal poles at lit junctions, an island in each
  // roundabout, round signs where a 30 zone or a "no through traffic" street begins, and 30 painted
  // on the road through a 30 zone
  let ctlGroup = null, signalLamps = null, signalList = [];
  const signNow = new Map(); // junction tile -> "h" | "v" | null, worked out each frame
  const signTex = (kind) => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#d0021b"; g.lineWidth = 9; g.beginPath(); g.arc(32, 32, 25, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#15191c";
    if (kind === "30") { g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("30", 32, 34); }
    else { // a little car: no through traffic
      g.beginPath(); g.roundRect(16, 30, 32, 9, 3); g.fill(); g.beginPath(); g.roundRect(22, 23, 18, 9, 3); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(22, 40, 3, 0, 7); g.arc(42, 40, 3, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const SIGN_MATS = { 1: new THREE.MeshBasicMaterial({ map: signTex("30"), transparent: true, side: THREE.DoubleSide }), 2: new THREE.MeshBasicMaterial({ map: signTex("car"), transparent: true, side: THREE.DoubleSide }) };
  const paint30 = (() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(255,255,255,0.85)"; g.font = "bold 30px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("30", 32, 34);
    const t = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
  })();
  function buildTrafficControls() {
    if (ctlGroup) ctx.world.remove(ctlGroup);
    ctlGroup = new THREE.Group();
    signalList = [];
    const p = parts();
    const ctl = allCtl();
    buildZebras(p);
    for (const [key, kind] of Object.entries(ctl)) {
      const i = Number(key), x = i % W, y = (i / W) | 0;
      const [wx, wz] = toWorld(x, y);
      if (kind === "roundabout" && ctx.st.track[i] & HAS) {
        // a tram roundabout: the tracks cross straight through the middle, so the island is four
        // grassy quarters between them; a dashed give-way ring, and a red light at each entry
        // on each corner of the pavement that holds the cars while a tram crosses
        for (const [qx, qz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          p.add(new THREE.CylinderGeometry(0.085, 0.09, 0.035, 12), "#8fc977", { x: wx + qx * 0.16, y: LAND_TOP + 0.017, z: wz + qz * 0.16 });
          p.add(new THREE.TorusGeometry(0.087, 0.008, 4, 14).rotateX(Math.PI / 2), "#f4f4f0", { x: wx + qx * 0.16, y: LAND_TOP + 0.03, z: wz + qz * 0.16 });
        }
        for (let k = 0; k < 16; k += 2) { const a = (k / 16) * Math.PI * 2; p.add(new THREE.BoxGeometry(0.06, 0.004, 0.015), "#f4f4f0", { x: wx + Math.cos(a) * 0.43, y: LAND_TOP + 0.003, z: wz + Math.sin(a) * 0.43, ry: -a + Math.PI / 2 }); }
        for (const [cx, cz] of [[-0.44, -0.44], [0.44, 0.44], [0.44, -0.44], [-0.44, 0.44]]) {
          p.add(new THREE.CylinderGeometry(0.01, 0.012, 0.3, 6), "#2b3035", { x: wx + cx, y: LAND_TOP + 0.15, z: wz + cz });
          p.add(new THREE.BoxGeometry(0.04, 0.07, 0.04), "#15191c", { x: wx + cx, y: LAND_TOP + 0.3, z: wz + cz });
          signalList.push({ i, axis: null, x: wx + cx, z: wz + cz, tram: true });
        }
        continue;
      }
      if (kind === "roundabout") {
        // a round grassy island with a white kerb, a little tree, and a dashed give-way ring
        p.add(new THREE.CylinderGeometry(0.2, 0.21, 0.035, 20), "#8fc977", { x: wx, y: LAND_TOP + 0.017, z: wz });
        p.add(new THREE.TorusGeometry(0.205, 0.012, 6, 24).rotateX(Math.PI / 2), "#f4f4f0", { x: wx, y: LAND_TOP + 0.03, z: wz });
        p.add(new THREE.CylinderGeometry(0.012, 0.016, 0.12, 6), "#7a5a3a", { x: wx, y: LAND_TOP + 0.09, z: wz });
        p.add(new THREE.IcosahedronGeometry(0.07, 0), "#5e9a4c", { x: wx, y: LAND_TOP + 0.18, z: wz });
        for (let k = 0; k < 16; k += 2) { const a = (k / 16) * Math.PI * 2; p.add(new THREE.BoxGeometry(0.06, 0.004, 0.015), "#f4f4f0", { x: wx + Math.cos(a) * 0.43, y: LAND_TOP + 0.003, z: wz + Math.sin(a) * 0.43, ry: -a + Math.PI / 2 }); }
        continue;
      }
      // zebra crossings over each arm
      for (let k = -3; k <= 3; k++) {
        for (const sz of [-1, 1]) p.add(new THREE.BoxGeometry(0.035, 0.004, 0.1), "#f4f4f0", { x: wx + k * 0.1, y: LAND_TOP + 0.003, z: wz + sz * 0.42 });
        for (const sx of [-1, 1]) p.add(new THREE.BoxGeometry(0.1, 0.004, 0.035), "#f4f4f0", { x: wx + sx * 0.42, y: LAND_TOP + 0.003, z: wz + k * 0.1 });
      }
      // four signal poles, one on each corner; the lamps are lit each frame
      for (const [cx, cz, axis] of [[-0.44, -0.44, "h"], [0.44, 0.44, "h"], [0.44, -0.44, "v"], [-0.44, 0.44, "v"]]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 6), "#2b3035", { x: wx + cx, y: LAND_TOP + 0.21, z: wz + cz });
        p.add(new THREE.BoxGeometry(0.05, 0.13, 0.05), "#15191c", { x: wx + cx, y: LAND_TOP + 0.38, z: wz + cz });
        if (kind === "priority") p.add(new THREE.BoxGeometry(0.05, 0.03, 0.052), "#f4f4f0", { x: wx + cx, y: LAND_TOP + 0.3, z: wz + cz }); // the white "tram" signal
        signalList.push({ i, axis, x: wx + cx, z: wz + cz, priority: kind === "priority" });
      }
    }
    if (Object.keys(ctl).length || zebraAt.size || zebraJunctions.length) {
      const m = new THREE.Mesh(p.merge(), ctx.vcMat);
      m.castShadow = true;
      ctlGroup.add(m);
    }
    // the lamps: one red-amber-green blob per pole, recoloured every frame
    signalLamps = null;
    if (signalList.length) {
      signalLamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }), signalList.length * 2);
      const m4 = new THREE.Matrix4();
      signalList.forEach((q, k) => {
        // two faces, so drivers from both sides see it
        const ly = q.tram ? 0.3 : 0.38;
        m4.makeTranslation(q.x + 0.026, LAND_TOP + ly, q.z); signalLamps.setMatrixAt(k * 2, m4);
        m4.makeTranslation(q.x - 0.026, LAND_TOP + ly, q.z); signalLamps.setMatrixAt(k * 2 + 1, m4);
      });
      ctlGroup.add(signalLamps);
    }
    // signs where a signed street begins, and 30s painted on the road
    if (ctx.st.streetSign) {
      const discs = { 1: [], 2: [] }, paints = [];
      for (let i = 0; i < W * H; i++) {
        const sg = ctx.st.streetSign[i];
        if (!sg) continue;
        const x = i % W, y = (i / W) | 0;
        const [wx, wz] = toWorld(x, y);
        const street = (nx, ny) => nx >= 0 && ny >= 0 && nx < W && ny < H && drivable(ctx.st, idx(nx, ny));
        const h = street(x - 1, y) || street(x + 1, y);
        if (sg === 1 && (x + y) % 2 === 0) paints.push([wx, wz, h]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!street(x + dx, y + dy) || ctx.st.streetSign[idx(x + dx, y + dy)] === sg) continue;
          // the entrance from (dx, dy): a sign on the kerb, facing the way in
          const side = dx ? [0, 0.47] : [0.47, 0];
          discs[sg].push([wx + dx * 0.42 + side[0] * (dy || 1), wz + dy * 0.42 + side[1] * (dx || 1), Math.atan2(dx, dy)]);
        }
      }
      for (const sg of [1, 2]) {
        if (!discs[sg].length) continue;
        const posts = parts();
        for (const [x, z] of discs[sg]) posts.add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 5), "#9aa0a6", { x, y: LAND_TOP + 0.15, z });
        ctlGroup.add(new THREE.Mesh(posts.merge(), ctx.vcMat));
        const disc = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 20), SIGN_MATS[sg], discs[sg].length);
        const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler();
        discs[sg].forEach(([x, z, a], k) => { m4.compose(new THREE.Vector3(x, LAND_TOP + 0.33, z), q4.setFromEuler(e.set(0, a, 0)), new THREE.Vector3(1, 1, 1)); disc.setMatrixAt(k, m4); });
        ctlGroup.add(disc);
      }
      if (paints.length) {
        const pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 0.32).rotateX(-Math.PI / 2), paint30, paints.length);
        const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler();
        paints.forEach(([x, z, h], k) => { m4.compose(new THREE.Vector3(x, LAND_TOP + 0.004, z), q4.setFromEuler(e.set(0, h ? -Math.PI / 2 : 0, 0)), new THREE.Vector3(1, 1, 1)); pm.setMatrixAt(k, m4); });
        pm.renderOrder = 1;
        ctlGroup.add(pm);
      }
    }
    ctx.world.add(ctlGroup);
  }
  // ---- övergångsställen: zebra crossings where a town would paint them. From 1950: on every arm
  // of the junctions in town districts, and across the street by every tram stop and bus stop.
  // People cross at the ones by stops now and then, and cars give way to them.
  const zebraAt = new Map(); // street tile -> { h: is the street east-west }
  let zebraJunctions = [];
  /** Your junction controls and the city's lights together. */
  const allCtl = () => ({ ...(ctx.st?.autoCtl ?? {}), ...(ctx.st?.junctionCtl ?? {}) });
  const URBAN_KINDS = new Set(["city", "old", "modern"]);
  const ZEBRA_EVERY = 10, ZEBRA_WALK = 2.4;
  /** Is someone on the zebra at tile i right now? */
  const zebraBusy = (i) => ((ctx.st.t + (i % 11) * 0.9) % ZEBRA_EVERY) < ZEBRA_WALK;
  function buildZebras(p) {
    zebraAt.clear();
    zebraJunctions = [];
    const era = ctx.st.mode === "career" ? ctx.st.era ?? 1 : ctx.st.look ?? 4;
    if (era < 2) return;
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(ctx.st, idx(x, y));
    const ctl = allCtl();
    // painted on top of the street (and of the paving between tram rails, a hair higher)
    const stripes = (wx, wz, h, lift = 0.003) => { for (let k = -3; k <= 3; k++) p.add(new THREE.BoxGeometry(h ? 0.1 : 0.035, 0.004, h ? 0.035 : 0.1), "#f4f4f0", { x: wx, y: LAND_TOP + lift, z: wz, ...(h ? { z: wz + k * 0.1 } : { x: wx + k * 0.1 }) }); };
    // the junctions of town districts (lit ones get theirs with the lights)
    for (let i = 0; i < W * H; i++) {
      if (ctl[i] || !URBAN_KINDS.has(DISTRICTS[ctx.st.grid[i]]?.kind) || !isOpenDistrict(ctx.st, ctx.st.grid[i]) || !isStreetJunction(ctx.st, i)) continue;
      const x = i % W, y = (i / W) | 0;
      const [wx, wz] = toWorld(x, y);
      zebraJunctions.push(i);
      if (street(x, y - 1)) stripes(wx, wz - 0.42, false);
      if (street(x, y + 1)) stripes(wx, wz + 0.42, false);
      if (street(x - 1, y)) stripes(wx - 0.42, wz, true);
      if (street(x + 1, y)) stripes(wx + 0.42, wz, true);
    }
    // by every stop on a street: across the street on the tile just past it
    for (const q of ctx.st.stations) {
      if (q.ferry || q.under || ctx.st.zone[idx(q.x, q.y)] !== ZONE.STREET) continue;
      const h = street(q.x - 1, q.y) || street(q.x + 1, q.y);
      for (const [dx, dy] of h ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) {
        const x = q.x + dx, y = q.y + dy, i = idx(x, y);
        if (!street(x, y) || stationAt(ctx.st, x, y) || ctl[i] || isStreetJunction(ctx.st, i)) continue;
        const [wx, wz] = toWorld(x, y);
        stripes(wx, wz, h, ctx.st.track[i] & HAS ? 0.03 : 0.003);
        // the kerb drops where the zebra meets each sidewalk: a ramp down to the road (and a buggy goes over it)
        for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(h ? 0.24 : 0.1, 0.006, h ? 0.1 : 0.24), "#c9c3b6", { x: wx + (h ? 0 : sg * 0.455), y: LAND_TOP + 0.011, z: wz + (h ? sg * 0.455 : 0), ...(h ? { rx: sg * 0.12 } : { rz: -sg * 0.12 }) });
        zebraAt.set(i, { h });
        break;
      }
    }
  }
  /** People on the zebras by the stops: one crosses now and then, and waits at the kerb between. */
  function zebraPeople(gt) {
    for (const [i, z] of zebraAt) {
      const m = ctx.strollMeshes[i % ctx.strollMeshes.length];
      if (m.count >= m.instanceMatrix.count) continue;
      const tt0 = ctx.st.t + (i % 11) * 0.9, c = Math.floor(tt0 / ZEBRA_EVERY), tt = tt0 - c * ZEBRA_EVERY;
      const from = (c + i) % 2 ? -0.46 : 0.46;
      const u = tt < ZEBRA_WALK ? from + (-2 * from) * (tt / ZEBRA_WALK) : -from;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      // walking across the street: along z for an east-west street, along x for a north-south one
      ctx.pDummy.position.set(z.h ? wx + 0.06 : wx + u, LAND_TOP + (tt < ZEBRA_WALK ? Math.abs(Math.sin(gt * 9 + i)) * 0.008 : 0), z.h ? wz + u : wz + 0.06);
      ctx.pDummy.rotation.set(0, 0, 0);
      ctx.pDummy.scale.setScalar(1.5);
      ctx.pDummy.updateMatrix();
      m.setMatrixAt(m.count++, ctx.pDummy.matrix);
    }
  }
  /** Which way each lit junction is green right now; priority lights turn for a tram or bus. */
  const sigColor = new THREE.Color();
  function updateStreetSignals() {
    signNow.clear();
    if (!ctx.st) return;
    const ctl = allCtl();
    for (const [key, kind] of Object.entries(ctl)) {
      if (kind === "roundabout") {
        // a tram roundabout: red for the cars while a tram (or a train) is about to cross
        const i = Number(key);
        if (!(ctx.st.track[i] & HAS)) continue;
        const [jx, jz] = toWorld(i % W, (i / W) | 0);
        for (const v of ctx.st.vehicles) {
          const k = (MODEL[v.type] ?? MODEL.tram).kind;
          if (k === "bus" || k === "ferry" || (v.depot && !v.trip)) continue;
          const sec = ctx.vehicleMeshes.get(v.id)?.userData.secs[0];
          if (!sec?.visible || Math.hypot(sec.position.x - jx, sec.position.z - jz) > 1.5) continue;
          signNow.set(i, "tram");
          break;
        }
        continue;
      }
      const i = Number(key);
      let ph = signalPhase(ctx.st, i);
      if (kind === "priority") {
        const [jx, jz] = toWorld(i % W, (i / W) | 0);
        for (const v of ctx.st.vehicles) {
          const k = (MODEL[v.type] ?? MODEL.tram).kind;
          if ((k !== "tram" && k !== "bus") || v.depot) continue;
          const sec = ctx.vehicleMeshes.get(v.id)?.userData.secs[0];
          if (!sec?.visible || Math.hypot(sec.position.x - jx, sec.position.z - jz) > 1.6) continue;
          ph = Math.abs(Math.cos(sec.rotation.y)) > 0.7 ? "h" : "v";
          break;
        }
      }
      signNow.set(i, ph);
    }
    if (!signalLamps) return;
    signalList.forEach((q, k) => {
      const ph = signNow.get(q.i);
      if (q.tram) sigColor.set(ph === "tram" ? "#ff3b30" : "#2a2f33"); // dark until a tram comes
      else sigColor.set(ph === q.axis ? "#3ee06a" : ph == null ? "#ffb02e" : "#ff3b30");
      signalLamps.setColorAt(k * 2, sigColor);
      signalLamps.setColorAt(k * 2 + 1, sigColor);
    });
    if (signalLamps.instanceColor) signalLamps.instanceColor.needsUpdate = true;
  }

  return {
    signNow,
    buildTrafficControls,
    zebraAt,
    allCtl,
    URBAN_KINDS,
    zebraBusy,
    zebraPeople,
    updateStreetSignals,
  };
}
