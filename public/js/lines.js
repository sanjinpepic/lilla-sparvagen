// Lines: drawing them, their routes along the track, vehicles on them (buying, moving, coupling),
// and how long a platform each line needs. Split out of world.js; world.js re-exports all of it.
import { H, W, ZONE } from "./map.js";
import { vehicleLock } from "./council.js";
import { isStreetJunction } from "./junctions.js";
import { ABOVE, DIRS, E, HAS, HEIGHT, LEVELS, N, NEEDS_RAIL, PRICES, S, SURFACE, UNDER, VEHICLES, WEST, bitsAt, buildTrack, bulldoze, planTrack, canPlaceStation, emit, groupOf, headOf, idx, inBounds, isLevelCrossing, levelOfStation, lineById, linePalette, linkOf, manhattan, placeStation, platformsOf, rampDir, rampUpDir, roadBfs, stationAt, stationById, stopMode, busCalls, depotRoute, depotRuleOn, streetTilesOn, trackKind, vehiclePosition, waterBfs } from "./world.js";

// ---------------------------------------------------------------- lines
/** A station's place in the track graph: its tile, on the tunnel level if it's underground. */
const nodeOf = (s) => idx(s.x, s.y) + levelOfStation(s) * W * H;
/** Track-graph nodes (tile + level × W·H) one step on from node c. */
export function nextNodes(st, c, railOnly = false) {
  const WH = W * H, t = c % WH, level = Math.floor(c / WH);
  const m = bitsAt(st, t, level), out = [];
  for (const [, , bit] of DIRS) {
    if (!(m & bit)) continue;
    const r = linkOf(st, t, level, bit);
    if (r && !(railOnly && r.level === SURFACE && trackKind(st, r.n) === "street")) out.push(r.n + r.level * WH);
  }
  return out;
}
function bfs(st, a, b, railOnly = false) {
  const start = nodeOf(a), goal = nodeOf(b);
  if (start === goal) return [start];
  const prev = new Int32Array(3 * W * H).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === goal) break;
    for (const n of nextNodes(st, c, railOnly)) {
      if (prev[n] !== -1) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[goal] === -1) return null;
  const path = [goal];
  while (path[path.length - 1] !== start) path.push(prev[path[path.length - 1]]);
  return path.reverse();
}

export function recomputeLine(st, line) {
  const seq = line.loop ? [...line.stations, line.stations[0]] : line.stations;
  const tiles = [];
  const stops = [];
  for (let k = 0; k < seq.length; k++) {
    const s = stationById(st, seq[k]);
    if (!s) { line.broken = true; line.path = null; return; }
    if (k === 0) { tiles.push(line.ferry ? s.berth ?? idx(s.x, s.y) : line.bus ? idx(s.x, s.y) : nodeOf(s)); stops.push(0); continue; }
    const from = stationById(st, seq[k - 1]);
    const leg = (a, b) => (line.ferry ? waterBfs(st, a, b) : line.bus ? roadBfs(st, a, b) : (line.rail && bfs(st, a, b, true)) || bfs(st, a, b));
    // a stretch rerouted through a tile you dragged it to: from here to there, then on to the stop
    const via = !line.ferry ? line.via?.[`${from.id}>${s.id}`] : null;
    let p = null;
    if (via) {
      const at = { x: via[0], y: via[1], under: via[2] === -1, high: via[2] === 1 };
      const p1 = leg(from, at), p2 = p1 && leg(at, s);
      p = p1 && p2 ? [...p1, ...p2.slice(1)] : null;
    }
    p ??= leg(from, s);
    if (!p) { line.broken = true; line.path = null; return; }
    tiles.push(...p.slice(1));
    stops.push(tiles.length - 1);
  }
  // [x, y] on the street, [x, y, -1] in a tunnel, [x, y, 1] up on a viaduct
  line.path = tiles.map((n) => { const t = n % (W * H), h = HEIGHT[Math.floor(n / (W * H))]; return h ? [t % W, (t / W) | 0, h] : [t % W, (t / W) | 0]; });
  line.stops = stops;
  line.length = tiles.length - 1;
  line.broken = line.length < 1;
  // where the route bends (vehicles slow down there)
  line.turns = [];
  for (let k = 1; k < line.path.length - 1; k++) {
    const [ax, ay] = line.path[k - 1], [bx, by] = line.path[k], [cx, cy] = line.path[k + 1];
    if (bx - ax !== cx - bx || by - ay !== cy - by) line.turns.push(k);
  }
}

export function recomputeLines(st) {
  for (const l of st.lines) recomputeLine(st, l);
  for (const v of st.vehicles) {
    const l = lineById(st, v.line);
    if (l?.path && v.pos > l.length) v.pos = l.length;
  }
}

/** The station's platforms on the other levels of its tile. */
export function siblingsOf(st, id) {
  const s = stationById(st, id);
  if (!s || s.bus || s.ferry) return [];
  return LEVELS.filter((lv) => lv !== levelOfStation(s)).map((lv) => stationAt(st, s.x, s.y, lv)).filter(Boolean);
}
export const twinOf = (st, id) => siblingsOf(st, id)[0] ?? null;
/**
 * Which platform of each stop a line calls at. A station can have a platform on each level of its
 * tile (tunnel, street, viaduct): the line uses whichever ones its track reaches by the shortest way,
 * chosen over the whole line at once, so a street line stays on the street and a tunnel line in the
 * tunnel rather than ramping between them. Only if nothing on the stop's tile connects does it fall
 * back to another platform of the same station, and after that to a new platform on a level whose
 * track runs past the stop (placed for the usual price): a station always works.
 * Returns { ids, add }: add lists the new platforms needed, as { k, x, y, level }.
 */
