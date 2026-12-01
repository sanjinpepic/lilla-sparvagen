// More people about town, each on their own hours: buskers playing on the squares and shopping
// streets (fine afternoons), dog walkers on the residential streets (mornings and evenings),
// school children in little groups with their satchels (weekday mornings), and joggers along the
// quays (early and after work). They walk up and down a stretch of sidewalk; placed again when the
// buildings are rebuilt.
import * as THREE from "three";
import { parts, toWorld, LAND_TOP, hash, CURB, WALK } from "./geo.js";
import { W, H, ZONE, DISTRICTS } from "./map.js";
import { isOpenDistrict, isWater, stationAt, useOf, timeOf } from "./world.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTownLife(ctx) {
  const group = new THREE.Group();
  ctx.scene.add(group);
  const person = (coat, s = 1, extra) => {
    const p = parts();
    p.add(new THREE.CapsuleGeometry(0.016 * s, 0.03 * s, 1, 6), coat, { y: 0.032 * s });
    p.add(new THREE.SphereGeometry(0.014 * s, 6, 5), "#f1c9a5", { y: 0.072 * s });
    extra?.(p, s);
    return p.merge();
  };
  const GEO = {
    busker: person("#7a3d6a", 1, (p) => { p.add(new THREE.BoxGeometry(0.04, 0.012, 0.008), "#a0703c", { x: 0.012, y: 0.045, z: 0.016, rz: 0.4 }); p.add(new THREE.CylinderGeometry(0.014, 0.012, 0.006, 8), "#3a2a20", { x: 0.03, y: 0.003, z: 0.025 }); }), // a guitar, and the hat for coins
    walker: person("#3a5f7a"),
    dog: (() => { const p = parts(); p.add(new THREE.BoxGeometry(0.03, 0.014, 0.012), "#8a5a36", { y: 0.016 }); p.add(new THREE.BoxGeometry(0.012, 0.012, 0.01), "#8a5a36", { x: 0.018, y: 0.026 }); for (const x of [-0.01, 0.01]) for (const z of [-0.004, 0.004]) p.add(new THREE.BoxGeometry(0.004, 0.01, 0.004), "#6b4a2e", { x, y: 0.005, z }); return p.merge(); })(),
    kid: person("#e0453a", 0.72, (p, s) => p.add(new THREE.BoxGeometry(0.016, 0.02, 0.01), "#2f5d8a", { x: -0.014 * s, y: 0.04 * s })), // the satchel
    jogger: person("#f2c23a", 1, (p) => p.add(new THREE.BoxGeometry(0.03, 0.004, 0.034), "#1d2329", { y: 0.05 })),
  };
  const meshes = {};
  for (const [k, g] of Object.entries(GEO)) { const m = new THREE.InstancedMesh(g, ctx.vcMat, 80); m.count = 0; m.frustumCulled = false; m.castShadow = true; group.add(m); meshes[k] = m; }
  let agents = [], level = 1; // the Street life setting
  const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ctx.st.zone[y * W + x] === ZONE.STREET;

  function build() {
    agents = [];
    const st = ctx.st;
    if (!st) return;
    const count = { busker: 0, walker: 0, kid: 0, jogger: 0 };
    for (let i = 0; i < W * H; i++) {
      if (st.zone[i] !== ZONE.STREET || isWater(st, i) || st.roadType?.[i] === 3) continue;
      const d = DISTRICTS[st.grid[i]];
      if (!d || !isOpenDistrict(st, st.grid[i])) continue;
      const x = i % W, y = (i / W) | 0;
      if (stationAt(st, x, y)) continue;
      const ew = isStreet(x - 1, y) && isStreet(x + 1, y), ns = isStreet(x, y - 1) && isStreet(x, y + 1);
      if (ew === ns) continue;
      const side = hash(i, 800) < 0.5 ? -1 : 1;
      const [wx, wz] = toWorld(x, y);
      const base = { x: wx, z: wz, ew, off: side * WALK, ph: hash(i, 801) * 6.28 };
      const lot = ew ? (y + side >= 0 && y + side < H ? (y + side) * W + x : -1) : (x + side >= 0 && x + side < W ? y * W + x + side : -1);
      const shops = lot >= 0 && useOf(st, lot) === 1, town = d.kind === "city" || d.kind === "old" || d.kind === "modern";
      const quay = [[0, -1], [0, 1], [1, 0], [-1, 0]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W && yy < H && isWater(st, yy * W + xx); });
      const r = hash(i, 802);
      if (town && shops && r < 0.06 && count.busker < 40) { agents.push({ ...base, kind: "busker", still: true }); count.busker++; }
      else if (quay && r < 0.35 && count.jogger < 60) { agents.push({ ...base, kind: "jogger", speed: 1.6 }); count.jogger++; }
      else if (!shops && (d.kind === "city" || d.kind === "villa" || d.kind === "suburb") && r < 0.08 && count.walker < 70) { agents.push({ ...base, kind: "walker", speed: 0.35, dog: true }); count.walker++; }
      else if (!shops && r > 0.94 && count.kid < 25) { for (let k = 0; k < 3; k++) agents.push({ ...base, kind: "kid", speed: 0.45, lag: k * 0.06, lat: (k - 1) * 0.012 }); count.kid++; }
    }
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  /** When each kind is out: hour of the day, weekday or not, and the weather. */
  function out(kind, hour, weekend, rain) {
    if (kind === "busker") return hour >= 12 && hour < 20 && rain < 0.2 && (ctx.season === "summer" || ctx.season === "spring" || weekend);
    if (kind === "walker") return (hour >= 6.5 && hour < 9) || (hour >= 17 && hour < 21.5);
    if (kind === "kid") return !weekend && ((hour >= 7.4 && hour < 8.3) || (hour >= 14.8 && hour < 15.6));
    if (kind === "jogger") return rain < 0.5 && ((hour >= 6 && hour < 8.5) || (hour >= 17 && hour < 20));
    return false;
  }
  function update(t, life) {
    const st = ctx.st;
    for (const m of Object.values(meshes)) m.count = 0;
    if (!st || !life || !level) return;
    const { hour, weekend } = timeOf(st), rain = ctx.rainAmt ?? 0;
    for (const [k, a] of agents.entries()) {
      if (level < 1 && k % 2) continue; // Light: every other one
      if (!out(a.kind, hour, weekend, rain)) continue;
      const m = meshes[a.kind];
      if (m.count >= 80) continue;
      // up and down the sidewalk: along the tile, turning at each end
      const s = a.still ? 0 : Math.sin(a.ph + t * (a.speed ?? 0.4) - (a.lag ?? 0) * 8) * 0.42;
      const back = !a.still && Math.cos(a.ph + t * (a.speed ?? 0.4) - (a.lag ?? 0) * 8) < 0;
      const lat = a.off + (a.lat ?? 0);
      const px = a.x + (a.ew ? s : lat), pz = a.z + (a.ew ? lat : s);
      const yaw = a.still ? (a.ew ? (a.off > 0 ? Math.PI : 0) : (a.off > 0 ? Math.PI / 2 : -Math.PI / 2)) : (a.ew ? 0 : -Math.PI / 2) + (back ? Math.PI : 0);
      const hop = a.kind === "jogger" ? Math.abs(Math.sin(t * 9 + a.ph)) * 0.01 : a.still ? 0 : Math.abs(Math.sin(t * 6 + a.ph)) * 0.004;
      m.setMatrixAt(m.count++, m4.compose(p3.set(px, LAND_TOP + CURB + hop, pz), q.setFromAxisAngle(up, yaw), one));
      if (a.dog) {
        const d = meshes.dog, f = back ? -1 : 1, dx = a.ew ? 0.06 * f : 0, dz = a.ew ? 0 : 0.06 * f;
        d.setMatrixAt(d.count++, m4.compose(p3.set(px + dx, LAND_TOP + CURB, pz + dz), q.setFromAxisAngle(up, yaw), one));
      }
    }
    for (const m of Object.values(meshes)) m.instanceMatrix.needsUpdate = true;
  }
  return { build, update, setLevel(v) { level = v; }, get group() { return group; } };
}
