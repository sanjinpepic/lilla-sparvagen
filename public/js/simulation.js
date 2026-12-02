// The simulation: one step of the clock moves every vehicle along its route, boards and drops
// passengers, spawns new ones where people live and work, and keeps the books. Split out of
// world.js; world.js re-exports all of it.
import { CITY, DISTRICTS, W, H, ZONE } from "./map.js";
import { LINK_MODES, awayHours, linkFare, linkRunCost, linkUnits, railTripCost, runFreight, terminalOf } from "./intercity.js";
import { rivalCut } from "./townhall.js";
import { WORKS_SLOW, runStrikes, runWorks, strikeStops, worksAt } from "./disruptions.js";
import { congestionAt, rushFactor, trafficKey, updateTraffic } from "./carflow.js";
import { advanceEra, eraDemand, runRequests } from "./council.js";
import { oilCrisis, runHistory } from "./people.js";
import { BREAK_BELOW, CAREER_FARE, DAY, FOLLOW_GAP, GAME_HOUR, ICE_SLOW, NEEDS_RAIL, OVERFLOW_LOSS, RAIN_PATIENCE, SEASONS, TRAFFIC_EVERY, VEHICLES, WEAR, WEEK, attachRandom, catchmentTiles, checkGoals, closeWeek, demandAt, emit, fareBase, groupOf, growCity, hasSurfaceTrack, headOf, holdForTimetable, iceOn, idx, isHead, isOpenDistrict, junctionHold, landValue, lineById, lineResting, lostWhy, lotAppeal, monthOf, museumStops, newDay, nightService, priceEffect, reachOf, roofFits, runHappenings, runningLines, seasonOf, shopShare, stationAt, stationById, stationFlows, stationLevel, tileJobs, tileRes, timeOf, trackKind, traffic, updateCatchment, updateModes, useOf, wageOf, weatherOf, reachMult, logGrowth, topUp, growthSpeed, DRIVERLESS_RUN } from "./world.js";

// ---------------------------------------------------------------- simulation
function stopStation(line, k) {
  return line.loop && k === line.stations.length ? line.stations[0] : line.stations[k];
}

export const MAX_CHANGES = 2;

/**
 * Journey planner. For each station (by its head platform): every station reachable with at
 * most MAX_CHANGES changes of line, the first station to get off at (hop), and how many changes.
 */
export const WALK_TRANSFER = 3; // tiles: stops this close are a short walk apart (bus stop to metro, say)
/** Are these two stations a short walk apart? */
export function walkClose(st, a, b) {
  const x = headOf(st, a), y = headOf(st, b);
  return !!x && !!y && x.id !== y.id && Math.abs(x.x - y.x) + Math.abs(x.y - y.y) <= WALK_TRANSFER;
}
/**
 * For every station: how to reach every other one. hop = where you first get off,
 * board = where you get on (a nearby stop if the first line doesn't call here), changes = lines - 1.
 * A short walk between nearby stops is allowed when starting, when changing and at the end.
 */
export function routeTable(st) {
  const lines = runningLines(st).map((l) => [...new Set(l.stations.map((id) => groupOf(st, id)))]);
  const linesAt = new Map();
  lines.forEach((gs, li) => gs.forEach((g) => { if (!linesAt.has(g)) linesAt.set(g, []); linesAt.get(g).push(li); }));
  const groups = [...linesAt.keys()];
  const near = new Map(groups.map((g) => [g, []]));
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
    if (walkClose(st, groups[i], groups[j])) { near.get(groups[i]).push(groups[j]); near.get(groups[j]).push(groups[i]); }
  }
  const table = new Map();
  for (const origin of groups) {
    const rides = new Map([[origin, 0]]);
    const hop = new Map(), board = new Map();
    const queue = [origin];
    for (let qi = 0; qi < queue.length; qi++) {
      const u = queue[qi];
      if (rides.get(u) > MAX_CHANGES) continue;
      for (const b of [u, ...near.get(u)]) {
        for (const li of linesAt.get(b) ?? []) {
          for (const w of lines[li]) {
            if (rides.has(w) || w === b) continue;
            rides.set(w, rides.get(u) + 1);
            hop.set(w, u === origin ? w : hop.get(u));
            board.set(w, u === origin ? b : board.get(u));
            queue.push(w);
          }
        }
      }
    }
    // a short walk from where you get off gets you there too
    for (const w of queue) {
      if (w === origin) continue;
      for (const n of near.get(w)) {
        if (rides.has(n)) continue;
        rides.set(n, rides.get(w));
        hop.set(n, hop.get(w));
        board.set(n, board.get(w));
      }
    }
    const m = new Map();
    for (const [g, n] of rides) if (g !== origin && n > 0 && !near.get(origin).includes(g)) m.set(g, { hop: hop.get(g), board: board.get(g), changes: n - 1 });
    table.set(origin, m);
  }
  return table;
}

