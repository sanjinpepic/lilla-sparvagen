// Traffic control at street junctions: traffic lights (with tram priority), roundabouts and signs,
// and the lights the city puts up by itself. Split out of world.js; world.js re-exports all of it.
import { DISTRICTS, H, W } from "./map.js";
import { HAS, STREET_CAP, UNDER, bitsAt, buyVehicle, canPlacePier, closedReason, createLine, drivable, emit, idx, inBounds, lineById, isOpenTile, placePier, stationAt, waterBfs } from "./world.js";

// ---------------------------------------------------------------- traffic control: lights, roundabouts and signs
// Junctions can get traffic lights (cars take turns), lights with transit priority (your trams and
// buses always get green there) or a roundabout (no lights, more cars get through). Over tram
// track it's a tram roundabout: trams cross straight through the middle with priority, and red
// lights at every entry hold the cars while one crosses. Streets can get signs: a 30 zone (cars slow down and go round, more people cycle) or
// "no through traffic" (only cars going there come in).
export const TRAFFIC_CONTROLS = {
  lights: { name: "Traffic lights", cost: 2000 },
  priority: { name: "Lights with transit priority", cost: 3500 },
  roundabout: { name: "Roundabout", cost: 4000 },
  zone30: { name: "30 zone", cost: 40, sign: 1 },
  nothrough: { name: "No through traffic", cost: 60, sign: 2 },
  nosign: { name: "No sign", cost: 0, sign: 0 },
};
export const SIGN_COST = [0, 2, 12]; // extra route cost per tile (in half-tile steps): none, 30 zone, no through traffic
/** A street tile where streets meet from both directions. */
export function isStreetJunction(st, i) {
  if (!drivable(st, i)) return false;
  const x = i % W, y = (i / W) | 0;
  const ok = (nx, ny) => inBounds(nx, ny) && drivable(st, idx(nx, ny));
  return (ok(x - 1, y) || ok(x + 1, y)) && (ok(x, y - 1) || ok(x, y + 1)) && (ok(x - 1, y) + ok(x + 1, y) + ok(x, y - 1) + ok(x, y + 1)) >= 3;
}
export function planJunction(st, x, y, kind) {
  const c = TRAFFIC_CONTROLS[kind];
  if (!c || c.sign != null) return { ok: false, reason: "That's not for junctions." };
  if (!inBounds(x, y)) return { ok: false, reason: "That's off the map." };
  const i = idx(x, y);
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  if (!isStreetJunction(st, i)) return { ok: false, reason: "Put it where three or four streets meet." };
  if (st.junctionCtl?.[i] === kind) return { ok: true, cost: 0, remove: true, refund: Math.round(c.cost / 2) };
  if (kind === "lights" && st.autoCtl?.[i]) return { ok: false, reason: "The city has lights here already. Upgrade them to transit priority, or put in a roundabout." };
  if (stationAt(st, x, y)) return { ok: false, reason: "There's a stop here." };
  if (c.cost > st.money) return { ok: false, reason: "Not enough money.", cost: c.cost };
  return { ok: true, cost: c.cost, remove: false };
}
/** Put lights or a roundabout on a junction (or take away the same kind again, for half back). */
export function setJunction(st, x, y, kind) {
  const plan = planJunction(st, x, y, kind);
  if (!plan.ok) return plan;
  const i = idx(x, y);
  st.junctionCtl ??= {};
  if (plan.remove) { delete st.junctionCtl[i]; st.money += plan.refund; }
  else { st.junctionCtl[i] = kind; st.money -= plan.cost; st.spent += plan.cost; if (st.autoCtl) delete st.autoCtl[i]; }
  st.roadCount = (st.roadCount ?? 0) + 1; // the traffic finds new ways
  emit(st, { type: "build", cost: plan.cost, tiles: 1, mode: "traffic" });
  return plan;
}
export function planSign(st, tiles, kind) {
  const c = TRAFFIC_CONTROLS[kind];
  if (!c || c.sign == null) return { ok: false, reason: "That's not a sign." };
  let cost = 0, n = 0, streets = 0;
  for (const [x, y] of tiles) {
    if (!inBounds(x, y)) continue;
    const i = idx(x, y);
    if (!drivable(st, i) || !isOpenTile(st, i)) continue;
    streets++;
    if ((st.streetSign?.[i] ?? 0) === c.sign) continue;
    n++;
    cost += c.cost;
  }
  if (!streets) return { ok: false, cost: 0, n: 0, reason: "Signs go on streets." };
  if (!n) return { ok: false, cost: 0, n: 0, reason: c.sign ? `Already a ${c.name.toLowerCase()}.` : "No signs there." };
  if (cost > st.money) return { ok: false, cost, n, reason: "Not enough money." };
  return { ok: true, cost, n, reason: null };
}
export function setSign(st, tiles, kind) {
  const plan = planSign(st, tiles, kind);
  if (!plan.ok) return plan;
  st.streetSign ??= new Uint8Array(W * H);
  for (const [x, y] of tiles) {
    if (!inBounds(x, y)) continue;
    const i = idx(x, y);
    if (drivable(st, i) && isOpenTile(st, i)) st.streetSign[i] = TRAFFIC_CONTROLS[kind].sign;
  }
  st.money -= plan.cost;
  st.spent += plan.cost;
  st.roadCount = (st.roadCount ?? 0) + 1;
  emit(st, { type: "build", cost: plan.cost, tiles: plan.n, mode: "sign" });
  return plan;
}
/**
 * Which way the lights at junction tile i are green right now: "h" (east-west), "v" (north-south)
 * or null (all red, the short gap between). With transit priority the renderer turns it green
 * early for a tram or bus coming; this is the plain cycle.
 */
