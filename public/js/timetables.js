// Timetables (a vehicle every N minutes, fleet sizing, rush-hour intervals) and depots. Split out
// of world.js; world.js re-exports all of it.
import { CITY, H, W, ZONE } from "./map.js";
import { vehicleLock } from "./council.js";
import { buyVehicle, nextNodes, sellVehicle } from "./lines.js";
import { DAY, MINUTE, E, HAS, HEIGHT, N, PRICES, S, TUNNEL, VEHICLES, WEST, clearLot, busDrives, closedReason, drivable, emit, headOf, idx, inBounds, isOpenTile, isTunnel, isWater, lineById, stationAt, stationLevel, timeOf } from "./world.js";

// ---------------------------------------------------------------- timetables
// A line can run "a vehicle every N minutes": vehicles wait at the ends of the line so they
// leave at even gaps instead of bunching up. Fleet sizing tells you how many vehicles that takes.
export const HEADWAYS = [20, 30, 45, 60, 90, 120]; // game minutes: a game day lasts 4 real minutes
export const RUSH_HEADWAYS = [10, 15, 20, 30, 45, 60]; // a line can run more often in the rush hours
/** Weekday rush hours, 07–09 and 16–18:30. */
export const inRush = (st) => { const c = timeOf(st); return !c.weekend && ((c.hour >= 7 && c.hour < 9) || (c.hour >= 16 && c.hour < 18.5)); };
/** The gap between departures right now: the rush timetable in the rush, else the everyday one. */
export const headwayNow = (st, line) => (line.rushHeadway && inRush(st) ? line.rushHeadway : line.headway);

/** At the ends of a timetabled line, wait for the next departure slot. */
export function holdForTimetable(st, v, line, k) {
  if (!headwayNow(st, line)) { v.held = false; return; }
  const last = line.stops.length - 1;
  const end = line.loop ? k === last : k === 0 || k === last;
  if (!end) return;
  const key = line.loop ? "loop" : k === 0 ? "a" : "b";
  line.departs ??= {};
  const gap = headwayNow(st, line) * MINUTE;
  const earliest = (line.departs[key] ?? -Infinity) + gap;
  const leave = Math.max(st.t + v.dwell, earliest);
  v.held = leave - st.t > v.dwell + 0.05;
  v.dwell = leave - st.t;
  line.departs[key] = leave;
}

/** Rough time (real seconds) for one vehicle of this type to go round the whole line and back. */
export function roundTrip(st, line, type = null) {
  if (!line?.path) return 0;
  const t = type ?? mainType(st, line);
  const spec = VEHICLES[t] ?? VEHICLES.tram;
  const dist = line.loop ? line.length : line.length * 2;
  const stops = line.loop ? line.stations.length : Math.max(1, line.stations.length * 2 - 2);
  const dwell = line.stations.reduce((a, id) => a + stationLevel(headOf(st, id)).dwell, 0) / Math.max(1, line.stations.length);
  return dist / (spec.speed * 0.72) + stops * (dwell + 0.6);
}
/** The vehicle type a line mostly runs (or the best one you can buy for it). */
export function mainType(st, line) {
  const count = {};
  for (const v of st.vehicles) if (v.line === line.id) count[v.type] = (count[v.type] ?? 0) + 1;
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  if (top) return top[0];
  // nothing running yet: the city's own everyday vehicle for this kind of line
  const picks = line.ferry
    ? (CITY.id === "goteborg" ? ["ferry_alvsnabben", "ferry_waxholm", "ferry_steam"] : ["ferry_waxholm", "ferry_steam"])
    : line.bus
    ? { stockholm: ["bus_volvo", "bus_vabis"], goteborg: ["bus_gbg_gs", "bus_vabis"], malmo: ["bus_mlm_ml", "bus_vabis"] }[CITY.id] ?? ["bus_volvo", "bus_vabis"]
    : { goteborg: ["gbg_m33", "gbg_m31", "gbg_m29", "gbg_m25", "gbg_m21", "lis_28"], malmo: ["mlm_mustang", "sthlm_classic", "lis_28"] }[CITY.id] ?? ["tram", "sthlm_classic", "lis_28"];
  return picks.find((t) => !vehicleLock(st, t)) ?? picks[picks.length - 1];
}
/** How many vehicles the timetable needs. */
export function fleetNeeded(st, line) {
  if (!line?.headway || !line.path) return null;
  // enough for the busier of the two timetables (the extra vehicles rest at the ends outside the rush)
  const h = Math.min(line.headway, line.rushHeadway ?? Infinity);
  return Math.max(1, Math.ceil(roundTrip(st, line) / (h * MINUTE)));
}
/** Minutes between vehicles with the fleet you have now (no timetable). */
export function natural(st, line) {
  const n = st.vehicles.filter((v) => v.line === line.id).length;
  if (!n || !line.path) return null;
  return roundTrip(st, line) / n / MINUTE;
}
export function setHeadway(st, lineId, minutes) {
  const l = lineById(st, lineId);
  if (!l) return { ok: false };
  l.headway = minutes || null;
  if (!l.headway || (l.rushHeadway && l.rushHeadway >= l.headway)) l.rushHeadway = null; // a rush timetable only ever runs more often
  l.departs = {};
  return { ok: true, needed: fleetNeeded(st, l) };
}
/** Run line `lineId` more often in the rush hours: every `minutes` (0 for the same as all day). */
export function setRushHeadway(st, lineId, minutes) {
  const l = lineById(st, lineId);
  if (!l) return { ok: false };
  if (minutes && !l.headway) return { ok: false, reason: "Set the everyday timetable first." };
  if (minutes && minutes >= l.headway) return { ok: false, reason: "The rush timetable has to run more often than the everyday one." };
  l.rushHeadway = minutes || null;
  l.departs = {};
  return { ok: true, needed: fleetNeeded(st, l) };
}
/** Buy or sell vehicles so the line has exactly what its timetable needs. */
export function matchFleet(st, lineId) {
  const l = lineById(st, lineId);
  const need = fleetNeeded(st, l);
  if (need == null) return { ok: false, reason: "Set a timetable first." };
  const type = mainType(st, l);
  let bought = 0, sold = 0, reason = null;
  while (st.vehicles.filter((v) => v.line === l.id).length < need) {
    const r = buyVehicle(st, l.id, type);
    if (!r.ok) { reason = r.reason; break; }
    bought++;
  }
  while (st.vehicles.filter((v) => v.line === l.id).length > need) {
    const vs = st.vehicles.filter((v) => v.line === l.id);
    sellVehicle(st, (vs.find((v) => v.depot) ?? vs[vs.length - 1]).id);
    sold++;
  }
  return { ok: !reason, bought, sold, reason, need };
}