export function pickWeighted(r, items, weight) {
  let total = 0;
  for (const it of items) total += weight(it);
  if (total <= 0) return items[Math.floor(r() * items.length)];
  let x = r() * total;
  for (const it of items) { x -= weight(it); if (x <= 0) return it; }
  return items[items.length - 1];
}

function grow(st, s, n) {
  const r = st.rand;
  const tiles = catchmentTiles(s.x, s.y, reachOf(s));
  const mult = reachMult(st, s) * growthSpeed(st); // a station that reaches many jobs grows faster, a dead end slower (and free build has its own speed)
  if (!mult) return;
  for (let k = 0; k < n; k++) {
    const i = tiles[Math.floor(r() * tiles.length)];
    if (r() > 0.07 * lotAppeal(st, i) * mult) continue; // a boulevard draws new building, a highway's noise keeps it away
    const d = DISTRICTS[st.grid[i]];
    if (!d || d.kind === "park" || !isOpenDistrict(st, st.grid[i]) || st.landmark[i] >= 0 || st.zone[i] !== ZONE.LOT || hasSurfaceTrack(st, i) || stationAt(st, i % W, (i / W) | 0) || st.level[i] >= 3 || st.depots?.some((dp) => dp.bus && dp.x === i % W && dp.y === ((i / W) | 0))) continue; // (not on a bus garage's lot)
    const homes0 = tileRes(st, i), jobs0 = tileJobs(st, i);
    // a new building (or now and then a rebuild) decides what it is: shops right by the station,
    // otherwise whatever the neighbourhood is short of
    if (st.use && (!st.level[i] || r() < 0.2)) {
      const byStation = Math.abs((i % W) - s.x) + Math.abs(((i / W) | 0) - s.y) <= 1;
      const short = (s.jobs ?? 0) / Math.max(1, (s.res ?? 0) + (s.jobs ?? 0)) < shopShare(d) * 0.9;
      const promenade = lotAppeal(st, i) > 1 && r() < 0.4; // shops and cafés like a promenade
      // a dear lot, rebuilt, goes to offices and shops: the people who lived there are priced out
      const dear = st.level[i] && landValue(st, i) > 1.7 && r() < 0.35 && !useOf(st, i);
      st.use[i] = (byStation ? r() < 0.75 : short || promenade || dear) ? 1 : 0;
      if (dear && st.use[i]) { st.pricedOut = (st.pricedOut ?? 0) + 1; if (st.pricedOut % 12 === 1) emit(st, { type: "news", text: `Rents are rising in ${DISTRICTS[st.grid[i]].name}: another block of flats turns into offices and shops, and its tenants move out to cheaper districts.` }); }
    }
    st.level[i]++;
    st.levelVer = (st.levelVer ?? 0) + 1;
    (st.grownLv ??= new Uint8Array(W * H))[i]++; // the network built this storey: it needs the network
    if (st.shopClosed?.[i]) delete st.shopClosed[i];
    logGrowth(st, i, 1);
    const dHomes = Math.round(tileRes(st, i) - homes0), dJobs = Math.round(tileJobs(st, i) - jobs0);
    s.grown ??= { homes: 0, jobs: 0, storeys: 0, shops: 0 };
    s.grown.homes += Math.max(0, dHomes); s.grown.jobs += Math.max(0, dJobs); s.grown.storeys++;
    if (st.level[i] === 1 && useOf(st, i)) s.grown.shops++;
    emit(st, { type: "grow", i, level: st.level[i], use: useOf(st, i), homes: dHomes, jobs: dJobs, station: s.id });
  }
}