const FAR = 1e9, OTHER_PLATFORM = 1000, NEW_PLATFORM = 2000;
function planLevels(st, ids, loop = false, pins = null, plats = null) {
  const opts = ids.map((id) => {
    const s = stationById(st, id);
    if (!s || s.bus || s.ferry || s.airport) return [{ id, s, pen: 0 }];
    const out = [{ id, s, pen: 0 }];
    for (const q of siblingsOf(st, id)) out.push({ id: q.id, s: q, pen: 0 });
    for (const q of platformsOf(st, groupOf(st, id))) if (!out.some((o) => o.id === q.id) && !q.bus && !q.ferry) out.push({ id: q.id, s: q, pen: OTHER_PLATFORM });
    for (const lv of LEVELS) {
      if (stationAt(st, s.x, s.y, lv) || !(bitsAt(st, idx(s.x, s.y), lv) & HAS)) continue;
      const c = canPlaceStation(st, s.x, s.y, lv);
      if (c.ok && c.level === lv && !c.at) out.push({ id: null, s: { x: s.x, y: s.y, under: lv === UNDER, high: lv === ABOVE }, level: lv, pen: NEW_PLATFORM });
    }
    // a platform you picked for this stop: that one
    const plat = plats?.[groupOf(st, id)];
    if (plat != null) { const o = out.find((q) => q.id === plat); if (o) return [{ ...o, pen: 0 }]; }
    // a level you picked for this stop: only the platforms there (or a new one there)
    const pin = pins?.[groupOf(st, id)];
    if (pin != null) {
      const there = out.filter((o) => (o.id == null ? o.level : levelOfStation(o.s)) === pin);
      if (there.length) return there.map((o) => ({ ...o, pen: o.id == null ? 1 : 0 }));
    }
    return out;
  });
  const memo = new Map();
  const dist = (a, b) => {
    const key = `${nodeOf(a.s)}>${nodeOf(b.s)}`;
    if (!memo.has(key)) { const p = bfs(st, a.s, b.s); memo.set(key, p ? p.length - 1 : FAR); }
    return memo.get(key);
  };
  // the cheapest choice along the line (and round, for a loop: each choice at the first stop in turn)
  let best = null;
  for (const first of loop ? opts[0] : [null]) {
    let row = opts[0].map((o) => ({ cost: first && o !== first ? FAR * 4 : o.pen, path: [o] }));
    for (let k = 1; k < opts.length; k++) {
      row = opts[k].map((o) => {
        let pick = null;
        for (const r of row) {
          const c = r.cost + dist(r.path[r.path.length - 1], o) + o.pen;
          if (!pick || c < pick.cost) pick = { cost: c, path: [...r.path, o] };
        }
        return pick;
      });
    }
    for (const r of row) {
      const total = r.cost + (loop ? dist(r.path[r.path.length - 1], r.path[0]) : 0);
      if (!best || total < best.cost) best = { cost: total, path: r.path };
    }
  }
  if (!best || best.cost >= FAR) return { ids: [...ids], add: [] };
  return {
    ids: best.path.map((o) => o.id),
    add: best.path.map((o, k) => (o.id == null ? { k, x: o.s.x, y: o.s.y, level: o.level } : null)).filter(Boolean),
  };
}
/** The platforms a line calls at (see planLevels); a stop needing a new platform keeps the one given. */
export function pickLevels(st, ids, loop = false) {
  const p = planLevels(st, ids, loop);
  return p.ids.map((id, k) => id ?? ids[k]);
}
/** Choose each stop's platform, building any new one the line needs. { ok, ids, added } or { ok: false, reason }. */
function levelsFor(st, ids, loop, pins = null, plats = null) {
  const p = planLevels(st, ids, loop, pins, plats);
  const added = [];
  for (const a of p.add) {
    const r = placeStation(st, a.x, a.y, a.level);
    if (!r.ok) return { ok: false, reason: `${stationById(st, ids[a.k])?.name ?? "That station"} needs a platform ${a.level === UNDER ? "underground" : a.level === ABOVE ? "on the viaduct" : "on the street"} for this line: ${r.reason}` };
    p.ids[a.k] = r.station.id;
    added.push(r.station);
  }
  for (const s of added) emit(st, { type: "news", text: `${headOf(st, s.id)?.name ?? s.name} gets a platform ${s.under ? "underground" : s.high ? "up on the viaduct" : "on the street"} for the new line (${PRICES.station.toLocaleString("sv-SE")} kr).` });
  return { ok: true, ids: p.ids, added };
}
/** A bus line's stops: each one a bus stop, or the street-level platform of a tram stop buses can
 * call at. Returns the ids, or a reason. */
