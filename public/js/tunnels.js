// Road bridges and the insides of tunnels
import * as THREE from "three";
import { parts, toWorld, LAND_TOP, MOUTH, RAIL_Y, UNDER, LANE, hash } from "./geo.js";
import { W, H, ZONE } from "./map.js";
import { idx, HAS, stationAt, bitsAt, linkOf } from "./world.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTunnels(ctx) {
  // road bridges: an asphalt deck on piers, with railings where the road doesn't continue
  let roadBridgeGroup = null;
  function buildRoadBridges() {
    if (roadBridgeGroup) ctx.world.remove(roadBridgeGroup);
    roadBridgeGroup = new THREE.Group();
    const p = parts();
    let n = 0;
    const road = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (ctx.st.zone[idx(x, y)] === ZONE.STREET || ctx.st.grid[idx(x, y)] !== "~");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      if (ctx.st.grid[i] !== "~" || ctx.st.zone[i] !== ZONE.STREET || ctx.st.track[i] & HAS) continue;
      const [wx, wz] = toWorld(x, y);
      p.add(new THREE.BoxGeometry(1.0, 0.1, 1.0), "#8b9196", { x: wx, y: LAND_TOP - 0.05, z: wz });
      p.add(new THREE.BoxGeometry(1.0, 0.012, 0.04), "#f2f2f2", { x: wx, y: LAND_TOP + 0.002, z: wz });
      p.add(new THREE.BoxGeometry(0.04, 0.012, 1.0), "#f2f2f2", { x: wx, y: LAND_TOP + 0.002, z: wz });
      if ((x + y) % 2 === 0) p.add(new THREE.CylinderGeometry(0.09, 0.11, 1.2, 8), "#a8a396", { x: wx, y: LAND_TOP - 0.7, z: wz });
      // railings on the sides that face open water
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (road(x + dx, y + dy)) continue;
        const rx = wx + dx * 0.48, rz = wz + dy * 0.48;
        p.add(new THREE.BoxGeometry(dx ? 0.03 : 1.0, 0.1, dx ? 1.0 : 0.03), "#5f666b", { x: rx, y: LAND_TOP + 0.05, z: rz });
      }
      n++;
    }
    if (n) {
      const m = new THREE.Mesh(p.merge(), ctx.vcMat);
      m.castShadow = true; m.receiveShadow = true;
      roadBridgeGroup.add(m);
    }
    ctx.world.add(roadBridgeGroup);
  }
  // ---- inside the tunnels: an arched concrete tube along the track, with rails, lamps every half
  // tile and pools of light on the walls, and tiled walls with platforms at underground stations.
  // Only drawn from the cab (from above it's all inside the ground anyway).
  let tunnelGroup = null;
  const tunnelGlowMat = ctx.glowMat(0.18, "#ffd99a");
  tunnelGlowMat.opacity = 0.9;
  const tunnelRedMat = ctx.glowMat(0.12, "#ff4a3a");
  tunnelRedMat.opacity = 0.95;
  const TUBE_W = 0.37; // half-width inside
  // a station's name, white on T-bana blue
  const boards = new Map();
  function nameBoard(name) {
    if (boards.has(name)) return boards.get(name);
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 78;
    const g = cv.getContext("2d");
    g.fillStyle = "#1f5fae"; g.fillRect(0, 0, 512, 78);
    g.fillStyle = "#ffffff"; g.font = "bold 46px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(name, 256, 41, 490);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    boards.set(name, tex);
    return tex;
  }
  function buildTunnels() {
    if (tunnelGroup) ctx.scene.remove(tunnelGroup);
    tunnelGroup = new THREE.Group();
    tunnelGroup.visible = !!ctx.followKit.follow?.cab;
    const EDGE = { N: [0, -0.5], E: [0.5, 0], S: [0, 0.5], W: [-0.5, 0] };
    const inGrid = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const railY = (d) => RAIL_Y - d * UNDER;
    // the paths: per tunnel tile, a quarter circle through a bend, else a half segment to each exit
    const paths = []; // { pts: [[gx, gy, depth]], station }
    const halls = []; // junction tiles: { tx, ty, dirs }
    const caps = []; // dead ends: { tx, ty, d }
    const lamps = new Map(); // tile -> [[wx, wy, wz]]
    for (let i = 0; i < W * H; i++) {
      const t = bitsAt(ctx.st, i, 1);
      if (!(t & HAS)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const dirs = ["N", "E", "S", "W"].filter((d) => t & ctx.BIT[d]);
      // how deep the track is where it leaves this tile: still in the tunnel, or up a ramp to the street
      const edgeDepth = (d) => { const r = linkOf(ctx.st, i, 1, ctx.BIT[d]); return !r ? 1 : r.level === 1 ? 1 : ctx.ramps.has(r.n) ? MOUTH : 0; };
      const station = stationAt(ctx.st, tx, ty, 1);
      const bend = dirs.length === 2 && !((dirs.includes("N") && dirs.includes("S")) || (dirs.includes("E") && dirs.includes("W")));
      if (dirs.length === 1) {
        // a dead end: the tunnel runs on to the far side of the tile and ends at a wall and buffers
        const opp = { N: "S", S: "N", E: "W", W: "E" }[dirs[0]];
        const [ox, oy] = EDGE[opp];
        paths.push({ pts: [[tx, ty, 1], [tx + ox * 0.44, ty + oy * 0.44, 1], [tx + ox * 0.88, ty + oy * 0.88, 1]], station });
        caps.push({ tx: tx + ox * 0.88, ty: ty + oy * 0.88, d: dirs[0] });
      }
      if (dirs.length >= 3) {
        // where the line splits: a hall over the whole tile, rails out to every branch
        halls.push({ tx, ty, dirs });
        for (const d of dirs) {
          const [ex, ey] = EDGE[d];
          const pts = [];
          for (let k = 0; k <= 2; k++) pts.push([tx + ex * (k / 2), ty + ey * (k / 2), 1 + (edgeDepth(d) - 1) * (k / 2)]);
          paths.push({ pts, station, railsOnly: true });
        }
      } else if (bend) {
        const [a, b] = dirs;
        const [ax, ay] = EDGE[a], [bx, by] = EDGE[b];
        const cx = ax + bx, cy = ay + by; // the tile corner the bend curves round
        const a0 = Math.atan2(ay - cy, ax - cx), a1 = Math.atan2(by - cy, bx - cx);
        let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        const pts = [];
        for (let k = 0; k <= 10; k++) {
          const f = k / 10, ang = a0 + da * f;
          // the same dip the trams make: from the entry edge down to full depth at the middle, then out
          const dep = f < 0.5 ? edgeDepth(a) + (1 - edgeDepth(a)) * f * 2 : 1 + (edgeDepth(b) - 1) * (f - 0.5) * 2;
          pts.push([tx + cx + Math.cos(ang) * 0.5, ty + cy + Math.sin(ang) * 0.5, dep]);
        }
        paths.push({ pts, station });
      } else {
        for (const d of dirs) {
          const [ex, ey] = EDGE[d];
          const pts = [];
          for (let k = 0; k <= 2; k++) pts.push([tx + ex * (k / 2), ty + ey * (k / 2), 1 + (edgeDepth(d) - 1) * (k / 2)]);
          paths.push({ pts, station });
        }
      }
      // two lamps per tile, on alternating walls
      const [wx, wz] = toWorld(tx, ty);
      const side = (tx + ty) % 2 ? 1 : -1;
      lamps.set(i, [[wx, railY(1) + 0.34, wz, side], [wx, railY(1) + 0.34, wz, -side]]);
    }
    if (!paths.length) { ctx.scene.add(tunnelGroup); return; }
    // lamp light, baked onto the walls: brighter close to a lamp, dim in between
    const lampList = [];
    for (const [i, ls] of lamps) for (const l of ls) lampList.push(l);
    const pos = [], col = [], cTmp = new THREE.Color();
    const glows = [], glowsRed = [];
    const lightAt = (x, y, z, station) => {
      let b = station ? 0.55 : 0.2;
      const gx = Math.round(x + W / 2 - 0.5), gy = Math.round(z + H / 2 - 0.5);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!inGrid(gx + dx, gy + dy)) continue;
        for (const l of lamps.get(idx(gx + dx, gy + dy)) ?? []) { const d2 = (x - l.lx) ** 2 + (y - l.ly) ** 2 + (z - l.lz) ** 2; b += 0.9 * Math.exp(-d2 / 0.05); }
      }
      return Math.min(1.25, b);
    };
    const tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
    const shade = (hex, x, y, z, station) => { cTmp.set(hex).multiplyScalar(lightAt(x, y, z, station)); return [cTmp.r, cTmp.g, cTmp.b]; };
    // a closed tube profile (x across, y up from the rail head), each edge with its colour
    const arch = [];
    for (let k = 0; k <= 8; k++) { const a = Math.PI - (k / 8) * Math.PI; arch.push([Math.cos(a) * TUBE_W, 0.3 + Math.sin(a) * 0.26]); }
    const profile = (station) => {
      const wall = station ? "#ebe7dc" : "#8d8a84", floor = "#4c4843", band = station?.lineColor;
      const P = [[-TUBE_W, -0.035], [-TUBE_W, 0.1], [-TUBE_W, 0.3], ...arch.slice(1, -1), [TUBE_W, 0.3], [TUBE_W, 0.1], [TUBE_W, -0.035]];
      const edges = [];
      for (let k = 0; k < P.length - 1; k++) edges.push([P[k], P[k + 1], k === 1 && band ? band : wall]);
      edges.push([P[P.length - 1], P[0], floor]);
      // rails: four thin bars on the floor
      return edges;
    };
    const sweep = (pts, edges, station, offs = 0) => {
      const W3 = pts.map(([gx, gy, d]) => { const [x, z] = toWorld(gx, gy); return [x, railY(d), z]; });
      // reach a hair past each end, so neighbouring pieces overlap instead of leaving a seam
      const nudge = (P, Q) => { const dx = P[0] - Q[0], dz = P[2] - Q[2], l = Math.hypot(dx, dz) || 1; P[0] += (dx / l) * 0.012; P[2] += (dz / l) * 0.012; };
      if (W3.length > 1) { nudge(W3[0], W3[1]); nudge(W3[W3.length - 1], W3[W3.length - 2]); }
      // one "across" direction per point (the average of the segments either side), so the
      // slices meet without gaps round a bend
      const across = W3.map((P, k) => {
        const A = W3[Math.max(0, k - 1)], B = W3[Math.min(W3.length - 1, k + 1)];
        const tx = B[0] - A[0], tz = B[2] - A[2], tl = Math.hypot(tx, tz) || 1;
        return [-tz / tl, tx / tl];
      });
      for (let k = 0; k < W3.length - 1; k++) {
        const A = W3[k], B = W3[k + 1], nA = across[k], nB = across[k + 1];
        const pt = (P, n, Q) => [P[0] + n[0] * (Q[0] + offs), P[1] + Q[1], P[2] + n[1] * (Q[0] + offs)];
        for (const [qa, qb, hex] of edges) {
          const a0 = pt(A, nA, qa), a1 = pt(A, nA, qb), b0 = pt(B, nB, qa), b1 = pt(B, nB, qb);
          const c = [a0, a1, b0, b1].map((v) => shade(hex, v[0], v[1], v[2], station));
          tri(a0, b0, a1, c[0], c[2], c[1]);
          tri(a1, b0, b1, c[1], c[2], c[3]);
        }
      }
    };
    // lamps first, so the walls can be lit by them
    for (const [i, ls] of lamps) for (const l of ls) {
      // put each lamp on its wall, along the tile's own path
      const p = paths.find((q) => { const [gx, gy] = q.pts[0]; return idx(Math.round(gx), Math.round(gy)) === i || idx(Math.round(q.pts[q.pts.length - 1][0]), Math.round(q.pts[q.pts.length - 1][1])) === i; });
      const tx = i % W, ty = (i / W) | 0;
      const dirs = ["N", "E", "S", "W"].filter((d) => ctx.st.track[i] & ctx.BIT[d]);
      const alongX = dirs.includes("E") || dirs.includes("W");
      const [wx, wz] = toWorld(tx, ty);
      const off = l[3] * (TUBE_W - 0.03);
      l.lx = wx + (alongX ? 0 : off); l.lz = wz + (alongX ? off : 0); l.ly = l[1];
      glows.push([l.lx, l.ly, l.lz]);
    }
    for (const q of paths) {
      const head = q.station ? ctx.st.stations.find((s) => s.id === (q.station.group ?? q.station.id)) ?? q.station : null;
      const line = head ? ctx.st.lines.find((l) => l.stations.some((id) => (ctx.st.stations.find((s) => s.id === id)?.group ?? id) === head.id)) : null;
      const station = q.station ? { lineColor: line?.color ?? "#2f7de1" } : null;
      if (!q.railsOnly) sweep(q.pts, profile(station), !!station);
      // rails, two per track
      const rail = [[[-0.006, -0.016], [-0.006, 0], "#a6acb2"], [[-0.006, 0], [0.006, 0], "#c9cfd4"], [[0.006, 0], [0.006, -0.016], "#a6acb2"]];
      for (const o of [-LANE - 0.045, -LANE + 0.045, LANE - 0.045, LANE + 0.045]) sweep(q.pts, rail, !!station, o);
      // platforms at underground stations
      if (station) {
        const plat = [[[-0.07, -0.03], [-0.07, 0.06], "#bdb7aa"], [[-0.07, 0.06], [0.07, 0.06], "#d8d2c4"], [[0.07, 0.06], [0.07, -0.03], "#f2c23a"]];
        sweep(q.pts, plat, true, TUBE_W - 0.07);
        sweep(q.pts, plat.map(([a, b, c]) => [[-a[0], a[1]], [-b[0], b[1]], c]), true, -(TUBE_W - 0.07));
      }
    }
    // station halls, as the driver pulls in: the name on blue boards along both walls, benches,
    // and the people waiting (as many as wait up top), painted cave art in some (Stockholm style)
    for (let i = 0; i < W * H; i++) {
      const tx = i % W, ty = (i / W) | 0, s = stationAt(ctx.st, tx, ty, 1);
      if (!s) continue;
      const t = bitsAt(ctx.st, i, 1);
      const ns = (t & ctx.BIT.N) && (t & ctx.BIT.S), ew = (t & ctx.BIT.E) && (t & ctx.BIT.W);
      if (!ns === !ew) continue; // straight through only
      const head = ctx.st.stations.find((q) => q.id === (s.group ?? s.id)) ?? s;
      const [cx, cz] = toWorld(tx, ty), y0 = railY(1);
      const g = new THREE.Group();
      g.position.set(cx, y0, cz);
      g.rotation.y = ns ? Math.PI / 2 : 0; // local x runs along the track
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.07), new THREE.MeshBasicMaterial({ map: nameBoard(head.name), fog: false }));
      for (const side of [-1, 1]) {
        const m = sign.clone();
        m.position.set(0, 0.3, side * (TUBE_W - 0.004));
        m.rotation.y = side > 0 ? Math.PI : 0;
        g.add(m);
      }
      const p = parts();
      const art = ["#c8553d", "#3f7fbf", "#f2c23a", "#2f9d6a"][Math.floor(hash(i, 7) * 4)];
      for (const side of [-1, 1]) {
        for (const x of [-0.28, 0.28]) {
          p.add(new THREE.BoxGeometry(0.1, 0.012, 0.03), "#8a6a4a", { x, y: 0.09, z: side * 0.33 });
          p.add(new THREE.BoxGeometry(0.1, 0.03, 0.006), "#8a6a4a", { x, y: 0.105, z: side * 0.345 });
        }
        if (hash(i, 8) < 0.6) for (let k = 0; k < 5; k++) // splashes of colour on the rock
          p.add(new THREE.SphereGeometry(0.03 + hash(i, 20 + k) * 0.04, 8, 6), k % 2 ? art : "#f4f1ea", { x: -0.4 + k * 0.2, y: 0.19 + hash(i, 30 + k) * 0.05, z: side * (TUBE_W + 0.02) });
        const n = Math.min(6, Math.ceil((head.waiting?.length ?? 0) / 8) + 1);
        for (let k = 0; k < n; k++) {
          const coat = ["#2f5d8a", "#c8352b", "#f2c23a", "#2f7d5b", "#1d2329", "#7a3d8c"][Math.floor(hash(i, 40 + k + side * 9) * 6)];
          const x = -0.42 + hash(i, 50 + k + side * 9) * 0.84, z = side * (0.27 + hash(i, 60 + k) * 0.06);
          p.add(new THREE.CapsuleGeometry(0.016, 0.03, 1, 6), coat, { x, y: 0.092, z });
          p.add(new THREE.SphereGeometry(0.014, 6, 5), "#f1c9a5", { x, y: 0.132, z });
        }
        p.add(new THREE.BoxGeometry(0.012, 0.1, 0.012), "#3b4248", { x: 0.45, y: 0.11, z: side * 0.33 }); // and a clock on a post
        p.add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), "#ffffff", { x: 0.45, y: 0.18, z: side * 0.33, rx: Math.PI / 2 });
      }
      const m = new THREE.Mesh(p.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      g.add(m);
      tunnelGroup.add(g);
    }
    // junction halls: floor and a flat roof over the whole tile, a wall on each side with no
    // branch, and on each side with one, a frame filling in round the tunnel's arch
    for (const hl of halls) {
      const [cx, cz] = toWorld(hl.tx, hl.ty);
      const y0 = railY(1), FL = y0 - 0.035, CE = y0 + 0.57;
      const wall = "#8d8a84", floor = "#4c4843", roof = "#7f7c76";
      const P = (x, y, z) => [cx + x, y, cz + z];
      const quad = (a, b, c, d, hex) => { const cs = [a, b, c, d].map((v) => shade(hex, v[0], v[1], v[2], false)); tri(a, b, c, cs[0], cs[1], cs[2]); tri(a, c, d, cs[0], cs[2], cs[3]); };
      quad(P(-0.5, FL, -0.5), P(0.5, FL, -0.5), P(0.5, FL, 0.5), P(-0.5, FL, 0.5), floor);
      quad(P(-0.5, CE, -0.5), P(0.5, CE, -0.5), P(0.5, CE, 0.5), P(-0.5, CE, 0.5), roof);
      for (const d of ["N", "E", "S", "W"]) {
        const [ex, ey] = EDGE[d];
        // a point on this side's wall: u across it (-0.5..0.5), at height y
        const at = (u, y) => (ex ? P(ex, y, u) : P(u, y, ey));
        if (!hl.dirs.includes(d)) { quad(at(-0.5, FL), at(0.5, FL), at(0.5, CE), at(-0.5, CE), wall); continue; }
        // the frame: beside the tunnel's walls, and above its arch up to the flat roof
        quad(at(-0.5, FL), at(-TUBE_W, FL), at(-TUBE_W, CE), at(-0.5, CE), wall);
        quad(at(TUBE_W, FL), at(0.5, FL), at(0.5, CE), at(TUBE_W, CE), wall);
        const ring = [[-TUBE_W, 0.3], ...arch.slice(1, -1), [TUBE_W, 0.3]];
        for (let k = 0; k < ring.length - 1; k++) {
          const [u0, h0] = ring[k], [u1, h1] = ring[k + 1];
          quad(at(u0, y0 + h0), at(u1, y0 + h1), at(u1, CE), at(u0, CE), wall);
        }
      }
      // a lamp in the middle of the roof
      glows.push([cx, CE - 0.02, cz]);
      // signals favouring one line here: a mast in the corner, its lamp in that line's colour
      const fav = ctx.st.junctionPrio?.[hl.ty * W + hl.tx];
      const fl = fav != null && ctx.st.lines.find((l) => l.id === fav);
      if (fl) {
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.03), new THREE.MeshLambertMaterial({ color: "#2b3035" }));
        mast.position.set(cx + 0.43, FL + 0.18, cz + 0.43);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: fl.color }));
        lamp.position.set(cx + 0.43, FL + 0.38, cz + 0.43);
        tunnelGroup.add(mast, lamp);
      }
    }
    // dead ends: an end wall the shape of the tunnel, and a red lamp on the buffer
    for (const cp of caps) {
      const [cx, cz] = toWorld(cp.tx, cp.ty);
      const [ex, ey] = EDGE[cp.d];
      const y0 = railY(1);
      const nx = -ey * 2, nz = ex * 2; // across the tunnel
      const ring = [[-TUBE_W, -0.035], [-TUBE_W, 0.3], ...arch.slice(1, -1), [TUBE_W, 0.3], [TUBE_W, -0.035], [-TUBE_W, -0.035]]; // closed round
      const mid = [cx - ex * 0.02, y0 + 0.2, cz - ey * 0.02];
      for (let k = 0; k < ring.length - 1; k++) {
        const a = [cx - ex * 0.02 + nx * ring[k][0], y0 + ring[k][1], cz - ey * 0.02 + nz * ring[k][0]];
        const b = [cx - ex * 0.02 + nx * ring[k + 1][0], y0 + ring[k + 1][1], cz - ey * 0.02 + nz * ring[k + 1][0]];
        const cs = [mid, a, b].map((v) => shade("#8d8a84", v[0], v[1], v[2], false));
        tri(mid, a, b, cs[0], cs[1], cs[2]);
      }
      const bx = cx + ex * 0.06, bz = cz + ey * 0.06;
      for (const s of [-1, 1]) glowsRed.push([bx + nx * LANE * s, y0 + 0.08, bz + nz * LANE * s]);
    }
    // little lamp fittings on the walls
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
    mesh.frustumCulled = false;
    tunnelGroup.add(mesh);
    if (glows.length) {
      const fit = parts();
      for (const [x, y, z] of glows) fit.add(new THREE.BoxGeometry(0.05, 0.02, 0.05), "#fff1c9", { x, y, z });
      tunnelGroup.add(new THREE.Mesh(fit.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
      tunnelGroup.add(ctx.glowPoints(glows, tunnelGlowMat));
    }
    if (glowsRed.length) tunnelGroup.add(ctx.glowPoints(glowsRed, tunnelRedMat));
    ctx.scene.add(tunnelGroup);
  }

  return {
    buildRoadBridges,
    buildTunnels,
    get tunnelGroup() { return tunnelGroup; }, set tunnelGroup(v) { tunnelGroup = v; },
  };
}