function arrive(st, v, line, sid) {
  // passengers wait at the station as a whole, whichever platform the vehicle uses
  const s = headOf(st, sid);
  if (!s) return;
  const here = s.id;
  const spec = VEHICLES[v.type];
  const lvl = stationLevel(s);
  let paid = 0, n = 0, changing = 0;
  const routes = routesNow(st);
  const cut = rivalCut(st, s); // a rival's buses take some of the riders here
  v.load = v.load.filter((p) => {
    if (p.dest === here || ((p.hop ?? p.dest) === here && walkClose(st, here, p.dest))) {
      paid += p.fare;
      n++;
      // the fare, shared between every line the rider took (for each line's books)
      const legs = p.legs ? [...p.legs, line.id] : [line.id];
      for (const id of legs) { const q = id === line.id ? line : lineById(st, id); if (q) q.fareNow = (q.fareNow ?? 0) + (p.fare * cut) / legs.length; }
      if (p.event && p.leg === "there") { const e = st.happenings?.find((q) => q.uid === p.event); if (e) e.served++; }
      if (p.trip) { const l = st.links?.find((q) => q.id === p.trip); const fare = l ? linkFare(l) : 0; st.money += fare; st.intercityEarned = (st.intercityEarned ?? 0) + fare; if (l) l.carried = (l.carried ?? 0) + 1; }
      return false;
    }
    if ((p.hop ?? p.dest) === here) {
      // change lines here: wait for the next leg
      const next = routes.get(here)?.get(p.dest);
      // the next line may call at a stop round the corner: walk over there
      const at = next?.board && next.board !== here ? headOf(st, next.board) ?? s : s;
      // people changing lines squeeze onto a crowded platform; only on a packed one do some give up
      const squeeze = at.waiting.length < stationLevel(at).cap * 1.5 || (at.overflow = (at.overflow ?? 0) + OVERFLOW_LOSS) < 1;
      if (!squeeze) at.overflow -= 1;
      if (next && squeeze) {
        (p.legs ??= []).push(line.id);
        p.hop = next.hop;
        p.t0 = st.t;
        p.changes = (p.changes ?? 0) + 1;
        if (at !== s) p.walked = (p.walked ?? 0) + 1;
        at.waiting.push(p);
        changing++;
      } else { st.gaveUp++; lostWhy(st, next ? "change-full" : "change-noroute"); }
      return false;
    }
    return true;
  });
  line.alighted = (line.alighted ?? 0) + n + changing; // everyone this line carried to a stop
  if (n) {
    paid *= cut;
    st.money += paid;
    st.earned += paid;
    st.delivered += n;
    s.served += n;
    emit(st, { type: "coin", station: here, amount: paid, n });
    grow(st, s, n);
  }
  if (changing) {
    st.transfers = (st.transfers ?? 0) + changing;
    emit(st, { type: "transfer", station: here, n: changing });
  }
  const onLine = new Set(line.stations.map((id) => groupOf(st, id)));
  onLine.delete(here);
  // off duty: "Not in service", nobody new gets on, it heads for the depot once empty
  const room = lineResting(st, line) ? 0 : spec.cap - v.load.length;
  let boarded = 0;
  if (room > 0) {
    s.waiting = s.waiting.filter((p) => {
      if (boarded < room && onLine.has(p.hop ?? p.dest)) { v.load.push(p); boarded++; return false; }
      return true;
    });
  }
  v.dwell = lvl.dwell;
  if (s.portal) {
    // off the map and back: away for the trip, and paying for it
    const link = st.links?.find((q) => q.id === line.intercity);
    v.dwell = awayHours(st, link ?? {}, v.type) * GAME_HOUR;
    v.away = true;
    if (link) { const c = railTripCost(link.to); st.money -= c; st.runCost = (st.runCost ?? 0) + c; link.costs = (link.costs ?? 0) + c; }
  }
  else v.away = false;
  v.trips++;
  emit(st, { type: "arrive", vehicle: v.id, station: sid, off: n, on: boarded });
}

/** Point and travel direction along a line's tile path (straight segments, tile units). */
function pathAt(line, s, dir) {
  const L = line.length;
  const c = Math.max(0, Math.min(L, s));
  const k = Math.min(L - 1, Math.floor(c));
  const a = line.path[k], b = line.path[k + 1] ?? a;
  const f = c - k;
  const dx = (b[0] - a[0]) * dir, dy = (b[1] - a[1]) * dir;
  // extrapolate past the ends so a vehicle at a terminus keeps its full length
  const over = s - c;
  // lv: 0 on the street, 1 on the tunnel level, in between on a ramp
  const lv = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * f;
  return { x: a[0] + (b[0] - a[0]) * f + (b[0] - a[0]) * over, y: a[1] + (b[1] - a[1]) * f + (b[1] - a[1]) * over, dx, dy, lv };
}

/** Sample points along a vehicle's body, tail to head. Kept until the vehicle moves (or its line or
 * type changes): the same inputs give the same points, so this only saves the work. */