export const SIGNAL_CYCLE = 9; // seconds for a full round of the lights
export function signalPhase(st, i) {
  const t = (st.t + (i % 7) * 1.3) % SIGNAL_CYCLE, half = SIGNAL_CYCLE / 2;
  if (t < half - 0.6) return "h";
  if (t < half) return null;
  if (t < SIGNAL_CYCLE - 0.6) return "v";
  return null;
}

/**
 * A Stockholm career starts with an old steam ferry across the water between two of the starting
 * districts: the shortest good crossing between piers on either shore. Free, and it runs itself.
 */
export function oldFerryRoute(st, a = "N", b = "S") {
  const money = st.money;
  st.money = 1e9; // the council built it long ago
  const spots = (d) => { const out = []; for (let i = 0; i < W * H; i++) if (st.grid[i] === d && isOpenTile(st, i)) { const c = canPlacePier(st, i % W, (i / W) | 0); if (c.ok) out.push({ x: i % W, y: (i / W) | 0, berth: c.berth }); } return out; };
  const A = spots(a), B = spots(b);
  let best = null;
  for (const p of A) for (const q of B) {
    const d = Math.abs((p.berth % W) - (q.berth % W)) + Math.abs(((p.berth / W) | 0) - ((q.berth / W) | 0));
    if (d < 4 || d > 14 || (best && d >= best.d)) continue;
    const path = waterBfs(st, p, q);
    if (path && path.length <= d + 4) best = { p, q, d };
  }
  let line = null;
  if (best) {
    const pa = placePier(st, best.p.x, best.p.y), pb = placePier(st, best.q.x, best.q.y);
    if (pa.ok && pb.ok) {
      const r = createLine(st, [pa.station.id, pb.station.id]);
      // it keeps the Djurgården ferry's own route number, so your first line is line 1
      if (r.ok) { line = r.line; line.name = "Strömmen ferry"; line.heritage = true; line.number = 82; buyVehicle(st, line.id, "ferry_steam"); }
    }
  }
  st.money = money;
  st.spent = 0;
  st.events = [];
  return line;
}

