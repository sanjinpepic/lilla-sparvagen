// street surfaces through the eras
import * as THREE from "three";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { toWorld, DROP, LAND_TOP, RAIL_Y, UNDER, hash, parts, CURB, KERB } from "./geo.js";
import { HAS, TUNNEL, isOpenDistrict, idx, bitsAt, N, E, S, WEST, stationAt, isWater } from "./world.js";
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
  const eraNow = () => (ctx.st?.mode === "career" ? ctx.st.era ?? 1 : ctx.st?.look ?? 4);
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
      const tunnelBelow = !dug && (bitsAt(ctx.st, i, 1) & HAS);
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
        if (streetSurface(t.kind, era)[0] !== "asphalt" || ctx.st.track[t.i] & HAS || !t.open || ctx.st.streetRule?.[t.i] || ctx.st.roadType?.[t.i]) continue; // other road types paint their own lines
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
        if (rule === 4) {
          // a cycle highway: wide blue lanes both sides with white edges and a bike painted on now and then
          if (crossing) continue;
          for (const o of [-0.355, 0.355]) {
            p.add(new THREE.BoxGeometry(h ? 1 : 0.11, 0.005, h ? 0.11 : 1), "#2f7fd0", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
            for (const e of [-0.057, 0.057]) p.add(new THREE.BoxGeometry(h ? 1 : 0.008, 0.0055, h ? 0.008 : 1), "#f4f2ea", { x: t.wx + (h ? 0 : o + e), y: LAND_TOP + 0.002, z: t.wz + (h ? o + e : 0) });
            if ((x + y) % 2 === 0) for (const k of [-0.025, 0.025]) p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 10), "#f4f2ea", { x: t.wx + (h ? k : o), y: LAND_TOP + 0.0025, z: t.wz + (h ? o : k) });
          }
          any = true;
        } else if (rule === 3) {
          // green bike lanes along both kerbs
          if (crossing) continue;
          for (const o of [-0.37, 0.37]) p.add(new THREE.BoxGeometry(h ? 1 : 0.075, 0.005, h ? 0.075 : 1), "#4caf6a", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
          any = true;
        } else if (rule === 1) {
          for (const o of [-0.395, 0.395]) p.add(new THREE.BoxGeometry(h ? 1 : 0.03, 0.004, h ? 0.03 : 1), "#f4f2ea", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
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
    buildRoadTypes(streetTiles);
    buildSidewalks(streetTiles, era);
    ctx.world.add(landGroup);
  }

  // ---------------------------------------------------------------- road types
  // A highway: darker asphalt, two lanes each way with dashes between, white edge lines and a steel
  // barrier down the middle. A boulevard: a kerbed strip of grass down the middle (its trees come
  // with the buildings), a dash between its lanes. A one-way street: white arrows the way it goes.
  function buildRoadTypes(streetTiles) {
    const st = ctx.st;
    if (!st.roadType) return;
    const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && st.zone[idx(x, y)] === ZONE.STREET;
    const p = parts();
    let any = false;
    const Y = LAND_TOP + 0.002;
    for (const t of streetTiles) {
      const type = st.roadType[t.i];
      if (!type || !t.open) continue;
      const x = t.i % W, y = (t.i / W) | 0;
      const h = isStreet(x - 1, y) || isStreet(x + 1, y), v = isStreet(x, y - 1) || isStreet(x, y + 1);
      const straight = h !== v; // junctions stay plain
      const along = h; // the road runs east–west here
      const box = (lx, lz, len, wid, col, y = Y, hgt = 0.004) => p.add(new THREE.BoxGeometry(along ? len : wid, hgt, along ? wid : len), col, { x: t.wx + (along ? lx : lz), y: y + hgt / 2 - 0.002, z: t.wz + (along ? lz : lx) });
      any = true;
      // a boulevard's middle strip: it stops short of a junction (or the street's end) in a rounded nose
      const stripEnds = () => {
        const [ax, ay, bx, by] = along ? [x - 1, y, x + 1, y] : [x, y - 1, x, y + 1];
        const same = (xx, yy) => { if (!isStreet(xx, yy)) return false; const j = idx(xx, yy); if (st.roadType[j] !== type) return false; const h2 = isStreet(xx - 1, yy) || isStreet(xx + 1, yy), v2 = isStreet(xx, yy - 1) || isStreet(xx, yy + 1); return h2 !== v2; };
        return [same(ax, ay) ? 0 : 1, same(bx, by) ? 0 : 1]; // 1: the strip ends towards that side
      };
      const strip = (w, col, hgt) => {
        const [ea, eb] = stripEnds(), cut = 0.14, a = -0.5 + ea * cut, b = 0.5 - eb * cut;
        box((a + b) / 2, 0, b - a, w, col, LAND_TOP, hgt);
        for (const [e, end] of [[ea, a], [eb, b]]) if (e) p.add(new THREE.CylinderGeometry(w / 2, w / 2, hgt, 12), col, { x: t.wx + (along ? end : 0), y: LAND_TOP + hgt / 2 - 0.002, z: t.wz + (along ? 0 : end) });
      };
      if (type === 3) {
        p.add(new THREE.BoxGeometry(1, 0.003, 1), "#5b6064", { x: t.wx, y: LAND_TOP + 0.0005, z: t.wz }); // darker, newer asphalt
        if (!straight) continue;
        for (const sg of [-1, 1]) {
          box(0, sg * 0.47, 1, 0.02, "#f4f2ea"); // edge lines
          for (const o of [-0.25, 0.25]) box(o, sg * 0.28, 0.2, 0.02, "#f4f2ea"); // lane dashes
        }
        // the barrier, ending short of a street that isn't highway, with a striped bollard at its nose
        const [ea, eb] = stripEnds(), a0 = -0.5 + ea * 0.22, b0 = 0.5 - eb * 0.22;
        box((a0 + b0) / 2, 0, b0 - a0, 0.03, "#c9ccce", LAND_TOP, 0.03);
        box((a0 + b0) / 2, 0, b0 - a0, 0.05, "#9aa0a4", LAND_TOP, 0.006); // its footing
        for (const o of [-0.4, 0, 0.4]) if (o > a0 && o < b0) box(o, 0, 0.018, 0.04, "#8a9095", LAND_TOP, 0.032); // posts
        for (const [e, end] of [[ea, a0], [eb, b0]]) if (e) {
          const ex = t.wx + (along ? end : 0), ez = t.wz + (along ? 0 : end);
          for (let k = 0; k < 3; k++) p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 10), k % 2 ? "#1d2329" : "#f2c23a", { x: ex, y: LAND_TOP + 0.008 + k * 0.016, z: ez });
        }
      } else if (type === 2) {
        if (!straight) continue;
        for (const sg of [-1, 1]) for (const o of [-0.25, 0.25]) box(o, sg * 0.255, 0.2, 0.016, "#f4f2ea"); // lane dashes
        if (st.track[t.i] & HAS) { box(0, 0, 1, 0.05, "#d0cabd", LAND_TOP, 0.012); continue; } // track down the middle: just a low divide
        strip(0.13, "#b8b2a6", 0.016); // the kerbed strip
        strip(0.11, "#7cb862", 0.018); // its grass
      } else if (type === 4) {
        // the promenade: a wide paved walk down the middle, kerbed, its slabs in a light granite
        if (!straight) continue;
        for (const sg of [-1, 1]) for (const o of [-0.25, 0.25]) box(o, sg * 0.275, 0.2, 0.016, "#f4f2ea"); // lane dashes
        if (st.track[t.i] & HAS) { box(0, 0, 1, 0.05, "#d0cabd", LAND_TOP, 0.012); continue; }
        strip(0.17, "#b8b2a6", 0.016); // the kerbs
        strip(0.15, "#ddd5c4", 0.018); // the walk
        for (const o of [-0.2, 0, 0.2]) box(o, 0, 0.006, 0.15, "#cbc2b0", LAND_TOP, 0.0185); // slab joints (clear of the noses)
      } else if (type === 1) {
        const dir = st.roadDir[t.i];
        if (!straight || st.track[t.i] & HAS) continue;
        const sgn = dir === E || dir === S ? 1 : -1;
        if ((along && (dir === N || dir === S)) || (!along && (dir === E || dir === WEST))) continue;
        for (const o of [-0.22, 0.22]) {
          box(o - sgn * 0.03, 0, 0.12, 0.022, "#f4f2ea"); // the shaft
          // the head: two short strokes back from the tip
          const tip = o + sgn * 0.06;
          for (const side of [-1, 1]) {
            const ang = (along ? 1 : -1) * side * sgn * 0.7;
            p.add(new THREE.BoxGeometry(0.07, 0.004, 0.02), "#f4f2ea", { x: t.wx + (along ? tip - sgn * 0.025 : side * 0.018), y: Y, z: t.wz + (along ? side * 0.018 : tip - sgn * 0.025), ry: (along ? 0 : Math.PI / 2) + ang });
          }
        }
      }
    }
    if (!any) return;
    const mesh = new THREE.Mesh(p.merge(), ctx.vcMat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    landGroup.add(mesh);
  }

  // ---------------------------------------------------------------- sidewalks
  // Town streets get a raised sidewalk, kerbed in granite, along every edge that meets houses, a
  // park or the quay; a corner piece where a junction meets a block's corner. Not where railway
  // track leaves the street, not at stations, and not out among the villas.
  const sideGeo = (() => {
    const p = parts(), w = 0.5 - KERB;
    p.add(new THREE.BoxGeometry(1.0, CURB, w), "#ffffff", { y: CURB / 2, z: KERB + w / 2 }); // the paving (tinted per era)
    p.add(new THREE.BoxGeometry(1.0, CURB + 0.002, 0.014), "#b8b2a6", { y: (CURB + 0.002) / 2, z: KERB + 0.007 }); // the kerbstone
    // joints between slabs (darkened by tint): flat strips on top, all you ever see of them (2 triangles, not 12)
    for (let k = -2; k <= 2; k++) p.add(new THREE.PlaneGeometry(0.006, w - 0.016).rotateX(-Math.PI / 2), "#c4c4c4", { x: k * 0.2 + 0.1, y: CURB + 0.0006, z: KERB + 0.016 + (w - 0.016) / 2 });
    return p.merge();
  })();
  const cornerGeo = (() => {
    const p = parts(), w = 0.5 - KERB;
    p.add(new THREE.BoxGeometry(w, CURB, w), "#ffffff", { x: KERB + w / 2, y: CURB / 2, z: KERB + w / 2 });
    p.add(new THREE.BoxGeometry(0.014, CURB + 0.002, w), "#b8b2a6", { x: KERB + 0.007, y: (CURB + 0.002) / 2, z: KERB + w / 2 });
    p.add(new THREE.BoxGeometry(w, CURB + 0.002, 0.014), "#b8b2a6", { x: KERB + w / 2, y: (CURB + 0.002) / 2, z: KERB + 0.007 });
    return p.merge();
  })();
  /** Does this street tile get sidewalks at all? */
  const walkable = (d) => d && d.kind !== "villa" && d.kind !== "park";
  function buildSidewalks(streetTiles, era) {
    const st = ctx.st;
    const isStreet = (x, y) => x < 0 || y < 0 || x >= W || y >= H || st.zone[idx(x, y)] === ZONE.STREET;
    const sides = [], corners = [];
    const BITS = { N, E, S, W: WEST };
    for (const t of streetTiles) {
      const x = t.i % W, y = (t.i / W) | 0;
      if (!walkable(DISTRICTS[st.grid[t.i]]) || isWater(st, t.i) || stationAt(st, x, y) || st.roadType?.[t.i] === 3) continue; // no sidewalks on a highway
      const tr = st.track[t.i] & HAS ? st.track[t.i] : 0;
      const has = {};
      for (const [side, dx, dy, yaw] of [["S", 0, 1, 0], ["N", 0, -1, Math.PI], ["E", 1, 0, Math.PI / 2], ["W", -1, 0, -Math.PI / 2]]) {
        has[side] = false;
        if (isStreet(x + dx, y + dy) || (tr & BITS[side])) continue; // more street, or railway running off this way
        has[side] = true;
        sides.push([t.wx, t.wz, yaw, t.open]);
      }
      // corners: the street goes on both ways here, but the block beyond the corner comes up to it
      for (const [a, b, dx, dy, yaw] of [["S", "E", 1, 1, 0], ["E", "N", 1, -1, Math.PI / 2], ["N", "W", -1, -1, Math.PI], ["W", "S", -1, 1, -Math.PI / 2]]) {
        if (has[a] || has[b] || isStreet(x + dx, y + dy)) continue;
        corners.push([t.wx, t.wz, yaw, t.open]);
      }
    }
    const tint = era === 1 ? "#cbbfa6" : era === 2 ? "#cfc8b9" : "#d3cec4";
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), c = new THREE.Color();
    for (const [geo, list] of [[sideGeo, sides], [cornerGeo, corners]]) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geo, ctx.vcMat, list.length);
      list.forEach(([x, z, yaw, open], k) => {
        mesh.setMatrixAt(k, m.compose(pos.set(x, LAND_TOP, z), q.setFromAxisAngle(up, yaw), one));
        c.set(tint).offsetHSL(0, 0, (hash(k, 7) - 0.5) * 0.02);
        if (!open) c.lerp(MIST, 0.6);
        mesh.setColorAt(k, c);
      });
      mesh.receiveShadow = true;
      landGroup.add(mesh);
    }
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
      spots.push([wx + 0.43, wz + 0.43, ctx.st.roadType?.[i] === 3 ? 0 : CURB]); // up on the sidewalk
    }
    // a lamp down the middle of every promenade tile
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      if (ctx.st.roadType?.[i] !== 4 || ctx.st.track[i] & HAS || !isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      const st2 = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && ctx.st.zone[idx(xx, yy)] === ZONE.STREET;
      const ew = st2(x - 1, y) && st2(x + 1, y), ns = st2(x, y - 1) && st2(x, y + 1);
      if (ew === ns) continue;
      const [wx, wz] = toWorld(x, y);
      spots.push([wx + (ew ? 0.02 : 0.035), wz + (ew ? 0.035 : 0.02), 0.018]); // on the promenade's walk
    }
    const post = new THREE.InstancedMesh(
      (() => { const p = parts(); p.add(new THREE.CylinderGeometry(0.012, 0.018, 0.5, 5), "#3d454c", { y: 0.25 }); p.add(new THREE.BoxGeometry(0.09, 0.02, 0.03), "#3d454c", { x: -0.035, y: 0.5 }); p.add(new THREE.BoxGeometry(0.05, 0.02, 0.05), "#fff3cf", { x: -0.07, y: 0.49 }); return p.merge(); })(),
      ctx.vcMat, Math.max(1, spots.length));
    const m = new THREE.Matrix4();
    const glowPos = [];
    spots.forEach(([x, z, y = 0], k) => { m.makeTranslation(x, LAND_TOP + y, z); post.setMatrixAt(k, m); glowPos.push(x - 0.07, LAND_TOP + y + 0.48, z); });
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
    get lampGroup() { return lampGroup; },
  };
}
