// Life on the water: sailboats tacking about the open water on fine days (a crowd of them in
// summer, a few in spring and autumn, none in winter or after dark), little archipelago ferries
// that shuttle between two quays and wait at each, and town quays with iron bollards and small
// boats moored along them. Boats keep to open water: never over land, and never under a bridge
// (the masts and funnels wouldn't fit).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { parts, toWorld, LAND_TOP, WATER_Y, hash } from "./geo.js";
import { W, H, ZONE, DISTRICTS } from "./map.js";
import { isWater, stationAt } from "./world.js";

const SAILS = ["#ffffff", "#ffffff", "#ffffff", "#f4ead2", "#e4403a", "#1f4e8c", "#f2c23a"];
const HULLS = ["#ffffff", "#ffffff", "#1f4e8c", "#c8352b", "#2f6b4f", "#e8e2d6"];
const MAX_SAIL = 14;

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createWaterLife(ctx) {
  const group = new THREE.Group();
  ctx.scene.add(group);
  let quayGroup = null;

  // ---------------------------------------------------------------- where boats may go
  let clearMap = null, cityKey = "";
  /** Open water: no bridge, no track, no road, no landmark over it. */
  function computeClear(st) {
    clearMap = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) clearMap[i] = isWater(st, i) && !st.track[i] && st.zone[i] !== ZONE.STREET && !(st.landmark[i] >= 0) && !(st.high?.[i]) ? 1 : 0;
  }
  const clearAt = (x, z) => {
    const tx = Math.floor(x + W / 2), ty = Math.floor(z + H / 2);
    return tx >= 0 && ty >= 0 && tx < W && ty < H && clearMap[ty * W + tx] === 1;
  };
  /** Wide water: this tile and all eight round it are open. */
  const roomy = (tx, ty) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= W || y >= H || !clearMap[y * W + x]) return false; } return true; };
  /** A straight run over open water, with a little room either side. */
  function clearLine(ax, az, bx, bz, side = 0.18) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(len / 0.2));
    const nx = -(bz - az) / (len || 1), nz = (bx - ax) / (len || 1);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      if (!clearAt(x, z) || !clearAt(x + nx * side, z + nz * side) || !clearAt(x - nx * side, z - nz * side)) return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- sailboats
  const sailGeo = (hull, sail) => {
    const p = parts();
    const hullGeo = new RoundedBoxGeometry(0.3, 0.06, 0.1, 2, 0.025);
    // a pointed bow: squeeze the front end of the hull
    const pos = hullGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k); if (x > 0.04) pos.setZ(k, pos.getZ(k) * (1 - (x - 0.04) / 0.13)); }
    hullGeo.computeVertexNormals();
    p.add(hullGeo, hull, { y: 0.02 });
    p.add(new THREE.BoxGeometry(0.24, 0.006, 0.07), "#c9a77f", { y: 0.052 }); // the deck
    p.add(new THREE.BoxGeometry(0.07, 0.03, 0.05), "#f4f1ea", { x: -0.03, y: 0.068 }); // a little cabin
    p.add(new THREE.CylinderGeometry(0.004, 0.005, 0.42, 5), "#d9d2c3", { x: 0.03, y: 0.26 }); // the mast
    p.add(new THREE.BoxGeometry(0.16, 0.005, 0.005), "#d9d2c3", { x: -0.05, y: 0.09 }); // the boom
    // mainsail: a triangle from the mast back along the boom; jib: forward to the bow
    const tri = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
    const main = tri([0.03, 0.09, 0, -0.13, 0.09, 0, 0.03, 0.46, 0, 0.03, 0.09, 0, 0.03, 0.46, 0, -0.13, 0.09, 0]);
    const jib = tri([0.035, 0.1, 0, 0.15, 0.07, 0, 0.035, 0.4, 0, 0.035, 0.1, 0, 0.035, 0.4, 0, 0.15, 0.07, 0]);
    p.add(main, sail);
    p.add(jib, sail === "#ffffff" ? "#f4f1ea" : "#ffffff");
    return p.merge();
  };
  const sailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
  const sailboats = [];
  for (let k = 0; k < MAX_SAIL; k++) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(sailGeo(HULLS[k % HULLS.length], SAILS[Math.floor(hash(k, 501) * SAILS.length)]), sailMat);
    m.castShadow = true;
    g.add(m);
    g.visible = false;
    group.add(g);
    sailboats.push({ g, m, x: 0, z: 0, yaw: 0, tx: 0, tz: 0, speed: 0.22 + hash(k, 502) * 0.12, placed: false, ph: hash(k, 503) * 6 });
  }
  /** Somewhere open to sail to, in sight of (x, z), reached in a straight line. */
  function pickTarget(x, z, k, n) {
    for (let tries = 0; tries < 24; tries++) {
      const a = hash(k * 97 + n * 13 + tries, 504) * Math.PI * 2, d = 3 + hash(k * 31 + n * 7 + tries, 505) * 9;
      const tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d;
      const ix = Math.floor(tx + W / 2), iy = Math.floor(tz + H / 2);
      if (ix < 1 || iy < 1 || ix >= W - 1 || iy >= H - 1 || !roomy(ix, iy)) continue;
      if (clearLine(x, z, tx, tz)) return [tx, tz];
    }
    return null;
  }
  let wideTiles = [];
  function placeSail(b, k) {
    if (!wideTiles.length) return false;
    const i = wideTiles[Math.floor(hash(k, 506 + b.ph * 10) * wideTiles.length)];
    [b.x, b.z] = toWorld(i % W, (i / W) | 0);
    b.yaw = hash(k, 507) * Math.PI * 2;
    b.n = 0;
    const t = pickTarget(b.x, b.z, k, 0) ?? [b.x, b.z];
    [b.tx, b.tz] = t;
    b.placed = true;
    return true;
  }

  // ---------------------------------------------------------------- archipelago ferries
  const ferryGeo = (() => {
    const p = parts();
    const hull = new RoundedBoxGeometry(0.6, 0.1, 0.2, 2, 0.04);
    const pos = hull.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k); if (x > 0.12) pos.setZ(k, pos.getZ(k) * (1 - ((x - 0.12) / 0.2) * 0.75)); }
    hull.computeVertexNormals();
    p.add(hull, "#22272c", { y: 0.03 });
    p.add(new THREE.BoxGeometry(0.58, 0.012, 0.19), "#c8352b", { y: 0.075 }); // the waterline band
    p.add(new THREE.BoxGeometry(0.5, 0.01, 0.17), "#b08a60", { y: 0.085 }); // the deck
    p.add(new RoundedBoxGeometry(0.32, 0.08, 0.15, 2, 0.015), "#f4f1ea", { x: -0.04, y: 0.13 }); // saloon
    p.add(new RoundedBoxGeometry(0.16, 0.06, 0.12, 2, 0.012), "#f4f1ea", { x: 0.02, y: 0.2 }); // wheelhouse
    p.add(new THREE.BoxGeometry(0.34, 0.006, 0.17), "#e8e2d6", { x: -0.04, y: 0.172 }); // upper deck
    p.add(new THREE.CylinderGeometry(0.022, 0.025, 0.1, 10), "#f2c23a", { x: -0.08, y: 0.23 }); // funnel
    p.add(new THREE.CylinderGeometry(0.0225, 0.0225, 0.02, 10), "#1f4e8c", { x: -0.08, y: 0.24 });
    p.add(new THREE.CylinderGeometry(0.023, 0.023, 0.012, 10), "#22272c", { x: -0.08, y: 0.276 });
    p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4), "#d9d2c3", { x: 0.2, y: 0.14 }); // the bow mast
    p.add(new THREE.BoxGeometry(0.02, 0.012, 0.002), "#1f4e8c", { x: -0.3, y: 0.14 }); // the flag
    p.add(new THREE.BoxGeometry(0.006, 0.012, 0.0022), "#f2c23a", { x: -0.302, y: 0.14 });
    return p.merge();
  })();
  // its windows: the renderer's cabin material, warm after dark
  const ferryWindows = (() => {
    const p = parts();
    for (const z of [-0.0755, 0.0755]) {
      for (let k = 0; k < 6; k++) p.add(new THREE.BoxGeometry(0.03, 0.03, 0.002), "#ffffff", { x: -0.17 + k * 0.05, y: 0.138, z });
      for (let k = 0; k < 3; k++) p.add(new THREE.BoxGeometry(0.03, 0.022, 0.002), "#ffffff", { x: -0.025 + k * 0.04, y: 0.205, z: z * 0.8 });
    }
    return p.merge();
  })();
  const ferries = [];
  function makeFerry() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(ferryGeo, ctx.vcMat);
    body.castShadow = true;
    const win = new THREE.Mesh(ferryWindows, ctx.cabinMat);
    g.add(body, win);
    group.add(g);
    return g;
  }

  /** Quay spots: open water right beside a town street, with wide water a little way out. */
  function quaySpots(st) {
    const out = [];
    for (let i = 0; i < W * H; i++) {
      if (!clearMap[i]) continue;
      const tx = i % W, ty = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const lx = tx + dx, ly = ty + dy;
        if (lx < 0 || ly < 0 || lx >= W || ly >= H) continue;
        const j = ly * W + lx;
        if (st.zone[j] !== ZONE.STREET || isWater(st, j) || stationAt(st, lx, ly)) continue;
        const [wx, wz] = toWorld(tx, ty);
        out.push({ i, x: wx + dx * 0.12, z: wz + dy * 0.12, dx, dy });
        break;
      }
    }
    return out;
  }
  function planFerries(st) {
    for (const f of ferries) group.remove(f.g);
    ferries.length = 0;
    // your own piers and ferry lines come first: no shuttle quay near a pier, and one shuttle
    // fewer for each ferry line you run
    const piers = st.stations.filter((q) => q.ferry);
    const nearPier = (q) => piers.some((p) => Math.abs(p.x - (q.i % W)) + Math.abs(p.y - ((q.i / W) | 0)) <= 3);
    const want = Math.max(0, 3 - st.lines.filter((l) => l.ferry).length);
    const spots = quaySpots(st).filter((q, k) => (hash(q.i, 520) < 0.5 || k % 3 === 0) && !nearPier(q));
    const used = new Set();
    for (let k = 0; k < spots.length && ferries.length < want; k++) {
      const a = spots[Math.floor(hash(k, 521) * spots.length)];
      if (used.has(a.i)) continue;
      // the far quay: 6–22 tiles off, straight across open water
      let best = null;
      for (const b of spots) {
        if (b === a || used.has(b.i)) continue;
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d < 6 || d > 22) continue;
        // leave from the quay straight out, then across
        const ax = a.x - a.dx * 0.5, az = a.z - a.dy * 0.5, bx = b.x - b.dx * 0.5, bz = b.z - b.dy * 0.5;
        if (!clearLine(ax, az, bx, bz, 0.14)) continue;
        const score = d + hash(a.i * 7 + b.i, 522) * 6;
        if (!best || score > best.score) best = { b, score, ax, az, bx, bz };
      }
      if (!best) continue;
      for (const q of [a, best.b]) for (let dd = -2; dd <= 2; dd++) { used.add(q.i + dd); used.add(q.i + dd * W); }
      const pts = [[a.x, a.z], [best.ax, best.az], [best.bx, best.bz], [best.b.x, best.b.z]];
      const lens = [0];
      for (let n = 1; n < pts.length; n++) lens.push(lens[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]));
      ferries.push({ g: makeFerry(), pts, lens, total: lens[lens.length - 1], s: hash(k, 523) * lens[lens.length - 1], dir: 1, wait: 0, yaw: 0 });
    }
  }
  function ferryPos(f, s) {
    let n = 1;
    while (n < f.lens.length - 1 && f.lens[n] < s) n++;
    const [ax, az] = f.pts[n - 1], [bx, bz] = f.pts[n], seg = f.lens[n] - f.lens[n - 1] || 1, u = Math.min(1, Math.max(0, (s - f.lens[n - 1]) / seg));
    return [ax + (bx - ax) * u, az + (bz - az) * u, Math.atan2(-(bz - az), bx - ax)];
  }

  // ---------------------------------------------------------------- quays: bollards and moored boats
  const bollardGeo = (() => {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.012, 0.015, 0.03, 8), "#2b2f33", { y: 0.015 });
    p.add(new THREE.CylinderGeometry(0.017, 0.017, 0.008, 8), "#2b2f33", { y: 0.032 });
    return p.merge();
  })();
  const edgeGeo = (() => { const p = parts(); p.add(new THREE.BoxGeometry(1.0, 0.012, 0.05), "#b9b2a5", { y: 0.006 }); return p.merge(); })(); // granite kerb along the quay
  const mooredGeo = (() => {
    const p = parts();
    const hull = new RoundedBoxGeometry(0.2, 0.045, 0.075, 2, 0.018);
    const pos = hull.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k); if (x > 0.03) pos.setZ(k, pos.getZ(k) * (1 - (x - 0.03) / 0.09)); }
    hull.computeVertexNormals();
    p.add(hull, "#ffffff", { y: 0.012 });
    p.add(new THREE.BoxGeometry(0.15, 0.004, 0.055), "#b08a60", { y: 0.036 });
    p.add(new THREE.BoxGeometry(0.05, 0.026, 0.045), "#e8e2d6", { x: -0.02, y: 0.05 }); // a little cuddy
    p.add(new THREE.BoxGeometry(0.004, 0.004, 0.2), "#c9b48a", { x: -0.12, y: 0.03, z: -0.06, ry: 0.5 }); // the mooring line
    return p.merge();
  })();
  function buildQuays(st) {
    if (quayGroup) ctx.world.remove(quayGroup);
    quayGroup = new THREE.Group();
    const lists = { bollard: [], edge: [], moored: [] };
    for (let i = 0; i < W * H; i++) {
      const d = DISTRICTS[st.grid[i]];
      if (!d || isWater(st, i) || st.zone[i] !== ZONE.STREET || d.kind === "park") continue;
      const tx = i % W, ty = (i / W) | 0;
      if (stationAt(st, tx, ty)) continue;
      const [wx, wz] = toWorld(tx, ty);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = tx + dx, ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !clearMap[ny * W + nx]) continue;
        const yaw = Math.atan2(dx, dy); // local +Z out over the water
        lists.edge.push({ x: wx + dx * 0.475, y: LAND_TOP, z: wz + dy * 0.475, yaw: dx ? Math.PI / 2 : 0 });
        for (const u of [-0.3, 0.3]) lists.bollard.push({ x: wx + dx * 0.46 + (dx ? 0 : u), y: LAND_TOP, z: wz + dy * 0.46 + (dy ? 0 : u), yaw });
        if (hash(i * 4 + dx + 2 * dy, 530) < 0.3) {
          const u = (hash(i, 531) - 0.5) * 0.4;
          lists.moored.push({ x: wx + dx * 0.64 + (dx ? 0 : u), y: WATER_Y, z: wz + dy * 0.64 + (dy ? 0 : u), yaw: (dx ? 0 : Math.PI / 2) + (hash(i, 532) < 0.5 ? Math.PI : 0), col: HULLS[Math.floor(hash(i, 533) * HULLS.length)] });
        }
      }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), c = new THREE.Color();
    for (const [kind, geo] of [["bollard", bollardGeo], ["edge", edgeGeo], ["moored", mooredGeo]]) {
      const list = lists[kind];
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geo, ctx.vcMat, list.length);
      list.forEach((it, k) => {
        mesh.setMatrixAt(k, m.compose(pos.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.yaw), one));
        if (it.col) mesh.setColorAt(k, c.set(it.col));
      });
      mesh.castShadow = kind !== "edge";
      mesh.receiveShadow = true;
      if (kind === "moored") mooredMesh = mesh;
      quayGroup.add(mesh);
    }
    mooredList = lists.moored;
    ctx.world.add(quayGroup);
  }
  let mooredMesh = null, mooredList = [];

  // ---------------------------------------------------------------- building and moving
  function build() {
    const st = ctx.st;
    if (!st) return;
    computeClear(st);
    wideTiles = [];
    for (let i = 0; i < W * H; i++) if (clearMap[i] && roomy(i % W, (i / W) | 0)) wideTiles.push(i);
    for (const b of sailboats) b.placed = false;
    buildQuays(st);
    planFerries(st);
    cityKey = keyOf(st);
  }
  const keyOf = (st) => { let h = st.stations.filter((q) => q.ferry).length * 7 + st.lines.filter((l) => l.ferry).length * 131; for (let i = 0; i < W * H; i += 1) if (isWater(st, i)) h = (h * 31 + i + (st.track[i] ? 7 : 0) + (st.zone[i] === ZONE.STREET ? 13 : 0)) >>> 0; return String(h); };
  let checkedAt = 0;
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

  /** Move everything along; `hour` and `season` decide how many sail. */
  function update(t, dt, hour, season) {
    const st = ctx.st;
    if (!st) return;
    // a new bridge or a filled-in quay: replan now and then
    if (performance.now() - checkedAt > 2000) { checkedAt = performance.now(); const k = keyOf(st); if (k !== cityKey) build(); }
    if (!clearMap) return;
    dt = Math.min(0.1, dt);
    // sailboats: out on fine days in the warm months, home by dark
    const want = hour < 8 || hour > 21 ? 0 : season === "summer" ? MAX_SAIL : season === "winter" ? 0 : Math.round(MAX_SAIL * 0.4);
    const wind = 0.6; // the wind blows from the south-west, more or less
    sailboats.forEach((b, k) => {
      const on = k < want && wideTiles.length > 0;
      if (!on) { b.g.visible = false; b.placed = false; return; }
      if (!b.placed && !placeSail(b, k)) { b.g.visible = false; return; }
      b.g.visible = true;
      const dx = b.tx - b.x, dz = b.tz - b.z, dist = Math.hypot(dx, dz);
      if (dist < 0.4) { b.n++; const nt = pickTarget(b.x, b.z, k, b.n); if (nt) [b.tx, b.tz] = nt; else { b.placed = false; } return; }
      const aim = Math.atan2(-dz, dx);
      let diff = ((aim - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      b.yaw += Math.max(-dt * 0.6, Math.min(dt * 0.6, diff));
      const step = b.speed * dt * (0.6 + 0.4 * Math.abs(Math.sin(b.yaw - wind)));
      const nx = b.x + Math.cos(b.yaw) * step, nz = b.z - Math.sin(b.yaw) * step;
      if (clearAt(nx, nz)) { b.x = nx; b.z = nz; } else { b.n++; const nt = pickTarget(b.x, b.z, k, b.n); if (nt) [b.tx, b.tz] = nt; }
      b.g.position.set(b.x, WATER_Y + 0.01 + Math.sin(t * 1.7 + b.ph) * 0.008, b.z);
      // heel away from the wind, and turn the sails across it
      const across = Math.sin(b.yaw - wind);
      b.g.rotation.set(Math.sin(t * 1.3 + b.ph) * 0.03 + across * 0.16, b.yaw, Math.sin(t * 1.1 + b.ph) * 0.02, "YXZ");
    });
    // ferries: out, across, in; a little wait at each quay
    for (const f of ferries) {
      if (f.wait > 0) f.wait -= dt;
      else {
        const edge = Math.min(f.s, f.total - f.s), slow = Math.min(1, 0.25 + edge / 1.2);
        f.s += f.dir * 0.42 * slow * dt;
        if (f.s >= f.total) { f.s = f.total; f.dir = -1; f.wait = 6; }
        else if (f.s <= 0) { f.s = 0; f.dir = 1; f.wait = 6; }
      }
      const [x, z, yaw] = ferryPos(f, Math.max(0.001, Math.min(f.total - 0.001, f.s)));
      const target = f.dir > 0 ? yaw : yaw + Math.PI;
      if (f.wait <= 0) { const d = ((target - f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; f.yaw += Math.max(-dt * 1.2, Math.min(dt * 1.2, d)); }
      f.g.position.set(x, WATER_Y + 0.005 + Math.sin(t * 1.4 + f.total) * 0.006, z);
      f.g.rotation.set(0, f.yaw, Math.sin(t * 1.2 + f.total) * 0.02);
    }
    // moored boats bob at their lines
    if (mooredMesh && mooredList.length) {
      mooredList.forEach((it, k) => {
        const bob = Math.sin(t * 1.5 + k * 1.7) * 0.006;
        tmpM.compose(tmpP.set(it.x, it.y + bob, it.z), tmpQ.setFromEuler(tmpE.set(Math.sin(t * 1.2 + k) * 0.04, it.yaw, 0, "YXZ")), ONE);
        mooredMesh.setMatrixAt(k, tmpM);
      });
      mooredMesh.instanceMatrix.needsUpdate = true;
    }
  }
  return { build, update, get sailing() { return sailboats.filter((b) => b.g.visible).length; }, get ferryCount() { return ferries.length; }, where: (k = 0) => (ferries[k] ? [ferries[k].g.position.x, ferries[k].g.position.z] : null), sailAt: (k = 0) => (sailboats[k]?.g.visible ? [sailboats[k].x, sailboats[k].z] : null) };
}
