// A metro under a full street line: when a tram line's vehicles queue nose to tail and no more fit,
// the way out is a second, faster line on its own track. This drafts it in one go: a tunnel under
// the line's route, an underground platform under each of its stops (people change on the spot),
// a depot on a siding past the end, a new metro line and two trains to start it.
// Part of the rules (no graphics); world.js re-exports all of it.
import { H, W } from "./map.js";
import { PRICES, UNDER, VEHICLES, buildTrack, buyVehicle, canPlaceStation, createLine, emit, idx, isWater, lengthenFor, lineById, placeDepot, placeStation, planTrack, platformNeed, streetTilesOn, vehicleLock } from "./world.js";

export const RELIEF_TRAINS = 2;
/** The biggest metro on sale now, or null (and why not). */
export function reliefTrain(st) {
  const metros = Object.keys(VEHICLES).filter((t) => VEHICLES[t].kind === "metro" && !t.includes("+"));
  const open = metros.filter((t) => !vehicleLock(st, t)).sort((a, b) => VEHICLES[b].cap - VEHICLES[a].cap);
  return open.length ? { type: open[0] } : { type: null, reason: metros.length ? vehicleLock(st, metros[0]) : "No metros in this city." };
}
/** Can line lineId have a metro drafted under it? Cheap: for the problems list. */
export function reliefPossible(st, l) {
  return !!l?.path && !l.bus && !l.ferry && !l.freight && !l.intercity && l.path.every(([, , h = 0]) => !h) && !!reliefTrain(st).type;
}
/**
 * The draft: { ok, cost, parts: { tunnel, stations, depot, trains }, route, stops, depot, type } or
 * { ok: false, reason }. The route follows the line from its first stop until it comes back on itself.
 */
