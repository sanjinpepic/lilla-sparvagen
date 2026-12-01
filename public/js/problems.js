// The problems list: what's going wrong, and where, with a fix for each (P in the game).
// Split out of world.js; world.js re-exports all of it.
import { DISTRICTS, H, W } from "./map.js";
import { BUS_COST, PLOUGH_COST, STRIKE_KIND_NAME, WORKS_HURRY, settleCost, strikeOn } from "./disruptions.js";
import { BREAK_BELOW, GAME_HOUR, STATION_LEVELS, VEHICLES, catchmentTiles, depotsFor, emit, headOf, idx, inBounds, isHead, isOpenDistrict, isTunnelJunction, isWater, junctionPrioAt, lineById, lineResting, reachOf, reliefPossible, routesNow, stationById, stationLevel, tileFun, tileJobs, tileRes, vehicleLock, vehiclePosition } from "./world.js";

// ---------------------------------------------------------------- problems: what's going wrong, and where
/** Middle of each district, in tile coordinates (for labels and desire lines). */
export const DISTRICT_CENTERS = {};

/**
 * Everything worth fixing right now, worst first:
 * - stations: how full each one is and whether people are giving up
 * - vehicles: ids of vehicles that are (nearly) full
 * - unserved: tiles where people live but no station on a line reaches
 * - desire: busy trips between districts that no line connects
 * - list: a short to-do list for the player
 */
/** How full a line's running vehicles are (0..1). */
function lineLoad(st, l) {
  const vs = st.vehicles.filter((v) => v.line === l.id && !v.depot);
  const cap = vs.reduce((a, v) => a + VEHICLES[v.type].cap, 0);
  return cap ? vs.reduce((a, v) => a + v.load.length, 0) / cap : 1;
}
/**
 * How many more vehicles a packed line needs to run about two-thirds full, and which kind:
 * the same as most of its fleet. { line, type, n, cost }
 */
export const QUEUE_FULL = 0.3; // a line whose vehicles queue this share of the time is full up
export function moreVehicles(st, l, load = lineLoad(st, l)) {
  const vs = st.vehicles.filter((v) => v.line === l.id);
  const count = {};
  for (const v of vs) count[v.type] = (count[v.type] ?? 0) + 1;
  const type = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] ?? (l.ferry ? "ferry_steam" : l.bus ? "bus" : "tram");
  const n = Math.max(1, Math.min(4, Math.ceil(Math.max(1, vs.length) * (load / 0.65 - 1))));
  return { line: l.id, type, n, cost: n * (VEHICLES[type]?.cost ?? 0) };
}
/** A line whose running vehicles spend much of their time queueing behind each other is full up. */
export function lineJammed(st, l) {
  const vs = st.vehicles.filter((v) => v.line === l.id && !v.depot);
  return vs.length >= 3 && vs.reduce((a, v) => a + (v.qSm ?? 0), 0) / vs.length > QUEUE_FULL;
}
/** How much bigger a vehicle has to be to be worth swapping in. */
export const SWAP_GAIN = 1.2;
/**
 * A full-up line can't take more vehicles, but it can take bigger ones: the roomiest of the same
 * kind you can buy now. null when nothing carries at least a fifth more than what runs there.
 * { line, type, n, cost } where cost is after the old ones go back at half price.
 */