function busStops(st, given) {
  const ids = [];
  for (const id of given) {
    const s = stationById(st, id);
    const pick = busCalls(st, s) ? s : platformsOf(st, groupOf(st, id)).find((q) => busCalls(st, q));
    if (!pick) return { ok: false, reason: `Buses can't call at ${headOf(st, id)?.name ?? s?.name ?? "that stop"}: bus lines stop at bus stops, or at tram stops down on a street.` };
    ids.push(pick.id);
  }
  return { ok: true, ids };
}
export function createLine(st, stationIds, loop = false) {
  const given = stationIds.filter((id, k) => k === 0 || id !== stationIds[k - 1]);
  if (given.length < 2) return { ok: false, reason: "A line needs at least two stations." };
  // a line with a bus stop in it is a bus line, and may call at tram stops on the street too
  const wantsBus = given.some((id) => stationById(st, id)?.bus);
  const lv = wantsBus ? busStops(st, given) : levelsFor(st, given, loop);
  if (!lv.ok) return lv;
  const ids = lv.ids;
  const usedColors = new Set(st.lines.map((l) => l.color));
  const color = linePalette.find((c) => !usedColors.has(c)) ?? linePalette[st.lines.length % linePalette.length];
  const number = Math.max(0, ...st.lines.filter((l) => !l.heritage).map((l) => l.number)) + 1; // the heritage ferry keeps its own number
  const kinds = new Set(ids.map((id) => (wantsBus ? "bus" : stopMode(stationById(st, id)))));
  if (kinds.size > 1) return { ok: false, reason: "A line runs between bus stops, between ferry piers or between tram stations, not a mix (bus lines can call at tram stops on a street)." };
  const bus = kinds.has("bus"), ferry = kinds.has("ferry");
  const line = { id: st.nextId++, number, color, stations: ids, loop: loop && ids.length >= 3, path: null, stops: [], length: 0, broken: false, bus };
  if (ferry) line.ferry = true;
  recomputeLine(st, line);
  if (line.broken) {
    const s = ids.map((id) => stationById(st, id));
    if (bus) return { ok: false, reason: "No street connects those bus stops." };
    if (ferry) return { ok: false, reason: "No open water connects those piers." };
    for (let k = 1; k < s.length; k++) {
      if (!bfs(st, s[k - 1], s[k])) return { ok: false, reason: `No track connects ${s[k - 1].name} and ${s[k].name}.${busCalls(st, s[k - 1]) && busCalls(st, s[k]) ? " Buses could: start a bus line at a bus stop and it can call at these street stops too." : ""}` };
    }
    return { ok: false, reason: "Those stations aren't connected by track." };
  }
  st.lines.push(line);
  emit(st, { type: "news", text: `Line ${number} announced: ${ids.map((id) => stationById(st, id).name).join(" – ")}.` });
  return { ok: true, line };
}

/** Change a line's stops (and loop setting) in place. Vehicles keep running. */
export function updateLine(st, id, stationIds, loop) {
  const l = lineById(st, id);
  if (!l) return { ok: false, reason: "That line is gone." };
  const given = stationIds.filter((s, k) => k === 0 || s !== stationIds[k - 1]);
  if (given.length < 2) return { ok: false, reason: "A line needs at least two stations." };
  const mode = l.ferry ? "ferry" : l.bus ? "bus" : "rail";
  if (!l.bus && given.some((x) => stopMode(stationById(st, x)) !== mode)) return { ok: false, reason: l.ferry ? "Ferry lines only call at piers." : "Tram lines only stop at tram stations." };
  const lv = l.bus ? busStops(st, given) : levelsFor(st, given, loop, l.pinLevel, l.pinPlat);
  if (!lv.ok) return lv;
  const ids = lv.ids;
  if (!l.bus && ids.some((x) => stopMode(stationById(st, x)) !== mode)) return { ok: false, reason: l.ferry ? "Ferry lines only call at piers." : "Tram lines only stop at tram stations." };
  const before = { stations: l.stations, loop: l.loop };
  l.stations = ids;
  l.loop = !!loop && ids.length >= 3;
  recomputeLine(st, l);
  if (l.broken) {
    const s = ids.map((x) => stationById(st, x));
    let reason = "Those stations aren't connected by track.";
    for (let k = 1; k < s.length; k++) if (!bfs(st, s[k - 1], s[k])) { reason = `No track connects ${s[k - 1].name} and ${s[k].name}.`; break; }
    l.stations = before.stations;
    l.loop = before.loop;
    recomputeLine(st, l);
    return { ok: false, reason };
  }
  for (const v of st.vehicles) if (v.line === id) v.pos = Math.min(v.pos, l.length);
  // passengers riding to a stop that left the line get off for free at the next stop
  const onLine = new Set(ids);
  for (const v of st.vehicles) if (v.line === id) for (const p of v.load) if (!onLine.has(p.dest)) p.dest = ids[0];
  return { ok: true, line: l };
}

/** Where to slot a new station into a line so the detour is smallest. */
export function bestInsertIndex(st, line, stationId) {
  const s = stationById(st, stationId);
  const pts = line.stations.map((id) => stationById(st, id));
  let best = pts.length, bestCost = Infinity;
  const d = (a, b) => manhattan(a, b);
  // at either end
  const endCost = d(pts[pts.length - 1], s);
  const startCost = d(pts[0], s);
  if (endCost < bestCost) { bestCost = endCost; best = pts.length; }
  if (startCost < bestCost) { bestCost = startCost; best = 0; }
  for (let k = 1; k < pts.length; k++) {
    const extra = d(pts[k - 1], s) + d(s, pts[k]) - d(pts[k - 1], pts[k]);
    if (extra < bestCost) { bestCost = extra; best = k; }
  }
  return best;
}

export function deleteLine(st, id) {
  const l = lineById(st, id);
  if (!l) return { ok: false };
  let refund = 0;
  for (const v of st.vehicles.filter((v) => v.line === id)) refund += Math.round(VEHICLES[v.type].cost / 2);
  st.vehicles = st.vehicles.filter((v) => v.line !== id);
  st.lines = st.lines.filter((q) => q !== l);
  st.money += refund;
  // an intercity line gone (Centralen or its portal bulldozed): its route closes, and an unused portal goes
  if (l.intercity) {
    const link = st.links?.find((q) => q.id === l.intercity);
    if (link) { st.links = st.links.filter((q) => q !== link); emit(st, { type: "news", text: `The trains to ${l.name ?? "out of town"} have stopped: the line to the edge is gone. Open the route again from the City tab.` }); }
    for (const p of st.stations.filter((q) => q.portal)) if (!st.lines.some((q) => q.stations.includes(p.id))) st.stations = st.stations.filter((q) => q !== p);
  }
  return { ok: true, refund };
}

