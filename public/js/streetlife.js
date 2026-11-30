// Streets full of life, toy-style: people bob along the pavement between their front doors and
// the nearest stop (out in the morning, home in the evening), shops put café tables out on fine
// days, and little delivery vans trundle up to the shops with a parcel.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { parts, toWorld, LAND_TOP, hash } from "./geo.js";
import { W, H, ZONE } from "./map.js";
import { idx, isHead, timeOf, demandAt, useOf, drivable, stationAt } from "./world.js";

const MAX_WALKERS = 360, WALK_SPEED = 0.32, VAN_SPEED = 0.9, MAX_VANS = 5;
const COATS = ["#e0453a", "#3a7fd0", "#f2c23a", "#4caf6a", "#9a5bc4", "#f4f0e4", "#f28ac0"];
const UMBRELLAS = ["#1d2329", "#c8352b", "#f2c23a", "#1f4e8c", "#2f7d5b", "#e8e2d6"];
const VAN_COLORS = ["#f2c23a", "#e4403a", "#2f9d6a", "#3d7fd1", "#f4f1ea"];

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createStreetLife(ctx) {
  const group = new THREE.Group();
  ctx.scene.add(group);
  const rbox = (w, h, d, r = 0.01) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));

  // ---------------------------------------------------------------- the street grid
  const walkable = (st, i) => st.zone[i] === ZONE.STREET || !!stationAt(st, i % W, (i / W) | 0);
  /** Shortest way along the streets from tile a to tile b (each a lot or a station next to a street). */
  function route(st, a, b, ok, limit = 10) {
    const prev = new Map([[a, -1]]);
    let frontier = [a];
    for (let d = 0; d < limit && frontier.length && !prev.has(b); d++) {
      const next = [];
      for (const i of frontier) {
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = idx(nx, ny);
          if (prev.has(j) || (j !== b && !ok(st, j))) continue;
          prev.set(j, i);
          next.push(j);
        }
      }
      frontier = next;
    }
    if (!prev.has(b)) return null;
    const out = [];
    for (let i = b; i !== -1; i = prev.get(i)) out.push(i);
    return out.reverse();
  }
  /** World points along a tile route, kept to one side (the pavement, or the lane), corners rounded. */
  function lanePoints(tiles, side) {
    const c = tiles.map((i) => toWorld(i % W, (i / W) | 0));
    let pts = [];
    for (let k = 0; k < c.length - 1; k++) {
      const [ax, az] = c[k], [bx, bz] = c[k + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len;
      pts.push([ax + nx * side, az + nz * side], [bx + nx * side, bz + nz * side]);
    }
    for (let r = 0; r < 2; r++) {
      const out = [pts[0]];
      for (let k = 0; k < pts.length - 1; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
        out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
      }
      out.push(pts[pts.length - 1]);
      pts = out;
    }
    let total = 0;
    const lens = [0];
    for (let k = 1; k < pts.length; k++) { total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); lens.push(total); }
    return { pts, lens, total };
  }
  function along(path, d) {
    const { pts, lens } = path;
    let k = 1;
    while (k < lens.length - 1 && lens[k] < d) k++;
    const seg = Math.max(1e-6, lens[k] - lens[k - 1]), f = Math.min(1, Math.max(0, (d - lens[k - 1]) / seg));
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k];
    return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, yaw: Math.atan2(-(bz - az), bx - ax) };
  }

  // ---------------------------------------------------------------- people walking to and from the stop
  const personGeo = (coat) => {
    const p = parts();
    p.add(new THREE.CapsuleGeometry(0.016, 0.03, 2, 6), coat, { y: 0.032 });
    p.add(new THREE.SphereGeometry(0.014, 8, 6), "#f1c9a5", { y: 0.072 });
    return p.merge();
  };
  const walkerMeshes = COATS.map((c) => { const m = new THREE.InstancedMesh(personGeo(c), ctx.vcMat, Math.ceil(MAX_WALKERS / COATS.length) + 4); m.count = 0; m.frustumCulled = false; m.castShadow = true; group.add(m); return m; });
  const umbrellaGeo = (() => { const p = parts(); p.add(new THREE.ConeGeometry(0.05, 0.026, 8), "#ffffff", { y: 0.115 }); p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.06, 4), "#3b4248", { y: 0.085 }); return p.merge(); })();
  const umbrellas = new THREE.InstancedMesh(umbrellaGeo, ctx.vcMat, MAX_WALKERS);
  umbrellas.count = 0; umbrellas.frustumCulled = false; group.add(umbrellas);
  const routeCache = new Map(); // station id -> { ver, homes: [path], shops: [path] }
  let walkers = [];
  /** Routes from a station to the doors of lots round it (homes and shops), worked out once. */
  function routesFor(st, s) {
    const c = routeCache.get(s.id);
    if (c && c.ver === (st.levelVer ?? 0)) return c;
    const out = { ver: st.levelVer ?? 0, homes: [], shops: [] };
    const from = idx(s.x, s.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = s.x + dx, y = s.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = idx(x, y);
      if (st.zone[i] !== ZONE.LOT || !st.level[i] || hash(i, 77) > 0.5) continue;
      const r = route(st, from, i, walkable, 8);
      if (!r || r.length < 3) continue;
      const path = lanePoints(r, (hash(i, 78) < 0.5 ? 1 : -1) * 0.36);
      (useOf(st, i) ? out.shops : out.homes).push(path);
    }
    routeCache.set(s.id, out);
    return out;
  }
  let lastT = null;
  function updateWalkers(st, dtGame, near, hour, weekend, rain) {
    // how many are out round each station follows the hour and how busy the stop is
    const dem = demandAt(hour, weekend);
    const morning = dem.hw / Math.max(1e-6, dem.hw + dem.wh) > 0.5;
    const busy = Math.min(1.2, dem.total * 0.7);
    for (const s of st.stations) {
      if (!isHead(s) || s.ferry || s.airport || !near(s.x, s.y)) continue;
      const want = Math.round(Math.min(10, (1.5 + s.waiting.length * 0.2) * busy));
      const mine = walkers.filter((w) => w.sid === s.id).length;
      if (mine >= want || walkers.length >= MAX_WALKERS || Math.random() > dtGame * 1.5) continue;
      const r = routesFor(st, s);
      // mornings: out of the homes to the stop, and off the tram to the shops and offices; evenings the other way
      const toStation = Math.random() < 0.5;
      const pool = toStation === morning ? r.homes : r.shops;
      const list = pool.length ? pool : r.homes.length ? r.homes : r.shops;
      if (!list.length) continue;
      const path = list[Math.floor(Math.random() * list.length)];
      walkers.push({ sid: s.id, path, d: toStation ? path.total : 0, dir: toStation ? -1 : 1, sp: WALK_SPEED * (0.8 + Math.random() * 0.4), coat: Math.floor(Math.random() * COATS.length), ph: Math.random() * 6, brolly: Math.floor(Math.random() * UMBRELLAS.length), born: performance.now() });
    }
    for (const m of walkerMeshes) m.count = 0;
    umbrellas.count = 0;
    const dummy = new THREE.Object3D(), c = new THREE.Color();
    walkers = walkers.filter((w) => {
      w.d += w.dir * w.sp * dtGame;
      if (w.d < 0 || w.d > w.path.total) return false;
      const p = along(w.path, w.d);
      const t = performance.now() / 1000;
      const hop = Math.abs(Math.sin(t * 9 + w.ph)) * 0.012 * (dtGame > 0 ? 1 : 0);
      // pop in at the door or the stop, pop out at the other end
      const ends = Math.min(w.d, w.path.total - w.d) / 0.15;
      const sc = 1.5 * Math.min(1, ends);
      dummy.position.set(p.x, LAND_TOP + hop, p.z);
      dummy.rotation.set(0, p.yaw + (w.dir < 0 ? Math.PI : 0) + Math.sin(t * 9 + w.ph) * 0.12, 0);
      dummy.scale.set(sc * (1 + (0.012 - hop) * 4), sc * (1 - (0.012 - hop) * 4), sc);
      dummy.updateMatrix();
      const m = walkerMeshes[w.coat];
      if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, dummy.matrix);
      if (rain > 0.3 && umbrellas.count < MAX_WALKERS) {
        umbrellas.setMatrixAt(umbrellas.count, dummy.matrix);
        umbrellas.setColorAt(umbrellas.count++, c.set(UMBRELLAS[w.brolly]));
      }
      return true;
    });
    for (const m of walkerMeshes) m.instanceMatrix.needsUpdate = true;
    umbrellas.instanceMatrix.needsUpdate = true;
    if (umbrellas.instanceColor) umbrellas.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- café tables outside the shops
  const cafeGeo = (() => {
    const p = parts();
    for (const [x, z] of [[-0.07, 0], [0.07, 0]]) {
      p.add(new THREE.CylinderGeometry(0.028, 0.028, 0.005, 12), "#f4f1ea", { x, y: 0.045, z }); // table top
      p.add(new THREE.CylinderGeometry(0.004, 0.004, 0.045, 5), "#3b4248", { x, y: 0.022, z });
      for (const sg of [-1, 1]) p.add(new RoundedBoxGeometry(0.022, 0.03, 0.022, 1, 0.005), "#2f7d5b", { x: x + sg * 0.035, y: 0.015, z }); // chairs
    }
    return p.merge();
  })();
  const parasolGeo = (() => { const p = parts(); p.add(new THREE.ConeGeometry(0.06, 0.03, 8), "#ffffff", { y: 0.12 }); p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.1, 4), "#f4f1ea", { y: 0.06 }); return p.merge(); })();
  const MAX_CAFES = 160;
  const cafes = new THREE.InstancedMesh(cafeGeo, ctx.vcMat, MAX_CAFES), parasols = new THREE.InstancedMesh(parasolGeo, ctx.vcMat, MAX_CAFES * 2), sitters = new THREE.InstancedMesh(personGeo("#ffffff"), ctx.vcMat, MAX_CAFES * 3);
  for (const m of [cafes, parasols, sitters]) { m.count = 0; m.frustumCulled = false; m.castShadow = true; group.add(m); }
  let cafeVer = -1, cafeSpots = [];
  function placeCafes(st) {
    if (cafeVer === (st.levelVer ?? 0) && cafeSpots.length) return;
    cafeVer = st.levelVer ?? 0;
    cafeSpots = [];
    for (let i = 0; i < W * H && cafeSpots.length < MAX_CAFES; i++) {
      if (st.zone[i] !== ZONE.LOT || !st.level[i] || useOf(st, i) !== 1 || hash(i, 91) > 0.45) continue;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const j = (x + dx) + (y + dy) * W;
        if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H || st.zone[j] !== ZONE.STREET || stationAt(st, x + dx, y + dy)) continue;
        const [wx, wz] = toWorld(x, y);
        cafeSpots.push({ i, x: wx + dx * 0.66, z: wz + dy * 0.66, yaw: dx ? Math.PI / 2 : 0, colour: ["#c8352b", "#2f7d5b", "#1f4e8c", "#e0892f"][Math.floor(hash(i, 92) * 4)], sit: Math.floor(hash(i, 93) * 4) });
        break;
      }
    }
  }
  function updateCafes(st, hour, season, rain, near) {
    placeCafes(st);
    const open = (season === "summer" || season === "spring") && hour >= 10 && hour < 21.5 && rain < 0.2;
    cafes.count = parasols.count = sitters.count = 0;
    if (!open) return;
    const dummy = new THREE.Object3D(), c = new THREE.Color(), t = performance.now() / 1000;
    for (const sp of cafeSpots) {
      if (!near(sp.x + W / 2 - 0.5, sp.z + H / 2 - 0.5)) continue;
      dummy.position.set(sp.x, LAND_TOP, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.setScalar(1.3);
      dummy.updateMatrix();
      cafes.setMatrixAt(cafes.count++, dummy.matrix);
      for (const sg of [-1, 1]) {
        const o = new THREE.Vector3(sg * 0.07, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw).multiplyScalar(1.3);
        dummy.position.set(sp.x + o.x, LAND_TOP, sp.z + o.z);
        dummy.updateMatrix();
        parasols.setMatrixAt(parasols.count, dummy.matrix);
        parasols.setColorAt(parasols.count++, c.set(sp.colour));
      }
      // a few people having a fika, nodding along
      for (let k = 0; k < sp.sit; k++) {
        const o = new THREE.Vector3((k - 1) * 0.07, 0, (k % 2 ? 1 : -1) * 0.035).applyAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw).multiplyScalar(1.3);
        dummy.position.set(sp.x + o.x, LAND_TOP + 0.012 + Math.abs(Math.sin(t * 2 + sp.i + k)) * 0.004, sp.z + o.z);
        dummy.rotation.set(0, sp.yaw + Math.sin(t * 1.3 + k) * 0.3, 0);
        dummy.scale.setScalar(1.25);
        dummy.updateMatrix();
        sitters.setMatrixAt(sitters.count, dummy.matrix);
        sitters.setColorAt(sitters.count++, c.set(COATS[(sp.i + k) % COATS.length]));
      }
    }
    for (const m of [cafes, parasols, sitters]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- delivery vans
  const vanGeo = (colour) => {
    const p = parts();
    p.add(rbox(0.16, 0.08, 0.09, 0.02), colour, { x: -0.02, y: 0.065 }); // the box at the back
    p.add(rbox(0.07, 0.06, 0.088, 0.02), colour, { x: 0.075, y: 0.055 }); // the cab
    p.add(new THREE.BoxGeometry(0.03, 0.03, 0.09), "#bfe3f0", { x: 0.098, y: 0.065 }); // windscreen
    p.add(new THREE.BoxGeometry(0.1, 0.035, 0.092), "#ffffff", { x: -0.02, y: 0.07 }); // a white band for the name
    for (const x of [-0.06, 0.07]) for (const sg of [-1, 1]) p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 10).rotateX(Math.PI / 2), "#22262a", { x, y: 0.018, z: sg * 0.042 });
    for (const sg of [-1, 1]) p.add(new THREE.SphereGeometry(0.008, 6, 4), "#f2a516", { x: -0.1, y: 0.04, z: sg * 0.035 }); // rear lights
    return p.merge();
  };
  const vanGeos = VAN_COLORS.map(vanGeo);
  const parcelGeo = (() => { const p = parts(); p.add(new THREE.CapsuleGeometry(0.016, 0.03, 2, 6), "#7a4a2a", { y: 0.032 }); p.add(new THREE.SphereGeometry(0.014, 8, 6), "#f1c9a5", { y: 0.072 }); p.add(new RoundedBoxGeometry(0.04, 0.03, 0.03, 1, 0.006), "#c9955a", { x: 0.02, y: 0.05 }); return p.merge(); })();
  const vans = [];
  let nextVan = 0;
  function spawnVan(st, near, target) {
    // a shop near the view, reached from a street a few tiles off
    const shops = [];
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = target[0] + dx, y = target[1] + dy;
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      const i = idx(x, y);
      if (st.zone[i] === ZONE.LOT && st.level[i] && useOf(st, i) === 1) shops.push(i);
    }
    if (!shops.length) return;
    const shop = shops[Math.floor(Math.random() * shops.length)];
    const sx = shop % W, sy = (shop / W) | 0;
    const door = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => idx(sx + dx, sy + dy)).find((j) => drivable(st, j));
    if (door == null) return;
    const starts = [];
    for (let k = 0; k < 30; k++) {
      const x = sx + Math.round((Math.random() - 0.5) * 14), y = sy + Math.round((Math.random() - 0.5) * 14);
      if (x >= 0 && y >= 0 && x < W && y < H && drivable(st, idx(x, y))) starts.push(idx(x, y));
    }
    for (const a of starts) {
      const there = route(st, a, door, drivable, 16);
      if (!there || there.length < 5) continue;
      const away = route(st, door, starts[(starts.indexOf(a) + 1) % starts.length], drivable, 16);
      const g = new THREE.Group();
      const body = new THREE.Mesh(vanGeos[Math.floor(Math.random() * vanGeos.length)], ctx.vcMat);
      body.castShadow = true;
      body.rotation.order = "YXZ";
      g.add(body);
      const courier = new THREE.Mesh(parcelGeo, ctx.vcMat);
      courier.visible = false;
      g.add(courier);
      group.add(g);
      const [dx0, dz0] = toWorld(sx, sy);
      vans.push({ legs: [lanePoints(there, 0.2), away && away.length > 2 ? lanePoints(away, 0.2) : null], leg: 0, d: 0, speed: 0, wait: 0, g, body, courier, door: [dx0, dz0], lean: 0, yaw: null });
      return;
    }
  }
  function updateVans(st, dtGame, near, hour, target) {
    const t = performance.now() / 1000;
    // deliveries come in the morning and early afternoon
    const often = hour >= 6 && hour < 15 ? 1 : hour >= 15 && hour < 19 ? 0.4 : 0.05;
    nextVan -= dtGame * often;
    if (nextVan <= 0 && vans.length < MAX_VANS) { nextVan = 4 + Math.random() * 6; spawnVan(st, near, target); }
    for (let k = vans.length - 1; k >= 0; k--) {
      const v = vans[k];
      const path = v.legs[v.leg];
      if (!path) { group.remove(v.g); vans.splice(k, 1); continue; }
      if (v.wait > 0) {
        // parked outside the shop, rocking a little: the courier hops the parcel to the door and back
        v.wait -= dtGame;
        const f = 1 - v.wait / 3;
        const p = along(path, path.total);
        const tx = v.door[0], tz = v.door[1];
        const k2 = f < 0.5 ? f * 2 : (1 - f) * 2;
        v.courier.visible = true;
        v.courier.position.set((tx - p.x) * k2 * 0.6, Math.abs(Math.sin(t * 10)) * 0.02, (tz - p.z) * k2 * 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), -v.g.rotation.y);
        v.courier.scale.setScalar(1.3);
        v.body.rotation.x = 0;
        v.body.scale.y = 1 + Math.sin(t * 8) * 0.01;
        if (v.wait <= 0) { v.courier.visible = false; v.leg++; v.d = 0; v.speed = 0; }
        continue;
      }
      const s0 = v.speed;
      v.speed = Math.min(VAN_SPEED, v.speed + dtGame * 1.5);
      if (path.total - v.d < 0.5) v.speed = Math.max(0.15, Math.min(v.speed, (path.total - v.d) * 2)); // ease in to park
      v.d = Math.min(path.total, v.d + v.speed * dtGame);
      const p = along(path, v.d);
      const yaw0 = v.yaw ?? p.yaw;
      let turn = p.yaw - yaw0; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      v.yaw = yaw0 + turn * Math.min(1, dtGame * 10);
      v.lean += (Math.max(-0.3, Math.min(0.3, (turn / Math.max(1e-3, dtGame)) * v.speed * 0.1)) - v.lean) * Math.min(1, dtGame * 8);
      v.g.position.set(p.x, LAND_TOP + Math.abs(Math.sin(t * 16)) * 0.004, p.z);
      v.g.rotation.y = v.yaw;
      v.body.rotation.x = v.lean;
      v.body.rotation.z = (v.speed - s0) / Math.max(1e-3, dtGame) * 0.03; // nods on pulling away
      const ends = Math.min(1, v.d / 0.3, v.leg === 1 ? (path.total - v.d) / 0.3 : 1);
      v.g.scale.setScalar(1.3 * Math.max(0.01, v.leg === 0 && v.d < 0.3 ? v.d / 0.3 : ends));
      if (v.d >= path.total) {
        if (v.leg === 0) v.wait = 3;
        else { group.remove(v.g); vans.splice(k, 1); }
      }
    }
  }

  // ---------------------------------------------------------------- every frame
  function updateStreetLife() {
    const st = ctx.st;
    if (!st || st.backdrop) return;
    const dtGame = lastT == null ? 0 : Math.max(0, Math.min(0.5, st.t - lastT));
    lastT = st.t;
    const camDist = ctx.camera.position.distanceTo(ctx.controls.target);
    const target = [ctx.controls.target.x + W / 2 - 0.5, ctx.controls.target.z + H / 2 - 0.5];
    const reach = Math.max(8, camDist * 1.1);
    const near = (x, y) => camDist < 40 && Math.hypot(x - target[0], y - target[1]) < reach;
    const { hour, weekend } = timeOf(st);
    const rain = ctx.eventsKit.rainAmt ?? 0;
    updateWalkers(st, dtGame, near, hour, weekend, rain);
    updateCafes(st, hour, ctx.cityscapeKit.season, rain, near);
    if (camDist < 40) updateVans(st, dtGame, near, hour, target);
  }
  /** A new city: everyone goes home. */
  function resetStreetLife() {
    walkers = [];
    routeCache.clear();
    cafeVer = -1;
    for (const v of vans) group.remove(v.g);
    vans.length = 0;
    lastT = null;
  }

  return { updateStreetLife, resetStreetLife, get walkerCount() { return walkers.length; }, get vanCount() { return vans.length; }, get cafeCount() { return cafes.count; } };
}
