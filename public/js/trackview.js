// The track view: with a building tool in hand (track, tunnel, station, depot), the whole network is
// drawn over the map, so you can see where to join on. Street track in sunny yellow, tunnels in a
// glowing purple that shows through the ground and the houses, stations as round dots.
import * as THREE from "three";
import { parts, toWorld, LAND_TOP } from "./geo.js";
import { W, H } from "./map.js";
import { HAS, TUNNEL, N, E, S, WEST, isHead, bitsAt } from "./world.js";
const HIGH = "#3fb7d9"; // viaducts

const SURFACE = "#ffd24a", UNDER = "#b07cff", STOP = "#ffffff";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTrackView(ctx) {
  let mesh = null, on = false, key = "", checkedAt = 0;
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });

  const keyOf = (st) => {
    let h = st.stations.length * 7919 + (st.depots?.length ?? 0) * 131;
    for (const [i, id] of Object.entries(st.junctionPrio ?? {})) h = (h * 31 + Number(i) * 7 + id * 13 + (st.lines?.find((l) => l.id === id)?.color ?? "").length) >>> 0;
    for (let i = 0; i < W * H; i++) if (st.track[i]) h = (h * 31 + st.track[i] * (i + 1)) >>> 0;
    return String(h);
  };
  function build() {
    if (mesh) { ctx.scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    const st = ctx.st;
    if (!st) return;
    const p = parts();
    let any = false;
    for (let i = 0; i < W * H; i++) {
      const t = st.track[i];
      if (!(t & HAS)) continue;
      const under = !!(t & TUNNEL);
      // a tunnel running under street track: drawn first, wider, so it shows round the yellow
      const below = under ? 0 : bitsAt(st, i, 1);
      if (below & HAS) {
        const [bx, bz] = toWorld(i % W, (i / W) | 0);
        for (const [bit, dx, dz] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [WEST, -1, 0]]) {
          if (!(below & bit)) continue;
          p.add(new THREE.BoxGeometry(dx ? 0.5 : 0.24, 0.018, dz ? 0.5 : 0.24), UNDER, { x: bx + dx * 0.25, y: LAND_TOP + 0.035, z: bz + dz * 0.25 });
        }
        p.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 12), UNDER, { x: bx, y: LAND_TOP + 0.036, z: bz });
        any = true;
      }
      const col = under ? UNDER : SURFACE;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      // a fat ribbon from the tile's middle to each edge it connects to, and a knob in the middle
      for (const [bit, dx, dz] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [WEST, -1, 0]]) {
        if (!(t & bit)) continue;
        p.add(new THREE.BoxGeometry(dx ? 0.5 : 0.13, 0.02, dz ? 0.5 : 0.13), col, { x: wx + dx * 0.25, y: LAND_TOP + 0.04, z: wz + dz * 0.25 });
      }
      p.add(new THREE.CylinderGeometry(0.09, 0.09, 0.022, 10), col, { x: wx, y: LAND_TOP + 0.041, z: wz });
      any = true;
    }
    for (let i = 0; i < W * H; i++) {
      const up = bitsAt(st, i, 2);
      if (!(up & HAS)) continue;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      for (const [bit, dx, dz] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [WEST, -1, 0]]) {
        if (!(up & bit)) continue;
        p.add(new THREE.BoxGeometry(dx ? 0.5 : 0.1, 0.02, dz ? 0.5 : 0.1), HIGH, { x: wx + dx * 0.25, y: LAND_TOP + 0.06, z: wz + dz * 0.25 });
      }
      p.add(new THREE.CylinderGeometry(0.07, 0.07, 0.022, 10), HIGH, { x: wx, y: LAND_TOP + 0.061, z: wz });
      any = true;
    }
    for (const s of st.stations) {
      if (!isHead(s) || s.ferry || s.bus) continue;
      const [wx, wz] = toWorld(s.x, s.y);
      p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.026, 18), "#1d2329", { x: wx, y: LAND_TOP + 0.05, z: wz });
      p.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 18), s.under ? UNDER : STOP, { x: wx, y: LAND_TOP + 0.052, z: wz });
      any = true;
    }
    // underground depots: a purple square with a dark middle
    for (const d of st.depots ?? []) {
      if (!d.under) continue;
      const [wx, wz] = toWorld(d.x, d.y);
      p.add(new THREE.BoxGeometry(0.5, 0.03, 0.5), UNDER, { x: wx, y: LAND_TOP + 0.05, z: wz });
      p.add(new THREE.BoxGeometry(0.3, 0.035, 0.3), "#1d2329", { x: wx, y: LAND_TOP + 0.052, z: wz });
      any = true;
    }
    // signals at tunnel junctions: a ring in the colour of the line that has right of way
    for (const [k, id] of Object.entries(st.junctionPrio ?? {})) {
      const l = st.lines.find((q) => q.id === id), i = Number(k);
      if (!l || !(bitsAt(st, i, 1) & HAS)) continue;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      p.add(new THREE.TorusGeometry(0.24, 0.045, 6, 20).rotateX(Math.PI / 2), "#1d2329", { x: wx, y: LAND_TOP + 0.06, z: wz });
      p.add(new THREE.TorusGeometry(0.24, 0.03, 6, 20).rotateX(Math.PI / 2), l.color, { x: wx, y: LAND_TOP + 0.064, z: wz });
      any = true;
    }
    if (!any) return;
    mesh = new THREE.Mesh(p.merge(), mat);
    mesh.renderOrder = 20; // over everything
    mesh.frustumCulled = false;
    ctx.scene.add(mesh);
  }
  /** Show or hide the network. */
  function setTrackView(v) {
    if (v === on) return;
    on = v;
    if (on) { key = keyOf(ctx.st ?? { stations: [], track: [] }); build(); }
    else if (mesh) { ctx.scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
  }
  /** Keep up while you build (a quick check a few times a second), and breathe gently. */
  function updateTrackView(t) {
    if (!on || !ctx.st) return;
    mat.opacity = 0.62 + Math.sin(t * 3) * 0.12;
    if (performance.now() - checkedAt < 250) return;
    checkedAt = performance.now();
    const k = keyOf(ctx.st);
    if (k !== key) { key = k; build(); }
  }
  // ---- the line view: with the Line tool in hand, every line's route in its own colour, like a
  // transit map; lines sharing a stretch run side by side
  let lineMesh = null, lineOn = false, lineKey = "";
  const lineMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false });
  let focusId = null; // the line being edited: arrows along it, the way its stops come
  const linesKeyOf = (st) => `${focusId}|` + st.lines.map((l) => `${l.id}:${l.color}:${l.loop ? 1 : 0}:${l.path?.length ?? 0}:${l.stations.join(",")}`).join("|");
  function buildLines() {
    if (lineMesh) { ctx.scene.remove(lineMesh); lineMesh.geometry.dispose(); lineMesh = null; }
    const st = ctx.st;
    if (!st?.lines.length) return;
    // which lines use each stretch between two tiles, so they can share it side by side
    const segKey = (a, b) => (a[0] * 1000 + a[1] < b[0] * 1000 + b[1] ? `${a}|${b}` : `${b}|${a}`);
    const users = new Map();
    for (const l of st.lines) {
      const seen = new Set();
      for (let k = 1; k < (l.path?.length ?? 0); k++) {
        const key = segKey(l.path[k - 1], l.path[k]);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!users.has(key)) users.set(key, []);
        users.get(key).push(l.id);
      }
    }
    const p = parts();
    const W2 = 0.13, Y = LAND_TOP + 0.3, CASE = "#1d2329";
    for (const l of st.lines) {
      const path = l.path ?? [];
      for (let k = 1; k < path.length; k++) {
        const a = path[k - 1], b = path[k];
        const list = users.get(segKey(a, b)) ?? [l.id];
        const slot = list.indexOf(l.id) - (list.length - 1) / 2;
        const [ax, az] = toWorld(a[0], a[1]), [bx, bz] = toWorld(b[0], b[1]);
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 1e-6) continue;
        const nx = -(bz - az) / len, nz = (bx - ax) / len, off = slot * (W2 + 0.05);
        const mx = (ax + bx) / 2 + nx * off, mz = (az + bz) / 2 + nz * off, ry = Math.atan2(-(bz - az), bx - ax);
        p.add(new THREE.BoxGeometry(len, 0.02, W2 + 0.05), CASE, { x: mx, y: Y - 0.012, z: mz, ry }); // the dark outline
        p.add(new THREE.BoxGeometry(len, 0.03, W2), l.color, { x: mx, y: Y, z: mz, ry });
        // round joints, so bends don't show gaps
        for (const [jx, jz] of [[ax, az], [bx, bz]]) {
          p.add(new THREE.CylinderGeometry((W2 + 0.05) / 2, (W2 + 0.05) / 2, 0.02, 12), CASE, { x: jx + nx * off, y: Y - 0.012, z: jz + nz * off });
          p.add(new THREE.CylinderGeometry(W2 / 2, W2 / 2, 0.03, 12), l.color, { x: jx + nx * off, y: Y, z: jz + nz * off });
        }
      }
      // the line being edited: white arrows along it, every other tile, the way it goes from its first stop
      if (l.id === focusId) {
        for (let k = 1; k < path.length; k += 2) {
          const a = path[k - 1], b = path[k];
          const [ax, az] = toWorld(a[0], a[1]), [bx, bz] = toWorld(b[0], b[1]);
          if (Math.hypot(bx - ax, bz - az) < 1e-6) continue;
          const list = users.get(segKey(a, b)) ?? [l.id];
          const slot = list.indexOf(l.id) - (list.length - 1) / 2, len = Math.hypot(bx - ax, bz - az);
          const nx = -(bz - az) / len, nz = (bx - ax) / len, off = slot * (W2 + 0.05);
          // a flat triangle pointing from a to b
          const tri = new THREE.CylinderGeometry(0.1, 0.1, 0.02, 3).rotateY(Math.PI / 2);
          p.add(tri, "#ffffff", { x: (ax + bx) / 2 + nx * off, y: Y + 0.03, z: (az + bz) / 2 + nz * off, ry: Math.atan2(-(bz - az), bx - ax) });
        }
      }
      // its stops: a white dot ringed in the line's colour
      for (const id of l.stations) {
        const s = st.stations.find((q) => q.id === id);
        if (!s) continue;
        const [wx, wz] = toWorld(s.x, s.y);
        p.add(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 18), CASE, { x: wx, y: Y + 0.01, z: wz });
        p.add(new THREE.CylinderGeometry(0.17, 0.17, 0.036, 18), "#ffffff", { x: wx, y: Y + 0.014, z: wz });
        p.add(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 18), l.color, { x: wx, y: Y + 0.016, z: wz });
      }
    }
    lineMesh = new THREE.Mesh(p.merge(), lineMat);
    lineMesh.renderOrder = 21;
    lineMesh.frustumCulled = false;
    ctx.scene.add(lineMesh);
  }
  /** Show or hide every line's route. */
  function setLineView(v) {
    if (v === lineOn) return;
    lineOn = v;
    if (lineOn) { lineKey = linesKeyOf(ctx.st ?? { lines: [] }); buildLines(); }
    else if (lineMesh) { ctx.scene.remove(lineMesh); lineMesh.geometry.dispose(); lineMesh = null; }
  }
  const MAX_RINGS = 400;
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.26, 0.035, 6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }), MAX_RINGS);
  rings.count = 0; rings.renderOrder = 22; rings.frustumCulled = false; rings.visible = false;
  ctx.scene.add(rings);
  const ringM = new THREE.Matrix4(), ringC = new THREE.Color();
  function updateRings() {
    rings.visible = lineOn;
    if (!lineOn) return;
    const pulse = 1 + Math.sin(performance.now() / 180) * 0.12;
    let n = 0;
    for (const v of ctx.st.vehicles) {
      const g = ctx.vehicleMeshes.get(v.id), l = ctx.st.lines.find((q) => q.id === v.line);
      if (!g?.visible || !l || n >= MAX_RINGS) continue;
      const secs = g.userData.secs, mid = secs[Math.floor(secs.length / 2)];
      if (!mid) continue;
      ringM.makeScale(pulse * (0.8 + secs.length * 0.25), 1, pulse * (0.8 + secs.length * 0.25)).setPosition(mid.position.x, LAND_TOP + 0.32, mid.position.z);
      rings.setMatrixAt(n, ringM);
      rings.setColorAt(n++, ringC.set(l.color));
    }
    rings.count = n;
    rings.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  }
  let lineCheckedAt = 0;
  function updateLineView() {
    updateRings();
    if (!lineOn || !ctx.st || performance.now() - lineCheckedAt < 250) return;
    lineCheckedAt = performance.now();
    const k = linesKeyOf(ctx.st);
    if (k !== lineKey) { lineKey = k; buildLines(); }
  }

  /** Arrows along one line (the one being edited), or none. */
  function setLineFocus(id) { if (focusId === id) return; focusId = id; if (lineOn) { lineKey = linesKeyOf(ctx.st); buildLines(); } }
  return { setTrackView, updateTrackView, setLineView, updateLineView, setLineFocus, get trackViewOn() { return on; } };
}
