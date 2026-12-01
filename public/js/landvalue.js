// What land is worth, and the noise and air along the streets and tracks (the U views, and how
// the city grows round them). Split out of world.js; world.js re-exports all of it.
import { DISTRICTS, H, LANDMARKS, W, ZONE } from "./map.js";
import { depotAt } from "./timetables.js";
import { rebuildWorks } from "./disruptions.js";
import { recomputeLines } from "./lines.js";
import { E, HAS, N, PRICES, ROAD_TYPES, S, TUNNEL, WEST, catchmentTiles, clearLot, closedReason, emit, hasSurfaceTrack, idx, inBounds, isOpenTile, isWater, lotAppeal, runningLines, stationAt, stationById, tileJobs, tileRes, traffic, landmarkName } from "./world.js";

// ---------------------------------------------------------------- land value, noise and air
// Each lot has a value: what its district is worth, more within a few tiles of a running stop,
// more along a boulevard or promenade, less beside a highway or a busy road. Noise and bad air
// come from the traffic in the streets round a lot (a highway worst), a little from street track
// and railway. Dear lots, as they're rebuilt, turn into shops and offices: people get priced out.
const KIND_VALUE = { old: 1.4, city: 1.2, modern: 1.15, villa: 1.3, tech: 1, suburb: 0.8, park: 1 };
const valueCache = new WeakMap();
export function cityMaps(st) {
  const key = `${st.levelVer ?? 0}|${st.roadCount ?? 0}|${st.lines.length}|${st.vehicles.length}|${traffic.get(st)?.at ?? 0}`;
  const c = valueCache.get(st);
  if (c && c.key === key) return c;
  const value = new Float32Array(W * H), noise = new Float32Array(W * H), air = new Float32Array(W * H);
  const t = traffic.get(st);
  const served = new Uint8Array(W * H);
  for (const l of runningLines(st)) for (const id of l.stations) { const q = stationById(st, id); if (!q) continue; for (const i of catchmentTiles(q.x, q.y, 3)) served[i] = 1; }
  for (let i = 0; i < W * H; i++) {
    const d = DISTRICTS[st.grid[i]];
    if (!d || st.grid[i] === "~") continue;
    const x = i % W, y = (i / W) | 0;
    let n = 0, a = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = idx(xx, yy), near = dx || dy ? 0.6 : 1;
      if (st.zone[j] === ZONE.STREET && t) { const f = Math.min(1, (t.flow[j] ?? 0) / 4000) * (st.roadType?.[j] === 3 ? 1.6 : 1); n += f * near; a += f * near; }
      if (st.track[j] & HAS && !(st.track[j] & TUNNEL)) n += (st.zone[j] === ZONE.STREET ? 0.08 : 0.15) * near;
    }
    noise[i] = Math.min(1, n / 2.2);
    air[i] = Math.min(1, a / 2.4);
    value[i] = KIND_VALUE[d.kind] * (served[i] ? 1.3 : 1) * (1 + 0.25 * (lotAppeal(st, i) - 1)) * (1 - 0.35 * noise[i]);
  }
  const out = { key, value, noise, air };
  valueCache.set(st, out);
  return out;
}
export const landValue = (st, i) => cityMaps(st).value[i];
const hwCache = new WeakMap();
/** Each district's highway tiles, as a share of 10 (a highway makes driving there easy). */
export function highwayPull(st) {
  const c = hwCache.get(st);
  if (c && c.k === st.roadCount) return c.m;
  const m = {};
  if (st.roadType) for (let i = 0; i < W * H; i++) if (st.roadType[i] === 3 && st.zone[i] === ZONE.STREET) m[st.grid[i]] = (m[st.grid[i]] ?? 0) + 1;
  for (const k in m) m[k] = Math.min(1, m[k] / 10);
  hwCache.set(st, { k: st.roadCount, m });
  return m;
}
const oppBit = (b) => ({ [N]: S, [S]: N, [E]: WEST, [WEST]: E })[b]; // (a function: world.js's bits aren't set yet while this file loads)
const bitOf = (dx, dy) => (dx > 0 ? E : dx < 0 ? WEST : dy > 0 ? S : N);
/** May a car on (or into) tile i move by (dx, dy)? Not against a one-way street. */
export function oneWayOk(st, i, dx, dy) {
  if (st.roadType?.[i] !== 1) return true;
  return st.roadDir[i] !== oppBit(bitOf(dx, dy));
}
export function planRoad(st, tiles, type = "street") {
  const t = Math.max(0, ROAD_TYPES.findIndex((q) => q.id === type)), T = ROAD_TYPES[t];
  let cost = 0, bridges = 0, fresh = 0, demolish = 0, homes = 0, jobs = 0, converted = 0;
  for (const [k, [x, y]] of tiles.entries()) {
    if (!inBounds(x, y)) return { ok: false, cost, reason: "That's off the edge of the map." };
    const i = idx(x, y);
    if (t === 3) {
      if (stationAt(st, x, y)) return { ok: false, cost, reason: "There's a stop or station on that street: a highway can't have one." };
      if (hasSurfaceTrack(st, i)) return { ok: false, cost, reason: "There's track in that street: a highway can't carry it. Sink the track into a tunnel or lift it onto a viaduct first." };
    }
    if (st.zone[i] === ZONE.STREET) {
      if (!isOpenTile(st, i)) return { ok: false, cost, reason: closedReason(st, i) };
      const dir = t === 1 ? roadDirAt(tiles, k) : 0;
      if ((st.roadType?.[i] ?? 0) === t && (st.roadDir?.[i] ?? 0) === dir) continue;
      cost += isWater(st, i) ? Math.round(T.convert * 1.5) : T.convert;
      converted++;
      continue;
    }
    if (!isOpenTile(st, i)) return { ok: false, cost, reason: closedReason(st, i) };
    if (st.landmark[i] >= 0) return { ok: false, cost, reason: `Can't build a road through ${landmarkName(st, i).toLowerCase()}.` };
    if (st.depots?.some((d) => d.bus && d.x === i % W && d.y === Math.floor(i / W))) return { ok: false, cost, reason: "That's a bus garage: go round it (or bulldoze it first)." };
    if (st.places?.some((q) => q.i === i)) return { ok: false, cost, reason: "That's a council project." };
    if (stationAt(st, x, y) || depotAt(st, x, y)) return { ok: false, cost, reason: "There's a station there." };
    fresh++;
    if (isWater(st, i)) { cost += Math.round(PRICES.roadBridge * T.cost / ROAD_TYPES[0].cost); bridges++; }
    else {
      cost += T.cost;
      if (st.level[i] && DISTRICTS[st.grid[i]]?.kind !== "park") { cost += PRICES.demolish; demolish++; homes += tileRes(st, i); jobs += tileJobs(st, i); }
    }
  }
  homes = Math.round(homes); jobs = Math.round(jobs);
  if (cost > st.money) return { ok: false, cost, bridges, fresh, demolish, homes, jobs, converted, reason: "Not enough money." };
  return { ok: true, cost, bridges, fresh, demolish, homes, jobs, converted, reason: null };
}
/** A one-way street drawn from tiles[0] to the end: the way it goes at tile k. */
function roadDirAt(tiles, k) {
  const a = tiles[Math.max(0, k === tiles.length - 1 ? k - 1 : k)], b = tiles[Math.min(tiles.length - 1, k === tiles.length - 1 ? k : k + 1)];
  if (!a || !b || (a[0] === b[0] && a[1] === b[1])) return E;
  return bitOf(b[0] - a[0], b[1] - a[1]);
}
export function buildRoad(st, tiles, type = "street") {
  const plan = planRoad(st, tiles, type);
  if (!plan.ok) return plan;
  const t = Math.max(0, ROAD_TYPES.findIndex((q) => q.id === type));
  st.road ??= new Uint8Array(W * H);
  st.roadType ??= new Uint8Array(W * H);
  st.roadDir ??= new Uint8Array(W * H);
  const conv = [], fresh = new Set(tiles.map(([x, y]) => idx(x, y)).filter((i) => st.zone[i] !== ZONE.STREET));
  for (const [k, [x, y]] of tiles.entries()) {
    const i = idx(x, y);
    if (st.zone[i] !== ZONE.STREET) {
      if (st.level[i]) clearLot(st, i);
      st.zone[i] = ZONE.STREET;
      st.road[i] = 1;
    }
    conv[k] = st.zone[i] === ZONE.STREET && st.roadType[i] !== t && !fresh.has(i);
    if (st.roadType[i] === 3 && t !== 3) { st.history ??= {}; st.history.highwayGone = (st.history.highwayGone ?? 0) + 1; } // a highway torn down
    st.roadType[i] = t;
    st.roadDir[i] = t === 1 ? roadDirAt(tiles, k) : 0;
    if (t === 3 && st.streetRule) st.streetRule[i] = 0; // a highway has no bus lanes or strollers
  }
  st.roadCount = (st.roadCount ?? 0) + 1;
  rebuildWorks(st, tiles.filter(([x, y], k) => conv[k]));
  st.money -= plan.cost;
  st.spent += plan.cost;
  emit(st, { type: "build", cost: plan.cost, tiles: tiles.length, mode: "road" });
  recomputeLines(st);
  return plan;
}
