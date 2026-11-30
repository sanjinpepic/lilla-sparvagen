// the city grows: clouds over closed districts
import { W, H } from "./map.js";
import { isOpenDistrict, idx } from "./world.js";
import { toWorld, parts, hash, LAND_TOP } from "./geo.js";
import * as THREE from "three";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createGrowth(ctx) {
  // ---------------------------------------------------------------- the city grows: clouds over closed districts
  let openBounds = { x0: -W / 2 - 6, x1: W / 2 + 6, z0: -H / 2 - 6, z1: H / 2 + 6 };
  function computeBounds() {
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let i = 0; i < W * H; i++) {
      if (ctx.st.grid[i] === "~" || !isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      const x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const m = 7;
    const [ax, az] = toWorld(x0, y0), [bx, bz] = toWorld(x1, y1);
    openBounds = { x0: ax - m, x1: bx + m, z0: az - m, z1: bz + m };
  }
  const cloudGeo = (() => {
    const p = parts();
    p.add(new THREE.IcosahedronGeometry(0.55, 1), "#ffffff", { y: 0.1 });
    p.add(new THREE.IcosahedronGeometry(0.42, 1), "#f7f9fb", { x: 0.5, y: -0.02, z: 0.1 });
    p.add(new THREE.IcosahedronGeometry(0.4, 1), "#f4f7fa", { x: -0.48, y: -0.04, z: -0.05 });
    p.add(new THREE.IcosahedronGeometry(0.34, 1), "#ffffff", { x: 0.1, y: 0.02, z: 0.42 });
    p.add(new THREE.IcosahedronGeometry(0.32, 1), "#eef2f6", { x: -0.15, y: -0.05, z: -0.4 });
    return p.merge();
  })();
  const cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, transparent: true, opacity: 0.96 });
  const clouds = new Map(); // district -> { mesh, items, fade }
  function buildClouds() {
    for (const [, c] of clouds) ctx.scene.remove(c.mesh);
    clouds.clear();
    const by = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y), g = ctx.st.grid[i];
      if (g === "~" || isOpenDistrict(ctx.st, g)) continue;
      // one puff every couple of tiles, a little jittered
      if ((x + (y % 2) * 1) % 2 || y % 2) continue;
      (by[g] ??= []).push(i);
    }
    for (const [d, tiles] of Object.entries(by)) {
      const mesh = new THREE.InstancedMesh(cloudGeo, cloudMat, tiles.length);
      const items = tiles.map((i) => {
        const [wx, wz] = toWorld(i % W, (i / W) | 0);
        return { x: wx + (hash(i, 51) - 0.5) * 1.2, y: 1.3 + hash(i, 52) * 0.9, z: wz + (hash(i, 53) - 0.5) * 1.2, s: 1.4 + hash(i, 54) * 1.1, r: hash(i, 55) * 6.28, ph: hash(i, 56) * 6.28 };
      });
      mesh.castShadow = true;
      ctx.scene.add(mesh);
      clouds.set(d, { mesh, items, fade: null });
    }
  }
  const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), cs = new THREE.Vector3(), cp = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  function updateClouds(t, now) {
    for (const [d, c] of clouds) {
      const k = c.fade ? Math.min(1, (now - c.fade) / 2600) : 0;
      c.items.forEach((it, j) => {
        const lift = k * k * 6, shrink = 1 - k;
        cp.set(it.x + Math.sin(t * 0.1 + it.ph) * 0.3 + k * 3 * Math.cos(it.ph), it.y + Math.sin(t * 0.4 + it.ph) * 0.08 + lift, it.z + k * 3 * Math.sin(it.ph));
        cq.setFromAxisAngle(yAxis, it.r);
        cs.setScalar(it.s * Math.max(0.001, shrink));
        cm.compose(cp, cq, cs);
        c.mesh.setMatrixAt(j, cm);
      });
      c.mesh.instanceMatrix.needsUpdate = true;
      if (k >= 1) { ctx.scene.remove(c.mesh); clouds.delete(d); }
    }
  }
  /** Buildings that rise out of the ground (when a district opens), staggered by start time. */
  const rises = new Map();
  /** A district joins the city: clouds lift, houses grow up in a wave from where you came from. */
  function openDistrict(d, via) {
    computeBounds();
    ctx.computeRamps();
    ctx.buildLand();
    ctx.buildLamps();
    ctx.buildBuildings();
    const now = performance.now();
    const c = clouds.get(d);
    if (c) c.fade = now;
    // the wave starts at the edge nearest the district you grew from
    const from = [];
    for (let i = 0; i < W * H; i++) if (ctx.st.grid[i] === via) from.push(i);
    let fx = 0, fy = 0;
    for (const i of from) { fx += i % W; fy += (i / W) | 0; }
    fx /= from.length || 1; fy /= from.length || 1;
    for (let i = 0; i < W * H; i++) {
      if (ctx.st.grid[i] !== d || !ctx.buildingIndex.has(i)) continue;
      const dist = Math.hypot((i % W) - fx, ((i / W) | 0) - fy);
      rises.set(i, now + 600 + dist * 90 + hash(i, 60) * 300);
    }
  }
  function updateRises(now) {
    if (!rises.size) return;
    const m = new THREE.Matrix4(), sc = new THREE.Vector3();
    for (const [i, start] of rises) {
      const k = (now - start) / 700;
      const f = k <= 0 ? 0.001 : k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      for (const it of ctx.buildingIndex.get(i) ?? []) {
        sc.copy(it.scale);
        sc.y *= f;
        m.compose(it.pos, it.q, sc);
        it.mesh.setMatrixAt(it.k, m);
        it.mesh.instanceMatrix.needsUpdate = true;
      }
      if (k >= 1) rises.delete(i);
    }
  }

  // ---------------------------------------------------------------- new places (council projects)
  let placeGroup = null;
  const placeGeoCache = new Map();
  function placeGeo(kind) {
    if (placeGeoCache.has(kind)) return placeGeoCache.get(kind);
    const p = parts();
    const win = (x, y, z, w, h, ry = 0) => p.add(new THREE.BoxGeometry(w, h, 0.01), "#3b5266", { x, y, z, ry });
    if (kind === "hospital") {
      p.add(new THREE.BoxGeometry(0.84, 0.62, 0.7), "#f4f4ef", { y: 0.31 });
      for (let k = 0; k < 3; k++) win(0, 0.15 + k * 0.18, 0.355, 0.7, 0.07);
      p.add(new THREE.BoxGeometry(0.3, 0.02, 0.08), "#e5484d", { y: 0.63 });
      p.add(new THREE.BoxGeometry(0.08, 0.02, 0.3), "#e5484d", { y: 0.63 });
      p.add(new THREE.CylinderGeometry(0.16, 0.16, 0.012, 16), "#9fa8ad", { x: 0.22, y: 0.625, z: -0.18 }); // helipad
    } else if (kind === "arena") {
      p.add(new THREE.CylinderGeometry(0.46, 0.48, 0.24, 24), "#e9ecef", { y: 0.12 });
      p.add(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 24), "#3fa45a", { y: 0.245 });
      p.add(new THREE.TorusGeometry(0.42, 0.03, 4, 24), "#2f7de1", { y: 0.24, rx: Math.PI / 2 });
    } else if (kind === "school") {
      p.add(new THREE.BoxGeometry(0.86, 0.34, 0.36), "#e8b04a", { y: 0.17, z: -0.2 });
      p.add(new THREE.BoxGeometry(0.36, 0.34, 0.5), "#e8b04a", { x: -0.25, y: 0.17, z: 0.18 });
      p.add(new THREE.BoxGeometry(0.9, 0.05, 0.4), "#8f4a36", { y: 0.365, z: -0.2 });
      for (let k = 0; k < 4; k++) win(-0.3 + k * 0.2, 0.2, -0.015, 0.1, 0.12);
      p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 12), "#ffffff", { x: 0.2, y: 0.3, z: -0.015, rx: Math.PI / 2 });
    } else if (kind === "office park") {
      p.add(new THREE.BoxGeometry(0.32, 1.25, 0.32), "#5d8fb8", { x: -0.2, y: 0.625, z: -0.15 });
      p.add(new THREE.BoxGeometry(0.3, 0.9, 0.3), "#7aa9cc", { x: 0.22, y: 0.45, z: 0.15 });
      for (let k = 0; k < 8; k++) p.add(new THREE.BoxGeometry(0.33, 0.012, 0.33), "#d8e4ea", { x: -0.2, y: 0.1 + k * 0.15, z: -0.15 });
      for (let k = 0; k < 6; k++) p.add(new THREE.BoxGeometry(0.31, 0.012, 0.31), "#d8e4ea", { x: 0.22, y: 0.1 + k * 0.14, z: 0.15 });
    } else if (kind === "shopping centre") {
      p.add(new THREE.BoxGeometry(0.9, 0.28, 0.8), "#d9d2c3", { y: 0.14 });
      ["#e5484d", "#f2a516", "#2f7de1", "#3fb35a"].forEach((c, k) => p.add(new THREE.BoxGeometry(0.2, 0.06, 0.01), c, { x: -0.32 + k * 0.21, y: 0.24, z: 0.405 }));
      win(0, 0.08, 0.405, 0.7, 0.1);
      p.add(new THREE.BoxGeometry(0.4, 0.06, 0.4), "#9fcfe0", { y: 0.31 });
    } else {
      // museum: a little temple of culture
      p.add(new THREE.BoxGeometry(0.8, 0.06, 0.62), "#e8e1d2", { y: 0.03 });
      p.add(new THREE.BoxGeometry(0.66, 0.34, 0.42), "#efe7d6", { y: 0.23, z: -0.06 });
      for (let k = 0; k < 6; k++) p.add(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), "#ffffff", { x: -0.3 + k * 0.12, y: 0.23, z: 0.22 });
      p.add(new THREE.BoxGeometry(0.78, 0.05, 0.58), "#e8e1d2", { y: 0.42 });
      p.add(new THREE.ConeGeometry(0.46, 0.18, 3), "#d6cbb2", { y: 0.53, z: 0.0, rz: 0, ry: Math.PI / 2, rx: 0 });
    }
    const g = p.merge();
    placeGeoCache.set(kind, g);
    return g;
  }
  function buildPlaces() {
    if (placeGroup) ctx.world.remove(placeGroup);
    placeGroup = new THREE.Group();
    for (const q of ctx.st.places ?? []) {
      if (!isOpenDistrict(ctx.st, ctx.st.grid[q.i])) continue;
      const [wx, wz] = toWorld(q.x, q.y);
      const mesh = new THREE.Mesh(placeGeo(q.kind), ctx.vcMat);
      mesh.position.set(wx, LAND_TOP, wz);
      mesh.rotation.y = (q.i % 4) * (Math.PI / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      placeGroup.add(mesh);
    }
    ctx.world.add(placeGroup);
  }
  function addPlace() { buildPlaces(); ctx.buildBuildings(); }

  return {
    computeBounds,
    buildClouds,
    updateClouds,
    rises,
    openDistrict,
    updateRises,
    buildPlaces,
    addPlace,
    get openBounds() { return openBounds; }, set openBounds(v) { openBounds = v; },
  };
}
