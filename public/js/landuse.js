// The land-use view (U): every building painted by what it is. Homes orange, shops and offices
// blue, the trees in parks green; deeper the more storeys it has. Also what land is worth, the
// noise and air, and what your network grew (green) or lost (red), with a replay over time. The buildings themselves are
// recoloured (no boxes laid over them), so nothing flickers.
import * as THREE from "three";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { useOf, cityMaps, growthEvents, DAY } from "./world.js";
import { toWorld, LAND_TOP } from "./geo.js";

export const LAND_COLORS = { homes: "#f29a3a", shops: "#3d7fd1", park: "#59b36b" };

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createLandUse(ctx) {
  let on = false, paintedVer = -1, paintedMesh = null, checkedAt = 0, paintedKey = "";
  // the views: what each building is (use), what its lot is worth (value), the noise and bad air round it (noise)
  const RAMP_VALUE = ["#3a6fb0", "#5aa7a0", "#9bc96a", "#f2c23a", "#e0453a"], RAMP_NOISE = ["#7fc47a", "#d9d36a", "#f29a3a", "#d8452f", "#7a1f3a"];
  const ramp = (stops, t) => { t = Math.max(0, Math.min(0.999, t)) * (stops.length - 1); const k = Math.floor(t); return tint.set(stops[k]).lerp(c2.set(stops[k + 1]), t - k); };
  const c2 = new THREE.Color();
  const saved = new Map(); // instanced mesh -> its own colours, to put back
  const c = new THREE.Color(), tint = new THREE.Color(), white = new THREE.Color("#ffffff");

  // the growth view: per lot, storeys gained and lost up to a day (all of it, or the replay's day)
  const GROW_RAMP = ["#d7e9c8", "#8fcf6a", "#3f9d3a", "#1f6b2a"];
  let replay = null; // { from, to, t0, ms }
  function netByTile(st, upto) {
    const gain = new Int16Array(W * H), loss = new Int16Array(W * H);
    for (const e of growthEvents(st)) { if (upto != null && e.day > upto) break; if (e.d > 0) gain[e.i]++; else loss[e.i]++; }
    return { gain, loss };
  }
  // a lot that lost everything has no building left to paint: a red square on the ground instead
  const scarGeo = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2);
  const scarMat = new THREE.MeshBasicMaterial({ color: "#d8452f", transparent: true, opacity: 0.55, depthWrite: false });
  let scars = null;
  function paintScars(st, net) {
    if (scars) { ctx.scene.remove(scars); scars.dispose(); scars = null; }
    if (!net) return;
    const list = [];
    for (let i = 0; i < W * H; i++) if (net.loss[i] > 0 && net.loss[i] >= net.gain[i] && !ctx.buildingIndex.get(i)?.length) list.push(i);
    if (!list.length) return;
    scars = new THREE.InstancedMesh(scarGeo, scarMat, list.length);
    const m4 = new THREE.Matrix4();
    list.forEach((i, k) => { const [x, z] = toWorld(i % W, Math.floor(i / W)); scars.setMatrixAt(k, m4.makeTranslation(x, LAND_TOP + 0.02, z)); });
    scars.renderOrder = 3;
    ctx.scene.add(scars);
  }
  const firstMesh = () => { for (const [, list] of ctx.buildingIndex) if (list.length) return list[0].mesh; return null; };
  function restore() {
    for (const [mesh, colors] of saved) {
      if (!mesh.instanceColor || mesh.instanceColor.array.length !== colors.length) continue;
      mesh.instanceColor.array.set(colors);
      mesh.instanceColor.needsUpdate = true;
    }
    saved.clear();
  }
  function paint() {
    restore();
    const st = ctx.st;
    if (!st) return;
    // land value is shown from the city's cheapest lot to its dearest
    let vLo = Infinity, vHi = -Infinity;
    if (on === "value") { const v = cityMaps(st).value; for (let i = 0; i < W * H; i++) if (st.zone[i] === ZONE.LOT && v[i] > 0) { vLo = Math.min(vLo, v[i]); vHi = Math.max(vHi, v[i]); } }
    const net = on === "growth" ? netByTile(st, replay ? replay.day : null) : null;
    paintScars(st, net);
    for (let i = 0; i < W * H; i++) {
      const list = ctx.buildingIndex.get(i);
      if (!list?.length) continue;
      const d = DISTRICTS[st.grid[i]];
      const park = d?.kind === "park" || st.zone[i] === ZONE.PARK || st.zone[i] === ZONE.YARD;
      const kind = park ? "park" : st.zone[i] !== ZONE.LOT ? null : useOf(st, i) ? "shops" : "homes";
      if (!kind) continue;
      if (net) {
        // grown: green, deeper the more storeys; lost more than it gained: red; untouched: pale grey
        const g = net.gain[i], l = net.loss[i];
        if (l > 0 && l >= g) tint.set("#d8452f"); // lost all the network had built there (or more)
        else if (g - l > 0) tint.set(GROW_RAMP[Math.min(3, g - l - 1)]);
        else tint.set(kind === "park" ? "#cfd8c8" : "#d9d6cf");
      } else if (on === "value") { if (kind === "park") tint.set(LAND_COLORS.park); else ramp(RAMP_VALUE, (cityMaps(st).value[i] - vLo) / Math.max(0.05, vHi - vLo)); }
      else if (on === "noise") ramp(RAMP_NOISE, Math.max(cityMaps(st).noise[i], cityMaps(st).air[i] * 0.9));
      else tint.set(LAND_COLORS[kind]).lerp(white, kind === "park" ? 0.05 : 0.3 - Math.min(3, st.level[i]) * 0.09);
      for (const it of list) {
        const mesh = it.mesh;
        if (!mesh.instanceColor) continue;
        if (!saved.has(mesh)) saved.set(mesh, mesh.instanceColor.array.slice());
        mesh.getColorAt(it.k, c);
        mesh.setColorAt(it.k, c.lerp(tint, 0.82)); // keep a hint of the old colour, so roofs still read
        mesh.instanceColor.needsUpdate = true;
      }
    }
    paintedVer = st.levelVer ?? 0;
    paintedKey = on === "use" || on === "growth" ? "" : cityMaps(st).key;
    paintedMesh = firstMesh();
  }
  /** Show or hide the view. */
  function setLandUse(v) {
    on = v === true ? "use" : v || false;
    replay = null;
    if (on) paint();
    else { restore(); paintScars(null, null); paintedMesh = null; }
  }
  /** The growth view's replay: from the first storey your network built to today, in about ten seconds. */
  function playGrowth(onDay) {
    const st = ctx.st;
    if (!st || on !== "growth") return false;
    const ev = growthEvents(st);
    if (!ev.length) return false;
    replay = { from: ev[0].day, to: Math.floor(st.t / DAY), day: ev[0].day, t0: performance.now(), ms: 10000, onDay };
    paint();
    return true;
  }
  /** Keep up as the city grows or the buildings are redrawn (checked a few times a second). */
  function updateLandUse() {
    if (replay && on === "growth") {
      const f = Math.min(1, (performance.now() - replay.t0) / replay.ms);
      const day = Math.round(replay.from + (replay.to - replay.from) * f);
      if (day !== replay.day) { replay.day = day; paint(); replay.onDay?.(day, f); }
      if (f >= 1) { const done = replay.onDay; replay = null; paint(); done?.(null, 1); }
      return;
    }
    if (!on || !ctx.st || performance.now() - checkedAt < 300) return;
    checkedAt = performance.now();
    const redrawn = firstMesh() !== paintedMesh; // the buildings were rebuilt: their colours are fresh
    if (redrawn) saved.clear();
    if (redrawn || (ctx.st.levelVer ?? 0) !== paintedVer || (on !== "use" && on !== "growth" && cityMaps(ctx.st).key !== paintedKey)) paint();
  }
  return { setLandUse, updateLandUse, playGrowth, get replaying() { return !!replay; }, get landUseOn() { return on; }, get landMode() { return on; } };
}