const bodyCache = new WeakMap(); // vehicle -> { pos, dir, path, type, pts, box }
function bodyEntry(st, v) {
  const line = lineById(st, v.line);
  const path = line?.path;
  const c = bodyCache.get(v);
  if (c && c.pos === v.pos && c.dir === v.dir && c.path === path && c.type === v.type && c.len === line?.length) return c;
  let pts = [];
  if (path && line.length >= 1) {
    const len = VEHICLES[v.type].len;
    const n = Math.max(2, Math.ceil(len / 0.25));
    for (let i = 0; i <= n; i++) pts.push(pathAt(line, v.pos - v.dir * (len / 2) + v.dir * (len * i) / n, v.dir));
  }
  // its bounding box, to rule it out quickly when it's nowhere near
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; }
  const e = { pos: v.pos, dir: v.dir, path, type: v.type, len: line?.length, pts, box: [x0, y0, x1, y1] };
  bodyCache.set(v, e);
  return e;
}
export function bodyPoints(st, v) { return bodyEntry(st, v).pts; }
/** How far point (x, y) is from vehicle o's body at the nearest (a quick lower bound, in tiles). */
export function farFrom(st, o, x, y) {
  const [x0, y0, x1, y1] = bodyEntry(st, o).box;
  return Math.max(x0 - x, x - x1, 0) + Math.max(y0 - y, y - y1, 0);
}

/** Is there room for this vehicle centred at position s on its line? */
function spotFree(st, v, line, s) {
  const len = VEHICLES[v.type].len;
  const c = pathAt(line, s, 1);
  const boat = VEHICLES[v.type].kind === "ferry";
  for (const o of st.vehicles) {
    if (o === v || o.depot || o.stalled || (VEHICLES[o.type]?.kind === "ferry") !== boat) continue;
    const oLen = VEHICLES[o.type].len;
    for (const q of bodyPoints(st, o)) {
      if (Math.abs(q.lv - c.lv) >= 0.5) continue; // one on the street, one in the tunnel below
      if (Math.abs(q.x - c.x) + Math.abs(q.y - c.y) < len / 2 + oLen / 4 + FOLLOW_GAP + 0.6) return false;
    }
  }
  return true;
}

/** How far this vehicle may move before running into the one ahead in its lane. */
function roomAhead(st, v, line, want) {
  return roomAndBlocker(st, v, line, want).room;
}
/** The vehicle holding this one up (for the UI and for debugging), or null. */
export function blockerOf(st, v) {
  const line = lineById(st, v.line);
  if (!line?.path || v.depot) return null;
  const r = roomAndBlocker(st, v, line, 4);
  return r.room < 0.1 ? r.by : null;
}
function roomAndBlocker(st, v, line, want) {
  const len = VEHICLES[v.type].len;
  const head = pathAt(line, v.pos + v.dir * (len / 2), v.dir);
  if (!head.dx && !head.dy) return { room: want, by: null };
  let room = want, by = null;
  const boat = VEHICLES[v.type].kind === "ferry";
  for (const o of st.vehicles) {
    if (o === v || o.stalled || o.depot || (VEHICLES[o.type]?.kind === "ferry") !== boat) continue;
    if (farFrom(st, o, head.x, head.y) > room + 0.5) continue; // nowhere near: can't be in the way
    for (const q of bodyPoints(st, o)) {
      if (q.dx !== head.dx || q.dy !== head.dy) continue; // other lane or crossing traffic
      if (Math.abs(q.lv - head.lv) >= 0.5) continue; // one on the street, one in the tunnel below
      const rx = q.x - head.x, ry = q.y - head.y;
      const along = rx * head.dx + ry * head.dy;
      const lat = Math.abs(rx * head.dy - ry * head.dx);
      if (lat > 0.3 || along < -0.05) continue;
      // side by side where two tracks merge: the vehicle that's been running longer goes first
      // (otherwise both see the other as "ahead" and wait forever)
      if (along < 0.05 && o.id > v.id) continue;
      const r = Math.max(0, along - FOLLOW_GAP);
      if (r < room) { room = r; by = o.id; }
    }
  }
  return { room, by };
}