export function biggerVehicles(st, l) {
  const vs = st.vehicles.filter((v) => v.line === l.id);
  if (!vs.length) return null;
  const kind = VEHICLES[vs[0].type]?.kind;
  const type = Object.keys(VEHICLES)
    .filter((id) => VEHICLES[id].kind === kind && VEHICLES[id].units === 1 && !vehicleLock(st, id))
    .sort((a, b) => VEHICLES[b].cap - VEHICLES[a].cap || VEHICLES[a].cost - VEHICLES[b].cost)[0];
  if (!type) return null;
  const small = vs.filter((v) => VEHICLES[v.type].kind === kind && VEHICLES[type].cap >= VEHICLES[v.type].cap * SWAP_GAIN);
  if (!small.length) return null;
  const cost = small.reduce((a, v) => a + VEHICLES[type].cost - Math.round(VEHICLES[v.type].cost / 2), 0);
  return { line: l.id, type, n: small.length, cost };
}
/** Swap a line's small vehicles for bigger ones right where they are, passengers and all, as far as the money goes. */
export function swapVehicles(st, lineId, type) {
  const spec = VEHICLES[type], l = lineById(st, lineId);
  if (!spec || !l) return { ok: false, n: 0, reason: "That line isn't running." };
  const lock = vehicleLock(st, type);
  if (lock) return { ok: false, n: 0, reason: lock };
  let n = 0, reason = null;
  for (const v of st.vehicles) {
    if (v.line !== lineId || VEHICLES[v.type].kind !== spec.kind || spec.cap < VEHICLES[v.type].cap * SWAP_GAIN) continue;
    const refund = Math.round(VEHICLES[v.type].cost / 2);
    if (spec.cost - refund > st.money) { reason = "Not enough money for the rest."; break; }
    st.money += refund - spec.cost;
    st.spent += spec.cost;
    v.type = type;
    v.cond = 1;
    n++;
  }
  if (n) emit(st, { type: "news", text: `Line ${l.number} swaps in ${n} roomy ${spec.name}${n === 1 ? "" : "s"}. Same timetable, ${Math.round(spec.cap)} seats and standing each.` });
  return { ok: n > 0, n, reason: n ? reason : reason ?? "Nothing to swap: they're already the biggest you can buy." };
}
export function problemReport(st) {
  const routes = routesNow(st);
  const out = { stations: [], vehicles: [], unserved: [], desire: [], list: [] };
  for (const [i, n] of Object.entries(st.jam ?? {})) {
    if (n < 6) continue;
    const x = Number(i) % W, y = (Number(i) / W) | 0;
    // which lines squeeze through it, and where it is
    const through = st.lines.filter((l) => l.path?.some(([px, py]) => px === x && py === y)).map((l) => l.number).sort((a, b) => a - b);
    // down in a tunnel? (then there are no cars and no stops in the way: signals sort it out)
    const under = st.lines.some((l) => l.path?.some(([px, py, pl]) => px === x && py === y && pl === -1)) && isTunnelJunction(st, x, y);
    const near = st.stations.filter(isHead).sort((a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - (Math.abs(b.x - x) + Math.abs(b.y - y)))[0];
    const where = near && Math.abs(near.x - x) + Math.abs(near.y - y) <= 4 ? ` by ${near.name}` : "";
    const who = through.length > 1 ? `Lines ${through.slice(0, -1).join(", ")} and ${through[through.length - 1]} all squeeze through one junction${where}` : `A busy junction${where}: vehicles keep waiting to get through`;
    // a stop on the junction or right beside it: a tram standing there blocks the way through,
    // priority or not
    const beside = under ? null : st.stations.find((q) => !q.bus && !q.ferry && !q.under && !q.high && Math.abs(q.x - x) + Math.abs(q.y - y) <= 1);
    const fix = under ? (junctionPrioAt(st, x, y) ? "The signals already favour one line here: give it its own tunnel, or favour the busier line" : "Underground (B), the Traffic tool gives the busiest line right of way here")
      : beside ? `Move ${headOf(st, beside.id)?.name ?? beside.name} a tile or two away from the junction: a tram standing at it blocks the way through`
      : through.length > 1 ? "Give one of them its own track (a street over, or a tunnel under), or the busiest line ⭐ priority" : "Give the main line ⭐ priority, or build a second route";
    out.list.push({ kind: "junction", sev: 1 + Math.min(1.5, n / 12) + (through.length > 2 ? 0.4 : 0), x, y, lines: through, text: who, fix, beside: beside?.id ?? null, under });
  }
  out.junctions = Object.keys(st.jam ?? {}).map(Number);
  for (const s of st.stations) {
    if (!isHead(s)) continue;
    const lvl = stationLevel(s);
    const load = s.waiting.length / lvl.cap, angry = s.angry ?? 0;
    const level = load > 0.8 || angry > 2 ? 2 : load > 0.5 || angry > 0.3 ? 1 : 0;
    out.stations.push({ id: s.id, x: s.x, y: s.y, load, angry, level });
    if (level === 2) {
      // the fullest line through it is the one to strengthen
      const through = st.lines.filter((l) => !l.broken && l.stations.some((id) => headOf(st, id)?.id === s.id));
      const busiest = through.map((l) => ({ l, load: lineLoad(st, l) })).sort((a, b) => b.load - a.load)[0];
      // a line already queueing nose to tail gains nothing from more vehicles: quicker boarding, or bigger ones, help instead
      const jammed = busiest && lineJammed(st, busiest.l);
      const next = STATION_LEVELS[(s.tier ?? 0) + 1];
      const upgrade = jammed && next && !next.grand ? { id: s.id, cost: next.cost, name: next.name } : null;
      const swap = jammed && !upgrade ? biggerVehicles(st, busiest.l) : null;
      const buy = busiest && !jammed ? moreVehicles(st, busiest.l, Math.max(load, busiest.load)) : null;
      out.list.push({ kind: "station", sev: 1 + load + Math.min(2, angry * 0.2), x: s.x, y: s.y, id: s.id, buy, upgrade, swap,
        text: `${s.name}: ${s.waiting.length}/${lvl.cap} waiting${angry > 0.3 ? ", people giving up" : ""}`,
        fix: upgrade ? `Line ${busiest.l.number} already queues: make it a ${next.name.toLowerCase()} so people board faster and more fit`
          : swap ? `Line ${busiest.l.number} already queues: swap in bigger ${VEHICLES[swap.type].name}s`
          : jammed ? `Line ${busiest.l.number} already queues: give part of it its own track as a second line`
          : buy ? `Add ${buy.n} to line ${busiest.l.number}${lvl.name === "Hub" ? "" : ", or upgrade the station"}` : lvl.name === "Hub" ? "Add vehicles to its lines" : "Add vehicles, or upgrade the station" });
    }
  }
  for (const l of st.lines) {
    const first = stationById(st, l.stations[0]);
    if (!first) continue;
    if (l.broken) { out.list.push({ kind: "line", sev: 3, x: first.x, y: first.y, line: l.id, text: `Line ${l.number}: track is missing`, fix: "Rebuild the gap (Track tool)" }); continue; }
    const vs = st.vehicles.filter((v) => v.line === l.id && !v.depot);
    if (!vs.length && lineResting(st, l)) continue; // off duty for the night (or the day)
    if (!vs.length) { out.list.push({ kind: "line", sev: 2, x: first.x, y: first.y, line: l.id, text: `Line ${l.number} has no vehicles`, fix: "Buy one in the Lines tab" }); continue; }
    const load = vs.reduce((a, v) => a + v.load.length, 0) / vs.reduce((a, v) => a + VEHICLES[v.type].cap, 0);
    // a line whose vehicles already wait nose to tail has no room for more
    const queued = vs.reduce((a, v) => a + (v.qSm ?? 0), 0) / vs.length;
    const jammed = lineJammed(st, l);
    if (load > 0.85 && !jammed) {
      const buy = moreVehicles(st, l);
      out.list.push({ kind: "line", sev: 1 + load, x: first.x, y: first.y, line: l.id, buy, text: `Line ${l.number}: packed (${Math.round(load * 100)}% full)`, fix: `Add ${buy.n} more ${buy.n === 1 ? "vehicle" : "vehicles"}, or bigger ones` });
    } else if (jammed) {
      const swap = load > 0.7 ? biggerVehicles(st, l) : null;
      const relief = load > 0.7 && reliefPossible(st, l) ? true : undefined; // a metro under it, drafted in one go
      out.list.push({ kind: "line", sev: 1.4 + queued + (load > 0.85 ? 0.5 : 0), x: first.x, y: first.y, line: l.id, queued, swap, relief, text: `Line ${l.number}: its vehicles queue nose to tail (${Math.round(queued * 100)}% of the time)${load > 0.85 ? ", and they're packed" : ""}`, fix: swap ? `More won't fit: swap in bigger ${VEHICLES[swap.type].name}s, or give part of the route its own track` : load > 0.85 ? "More won't fit, and none bigger yet: give part of the route its own track as a second line, or upgrade its busiest stops" : "Too many for the track: sell one or two, or set a timetable so they spread out" });
    }
  }
  if (strikeOn(st)) out.list.unshift({ kind: "strike", sev: 2.2, x: null, y: null, settle: { cost: settleCost(st) }, buses: st.strike.buses ? null : { cost: BUS_COST },
    text: `Strike: half the ${STRIKE_KIND_NAME[st.strike.kind]} are out`, fix: st.strike.buses ? "Replacement buses are running. Settle it to end it now" : "Settle it to end it now, or hire replacement buses" });
  { const storm = (st.happenings ?? []).find((e) => e.slow && e.started && !e.done && st.t < e.end);
    if (storm && st.plough !== storm.uid) out.list.push({ kind: "snow", sev: 1.3, x: null, y: null, plough: { cost: PLOUGH_COST }, text: "Snowstorm: everything runs slower", fix: "Send out the ploughs: the snow slows things half as much" }); }
  for (const w of st.works ?? []) {
    const hit = st.lines.filter((l) => !l.ferry && l.path?.some(([px, py, pl]) => !pl && w.tiles.includes(idx(px, py)))).map((l) => l.number);
    if (!hit.length) continue;
    const hours = Math.max(1, Math.round((w.end - st.t) / GAME_HOUR));
    out.list.push({ kind: "works", sev: 1.2 + hit.length * 0.15, x: w.x, y: w.y, works: w.id, hurry: w.hurried ? null : { id: w.id, cost: WORKS_HURRY },
      text: `Roadworks ${w.where}: ${hit.length > 1 ? `lines ${hit.join(" and ")} crawl` : `line ${hit[0]} crawls`} past the cones`,
      fix: w.hurried ? `The crew is hurrying: done within the hour` : `For another ${hours} ${hours === 1 ? "hour" : "hours"}. Pay the crew to hurry, or wait` });
  }
  out.vehicles = st.vehicles.filter((v) => !v.depot && v.load.length >= VEHICLES[v.type].cap * 0.9).map((v) => v.id);
  out.broken = st.vehicles.filter((v) => v.broken > 0).map((v) => v.id);
  if (st.depots || st.depotRule) for (const l of st.lines) {
    const first = stationById(st, l.stations[0]);
    // with the depot rule (new games) a line without one can't get vehicles at all; buses need a garage
    const rule = !!st.depotRule && !l.intercity && !l.freight;
    if (first && !l.broken && !l.ferry && (!l.bus || rule) && (rule || st.vehicles.some((v) => v.line === l.id)) && !depotsFor(st, l).length)
      out.list.push({ kind: "depot", sev: rule ? 2 : 1.5, x: first.x, y: first.y, line: l.id, text: l.bus ? `Bus line ${l.number} has no depot it can reach` : `Line ${l.number} has no depot`,
        fix: l.bus ? "Put a bus garage on a lot beside a street its buses can reach, or use a tram depot by a street (Depot tool): buses roll out of it" : rule ? "Build one on track joined to the line (Depot tool): its vehicles roll out of it, and get fixed there every night" : "Build one on its track (Depot tool), or its vehicles never get serviced" });
  }
  for (const v of st.vehicles) {
    const l = lineById(st, v.line);
    if (!l) continue;
    const p = vehiclePosition(st, v);
    if (v.broken > 0 && p) out.list.push({ kind: "breakdown", sev: 2.6, x: Math.round(p.x), y: Math.round(p.y), line: l.id, text: `Line ${l.number}: a vehicle broke down`, fix: l.service === false ? "Turn night service back on" : "It's being fixed. Worn vehicles break more" });
    else if ((v.cond ?? 1) < BREAK_BELOW && (l.service === false || (st.depots && !depotsFor(st, l).length)) && p) out.list.push({ kind: "worn", sev: 1.3, x: Math.round(p.x), y: Math.round(p.y), line: l.id, text: `Line ${l.number}: a worn-out vehicle (${Math.round((v.cond ?? 1) * 100)}%)`, fix: "Turn on night service" });
  }

  // homes no line reaches
  const onLine = new Set(st.lines.flatMap((l) => l.stations));
  const covered = new Uint8Array(W * H);
  for (const q of st.stations) {
    if (!onLine.has(q.id)) continue;
    const head = stationById(st, q.group ?? q.id) ?? q;
    for (const i of catchmentTiles(q.x, q.y, reachOf(head))) covered[i] = 1;
  }
  const res = {}, jobs = {}, lonely = {};
  for (let i = 0; i < W * H; i++) {
    const g = st.grid[i];
    if (g === "~" || !isOpenDistrict(st, g)) continue;
    const r = tileRes(st, i);
    res[g] = (res[g] ?? 0) + r;
    jobs[g] = (jobs[g] ?? 0) + tileJobs(st, i) + tileFun(st, i);
    if (r > 0 && !covered[i]) { out.unserved.push(i); lonely[g] = (lonely[g] ?? 0) + r; }
  }
  for (const [d, n] of Object.entries(lonely)) {
    const share = n / (res[d] || 1);
    if (share > 0.5 && res[d] > 200) {
      const c = DISTRICT_CENTERS[d];
      out.list.push({ kind: "unserved", sev: share, x: Math.round(c.x), y: Math.round(c.y), text: `${DISTRICTS[d].name}: ${Math.round(share * 100)}% of homes have no tram`, fix: "Build stations there" });
    }
  }

  // trips people want to make between districts, but can't
  const reach = new Set();
  for (const q of st.stations) {
    if (!isHead(q)) continue;
    for (const id of routes.get(q.id)?.keys() ?? []) { const t = stationById(st, id); if (t) reach.add(q.d + t.d); }
  }
  const open = Object.keys(DISTRICTS).filter((d) => isOpenDistrict(st, d) && res[d] !== undefined);
  const pairs = [];
  for (const a of open) for (const b of open) {
    if (a >= b) continue;
    if (reach.has(a + b) || reach.has(b + a)) continue;
    const ca = DISTRICT_CENTERS[a], cb = DISTRICT_CENTERS[b];
    const dist = Math.hypot(ca.x - cb.x, ca.y - cb.y);
    const w = (res[a] * jobs[b] + res[b] * jobs[a]) / (1 + dist / 12);
    if (w > 0) pairs.push({ from: a, to: b, fx: ca.x, fy: ca.y, tx: cb.x, ty: cb.y, w });
  }
  pairs.sort((x, y) => y.w - x.w);
  const top = pairs.slice(0, 4);
  const maxW = top[0]?.w || 1;
  for (const d of top) {
    d.strength = d.w / maxW;
    out.desire.push(d);
    // water in between? then a ferry is the cheap answer: no bridge, no tunnel
    let wet = 0;
    for (let k = 1; k < 24; k++) { const x = Math.round(d.fx + ((d.tx - d.fx) * k) / 24), y = Math.round(d.fy + ((d.ty - d.fy) * k) / 24); if (inBounds(x, y) && isWater(st, idx(x, y))) wet++; }
    d.water = wet >= 2;
    out.list.push({ kind: "desire", sev: 0.8 + d.strength, x: Math.round((d.fx + d.tx) / 2), y: Math.round((d.fy + d.ty) / 2), text: `${DISTRICTS[d.from].name} ↔ ${DISTRICTS[d.to].name}: no line connects them`, fix: d.water ? "Water in between: a ferry needs no bridge. Put a pier on each shore (Transport ▸ Ferry)" : "Lots of people want this trip" });
  }
  out.list.sort((a, b) => b.sev - a.sev);
  return out;
}
