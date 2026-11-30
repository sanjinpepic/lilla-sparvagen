// junctions: yellow boxes and signals
import * as THREE from "three";
import { parts, toWorld, LAND_TOP } from "./geo.js";
import { junctionTiles, trafficLevels } from "./world.js";
import { W, H } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createOverlays(ctx) {
  // ---------------------------------------------------------------- junctions: yellow boxes and signals
  let junctionGroup = null, junctionList = [], junctionLights = null;
  const boxTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d");
    g.strokeStyle = "#ffd21f";
    g.lineWidth = 3;
    g.strokeRect(3, 3, 58, 58);
    g.beginPath();
    for (let k = -64; k < 128; k += 16) { g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); }
    g.lineWidth = 2;
    g.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const boxMat = new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, opacity: 0.85, depthWrite: false });
  const mastGeo = (() => { const p = parts(); p.add(new THREE.CylinderGeometry(0.014, 0.018, 0.5, 6), "#2a2f33", { y: 0.25 }); p.add(new THREE.BoxGeometry(0.07, 0.12, 0.05), "#1d2226", { y: 0.52 }); return p.merge(); })();
  const signalMat = new THREE.PointsMaterial({ size: 0.38, map: ctx.glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  function buildJunctions() {
    if (junctionGroup) ctx.world.remove(junctionGroup);
    junctionGroup = new THREE.Group();
    junctionList = junctionTiles(ctx.st);
    if (junctionList.length) {
      const boxes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), boxMat, junctionList.length);
      const masts = new THREE.InstancedMesh(mastGeo, ctx.vcMat, junctionList.length);
      const m = new THREE.Matrix4();
      const pos = new Float32Array(junctionList.length * 3), col = new Float32Array(junctionList.length * 3);
      junctionList.forEach((i, k) => {
        const [wx, wz] = toWorld(i % W, (i / W) | 0);
        m.makeTranslation(wx, LAND_TOP + 0.006, wz);
        boxes.setMatrixAt(k, m);
        m.makeTranslation(wx + 0.46, LAND_TOP, wz - 0.46);
        masts.setMatrixAt(k, m);
        pos[k * 3] = wx + 0.46; pos[k * 3 + 1] = LAND_TOP + 0.53; pos[k * 3 + 2] = wz - 0.44;
      });
      boxes.renderOrder = 1;
      masts.castShadow = true;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      junctionLights = new THREE.Points(g, signalMat);
      junctionGroup.add(boxes, masts, junctionLights);
    } else junctionLights = null;
    ctx.world.add(junctionGroup);
  }
  const RED = new THREE.Color("#ff3b30"), GREEN = new THREE.Color("#3fdc6a");
  function updateSignals() {
    if (!junctionLights) return;
    const waiting = new Set(ctx.st.vehicles.filter((v) => v.waitJ != null).map((v) => v.waitJ));
    const col = junctionLights.geometry.attributes.color.array;
    junctionList.forEach((i, k) => { const c = waiting.has(i) ? RED : GREEN; col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; });
    junctionLights.geometry.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- tutorial: glowing tiles to build on, and an arrow
  let guide = null;
  const guideMat = new THREE.MeshBasicMaterial({ color: "#ffd84d", transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#d2a447", fog: false }));
  arrow.visible = false;
  ctx.scene.add(arrow);
  function setGuide(tiles) {
    if (guide) ctx.scene.remove(guide);
    guide = null;
    arrow.visible = false;
    if (!tiles?.length) return;
    guide = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), guideMat, tiles.length);
    const m = new THREE.Matrix4();
    tiles.forEach(([x, y], k) => { const [wx, wz] = toWorld(x, y); m.makeTranslation(wx, LAND_TOP + 0.05, wz); guide.setMatrixAt(k, m); });
    guide.renderOrder = 4;
    ctx.scene.add(guide);
    const [ax, az] = toWorld(tiles[0][0], tiles[0][1]);
    arrow.position.set(ax, LAND_TOP + 1.2, az);
    arrow.userData.y = LAND_TOP + 1.2;
    arrow.visible = true;
  }
  function updateGuide(t) {
    if (!guide) return;
    guideMat.opacity = 0.62 + Math.sin(t * 3) * 0.22;
    arrow.position.y = arrow.userData.y + Math.abs(Math.sin(t * 2.4)) * 0.3;
    arrow.rotation.y = t;
  }

  // ---------------------------------------------------------------- smoke from broken-down vehicles
  const SMOKE_N = 160;
  const smokePos = new Float32Array(SMOKE_N * 3);
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ size: 0.55, map: ctx.glowTex, color: "#6b6f75", transparent: true, opacity: 0.75, depthWrite: false }));
  smoke.frustumCulled = false;
  ctx.scene.add(smoke);
  function updateSmoke(t) {
    let k = 0;
    for (const v of ctx.st.vehicles) {
      if (!(v.broken > 0)) continue;
      const g = ctx.vehicleMeshes.get(v.id);
      const sec = g?.userData.secs[0];
      if (!sec?.visible) continue;
      for (let j = 0; j < 8 && k < SMOKE_N; j++, k++) {
        const u = (t * 0.6 + j / 8) % 1;
        smokePos[k * 3] = sec.position.x + Math.sin(j * 2.1 + t) * 0.12 * u;
        smokePos[k * 3 + 1] = sec.position.y + 0.45 + u * 1.1;
        smokePos[k * 3 + 2] = sec.position.z + Math.cos(j * 1.7 + t) * 0.12 * u;
      }
    }
    smokeGeo.setDrawRange(0, k);
    smokeGeo.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- problems overlay
  let overlay = null; // { group, rings, arcs, full: Set }
  const ringGeo = new THREE.RingGeometry(0.5, 0.72, 28).rotateX(-Math.PI / 2);
  const RING_COLORS = ["#3fb35a", "#f2a516", "#e5484d"];
  const unservedGeo = new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2);
  const markerGeo = new THREE.ConeGeometry(0.11, 0.24, 4).rotateX(Math.PI);
  const markers = new THREE.InstancedMesh(markerGeo, new THREE.MeshBasicMaterial({ color: "#e5484d", fog: false }), 96);
  markers.count = 0;
  markers.frustumCulled = false;
  ctx.scene.add(markers);
  /** Show (or hide, with null) what's going wrong: from problemReport() in world.js. */
  // ---- traffic on the map: streets glow amber to red with cars; a trip that needs a car gets an arc
  let trafficView = null, trafficOn = false, tripArc = null;
  const tileGeoFlat = new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2);
  const JAM_AMBER = new THREE.Color("#f2b134"), JAM_RED = new THREE.Color("#e5484d");
  function buildTrafficView() {
    if (trafficView) ctx.scene.remove(trafficView.mesh);
    trafficView = null;
    if (!trafficOn || !ctx.st) return;
    const tl = trafficLevels(ctx.st);
    const list = [];
    for (let i = 0; i < W * H; i++) { const l = tl.level(i); if (l > 0.04) list.push([i, l]); }
    const mesh = new THREE.InstancedMesh(tileGeoFlat, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, fog: false }), Math.max(1, list.length));
    const m = new THREE.Matrix4(), c = new THREE.Color();
    list.forEach(([i, l], k) => {
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      m.makeTranslation(wx, LAND_TOP + 0.012, wz);
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, c.copy(JAM_AMBER).lerp(JAM_RED, Math.min(1, l * 1.6)));
    });
    mesh.count = list.length;
    mesh.renderOrder = 2;
    ctx.scene.add(mesh);
    trafficView = { mesh, at: tl.at, rush: Math.round(tl.rush * 10) };
  }
  function setTrafficView(on) { trafficOn = on; buildTrafficView(); }
  function updateTrafficView(t) {
    if (trafficOn && ctx.st) { const tl = trafficLevels(ctx.st); if (!trafficView || tl.at !== trafficView.at || Math.round(tl.rush * 10) !== trafficView.rush) buildTrafficView(); }
    if (tripArc) {
      const age = t - tripArc.t0;
      tripArc.tube.material.opacity = Math.max(0, 0.7 * Math.min(1, (12 - age) / 2));
      const arr = tripArc.dots.geometry.attributes.position.array;
      for (let k = 0; k < tripArc.n; k++) { tripArc.curve.getPoint((t * 0.18 + k / tripArc.n) % 1, ovP); arr[k * 3] = ovP.x; arr[k * 3 + 1] = ovP.y; arr[k * 3 + 2] = ovP.z; }
      tripArc.dots.geometry.attributes.position.needsUpdate = true;
      if (age > 12) { ctx.scene.remove(tripArc.group); tripArc = null; }
    }
  }
  /** Draw an arc for a trip from (ax, ay) to (bx, by) that people would like to make without a car. */
  function showTrip(ax, ay, bx, by) {
    if (tripArc) ctx.scene.remove(tripArc.group);
    if (ax == null) { tripArc = null; return; } // just clear it
    const [x0, z0] = toWorld(ax, ay), [x1, z1] = toWorld(bx, by);
    const dist = Math.hypot(x0 - x1, z0 - z1);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, LAND_TOP + 0.3, z0), new THREE.Vector3((x0 + x1) / 2, 2.5 + dist * 0.22, (z0 + z1) / 2), new THREE.Vector3(x1, LAND_TOP + 0.3, z1));
    const group = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.12, 8), new THREE.MeshBasicMaterial({ color: "#d2a447", transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
    const n = 14, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.7, map: ctx.glowTex, color: "#fff1c4", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    dots.frustumCulled = false;
    group.add(tube, dots);
    // pins at both ends
    for (const [x, z] of [[x0, z0], [x1, z1]]) { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), new THREE.MeshBasicMaterial({ color: "#d2a447", fog: false })); pin.position.set(x, LAND_TOP + 0.3, z); group.add(pin); }
    ctx.scene.add(group);
    tripArc = { group, tube, dots, curve, n, t0: performance.now() / 1000 };
  }

  function setOverlay(rep) {
    if (overlay) ctx.scene.remove(overlay.group);
    overlay = null;
    markers.count = 0;
    if (!rep) return;
    const group = new THREE.Group();
    const rings = [];
    for (const q of rep.stations) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: RING_COLORS[q.level], transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
      const [wx, wz] = toWorld(q.x, q.y);
      m.position.set(wx, LAND_TOP + 0.5, wz);
      m.renderOrder = 3;
      group.add(m);
      rings.push({ m, level: q.level, ph: q.x * 0.7 + q.y });
    }
    if (rep.unserved.length) {
      const inst = new THREE.InstancedMesh(unservedGeo, new THREE.MeshBasicMaterial({ color: "#ff5a4a", transparent: true, opacity: 0.32, depthWrite: false, fog: false }), rep.unserved.length);
      const mm = new THREE.Matrix4();
      rep.unserved.forEach((i, k) => { const [wx, wz] = toWorld(i % W, (i / W) | 0); mm.makeTranslation(wx, LAND_TOP + 0.02, wz); inst.setMatrixAt(k, mm); });
      inst.renderOrder = 2;
      group.add(inst);
    }
    const arcs = [];
    for (const d of rep.desire) {
      const [ax, az] = toWorld(d.fx, d.fy), [bx, bz] = toWorld(d.tx, d.ty);
      const dist = Math.hypot(ax - bx, az - bz);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax, LAND_TOP + 0.3, az), new THREE.Vector3((ax + bx) / 2, 2.5 + dist * 0.18, (az + bz) / 2), new THREE.Vector3(bx, LAND_TOP + 0.3, bz));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.05 + 0.1 * d.strength, 6), new THREE.MeshBasicMaterial({ color: "#ff7a59", transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
      group.add(tube);
      const n = 10, pos = new Float32Array(n * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.5 + d.strength * 0.4, map: ctx.glowTex, color: "#ffd2a8", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      dots.frustumCulled = false;
      group.add(dots);
      arcs.push({ curve, dots, n, sp: 0.12 + 0.05 * d.strength });
    }
    ctx.scene.add(group);
    overlay = { group, rings, arcs, full: new Set(rep.vehicles) };
  }
  const ovM = new THREE.Matrix4(), ovP = new THREE.Vector3();
  function updateOverlay(t) {
    if (!overlay) return;
    for (const r of overlay.rings) {
      const pulse = r.level === 2 ? 1 + Math.sin(t * 5 + r.ph) * 0.12 : 1;
      r.m.scale.set(pulse, 1, pulse);
    }
    for (const a of overlay.arcs) {
      const arr = a.dots.geometry.attributes.position.array;
      for (let k = 0; k < a.n; k++) {
        // people flowing both ways along the wished-for trip
        const u = (t * a.sp + k / a.n) % 1;
        a.curve.getPoint(k % 2 ? u : 1 - u, ovP);
        arr[k * 3] = ovP.x; arr[k * 3 + 1] = ovP.y; arr[k * 3 + 2] = ovP.z;
      }
      a.dots.geometry.attributes.position.needsUpdate = true;
    }
    let k = 0;
    for (const id of overlay.full) {
      const g = ctx.vehicleMeshes.get(id);
      if (!g || k >= 96) continue;
      const sec = g.userData.secs[Math.floor(g.userData.secs.length / 2)];
      if (!sec?.visible) continue;
      ovM.makeTranslation(sec.position.x, sec.position.y + 0.75 + Math.abs(Math.sin(t * 4 + id)) * 0.12, sec.position.z);
      markers.setMatrixAt(k++, ovM);
    }
    markers.count = k;
    markers.instanceMatrix.needsUpdate = true;
  }

  return {
    buildJunctions,
    updateSignals,
    setGuide,
    updateGuide,
    updateSmoke,
    setTrafficView,
    updateTrafficView,
    showTrip,
    setOverlay,
    updateOverlay,
    get trafficView() { return trafficView; }, set trafficView(v) { trafficView = v; },
  };
}