export function planRelief(st, lineId, opts = {}) {
  const l = lineById(st, lineId);
  if (!l?.path || l.bus || l.ferry || l.freight || l.intercity) return { ok: false, reason: "Only a tram or train line on the street can get a metro under it." };
  if (l.path.some(([, , h = 0]) => h)) return { ok: false, reason: "Part of this line already runs in a tunnel or up on a viaduct." };
  const train = reliefTrain(st);
  if (!train.type) return { ok: false, reason: train.reason };
  const seen = new Set(), route = [];
  for (const [x, y] of l.path) {
    const i = idx(x, y);
    if (seen.has(i)) break;
    seen.add(i);
    route.push([x, y]);
  }
  if (route.length < 4) return { ok: false, reason: "The line is too short for a metro under it." };
  // the stops, in order, once each
  const stops = [];
  for (const k of l.stops) {
    if (k >= route.length) continue;
    const [x, y] = route[k];
    if (!stops.some(([sx, sy]) => sx === x && sy === y)) stops.push([x, y]);
  }
  // express: both ends and every other stop between (faster, for the long trips)
  if (opts.express && stops.length > 3) {
    const keep = stops.filter((_, k) => k === 0 || k === stops.length - 1 || k % 2 === 0);
    stops.length = 0;
    stops.push(...keep);
  }
  // a siding for the depot: two more tiles straight on past one end
  const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !isWater(st, idx(x, y)) && !seen.has(idx(x, y));
  let siding = null;
  for (const [a, b, atEnd] of [[route[route.length - 1], route[route.length - 2], true], [route[0], route[1], false]]) {
    const dx = a[0] - b[0], dy = a[1] - b[1];
    const s1 = [a[0] + dx, a[1] + dy], s2 = [a[0] + dx * 2, a[1] + dy * 2];
    if (!free(...s1) || !free(...s2)) continue;
    const full = atEnd ? [...route, s1, s2] : [s2, s1, ...route];
    if (planTrack(st, full, "tunnel").ok) { siding = { full, at: s2 }; break; }
  }
  const tiles = siding?.full ?? route;
  const tunnel = planTrack(st, tiles, "tunnel");
  if (!tunnel.ok) return { ok: false, reason: tunnel.reason };
  let stationCost = 0;
  const ok = [];
  for (const [x, y] of stops) {
    // (the platform is checked as it will stand: under the street stop, once the tunnel is there)
    const c = canPlaceStation(st, x, y, UNDER);
    // (before the tunnel is dug the street stop is all there is: the platform goes underneath it)
    if (c.ok || /already a station|track|tunnel/i.test(c.reason ?? "")) { ok.push([x, y]); stationCost += c.cost ?? PRICES.station ?? 0; }
  }
  if (ok.length < 2) return { ok: false, reason: "There's no room for platforms under its stops." };
  const depot = siding ? PRICES.depot : 0;
  const trains = VEHICLES[train.type].cost * RELIEF_TRAINS;
  // platforms long enough for the trains
  stationCost += ok.length * (platformNeed(train.type) - 1) * (PRICES.platform ?? 0);
  const cost = tunnel.cost + stationCost + depot + trains;
  return { ok: true, cost, parts: { tunnel: tunnel.cost, stations: stationCost, depot, trains }, route: tiles, stops: ok, depot: siding?.at ?? null, type: train.type, line: l.number, express: !!opts.express && stops.length < l.stops.length };
}
/** Build the draft: tunnel, platforms, depot, line and trains. Returns { ok, line, cost } or { ok: false, reason }. */
export function buildRelief(st, lineId, opts = {}) {
  const p = planRelief(st, lineId, opts);
  if (!p.ok) return p;
  if (p.cost > st.money) return { ok: false, reason: "Not enough money.", cost: p.cost };
  const before = st.money;
  const t = buildTrack(st, p.route, "tunnel");
  if (!t.ok) return { ok: false, reason: t.reason };
  const ids = [];
  for (const [x, y] of p.stops) {
    const r = placeStation(st, x, y, UNDER);
    if (r.ok) ids.push(r.station.id);
  }
  if (p.depot) placeDepot(st, p.depot[0], p.depot[1]);
  const made = ids.length >= 2 ? createLine(st, ids) : { ok: false, reason: "No room for platforms under its stops." };
  if (!made.ok) return { ok: false, reason: made.reason };
  // the biggest train the platforms can be made long enough for
  const types = [p.type, ...Object.keys(VEHICLES).filter((t) => VEHICLES[t].kind === "metro" && !t.includes("+") && !vehicleLock(st, t)).sort((a, b) => platformNeed(a) - platformNeed(b))];
  const type = types.find((t) => platformNeed(t) <= 1 || lengthenFor(st, made.line.id, t).ok || /already fit/.test(lengthenFor(st, made.line.id, t).reason ?? ""));
  if (type) for (let k = 0; k < RELIEF_TRAINS; k++) buyVehicle(st, made.line.id, type);
  if (p.express) made.line.name = `Express ${made.line.number}`;
  st.reliefs = (st.reliefs ?? 0) + 1;
  emit(st, { type: "news", text: `Line ${made.line.number} opens: a${p.express ? "n express" : ""} metro under line ${p.line}, with ${ids.length} stations. People change between them on the spot.` });
  return { ok: true, line: made.line, cost: before - st.money };
}

// ---------------------------------------------------------------- driverless metros
// From 2002 (or any time in free build) a metro line on its own track, never in a street, can run
// without drivers: platform doors at every station and a control room, then its trains cost much
// less to run. The late game's lever: the wages keep climbing, automation doesn't.
export const DRIVERLESS_RUN = 0.6; // of the usual running cost
export const DRIVERLESS_BASE = 150000, DRIVERLESS_PER_STATION = 20000;
/** Can line l go driverless, and what would it cost? */
export function canDriverless(st, l) {
  if (!l || l.bus || l.ferry || l.freight || l.intercity) return { ok: false, reason: "Only metro and train lines can run without drivers." };
  if (l.driverless) return { ok: false, reason: "It runs without drivers already." };
  if (st.mode === "career" && (st.era ?? 1) < 4) return { ok: false, reason: "Driverless metros come with the new century (2002)." };
  if (!l.path || l.broken) return { ok: false, reason: "The line needs its track first." };
  if (streetTilesOn(st, l) > 0) return { ok: false, reason: "Not with street track on the route: trains without drivers need track of their own." };
  const cost = DRIVERLESS_BASE + DRIVERLESS_PER_STATION * new Set(l.stations).size;
  if (cost > st.money) return { ok: false, reason: "Not enough money.", cost };
  return { ok: true, cost };
}
export function setDriverless(st, lineId) {
  const l = lineById(st, lineId), c = canDriverless(st, l);
  if (!c.ok) return c;
  l.driverless = true;
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "news", text: `Line ${l.number} runs without drivers now: platform doors at every station, and its trains cost far less to run.` });
  return { ok: true, cost: c.cost };
}