export function buyVehicle(st, lineId, type = "tram") {
  const l = lineById(st, lineId);
  const spec = VEHICLES[type];
  if (!spec) return { ok: false, reason: "There's no such vehicle." };
  if (!l || l.broken) return { ok: false, reason: "That line isn't running." };
  if (l.intercity && spec.kind !== "train") return { ok: false, reason: "Only trains run out of town." };
  const lock = vehicleLock(st, type);
  if (lock) return { ok: false, reason: lock };
  if (l.ferry || spec.kind === "ferry") { if (!(l.ferry && spec.kind === "ferry")) return { ok: false, reason: l.ferry ? "Ferry lines need boats." : "Boats run on ferry lines, between piers." }; }
  else if ((spec.kind === "bus") !== !!l.bus) return { ok: false, reason: l.bus ? "Bus lines need buses." : "Buses run on bus lines (bus stops), not on track." };
  if (NEEDS_RAIL.has(spec.kind)) { const n = railRoute(st, l); if (n) return { ok: false, reason: railReason(spec, l, n) }; }
  const short = platformLock(st, l, type);
  if (short) return { ok: false, reason: short };
  // a depot it can reach: new vehicles roll out of it and drive to the line (new games)
  let route = null;
  if (depotRuleOn(st, l)) {
    route = depotRoute(st, l);
    if (!route) return { ok: false, reason: l.bus ? `Line ${l.number} needs a depot its buses can drive to: a bus garage on a lot beside a street, or a tram depot by a street they use (Depot tool).` : `Line ${l.number} needs a depot it can reach: build one on track joined to the line (Depot tool).` };
  }
  if (spec.cost > st.money) return { ok: false, reason: "Not enough money." };
  const n = st.vehicles.filter((v) => v.line === lineId).length;
  const k = l.stops.length > 1 ? (n * Math.max(1, Math.floor(l.stops.length / 2))) % (l.stops.length - (l.loop ? 1 : 0)) : 0;
  // starts in the depot and rolls out as soon as its first stop is clear
  const v = { id: st.nextId++, line: lineId, type, pos: l.stops[k] ?? 0, dir: 1, dwell: 1, load: [], trips: 0, depot: true, cond: 1 };
  // from the depot: along the track (or the streets) to the line's nearest stop, then into service
  if (route) { v.pos = route.join; if (route.path.length > 1) v.trip = { path: route.path, length: route.path.length - 1, pos: 0, depot: route.depot }; }
  st.vehicles.push(v);
  st.money -= spec.cost;
  st.spent += spec.cost;
  const quips = {
    tram: "The driver has already rung the bell 40 times.",
    metro: "Commuters admire its shiny doors.",
    train: "It's so long the conductor needs a bike.",
    bus: "The driver already knows every regular by name.",
    ferry: "The skipper toots hello to every rowing boat.",
  };
  emit(st, { type: "news", text: `New on line ${l.number}: ${spec.name} from ${spec.city}. ${quips[spec.kind] ?? ""}` });
  return { ok: true, vehicle: v };
}

/**
 * Put line l on the railway for trains: it keeps to railway from now on, if its stops are linked by
 * railway. Returns how many tiles still run along a street (0: trains can use it). A line that can't
 * avoid the street goes back to how it was unless it already had trains.
 */
function railRoute(st, l) {
  if (!l || l.bus || l.ferry) return 0;
  const had = !!l.rail;
  l.rail = true;
  recomputeLine(st, l);
  const n = streetTilesOn(st, l);
  if (n && !had) { l.rail = false; recomputeLine(st, l); }
  return n;
}
/** Could trains run on line l (a railway route between all its stops), without changing anything? */
export function railOk(st, l) {
  if (!l || l.bus || l.ferry) return false;
  const seq = l.loop ? [...l.stations, l.stations[0]] : l.stations;
  for (let k = 0; k < seq.length; k++) {
    const s = stationById(st, seq[k]);
    if (!s || (levelOfStation(s) === SURFACE && trackKind(st, idx(s.x, s.y)) === "street")) return false;
    if (k && !bfs(st, stationById(st, seq[k - 1]), s, true)) return false;
  }
  return true;
}
const railReason = (spec, l, n) => `The ${spec.name} needs railway, but line ${l.number} runs ${n} tile${n === 1 ? "" : "s"} along a street. Give it railway off the street (it can cross streets), in a tunnel or on a viaduct.`;
/** Can vehicle vid run on line lineId? Trams and trains on track, buses on bus lines, boats on ferry lines. */
export function canTransfer(st, vid, lineId) {
  const v = st.vehicles.find((q) => q.id === vid), l = lineById(st, lineId);
  if (!v || !l) return { ok: false, reason: "No such vehicle or line." };
  if (v.line === lineId) return { ok: false, reason: "It already runs on that line." };
  if (l.broken) return { ok: false, reason: "That line isn't running." };
  const kind = VEHICLES[v.type]?.kind;
  if (l.intercity && kind !== "train") return { ok: false, reason: "Only trains run out of town." };
  if (lineById(st, v.line)?.intercity && !l.intercity) return { ok: false, reason: "Intercity trains stay on their route (sell them in the City tab)." };
  if (!!l.ferry !== (kind === "ferry")) return { ok: false, reason: l.ferry ? "Ferry lines need boats." : "Boats only sail between piers." };
  if (!l.ferry && !!l.bus !== (kind === "bus")) return { ok: false, reason: l.bus ? "Bus lines need buses." : "Buses can't run on track." };
  if (NEEDS_RAIL.has(kind)) { const n = railRoute(st, l); if (n) return { ok: false, reason: railReason(VEHICLES[v.type], l, n) }; }
  const short = platformLock(st, l, v.type);
  if (short) return { ok: false, reason: short };
  return { ok: true };
}
/** Whoever's aboard v gets off at the nearest stop on line l, to wait for the next one. */
function unload(st, v, l, keep = 0) {
  if (v.load.length <= keep) return;
  const off = v.load.splice(keep);
  const p = l && vehiclePosition(st, v);
  const stop = p && l.stations.map((id) => headOf(st, id)).filter(Boolean).sort((x, y) => Math.abs(x.x - p.x) + Math.abs(x.y - p.y) - (Math.abs(y.x - p.x) + Math.abs(y.y - p.y)))[0];
  if (stop) for (const q of off) if (q.dest !== stop.id) stop.waiting.push({ ...q, t0: st.t });
}
/**
 * Move a vehicle to another line. Whoever's aboard gets off at the nearest stop on the old line to
 * wait for the next one, and the vehicle rolls out of the new line's depot like a new one.
 */
