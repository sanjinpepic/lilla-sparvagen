// buildings
import { kioskAt } from "./furniture.js";
import { maypoleSpots, isMidsummer } from "./seasonal.js";
import * as THREE from "three";
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { stationAt, TUNNEL, isWater, N, E, S, WEST, idx, isOpenDistrict, HAS, monthOf, useOf, bitsAt, linkOf } from "./world.js";
import { hash, choose, FACADES, ROOFS, toWorld, LAND_TOP, WATER_Y, GLASS, LIT, ELEV, CURB } from "./geo.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createCityscape(ctx) {
  // ---------------------------------------------------------------- buildings
  let bldGroup = null;
  const buildingIndex = new Map(); // tile -> [{mesh, k, pos, q, scale}]
  const pops = new Map();
  const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const prism = (() => {
    const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 0.5)]);
    return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  })();
  const trunkGeo = new THREE.CylinderGeometry(0.03, 0.045, 0.22, 5).translate(0, 0.11, 0);
  const crownGeo = new THREE.IcosahedronGeometry(0.19, 0).translate(0, 0.32, 0);
  const paneGeo = new THREE.PlaneGeometry(1, 1);

  function hasBody(j) {
    if (j < 0 || j >= W * H) return false;
    const d = DISTRICTS[ctx.st.grid[j]];
    return !!d && (d.kind === "city" || d.kind === "old" || d.kind === "modern") && ctx.isLot(j) && ctx.st.level[j] > 0 && !ctx.surface(j) && ctx.st.landmark[j] < 0 && !stationAt(ctx.st, j % W, (j / W) | 0) && !squareAt(j);
  }
  // ---- a district's own square (Stortorget, Möllevångstorget): the lot nearest the spot its map
  // names stays open, paved, for the well or the market stalls (see furniture.js)
  const squareCache = new WeakMap();
  function squares() {
    const st = ctx.st;
    if (!st) return new Map();
    let m = squareCache.get(st);
    if (m && m.districts === DISTRICTS) return m;
    m = new Map();
    m.districts = DISTRICTS;
    for (const [key, d] of Object.entries(DISTRICTS)) {
      if (!d.square) continue;
      const [sx, sy] = d.square;
      let best = -1, bd = 1e9;
      for (let y = sy - 3; y <= sy + 3; y++) for (let x = sx - 3; x <= sx + 3; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const j = y * W + x, dd = (x - sx) ** 2 + (y - sy) ** 2;
        if (st.grid[j] === key && st.zone[j] === ZONE.LOT && st.landmark[j] < 0 && dd < bd) { best = j; bd = dd; }
      }
      if (best < 0) continue;
      const tiles = [best];
      if (d.squareKind === "market") {
        // a market wants room: take the lot beside it too, if it's the same district's
        for (const o of [1, -1, W, -W]) { const j = best + o; if (j >= 0 && j < W * H && st.grid[j] === key && st.zone[j] === ZONE.LOT && st.landmark[j] < 0 && Math.abs((j % W) - (best % W)) <= 1) { tiles.push(j); break; } }
      }
      for (const j of tiles) m.set(j, { kind: d.squareKind, tiles, key });
    }
    squareCache.set(st, m);
    return m;
  }
  const squareAt = (j) => squares().get(j) ?? null;
  // ---- district looks
  const GAMLA = ["#c8553d", "#e39b3f", "#f1c75b", "#d27c48", "#b9573d", "#e8b04a", "#a8553a", "#efd9a0", "#d9a06a"];
  const GAMLA_ROOFS = ["#9d4b33", "#7a3d2c", "#8a4430", "#6fa58f", "#9d4b33"];
  const WOOD = ["#e3c46c", "#8fa883", "#d8cfb8", "#a9573f", "#c9b48a", "#9fb3c0", "#e6d9a8"]; // landshövdingehus, painted boards
  const STONE = ["#8a8580", "#9c6b55", "#7d7a75", "#a77a5f"];
  const BRICK = ["#9c4a35", "#a8573f", "#8e3f2e", "#b5654a", "#c98a6a", "#a04f3a"];
  const AWNINGS = ["#c8352b", "#2f7d5b", "#1f4e8c", "#e0892f", "#7a3d8c", "#d9a21b"];
  const SHOP_FACADES = ["#ece6d8", "#d8dee2", "#e9d7b0", "#c9d6df", "#f2e6cf", "#d7c3a8"];
  function streetSide(i) {
    const x = i % W, y = (i / W) | 0;
    const out = [];
    if (y > 0 && ctx.st.zone[i - W] !== ZONE.LOT) out.push("N");
    if (y < H - 1 && ctx.st.zone[i + W] !== ZONE.LOT) out.push("S");
    if (x < W - 1 && ctx.st.zone[i + 1] !== ZONE.LOT) out.push("E");
    if (x > 0 && ctx.st.zone[i - 1] !== ZONE.LOT) out.push("W");
    return out;
  }

  /** A tunnel tile whose mouth opens straight onto a bridge (gets a rocky knoll). */
  function rockPortal(i) {
    const t = bitsAt(ctx.st, i, 1);
    if (!(t & HAS) || isWater(ctx.st, i)) return false;
    for (const bit of [N, E, S, WEST]) {
      if (!(t & bit)) continue;
      const r = linkOf(ctx.st, i, 1, bit);
      if (r && r.level === 0 && isWater(ctx.st, r.n)) return true;
    }
    return false;
  }

  /** The airfield: six tiles east of the airport station, two rows deep. */
  function onAirfield(x, y) {
    const ap = ctx.st.airport && ctx.st.stations.find((q) => q.id === ctx.st.airport);
    return !!ap && x > ap.x && x <= ap.x + 6 && y >= ap.y && y <= ap.y + 1;
  }
  function specsFor(i) {
    const out = [];
    const d = DISTRICTS[ctx.st.grid[i]];
    if (!d || ctx.st.landmark[i] >= 0 || ctx.surface(i) || !isOpenDistrict(ctx.st, ctx.st.grid[i])) return out;
    const x = i % W, y = (i / W) | 0;
    if (stationAt(ctx.st, x, y)) return out;
    if (ctx.festTiles.has(i)) return out; // cleared for a city event (stage, market square, fan zone)
    if (ctx.entranceTiles.has(i)) return out; // a little square with the T-bana entrance
    if (ctx.st.places?.some((q) => q.i === i)) return out; // a council project stands here
    if (onAirfield(x, y)) return out; // runway and terminal
    if (rockPortal(i)) return out; // the granite knoll over a bridge-to-tunnel mouth stands here
    if (squareAt(i)) return out; // the district's square: paved and open
    const lv = ctx.st.level[i];
    const r = (k) => hash(i * 7 + ctx.st.variant[i], k);
    const tree = (dx, dz, s = 1, y = 0) => out.push({ t: "tree", dx, dz, s, y });
    const trees = (n, spread = 0.32) => { for (let k = 0; k < n; k++) tree((r(10 + k) - 0.5) * 2 * spread, (r(20 + k) - 0.5) * 2 * spread, 0.8 + r(30 + k) * 0.6); };
    const z = ctx.st.zone[i];
    // a lawn round a landmark in a park, so the trees don't hide it
    if ((z === ZONE.PARK || d.kind === "park") && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => ctx.st.landmark[i + dy * W + dx] >= 0 && Math.abs(((i + dx) % W) - x) <= 1))) return out;
    if (z === ZONE.YARD) { trees(2 + Math.floor(r(1) * 2), 0.28); return out; }
    if (isMidsummer(ctx.st) && maypoleSpots(ctx.st).has(i)) return out; // a lawn for the maypole and the dancing
    // trees, kept off a kiosk's or advertising column's spot by the street
    const k = kioskAt(ctx.st, i);
    const parkTrees = (n) => { if (!k) return trees(n, 0.36); for (let j = 0; j < n; j++) { const tx = (r(10 + j) - 0.5) * 0.72, tz = (r(20 + j) - 0.5) * 0.72; if (Math.hypot(tx - k.ox, tz - k.oz) > 0.32) tree(tx, tz, 0.8 + r(30 + j) * 0.6); } };
    if (z === ZONE.PARK) { parkTrees(1 + Math.floor(r(1) * 3)); return out; }
    if (z === ZONE.STREET) {
      // boulevards get street trees, but never on track
      // which way the street runs, from its neighbours: trees only on straight stretches, never at
      // junctions, and out on the pavement edge by the houses, clear of the cars' lane
      const st = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && ctx.st.zone[idx(xx, yy)] === ZONE.STREET;
      const ew = st(x - 1, y) && st(x + 1, y), ns = st(x, y - 1) && st(x, y + 1);
      // a boulevard: a tree on every straight tile down its middle strip
      if (ctx.st.roadType?.[i] === 2) { if (ew !== ns && !(ctx.st.track[i] & HAS)) tree(0, 0, 0.62, 0.018); return out; } // on the boulevard's grass strip
      if (ctx.st.roadType?.[i] === 3 || ctx.st.roadType?.[i] === 4) return out; // nothing beside a highway; a promenade has its walk
      if ((d.kind === "city" || d.kind === "modern") && !(ctx.st.track[i] & HAS) && ew !== ns && (x + y) % 4 === 0 && r(2) < 0.7) {
        for (const side of [-1, 1]) {
          const lx = ew ? x : x + side, ly = ew ? y + side : y; // the tile beside the pavement
          if (lx < 0 || ly < 0 || lx >= W || ly >= H || ctx.st.zone[idx(lx, ly)] === ZONE.STREET || isWater(ctx.st, idx(lx, ly))) continue;
          tree(ew ? 0 : side * 0.46, ew ? side * 0.46 : 0, 0.7, CURB); // on the sidewalk
        }
      }
      return out;
    }
    if (d.kind === "park") {
      parkTrees(2 + Math.floor(r(1) * 3));
      if (lv) out.push({ t: "body", style: "villa", w: 0.4, d: 0.35, h: 0.32, color: "#efe7d2" }, { t: "pitch", w: 0.46, d: 0.4, h: 0.22, y: 0.32, color: "#b23a2a" });
      return out;
    }
    if (!lv) { trees(1 + Math.floor(r(2) * 2)); return out; }
    const sides = streetSide(i);
    const facesNS = sides.includes("N") || sides.includes("S");
    // shops and offices: a glazed shopfront and a striped awning on every street side
    const shop = useOf(ctx.st, i) === 1;
    const awnings = (y0 = 0.19, span = 0.82) => {
      const col = choose(AWNINGS, r(60));
      for (const sd of sides) {
        const ns = sd === "N" || sd === "S", sg = sd === "N" || sd === "W" ? -1 : 1;
        out.push({ t: "flat", w: ns ? span : 0.1, d: ns ? 0.1 : span, h: 0.014, y: y0, dx: ns ? 0 : sg * 0.53, dz: ns ? sg * 0.53 : 0, color: col });
        out.push({ t: "flat", w: ns ? span : 0.104, d: ns ? 0.104 : span, h: 0.004, y: y0 + 0.014, dx: ns ? 0 : sg * 0.53, dz: ns ? sg * 0.53 : 0, color: "#f4f1ea" });
      }
    };
    const roofSign = (h) => { if (r(61) < 0.45) out.push({ t: "body", style: "none", w: facesNS ? 0.34 : 0.04, d: facesNS ? 0.04 : 0.34, h: 0.09, y: h + 0.04, color: choose(AWNINGS, r(62)) }); };
    if (shop && (d.kind === "city" || d.kind === "modern")) {
      const floors = 2 + lv + (r(3) < 0.4 ? 1 : 0);
      const h = 0.2 + (floors - 1) * 0.24 + 0.02;
      out.push({ t: "body", style: "shop", w: 0.98, d: 0.98, h, color: choose(d.look === "mollan" ? BRICK : SHOP_FACADES, r(4)), full: true, floors });
      out.push({ t: "flat", w: 1.0, d: 1.0, h: 0.05, y: h, color: "#6d767a" });
      awnings();
      roofSign(h);
      return out;
    }
    if (shop && d.kind === "villa") {
      // the corner shop
      out.push({ t: "body", style: "shop", w: 0.5, d: 0.42, h: 0.24, color: choose(FACADES.villa, r(4)), floors: 1 });
      out.push({ t: "flat", w: 0.54, d: 0.46, h: 0.04, y: 0.24, color: "#5c6569" });
      awnings(0.17, 0.4);
      trees(1, 0.38);
      return out;
    }
    if (shop && d.kind !== "old" && d.kind !== "tech") {
      // a low shopping centre with a sign on the roof
      const h = 0.22 + lv * 0.12;
      out.push({ t: "body", style: "shop", w: 0.92, d: 0.84, h, color: choose(SHOP_FACADES, r(4)), floors: 1 + Math.floor(lv / 2) });
      out.push({ t: "flat", w: 0.96, d: 0.88, h: 0.04, y: h, color: "#7d878b" });
      awnings(0.19, 0.7);
      roofSign(h);
      return out;
    }
    // the landshövdingehus: a stone ground floor and two floors of painted boards over it
    const landshovding = () => {
      const h = 0.66, col = choose(WOOD, r(4));
      out.push({ t: "body", style: "old", w: 0.98, d: 0.98, h, color: col, full: true, floors: 2 });
      out.push({ t: "body", style: "none", w: 0.99, d: 0.99, h: 0.19, color: choose(STONE, r(5)) });
      out.push({ t: "flat", w: 1.0, d: 1.0, h: 0.014, y: 0.19, color: "#f1ece0" }); // the white band over the stone
      for (const [cx, cz] of [[-0.49, -0.49], [0.49, -0.49], [-0.49, 0.49], [0.49, 0.49]]) out.push({ t: "body", style: "none", w: 0.022, d: 0.022, h: h - 0.2, y: 0.2, dx: cx, dz: cz, color: "#f1ece0" }); // corner boards
      out.push({ t: "flat", w: 1.02, d: 1.02, h: 0.03, y: h, color: "#f1ece0" }); // the eaves
      out.push({ t: "pitch", w: 1.0, d: 1.0, h: 0.2, y: h + 0.03, color: r(6) < 0.6 ? "#3d3f42" : "#9d4b33", rot: facesNS ? Math.PI / 2 : 0 });
      if (shop) awnings(0.17, 0.7);
    };
    if (d.look === "haga" || (d.look === "majorna" && r(70) < 0.6)) { landshovding(); return out; }
    // the city changing with the eras: Norrmalm's Klara and Nordstaden torn down for modernist blocks
    // and the five Hötorget towers in the 1960s, the Million Programme's long slabs out in the suburbs,
    // and by 2002 new eco quarters (Hammarby Sjöstad, Eriksberg) in wood and glass with green roofs
    const era = ctx.st.mode === "career" ? ctx.st.era ?? 1 : ctx.st.look ?? 4;
    if (d.era3 === "modern" && era >= 3 && r(90) < 0.55) {
      const tower = lv >= 2 && r(91) < 0.18;
      const floors = tower ? 7 + Math.floor(r(92) * 3) : 3 + lv;
      const h = 0.18 + floors * 0.24;
      out.push({ t: "body", style: "modern", w: tower ? 0.62 : 0.98, d: tower ? 0.62 : 0.98, h, color: choose(["#e8e6df", "#cfd6d9", "#b9c2c6", "#dcd3c2"], r(93)), full: !tower, floors });
      out.push({ t: "flat", w: tower ? 0.66 : 1.0, d: tower ? 0.66 : 1.0, h: 0.05, y: h, color: "#7d878b" });
      if (shop) awnings(0.19, 0.86);
      return out;
    }
    if (d.era3 === "million" && era >= 3 && !shop && r(94) < 0.7) {
      const floors = 6 + Math.floor(r(95) * 3), h = 0.15 + floors * 0.22, rot = r(6) < 0.5 ? 0 : Math.PI / 2;
      out.push({ t: "body", style: "apt", w: 0.96, d: 0.46, h, rot, color: choose(["#ece6d6", "#d9d2c3", "#c9b9a0", "#e4dccb"], r(96)), floors });
      out.push({ t: "flat", w: 1.0, d: 0.5, h: 0.05, y: h, rot, color: "#8a9497" });
      return out;
    }
    if (d.era4 === "eco" && era >= 4 && r(97) < 0.4) {
      const floors = 4 + Math.min(2, lv), h = 0.18 + floors * 0.24;
      out.push({ t: "body", style: "modern", w: 0.96, d: 0.96, h, color: choose(["#b88a5a", "#d9c9a6", "#8fa883", "#e8e3da", "#c76b4a"], r(98)), full: true, floors });
      out.push({ t: "flat", w: 1.0, d: 1.0, h: 0.04, y: h, color: "#6fae5a" }); // a green roof
      if (shop) awnings(0.19, 0.86);
      return out;
    }
    if (d.kind === "city" || d.kind === "modern") {
      const floors = 2 + lv + (r(3) < 0.4 ? 1 : 0);
      const h = 0.18 + floors * 0.24;
      const modern = d.kind === "modern";
      out.push({ t: "body", style: modern ? "modern" : "city", w: 0.98, d: 0.98, h, color: choose(d.look === "mollan" ? BRICK : FACADES[d.kind], r(4)), full: true, floors });
      if (modern || r(6) < 0.18) {
        out.push({ t: "flat", w: 1.0, d: 1.0, h: 0.05, y: h, color: modern ? "#7d878b" : "#5c6569" });
      } else {
        const roofCol = choose(ROOFS.city, r(5));
        out.push({ t: "pitch", w: 1.0, d: 1.0, h: 0.3, y: h, color: roofCol, rot: facesNS ? Math.PI / 2 : 0 });
        // dormers on the street side of the roof: a little gabled window each, poking out of the slope
        const toward = facesNS ? (sides.includes("S") ? 1 : -1) : (sides.includes("E") ? 1 : -1);
        const nDorm = r(12) < 0.7 ? 2 : 1;
        for (let k = 0; k < nDorm; k++) {
          const along = nDorm === 1 ? 0 : (k - 0.5) * 0.46, out_ = toward * 0.3; // well down the slope, so its face stands clear
          const dx = facesNS ? along : out_, dz = facesNS ? out_ : along;
          const facade = out[0].color;
          out.push({ t: "body", style: "none", w: facesNS ? 0.13 : 0.12, d: facesNS ? 0.12 : 0.13, h: 0.15, y: h + 0.02, dx, dz, color: facade });
          out.push({ t: "pitch", w: 0.15, d: 0.15, h: 0.06, y: h + 0.17, dx, dz, color: roofCol, rot: facesNS ? 0 : Math.PI / 2 });
          // its window, on the face towards the street (above where the roof meets it)
          const fx = facesNS ? 0 : toward * 0.063, fz = facesNS ? toward * 0.063 : 0;
          out.push({ t: "flat", w: facesNS ? 0.065 : 0.006, d: facesNS ? 0.006 : 0.065, h: 0.06, y: h + 0.095, dx: dx + fx, dz: dz + fz, color: "#3b5266" });
        }
        for (let k = 0; k < 1 + (r(8) < 0.5 ? 1 : 0); k++) {
          const off = (r(9 + k) - 0.5) * 0.6;
          out.push({ t: "body", style: "none", w: 0.08, d: 0.08, h: 0.22, y: h + 0.08, dx: facesNS ? off : 0.18, dz: facesNS ? 0.18 : off, color: "#8a4b3a" });
        }
      }
    } else if (d.look === "gamlastan") {
      // three narrow, tall merchant houses per lot, gables to the street; now and then a narrow
      // gränd runs between two of them down to the next street
      const grand = r(80) < 0.3 ? (r(81) < 0.5 ? 0 : 1) : -1, gap = 0.07;
      const ws = [0.33, 0.33, 0.33];
      if (grand >= 0) { ws[grand] -= gap / 2; ws[grand + 1] -= gap / 2; }
      let at = -0.495;
      ws.forEach((w0, k) => {
        if (grand === k - 1) at += gap;
        const floors = 3 + Math.min(lv, 2) + (r(40 + k) < 0.4 ? 1 : 0);
        const h = 0.2 + floors * 0.2;
        const mid = at + w0 / 2;
        at += w0;
        const dx = facesNS ? mid : 0, dz = facesNS ? 0 : mid;
        out.push({ t: "body", style: "old", w: facesNS ? w0 - 0.006 : 0.98, d: facesNS ? 0.98 : w0 - 0.006, h, dx, dz, color: choose(GAMLA, r(41 + k)), full: true, floors });
        out.push({ t: "pitch", w: w0, d: 1.0, h: 0.4, y: h, dx, dz, color: choose(GAMLA_ROOFS, r(44 + k)), rot: facesNS ? 0 : Math.PI / 2 });
      });
      if (shop) awnings(0.2, 0.86);
    } else if (d.kind === "old") {
      // two narrow gabled houses per lot, gables to the street
      for (const half of [-1, 1]) {
        const floors = 2 + lv + (r(40 + half) < 0.5 ? 1 : 0);
        const h = 0.2 + floors * 0.22;
        const col = choose(FACADES.old, r(41 + half));
        const dx = facesNS ? half * 0.245 : 0, dz = facesNS ? 0 : half * 0.245;
        const w = facesNS ? 0.47 : 0.98, dd = facesNS ? 0.98 : 0.47;
        out.push({ t: "body", style: "old", w, d: dd, h, dx, dz, color: col, full: true, floors });
        // ridge runs away from the street so the gable faces it
        out.push({ t: "pitch", w: 0.49, d: 1.0, h: 0.32, y: h, dx, dz, color: choose(ROOFS.old, r(42 + half)), rot: facesNS ? 0 : Math.PI / 2 });
      }
      if (shop) awnings(0.2, 0.86);
    } else if (d.kind === "tech") {
      const floors = 4 + lv * 3 + Math.floor(r(3) * 3);
      const h = floors * 0.2;
      out.push({ t: "body", style: "tech", w: 0.72, d: 0.72, h, color: choose(FACADES.tech, r(4)), floors });
      out.push({ t: "flat", w: 0.76, d: 0.76, h: 0.06, y: h, color: "#6d8597" });
    } else if (d.kind === "villa") {
      for (let k = 0; k < lv; k++) {
        const dx = lv === 1 ? 0 : (k - (lv - 1) / 2) * 0.34;
        out.push({ t: "body", style: "villa", w: 0.3, d: 0.36, h: 0.3, dx, color: choose(FACADES.villa, r(4 + k)) });
        out.push({ t: "pitch", w: 0.36, d: 0.4, h: 0.2, y: 0.3, dx, color: choose(ROOFS.villa, r(8 + k)) });
      }
      trees(1, 0.38);
    } else {
      const floors = 2 + lv;
      const h = 0.15 + floors * 0.22;
      const rot = r(6) < 0.5 ? 0 : Math.PI / 2;
      out.push({ t: "body", style: "apt", w: 0.86, d: 0.5, h, rot, color: choose(FACADES.suburb, r(4)), floors });
      out.push({ t: "flat", w: 0.9, d: 0.54, h: 0.05, y: h, rot, color: "#8a9497" });
      if (r(7) < 0.5) trees(1, 0.4);
    }
    return out;
  }

  // ---------------------------------------------------------------- seasons
  let season = "spring";
  const CROWNS = {
    spring: ["#8fd16e", "#a6dc82", "#f4b6c8", "#7cc35f", "#f7c9d6"],
    summer: ["#5fae55", "#4f9d4a", "#77bb5c", "#3f8f45"],
    autumn: ["#e0892f", "#d9622b", "#e8b13a", "#b5482a", "#9aa84a"],
    winter: ["#e6ecf0", "#d4dde2", "#eef3f6", "#9aa39a"],
  };
  const DAYLIGHT = { winter: [8.7, 15.2], spring: [5.8, 19.6], summer: [3.8, 21.8], autumn: [7.2, 17.6] };
  // sunrise and sunset month by month (Stockholm-ish, summer time included): a May morning at six
  // is already light, a December one still dark
  const DAYLIGHT_MONTH = [[8.7, 15.0], [7.7, 16.4], [6.4, 17.8], [5.9, 20.0], [4.4, 21.1], [3.7, 22.0], [4.1, 21.8], [5.2, 20.6], [6.5, 19.0], [7.6, 17.4], [7.8, 15.3], [8.7, 14.8]];
  /** [sunrise, sunset] for the city's month right now (the season's, before a game is loaded). */
  const daylightNow = () => (ctx.st ? DAYLIGHT_MONTH[monthOf(ctx.st)] : null) ?? DAYLIGHT[season] ?? [6, 20];
  const roofTmp = new THREE.Color(), WHITE = new THREE.Color("#f4f7f9");
  const roofColor = (c) => (season === "winter" && c ? "#" + roofTmp.set(c).lerp(WHITE, 0.62).getHexString() : c);
  function setSeason(sz) {
    if (sz === season || !ctx.st) { season = sz; grassSeason(); return; }
    season = sz;
    buildBuildings();
    grassSeason();
  }

  // ---- low-poly grass: tufts of blades on every park, courtyard and lawn, swaying in the wind,
  // fresh in spring, deep green in summer, straw-gold in autumn, under the snow in winter; and
  // flowers dotted about in spring and summer
  let nature = 1; // settings: 1 full, 0.5 light, 0 off
  const windT = { value: 0 };
  const grassMat = new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.windT = windT;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float windT;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;\n#else\nfloat ph = 0.0;\n#endif\nfloat bend = position.y * position.y * 160.0;\ntransformed.x += sin(windT * 1.9 + ph) * bend * 0.05 + sin(windT * 4.3 + ph * 2.1) * bend * 0.012;\ntransformed.z += cos(windT * 1.4 + ph * 0.7) * bend * 0.025;");
  };
  // one tuft: five thin blades leaning out from a point, darker at the root
  const tuftGeo = (() => {
    const pos = [], col = [], nor = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + k * 0.7, lean = 0.014 + (k % 2) * 0.01, h = 0.055 + ((k * 37) % 5) * 0.01, w = 0.012;
      const ox = Math.cos(a) * 0.006, oz = Math.sin(a) * 0.006;
      const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
      col.push(0.72, 0.76, 0.66, 0.72, 0.76, 0.66, 1, 1, 0.92);
      for (let j = 0; j < 3; j++) nor.push(0, 1, 0); // lit like the ground it grows on
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return g;
  })();
  const GRASS_TINT = { spring: "#8fdc62", summer: "#6cbc52", autumn: "#a8bb5a", winter: "#9aa89a" };
  const FLOWERS = ["#f7e15e", "#ffffff", "#e8607a", "#9b7be0", "#f29a3a", "#ffd1e3"];
  let grassMesh = null, flowerMesh = null;
  function buildGrass() {
    if (grassMesh) { ctx.scene.remove(grassMesh); grassMesh.geometry !== tuftGeo && grassMesh.geometry.dispose(); }
    if (flowerMesh) ctx.scene.remove(flowerMesh);
    grassMesh = flowerMesh = null;
    if (!ctx.st || !nature) return;
    const tiles = [];
    for (let i = 0; i < W * H; i++) {
      const z = ctx.st.zone[i];
      const green = z === ZONE.PARK || z === ZONE.YARD || (DISTRICTS[ctx.st.grid[i]]?.kind === "park" && z !== ZONE.STREET);
      if (!green || ctx.st.grid[i] === "~" || (ctx.st.track[i] & HAS && !(ctx.st.track[i] & TUNNEL)) || stationAt(ctx.st, i % W, (i / W) | 0) || !isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      tiles.push(i);
    }
    const per = Math.round(18 * nature), fper = Math.round(3 * nature);
    grassMesh = new THREE.InstancedMesh(tuftGeo, grassMat, Math.max(1, tiles.length * per));
    flowerMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.011, 0), new THREE.MeshLambertMaterial({ color: "#ffffff" }), Math.max(1, tiles.length * fper));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
    let n = 0, f = 0;
    for (const i of tiles) {
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      for (let k = 0; k < per; k++) {
        const x = wx + (hash(i, 50 + k) - 0.5) * 0.92, z = wz + (hash(i, 80 + k) - 0.5) * 0.92, s0 = 0.8 + hash(i, 110 + k) * 0.7;
        m.compose(v.set(x, LAND_TOP, z), q.setFromEuler(e.set(0, hash(i, 140 + k) * 6.28, 0)), sc.set(s0, s0 * (0.8 + hash(i, 170 + k) * 0.6), s0));
        grassMesh.setMatrixAt(n, m);
        grassMesh.setColorAt(n, c.setHSL(0.25 + (hash(i, 200 + k) - 0.5) * 0.08, 0.3, 0.82 + hash(i, 230 + k) * 0.16));
        n++;
      }
      for (let k = 0; k < fper; k++) {
        const x = wx + (hash(i, 260 + k) - 0.5) * 0.85, z = wz + (hash(i, 290 + k) - 0.5) * 0.85;
        m.compose(v.set(x, LAND_TOP + 0.035, z), q.identity(), sc.set(1, 1, 1));
        flowerMesh.setMatrixAt(f, m);
        flowerMesh.setColorAt(f, c.set(FLOWERS[Math.floor(hash(i, 320 + k) * FLOWERS.length)]));
        f++;
      }
    }
    grassMesh.count = n;
    flowerMesh.count = f;
    grassMesh.receiveShadow = true;
    grassMesh.frustumCulled = false;
    flowerMesh.frustumCulled = false;
    ctx.scene.add(grassMesh, flowerMesh);
    grassSeason();
  }
  /** The grass's colour for the season, flowers in spring and summer, nothing in the snow. */
  // ---- trees in the wind: the trunk bends a little and the crown sways with it, each tree on its
  // own beat; a little windier in autumn, blustery in a snowstorm. Their shadows sway too.
  const windAmp = { value: 1 };
  const SWAY = `#ifdef USE_INSTANCING
float tph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 1.1;
#else
float tph = 0.0;
#endif
float th = max(position.y, 0.0);
float tk = 0.12 * th * th * windAmp;
transformed.x += (sin(windT * 1.1 + tph) * 0.7 + sin(windT * 2.7 + tph * 1.7) * 0.3) * tk;
transformed.z += cos(windT * 0.9 + tph * 0.8) * tk * 0.5;`;
  const swaying = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.windT = windT;
      sh.uniforms.windAmp = windAmp;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float windT;\nuniform float windAmp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + SWAY);
    };
    return m;
  };
  const treeMats = {
    trunk: swaying(ctx.plainMat("#7a5a3a")),
    crown: swaying(ctx.plainMat("#ffffff")),
    depth: swaying(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })),
  };
  function grassSeason() {
    grassMat.color.set(GRASS_TINT[season] ?? GRASS_TINT.summer);
    if (grassMesh) grassMesh.visible = season !== "winter";
    if (flowerMesh) flowerMesh.visible = season === "spring" || season === "summer";
  }
  function setNature(f) { nature = f; buildGrass(); }

  // ---- the air: a sky dome (deep blue overhead, pale at the horizon, a glow round the sun), haze
  // in the distance in the horizon's colour, and things drifting by the season
  const skyU = { top: { value: new THREE.Color("#7fb8e6") }, horizon: { value: new THREE.Color("#dff0f8") }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color("#fff1d8") }, sunAmt: { value: 1 } };
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunAmt; varying vec3 vDir;\nvoid main() {\n  vec3 d = normalize(vDir);\n  vec3 c = mix(horizon, top, smoothstep(0.0, 0.6, d.y));\n  c = mix(c, horizon * 0.82, smoothstep(0.0, -0.25, d.y));\n  float s = max(dot(d, normalize(sunDir)), 0.0);\n  c += sunCol * (pow(s, 64.0) * 0.9 + pow(s, 8.0) * 0.22) * sunAmt;\n  gl_FragColor = vec4(c, 1.0);\n  #include <colorspace_fragment>\n}",
  }));
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  ctx.scene.add(skyDome);
  const SKY_TOP = { day: new THREE.Color("#6fa9dc"), dusk: new THREE.Color("#5a6aa3"), night: new THREE.Color("#050a1a") };
  const SKY_HZ = { day: new THREE.Color("#dcecf4"), dusk: new THREE.Color("#f4ad7c"), night: new THREE.Color("#14213f") };
  const hzTmp = new THREE.Color();

  // drifting things: petals in spring, golden dust by day and fireflies by night in summer,
  // falling leaves in autumn (winter has its snow); and mist on the water at dawn
  const MOTE_N = 240;
  const moteGeo = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
  const motesSoft = new THREE.Points(moteGeo(MOTE_N), new THREE.PointsMaterial({ size: 0.09, map: ctx.glowTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
  const motesGlow = new THREE.Points(moteGeo(MOTE_N), new THREE.PointsMaterial({ size: 0.07, map: ctx.glowTex, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  const MIST_N = 70;
  const mist = new THREE.Points(moteGeo(MIST_N), new THREE.PointsMaterial({ size: 3.2, map: ctx.glowTex, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
  for (const o of [motesSoft, motesGlow, mist]) { o.frustumCulled = false; ctx.scene.add(o); }
  const MOTE_COLS = { petal: ["#ffd1e3", "#ffffff", "#f7b6cf"], leaf: ["#d9752b", "#c0392b", "#e0a23a", "#8a5a2b"], dust: ["#ffe7a3"], fly: ["#d8ff7a"] };
  const moteC = new THREE.Color();
  function updateAir(t) {
    windT.value = t;
    windAmp.value = (season === "autumn" ? 1.3 : 1) * (1 + ctx.eventsKit.snowAmt * 1.4 + ctx.eventsKit.rainAmt * 0.9); // windier in autumn, blustery in a snowstorm
    skyDome.position.copy(ctx.camera.position);
    // haze: the distance fades into the horizon, scaled to the zoom
    const camDist = ctx.camera.position.distanceTo(ctx.controls.target);
    ctx.scene.fog.near = (camDist * 1.15 + 8) * (1 - ctx.eventsKit.snowAmt * 0.55) * (1 - ctx.eventsKit.rainAmt * 0.35);
    ctx.scene.fog.far = (camDist * 3.6 + 50) * (1 - ctx.eventsKit.snowAmt * 0.5) * (1 - ctx.eventsKit.rainAmt * 0.3);
    const lt = ctx.lastTime, hour = lt.hour ?? 12;
    const day = lt.day ?? 1, night = lt.night ?? 0;
    // what drifts this season and hour
    const kind = !nature ? null : season === "spring" ? (day > 0.5 ? "petal" : null) : season === "summer" ? (day > 0.5 ? "dust" : night > 0.5 ? "fly" : null) : season === "autumn" ? "leaf" : null;
    const soft = kind === "petal" || kind === "leaf";
    const n = kind ? Math.round(MOTE_N * nature * (kind === "dust" ? 0.6 : 1)) : 0;
    const tgt = ctx.controls.target, spanX = Math.min(22, 6 + camDist * 0.5), spanZ = spanX * 0.75;
    const pts = soft ? motesSoft : motesGlow, other = soft ? motesGlow : motesSoft;
    other.geometry.setDrawRange(0, 0);
    if (n) {
      const pa = pts.geometry.attributes.position.array, ca = pts.geometry.attributes.color.array;
      const cols = MOTE_COLS[kind];
      for (let k = 0; k < n; k++) {
        const r1 = hash(k, 901), r2 = hash(k, 902), r3 = hash(k, 903), sp = 0.4 + hash(k, 904) * 0.6;
        let x = (r1 - 0.5) * spanX, z = (r2 - 0.5) * spanZ, y;
        if (kind === "leaf" || kind === "petal") {
          // falling and fluttering, round and round
          const fall = kind === "leaf" ? 0.18 : 0.08, u = (((t * fall * sp + r3) % 1) + 1) % 1;
          y = LAND_TOP + 1.4 * (1 - u);
          x += Math.sin(t * 1.3 * sp + k) * 0.25 + t * 0.06; z += Math.cos(t * 0.9 * sp + k) * 0.15;
        } else if (kind === "dust") {
          y = LAND_TOP + 0.3 + r3 * 1.2 + Math.sin(t * 0.4 * sp + k) * 0.08;
          x += Math.sin(t * 0.2 * sp + k) * 0.3;
        } else {
          // fireflies: low over the grass, wandering, blinking
          y = LAND_TOP + 0.08 + r3 * 0.35 + Math.sin(t * 1.7 * sp + k) * 0.05;
          x += Math.sin(t * 0.5 * sp + k * 2) * 0.4; z += Math.cos(t * 0.45 * sp + k) * 0.3;
        }
        x = ((((x + spanX / 2) % spanX) + spanX) % spanX) - spanX / 2;
        pa[k * 3] = tgt.x + x; pa[k * 3 + 1] = y; pa[k * 3 + 2] = tgt.z + z;
        moteC.set(cols[k % cols.length]);
        const blink = kind === "fly" ? Math.max(0, Math.sin(t * 2.2 * sp + k * 1.7)) ** 3 : kind === "dust" ? 0.55 : 1;
        ca[k * 3] = moteC.r * blink; ca[k * 3 + 1] = moteC.g * blink; ca[k * 3 + 2] = moteC.b * blink;
      }
      pts.material.size = kind === "leaf" ? 0.1 : kind === "petal" ? 0.08 : kind === "fly" ? 0.09 : 0.05;
      pts.geometry.attributes.position.needsUpdate = true;
      pts.geometry.attributes.color.needsUpdate = true;
    }
    pts.geometry.setDrawRange(0, n);
    // mist on the water in the first hours of the day
    const rise = daylightNow()[0]; // mist lies on the water round sunrise
    const dawn = nature ? Math.max(0, 1 - Math.abs(hour - (rise + 0.8)) / 2) : 0;
    mist.material.color.set("#8f9bb0").lerp(moteC.set("#ffffff"), day);
    mist.material.opacity = dawn * 0.34 * (season === "summer" ? 0.75 : 1);
    if (dawn > 0.01) {
      const ma = mist.geometry.attributes.position.array;
      let m = 0;
      for (let k = 0; k < 400 && m < MIST_N; k++) {
        const gx = Math.round(tgt.x + W / 2 - 0.5 + (hash(k, 951) - 0.5) * 36), gy = Math.round(tgt.z + H / 2 - 0.5 + (hash(k, 952) - 0.5) * 26);
        if (gx < 0 || gy < 0 || gx >= W || gy >= H || ctx.st.grid[idx(gx, gy)] !== "~") continue;
        const [wx, wz] = toWorld(gx, gy);
        ma[m * 3] = wx + Math.sin(t * 0.05 + k) * 0.6; ma[m * 3 + 1] = WATER_Y + 0.25 + hash(k, 953) * 0.25; ma[m * 3 + 2] = wz + Math.cos(t * 0.04 + k) * 0.4;
        m++;
      }
      mist.geometry.setDrawRange(0, m);
      mist.geometry.attributes.position.needsUpdate = true;
    } else mist.geometry.setDrawRange(0, 0);
  }

  // A viaduct over a lot: what's low enough stays under the deck (a pitched roof in the way becomes
  // a flat one); anything taller keeps its storeys above and below, with a gap where the train runs through.
  const GAP_LOW = ELEV - 0.15; // just under the deck
  function underViaduct(specs, i) {
    if (!specs.length || !(bitsAt(ctx.st, i, 2) & HAS)) return specs;
    const gapHigh = ELEV + (stationAt(ctx.st, i % W, (i / W) | 0, 2) ? 0.62 : 0.42); // room for the train (and a platform roof)
    const out = [];
    const cap = (s, y) => out.push({ t: "flat", w: s.w, d: s.d, h: 0.03, y, dx: s.dx, dz: s.dz, rot: s.rot, color: s.color });
    for (const s of specs) {
      if (s.t === "tree") { if (s.s <= 0.9) out.push(s); continue; }
      const y0 = s.y ?? 0, y1 = y0 + s.h;
      if (y1 <= GAP_LOW || y0 >= gapHigh) { out.push(s); continue; }
      if (s.t !== "body") { if (y0 <= GAP_LOW) cap(s, y0); continue; } // a roof in the way: flat instead
      if (y0 < GAP_LOW) { out.push({ ...s, h: GAP_LOW - y0, floors: undefined }); cap(s, GAP_LOW); }
      if (y1 > gapHigh) {
        out.push({ ...s, y: gapHigh, h: y1 - gapHigh, style: s.style === "none" ? "none" : "apt", floors: undefined });
        // the walls either side of the passage hold the storeys up (outside the deck)
        for (const w of passageWalls(s, i)) out.push({ t: "body", style: "none", color: s.color, y: Math.max(y0, GAP_LOW), h: gapHigh - Math.max(y0, GAP_LOW), rot: 0, ...w });
      }
    }
    return out;
  }
  /** Wall slabs across a passage: the parts of a building's footprint beside the viaduct deck (straight decks only). */
  function passageWalls(s, i) {
    const m = bitsAt(ctx.st, i, 2) & 15;
    const ew = m === (E | WEST), ns = m === (N | S);
    if (!ew && !ns) return [];
    const quarter = Math.abs(Math.round(((s.rot ?? 0) / (Math.PI / 2))) % 2) === 1;
    const sx = quarter ? s.d : s.w, sz = quarter ? s.w : s.d; // footprint along x and z
    const cx = s.dx ?? 0, cz = s.dz ?? 0, DECK = 0.4;
    const out = [];
    // across the deck: z for an east-west deck, x for a north-south one
    const c = ew ? cz : cx, half = (ew ? sz : sx) / 2, along = ew ? sx : sz, mid = ew ? cx : cz;
    for (const sg of [-1, 1]) {
      const a = Math.max(DECK, sg > 0 ? c - half : -(c + half)), b = sg > 0 ? c + half : -(c - half);
      if (b - a < 0.03) continue;
      const centre = sg * (a + b) / 2, thick = b - a;
      out.push(ew ? { w: along, d: thick, dx: mid, dz: centre } : { w: thick, d: along, dx: centre, dz: mid });
    }
    return out;
  }
  function buildBuildings() {
    if (bldGroup) ctx.world.remove(bldGroup);
    bldGroup = new THREE.Group();
    buildingIndex.clear();
    const lists = { body: [], pitch: [], flat: [], trunk: [], crown: [], glass: [], frame: [], trim: [], gable: [] };
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const push = (kind, i, pos, rotY, scale, color) => lists[kind].push({ i, pos, rotY, scale, color });
    // the trim that makes a house read as one: a cornice where the wall meets the roof, a plinth at
    // its foot, a band over the ground floor, pilasters at the corners of the older houses, and a
    // ridge along a pitched roof. Light mouldings on painted and brick houses, dark on modern ones.
    const tc = new THREE.Color(), LIGHT = new THREE.Color("#f4efe4"), DARK = new THREE.Color("#34383b");
    const shade = (col, to, f) => "#" + tc.set(col ?? "#cccccc").lerp(to, f).getHexString();
    const trimsFor = (i, sp, p, rot) => {
      const st = sp.style;
      if (!["city", "old", "modern", "apt", "shop", "villa"].includes(st) || sp.h < 0.2) return;
      const cosR = Math.cos(rot), sinR = Math.sin(rot);
      const add = (lx, ly, lz, w, h, d, color) => push("trim", i, new THREE.Vector3(p.x + lx * cosR + lz * sinR, p.y + ly, p.z - lx * sinR + lz * cosR), rot, new THREE.Vector3(w, h, d), color);
      const sober = st === "modern" || st === "apt" || st === "shop";
      const T = sober ? shade(sp.color, DARK, 0.5) : shade(sp.color, LIGHT, 0.62);
      // the cornice, standing out all round
      const ch = st === "villa" ? 0.022 : st === "old" ? 0.032 : 0.038;
      add(0, sp.h - ch, 0, sp.w + 0.04, ch, sp.d + 0.04, T);
      if (st !== "villa" && !sober) add(0, sp.h - ch - 0.012, 0, sp.w + 0.018, 0.012, sp.d + 0.018, shade(sp.color, DARK, 0.25)); // its shadow line
      // the plinth: darker stone at the foot
      add(0, 0, 0, sp.w + 0.016, st === "villa" ? 0.025 : st === "old" || st === "city" ? 0.05 : 0.035, sp.d + 0.016, shade(sp.color, DARK, 0.4));
      // a band over the ground floor
      const g = st === "city" || st === "modern" ? 0.18 : st === "old" || st === "shop" ? 0.2 : st === "apt" ? 0.15 : 0;
      if (g && sp.h > g + 0.15) add(0, g - 0.006, 0, sp.w + 0.014, 0.014, sp.d + 0.014, T);
      // and on the older houses a band at every floor and pilasters at the corners
      if (st === "city" || st === "old") {
        const fh = st === "old" ? 0.22 : 0.24;
        for (let y = g + fh; y < sp.h - ch - 0.08; y += fh) add(0, y - 0.008, 0, sp.w + 0.016, 0.016, sp.d + 0.016, T);
        for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(cx * (sp.w / 2), 0.04, cz * (sp.d / 2), 0.034, sp.h - ch - 0.04, 0.034, T);
      }
    };
    const ridgeFor = (i, sp, p, rot, wall) => {
      // a pitched roof: a slim darker ridge along its top
      push("trim", i, new THREE.Vector3(p.x, p.y + sp.h - 0.008, p.z), rot, new THREE.Vector3(0.016, 0.011, sp.d + 0.006), shade(sp.color, DARK, 0.4));
      // and its gable ends are wall, in the wall's colour, not roof
      if (!wall) return;
      const cosR = Math.cos(rot), sinR = Math.sin(rot);
      for (const e of [-1, 1]) {
        const lz = e * (sp.d / 2 - 0.004);
        push("gable", i, new THREE.Vector3(p.x + lz * sinR, p.y, p.z + lz * cosR), rot, new THREE.Vector3(sp.w * 0.955, sp.h * 2 * 0.955, 0.012), wall);
      }
    };

    for (let i = 0; i < W * H; i++) {
      const specs = underViaduct(specsFor(i), i);
      if (!specs.length) continue;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      let wall = null; // the colour of the wall under the next roof
      for (const s of specs) {
        const rot = s.rot ?? 0;
        if (s.t === "body" && s.style !== "none") wall = s.color;
        const p = new THREE.Vector3(wx + (s.dx ?? 0), LAND_TOP + (s.y ?? 0), wz + (s.dz ?? 0));
        if (s.t === "body") {
          push("body", i, p, rot, new THREE.Vector3(s.w, s.h, s.d), s.color);
          if (s.style !== "none") { windowsFor(i, s, p, rot, lists); trimsFor(i, s, p, rot); }
        } else if (s.t === "flat") push("flat", i, p, rot, new THREE.Vector3(s.w, s.h, s.d), roofColor(s.color));
        else if (s.t === "pitch") { push("pitch", i, p, rot, new THREE.Vector3(s.w, s.h * 2, s.d), roofColor(s.color)); ridgeFor(i, s, p, rot, wall); }
        else if (s.t === "tree") {
          const tp = new THREE.Vector3(wx + s.dx, LAND_TOP + (s.y ?? 0), wz + s.dz);
          push("trunk", i, tp, 0, new THREE.Vector3(s.s, s.s, s.s), null);
          push("crown", i, tp, hash(i, 40) * 3, new THREE.Vector3(s.s, s.s * (0.9 + hash(i, 41) * 0.5), s.s), choose(CROWNS[season], hash(i + s.dx * 100, 42)));
        }
      }
    }

    const meshes = {
      body: new THREE.InstancedMesh(unitBox, ctx.plainMat("#ffffff"), Math.max(1, lists.body.length)),
      pitch: new THREE.InstancedMesh(prism, ctx.plainMat("#ffffff"), Math.max(1, lists.pitch.length)),
      flat: new THREE.InstancedMesh(unitBox, ctx.plainMat("#ffffff"), Math.max(1, lists.flat.length)),
      trunk: new THREE.InstancedMesh(trunkGeo, treeMats.trunk, Math.max(1, lists.trunk.length)),
      crown: new THREE.InstancedMesh(crownGeo, treeMats.crown, Math.max(1, lists.crown.length)),
      frame: new THREE.InstancedMesh(paneGeo, ctx.plainMat("#f7f4ec", { flatShading: false }), Math.max(1, lists.frame.length)),
      glass: new THREE.InstancedMesh(paneGeo.clone(), ctx.windowMat, Math.max(1, lists.glass.length)),
      trim: new THREE.InstancedMesh(unitBox, ctx.plainMat("#ffffff"), Math.max(1, lists.trim.length)),
      gable: new THREE.InstancedMesh(prism, ctx.plainMat("#ffffff"), Math.max(1, lists.gable.length)),
    };
    meshes.trunk.customDepthMaterial = meshes.crown.customDepthMaterial = treeMats.depth; // their shadows sway too
    {
      // per-window night behaviour: when it lights up, and in which warm colour
      const n = Math.max(1, lists.glass.length);
      const seeds = new Float32Array(n), warm = new Float32Array(n * 3), wc = new THREE.Color();
      lists.glass.forEach((it, k) => { seeds[k] = it.seed ?? 9; wc.set(it.warm ?? "#ffd98a").toArray(warm, k * 3); });
      meshes.glass.geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
      meshes.glass.geometry.setAttribute("aWarm", new THREE.InstancedBufferAttribute(warm, 3));
    }
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (const [kind, list] of Object.entries(lists)) {
      const mesh = meshes[kind];
      list.forEach((it, k) => {
        q.setFromAxisAngle(up, it.rotY);
        m.compose(it.pos, q, it.scale);
        mesh.setMatrixAt(k, m);
        if (it.color) mesh.setColorAt(k, c.set(it.color));
        if (kind !== "glass" && kind !== "frame") {
          if (!buildingIndex.has(it.i)) buildingIndex.set(it.i, []);
          buildingIndex.get(it.i).push({ mesh, k, pos: it.pos.clone(), q: q.clone(), scale: it.scale.clone() });
        }
      });
      mesh.count = list.length;
      const solid = kind !== "glass" && kind !== "frame";
      mesh.castShadow = solid && kind !== "trim" && kind !== "gable"; // (too fine to cast a shadow worth its cost)
      mesh.receiveShadow = solid;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      bldGroup.add(mesh);
    }
    ctx.world.add(bldGroup);
    ctx.afterBuildings?.(); // the street furniture stands against these walls
  }

  // Window panes (+ white frames) on the faces of a building body.
  function windowsFor(i, s, base, rot, lists) {
    const r = (k) => hash(i * 31 + Math.round((s.dx ?? 0) * 10) * 7 + ctx.st.variant[i], k);
    const x = i % W, y = (i / W) | 0;
    const style = s.style;
    const floorH = style === "tech" ? 0.2 : style === "old" ? 0.22 : style === "villa" ? 0.3 : style === "apt" ? 0.22 : 0.24;
    const floors = s.floors ?? Math.max(1, Math.floor((s.h - 0.06) / floorH));
    const ground = style === "city" || style === "modern" ? 0.18 : style === "old" ? 0.2 : style === "apt" ? 0.15 : 0.04;
    const faces = [
      { n: [0, 1], fw: s.w, depth: s.d, nb: y + 1 < H ? i + W : -1, ry: 0 },
      { n: [0, -1], fw: s.w, depth: s.d, nb: y > 0 ? i - W : -1, ry: Math.PI },
      { n: [1, 0], fw: s.d, depth: s.w, nb: x + 1 < W ? i + 1 : -1, ry: Math.PI / 2 },
      { n: [-1, 0], fw: s.d, depth: s.w, nb: x > 0 ? i - 1 : -1, ry: -Math.PI / 2 },
    ];
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    // seed: the window lights up at night once the share of lit windows passes it (9 = never)
    const place = (lx, ly, lz, ry, sx, sy, kind, color, seed = 9, warm = "#ffd98a") => {
      // rotate local offset around the body centre by rot
      const wx = lx * cosR + lz * sinR, wz = -lx * sinR + lz * cosR;
      lists[kind].push({ i, pos: new THREE.Vector3(base.x + wx, base.y + ly, base.z + wz), rotY: ry + rot, scale: new THREE.Vector3(sx, sy, 1), color, seed, warm });
    };
    faces.forEach((f, fi) => {
      // no windows on party walls: towards the other half of the lot, or towards a neighbouring building
      const dot = (s.dx ?? 0) * f.n[0] + (s.dz ?? 0) * f.n[1];
      if (s.full && dot < -0.01) return;
      if (s.full && f.nb >= 0 && hasBody(f.nb)) return;
      const streetFace = f.nb >= 0 && ctx.st.zone[f.nb] !== ZONE.LOT;
      const out = f.depth / 2 + 0.004;
      const [nx, nz] = f.n;
      const along = (a) => (nx === 0 ? [a, nx * out, nz * out] : [nx * out, a, nz * out]);
      if (style === "tech") {
        for (let fl = 0; fl < floors; fl++) {
          const yy = 0.1 + fl * floorH;
          const [lx, , lz] = nx === 0 ? [0, 0, nz * out] : [nx * out, 0, 0];
          place(lx, yy, lz, f.ry, f.fw * 0.9, 0.09, "glass", "#4a6c8a", r(fi * 50 + fl), "#cfe6ff");
        }
        return;
      }
      if (style === "shop") {
        const [lx, , lz] = nx === 0 ? [0, 0, nz * out] : [nx * out, 0, 0];
        for (let fl = 1; fl < floors; fl++) {
          const yy = 0.2 + (fl - 0.5) * 0.24;
          if (yy + 0.06 > s.h - 0.02) break;
          place(lx, yy, lz, f.ry, f.fw * 0.86, 0.1, "glass", "#5d7f9a", r(fi * 50 + fl) * 0.7, "#e8f1ff"); // offices light up early
        }
        if (streetFace) place(lx + nx * 0.001, 0.09, lz + nz * 0.001, f.ry, f.fw * 0.84, 0.13, "glass", "#9fb4c2", r(fi + 7) * 0.2, "#ffe6b0"); // the shop window
        return;
      }
      const ww = style === "modern" ? 0.13 : style === "old" ? 0.06 : style === "villa" ? 0.07 : 0.085;
      const wh = style === "modern" ? 0.12 : style === "villa" ? 0.08 : 0.12;
      const cols = style === "villa" ? 1 : Math.max(1, Math.round(f.fw / (style === "old" ? 0.17 : 0.245)));
      for (let fl = 0; fl < floors; fl++) {
        const yy = ground + floorH * (fl + 0.5);
        if (yy + wh / 2 > s.h - 0.04) break;
        for (let cI = 0; cI < cols; cI++) {
          const a = (cI - (cols - 1) / 2) * (f.fw / cols);
          const [lx, , lz] = along(a).length === 3 && nx === 0 ? [a, 0, nz * out] : [nx * out, 0, a];
          place(lx - nx * 0.001, yy, lz - nz * 0.001, f.ry, ww + 0.03, wh + 0.035, "frame", null);
          place(lx + nx * 0.001, yy, lz + nz * 0.001, f.ry, ww, wh, "glass", choose(GLASS, r(fi + fl + cI)), r(fi * 97 + fl * 13 + cI), choose(LIT, r(fl + cI)));
        }
      }
      // ground floor: shop windows and a door on the street side
      if ((style === "city" || style === "modern" || style === "old") && streetFace) {
        const [lx, , lz] = nx === 0 ? [0, 0, nz * out] : [nx * out, 0, 0];
        const door = (a) => (nx === 0 ? [a, nz * (out + 0.001)] : [nx * (out + 0.001), a]);
        const [dxl, dzl] = door(0);
        place(dxl, 0.075, dzl, f.ry, 0.08, 0.14, "glass", "#5a3b2a");
        if (style !== "old" && f.fw > 0.6) for (const a of [-0.28, 0.28]) {
          const [sx, sz] = door(a);
          // shop windows light up first in the evening
          place(sx, 0.08, sz, f.ry, 0.2, 0.11, "glass", r(fi + a * 10 + 3) < 0.4 ? "#c9b48a" : "#3b5266", r(fi + a * 10 + 3) * 0.25, choose(LIT, r(a + 5)));
        }
        void lx; void lz;
      } else if (style === "villa" && fi === 0) {
        place(0, 0.075, out + 0.001, 0, 0.07, 0.14, "glass", "#f4f1ea");
      }
    });
  }

  /**
   * The facade a lot shows towards one of its sides (N, E, S or W): how far it stands from the
   * lot's middle and how tall it is, or null if nothing stands near that edge. Span wires over
   * street track hang from it.
   */
  function facadeAt(i, side) {
    if (i < 0 || i >= W * H || ctx.st.zone[i] !== ZONE.LOT) return null;
    let best = null;
    const ns = side === "N" || side === "S", sg = side === "N" || side === "W" ? -1 : 1;
    for (const b of specsFor(i)) {
      if (b.t !== "body" || (b.y ?? 0) > 0.05 || b.rot) continue;
      const reach = (ns ? b.d / 2 + sg * (b.dz ?? 0) : b.w / 2 + sg * (b.dx ?? 0)), top = (b.y ?? 0) + b.h;
      if (reach > 0.38 && (!best || reach > best.reach)) best = { reach, top };
    }
    return best;
  }

  /** The signs up on a lot's roof (thin boards on top of the building), for the night lights. */
  function roofSignsAt(i) {
    if (i < 0 || i >= W * H || ctx.st.zone[i] !== ZONE.LOT) return [];
    return specsFor(i).filter((b) => b.t === "body" && b.style === "none" && b.h === 0.09 && (b.y ?? 0) > 0.15 && Math.min(b.w, b.d) <= 0.05);
  }

  return {
    get bldGroup() { return bldGroup; },
    squares,
    facadeAt,
    roofSignsAt,
    buildingIndex,
    pops,
    DAYLIGHT,
    daylightNow,
    setSeason,
    buildGrass,
    setNature,
    skyU,
    SKY_TOP,
    SKY_HZ,
    hzTmp,
    updateAir,
    buildBuildings,
    get season() { return season; }, set season(v) { season = v; },
  };
}
