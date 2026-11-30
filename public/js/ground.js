// street surfaces through the eras
import * as THREE from "three";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { toWorld, DROP, LAND_TOP, RAIL_Y, UNDER, hash, parts } from "./geo.js";
import { HAS, TUNNEL, isOpenDistrict, idx } from "./world.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createGround(ctx) {
  // ---------------------------------------------------------------- street surfaces through the eras
  // 1904: cobbles in town, gravel and dirt lanes outside it. 1950: asphalt arrives in the centre.
  // 1968 on: asphalt with centre lines nearly everywhere. The old town keeps its cobbles.
  function surfaceTex(kind) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const rnd = (() => { let a = kind.length * 977; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
    if (kind === "cobble") {
      g.fillStyle = "#8f897f"; g.fillRect(0, 0, 128, 128);
      for (let row = 0; row < 8; row++) for (let k = -1; k < 9; k++) {
        const x = k * 16 + (row % 2) * 8 + 1, y = row * 16 + 1, v = 200 + Math.floor(rnd() * 40);
        g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
        g.beginPath(); g.roundRect(x, y, 14, 14, 4); g.fill();
      }
    } else if (kind === "paving") {
      g.fillStyle = "#b9b1a3"; g.fillRect(0, 0, 128, 128);
      for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) {
        const v = 226 + Math.floor(rnd() * 22);
        g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
        g.fillRect(k * 32 + 1.5, row * 32 + 1.5, 29, 29);
      }
    } else if (kind === "gravel") {
      g.fillStyle = "#e6dccb"; g.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 900; k++) { const v = 150 + Math.floor(rnd() * 100); g.fillStyle = `rgb(${v},${v - 8},${v - 20})`; g.fillRect(rnd() * 128, rnd() * 128, 2, 2); }
      g.fillStyle = "rgba(120,100,70,0.18)"; g.fillRect(0, 38, 128, 12); g.fillRect(0, 78, 128, 12); // wheel ruts
    } else {
      g.fillStyle = "#d8dadc"; g.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 1400; k++) { const v = 180 + Math.floor(rnd() * 70); g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const SURFACES = Object.fromEntries(["cobble", "gravel", "asphalt", "paving"].map((k) => [k, new THREE.MeshStandardMaterial({ map: surfaceTex(k), roughness: 0.95 })]));
  const eraNow = () => (ctx.st?.mode === "career" ? ctx.st.era ?? 1 : 4);
  /** What a street in this kind of district is paved with in this era, and its tint. */
  function streetSurface(kind, era) {
    if (kind === "old") return ["cobble", "#c9c0b0"];
    if (era === 1) return kind === "city" || kind === "modern" ? ["cobble", "#bdb5a6"] : kind === "park" || kind === "villa" ? ["gravel", "#c9ae82"] : ["gravel", "#cfc4ad"];
    if (era === 2) return kind === "villa" || kind === "park" ? ["gravel", "#cfc4ad"] : ["asphalt", "#8d9195"];
    if (era === 3) return kind === "park" ? ["gravel", "#d2c8b3"] : ["asphalt", "#7f8387"];
    return kind === "park" ? ["gravel", "#d2c8b3"] : ["asphalt", "#73787c"];
  }

  // ---------------------------------------------------------------- land: granite quays + paved/green tops
  let landGroup = null;
  const MIST = new THREE.Color("#dfe6ea");
  function buildLand() {
    if (landGroup) ctx.world.remove(landGroup);
    landGroup = new THREE.Group();
    const tiles = [], streetTiles = [];
    for (let i = 0; i < W * H; i++) if (ctx.st.grid[i] !== "~") tiles.push(i);
    const base = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat("#ffffff"), tiles.length);
    const top = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 1), ctx.plainMat("#ffffff"), tiles.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    tiles.forEach((i, k) => {
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      const d = DISTRICTS[ctx.st.grid[i]];
      const urban = d.kind === "city" || d.kind === "old" || d.kind === "modern";
      // a ramp tile is dug out: its block stops below the sloping trough floor
      const dug = ctx.ramps.has(i) ? DROP + 0.05 : 0;
      // over a tunnel the block stops just above the tunnel's roof, so the tunnel is hollow inside
      const tunnelBelow = !dug && (ctx.st.track[i] & HAS) && (ctx.st.track[i] & TUNNEL);
      const hgt = tunnelBelow ? LAND_TOP - 0.03 - (RAIL_Y - UNDER + 0.6) : 1.2 - dug;
      m.makeScale(1, hgt, 1).setPosition(wx, LAND_TOP - 0.03 - dug - hgt / 2, wz);
      base.setMatrixAt(k, m);
      const open = isOpenDistrict(ctx.st, ctx.st.grid[i]);
      base.setColorAt(k, c.set(urban ? "#c3bba9" : "#9d968a").offsetHSL(0, 0, (hash(i, 9) - 0.5) * 0.04));
      if (!open) base.setColorAt(k, c.lerp(MIST, 0.55));
      const z = ctx.st.zone[i];
      if (dug) m.makeScale(0, 0, 0);
      else m.makeTranslation(wx, LAND_TOP - 0.015, wz);
      if (z === ZONE.STREET && !dug) { streetTiles.push({ i, k, open, kind: d.kind, wx, wz }); m.makeScale(0, 0, 0); }
      top.setMatrixAt(k, m);
      const col = z === ZONE.STREET ? (d.kind === "villa" || d.kind === "suburb" ? "#b4b1a6" : "#9ea2a3") : z === ZONE.YARD ? "#9fcf86" : z === ZONE.PARK ? "#8fc977" : d.ground;
      c.set(col).offsetHSL(0, 0, (hash(i, 3) - 0.5) * 0.035);
      if (!open) c.lerp(MIST, 0.6);
      top.setColorAt(k, c);
    });
    base.receiveShadow = true;
    top.receiveShadow = true;
    landGroup.add(base, top);
    ctx.buildGrass(); // the grass follows the parks and lawns
    // paved, cobbled or gravel streets, as the era has them
    const era = eraNow();
    const byKind = {};
    for (const t of streetTiles) {
      const rule = ctx.st.streetRule?.[t.i] ?? 0;
      const [kind, tint] = rule === 2 ? ["paving", "#efe7d8"] : rule === 1 ? ["asphalt", "#c4655a"] : streetSurface(t.kind, era);
      (byKind[kind] ??= []).push({ ...t, tint });
    }
    const tileGeo = new THREE.BoxGeometry(1, 0.03, 1);
    for (const [kind, list] of Object.entries(byKind)) {
      const mesh = new THREE.InstancedMesh(tileGeo, SURFACES[kind], list.length);
      list.forEach((t, n) => {
        m.makeRotationY(((t.i * 7) % 4) * (Math.PI / 2)).setPosition(t.wx, LAND_TOP - 0.015, t.wz);
        mesh.setMatrixAt(n, m);
        c.set(t.tint).offsetHSL(0, 0, (hash(t.i, 3) - 0.5) * 0.03);
        if (!t.open) c.lerp(MIST, 0.6);
        mesh.setColorAt(n, c);
      });
      mesh.receiveShadow = true;
      landGroup.add(mesh);
    }
    // centre lines on straight asphalt streets from 1968
    if (era >= 3) {
      const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ctx.st.zone[idx(x, y)] === ZONE.STREET;
      const dashes = [];
      for (const t of streetTiles) {
        if (streetSurface(t.kind, era)[0] !== "asphalt" || ctx.st.track[t.i] & HAS || !t.open || ctx.st.streetRule?.[t.i]) continue;
        const x = t.i % W, y = (t.i / W) | 0;
        const h = isStreet(x - 1, y) && isStreet(x + 1, y), v = isStreet(x, y - 1) && isStreet(x, y + 1);
        if (h === v) continue; // crossings and dead ends have no line
        dashes.push([t.wx, t.wz, h]);
      }
      const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.004, 0.035), new THREE.MeshStandardMaterial({ color: "#f2f0e8", roughness: 0.6 }), Math.max(1, dashes.length * 2));
      let n = 0;
      for (const [x, z, h] of dashes) for (const o of [-0.25, 0.25]) {
        m.makeRotationY(h ? 0 : Math.PI / 2).setPosition(x + (h ? o : 0), LAND_TOP + 0.002, z + (h ? 0 : o));
        dash.setMatrixAt(n++, m);
      }
      dash.count = n;
      landGroup.add(dash);
    }
    // bus lanes get white edge lines; car-free streets get planters and benches
    {
      const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ctx.st.zone[idx(x, y)] === ZONE.STREET;
      const p = parts();
      let any = false;
      for (const t of streetTiles) {
        const rule = ctx.st.streetRule?.[t.i] ?? 0;
        if (!rule || !t.open) continue;
        const x = t.i % W, y = (t.i / W) | 0;
        const h = isStreet(x - 1, y) || isStreet(x + 1, y);
        const crossing = (isStreet(x - 1, y) || isStreet(x + 1, y)) && (isStreet(x, y - 1) || isStreet(x, y + 1));
        if (rule === 1 && crossing) continue; // no lane lines across a junction
        if (rule === 3) {
          // green bike lanes along both kerbs
          if (crossing) continue;
          for (const o of [-0.41, 0.41]) p.add(new THREE.BoxGeometry(h ? 1 : 0.13, 0.005, h ? 0.13 : 1), "#4caf6a", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
          any = true;
        } else if (rule === 1) {
          for (const o of [-0.44, 0.44]) p.add(new THREE.BoxGeometry(h ? 1 : 0.03, 0.004, h ? 0.03 : 1), "#f4f2ea", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
          any = true;
        } else if ((x + y) % 2 === 0 && !(ctx.st.track[t.i] & HAS)) {
          const o = (x * 3 + y) % 2 ? 0.36 : -0.36;
          const px = t.wx + (h ? 0.18 : o), pz = t.wz + (h ? o : 0.18);
          p.add(new RoundedBoxGeometry(0.16, 0.07, 0.16, 1, 0.02), "#a5806a", { x: px, y: LAND_TOP + 0.035, z: pz });
          p.add(new THREE.IcosahedronGeometry(0.1, 0), (x + y) % 4 ? "#6fae5a" : "#e6a3b5", { x: px, y: LAND_TOP + 0.16, z: pz });
          p.add(new THREE.BoxGeometry(h ? 0.2 : 0.06, 0.03, h ? 0.06 : 0.2), "#7a5a3c", { x: t.wx - (h ? 0.22 : o), y: LAND_TOP + 0.03, z: t.wz - (h ? o : 0.22) });
          any = true;
        }
      }
      if (any) {
        const mesh = new THREE.Mesh(p.merge(), ctx.vcMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        landGroup.add(mesh);
      }
    }
    ctx.world.add(landGroup);
  }

  // ---------------------------------------------------------------- street lamps
  let lampGroup = null;
  function buildLamps() {
    if (lampGroup) ctx.world.remove(lampGroup);
    lampGroup = new THREE.Group();
    const spots = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      const d = DISTRICTS[ctx.st.grid[i]];
      if (!d || ctx.st.zone[i] !== ZONE.STREET || (x * 3 + y) % 2 || !isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      if (d.kind === "park") continue;
      const [wx, wz] = toWorld(x, y);
      spots.push([wx + 0.43, wz + 0.43]);
    }
    const post = new THREE.InstancedMesh(
      (() => { const p = parts(); p.add(new THREE.CylinderGeometry(0.012, 0.018, 0.5, 5), "#3d454c", { y: 0.25 }); p.add(new THREE.BoxGeometry(0.09, 0.02, 0.03), "#3d454c", { x: -0.035, y: 0.5 }); p.add(new THREE.BoxGeometry(0.05, 0.02, 0.05), "#fff3cf", { x: -0.07, y: 0.49 }); return p.merge(); })(),
      ctx.vcMat, Math.max(1, spots.length));
    const m = new THREE.Matrix4();
    const glowPos = [];
    spots.forEach(([x, z], k) => { m.makeTranslation(x, LAND_TOP, z); post.setMatrixAt(k, m); glowPos.push(x - 0.07, LAND_TOP + 0.48, z); });
    post.count = spots.length;
    post.castShadow = true;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(glowPos, 3));
    lampGroup.add(post, new THREE.Points(g, ctx.lampGlowMat));
    ctx.world.add(lampGroup);
  }

  return {
    buildLand,
    buildLamps,
  };
}