export function transferVehicle(st, vid, lineId) {
  const c = canTransfer(st, vid, lineId);
  if (!c.ok) return c;
  const v = st.vehicles.find((q) => q.id === vid), from = lineById(st, v.line), to = lineById(st, lineId);
  unload(st, v, from);
  const n = st.vehicles.filter((q) => q.line === lineId).length;
  const k = to.stops.length > 1 ? (n * Math.max(1, Math.floor(to.stops.length / 2))) % (to.stops.length - (to.loop ? 1 : 0)) : 0;
  Object.assign(v, { line: lineId, pos: to.stops[k] ?? 0, dir: 1, dwell: 1, load: [], depot: true, speed: 0, waitJ: null, queued: false, qSm: 0 });
  return { ok: true, from: from?.number, to: to.number };
}
// ---------------------------------------------------------------- coupled sets
// Two of the same rail vehicle can run coupled as one: twice the room, one driver (so cheaper to run
// than two), and only one slot on the track, so a full-up line can carry more. A pair needs longer
// platforms: every stop on the line a Station for trams, a Hub for metros and trains.
export const COUPLE_FEE = 400; // the workshop's fee for each pair coupled
/** The station tier every stop needs for this vehicle: 0 for single ones. */
// ---------------------------------------------------------------- platform length
// A platform runs along the track either side of its stop, 1 to 6 tiles long, and a vehicle only
// calls where it fits: a tram on one tile, a metro on two or three, a long-distance train on four.
// A vehicle may overhang the ends a little (0.6 of a tile in all).
export const MAX_PLATFORM = 6, PLATFORM_SLACK = 0.6;
/** The platform length (tiles) a vehicle of this type needs. */
export const platformNeed = (type) => Math.max(1, Math.ceil((VEHICLES[type]?.len ?? 1) - PLATFORM_SLACK - 1e-9));
/** The tiles platform s covers: its own, then along the track either way (straight, same level, free). */
export function platformTiles(st, s, want = s?.plen ?? 1) {
  if (!s || s.bus || s.ferry || s.airport) return s ? [idx(s.x, s.y)] : [];
  const level = levelOfStation(s), i0 = idx(s.x, s.y);
  const m = bitsAt(st, i0, level) & 15;
  const out = [i0];
  // straight through, or the end of the line (it grows back along the track)
  const end = m === N || m === S || m === E || m === WEST;
  if (m !== (N | S) && m !== (E | WEST) && !end) return out; // bends and junctions: just the one tile
  const axis = m & (N | S) ? N | S : E | WEST;
  const [dx, dy] = axis === (N | S) ? [0, 1] : [1, 0];
  const ok = (x, y) => {
    if (!inBounds(x, y)) return false;
    const i = idx(x, y), mi = bitsAt(st, i, level) & 15;
    if (!mi || (mi & ~axis) || stationAt(st, x, y, level)) return false;
    if (level === SURFACE && (rampDir(st, i) || rampUpDir(st, i) || isLevelCrossing(st, i) || (st.zone[i] === ZONE.STREET && isStreetJunction(st, i)))) return false;
    return true;
  };
  const open = { 1: !end || m === S || m === E, [-1]: !end || m === N || m === WEST };
  for (let d = 1; out.length < want && (open[1] || open[-1]); d++) {
    for (const side of [1, -1]) {
      if (out.length >= want || !open[side]) continue;
      const x = s.x + dx * d * side, y = s.y + dy * d * side;
      if (ok(x, y)) out.push(idx(x, y)); else open[side] = false;
    }
  }
  return out;
}
/** How long platform s is now (older saves keep the length their vehicles needed). */
export const platformLen = (st, s) => Math.max(platformTiles(st, s).length, s?.plenOld ?? 1);
/** Why line l's platforms are too short for this vehicle (null when they all fit it). */
export function platformLock(st, l, type) {
  if (!l || l.bus || l.ferry || !VEHICLES[type]) return null;
  const need = platformNeed(type);
  if (need <= 1) return null;
  const short = [...new Set(l.stations)].map((id) => stationById(st, id)).filter((q) => q && platformLen(st, q) < need);
  if (!short.length) return null;
  return `The ${VEHICLES[type].name} needs ${need}-tile platforms: ${short.length === 1 ? `${short[0].name} is` : `${short.length} stops are`} too short. Lengthen them (on the line page, or a stop's card).`;
}
/** What lengthening line l's short platforms for this vehicle would take: { need, stops, tiles, cost, blocked } */
export function lengthenPlan(st, l, type) {
  const need = platformNeed(type), stops = [], blocked = [];
  let tiles = 0;
  for (const id of new Set(l?.stations ?? [])) {
    const q = stationById(st, id);
    if (!q || platformLen(st, q) >= need) continue;
    const can = platformTiles(st, q, need).length;
    if (can < need) { blocked.push(q.name); continue; }
    stops.push(q);
    tiles += need - platformTiles(st, q).length;
  }
  return { need, stops, tiles, cost: tiles * PRICES.platform, blocked };
}
/** Lengthen line l's platforms so this vehicle fits everywhere. */
export function lengthenFor(st, lineId, type) {
  const l = lineById(st, lineId), p = lengthenPlan(st, l, type);
  if (p.blocked.length) return { ok: false, reason: `No room to lengthen ${p.blocked.join(", ")}: the platform needs ${p.need} tiles of straight track (no junctions, ramps, crossings or other stops in the way).` };
  if (!p.stops.length) return { ok: false, reason: "The platforms already fit it." };
  if (p.cost > st.money) return { ok: false, reason: "Not enough money." };
  for (const q of p.stops) q.plen = p.need;
  st.money -= p.cost;
  st.spent += p.cost;
  emit(st, { type: "news", text: `Longer platforms at ${p.stops.map((q) => q.name).join(", ")}: ${p.need} tiles now, room for longer trains.` });
  return { ok: true, n: p.stops.length, cost: p.cost, need: p.need };
}
/** Lengthen one platform by a tile. */
export function lengthenPlatform(st, id) {
  const q = stationById(st, id);
  if (!q || q.bus || q.ferry || q.airport) return { ok: false, reason: "That's not a platform." };
  const now = platformTiles(st, q).length;
  if (now >= MAX_PLATFORM) return { ok: false, reason: `Platforms go up to ${MAX_PLATFORM} tiles.` };
  if (platformTiles(st, q, now + 1).length <= now) return { ok: false, reason: "No room: a platform needs straight track either side (no junctions, ramps, crossings or other stops)." };
  if (PRICES.platform > st.money) return { ok: false, reason: "Not enough money." };
  q.plen = now + 1;
  st.money -= PRICES.platform;
  st.spent += PRICES.platform;
  return { ok: true, len: now + 1 };
}
/** How line l could couple its single vehicles in pairs: { base, type, pairs, fee, lock } or null. */
export function couplePlan(st, l) {
  if (!l) return null;
  const count = {};
  for (const v of st.vehicles) if (v.line === l.id && VEHICLES[v.type]?.units === 1 && VEHICLES[v.type + "+2"]) count[v.type] = (count[v.type] ?? 0) + 1;
  const [base, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!base || n < 2) return null;
  const type = base + "+2", pairs = Math.floor(n / 2);
  return { base, type, pairs, fee: pairs * COUPLE_FEE, lock: platformLock(st, l, type) };
}
/** Couple a line's single vehicles of its commonest kind in pairs. */
export function coupleVehicles(st, lineId) {
  const l = lineById(st, lineId), plan = couplePlan(st, l);
  if (!plan) return { ok: false, reason: "It takes two of the same vehicle on the line to make a pair." };
  if (plan.lock) return { ok: false, reason: plan.lock };
  if (plan.fee > st.money) return { ok: false, reason: "Not enough money." };
  const singles = st.vehicles.filter((v) => v.line === lineId && v.type === plan.base);
  for (let k = 0; k + 1 < singles.length; k += 2) {
    const a = singles[k], b = singles[k + 1];
    unload(st, b, l);
    a.type = plan.type;
    a.cond = Math.min(a.cond ?? 1, b.cond ?? 1);
    st.vehicles = st.vehicles.filter((q) => q !== b);
  }
  st.money -= plan.fee;
  st.spent += plan.fee;
  const spec = VEHICLES[plan.type];
  emit(st, { type: "news", text: `Line ${l.number} now runs ${plan.pairs} coupled ${spec.name.replace(" ×2", "")} set${plan.pairs === 1 ? "" : "s"}: ${spec.cap} aboard each, one driver.` });
  return { ok: true, n: plan.pairs };
}
/** Split a line's coupled sets back into single vehicles (the second half rolls out of the depot). */
export function uncoupleVehicles(st, lineId) {
  const l = lineById(st, lineId);
  const sets = st.vehicles.filter((v) => v.line === lineId && (VEHICLES[v.type]?.units ?? 1) > 1);
  if (!l || !sets.length) return { ok: false, reason: "No coupled sets on this line." };
  for (const v of sets) {
    v.type = VEHICLES[v.type].base;
    unload(st, v, l, VEHICLES[v.type].cap);
    st.vehicles.push({ id: st.nextId++, line: lineId, type: v.type, pos: v.pos, dir: v.dir, dwell: 1, load: [], trips: 0, depot: true, cond: v.cond ?? 1 });
  }
  return { ok: true, n: sets.length };
}
export function sellVehicle(st, vid) {
  const v = st.vehicles.find((q) => q.id === vid);
  if (!v) return { ok: false };
  st.vehicles = st.vehicles.filter((q) => q !== v);
  const refund = Math.round(VEHICLES[v.type].cost / 2);
  st.money += refund;
  return { ok: true, refund };
}

