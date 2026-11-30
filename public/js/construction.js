// The city at work, toy-style: buildings boing up inside candy-coloured scaffolding while a chunky
// crane swings a stack of toy blocks and little hard-hat workers hop about; and a bouncy bulldozer
// toots up to each house in the way, which jiggles nervously and flops flat in a big cartoon POOF.
// Roadworks too: a hole in the street behind stripy barriers and cones, with a digger that digs.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { parts, toWorld, LAND_TOP, hash } from "./geo.js";
import { W } from "./map.js";
import { GAME_HOUR } from "./world.js";

const BUILD_TIME = GAME_HOUR * 1.4; // game seconds from first scaffold pole to the last hop of joy
const MAX_SITES = 40;
const DOZER_SPEED = 1.3; // tiles a second, give or take a bounce
const POLE = "#3d7fd1", PLANK = "#f2c23a", CRANE = "#f2b705", STRIPE = "#e4403a", DARK = "#2a2f33";
const BLOCKS = ["#e4403a", "#3d7fd1", "#f2c23a", "#2f9d6a", "#f28ac0"];
const CONFETTI = ["#e4403a", "#3d7fd1", "#f2c23a", "#2f9d6a", "#f28ac0", "#ffffff"];

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createConstruction(ctx) {
  const group = new THREE.Group();
  ctx.scene.add(group);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const rbox = (w, h, d, r = 0.012) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
  const spring = (p) => 1 - Math.exp(-6 * p) * Math.cos(p * 14); // overshoots, wobbles, settles
  let sound = () => {};

  // ---------------------------------------------------------------- cartoon puffs and confetti
  const sprite = (draw) => { const cv = document.createElement("canvas"); cv.width = cv.height = 64; draw(cv.getContext("2d")); return new THREE.CanvasTexture(cv); };
  const cloudTex = sprite((g) => {
    // a fluffy cartoon cloud: a few round blobs with a soft grey rim
    for (const [x, y, r] of [[22, 36, 16], [38, 34, 18], [31, 22, 15], [46, 42, 12], [16, 44, 11]]) {
      g.fillStyle = "#c9c2b6"; g.beginPath(); g.arc(x, y + 2, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fbf8f1"; g.beginPath(); g.arc(x, y, r - 1.5, 0, Math.PI * 2); g.fill();
    }
  });
  const dotTex = sprite((g) => { g.fillStyle = "#ffffff"; g.fillRect(16, 16, 32, 32); });
  const flyers = [];
  function poof(x, y, z, size = 0.35, n = 3) {
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false }));
      s.position.set(x + (Math.random() - 0.5) * size * 0.6, y + Math.random() * size * 0.3, z + (Math.random() - 0.5) * size * 0.6);
      s.userData = { t0: performance.now(), life: 900 + Math.random() * 400, s0: size * (0.5 + Math.random() * 0.4), grow: size * 0.8, vy: 0.15, spin: (Math.random() - 0.5) * 2 };
      s.scale.setScalar(0.01);
      group.add(s);
      flyers.push(s);
    }
  }
  function confetti(x, y, z, n = 14) {
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: CONFETTI[k % CONFETTI.length], transparent: true, depthWrite: false }));
      s.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2, v = 0.4 + Math.random() * 0.5;
      s.userData = { t0: performance.now(), life: 1300, s0: 0.035, grow: 0, vx: Math.cos(a) * v * 0.5, vz: Math.sin(a) * v * 0.5, vy: 0.9 + Math.random() * 0.6, gravity: 2.2, spin: (Math.random() - 0.5) * 12 };
      s.scale.setScalar(0.035);
      group.add(s);
      flyers.push(s);
    }
  }
  function updateFlyers(dt, now) {
    for (let k = flyers.length - 1; k >= 0; k--) {
      const s = flyers[k], u = s.userData, a = (now - u.t0) / u.life;
      if (a >= 1) { group.remove(s); s.material.dispose(); flyers.splice(k, 1); continue; }
      if (u.gravity) u.vy -= u.gravity * dt;
      s.position.x += (u.vx ?? 0) * dt; s.position.z += (u.vz ?? 0) * dt; s.position.y += u.vy * dt;
      if (s.position.y < LAND_TOP + 0.01) { s.position.y = LAND_TOP + 0.01; u.vy = 0; u.vx = (u.vx ?? 0) * 0.8; u.vz = (u.vz ?? 0) * 0.8; }
      s.material.rotation += u.spin * dt;
      s.scale.setScalar(u.s0 + u.grow * Math.min(1, a * 2.5));
      s.material.opacity = a < 0.7 ? 1 : 1 - (a - 0.7) / 0.3;
    }
  }

  // ---------------------------------------------------------------- construction sites
  const sites = new Map(); // tile -> site

  /** The building's footprint and height on tile i, from its instanced parts. */
  function footprint(i) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = 0;
    const e = new THREE.Euler();
    for (const it of ctx.buildingIndex.get(i) ?? []) {
      if (it.scale.x < 0.2 && it.scale.z < 0.2) continue; // chimneys, signs and trees
      const sideways = Math.abs(Math.sin(e.setFromQuaternion(it.q).y)) > 0.7;
      const hw = (sideways ? it.scale.z : it.scale.x) / 2, hd = (sideways ? it.scale.x : it.scale.z) / 2;
      x0 = Math.min(x0, it.pos.x - hw); x1 = Math.max(x1, it.pos.x + hw);
      z0 = Math.min(z0, it.pos.z - hd); z1 = Math.max(z1, it.pos.z + hd);
      top = Math.max(top, it.pos.y - LAND_TOP + it.scale.y);
    }
    if (!isFinite(x0)) { const [wx, wz] = toWorld(i % W, (i / W) | 0); return { x0: wx - 0.4, x1: wx + 0.4, z0: wz - 0.4, z1: wz + 0.4, top: 0.5 }; }
    return { x0, x1, z0, z1, top };
  }

  /** Toy scaffolding: fat blue poles, yellow boards, a stripy safety net. */
  function scaffoldGeo(fp) {
    const p = parts();
    const pad = 0.04, hgt = fp.top + 0.06;
    const xs = [fp.x0 - pad, fp.x1 + pad], zs = [fp.z0 - pad, fp.z1 + pad];
    const cx = (xs[0] + xs[1]) / 2, cz = (zs[0] + zs[1]) / 2, lx = xs[1] - xs[0], lz = zs[1] - zs[0];
    const n = (len) => Math.max(1, Math.round(len / 0.24));
    for (const z of zs) for (let k = 0; k <= n(lx); k++) p.add(box(0.016, hgt, 0.016), POLE, { x: xs[0] + (k * lx) / n(lx) - cx, y: hgt / 2, z: z - cz });
    for (const x of xs) for (let k = 1; k < n(lz); k++) p.add(box(0.016, hgt, 0.016), POLE, { x: x - cx, y: hgt / 2, z: zs[0] + (k * lz) / n(lz) - cz });
    for (let y = 0.16, f = 0; y < hgt; y += 0.16, f++) {
      for (const z of zs) p.add(box(lx + 0.02, 0.012, 0.05), f % 2 ? PLANK : "#f6a33a", { y, z: z - cz });
      for (const x of xs) p.add(box(0.05, 0.012, lz + 0.02), f % 2 ? PLANK : "#f6a33a", { x: x - cx, y });
    }
    // a red-and-white striped net on the street side
    const stripes = 6;
    for (let k = 0; k < stripes; k++) p.add(box(lx * 0.7 / stripes, hgt * 0.45, 0.004), k % 2 ? "#ffffff" : STRIPE, { x: -lx * 0.35 + ((k + 0.5) * lx * 0.7) / stripes, y: hgt * 0.55, z: lz / 2 + 0.004 });
    // a cement mixer by the door, and a pile of bricks
    p.add(new THREE.CylinderGeometry(0.03, 0.045, 0.07, 10), "#e4403a", { x: lx / 2 + 0.05, y: 0.07, z: lz / 2 + 0.06, rz: 0.5 });
    p.add(box(0.06, 0.03, 0.04), "#6d767a", { x: lx / 2 + 0.05, y: 0.015, z: lz / 2 + 0.06 });
    for (let k = 0; k < 3; k++) p.add(box(0.05, 0.02, 0.025), "#c8553d", { x: -lx / 2 - 0.03, y: 0.01 + k * 0.021, z: lz / 2 + 0.05, ry: k * 0.3 });
    return { geo: p.merge(), cx, cz, hgt };
  }

  /** A chunky toy crane: a striped mast, and a jib that sways a stack of toy blocks on a rope. */
  function craneModel(height) {
    const g = new THREE.Group();
    const p = parts();
    p.add(rbox(0.07, height, 0.07, 0.015), CRANE, { y: height / 2 });
    for (let y = 0.1; y < height - 0.05; y += 0.16) p.add(box(0.074, 0.04, 0.074), STRIPE, { y }); // stripes
    p.add(rbox(0.16, 0.05, 0.16, 0.02), "#6d767a", { y: 0.025 });
    g.add(new THREE.Mesh(p.merge(), ctx.vcMat));
    const jib = new THREE.Group();
    jib.position.y = height;
    const j = parts();
    j.add(rbox(0.8, 0.05, 0.05, 0.015), CRANE, { x: 0.22 });
    j.add(rbox(0.12, 0.09, 0.1, 0.02), "#6d767a", { x: -0.13, y: -0.01 }); // the counterweight
    j.add(rbox(0.08, 0.08, 0.08, 0.02), "#f4f1ea", { x: 0.02, y: -0.06, z: 0.06 }); // the driver's cab
    j.add(box(0.05, 0.03, 0.03), "#2e4356", { x: 0.02, y: -0.055, z: 0.1 });
    j.add(new THREE.SphereGeometry(0.018, 8, 6), STRIPE, { y: 0.05 }); // a red bobble on top
    jib.add(new THREE.Mesh(j.merge(), ctx.vcMat));
    const hook = new THREE.Group();
    const cable = new THREE.Mesh(box(0.005, 1, 0.005).translate(0, -0.5, 0), ctx.plainMat(DARK));
    const load = new THREE.Group();
    BLOCKS.slice(0, 3).forEach((c, k) => { const b = new THREE.Mesh(rbox(0.06, 0.04, 0.06, 0.01), ctx.plainMat(c)); b.position.set((k - 1) * 0.012, -0.02 - k * 0.042, 0); b.rotation.y = k * 0.4; load.add(b); });
    hook.add(cable, load);
    jib.add(hook);
    g.add(jib);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return { g, jib, hook, cable, load, height };
  }

  /** A little worker: an orange body, a yellow hard hat, hopping. */
  const workerGeo = (() => {
    const p = parts();
    p.add(new THREE.CapsuleGeometry(0.016, 0.03, 2, 6), "#f26b1d", { y: 0.035 });
    p.add(new THREE.SphereGeometry(0.014, 8, 6), "#f1c9a5", { y: 0.075 });
    p.add(new THREE.SphereGeometry(0.017, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#f2c23a", { y: 0.08 });
    return p.merge();
  })();

  /** A building on tile i goes up a storey (or from nothing). */
  function construct(i, level) {
    if (sites.has(i)) { sites.get(i).t0 = ctx.st.t; return true; }
    if (sites.size >= MAX_SITES) return false;
    sites.set(i, { i, t0: ctx.st.t, born: performance.now(), from: level <= 1 ? 0.04 : (level - 1) / level, level, group: null });
    return true;
  }
  function dressSite(site) {
    const fp = footprint(site.i);
    const g = new THREE.Group();
    const sc = scaffoldGeo(fp);
    const mesh = new THREE.Mesh(sc.geo, ctx.vcMat);
    mesh.castShadow = true;
    g.add(mesh);
    g.position.set(sc.cx, LAND_TOP, sc.cz);
    const lx = fp.x1 - fp.x0, lz = fp.z1 - fp.z0;
    if (fp.top > 0.5) {
      const c = craneModel(fp.top + 0.4);
      const sx = hash(site.i, 3) < 0.5 ? -1 : 1, sz = hash(site.i, 4) < 0.5 ? -1 : 1;
      c.g.position.set(sx * (lx / 2 + 0.12), 0, sz * (lz / 2 + 0.12));
      g.add(c.g);
      site.crane = c;
    }
    // two or three workers, hopping about on the boards and on the ground
    site.workers = [];
    for (let k = 0; k < 2 + (hash(site.i, 7) < 0.5 ? 1 : 0); k++) {
      const w = new THREE.Mesh(workerGeo, ctx.vcMat);
      const side = k % 2 ? 1 : -1;
      w.userData = { x: (hash(site.i, 10 + k) - 0.5) * lx * 0.8, z: side * (lz / 2 + 0.06), y: k === 0 ? 0 : Math.min(sc.hgt - 0.05, 0.16 * (1 + (k % 3))), ph: hash(site.i, 20 + k) * 6 };
      w.rotation.y = side > 0 ? 0 : Math.PI;
      g.add(w);
      site.workers.push(w);
    }
    group.add(g);
    site.group = g;
    site.scaffold = mesh;
    site.top = sc.hgt;
    site.center = [sc.cx, sc.cz];
  }
  const mTmp = new THREE.Matrix4(), pTmp = new THREE.Vector3(), sTmp = new THREE.Vector3();
  /** Raise the building to share f of its height, a little squashed or stretched (roofs ride on top). */
  function setRise(i, f, squash = 1) {
    for (const it of ctx.buildingIndex.get(i) ?? []) {
      pTmp.copy(it.pos);
      pTmp.y = LAND_TOP + (it.pos.y - LAND_TOP) * f;
      sTmp.set(it.scale.x * squash, it.scale.y * f, it.scale.z * squash);
      mTmp.compose(pTmp, it.q, sTmp);
      it.mesh.setMatrixAt(it.k, mTmp);
      it.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  function updateSites(t, now) {
    for (const [i, site] of sites) {
      // not drawn yet: the city redraws its buildings every few seconds, so wait (in real time) for that
      if (!ctx.buildingIndex.get(i)?.length) { if (now - site.born > 10000) { if (site.group) group.remove(site.group); sites.delete(i); } continue; }
      if (!site.group) { dressSite(site); site.scaffold.scale.y = 0.01; site.t0 = ctx.st.t; } // the work starts once there is something to see
      const k = Math.min(1, Math.max(0, (ctx.st.t - site.t0) / BUILD_TIME));
      // the scaffolding springs up first
      site.scaffold.scale.y = Math.min(1, spring(Math.min(1, k * 8)));
      // then the building boings up a storey at a time, overshooting and wobbling into place
      const steps = 5, s = Math.min(steps, (k / 0.85) * steps), step = Math.floor(s), p = s - step;
      const base = site.from + (1 - site.from) * (step / steps), next = site.from + (1 - site.from) * (Math.min(steps, step + 1) / steps);
      const rise = k >= 0.85 ? 1 : base + (next - base) * spring(Math.min(1, p * 1.6));
      setRise(i, Math.max(0.02, rise), 1 + (1 - Math.min(1, p * 1.6)) * 0.06 * (k < 0.85 ? 1 : 0));
      if (k < 0.85 && near(site.center) && Math.random() < 0.012) sound("clink"); // tap tap
      if (site.crane) {
        const c = site.crane, a = t * 0.6 + hash(i, 5) * 6;
        c.jib.rotation.y = Math.sin(a) * 1.4 + hash(i, 6) * 3;
        c.hook.position.set(0.28 + (Math.sin(a * 0.7) + 1) * 0.14, 0, 0);
        const drop = 0.15 + (Math.sin(a * 1.1) + 1) * 0.2 * Math.min(1, c.height);
        c.cable.scale.y = drop;
        c.load.position.y = -drop;
        c.hook.rotation.z = Math.sin(t * 3.1 + i) * 0.18; // the load swings on its rope
        c.hook.rotation.x = Math.sin(t * 2.3 + i) * 0.12;
      }
      for (const w of site.workers) {
        const u = w.userData;
        const hop = Math.abs(Math.sin(t * 7 + u.ph)) * 0.04;
        w.position.set(u.x + Math.sin(t * 0.9 + u.ph) * 0.08, u.y + hop, u.z);
        w.scale.set(1 + (0.04 - hop) * 3, 1 - (0.04 - hop) * 3, 1 + (0.04 - hop) * 3); // squash on landing
      }
      if (k >= 1) {
        setRise(i, 1);
        group.remove(site.group);
        sites.delete(i);
        ctx.pops.set(i, now); // boing!
        confetti(site.center[0], LAND_TOP + site.top, site.center[1]);
        if (near(site.center)) sound("boing");
      }
    }
  }

  // ---------------------------------------------------------------- bulldozers
  const dozers = [];
  const dozerGeo = (() => {
    const p = parts();
    for (const sg of [-1, 1]) p.add(rbox(0.22, 0.06, 0.05, 0.025), DARK, { y: 0.03, z: sg * 0.065 }); // tracks
    for (const sg of [-1, 1]) for (const x of [-0.07, 0, 0.07]) p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.052, 10).rotateX(Math.PI / 2), "#6d767a", { x, y: 0.03, z: sg * 0.065 });
    p.add(rbox(0.16, 0.07, 0.12, 0.025), CRANE, { x: -0.01, y: 0.09 }); // body
    p.add(rbox(0.09, 0.09, 0.1, 0.025), CRANE, { x: -0.045, y: 0.17 }); // cab
    p.add(box(0.092, 0.05, 0.102), "#bfe3f0", { x: -0.045, y: 0.175 }); // its windows
    p.add(new THREE.SphereGeometry(0.02, 8, 6), "#f1c9a5", { x: -0.045, y: 0.18 }); // the driver
    p.add(new THREE.SphereGeometry(0.022, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#f2c23a", { x: -0.045, y: 0.19 }); // and their hard hat
    p.add(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 8), DARK, { x: 0.04, y: 0.17, z: 0.035 }); // exhaust
    p.add(new THREE.SphereGeometry(0.012, 8, 6), STRIPE, { x: -0.045, y: 0.23 }); // a flashing light on the roof
    p.add(rbox(0.035, 0.08, 0.22, 0.012), "#c9ced2", { x: 0.14, y: 0.05 }); // the big blade
    for (const sg of [-1, 1]) p.add(box(0.07, 0.016, 0.016), DARK, { x: 0.1, y: 0.07, z: sg * 0.07 });
    return p.merge();
  })();
  const blockGeo = rbox(0.05, 0.05, 0.05, 0.01);

  const near = ([x, z]) => Math.hypot(x - ctx.controls.target.x, z - ctx.controls.target.z) < 8 && ctx.camera.position.distanceTo(ctx.controls.target) < 30;

  /** Copies of the buildings on tile i that can wobble and fall over on their own. */
  function standIns(i) {
    const out = [];
    const c = new THREE.Color();
    for (const it of ctx.buildingIndex.get(i) ?? []) {
      if (it.mesh.instanceColor) it.mesh.getColorAt(it.k, c); else c.set("#cccccc");
      const m = new THREE.Mesh(it.mesh.geometry, ctx.plainMat("#" + c.getHexString()));
      m.position.copy(it.pos); m.quaternion.copy(it.q); m.scale.copy(it.scale);
      m.castShadow = true;
      m.userData = { pos: it.pos.clone(), scale: it.scale.clone() };
      group.add(m);
      out.push(m);
      // hide the real one (the next rebuild takes it away for good)
      mTmp.compose(it.pos, it.q, sTmp.set(0, 0, 0));
      it.mesh.setMatrixAt(it.k, mTmp);
      it.mesh.instanceMatrix.needsUpdate = true;
    }
    return out;
  }

  /** Round the corners of a path (Chaikin), so the dozer swings through bends like a tram does. */
  function smooth(pts, rounds = 3) {
    let p = pts;
    for (let r = 0; r < rounds; r++) {
      const out = [p[0]];
      for (let k = 0; k < p.length - 1; k++) {
        const [ax, az] = p[k], [bx, bz] = p[k + 1];
        out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
      }
      out.push(p[p.length - 1]);
      p = out;
    }
    return p;
  }

  /** Tiles were cleared (in the order they were dragged): here comes the bulldozer. */
  function bulldoze(tiles) {
    if (!tiles.length) return;
    const pts = tiles.map((i) => toWorld(i % W, (i / W) | 0));
    const houses = tiles.map((i, k) => ({ i, at: pts[k], parts: standIns(i), hit: null, colors: (ctx.buildingIndex.get(i) ?? []).map((it) => { const c = new THREE.Color(); if (it.mesh.instanceColor) it.mesh.getColorAt(it.k, c); return "#" + c.getHexString(); }) }));
    // drive in from a tile before the first house, along them all, and off a tile past the last
    const [ax, az] = pts[0], [bx, bz] = pts[1] ?? [ax + 1, az];
    const dx = Math.sign(ax - bx), dz = Math.sign(az - bz);
    const last = pts[pts.length - 1], prev = pts[pts.length - 2] ?? [last[0] - 1, last[1]];
    const ex = Math.sign(last[0] - prev[0]), ez = Math.sign(last[1] - prev[1]);
    const path = [[ax + (dx || (dz ? 0 : -1)) * 1.3, az + dz * 1.3], ...pts, [last[0] + (ex || (ez ? 0 : 1)) * 1.3, last[1] + ez * 1.3]];
    const m = new THREE.Mesh(dozerGeo, ctx.vcMat);
    m.castShadow = true;
    m.rotation.order = "YXZ"; // turn first, then lean into the bend and nod
    m.position.set(path[0][0], LAND_TOP, path[0][1]);
    m.rotation.y = Math.atan2(-(path[1][1] - path[0][1]), path[1][0] - path[0][0]);
    m.scale.setScalar(0.01);
    group.add(m);
    dozers.push({ path: smooth(path), seg: 0, u: 0, m, houses, born: performance.now(), leftAt: null, blocks: [], speed: 0, lean: 0 });
    if (near(pts[0])) sound("toot");
  }
  function updateDozers(dt, now, t) {
    for (const d of dozers) {
      const age = now - d.born;
      if (d.m && d.leftAt == null) {
        d.m.scale.setScalar(Math.min(1.25, spring(Math.min(1, age / 500)) * 1.25)); // pops in
        // pull away gently and keep going, like the trams
        const speed0 = d.speed;
        d.speed = Math.min(DOZER_SPEED, d.speed + dt * 2.2);
        const yaw0 = d.m.rotation.y;
        let move = d.speed * dt;
        while (move > 0 && d.seg < d.path.length - 1) {
          const [ax, az] = d.path[d.seg], [bx, bz] = d.path[d.seg + 1];
          const len = Math.hypot(bx - ax, bz - az) || 1e-6;
          const step = Math.min(move, len - d.u);
          d.u += step; move -= step;
          const f = d.u / len;
          d.m.position.x = ax + (bx - ax) * f; d.m.position.z = az + (bz - az) * f;
          const want = Math.atan2(-(bz - az), bx - ax);
          let turn = want - d.m.rotation.y; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          d.m.rotation.y += turn * Math.min(1, dt * 12);
          if (d.u >= len - 1e-6) { d.seg++; d.u = 0; }
        }
        // lean out of the bends (more the faster it goes), nod back on pulling away, and bounce along
        let yawRate = d.m.rotation.y - yaw0; yawRate = Math.atan2(Math.sin(yawRate), Math.cos(yawRate)) / Math.max(1e-3, dt);
        d.lean += (Math.max(-0.35, Math.min(0.35, yawRate * d.speed * 0.12)) - d.lean) * Math.min(1, dt * 8);
        const pull = (d.speed - speed0) / Math.max(1e-3, dt);
        d.m.position.y = LAND_TOP + Math.abs(Math.sin(t * 14)) * 0.012;
        d.m.rotation.x = d.lean + Math.sin(t * 9) * 0.03;
        d.m.rotation.z = Math.sin(t * 14) * 0.04 + pull * 0.04;
        if (near([d.m.position.x, d.m.position.z]) && Math.random() < dt * 2.5) sound("chug");
        if (Math.random() < dt * 5) poof(d.m.position.x - Math.cos(d.m.rotation.y) * 0.05, LAND_TOP + 0.3, d.m.position.z + Math.sin(d.m.rotation.y) * 0.05, 0.1, 1); // puffs from the exhaust
        // a house it reaches has had it
        for (const h of d.houses) {
          if (h.hit == null && Math.hypot(h.at[0] - d.m.position.x, h.at[1] - d.m.position.z) < 0.55) {
            h.hit = now;
            if (near(h.at)) sound("poof");
          }
        }
        if (d.seg >= d.path.length - 1) d.leftAt = now;
      } else if (d.m) {
        const k = Math.min(1, (now - d.leftAt) / 400);
        d.m.scale.setScalar(1.25 * (1 - k) + 0.001); // and off it goes
        d.m.rotation.y += dt * 8 * k;
        if (k >= 1) { group.remove(d.m); d.m = null; }
      }
      // houses: a nervous jiggle when the dozer comes close, then a flop and a POOF and toy blocks
      for (const h of d.houses) {
        const near0 = d.m ? Math.hypot(h.at[0] - d.m.position.x, h.at[1] - d.m.position.z) : 9;
        if (h.hit == null) {
          const nerves = Math.max(0, 1 - (near0 - 0.55) / 1.2) * 0.06;
          for (const part of h.parts) { part.scale.x = part.userData.scale.x * (1 + Math.sin(t * 40 + h.i) * nerves); part.scale.z = part.userData.scale.z * (1 - Math.sin(t * 40 + h.i) * nerves); }
          continue;
        }
        const k = (now - h.hit) / 450;
        if (k < 1) {
          // squash down flat, bulging out as it goes
          for (const part of h.parts) {
            const f = Math.max(0.03, 1 - k * k);
            part.scale.set(part.userData.scale.x * (1 + k * 0.35), part.userData.scale.y * f, part.userData.scale.z * (1 + k * 0.35));
            part.position.y = LAND_TOP + (part.userData.pos.y - LAND_TOP) * f;
          }
        } else if (h.parts.length) {
          for (const part of h.parts) { group.remove(part); part.material.dispose?.(); }
          h.parts = [];
          poof(h.at[0], LAND_TOP + 0.15, h.at[1], 0.6, 5);
          // toy blocks in the house's colours tumble out
          for (let n = 0; n < 6; n++) {
            const b = new THREE.Mesh(blockGeo, ctx.plainMat(h.colors[n % Math.max(1, h.colors.length)] ?? BLOCKS[n % BLOCKS.length]));
            const a = Math.random() * Math.PI * 2, v = 0.4 + Math.random() * 0.5;
            b.position.set(h.at[0], LAND_TOP + 0.1, h.at[1]);
            b.userData = { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + Math.random() * 0.8, spin: (Math.random() - 0.5) * 14, t0: now };
            b.castShadow = true;
            group.add(b);
            d.blocks.push(b);
          }
        }
      }
      for (let k = d.blocks.length - 1; k >= 0; k--) {
        const b = d.blocks[k], u = b.userData, a = (now - u.t0) / 1600;
        u.vy -= 4 * dt;
        b.position.x += u.vx * dt; b.position.z += u.vz * dt; b.position.y += u.vy * dt;
        if (b.position.y < LAND_TOP + 0.025) { b.position.y = LAND_TOP + 0.025; u.vy = Math.abs(u.vy) * 0.45; u.vx *= 0.7; u.vz *= 0.7; u.spin *= 0.6; } // boing
        b.rotation.x += u.spin * dt; b.rotation.z += u.spin * 0.7 * dt;
        if (a > 0.75) b.scale.setScalar(Math.max(0.001, 1 - (a - 0.75) / 0.25));
        if (a >= 1) { group.remove(b); b.material.dispose?.(); d.blocks.splice(k, 1); }
      }
    }
    for (let k = dozers.length - 1; k >= 0; k--) {
      const d = dozers[k];
      if (!d.m && !d.blocks.length && d.houses.every((h) => !h.parts.length)) dozers.splice(k, 1);
    }
  }

  // ---------------------------------------------------------------- roadworks: a hole, a dirt pile, stripy barriers, cones and a digger
  const CONE = "#f26b1d", MUD = "#7a5232";
  const coneGeo = (() => {
    const p = parts();
    p.add(box(0.06, 0.008, 0.06), CONE, { y: 0.004 });
    p.add(new THREE.ConeGeometry(0.026, 0.075, 10), CONE, { y: 0.045 });
    p.add(new THREE.CylinderGeometry(0.0155, 0.02, 0.014, 10), "#ffffff", { y: 0.047 });
    return p.merge();
  })();
  const barrierGeo = (() => {
    const p = parts();
    for (let k = 0; k < 4; k++) p.add(box(0.06, 0.032, 0.012), k % 2 ? "#ffffff" : STRIPE, { x: -0.09 + k * 0.06, y: 0.075 });
    for (const sx of [-0.1, 0.1]) { p.add(box(0.012, 0.08, 0.012), DARK, { x: sx, y: 0.04 }); p.add(box(0.014, 0.01, 0.06), DARK, { x: sx, y: 0.005 }); }
    p.add(new THREE.SphereGeometry(0.011, 8, 6), "#f2c23a", { x: 0.1, y: 0.1 }); // a little lamp on top
    return p.merge();
  })();
  const holeGeo = (() => { const p = parts(); p.add(rbox(1, 0.01, 1, 0.004), "#3b2a1d", { y: 0.006 }); return p.merge(); })();
  const dirtGeo = (() => {
    const p = parts();
    p.add(new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), MUD, {});
    p.add(new THREE.SphereGeometry(0.05, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#94673f", { x: 0.06, z: 0.025 });
    p.add(new THREE.SphereGeometry(0.035, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), MUD, { x: -0.06, z: -0.02 });
    return p.merge();
  })();
  const signGeo = (() => {
    // the triangle sign: a man digging, as far as anyone can tell
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), "#9aa3a8", { y: 0.065 });
    p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), STRIPE, { y: 0.15 });
    p.add(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), "#ffffff", { y: 0.148 });
    p.add(box(0.012, 0.024, 0.012), DARK, { y: 0.145 });
    return p.merge();
  })();
  const diggerBodyGeo = (() => {
    const p = parts();
    for (const sg of [-1, 1]) p.add(rbox(0.18, 0.05, 0.045, 0.02), DARK, { y: 0.025, z: sg * 0.055 }); // tracks
    p.add(rbox(0.14, 0.06, 0.11, 0.022), CRANE, { y: 0.075 }); // body
    p.add(rbox(0.075, 0.08, 0.085, 0.02), CRANE, { x: -0.035, y: 0.145 }); // cab
    p.add(box(0.077, 0.045, 0.087), "#bfe3f0", { x: -0.035, y: 0.15 }); // its windows
    p.add(new THREE.SphereGeometry(0.017, 8, 6), "#f1c9a5", { x: -0.035, y: 0.155 }); // the driver
    p.add(new THREE.SphereGeometry(0.019, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#f2c23a", { x: -0.035, y: 0.165 });
    p.add(new THREE.SphereGeometry(0.01, 8, 6), STRIPE, { x: -0.035, y: 0.195 }); // the flashing light
    return p.merge();
  })();
  const diggerArmGeo = (() => {
    // the boom points along +x from its hinge; the bucket hangs off the end
    const p = parts();
    p.add(rbox(0.15, 0.022, 0.022, 0.008), CRANE, { x: 0.075 });
    p.add(rbox(0.035, 0.035, 0.04, 0.008), "#c9ced2", { x: 0.155, y: -0.02 });
    return p.merge();
  })();
  const roadworks = new Map(); // works id → what's on the street
  function buildRoadworks(w) {
    const pts = w.tiles.map((i) => toWorld(i % W, (i / W) | 0));
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const along = pts.length > 1 && Math.abs(pts[1][0] - pts[0][0]) < 0.5; // runs north-south
    const len = pts.length * 0.92;
    const g = new THREE.Group();
    g.position.set(cx, LAND_TOP, cz);
    g.rotation.y = along ? Math.PI / 2 : 0;
    const side = hash(w.tiles[0], 31) < 0.5 ? -1 : 1, off = 0.24 * side; // the dug-up lane, beside the tracks
    const add = (geo, x, z, ry = 0, y = 0) => { const m = new THREE.Mesh(geo, ctx.vcMat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = geo !== holeGeo; g.add(m); return m; };
    const hole = add(holeGeo, 0, off);
    hole.scale.set(len - 0.2, 1, 0.26);
    add(dirtGeo, len / 2 - 0.28, off + side * 0.05, 0.4);
    for (let x = -len / 2 + 0.16; x < len / 2 - 0.1; x += 0.24) add(barrierGeo, x, off - side * 0.17);
    for (const e of [-1, 1]) for (const dz of [-0.09, 0, 0.09]) add(coneGeo, e * (len / 2 - 0.02), off + dz);
    add(signGeo, -len / 2 - 0.12, off + side * 0.08, Math.PI / 2);
    const body = add(diggerBodyGeo, -len / 2 + 0.38, off, side > 0 ? 0 : Math.PI, 0.012);
    const arm = new THREE.Mesh(diggerArmGeo, ctx.vcMat);
    arm.castShadow = true;
    arm.position.set(0.04, 0.1, 0);
    body.add(arm);
    const workers = [];
    for (let k = 0; k < 2; k++) {
      const m = add(workerGeo, (k ? 0.1 : -0.1) + (hash(w.tiles[0], 40 + k) - 0.5) * 0.2, off + side * 0.05, hash(w.tiles[0], 50 + k) * 6);
      m.userData = { x: m.position.x, z: m.position.z, ph: k * 1.7 + hash(w.tiles[0], 60) * 3 };
      workers.push(m);
    }
    group.add(g);
    g.scale.setScalar(0.01);
    return { g, arm, body, workers, born: performance.now(), center: [cx, cz], ph: hash(w.tiles[0], 70) * 6 };
  }
  function syncRoadworks(t, now) {
    const live = ctx.st.works ?? [];
    for (const w of live) {
      let rw = roadworks.get(w.id);
      if (!rw) { rw = buildRoadworks(w); roadworks.set(w.id, rw); if (near(rw.center)) sound("clink"); }
      // pop in with a wobble, then the digger digs and the workers hop (frozen while the game is paused)
      const age = (now - rw.born) / 1000;
      rw.g.scale.setScalar(age < 1.2 ? Math.max(0.01, spring(age / 1.2)) : 1);
      rw.arm.rotation.z = -0.15 - (0.5 + 0.5 * Math.sin(t * 2.4 + rw.ph)) * 0.55;
      rw.body.position.y = 0.012 + Math.abs(Math.sin(t * 4.8 + rw.ph)) * 0.006;
      rw.body.rotation.z = Math.sin(t * 2.4 + rw.ph) * 0.03;
      for (const m of rw.workers) m.position.y = Math.abs(Math.sin(t * 5.5 + m.userData.ph)) * 0.028;
    }
    if (roadworks.size === live.length) return;
    const ids = new Set(live.map((w) => w.id));
    for (const [id, rw] of roadworks) {
      if (ids.has(id)) continue;
      // done: a POOF, some confetti, and it's all gone
      group.remove(rw.g);
      poof(rw.center[0], LAND_TOP + 0.05, rw.center[1], 0.5, 4);
      confetti(rw.center[0], LAND_TOP + 0.1, rw.center[1], 10);
      if (near(rw.center)) sound("poof");
      roadworks.delete(id);
    }
  }

  let lastNow = 0;
  function updateWorks(t, now) {
    const dt = Math.min(0.1, Math.max(0, (now - (lastNow || now)) / 1000));
    lastNow = now;
    if (!ctx.st) return;
    updateSites(t, now);
    updateDozers(dt, now, t);
    syncRoadworks(ctx.st.t, now);
    updateFlyers(dt, now);
  }
  /** A new city: clear every site, dozer and puff. */
  function resetWorks() {
    for (const [, s] of sites) if (s.group) group.remove(s.group);
    sites.clear();
    for (const d of dozers) { if (d.m) group.remove(d.m); for (const h of d.houses) for (const p of h.parts) group.remove(p); for (const b of d.blocks) group.remove(b); }
    dozers.length = 0;
    for (const s of flyers) group.remove(s);
    flyers.length = 0;
    for (const [, rw] of roadworks) group.remove(rw.g);
    roadworks.clear();
  }

  return {
    construct,
    bulldoze,
    updateWorks,
    resetWorks,
    /** Hook up the game's sounds: fn(name). */
    setSound(fn) { sound = fn; },
    get siteCount() { return sites.size; },
    get dozerCount() { return dozers.length; },
    get roadworksCount() { return roadworks.size; },
  };
}