// ---------------------------------------------------------------- depots
export const DEPOT_CAP = 8; // vehicles one depot can service in a night
export const depotAt = (st, x, y) => st.depots?.find((d) => d.x === x && d.y === y) ?? null;

/** A bus garage goes on a lot beside a street buses can drive. The street tile it opens onto. */
export function garageStreet(st, x, y) {
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const nx = x + dx, ny = y + dy;
    if (inBounds(nx, ny) && drivable(st, idx(nx, ny)) && !(st.track[idx(nx, ny)] & TUNNEL)) return idx(nx, ny);
  }
  return null;
}
export const GARAGE_COST = 6000;
function canPlaceGarage(st, x, y) {
  const i = idx(x, y);
  if (st.zone[i] !== ZONE.LOT || st.landmark[i] >= 0) return { ok: false, reason: "Bus garages go on a lot beside a street (or put a tram depot on track)." };
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  if (depotAt(st, x, y)) return { ok: false, reason: "There's already a depot here." };
  const street = garageStreet(st, x, y);
  if (street == null) return { ok: false, reason: "A bus garage needs a street beside it for the buses to drive out onto." };
  const demolish = st.level[i] > 0;
  const cost = GARAGE_COST + (demolish ? PRICES.demolish : 0);
  if (cost > st.money) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost, garage: true, street, demolish };
}
export function canPlaceDepot(st, x, y) {
  if (!inBounds(x, y)) return { ok: false, reason: "That's off the map." };
  const i = idx(x, y);
  if (!(st.track[i] & HAS)) return canPlaceGarage(st, x, y); // no track here: a bus garage, if it's a lot by a street
  if (isWater(st, i)) return { ok: false, reason: "Depots need solid ground, not water." };
  const under = isTunnel(st, i); // in a tunnel: an underground depot, a siding hall for the metro
  if (stationAt(st, x, y)) return { ok: false, reason: "There's a station here." };
  if (depotAt(st, x, y)) return { ok: false, reason: "There's already a depot here." };
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  const m = st.track[i] & 15;
  const conns = [N, E, S, WEST].filter((b) => m & b).length;
  const straight = m === (N | S) || m === (E | WEST);
  if (conns > 2 || (conns === 2 && !straight)) return { ok: false, reason: "Depots need straight track or the end of a siding." };
  if (PRICES.depot > st.money) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: PRICES.depot, dir: m & (N | S) ? "v" : "h", ...(under ? { under: true } : {}) };
}
export function placeDepot(st, x, y) {
  const c = canPlaceDepot(st, x, y);
  if (!c.ok) return c;
  st.depots ??= [];
  const d = { id: st.nextId++, x, y, ...(c.garage ? { bus: true } : {}), ...(c.under ? { under: true } : {}) };
  if (c.demolish) clearLot(st, idx(x, y));
  st.depots.push(d);
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "depot", x, y });
  return { ok: true, depot: d };
}
/** Where a depot's track starts: on the street, or down on the tunnel level. */
const depotNode = (d) => idx(d.x, d.y) + (d.under ? W * H * HEIGHT.indexOf(-1) : 0);
/** Depots a line can reach along the track. Remembered until the track, the depots or the line
 * change (the panels ask for every line each time they're drawn). */
