// The year's lights and customs. December: an Advent star glowing orange in the windows, strings
// of lights hung across the shopping streets, and a lit Christmas tree on the squares and park
// corners in town. June: a maypole (midsommarstång) in the parks, dressed in birch leaves and
// flowers, with people dancing round it in a ring by day. Rebuilt when the month or the buildings
// change; the lights fade up with the street lamps.
import * as THREE from "three";
import { parts, toWorld, LAND_TOP, hash, CURB } from "./geo.js";
import { W, H, ZONE, DISTRICTS } from "./map.js";
import { monthOf, isOpenDistrict, stationAt, useOf, HAS } from "./world.js";

const DEC = 11, JUNE = 5;
const BULBS = ["#ffd98a", "#ff6b5a", "#7fd0ff", "#ffe9b0", "#a8f08a"];

/** The park tiles that get a maypole: a few, spread out (the same every year). */
const poleCache = new WeakMap();
export function maypoleSpots(st) {
  const k = `${st.levelVer ?? 0}|${(st.open ?? []).length}`, c = poleCache.get(st);
  if (c && c.k === k) return c.set;
  const set = new Set(), at = [];
  for (let i = 0; i < W * H; i++) {
    const d = DISTRICTS[st.grid[i]];
    if (!d || !isOpenDistrict(st, st.grid[i]) || st.landmark[i] >= 0 || st.track[i] & HAS) continue;
    if (!(st.zone[i] === ZONE.PARK || d.kind === "park") || hash(i, 630) > 0.07) continue;
    const x = i % W, y = (i / W) | 0;
    if (at.some(([ax, ay]) => Math.abs(ax - x) + Math.abs(ay - y) < 4)) continue;
    at.push([x, y]);
    set.add(i);
  }
  poleCache.set(st, { k, set });
  return set;
}
export const isMidsummer = (st) => monthOf(st) === JUNE;

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createSeasonal(ctx) {
  let group = null, month = -1, key = "", dancers = [], twinkle = [];
  const glowMat = new THREE.PointsMaterial({ size: 0.16, map: ctx.glowTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const bigGlow = new THREE.PointsMaterial({ size: 0.38, map: ctx.glowTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: "#ffffff", emissiveIntensity: 0 });
  litMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive * vColor;"); };

  // ---- the pieces
  // an Advent star: a seven-pointed paper star with a tail, flat against the window (local +Z out)
  const starGeo = (() => {
    const p = parts(), pts = [];
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.02 : 0.044; pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.006, bevelEnabled: false });
    p.add(g, "#ffb347");
    p.add(new THREE.BoxGeometry(0.016, 0.04, 0.006), "#ff9a3c", { y: -0.058, z: 0.003 }); // the tail
    return p.merge();
  })();
  // a Christmas tree: tiers of spruce, a gold star on top, a few baubles; its bulbs are glow points
  const treeGeo = (() => {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.025, 0.03, 0.08, 6), "#6b4f3a", { y: 0.04 });
    for (let k = 0; k < 4; k++) p.add(new THREE.ConeGeometry(0.22 - k * 0.045, 0.2, 10), k % 2 ? "#2f6e3e" : "#2a6338", { y: 0.14 + k * 0.12 });
    p.add(new THREE.OctahedronGeometry(0.035, 0), "#f2c23a", { y: 0.66 });
    for (let k = 0; k < 10; k++) { const a = k * 2.4, y = 0.12 + (k / 10) * 0.42, r = 0.19 - (k / 10) * 0.14; p.add(new THREE.SphereGeometry(0.016, 6, 4), ["#c8352b", "#f2c23a", "#e8e2d6"][k % 3], { x: Math.cos(a) * r, y, z: Math.sin(a) * r }); }
    p.add(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 8), "#a8553a", { y: 0.025 }); // the tub
    return p.merge();
  })();
  // the maypole: a tall cross with two rings, wrapped in birch leaves, flowers here and there
  const poleGeo = (() => {
    const p = parts(), leaf = "#5f9e48", leaf2 = "#78b85a";
    p.add(new THREE.CylinderGeometry(0.018, 0.024, 0.8, 6), leaf, { y: 0.4 });
    p.add(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), leaf, { y: 0.6, rz: Math.PI / 2 });
    for (const x of [-0.19, 0.19]) {
      p.add(new THREE.TorusGeometry(0.065, 0.012, 5, 12), leaf2, { x, y: 0.5 });
      p.add(new THREE.BoxGeometry(0.003, 0.04, 0.003), "#d9d2c3", { x, y: 0.585 });
    }
    for (let k = 0; k < 14; k++) p.add(new THREE.SphereGeometry(0.014, 5, 4), ["#f2c23a", "#ffffff", "#7a5bc4", "#e0453a"][k % 4], { x: Math.cos(k * 2.3) * 0.022, y: 0.08 + k * 0.05, z: Math.sin(k * 2.3) * 0.022 });
    for (const x of [-0.19, 0.19]) for (let k = 0; k < 4; k++) { const a = k * 1.6; p.add(new THREE.SphereGeometry(0.011, 5, 4), ["#f2c23a", "#ffffff", "#e0453a", "#7a5bc4"][k], { x: x + Math.cos(a) * 0.065, y: 0.5 + Math.sin(a) * 0.065 }); }
    p.add(new THREE.CylinderGeometry(0.12, 0.14, 0.012, 10), "#7cb862", { y: 0.006 }); // trampled grass round it
    return p.merge();
  })();
  const dancerGeo = (() => {
    const p = parts();
    p.add(new THREE.CapsuleGeometry(0.016, 0.03, 2, 6), "#ffffff", { y: 0.032 });
    p.add(new THREE.SphereGeometry(0.014, 8, 6), "#f1c9a5", { y: 0.072 });
    p.add(new THREE.TorusGeometry(0.014, 0.004, 4, 8), "#f2c23a", { y: 0.084, rx: Math.PI / 2 }); // a flower crown
    return p.merge();
  })();
  const DRESS = ["#ffffff", "#f4f0e4", "#cfe8ff", "#ffd8e6", "#ffffff", "#e9f3d6"];

  // ---- where things go
  const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ctx.st.zone[y * W + x] === ZONE.STREET;
  const SIDES = [["N", 0, -1], ["S", 0, 1], ["E", 1, 0], ["W", -1, 0]];
  const OPP = { N: "S", S: "N", E: "W", W: "E" };
  const town = (d) => d && (d.kind === "city" || d.kind === "old" || d.kind === "modern");

  function build() {
    if (group) ctx.world.remove(group);
    group = new THREE.Group();
    dancers = [];
    twinkle = [];
    const st = ctx.st;
    if (!st) return;
    month = monthOf(st);
    key = `${month}|${st.levelVer ?? 0}|${st.roadCount ?? 0}`;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    const inst = (geo, mat, list, shadow = true) => {
      if (!list.length) return null;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, yaw], k) => mesh.setMatrixAt(k, m.compose(pos.set(x, y, z), q.setFromAxisAngle(up, yaw), one)));
      mesh.castShadow = shadow;
      group.add(mesh);
      return mesh;
    };
    const glow = (pts, cols, mat = glowMat) => {
      if (!pts.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      const p = new THREE.Points(g, mat);
      p.frustumCulled = false;
      group.add(p);
      return p;
    };
    const c = new THREE.Color();

    if (month === DEC) {
      const stars = [], sp = [], sc = [], wire = parts(), bp = [], bc = [], trees = [], tp = [], tc = [];
      let anyWire = false;
      for (let i = 0; i < W * H; i++) {
        const tx = i % W, ty = (i / W) | 0, d = DISTRICTS[st.grid[i]];
        if (!d || !isOpenDistrict(st, st.grid[i])) continue;
        const [wx, wz] = toWorld(tx, ty);
        // Advent stars in the windows facing the street, one floor up or two
        if (st.zone[i] === ZONE.LOT && st.level[i] && (town(d) || d.kind === "suburb")) {
          for (const [side, dx, dy] of SIDES) {
            if (!isStreet(tx + dx, ty + dy) || hash(i * 4 + dx + 2 * dy, 600) > 0.55) continue;
            const f = ctx.facadeAt?.(i, side);
            if (!f || f.top < 0.4) continue;
            const u = (hash(i, 601 + dx) - 0.5) * 0.6, y = LAND_TOP + (hash(i, 602 + dy) < 0.5 || f.top < 0.7 ? 0.3 : 0.54);
            const x = wx + dx * (f.reach + 0.004) + (dx ? 0 : u), z = wz + dy * (f.reach + 0.004) + (dy ? 0 : u);
            stars.push([x, y, z, Math.atan2(dx, dy)]);
            sp.push(x + dx * 0.02, y, z + dy * 0.02); sc.push(1, 0.62, 0.25);
          }
        }
        // lights strung across a shopping street, facade to facade
        if (st.zone[i] === ZONE.STREET && town(d) && !stationAt(st, tx, ty) && (tx + ty) % 2 === 0) {
          const ew = isStreet(tx - 1, ty) && isStreet(tx + 1, ty), ns = isStreet(tx, ty - 1) && isStreet(tx, ty + 1);
          if (ew === ns) continue;
          const [a, b] = ew ? [["N", 0, -1], ["S", 0, 1]] : [["W", -1, 0], ["E", 1, 0]];
          const fa = ctx.facadeAt?.((ty + a[2]) * W + tx + a[1], OPP[a[0]]), fb = ctx.facadeAt?.((ty + b[2]) * W + tx + b[1], OPP[b[0]]);
          const shops = useOf(st, (ty + a[2]) * W + tx + a[1]) === 1 || useOf(st, (ty + b[2]) * W + tx + b[1]) === 1;
          if (!fa || !fb || fa.top < 0.6 || fb.top < 0.6 || (!shops && hash(i, 610) > 0.3)) continue;
          // a sagging wire in a few straight pieces, with bulbs along it
          const span = (1 - fa.reach) + (1 - fb.reach), y0 = LAND_TOP + 0.58, sag = 0.06, n = 6;
          const at = (t) => { const s = -(1 - fa.reach) + t * span; return [wx + (ew ? 0 : s), y0 - sag * 4 * t * (1 - t), wz + (ew ? s : 0)]; };
          for (let k = 0; k < n; k++) {
            const [x0, y1, z0] = at(k / n), [x1, y2, z1] = at((k + 1) / n), len = Math.hypot(x1 - x0, y2 - y1, z1 - z0);
            const g = new THREE.BoxGeometry(len, 0.004, 0.004);
            g.rotateZ(Math.atan2(y2 - y1, ew ? z1 - z0 : x1 - x0));
            if (ew) g.rotateY(-Math.PI / 2);
            wire.add(g, "#2b2f33", { x: (x0 + x1) / 2, y: (y1 + y2) / 2, z: (z0 + z1) / 2 });
          }
          for (let k = 1; k < 12; k++) {
            const [x, y, z] = at(k / 12);
            bp.push(x, y - 0.012, z);
            c.set(shops ? BULBS[(k + tx) % BULBS.length] : "#ffe2a6");
            bc.push(c.r, c.g, c.b);
          }
          anyWire = true;
        }
        // a Christmas tree on a park corner in town, by the street
        if ((st.zone[i] === ZONE.PARK || d.kind === "park") && st.landmark[i] < 0 && !(st.track[i] & HAS) && hash(i, 620) < 0.08) {
          const s = SIDES.find(([, dx, dy]) => isStreet(tx + dx, ty + dy));
          if (s && (town(DISTRICTS[st.grid[(ty + s[2]) * W + tx + s[1]]]) || hash(i, 621) < 0.3)) trees.push([wx + s[1] * 0.25, LAND_TOP, wz + s[2] * 0.25, 0]);
        }
      }
      // and on every district square
      for (const [j, sq] of ctx.squares?.() ?? []) if (j === sq.tiles[0]) { const [x, z] = toWorld(j % W, (j / W) | 0); trees.push([x + 0.3, LAND_TOP + 0.01, z - 0.3, 0]); }
      inst(starGeo, litMat, stars, false);
      glow(sp, sc, bigGlow); // a warm halo round each star
      if (anyWire) { const mesh = new THREE.Mesh(wire.merge(), ctx.vcMat); group.add(mesh); }
      const bulbs = glow(bp, bc);
      if (bulbs) twinkle.push(bulbs);
      inst(treeGeo, ctx.vcMat, trees);
      for (const [x, y, z] of trees) {
        for (let k = 0; k < 18; k++) { const a = k * 2.1, t = k / 18, r = 0.2 - t * 0.15; tp.push(x + Math.cos(a) * r, y + 0.12 + t * 0.44, z + Math.sin(a) * r); c.set(BULBS[k % BULBS.length]); tc.push(c.r, c.g, c.b); }
      }
      const tl = glow(tp, tc);
      glow(trees.flatMap(([x, y, z]) => [x, y + 0.66, z]), trees.flatMap(() => [1, 0.85, 0.4]), bigGlow); // the stars on top
      if (tl) twinkle.push(tl);
    }

    if (month === JUNE) {
      const poles = [...maypoleSpots(st)].map((i) => { const [wx, wz] = toWorld(i % W, (i / W) | 0); return [wx, LAND_TOP, wz, hash(i, 631) * Math.PI]; });
      inst(poleGeo, ctx.vcMat, poles);
      // a ring of dancers round each pole
      const n = poles.length * 8;
      if (n) {
        const mesh = new THREE.InstancedMesh(dancerGeo, ctx.vcMat, n);
        mesh.castShadow = true;
        poles.forEach(([x, y, z], k) => { for (let j = 0; j < 8; j++) { dancers.push({ x, y, z, a: (j / 8) * Math.PI * 2, k: dancers.length }); mesh.setColorAt(dancers.length - 1, c.set(DRESS[(j + k) % DRESS.length])); } });
        mesh.userData.dance = true;
        group.add(mesh);
        dancers.mesh = mesh;
      }
    }
    ctx.world.add(group);
  }

  const dm = new THREE.Matrix4(), dq = new THREE.Quaternion(), dp = new THREE.Vector3(), dUp = new THREE.Vector3(0, 1, 0), dOne = new THREE.Vector3(1, 1, 1);
  /** Every frame: a new month redoes the lot; dancers go round (by day), bulbs twinkle. */
  function update(t, hour) {
    const st = ctx.st;
    if (!st) return;
    if (`${monthOf(st)}|${st.levelVer ?? 0}|${st.roadCount ?? 0}` !== key) {
      // into or out of June: the parks clear a lawn round each maypole (the buildings rebuild, and this with them)
      const was = month, now = monthOf(st);
      if (was >= 0 && was !== now && (was === JUNE || now === JUNE) && ctx.rebuildBuildings) ctx.rebuildBuildings();
      else build();
    }
    if (dancers.mesh) {
      const out = hour >= 9 && hour < 22;
      dancers.mesh.visible = out;
      if (out) {
        for (const d of dancers) {
          const a = d.a + t * 0.5, hop = Math.abs(Math.sin(t * 5 + d.k)) * 0.012;
          dancers.mesh.setMatrixAt(d.k, dm.compose(dp.set(d.x + Math.cos(a) * 0.17, d.y + hop, d.z + Math.sin(a) * 0.17), dq.setFromAxisAngle(dUp, -a), dOne));
        }
        dancers.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    glowMat.size = 0.24 + Math.sin(t * 2.3) * 0.02;
  }
  /** How dark it is: 0 by day, 1 at night. */
  function setGlow(g) { glowMat.opacity = Math.min(1, g * 1.2); bigGlow.opacity = g; litMat.emissiveIntensity = 0.25 + g * 0.9; }
  return { build, update, setGlow, get month() { return month; } };
}
