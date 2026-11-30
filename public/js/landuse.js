// The land-use view (U): every building painted by what it is. Homes orange, shops and offices
// blue, the trees in parks green; deeper the more storeys it has. The buildings themselves are
// recoloured (no boxes laid over them), so nothing flickers.
import * as THREE from "three";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { useOf, cityMaps } from "./world.js";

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
    for (let i = 0; i < W * H; i++) {
      const list = ctx.buildingIndex.get(i);
      if (!list?.length) continue;
      const d = DISTRICTS[st.grid[i]];
      const park = d?.kind === "park" || st.zone[i] === ZONE.PARK || st.zone[i] === ZONE.YARD;
      const kind = park ? "park" : st.zone[i] !== ZONE.LOT ? null : useOf(st, i) ? "shops" : "homes";
      if (!kind) continue;
      if (on === "value") { if (kind === "park") tint.set(LAND_COLORS.park); else ramp(RAMP_VALUE, (cityMaps(st).value[i] - vLo) / Math.max(0.05, vHi - vLo)); }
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
    paintedKey = on === "use" ? "" : cityMaps(st).key;
    paintedMesh = firstMesh();
  }
  /** Show or hide the view. */
  function setLandUse(v) {
    on = v === true ? "use" : v || false;
    if (on) paint();
    else { restore(); paintedMesh = null; }
  }
  /** Keep up as the city grows or the buildings are redrawn (checked a few times a second). */
  function updateLandUse() {
    if (!on || !ctx.st || performance.now() - checkedAt < 300) return;
    checkedAt = performance.now();
    const redrawn = firstMesh() !== paintedMesh; // the buildings were rebuilt: their colours are fresh
    if (redrawn) saved.clear();
    if (redrawn || (ctx.st.levelVer ?? 0) !== paintedVer || (on !== "use" && cityMaps(ctx.st).key !== paintedKey)) paint();
  }
  return { setLandUse, updateLandUse, get landUseOn() { return on; }, get landMode() { return on; } };
}