const reachCache = new WeakMap(); // st -> { key, by: Map(line id -> depots) }
function networkKey(st) {
  let h = 0;
  for (let i = 0; i < st.track.length; i++) if (st.track[i]) h = (h * 31 + st.track[i] * (i + 1)) >>> 0;
  if (st.deep) for (let i = 0; i < st.deep.length; i++) if (st.deep[i]) h = (h * 37 + st.deep[i] * (i + 7)) >>> 0;
  if (st.high) for (let i = 0; i < st.high.length; i++) if (st.high[i]) h = (h * 41 + st.high[i] * (i + 3)) >>> 0;
  if (st.zone) for (let i = 0; i < st.zone.length; i++) h = (h * 3 + st.zone[i]) >>> 0; // streets, for buses
  return `${h}|${(st.depots ?? []).map((d) => `${d.id}:${d.x},${d.y}`).join(";")}`;
}
export function depotsFor(st, line) {
  if (!st.depots?.length || !line?.path) return [];
  let c = reachCache.get(st);
  // the full key only when the clock moved or something happened since (one scan per panel draw, not per line)
  const quick = `${st.t}|${st.evN ?? 0}`;
  const key = c?.quick === quick ? c.key : networkKey(st);
  if (c?.key !== key) { c = { key, by: new Map() }; reachCache.set(st, c); }
  c.quick = quick;
  const lk = `${line.id}|${line.bus ? 1 : 0}|${line.path.map((p) => p.join(",")).join(";")}`;
  if (!c.by.has(lk)) c.by.set(lk, reachableDepots(st, line));
  return c.by.get(lk);
}
function reachableDepots(st, line) {
  // buses use any depot they can drive to: a bus garage, or a tram depot by (or on) a street
  if (line.bus) return st.depots.filter((d) => !d.under && garageRoute(st, d, line));
  const onLine = new Set(line.path.map(([x, y]) => idx(x, y)));
  return st.depots.filter((d) => {
    if (d.bus) return false; // a bus garage has no track
    // flood along connected track from the depot until we touch the line
    const seen = new Uint8Array(3 * W * H);
    const q = [depotNode(d)];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (onLine.has(c % (W * H))) return true;
      for (const n of nextNodes(st, c)) if (!seen[n]) { seen[n] = 1; q.push(n); }
    }
    return false;
  });
}

// ---------------------------------------------------------------- the depot rule
// In a new game (career, free build, city of the day) every line except ferries needs a depot it
// can reach: trams, metros and trains one on its track, buses a garage or a tram depot they can drive to. New vehicles
// roll out of it and drive to the nearest stop of their line before they go into service.
// Older saves and the challenges keep the old way: vehicles appear at a stop.
export const depotRuleOn = (st, line) => !!st.depotRule && !line.ferry && !line.intercity && !line.freight;
const WH_ = () => W * H;
/** The way from a rail depot along the track to the nearest stop of the line: { path, join } or null. */
function depotRailRoute(st, d, line) {
  const WH = WH_();
  const stopNodes = new Map();
  for (const k of line.stops) {
    const p = line.path[k];
    stopNodes.set(idx(p[0], p[1]) + Math.max(0, HEIGHT.indexOf(p[2] ?? 0)) * WH, k);
  }
  const start = depotNode(d);
  const prev = new Int32Array(3 * WH).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (stopNodes.has(c)) {
      const nodes = [c];
      while (nodes[nodes.length - 1] !== start) nodes.push(prev[nodes[nodes.length - 1]]);
      nodes.reverse();
      const path = nodes.map((n) => { const t = n % WH, hh = HEIGHT[Math.floor(n / WH)]; return hh ? [t % W, (t / W) | 0, hh] : [t % W, (t / W) | 0]; });
      return { path, join: stopNodes.get(c) }; // where on the line's route it comes in
    }
    for (const n of nextNodes(st, c)) if (prev[n] === -1) { prev[n] = c; q.push(n); }
  }
  return null;
}
/** The way from a bus garage along the streets to the nearest stop of the bus line. */
function garageRoute(st, d, line) {
  const stopTiles = new Map(line.stops.map((k) => [idx(line.path[k][0], line.path[k][1]), k]));
  const start = idx(d.x, d.y);
  const prev = new Int32Array(W * H).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (stopTiles.has(c)) {
      const tiles = [c];
      while (tiles[tiles.length - 1] !== start) tiles.push(prev[tiles[tiles.length - 1]]);
      tiles.reverse();
      return { path: tiles.map((t) => [t % W, (t / W) | 0]), join: stopTiles.get(c) };
    }
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (prev[n] !== -1 || !busDrives(st, n)) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  return null;
}
/** The drive from the nearest depot the line can reach to its nearest stop, or null if there is none. */
export function depotRoute(st, line) {
  let best = null;
  for (const d of st.depots ?? []) {
    if (d.bus && !line.bus) continue; // a bus garage has no track; buses can use a tram depot by a street
    if (d.under && line.bus) continue; // ... but not one down in a tunnel
    const r = line.bus ? garageRoute(st, d, line) : depotRailRoute(st, d, line);
    if (r && (!best || r.path.length < best.path.length)) best = { ...r, depot: d.id };
  }
  return best;
}
