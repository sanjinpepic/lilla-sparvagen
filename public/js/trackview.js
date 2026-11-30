// The track view: with a building tool in hand (track, tunnel, station, depot), the whole network is
// drawn over the map, so you can see where to join on. Street track in sunny yellow, tunnels in a
// glowing purple that shows through the ground and the houses, stations as round dots.
import * as THREE from "three";
import { parts, toWorld, LAND_TOP } from "./geo.js";
import { W, H } from "./map.js";
import { HAS, TUNNEL, N, E, S, WEST, isHead } from "./world.js";

const SURFACE = "#ffd24a", UNDER = "#b07cff", STOP = "#ffffff";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTrackView(ctx) {
  let mesh = null, on = false, key = "", checkedAt = 0;
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });

  const keyOf = (st) => {
    let h = st.stations.length * 7919;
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
    for (const s of st.stations) {
      if (!isHead(s) || s.ferry || s.bus) continue;
      const [wx, wz] = toWorld(s.x, s.y);
      p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.026, 18), "#1d2329", { x: wx, y: LAND_TOP + 0.05, z: wz });
      p.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 18), s.under ? UNDER : STOP, { x: wx, y: LAND_TOP + 0.052, z: wz });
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
  return { setTrackView, updateTrackView, get trackViewOn() { return on; } };
}
