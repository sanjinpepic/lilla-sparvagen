// The land-use view (U): every building tinted by what it is. Homes orange, shops and offices
// blue, parks green; brighter the more storeys it has. Handy for seeing your stations grow a town.
import * as THREE from "three";
import { toWorld, LAND_TOP } from "./geo.js";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { useOf, isOpenDistrict } from "./world.js";

export const LAND_COLORS = { homes: "#f29a3a", shops: "#3d7fd1", park: "#59b36b" };

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createLandUse(ctx) {
  let mesh = null, on = false, builtVer = -1, builtAt = 0;
  const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.62, depthWrite: false });
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

  function build() {
    if (mesh) { ctx.scene.remove(mesh); mesh.dispose(); mesh = null; }
    const st = ctx.st;
    if (!st) return;
    const items = [];
    for (let i = 0; i < W * H; i++) {
      const d = DISTRICTS[st.grid[i]];
      if (!d || !isOpenDistrict(st, st.grid[i])) continue;
      const park = d.kind === "park" || st.zone[i] === ZONE.PARK;
      if (st.zone[i] !== ZONE.LOT && !park) continue;
      // as tall as what stands there (a thin slab on an empty lot or a park)
      let top = 0;
      for (const it of ctx.buildingIndex.get(i) ?? []) if (it.scale.x > 0.2 || it.scale.z > 0.2) top = Math.max(top, it.pos.y - LAND_TOP + it.scale.y);
      const kind = park ? "park" : useOf(st, i) ? "shops" : "homes";
      items.push({ i, top: Math.max(0.03, top + 0.02), kind, lv: st.level[i] });
    }
    mesh = new THREE.InstancedMesh(box, mat, Math.max(1, items.length));
    const m = new THREE.Matrix4(), c = new THREE.Color();
    items.forEach((it, k) => {
      const [wx, wz] = toWorld(it.i % W, (it.i / W) | 0);
      m.makeScale(1.0, it.top, 1.0).setPosition(wx, LAND_TOP, wz);
      mesh.setMatrixAt(k, m);
      c.set(LAND_COLORS[it.kind]).lerp(new THREE.Color("#ffffff"), it.kind === "park" ? 0.1 : 0.35 - Math.min(3, it.lv) * 0.1); // deeper with more storeys
      mesh.setColorAt(k, c);
    });
    mesh.count = items.length;
    mesh.renderOrder = 4;
    ctx.scene.add(mesh);
    builtVer = st.levelVer ?? 0;
    builtAt = performance.now();
  }
  /** Show or hide the view. */
  function setLandUse(v) {
    on = v;
    if (on) build();
    else if (mesh) { ctx.scene.remove(mesh); mesh.dispose(); mesh = null; }
  }
  /** Keep up as the city grows (at most once a second). */
  function updateLandUse() {
    if (on && ctx.st && (ctx.st.levelVer ?? 0) !== builtVer && performance.now() - builtAt > 1000) build();
  }
  return { setLandUse, updateLandUse, get landUseOn() { return on; } };
}