function moveVehicle(st, v, dt) {
  const line = lineById(st, v.line);
  if (!line || line.broken || !line.path) { v.stalled = true; return; }
  v.stalled = false;
  // a new vehicle on its way from the depot to its line: it drives the way out, then waits at the
  // stop like any vehicle in the depot until there's room to start
  if (v.trip) {
    const top = (VEHICLES[v.type]?.speed ?? 2) * 0.6;
    v.speed = Math.min(top, (v.speed ?? 0) + 1.2 * dt);
    v.trip.pos += v.speed * dt;
    if (v.trip.pos >= v.trip.length) { v.trip = null; v.speed = 0; }
    return;
  }
  const resting = lineResting(st, line) || strikeStops(st, v);
  if (v.depot && resting) { v.resting = true; return; }
  v.resting = false;
  // the line's hours are over: finish at the next stop once everyone is off, then back to the depot
  if (resting && !v.depot && v.dwell > 0 && !v.load.length && !v.broken) {
    v.depot = true;
    v.resting = true;
    v.speed = 0;
    return;
  }
  if (v.depot) {
    // try every stop on the line, starting with the planned one
    const order = [...line.stops.keys()].sort((a, b) => Math.abs(line.stops[a] - v.pos) - Math.abs(line.stops[b] - v.pos));
    for (const k of order) {
      const s = line.stops[k];
      if (line.loop && k === line.stops.length - 1) continue;
      const at = pathAt(line, s, 1), ti = idx(Math.round(at.x), Math.round(at.y));
      if (st.vehicles.some((o) => o.waitJ === ti)) continue; // don't block a busy junction from the depot
      if (spotFree(st, v, line, s)) { v.pos = s; v.dir = k === line.stops.length - 1 && !line.loop ? -1 : 1; v.depot = false; v.dwell = 1; break; }
    }
    return;
  }
  if (v.broken > 0) {
    v.broken -= dt;
    v.speed = 0;
    if (v.broken <= 0) { v.broken = 0; v.cond = Math.max(v.cond ?? 1, 0.45); emit(st, { type: "repaired", vehicle: v.id, line: v.line }); }
    return;
  }
  if (v.dwell > 0) { v.dwell -= dt; v.speed = 0; return; }
  if (v.away) v.away = false; // back from the trip beyond the edge
  const spec = VEHICLES[v.type];
  const { accel, brake } = drivingOf(spec);

  // which stop are we heading for? (turn round at the ends, wrap round on loops)
  let k = -1;
  for (let guard = 0; guard < 2; guard++) {
    k = -1;
    if (v.dir > 0) k = line.stops.findIndex((p) => p > v.pos + 1e-6);
    else for (let j = line.stops.length - 1; j >= 0; j--) if (line.stops[j] < v.pos - 1e-6) { k = j; break; }
    if (k >= 0) break;
    if (line.loop) v.pos = 0;
    else { v.dir = -v.dir; v.speed = 0; }
  }
  if (k < 0) return;
  const target = line.stops[k];
  const dist = Math.abs(target - v.pos);

  // the fastest we may go right now: line speed, slower round bends,
  // and slow enough to stop in time for the platform or the vehicle ahead
  let limit = spec.speed;
  const curveSpeed = Math.min(spec.speed, spec.curve ?? CURVE_BY_KIND[spec.kind] ?? CURVE_SPEED); // tilting trains take bends faster
  for (const c of line.turns ?? []) {
    const d = (c - v.pos) * v.dir; // distance to the corner's centre, ahead if positive
    if (d < -0.6 || d > 4) continue;
    const toCurve = Math.max(0, d - 0.5);
    limit = Math.min(limit, Math.sqrt(curveSpeed * curveSpeed + 2 * brake * toCurve));
  }
  limit *= st.weatherSlow ?? 1; // snow slows everything down
  if (line.ferry && iceOn(st)) limit *= ICE_SLOW; // ferries break their way through the ice
  let boosted = false;
  if (!line.ferry) {
    const at = pathAt(line, v.pos, v.dir), ti = idx(Math.round(at.x), Math.round(at.y));
    if (at.lv < 0.5) {
      limit *= congestionAt(st, ti); // and so do cars
      if (st.works?.length && worksAt(st, ti)) limit *= WORKS_SLOW; // and the roadworks
      // a train in the street (built before railway was a thing) crawls along it
      if (NEEDS_RAIL.has(spec.kind) && trackKind(st, ti) === "street") limit = Math.min(limit, STREET_CRAWL);
    }
    // high-speed trains open up on high-speed track, and on viaducts and in tunnels (nothing crosses there)
    if (spec.hs && (at.lv > 0.5 || at.lv < -0.5 || st.fast?.[ti])) { limit *= HS_BOOST; boosted = true; }
  }
  limit = Math.min(limit, Math.sqrt(2 * brake * dist) + 0.12);
  // a train looks 4 tiles ahead for what it may have to stop for, which tops it out at about
  // 3 tiles a second; a high-speed train on high-speed track looks further and goes faster
  let room = roomAhead(st, v, line, boosted ? 4 * HS_BOOST * HS_BOOST : 4);
  const box = line.ferry ? null : junctionHold(st, v, line);
  const waitJ = box && box.room < 0.08 ? box.j : null;
  if (waitJ !== v.waitJ) v.waitSince = waitJ == null ? null : st.t;
  v.waitJ = waitJ;
  v.waitWhy = waitJ != null ? box.why : null; // for the diagnostics: what it's waiting for
  v.waitBy = waitJ != null ? box.by : null;
  if (box) room = Math.min(room, box.room);
  limit = Math.min(limit, Math.sqrt(2 * brake * Math.max(0, room - 0.03)));

  const prev = v.speed ?? 0;
  // pull away gently: the push builds up over half a second instead of jumping to full (no jerk)
  const push = Math.min(accel, (v.push ?? 0) + (accel / JERK_TIME) * dt);
  let speed = prev + push * dt;
  if (speed > limit) speed = Math.max(limit, prev - brake * 1.6 * dt); // brake firmly but not instantly
  v.push = speed > prev + 1e-6 ? push : 0;
  speed = Math.max(0, Math.min(speed, limit + 0.02));
  if (dist < 0.08) speed = Math.max(speed, 0.25); // creep the last bit onto the stop mark
  let stepLen = Math.min(speed * dt, dist, room);
  v.pos += v.dir * stepLen;
  v.speed = stepLen / dt;
  // wear and tear: worn vehicles sometimes break down where they stand
  v.cond = Math.max(0, (v.cond ?? 1) - stepLen * WEAR * SEASONS[seasonOf(st)].wear);
  if (v.cond < BREAK_BELOW && stepLen > 0 && (st.rand ?? Math.random)() < (BREAK_BELOW - v.cond) * 0.03 * dt) {
    v.broken = GAME_HOUR * 1.5;
    v.breakdowns = (v.breakdowns ?? 0) + 1;
    st.breakdowns = (st.breakdowns ?? 0) + 1;
    emit(st, { type: "breakdown", vehicle: v.id, line: v.line });
  }
  v.queued = room < 0.08 && v.speed < 0.05;
  // how much of the time it spends stuck behind another (smoothed over half a minute)
  v.qSm = (v.qSm ?? 0) + ((v.queued || v.waitJ != null ? 1 : 0) - (v.qSm ?? 0)) * Math.min(1, dt / 30);
  if (dist - stepLen < 1e-4) {
    v.pos = target;
    v.speed = 0;
    arrive(st, v, line, stopStation(line, k));
    holdForTimetable(st, v, line, k);
  }
}