// ---------------------------------------------------------------- which platform a stop uses
// A station can have a platform on the street, in the tunnel below and up on a viaduct. A line picks
// the ones its track reaches by the shortest way; you can pin a stop to a level instead (and a
// platform is built there if the track runs past but there's none yet).
const levelName = (lv) => (lv === UNDER ? "Tunnel" : lv === ABOVE ? "Viaduct" : "Street"); // (a function: world.js's constants aren't there yet as this loads)
/** The levels stop k of line l could use: [{ level, name, exists, cost }], or [] if there's no choice. */
export function stopLevelOptions(st, l, k) {
  const id = l?.stations[k], s = id != null && stationById(st, id);
  if (!s || l.bus || l.ferry || s.bus || s.ferry || s.airport) return [];
  const g = groupOf(st, id), out = [];
  for (const lv of LEVELS) {
    const have = platformsOf(st, g).find((q) => !q.bus && !q.ferry && levelOfStation(q) === lv);
    if (have) { out.push({ level: lv, name: levelName(lv), exists: true, cost: 0 }); continue; }
    if (!(bitsAt(st, idx(s.x, s.y), lv) & HAS)) continue;
    const c = canPlaceStation(st, s.x, s.y, lv);
    if (c.ok && c.level === lv && !c.at) out.push({ level: lv, name: levelName(lv), exists: false, cost: c.cost ?? PRICES.station });
  }
  return out.length > 1 ? out : [];
}
/** Pin stop k of line lineId to a level (null: let the line choose). Builds a platform there if needed. */
export function setStopLevel(st, lineId, k, level) {
  const l = lineById(st, lineId);
  if (!l || l.stations[k] == null) return { ok: false, reason: "No such stop." };
  const g = groupOf(st, l.stations[k]);
  const before = { ...(l.pinLevel ?? {}) };
  l.pinLevel = { ...(l.pinLevel ?? {}) };
  if (level == null) delete l.pinLevel[g]; else l.pinLevel[g] = level;
  const r = updateLine(st, lineId, l.stations, l.loop);
  if (!r.ok) { l.pinLevel = before; return r; }
  const now = stationById(st, l.stations[k]);
  if (level != null && now && levelOfStation(now) !== level) { l.pinLevel = before; updateLine(st, lineId, l.stations, l.loop); return { ok: false, reason: `The line can't reach that level at ${headOf(st, now.id)?.name ?? now.name}.` }; }
  return { ok: true, level: now ? levelOfStation(now) : null };
}
/** The lines calling at station id's group, each with the index of its (first) stop there. */
export function linesAtStation(st, id) {
  const g = groupOf(st, id), out = [];
  for (const l of st.lines) {
    const k = l.stations.findIndex((s) => groupOf(st, s) === g);
    if (k >= 0) out.push({ l, k });
  }
  return out;
}
/** The levels any line at station id could use there (see stopLevelOptions), once each. */
export function stationLevelOptions(st, id) {
  const seen = new Map();
  for (const { l, k } of linesAtStation(st, id)) for (const o of stopLevelOptions(st, l, k)) if (!seen.has(o.level) || o.exists) seen.set(o.level, o);
  return [...seen.values()].sort((a, b) => a.level - b.level);
}
/** Pin every line at station id to one level (null: each line chooses). Lines that can't get there stay as they were. */
export function setStationLevel(st, id, level) {
  const done = [], failed = [];
  for (const { l, k } of linesAtStation(st, id)) {
    if (!stopLevelOptions(st, l, k).length) continue;
    const r = setStopLevel(st, l.id, k, level);
    (r.ok ? done : failed).push(l.number);
  }
  if (!done.length && !failed.length) return { ok: false, reason: "No line here has a choice of platform." };
  if (!done.length) return { ok: false, reason: `Line${failed.length > 1 ? "s" : ""} ${failed.join(", ")} can't reach that level here.` };
  return { ok: true, done, failed };
}
/** The lines whose route runs over tile (x, y), on any level: the busiest first. */
export function linesThrough(st, x, y) {
  const n = (l) => st.vehicles.filter((v) => v.line === l.id).length;
  return st.lines.filter((l) => !l.intercity && !l.freight && l.path?.some((p) => p[0] === x && p[1] === y)).sort((a, b) => n(b) - n(a));
}

