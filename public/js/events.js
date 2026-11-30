// city events: decorations, crowds, snow and rain
import * as THREE from "three";
import { EVENT_TYPES, idx, HAS, stationAt, drivable, GAME_HOUR, weatherOf, iceOn, isWater } from "./world.js";
import { W, H, ZONE } from "./map.js";
import { toWorld, LAND_TOP, parts, hash } from "./geo.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createEvents(ctx) {
  // ---------------------------------------------------------------- city events: decorations, crowds and snow
  const festGroup = new THREE.Group();
  ctx.scene.add(festGroup);
  let festKey = "";
  let fests = [];
  const CROWD_MAX = 1400;
  const crowd = new THREE.InstancedMesh(ctx.people.geometry, ctx.plainMat("#ffffff", { flatShading: false }), CROWD_MAX);
  crowd.castShadow = true;
  crowd.count = 0;
  crowd.frustumCulled = false;
  ctx.scene.add(crowd);
  const beamMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const festGlows = []; // glow materials that pulse and follow the night
  const festGlow = (size, color) => { const m = ctx.glowMat(size, color); festGlows.push(m); return m; };
  const THEMES = {
    concert: { flags: ["#ff5fa2", "#7c5cff", "#3ee0d0", "#ffd23f"], crowd: null, style: "dance" },
    derby: { flags: ["#1f8a4c", "#ffffff", "#111111", "#ffd23f"], crowd: ["#1f8a4c", "#f4f4f4", "#1b1b1b", "#ffd23f"], style: "cheer" },
    midsummer: { flags: ["#005bac", "#ffcd00", "#ffffff", "#7cc36b"], crowd: ["#ffffff", "#f6f2e6", "#ffd8e6", "#cfe8ff"], style: "ring" },
    market: { flags: ["#c8102e", "#ffffff", "#1f7a45", "#ffd23f"], crowd: ["#b23a2a", "#2d4a6b", "#3d3d3d", "#7a5a3a", "#e8d6a8"], style: "mill" },
    fashion: { flags: ["#ff5fa2", "#111111", "#ffffff", "#ffd23f"], crowd: ["#111111", "#ffffff", "#ff5fa2", "#c9a77f"], style: "mill" },
    tech: { flags: ["#2f7de1", "#3ee0d0", "#ffffff", "#1f2c39"], crowd: ["#2f7de1", "#1f2c39", "#9fb7a6", "#e8e3da"], style: "mill" },
    nobel: { flags: ["#1f3f8a", "#d4af37", "#ffffff"], crowd: ["#111111", "#1b1b1b", "#f4f4f4", "#7a1f2b", "#1f3f8a"], style: "mill" },
    pride: { flags: ["#e40303", "#ff8c00", "#ffed00", "#008026", "#004dff", "#750787"], crowd: null, style: "dance" },
    hockey: { flags: ["#005bac", "#ffcd00", "#ffffff", "#d0021b"], crowd: ["#005bac", "#ffcd00", "#f4f4f4", "#d0021b"], style: "cheer" },
    culture: { flags: ["#ff9f43", "#ffd23f", "#ff6b6b", "#feca57"], crowd: ["#2d4a6b", "#7a5a3a", "#b23a2a", "#3d3d3d", "#e8d6a8"], style: "mill" },
    marathon: { flags: ["#2f7de1", "#ffffff", "#ffcd00"], crowd: ["#ff5fa2", "#3ee0d0", "#ffd23f", "#2f7de1", "#7cc36b"], style: "cheer" },
  };

  /** A free 2×2 block near the event's venue: no track, stations or landmarks. */
  function venueFor(e, taken) {
    const type = EVENT_TYPES.find((t) => t.id === e.type);
    const [vx, vy] = type?.venue ?? [W / 2, H / 2];
    let best = null, bd = Infinity;
    for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 2; x++) {
      const d2 = (x + 1 - vx - 0.5) ** 2 + (y + 1 - vy - 0.5) ** 2;
      if (d2 >= bd || d2 > 100) continue;
      let ok = true;
      for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = idx(x + ax, y + ay);
        if (ctx.st.grid[i] === "~" || (e.district && ctx.st.grid[i] !== e.district) || (ctx.st.track[i] & HAS) || ctx.st.landmark[i] >= 0 || stationAt(ctx.st, x + ax, y + ay) || taken.has(i)) { ok = false; break; }
      }
      if (ok) { bd = d2; best = [x, y]; }
    }
    return best;
  }

  /** Little paper flags strung across the streets around the venue. */
  function bunting(p, e, x0, y0, colors) {
    let n = 0;
    for (let y = y0 - 5; y <= y0 + 6 && n < 22; y++) for (let x = x0 - 5; x <= x0 + 6 && n < 22; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = idx(x, y);
      if (ctx.st.zone[i] !== ZONE.STREET || ctx.st.track[i] & HAS || (e.district && ctx.st.grid[i] !== e.district) || (x + y) % 2) continue;
      const [wx, wz] = toWorld(x, y);
      const alongX = y % 2 === 0;
      for (let k = 0; k < 9; k++) {
        const f = k / 8 - 0.5;
        const sag = 0.56 - (0.25 - f * f) * 0.28;
        p.add(FLAG, colors[(k + n) % colors.length], { x: wx - (festX0 - 0) + (alongX ? f : 0), y: sag, z: wz - festZ0 + (alongX ? 0 : f), ry: alongX ? 0 : Math.PI / 2 });
      }
      for (const s of [-0.5, 0.5]) p.add(POLE, "#3d454c", { x: wx - festX0 + (alongX ? s : 0), y: 0.3, z: wz - festZ0 + (alongX ? 0 : s) });
      n++;
    }
  }
  const FLAG = new THREE.ConeGeometry(0.035, 0.07, 3).rotateX(Math.PI).rotateY(Math.PI / 6);
  const POLE = new THREE.CylinderGeometry(0.01, 0.012, 0.6, 5);
  let festX0 = 0, festZ0 = 0; // world origin of the fest being built (bunting is placed relative to it)

  function swedishFlag(p, x, z, h = 0.9) {
    p.add(new THREE.CylinderGeometry(0.012, 0.015, h, 5), "#f4f4f4", { x, y: h / 2, z });
    p.add(new THREE.BoxGeometry(0.24, 0.15, 0.008), "#005bac", { x: x + 0.12, y: h - 0.08, z });
    p.add(new THREE.BoxGeometry(0.24, 0.03, 0.01), "#ffcd00", { x: x + 0.12, y: h - 0.08, z });
    p.add(new THREE.BoxGeometry(0.03, 0.15, 0.01), "#ffcd00", { x: x + 0.08, y: h - 0.08, z });
  }

  /** Build one event's decorations; returns animated bits and where the crowd may stand. */
  function buildFest(e, bx, by) {
    const g = new THREE.Group();
    const [tx, tz] = toWorld(bx, by);
    const cx = tx + 0.5, cz = tz + 0.5; // centre of the 2×2 block
    festX0 = cx; festZ0 = cz;
    g.position.set(cx, LAND_TOP, cz);
    const theme = THEMES[e.type] ?? THEMES.fashion;
    const p = parts();
    const anim = [];
    let free = () => true, score = (x, z) => x * x + z * z;
    // a paved square for all of them
    p.add(new THREE.BoxGeometry(1.98, 0.012, 1.98), e.type === "midsummer" ? "#7cc36b" : e.type === "market" ? "#cfc7b4" : "#bdb8ad", { y: 0.006 });
    bunting(p, e, bx, by, theme.flags);

    if (e.type === "concert") {
      p.add(new THREE.BoxGeometry(1.5, 0.14, 0.7), "#2b2f36", { y: 0.07, z: -0.55 });
      p.add(new THREE.BoxGeometry(1.5, 0.75, 0.05), "#16181d", { y: 0.5, z: -0.88 });
      for (const sx of [-0.76, 0.76]) {
        p.add(new THREE.BoxGeometry(0.05, 1.0, 0.05), "#8b9096", { x: sx, y: 0.5, z: -0.22 });
        p.add(new THREE.BoxGeometry(0.18, 0.4, 0.16), "#111317", { x: sx * 1.12, y: 0.2, z: -0.3 });
      }
      p.add(new THREE.BoxGeometry(1.58, 0.05, 0.05), "#8b9096", { y: 1.0, z: -0.22 });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.48), new THREE.MeshBasicMaterial({ color: "#7c5cff", fog: false }));
      screen.position.set(0, 0.55, -0.85);
      g.add(screen);
      anim.push((t) => screen.material.color.setHSL((t * 0.08) % 1, 0.8, 0.55));
      // the band
      for (let k = 0; k < 4; k++) p.add(ctx.people.geometry, ["#ff5fa2", "#ffd23f", "#3ee0d0", "#f4f4f4"][k], { x: -0.45 + k * 0.3, y: 0.14, z: -0.6 });
      // moving spotlights
      ["#ff5fa2", "#3ee0d0", "#ffd23f", "#7c5cff"].forEach((col, k) => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 14, 1, true).translate(0, -0.7, 0), beamMat(col));
        beam.position.set(-0.6 + k * 0.4, 1.0, -0.22);
        g.add(beam);
        anim.push((t, night) => { beam.rotation.z = Math.sin(t * 0.9 + k * 1.7) * 0.55; beam.rotation.x = -0.45 + Math.cos(t * 0.7 + k) * 0.25; beam.material.opacity = 0.06 + night * 0.22; });
        g.add(ctx.glowPoints([[-0.6 + k * 0.4, 0.98, -0.22]], festGlow(0.5, col)));
      });
      free = (x, z) => z > -0.12;
      score = (x, z) => (z + 0.2) * (z + 0.2) + x * x * 0.6;
    } else if (e.type === "derby") {
      p.add(new THREE.BoxGeometry(1.3, 0.02, 0.8), "#3f9d4a", { y: 0.02 });
      p.add(new THREE.BoxGeometry(0.02, 0.025, 0.8), "#ffffff", { y: 0.02 });
      p.add(new THREE.TorusGeometry(0.12, 0.01, 4, 20), "#ffffff", { y: 0.03, rx: Math.PI / 2 });
      for (const sx of [-0.6, 0.6]) p.add(new THREE.BoxGeometry(0.03, 0.12, 0.22), "#ffffff", { x: sx, y: 0.08 });
      const lamps = [];
      for (const [sx, sz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
        p.add(new THREE.CylinderGeometry(0.025, 0.035, 1.5, 6), "#8b9096", { x: sx, y: 0.75, z: sz });
        p.add(new THREE.BoxGeometry(0.26, 0.14, 0.04), "#d9dde1", { x: sx * 0.97, y: 1.5, z: sz * 0.97, ry: Math.atan2(sx, sz) });
        lamps.push([sx * 0.95, 1.5, sz * 0.95]);
      }
      g.add(ctx.glowPoints(lamps, festGlow(1.4, "#f2f7ff")));
      // two big fan flags that wave
      ["#1f8a4c", "#ffd23f"].forEach((col, k) => {
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.28, 6, 1).translate(0.22, 0, 0), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.9 }));
        flag.position.set(k ? 0.75 : -0.75, 1.05, k ? 0.55 : -0.55);
        p.add(new THREE.CylinderGeometry(0.01, 0.012, 1.15, 5), "#f4f4f4", { x: k ? 0.75 : -0.75, y: 0.57, z: k ? 0.55 : -0.55 });
        g.add(flag);
        anim.push((t) => { flag.rotation.y = Math.sin(t * 1.6 + k * 2) * 0.6 + (k ? Math.PI : 0); });
      });
      free = (x, z) => Math.abs(x) > 0.7 || Math.abs(z) > 0.45;
      score = (x, z) => Math.min(Math.abs(Math.abs(x) - 0.7), Math.abs(Math.abs(z) - 0.45));
    } else if (e.type === "midsummer") {
      p.add(new THREE.CylinderGeometry(0.025, 0.03, 1.3, 7), "#6d4a2a", { y: 0.65 });
      p.add(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 7), "#4f9d4a", { y: 0.55 });
      p.add(new THREE.BoxGeometry(0.66, 0.05, 0.05), "#4f9d4a", { y: 1.05 });
      for (const sx of [-0.3, 0.3]) {
        p.add(new THREE.TorusGeometry(0.11, 0.028, 5, 14), "#4f9d4a", { x: sx, y: 0.92 });
        for (let k = 0; k < 5; k++) p.add(new THREE.SphereGeometry(0.018, 5, 4), ["#ffd23f", "#ffffff", "#6a8fe0", "#ff8fb1", "#ffd23f"][k], { x: sx + Math.cos(k * 1.26) * 0.11, y: 0.92 + Math.sin(k * 1.26) * 0.11, z: 0.02 });
      }
      for (let k = 0; k < 10; k++) p.add(new THREE.SphereGeometry(0.02, 5, 4), ["#ffd23f", "#ffffff", "#6a8fe0", "#ff8fb1"][k % 4], { x: Math.cos(k * 0.63) * 0.05, y: 0.15 + k * 0.08, z: Math.sin(k * 0.63) * 0.05 });
      swedishFlag(p, -0.85, -0.85);
      swedishFlag(p, 0.7, -0.85);
      // a long table with strawberries and herring
      p.add(new THREE.BoxGeometry(0.9, 0.05, 0.22), "#f4f1ea", { y: 0.14, z: 0.82 });
      p.add(new THREE.BoxGeometry(0.88, 0.12, 0.2), "#8a6a4a", { y: 0.06, z: 0.82 });
      free = (x, z) => { const r = Math.hypot(x, z); return r > 0.22 && r < 0.72; };
      score = (x, z) => Math.hypot(x, z);
    } else if (e.type === "market") {
      // the tree
      for (let k = 0; k < 3; k++) p.add(new THREE.ConeGeometry(0.32 - k * 0.08, 0.38, 9), "#2f7a3e", { y: 0.3 + k * 0.24 });
      p.add(new THREE.CylinderGeometry(0.04, 0.05, 0.2, 6), "#6d4a2a", { y: 0.1 });
      const tree = [];
      for (let k = 0; k < 18; k++) { const h = 0.2 + (k / 18) * 0.65, r = 0.3 * (1 - (h - 0.2) / 0.8) + 0.02; tree.push([Math.cos(k * 2.4) * r, h, Math.sin(k * 2.4) * r]); }
      const twinkle = festGlow(0.28, "#ffd98a");
      g.add(ctx.glowPoints(tree, twinkle), ctx.glowPoints([[0, 1.0, 0]], festGlow(0.7, "#fff3c8")));
      p.add(new THREE.OctahedronGeometry(0.05), "#ffd23f", { y: 1.0 });
      // red market stalls with snowy roofs
      const stalls = [[-0.7, -0.7, 0], [0, -0.75, 0], [0.7, -0.7, 0], [-0.75, 0.05, 1], [0.75, 0.05, 1], [-0.7, 0.75, 0], [0.7, 0.75, 0]];
      for (const [sx, sz, rot] of stalls) {
        p.add(new THREE.BoxGeometry(0.34, 0.22, 0.24), "#b23a2a", { x: sx, y: 0.11, z: sz, ry: rot * Math.PI / 2 });
        p.add(new THREE.ConeGeometry(0.28, 0.14, 4), "#f4f1ea", { x: sx, y: 0.29, z: sz, ry: Math.PI / 4 + rot * Math.PI / 2 });
        p.add(new THREE.BoxGeometry(0.3, 0.03, 0.06), "#f2d27a", { x: sx, y: 0.16, z: sz + (rot ? 0 : sz < 0 ? 0.13 : -0.13), ry: rot * Math.PI / 2 });
      }
      g.add(ctx.glowPoints(stalls.map(([sx, sz]) => [sx, 0.24, sz]), festGlow(0.6, "#ffcf73")));
      free = (x, z) => Math.hypot(x, z) > 0.36 && !stalls.some(([sx, sz]) => Math.abs(x - sx) < 0.22 && Math.abs(z - sz) < 0.2);
      score = (x, z) => hash(Math.round((x + 1) * 40) * 97 + Math.round((z + 1) * 40), 7);
    } else if (e.type === "fashion") {
      p.add(new THREE.BoxGeometry(1.7, 0.08, 0.3), "#f4f4f4", { y: 0.04 });
      p.add(new THREE.BoxGeometry(1.7, 0.01, 0.16), "#ff5fa2", { y: 0.085 });
      for (let k = 0; k < 3; k++) p.add(ctx.people.geometry, ["#111111", "#ffffff", "#ff5fa2"][k], { x: -0.5 + k * 0.5, y: 0.08 });
      for (const [sx, sz] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.1, 5), "#3d454c", { x: sx, y: 0.55, z: sz });
        p.add(new THREE.BoxGeometry(0.02, 0.5, 0.18), theme.flags[(sx > 0) + (sz > 0) * 2 & 3], { x: sx, y: 0.8, z: sz + 0.1 });
      }
      ["#ffffff", "#ff5fa2"].forEach((col, k) => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.2, 12, 1, true).translate(0, -0.6, 0), beamMat(col));
        beam.position.set(k ? 0.6 : -0.6, 1.2, 0);
        g.add(beam);
        anim.push((t, night) => { beam.rotation.z = Math.sin(t * 0.8 + k * 3) * 0.4; beam.material.opacity = 0.05 + night * 0.2; });
      });
      free = (x, z) => Math.abs(z) > 0.2;
      score = (x, z) => Math.abs(z);
    } else if (e.type === "nobel") {
      // a red carpet up to the hall, torches, and blue and gold banners
      p.add(new THREE.BoxGeometry(0.3, 0.012, 1.8), "#b3122e", { y: 0.018 });
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        p.add(new THREE.CylinderGeometry(0.015, 0.02, 0.34, 6), "#3b3b3b", { x: side * 0.3, y: 0.17, z: -0.75 + k * 0.5 });
      }
      g.add(ctx.glowPoints([-1, 1].flatMap((side) => [0, 1, 2, 3].map((k) => [side * 0.3, 0.38, -0.75 + k * 0.5])), festGlow(0.5, "#ffb347")));
      for (const sx of [-0.8, 0.8]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.0, 5), "#d4af37", { x: sx, y: 0.5, z: -0.6 });
        p.add(new THREE.BoxGeometry(0.02, 0.5, 0.22), "#1f3f8a", { x: sx, y: 0.7, z: -0.48 });
      }
      p.add(new THREE.BoxGeometry(0.9, 0.12, 0.1), "#d4af37", { y: 0.55, z: -0.9 });
      free = (x, z) => Math.abs(x) > 0.38 && Math.abs(x) < 0.95;
      score = (x, z) => Math.abs(Math.abs(x) - 0.4) + Math.abs(z) * 0.3;
    } else if (e.type === "pride") {
      // a rainbow stage and rainbow flags everywhere
      const rainbow = THEMES.pride.flags;
      p.add(new THREE.BoxGeometry(1.4, 0.12, 0.6), "#2b2f36", { y: 0.06, z: -0.6 });
      rainbow.forEach((c, k) => p.add(new THREE.BoxGeometry(1.4, 0.08, 0.04), c, { y: 0.3 + k * 0.08, z: -0.88 }));
      for (const [sx, sz] of [[-0.85, 0.2], [0.85, 0.2], [-0.85, 0.85], [0.85, 0.85]]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.0, 5), "#f4f4f4", { x: sx, y: 0.5, z: sz });
        rainbow.forEach((c, k) => p.add(new THREE.BoxGeometry(0.3, 0.03, 0.008), c, { x: sx + 0.15, y: 0.95 - k * 0.03, z: sz }));
      }
      rainbow.slice(0, 4).forEach((col, k) => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.2, 12, 1, true).translate(0, -0.6, 0), beamMat(col));
        beam.position.set(-0.5 + k * 0.33, 0.95, -0.35);
        g.add(beam);
        anim.push((t, night) => { beam.rotation.z = Math.sin(t * 1.1 + k * 1.5) * 0.5; beam.material.opacity = 0.06 + night * 0.2; });
      });
      free = (x, z) => z > -0.2;
      score = (x, z) => (z + 0.25) * (z + 0.25) + x * x * 0.5;
    } else if (e.type === "hockey") {
      // an outdoor rink with boards, lines and floodlights
      p.add(new THREE.BoxGeometry(1.3, 0.02, 0.8), "#eef6fb", { y: 0.02 });
      p.add(new THREE.BoxGeometry(0.03, 0.025, 0.8), "#d0021b", { y: 0.022 });
      for (const sx of [-0.3, 0.3]) p.add(new THREE.BoxGeometry(0.03, 0.025, 0.8), "#005bac", { x: sx, y: 0.022 });
      for (const sz of [-0.41, 0.41]) p.add(new THREE.BoxGeometry(1.32, 0.08, 0.02), "#f4f4f4", { y: 0.05, z: sz });
      for (const sx of [-0.66, 0.66]) p.add(new THREE.BoxGeometry(0.02, 0.08, 0.84), "#f4f4f4", { x: sx, y: 0.05 });
      const lamps = [];
      for (const [sx, sz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
        p.add(new THREE.CylinderGeometry(0.025, 0.035, 1.4, 6), "#8b9096", { x: sx, y: 0.7, z: sz });
        lamps.push([sx * 0.95, 1.4, sz * 0.95]);
      }
      g.add(ctx.glowPoints(lamps, festGlow(1.3, "#f2f7ff")));
      free = (x, z) => Math.abs(x) > 0.7 || Math.abs(z) > 0.45;
      score = (x, z) => Math.min(Math.abs(Math.abs(x) - 0.7), Math.abs(Math.abs(z) - 0.45));
    } else if (e.type === "culture") {
      // paper lanterns strung over the square and a small stage for readings
      p.add(new THREE.BoxGeometry(0.7, 0.1, 0.4), "#6b4b3a", { y: 0.05, z: -0.7 });
      const lanterns = [];
      for (let k = 0; k < 4; k++) for (let j = 0; j < 7; j++) {
        const x = -0.85 + j * 0.28, z = -0.6 + k * 0.45, y = 0.62 - Math.sin((j / 6) * Math.PI) * 0.08;
        p.add(new THREE.SphereGeometry(0.035, 6, 5), THEMES.culture.flags[(j + k) % 4], { x, y, z });
        lanterns.push([x, y, z]);
      }
      g.add(ctx.glowPoints(lanterns, festGlow(0.32, "#ffb35c")));
      for (const sx of [-0.95, 0.95]) p.add(new THREE.CylinderGeometry(0.012, 0.015, 0.7, 5), "#3d454c", { x: sx, y: 0.35 });
      free = (x, z) => z > -0.45;
      score = (x, z) => hash(Math.round((x + 1) * 40) * 97 + Math.round((z + 1) * 40), 9);
    } else if (e.type === "marathon") {
      // the finish arch, the clock, and a row of flags
      for (const sx of [-0.55, 0.55]) p.add(new THREE.BoxGeometry(0.1, 0.9, 0.1), "#2f7de1", { x: sx, y: 0.45 });
      p.add(new THREE.BoxGeometry(1.2, 0.2, 0.1), "#2f7de1", { y: 0.95 });
      p.add(new THREE.BoxGeometry(0.5, 0.12, 0.012), "#ffffff", { y: 0.95, z: 0.056 });
      p.add(new THREE.BoxGeometry(0.3, 0.14, 0.06), "#111317", { y: 1.15 });
      p.add(new THREE.BoxGeometry(0.2, 0.012, 1.98), "#f4f4f4", { y: 0.014 });
      for (let k = 0; k < 6; k++) swedishFlag(p, -0.9 + k * 0.36, 0.92, 0.6);
      free = (x, z) => Math.abs(x) > 0.18;
      score = (x, z) => Math.abs(Math.abs(x) - 0.25) + Math.abs(z) * 0.2;
    } else {
      // tech fair: a white dome, blue banners and a big screen
      p.add(new THREE.SphereGeometry(0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), "#e8f1f8", { z: -0.35 });
      p.add(new THREE.BoxGeometry(0.3, 0.3, 0.05), "#1f2c39", { y: 0.15, z: 0.22 });
      for (const sx of [-0.85, -0.45, 0.45, 0.85]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.0, 5), "#3d454c", { x: sx, y: 0.5, z: 0.4 });
        p.add(new THREE.BoxGeometry(0.02, 0.45, 0.16), sx < 0 ? "#2f7de1" : "#3ee0d0", { x: sx, y: 0.72, z: 0.48 });
      }
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.36), new THREE.MeshBasicMaterial({ color: "#2f7de1", fog: false }));
      screen.position.set(0.0, 0.62, 0.1);
      g.add(screen);
      anim.push((t) => screen.material.color.setHSL(0.55 + Math.sin(t * 0.5) * 0.06, 0.75, 0.5 + Math.sin(t * 3) * 0.05));
      free = (x, z) => z > 0.3 || Math.hypot(x, z + 0.35) > 0.66;
      score = (x, z) => Math.hypot(x, z - 0.4);
    }

    const mesh = new THREE.Mesh(p.merge(), ctx.vcMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    // places to stand: a jittered grid inside the square, best spots first
    const spots = [];
    for (let z = -0.94; z <= 0.94; z += 0.075) for (let x = -0.94; x <= 0.94; x += 0.075) {
      const jx = x + (hash(spots.length + 1, e.uid) - 0.5) * 0.04, jz = z + (hash(spots.length + 7, e.uid) - 0.5) * 0.04;
      if (free(jx, jz)) spots.push([jx, jz, score(jx, jz)]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    return { group: g, anim, spots, cx, cz, theme };
  }

  /**
   * A walk from tile (sx, sy) to the 2×2 venue at b, over land or road bridges, along streets
   * and parks where it can (cutting through a block costs more). World-space points with their
   * running length, or null when the venue can't be reached on foot.
   */
  function walkPath(sx, sy, b) {
    const walkable = (i) => ctx.st.grid[i] !== "~" || drivable(ctx.st, i);
    const cost = (i) => (ctx.st.zone[i] === ZONE.LOT && ctx.st.level[i] ? 4 : 1);
    const start = idx(sx, sy);
    if (!walkable(start)) return null;
    const goal = new Set([[0, 0], [1, 0], [0, 1], [1, 1]].map(([ax, ay]) => idx(b[0] + ax, b[1] + ay)));
    const dist = new Map([[start, 0]]), prev = new Map();
    const open = [[0, start]];
    let end = -1;
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [d, i] = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (d > dist.get(i)) continue;
      if (goal.has(i)) { end = i; break; }
      if (d > 60) break;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = idx(nx, ny);
        if (!walkable(j)) continue;
        const nd = d + cost(j);
        if (nd < (dist.get(j) ?? Infinity)) { dist.set(j, nd); prev.set(j, i); open.push([nd, j]); }
      }
    }
    if (end < 0) return null;
    const tiles = [end];
    while (tiles[tiles.length - 1] !== start) tiles.push(prev.get(tiles[tiles.length - 1]));
    tiles.reverse();
    const [vx, vz] = toWorld(b[0] + 0.5, b[1] + 0.5);
    const pts = tiles.map((i) => toWorld(i % W, (i / W) | 0));
    pts.push([vx, vz]);
    const len = [0];
    for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    return { pts, len, total: len[len.length - 1] };
  }

  /** Rebuild decorations when an event is being set up, starts or ends. */
  function syncFests() {
    const list = (ctx.st.happenings ?? []).filter((e) => e.district && !e.done && ctx.st.t >= e.start - 3 * GAME_HOUR);
    const key = list.map((e) => e.uid).join(",");
    if (key === festKey) return;
    festKey = key;
    for (const f of fests) festGroup.remove(f.group);
    fests = [];
    ctx.festTiles.clear();
    for (const e of list) {
      const b = venueFor(e, ctx.festTiles);
      if (!b) continue;
      for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ctx.festTiles.add(idx(b[0] + ax, b[1] + ay));
      const f = buildFest(e, b[0], b[1]);
      f.e = e;
      f.tile = b;
      // walkers follow a path over land from each of the district's stations (never across water)
      f.hosts = ctx.st.stations.filter((s) => (s.group ?? s.id) === s.id && s.d === e.district).map((s) => walkPath(s.x, s.y, b)).filter(Boolean);
      festGroup.add(f.group);
      fests.push(f);
    }
    ctx.buildBuildings(); // clear the square (or put the houses back)
  }

  const crowdColor = new THREE.Color();
  function updateFests(t) {
    syncFests();
    const night = ctx.lastTime.glow ?? 0;
    for (const m of festGlows) m.opacity = 0.35 + night * 0.65;
    const m = new THREE.Matrix4();
    let k = 0;
    for (const f of fests) {
      const e = f.e;
      for (const a of f.anim) a(t, night);
      if (!e.started) continue;
      // after the event the crowd thins out over two game hours
      const leaving = ctx.st.t >= e.end ? Math.max(0, 1 - (ctx.st.t - e.end) / (2 * GAME_HOUR)) : 1;
      const there = Math.min(f.spots.length, Math.round((14 + e.served * 1.1) * leaving));
      const style = f.theme.style;
      const pal = f.theme.crowd;
      for (let j = 0; j < there && k < CROWD_MAX; j++, k++) {
        let [x, z] = f.spots[j];
        let y = 0;
        const ph = hash(j, e.uid + 3) * 6.28;
        if (style === "dance") y = Math.abs(Math.sin(t * 5.5 + ph)) * 0.05;
        else if (style === "cheer") y = Math.max(0, Math.sin(t * 3 + ph)) ** 6 * 0.08;
        else if (style === "ring") {
          const r = Math.hypot(x, z), a = Math.atan2(z, x) + t * (Math.floor(r * 10) % 2 ? 0.35 : -0.35);
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          y = Math.abs(Math.sin(t * 4 + r * 8)) * 0.035; // små grodorna
        } else { x += Math.sin(t * 0.4 + ph) * 0.04; z += Math.cos(t * 0.33 + ph) * 0.04; }
        m.makeTranslation(f.cx + x, LAND_TOP + 0.012 + y, f.cz + z);
        crowd.setMatrixAt(k, m);
        crowd.setColorAt(k, pal ? crowdColor.set(pal[j % pal.length]) : crowdColor.setHSL(hash(j, e.uid) , 0.55, 0.55));
      }
      // people walking between the district's stations and the venue
      if (!f.hosts.length) continue;
      const toVenue = ctx.st.t < e.end;
      const walkers = Math.min(160, Math.round((10 + e.served * 0.35) * (toVenue ? 1 : leaving)));
      for (let j = 0; j < walkers && k < CROWD_MAX; j++, k++) {
        const path = f.hosts[j % f.hosts.length];
        let u = (t * 0.32 / Math.max(1, path.total) + hash(j, e.uid + 9)) % 1;
        if (!toVenue) u = 1 - u;
        // along the path, each walker a little to one side of it
        const d = u * path.total, side = (hash(j, e.uid + 11) - 0.5) * 0.5;
        let s = 1;
        while (s < path.len.length - 1 && path.len[s] < d) s++;
        const [ax, az] = path.pts[s - 1], [bx, bz] = path.pts[s];
        const seg = Math.max(1e-6, path.len[s] - path.len[s - 1]), w = Math.min(1, Math.max(0, (d - path.len[s - 1]) / seg));
        const nx = -(bz - az) / seg, nz = (bx - ax) / seg;
        const x = ax + (bx - ax) * w + nx * side, z = az + (bz - az) * w + nz * side;
        m.makeTranslation(x, LAND_TOP + Math.abs(Math.sin(t * 9 + j)) * 0.012, z);
        crowd.setMatrixAt(k, m);
        crowd.setColorAt(k, pal ? crowdColor.set(pal[(j * 3) % pal.length]) : crowdColor.setHSL(hash(j, e.uid + 5), 0.5, 0.55));
      }
    }
    crowd.count = k;
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  }

  // snow: falling flakes around the view, and a white dusting on land
  const SNOW_N = 2600;
  const snowPos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 50; snowPos[i * 3 + 1] = Math.random() * 16; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 40; }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const flakeTex = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 32; const g = cv.getContext("2d"); const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16); grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.45, "rgba(255,255,255,0.85)"); grd.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = grd; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(cv); })();
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: "#ffffff", map: flakeTex, size: 0.13, transparent: true, opacity: 0, depthWrite: false }));
  snow.frustumCulled = false;
  ctx.scene.add(snow);
  const snowCoverMat = new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#3a4450", roughness: 1, transparent: true, opacity: 0, depthWrite: false });
  // land only (never over the water); with slush, the ploughed streets stay grey and thin
  const landOnly = (slush) => (shader) => {
    shader.uniforms.landMask = { value: ctx.landMask };
    shader.uniforms.mapSize = { value: new THREE.Vector2(W, H) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvMaskPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;\nuniform sampler2D landMask;\nuniform vec2 mapSize;")
      .replace("void main() {", "void main() {\n  vec2 muv = (vMaskPos.xz + mapSize * 0.5) / mapSize;\n  if (muv.x < 0.0 || muv.x > 1.0 || muv.y < 0.0 || muv.y > 1.0 || texture2D(landMask, muv).r < 0.5) discard;");
    // on the streets the ploughs have been: thin grey slush instead of a white blanket
    if (slush) shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "float slush = texture2D(landMask, (vMaskPos.xz + mapSize * 0.5) / mapSize).g;\n  diffuseColor.a *= mix(1.0, 0.38, slush);\n  outgoingLight *= mix(1.0, 0.72, slush);\n#include <opaque_fragment>");
  };
  snowCoverMat.onBeforeCompile = landOnly(true);
  const snowCover = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), snowCoverMat);
  snowCover.position.y = LAND_TOP + 0.016;
  snowCover.receiveShadow = true;
  snowCover.renderOrder = 1;
  ctx.scene.add(snowCover);
  // ---- ice on the water in January and February: a pale sheet with cracks, only over the water
  const iceTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 256;
    const g = cv.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(120,150,175,0.55)"; g.lineWidth = 1.2;
    for (let k = 0; k < 26; k++) { g.beginPath(); let x = hash(k, 1) * 256, y = hash(k, 2) * 256; g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (hash(k * 7 + j, 3) - 0.5) * 70; y += (hash(k * 7 + j, 4) - 0.5) * 70; g.lineTo(x, y); } g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 6, H / 6); return t;
  })();
  const iceMat = new THREE.MeshStandardMaterial({ color: "#e4eef4", map: iceTex, roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0, depthWrite: false });
  iceMat.onBeforeCompile = (shader) => {
    shader.uniforms.landMask = { value: ctx.landMask };
    shader.uniforms.mapSize = { value: new THREE.Vector2(W, H) };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;").replace("#include <project_vertex>", "#include <project_vertex>\nvMaskPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;\nuniform sampler2D landMask;\nuniform vec2 mapSize;")
      .replace("void main() {", "void main() {\n  vec2 muv = (vMaskPos.xz + mapSize * 0.5) / mapSize;\n  if (muv.x >= 0.0 && muv.x <= 1.0 && muv.y >= 0.0 && muv.y <= 1.0 && texture2D(landMask, muv).r > 0.5) discard;");
  };
  const ice = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, H + 30).rotateX(-Math.PI / 2), iceMat);
  ice.position.y = 0.075; // just over the water
  ice.receiveShadow = true;
  ice.visible = false;
  ctx.scene.add(ice);
  let iceAmt = 0;
  function updateIce(dt) {
    iceAmt += ((ctx.st && iceOn(ctx.st) ? 1 : 0) - iceAmt) * Math.min(1, dt * 0.3);
    if (iceAmt < 0.005) iceAmt = 0;
    ice.visible = iceAmt > 0;
    iceMat.opacity = 0.88 * iceAmt;
  }
  // ---- puddles on the streets while it's wet: dark glossy pools in the carriageway
  const PUDDLES = 420;
  const puddleMat = new THREE.MeshStandardMaterial({ color: "#2a3640", roughness: 0.05, metalness: 0.7, transparent: true, opacity: 0, depthWrite: false });
  const puddles = new THREE.InstancedMesh(new THREE.CircleGeometry(0.06, 10).rotateX(-Math.PI / 2), puddleMat, PUDDLES);
  puddles.count = 0; puddles.frustumCulled = false; puddles.renderOrder = 2;
  ctx.scene.add(puddles);
  let puddleKey = "";
  function placePuddles() {
    const st = ctx.st, key = `${st.roadCount ?? 0}|${st.open?.length ?? 0}`;
    if (key === puddleKey) return;
    puddleKey = key;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < W * H && n < PUDDLES; i++) {
      if (st.zone[i] !== ZONE.STREET || isWater(st, i) || hash(i, 700) > 0.22) continue;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      const a = hash(i, 701) * Math.PI, s = 0.7 + hash(i, 702) * 1.3;
      m.compose(p.set(wx + (hash(i, 703) - 0.5) * 0.55, LAND_TOP + 0.021, wz + (hash(i, 704) - 0.5) * 0.55), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), sc.set(s * 1.6, 1, s));
      puddles.setMatrixAt(n++, m);
    }
    puddles.count = n;
    puddles.instanceMatrix.needsUpdate = true;
  }
  let snowAmt = 0, lastSnowT = 0;
  function updateSnow(t) {
    const storm = (ctx.st.happenings ?? []).find((e) => weatherOf(e) === "snow" && e.started && !e.done);
    const target = storm ? 1 : ctx.season === "winter" ? 0.62 : 0;
    const dt = Math.min(0.1, Math.max(0, t - lastSnowT));
    lastSnowT = t;
    updateIce(dt);
    snowAmt += (target - snowAmt) * Math.min(1, dt * 0.4);
    snow.visible = snowAmt > 0.01;
    snowCover.visible = snowAmt > 0.01;
    if (!snow.visible) return;
    snow.material.opacity = storm ? 0.9 * snowAmt : 0;
    snowCoverMat.opacity = 0.82 * snowAmt;
    const c = ctx.controls.target;
    for (let i = 0; i < SNOW_N; i++) {
      let y = snowPos[i * 3 + 1] - dt * (1.1 + (i % 5) * 0.15);
      if (y < 0) y += 16;
      snowPos[i * 3 + 1] = y;
      snowPos[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.25;
    }
    snow.position.set(c.x, 0, c.z);
    snowGeo.attributes.position.needsUpdate = true;
  }

  // rain: slanting streaks around the view, and the ground going dark and shiny while it's wet
  // (it dries off slowly after the rain stops)
  const RAIN_N = 3600, RAIN_BOX = [44, 14, 34], DROP = 0.75;
  const rainPos = new Float32Array(RAIN_N * 6), rainSeed = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < RAIN_N; i++) {
    rainSeed[i * 3] = (Math.random() - 0.5) * RAIN_BOX[0];
    rainSeed[i * 3 + 1] = Math.random() * RAIN_BOX[1];
    rainSeed[i * 3 + 2] = (Math.random() - 0.5) * RAIN_BOX[2];
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: "#e4edf6", transparent: true, opacity: 0, depthWrite: false }));
  rain.frustumCulled = false;
  rain.visible = false;
  ctx.scene.add(rain);
  const wetMat = new THREE.MeshStandardMaterial({ color: "#1e2933", roughness: 0.14, metalness: 0.6, transparent: true, opacity: 0, depthWrite: false });
  wetMat.onBeforeCompile = landOnly(false); // only on land, never over the water
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), wetMat);
  wet.position.y = LAND_TOP + 0.019; // just over the cobbles and asphalt
  wet.receiveShadow = true;
  wet.renderOrder = 1;
  wet.visible = false;
  ctx.scene.add(wet);
  let rainAmt = 0, wetAmt = 0, lastRainT = 0;
  const WIND_X = 0.32; // the rain comes in at a slant
  function updateRain(t) {
    const shower = (ctx.st.happenings ?? []).find((e) => weatherOf(e) === "rain" && e.started && !e.done && ctx.st.t < e.end);
    const dt = Math.min(0.1, Math.max(0, t - lastRainT));
    lastRainT = t;
    rainAmt += ((shower ? 1 : 0) - rainAmt) * Math.min(1, dt * 0.5);
    wetAmt += ((shower ? 1 : 0) - wetAmt) * Math.min(1, dt * (shower ? 0.35 : 0.04));
    if (rainAmt < 0.005) rainAmt = 0;
    if (wetAmt < 0.005) wetAmt = 0;
    wet.visible = wetAmt > 0;
    wetMat.opacity = 0.42 * wetAmt;
    // puddles linger a little longer than the wet sheen
    if (wetAmt > 0.05) placePuddles();
    puddles.visible = wetAmt > 0.05;
    puddleMat.opacity = Math.min(0.85, wetAmt * 1.2);
    rain.visible = rainAmt > 0;
    if (!rain.visible) return;
    rain.material.opacity = 0.75 * rainAmt;
    // keep the drops dense on screen: a smaller box of rain when zoomed in, a bigger one zoomed out
    const camDist = ctx.camera.position.distanceTo(ctx.controls.target);
    const k = Math.min(1.3, Math.max(0.28, camDist / 18));
    rain.scale.set(k, Math.max(0.5, k), k);
    const speed = 11, c = ctx.controls.target;
    for (let i = 0; i < RAIN_N; i++) {
      let y = rainSeed[i * 3 + 1] - dt * (speed + (i % 7) * 0.6);
      if (y < 0) y += RAIN_BOX[1];
      rainSeed[i * 3 + 1] = y;
      const x = rainSeed[i * 3] + y * WIND_X, z = rainSeed[i * 3 + 2];
      rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x + DROP * WIND_X; rainPos[i * 6 + 4] = y + DROP; rainPos[i * 6 + 5] = z;
    }
    rain.position.set(c.x, 0, c.z);
    rainGeo.attributes.position.needsUpdate = true;
  }

  return {
    festGroup,
    updateFests,
    updateSnow,
    updateRain,
    get rainAmt() { return rainAmt; },
    get iceAmt() { return iceAmt; },
    get wetAmt() { return wetAmt; },
    get festKey() { return festKey; }, set festKey(v) { festKey = v; },
    get fests() { return fests; }, set fests(v) { fests = v; },
    get snowAmt() { return snowAmt; }, set snowAmt(v) { snowAmt = v; },
  };
}