const CURVE_SPEED = 1.3; // tiles per second through a 90° bend
/** Long, heavy trains take a bend slower than a tram: high speed only pays on long straight runs. */
const CURVE_BY_KIND = { metro: 1.1, train: 0.9 };
const STREET_CRAWL = 0.8; // tiles per second for a metro or train stuck on street track
const HS_BOOST = 1.45; // how much faster a high-speed train runs where the track lets it
const JERK_TIME = 0.5; // seconds for the pull-away push to build up to full
/** Acceleration and braking, in tiles/s². Long trains are heavier and gentler. */
const DRIVING = { tram: { accel: 1.3, brake: 1.7 }, metro: { accel: 1.1, brake: 1.5 }, bus: { accel: 1.0, brake: 1.5 }, train: { accel: 0.8, brake: 1.2 }, ferry: { accel: 0.45, brake: 0.6 } };
function drivingOf(spec) {
  const base = DRIVING[spec.kind] ?? DRIVING.train;
  return { accel: spec.accel ?? base.accel, brake: base.brake };
}

let routeCache = null, routeAt = -1;
/** The journey planner, refreshed about once a second. */
export function routesNow(st) {
  if (routeAt < 0 || Math.abs(st.t - routeAt) > 1 || routeCache?.st !== st || routeCache.lines !== st.lines.length + st.vehicles.length * 1000) {
    routeCache = { st, table: routeTable(st), lines: st.lines.length + st.vehicles.length * 1000 };
    routeAt = st.t;
  }
  return routeCache.table;
}