// ---------------------------------------------------------------- the city's own traffic lights
// From 1950 the city puts up lights at its busiest junctions, more of them each era. They count in
// the traffic model like yours, and they stay put once up. You can upgrade one (transit priority)
// or swap it for a roundabout, but not take it down.
const AUTO_LIGHTS = [0, 0, 6, 14, 24]; // the most the city puts up, by era
const URBAN = new Set(["city", "old", "modern"]);
/** Lights or a roundabout at street tile i: yours first, else the city's. */
export function ctlAt(st, i) { return st.junctionCtl?.[i] ?? st.autoCtl?.[i]; }
/** Put up the city's lights where junctions are busy. True if any went up. */
export function updateAutoLights(st, flow) {
  const era = st.mode === "career" ? st.era ?? 1 : st.look ?? 4;
  st.autoCtl ??= {};
  for (const k of Object.keys(st.autoCtl)) if (!isStreetJunction(st, Number(k)) || st.junctionCtl?.[k]) delete st.autoCtl[k];
  const room = (AUTO_LIGHTS[era] ?? 24) - Object.keys(st.autoCtl).length;
  if (room <= 0 || st.mode === "challenge") return false;
  const cands = [];
  for (let i = 0; i < W * H; i++) {
    if (flow[i] < STREET_CAP * 0.42 || st.junctionCtl?.[i] || st.autoCtl[i]) continue;
    if (!URBAN.has(DISTRICTS[st.grid[i]]?.kind) || !isOpenTile(st, i) || !isStreetJunction(st, i)) continue;
    cands.push([i, flow[i]]);
  }
  cands.sort((a, b) => b[1] - a[1]);
  for (const [i] of cands.slice(0, room)) st.autoCtl[i] = "lights";
  return cands.length > 0 && room > 0;
}

// ---------------------------------------------------------------- signals at metro junctions
// Down in the tunnels there are no cars and no lights, only signals. Where tunnels meet (three or
// four ways) you can give one line right of way: the others wait for it, as they give way to a
// priority line anywhere (never for long, so nobody is starved). Set from the Underground view.
export const SIGNAL_COST = 1500;
const bitCount = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
/** Is (x, y) a tunnel junction: tunnels meeting three or four ways? */
export function isTunnelJunction(st, x, y) {
  return inBounds(x, y) && bitCount(bitsAt(st, idx(x, y), UNDER) & 15) >= 3 && !!(bitsAt(st, idx(x, y), UNDER) & HAS);
}
/** The lines that run through tunnel junction (x, y), in line order. */
export function linesThroughJunction(st, x, y) {
  return st.lines.filter((l) => !l.freight && l.path?.some(([px, py, pl = 0]) => px === x && py === y && pl === -1)).sort((a, b) => a.number - b.number);
}
/** The line with right of way at tunnel junction (x, y), if any. */
export function junctionPrioAt(st, x, y) {
  const id = st.junctionPrio?.[idx(x, y)];
  return id != null ? lineById(st, id) ?? null : null;
}
/** What clicking the junction would do: give the next line through it right of way (or nobody). */
export function planJunctionPrio(st, x, y) {
  if (!isTunnelJunction(st, x, y)) return { ok: false, reason: "Signals go where tunnels meet: three or four ways." };
  const lines = linesThroughJunction(st, x, y);
  if (lines.length < 2) return { ok: false, reason: lines.length ? `Only line ${lines[0].number} runs through here: nobody to give way to it.` : "No lines run through here yet." };
  const now = junctionPrioAt(st, x, y);
  const k = now ? lines.findIndex((l) => l.id === now.id) : -1;
  const next = k + 1 < lines.length ? lines[k + 1] : null;
  const cost = now || !next ? 0 : SIGNAL_COST;
  if (cost > st.money) return { ok: false, reason: "Not enough money.", cost };
  return { ok: true, cost, line: next, was: now };
}
/** Give the next line through tunnel junction (x, y) right of way; after the last, nobody. */
export function setJunctionPrio(st, x, y) {
  const plan = planJunctionPrio(st, x, y);
  if (!plan.ok) return plan;
  st.junctionPrio ??= {};
  if (plan.line) st.junctionPrio[idx(x, y)] = plan.line.id;
  else delete st.junctionPrio[idx(x, y)];
  if (plan.cost) { st.money -= plan.cost; st.spent += plan.cost; emit(st, { type: "build", cost: plan.cost, tiles: 1, mode: "signal" }); }
  return plan;
}