// ---------------------------------------------------------------- building a station out
// More platforms at the click of a button: a passing track beside the outermost platform, joined to
// the line's track a little way off at both ends, with a platform on it. It goes on the station's own
// level (street, tunnel or viaduct), on the side where it costs least. Lines can then be spread over
// the platforms, or each put on the one you choose.
const trackModeOf = (lv) => (lv === UNDER ? "tunnel" : lv === ABOVE ? "elevated" : "surface");
/** The platforms of station id's group on its level, and the axis of its track there. */
function platformRow(st, id) {
  const base = stationById(st, id);
  if (!base || base.bus || base.ferry || base.airport) return null;
  const lv = levelOfStation(base), m = bitsAt(st, idx(base.x, base.y), lv) & 15;
  const axis = m === (N | S) ? "ns" : m === (E | WEST) ? "ew" : null;
  const row = platformsOf(st, groupOf(st, id)).filter((q) => !q.bus && !q.ferry && levelOfStation(q) === lv);
  return { base, lv, axis, row };
}
/** The way to add one more platform to station id: { ok, cost, tiles, at, level, mode } or { ok: false, reason }. */
export function planPlatform(st, id) {
  const r = platformRow(st, id);
  if (!r) return { ok: false, reason: "That's not a station with track." };
  const { base, lv, axis, row } = r;
  if (!axis) return { ok: false, reason: "A new platform needs straight track through the station: not on a bend or a junction." };
  // across the track: x for a north-south line, y for an east-west one
  const across = (q) => (axis === "ns" ? q.x - base.x : q.y - base.y), along = (q) => (axis === "ns" ? q.y - base.y : q.x - base.x);
  if (row.some((q) => along(q) !== 0)) return { ok: false, reason: "Its platforms aren't side by side: build the next one by hand." };
  const offs = row.map(across), longest = Math.max(1, ...row.map((q) => q.plen ?? 1));
  const tileAt = (a, o) => (axis === "ns" ? [base.x + o, base.y + a] : [base.x + a, base.y + o]);
  const tries = [];
  for (const o of [Math.max(...offs) + 1, Math.min(...offs) - 1]) {
    const L = 1 + Math.abs(o) + longest; // far enough along that the new track joins beyond the platforms
    const sgn = Math.sign(o);
    // the line's own track must run on straight that far, both ways
    const main = [-L, L].every((a) => { const [x, y] = tileAt(a, 0); return inBounds(x, y) && (bitsAt(st, idx(x, y), lv) & HAS); });
    if (!main) { tries.push({ ok: false, reason: "The line's track doesn't run on straight far enough either side for a passing track." }); continue; }
    const tiles = [];
    for (let k = 0; k <= Math.abs(o); k++) tiles.push(tileAt(-L, k * sgn));
    for (let a = -L + 1; a <= L; a++) tiles.push(tileAt(a, o));
    for (let k = Math.abs(o) - 1; k >= 0; k--) tiles.push(tileAt(L, k * sgn));
    const plan = planTrack(st, tiles, trackModeOf(lv));
    if (!plan.ok) { tries.push(plan); continue; }
    tries.push({ ok: true, cost: plan.cost + PRICES.station, tiles, at: tileAt(0, o), level: lv, mode: trackModeOf(lv), demolish: plan.demolish ?? 0 });
  }
  const good = tries.filter((t) => t.ok).sort((a, b) => a.cost - b.cost);
  if (!good.length) return tries[0] ?? { ok: false, reason: "No room beside it." };
  if (good[0].cost > st.money) return { ok: false, reason: "Not enough money.", cost: good[0].cost };
  return good[0];
}
/** Add the platform planned above. Returns { ok, station, cost } or { ok: false, reason }. */
export function addPlatform(st, id) {
  const p = planPlatform(st, id);
  if (!p.ok) return p;
  const before = st.money;
  // try it on a copy first: the track and the platform both have to work, or nothing is built
  const trial = structuredClone(st);
  const t0 = buildTrack(trial, p.tiles, p.mode);
  const s0 = t0.ok && placeStation(trial, p.at[0], p.at[1], p.level);
  if (!t0.ok || !s0?.ok) return { ok: false, reason: (t0.ok ? s0?.reason : t0.reason) ?? "No room for a platform there." };
  buildTrack(st, p.tiles, p.mode);
  const r = placeStation(st, p.at[0], p.at[1], p.level);
  if (!r.ok) return r;
  emit(st, { type: "news", text: `${headOf(st, id)?.name ?? "The station"} gets platform ${r.station.platform}: room for more lines, and fewer trams queueing behind each other.` });
  return { ok: true, station: r.station, cost: before - st.money };
}
/** Take the station's newest platform on that level away (its track stays). */
export function removePlatform(st, id) {
  const r = platformRow(st, id);
  if (!r || r.row.length < 2) return { ok: false, reason: "That's its only platform there." };
  const last = [...r.row].sort((a, b) => (b.platform ?? 1) - (a.platform ?? 1))[0];
  const res = bulldoze(st, last.x, last.y, r.lv === UNDER);
  if (!res.ok) return res;
  return { ok: true, n: r.row.length - 1 };
}
/** Put line lineId's stop k on a platform of your choosing (null: whichever suits the line). */
export function setStopPlatform(st, lineId, k, platformId) {
  const l = lineById(st, lineId);
  if (!l || l.stations[k] == null) return { ok: false, reason: "No such stop." };
  const g = groupOf(st, l.stations[k]);
  const before = { ...(l.pinPlat ?? {}) };
  l.pinPlat = { ...(l.pinPlat ?? {}) };
  if (platformId == null) delete l.pinPlat[g]; else l.pinPlat[g] = platformId;
  const r = updateLine(st, lineId, l.stations, l.loop);
  const now = l.stations.find((q) => groupOf(st, q) === g);
  if (!r.ok || (platformId != null && now !== platformId)) {
    l.pinPlat = before;
    updateLine(st, lineId, l.stations, l.loop);
    return { ok: false, reason: r.ok ? `Line ${l.number} can't reach that platform: its track doesn't join the line's.` : r.reason };
  }
  return { ok: true };
}
/** Share the lines at station id out over its platforms on that level, one after another. */
export function spreadLines(st, id) {
  const r = platformRow(st, id);
  if (!r || r.row.length < 2) return { ok: false, reason: "One platform: nothing to spread over." };
  const plats = [...r.row].sort((a, b) => (a.platform ?? 1) - (b.platform ?? 1));
  const here = st.lines.filter((l) => !l.bus && !l.ferry && l.stations.some((q) => plats.some((p) => p.id === q)));
  if (!here.length) return { ok: false, reason: "No lines stop on these platforms." };
  let moved = 0, k = 0;
  for (const l of here) {
    const stop = l.stations.findIndex((q) => groupOf(st, q) === groupOf(st, id));
    for (let t = 0; t < plats.length; t++) {
      const p = plats[(k + t) % plats.length];
      if (setStopPlatform(st, l.id, stop, p.id).ok) { moved++; k = (k + t + 1) % plats.length; break; }
    }
  }
  return { ok: true, moved, lines: here.length };
}