export function step(st, dt) {
  if (!st.rand) attachRandom(st);
  topUp(st); // creative mode: money without end
  st.t += dt;
  const r = st.rand;

  const wage = wageOf(st);
  const auto = new Set(st.lines.filter((l) => l.driverless).map((l) => l.id)); // driverless lines run cheaper
  const runBy = new Map(); // what each line costs to run, for its books
  for (const v of st.vehicles) { if (v.resting) continue; const c = VEHICLES[v.type].run * wage * (auto.has(v.line) ? DRIVERLESS_RUN : 1) * dt; st.money -= c; st.runCost = (st.runCost ?? 0) + c; runBy.set(v.line, (runBy.get(v.line) ?? 0) + c); }
  for (const l of st.lines) { const c = runBy.get(l.id); if (c) l.runNow = (l.runNow ?? 0) + c; }
  for (const l of st.links ?? []) { const c = linkRunCost(l) * dt / GAME_HOUR; st.money -= c; st.runCost = (st.runCost ?? 0) + c; }
  runFreight(st, dt);

  const routes = routesNow(st);
  { const t = traffic.get(st); if (!t || st.t - t.at > TRAFFIC_EVERY || t.key !== trafficKey(st)) updateTraffic(st); }
  st.rushNow = rushFactor(st);
  const now = timeOf(st);
  const demand = demandAt(now.hour, now.weekend);
  const price = priceEffect(st.pricing, now.hour, now.weekend);
  const museum = museumStops(st);
  const live = runHappenings(st, now);
  const weather = live.find((e) => e.slow);
  // the ploughs out (you paid for them): the snow slows things half as much
  st.weatherSlow = weather ? (st.plough === weather.uid ? 1 - (1 - weather.slow) / 2 : weather.slow) : 1;
  st.weather = weatherOf(weather);
  const weatherBoost = weather?.demand ?? 1;
  for (const s of st.stations) {
    if (!isHead(s)) continue; // extra platforms share their station's crowd
    const dests = routes.get(s.id);
    if (!dests || !dests.size) { s.acc = 0; continue; }
    const lvl = stationLevel(s);
    const options = [...dests.keys()].map((id) => stationById(st, id)).filter(Boolean);
    const board = (dest, purpose, extra = {}) => {
      const route = dests.get(dest.id);
      const at = route.board && route.board !== s.id ? stationById(st, route.board) ?? s : s; // walk to a nearby stop if need be
      if (at.waiting.length >= stationLevel(at).cap) {
        // a packed platform: about three in ten turn round and walk (the rest squeeze on later)
        s.overflow = (s.overflow ?? 0) + OVERFLOW_LOSS;
        if (s.overflow >= 1) { s.overflow -= 1; st.gaveUp++; s.lost = (s.lost ?? 0) + 1; lostWhy(st, "full"); }
        s.angry = (s.angry ?? 0) + 0.2;
        return;
      }
      // where this stop's riders go, and where that stop's come from (for the station page)
      const oh = headOf(st, s.id) ?? s, dh = headOf(st, dest.id) ?? dest;
      (oh.flowOut ??= {})[dh.id] = (oh.flowOut[dh.id] ?? 0) + 1;
      (dh.flowIn ??= {})[oh.id] = (dh.flowIn[oh.id] ?? 0) + 1;
      at.waiting.push({ dest: dest.id, hop: route.hop, t0: st.t, fare: Math.round(fareBase(st, s, dest) * price.fareMult * (st.mode === "career" ? CAREER_FARE * (CITY.fare ?? 1) : 1)), hue: Math.floor(r() * 360), purpose, ...extra });
    };
    // who sets off from here right now: commuters from homes, commuters from offices, day-trippers
    const flows = stationFlows(s, demand);
    s.acc += flows.total * (now.weekend && museum.has(s.id) ? 1.33 : 1) * lvl.draw * price.demandMult * weatherBoost * eraDemand(st) * SEASONS[seasonOf(st)].demand * (oilCrisis(st) ? 1.15 : 1) * ((st.history?.boostUntil ?? 0) > st.t ? 1.2 : 1) * dt;
    while (s.acc >= 1) {
      s.acc -= 1;
      const x = r() * flows.total;
      const purpose = x < flows.hw ? "work" : x < flows.hw + flows.wh ? "home" : "fun";
      const base = purpose === "work" ? (q) => q.jobs + 2 : purpose === "home" ? (q) => q.res + 2 : (q) => (q.fun ?? 0) * 3 + q.jobs * 0.4 + q.res * 0.2 + 2;
      // trips that need changes are a bit less popular
      const weight = (q) => (base(q) + (purpose === "fun" && museum.has(q.id) ? 8 : 0)) / (1 + 0.7 * dests.get(q.id).changes);
      board(pickWeighted(r, options, weight), purpose);
    }
    // intercity travellers: arriving at the terminal, and heading to it from everywhere else
    for (const l of st.links ?? []) {
      if (l.mode === "freight") continue; // goods, not people
      const term = terminalOf(st, l.mode);
      const units = linkUnits(st, l);
      if (!term || !units) continue;
      const m = LINK_MODES[l.mode];
      s.tacc ??= {};
      const toTerminal = options.find((q) => q.id === term.id);
      let rate = 0, targets = null, arriving = false;
      if (s.id === term.id) { rate = m.flow * units * demand.total / 1.2; targets = options; arriving = true; }
      else if (toTerminal) { const heads = Math.max(1, st.stations.filter(isHead).length - 1); rate = (m.flow * units * demand.total / 1.2) / heads; targets = [toTerminal]; }
      if (!targets?.length || rate <= 0) continue;
      s.tacc[l.id] = (s.tacc[l.id] ?? 0) + rate * dt;
      while (s.tacc[l.id] >= 1) {
        s.tacc[l.id] -= 1;
        const dest = arriving ? pickWeighted(r, targets, (q) => q.jobs + (q.fun ?? 0) * 2 + q.res * 0.5 + 2) : targets[0];
        if (arriving) { const fare = linkFare(l); st.money += fare; st.intercityEarned = (st.intercityEarned ?? 0) + fare; l.carried = (l.carried ?? 0) + 1; }
        board(dest, "travel", arriving ? { from: l.to } : { trip: l.id });
      }
    }
    // event crowds: everybody heads for the event, then home again afterwards
    s.eacc ??= {};
    for (const e of live) {
      if (!e.district) continue;
      let rate = 0, targets = null, leg = "there";
      if (st.t < e.end && s.d !== e.district) {
        targets = options.filter((q) => q.d === e.district);
        rate = 0.0015 * e.mult * (s.res + s.jobs * 0.3) * price.demandMult;
      } else if (st.t >= e.end && s.d === e.district) {
        targets = options.filter((q) => q.d !== e.district);
        const hosts = Math.max(1, st.stations.filter((q) => isHead(q) && q.d === e.district).length);
        rate = e.served / (2 * GAME_HOUR) / hosts; // the crowd that came goes home over two hours
        leg = "home";
      }
      if (!targets?.length || rate <= 0) continue;
      s.eacc[e.uid] = (s.eacc[e.uid] ?? 0) + rate * dt;
      while (s.eacc[e.uid] >= 1) {
        s.eacc[e.uid] -= 1;
        const dest = pickWeighted(r, targets, leg === "home" ? (q) => q.res + 2 : (q) => (q.fun ?? 0) * 2 + q.jobs + 2);
        board(dest, leg === "home" ? "home" : "fun", { event: e.uid, leg });
      }
    }
    const before = s.waiting.length;
    // first come, first under the roof
    const dry = st.weather === "rain" ? roofFits(s) : Infinity;
    s.waiting = s.waiting.filter((p, i) => st.t - p.t0 < lvl.patience * (i < dry ? 1 : RAIN_PATIENCE));
    const left = before - s.waiting.length;
    if (left) {
      st.gaveUp += left;
      lostWhy(st, "waited", left);
      s.angry = (s.angry ?? 0) + left;
      s.lost = (s.lost ?? 0) + left;
      emit(st, { type: "grumpy", station: s.id, n: left });
    }
  }

  for (const v of st.vehicles) moveVehicle(st, v, dt);

  if (Math.floor(st.t) !== Math.floor(st.t - dt)) {
    for (const s of st.stations) if (s.angry) s.angry = s.angry < 0.05 ? 0 : s.angry * 0.85;
    st.jam ??= {};
    for (const k of Object.keys(st.jam)) { st.jam[k] *= 0.9; if (st.jam[k] < 0.05) delete st.jam[k]; }
    for (const v of st.vehicles) if (v.waitJ != null) st.jam[v.waitJ] = (st.jam[v.waitJ] ?? 0) + 1;
    growCity(st);
    runRequests(st);
    runHistory(st);
    runWorks(st);
    runStrikes(st);
    advanceEra(st);
    if (Math.floor(st.t) % 5 === 0) updateModes(st);
    for (const s of st.stations) updateCatchment(st, s);
    checkGoals(st);
  }

  // a new day: interest on debt. A new week: the report, the council's grant and verdict.
  if (Math.floor(st.t / DAY) !== Math.floor((st.t - dt) / DAY)) newDay(st);
  if (Math.floor(st.t / WEEK) !== Math.floor((st.t - dt) / WEEK)) { closeWeek(st); emit(st, { type: "month", month: monthOf(st), season: seasonOf(st) }); }

  if (Math.floor(now.hour) === 2 && st._serviceDay !== now.day) { st._serviceDay = now.day; nightService(st); }

  // hourly ledger for the stats panel
  const hourKey = now.day * 24 + Math.floor(now.hour);
  st.hourly ??= [];
  let cur = st.hourly[st.hourly.length - 1];
  if (!cur || cur.key !== hourKey) {
    if (cur) emit(st, { type: "hour", hour: Math.floor(now.hour), day: now.day });
    cur = { key: hourKey, day: now.day, hour: Math.floor(now.hour), earned: 0, riders: 0, gaveUp: 0, startEarned: st.earned, startRiders: st.delivered, startGaveUp: st.gaveUp };
    st.hourly.push(cur);
    if (st.hourly.length > 48) st.hourly.shift();
  }
  cur.earned = st.earned - cur.startEarned;
  cur.riders = st.delivered - cur.startRiders;
  cur.gaveUp = st.gaveUp - cur.startGaveUp;
}
