// Beyond the city: Centralen and the airport, intercity and regional trains on your own track,
// goods trains from the freight yard, and the airlines. Split out of world.js; world.js
// re-exports all of it.
import { CITIES, CITY, DISTRICTS, H, W } from "./map.js";
import { ABOVE, DAY, ERAS, GAME_HOUR, HAS, MAX_PLATFORM, SURFACE, UNDER, VEHICLES, bitsAt, buyVehicle, createLine, districtBuilt, emit, eraDemand, groupOf, headOf, idx, isOpenDistrict, lineById, placeStation, runningLines, stationById, updateCatchment, updateLine } from "./world.js";

// ---------------------------------------------------------------- connecting cities: Centralen, airports, intercity links
// Name one station your city's Centralen and you can open intercity rail to other cities. Build the
// airport (from 1950) and you can open flights. Each service brings travellers to your terminal who
// ride your network into town, and sends people from all over town to the terminal. Every traveller
// your network carries pays an intercity fare.
export const CENTRAL_COST = 20000;
export const AIRPORT_COST = 90000;
export const LINK_MODES = {
  rail: { name: "Intercity rail", unit: "train", perKm: 250, service: 30000, run: 2500, fare: 180, flow: 0.9, era: 1, needs: "central" },
  air: { name: "Flights", unit: "plane", base: 60000, service: 45000, run: 4200, fare: 320, flow: 0.8, era: 2, needs: "airport" },
};
/** Distance between two cities in km (roughly as the train goes). */
export const CITY_KM = { stockholm: { goteborg: 470, malmo: 610 }, goteborg: { stockholm: 470, malmo: 270 }, malmo: { stockholm: 610, goteborg: 270 } };
export const terminalOf = (st, mode) => stationById(st, mode === "air" ? st.airport : st.central) ?? null;

export function setCentral(st, id) {
  const s = headOf(st, id);
  if (!s) return { ok: false, reason: "That station is gone." };
  if (st.central === s.id) return { ok: false, reason: `${s.name} already is your Centralen.` };
  if (st.money < CENTRAL_COST) return { ok: false, reason: "Not enough money." };
  st.money -= CENTRAL_COST;
  st.spent += CENTRAL_COST;
  st.central = s.id;
  // the routes out of town now start here; any that can't (no railway from here to their edge) say so
  const stranded = [];
  for (const l of st.links ?? []) {
    const line = l.mode === "rail" ? routeLine(st, l) : null;
    if (!line) continue;
    const portal = line.stations.map((id) => stationById(st, id)).find((q) => q?.portal);
    if (!portal || !updateLine(st, line.id, [s.id, portal.id]).ok) stranded.push(line.name);
  }
  emit(st, { type: "central", station: s.id });
  return { ok: true, station: s, stranded };
}
export function canBuildAirport(st) {
  const ap = CITY.airport;
  if (!ap) return { ok: false, reason: "This city has no airport site." };
  if (st.airport && stationById(st, st.airport)) return { ok: false, reason: "You already have an airport." };
  if (st.mode === "career" && (st.era ?? 1) < LINK_MODES.air.era) return { ok: false, reason: `Passenger flights start in ${ERAS[LINK_MODES.air.era - 1].year}.` };
  if (!isOpenDistrict(st, ap.district)) return { ok: false, reason: `${ap.name} is in ${DISTRICTS[ap.district].name}, which isn't part of your city yet.` };
  if (st.money < AIRPORT_COST) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: AIRPORT_COST };
}
/** The airport: a terminal station on its own stub of track, for your lines to reach. */
export function buildAirport(st) {
  const c = canBuildAirport(st);
  if (!c.ok) return c;
  const ap = CITY.airport;
  const i = idx(ap.x, ap.y);
  st.track[i] |= HAS;
  if (st.level[i]) st.level[i] = 0;
  const d = ap.district;
  const s = { id: st.nextId++, x: ap.x, y: ap.y, name: ap.name, d, waiting: [], acc: 0, res: 0, jobs: 0, fun: 0, served: 0, under: false, group: null, platform: 1, airport: true };
  s.group = s.id;
  st.stations.push(s);
  st.airport = s.id;
  st.money -= c.cost;
  st.spent += c.cost;
  updateCatchment(st, s);
  emit(st, { type: "airport", station: s.id });
  return { ok: true, station: s };
}
export function linkCost(st, to, mode) {
  const m = LINK_MODES[mode];
  return mode === "rail" ? Math.round(((CITY_KM[CITY.id]?.[to] ?? 500) * m.perKm) / 1000) * 1000 : m.base;
}
export function canOpenLink(st, to, mode) {
  if (mode === "air") return canOpenRoute(st, to);
  const m = LINK_MODES[mode];
  if (to === CITY.id) return { ok: false, reason: "That's this city." };
  if (st.links?.some((l) => l.to === to && l.mode === mode)) return { ok: false, reason: "You already run that." };
  if (st.mode === "career" && (st.era ?? 1) < m.era) return { ok: false, reason: `${m.name} start in ${ERAS[m.era - 1].year}.` };
  if (m.needs === "central" && !terminalOf(st, "rail")) return { ok: false, reason: "First name a station your Centralen (Station tab)." };
  if (m.needs === "airport" && !terminalOf(st, "air")) return { ok: false, reason: "Build the airport first." };
  const cost = linkCost(st, to, mode) + m.service;
  if (st.money < cost) return { ok: false, reason: `Not enough money (${cost.toLocaleString("sv-SE")} kr with the first ${m.unit}).` };
  return { ok: true, cost };
}
export function openLink(st, to, mode) {
  if (mode === "air") return openRoute(st, to);
  const c = canOpenLink(st, to, mode);
  if (!c.ok) return c;
  st.links ??= [];
  st.nextLink = (st.nextLink ?? 0) + 1;
  const l = { id: st.nextLink, to, mode, services: 1, carried: 0, opened: st.t };
  st.links.push(l);
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "link-open", link: l });
  return { ok: true, link: l };
}
/** Run one more (or one fewer) train or plane on a link. */
export function setServices(st, linkId, delta) {
  const l = st.links?.find((q) => q.id === linkId);
  if (!l) return { ok: false };
  const m = LINK_MODES[l.mode];
  if (l.mode === "air") return { ok: false, reason: "Buy or sell aircraft for flights (Air routes, in the City tab)." };
  if (delta > 0) {
    if (l.services >= 6) return { ok: false, reason: "That's as many as the line can take." };
    if (st.money < m.service) return { ok: false, reason: "Not enough money." };
    st.money -= m.service; st.spent += m.service;
    l.services++;
  } else if (l.services > 0) { l.services--; st.money += Math.round(m.service / 2); }
  return { ok: true, link: l };
}

// ---------------------------------------------------------------- intercity and regional trains: real trains on your track
// Open a route from your Centralen to a town or city off the map: it needs railway reaching the map
// edge on that side. A portal station goes on the edge, and a line runs from Centralen out to it.
// Trains you buy for the route run on your own track (high-speed track, viaducts and tunnels make
// them quicker), leave the map at the portal, and are away for the trip there and back. Seats a day
// (each train's seats × round trips a day) up to how many want to travel, brings travellers into
// town at Centralen and takes them out from all over it; each pays a fare that grows with the
// distance. A high-speed train only runs flat out away from town if the line out of the city is
// high-speed too (high-speed track, viaducts or tunnels for most of the way to the edge).
export const RAIL_DEST = {
  stockholm: {
    sodertalje: { name: "Södertälje", km: 36, pop: 0.55, side: "S", regional: true },
    uppsala: { name: "Uppsala", km: 70, pop: 0.9, side: "N", regional: true },
    vasteras: { name: "Västerås", km: 110, pop: 0.6, side: "W", regional: true },
    norrkoping: { name: "Norrköping", km: 160, pop: 0.55, side: "S" },
    sundsvall: { name: "Sundsvall", km: 380, pop: 0.4, side: "N" },
    goteborg: { name: "Göteborg", km: 470, pop: 1, side: "W" },
    oslo: { name: "Oslo", km: 530, pop: 0.6, side: "W" },
    malmo: { name: "Malmö", km: 610, pop: 0.85, side: "S" },
  },
  goteborg: {
    kungsbacka: { name: "Kungsbacka", km: 28, pop: 0.5, side: "S", regional: true },
    boras: { name: "Borås", km: 65, pop: 0.7, side: "E", regional: true },
    trollhattan: { name: "Trollhättan", km: 75, pop: 0.55, side: "N", regional: true },
    malmo: { name: "Malmö", km: 270, pop: 0.8, side: "S" },
    oslo: { name: "Oslo", km: 290, pop: 0.6, side: "N" },
    copenhagen: { name: "Copenhagen", km: 320, pop: 0.7, side: "S" },
    stockholm: { name: "Stockholm", km: 470, pop: 1, side: "E" },
  },
  malmo: {
    lund: { name: "Lund", km: 18, pop: 0.9, side: "N", regional: true },
    copenhagen: { name: "Copenhagen", km: 40, pop: 1, side: "W", regional: true },
    ystad: { name: "Ystad", km: 60, pop: 0.4, side: "E", regional: true },
    helsingborg: { name: "Helsingborg", km: 60, pop: 0.7, side: "N", regional: true },
    goteborg: { name: "Göteborg", km: 270, pop: 0.8, side: "N" },
    stockholm: { name: "Stockholm", km: 610, pop: 1, side: "N" },
    hamburg: { name: "Hamburg", km: 530, pop: 0.5, side: "S" },
  },
};
export const RAIL_DEMAND = 1200; // travellers a day each way on the busiest route
// Of those, the share who come into town by your network (the rest are met by car, or walk from
// the station): it keeps intercity income a good earner next to the city's own lines, not the lot
export const RAIL_SCALE = 0.12;
/** What a round trip beyond the edge costs: crew, power and track charges, by the km. */
export const railTripCost = (to) => Math.round(((railDest(to)?.km ?? 200) * 2 * 4) / 10) * 10;
const railDest = (to) => RAIL_DEST[CITY.id]?.[to];
export const railFare = (to) => Math.round((60 + (railDest(to)?.km ?? 200) * 0.45) / 5) * 5;
export const railRouteFee = (to) => Math.round((15000 + (railDest(to)?.km ?? 200) * 60) / 1000) * 1000;
/** A train's speed in km/h, from its speed on the map. */
export const trainKmh = (type) => Math.round((VEHICLES[type]?.speed ?? 3) * 40);
/** The line of a route, and the share of its way to the edge that's fast (high-speed track, viaduct, tunnel). */
export function routeLine(st, l) { return l.line != null ? lineById(st, l.line) : null; }
export function fastShare(st, l) {
  const line = routeLine(st, l);
  if (!line?.path?.length) return 0;
  let fast = 0;
  for (const [x, y, lv] of line.path) if (lv || st.fast?.[idx(x, y)]) fast++;
  return fast / line.path.length;
}
/** Hours a train of this type is away beyond the edge, there and back. */
export function awayHours(st, l, type) {
  const d = railDest(l.to);
  let kmh = trainKmh(type);
  if (VEHICLES[type]?.hs && fastShare(st, l) < 0.5) kmh = Math.min(kmh, 160); // held back by a slow line out of town
  return (2 * (d?.km ?? 200)) / kmh;
}
/** Round trips a day for one train: in service 17 hours, each trip the time away, the run across town and an hour's turnaround. */
export const RAIL_SERVICE_HOURS = 17;
export function railTripsPerDay(st, l, type) {
  const line = routeLine(st, l);
  const tiles = line?.path?.length ?? 10;
  const onMap = (2 * tiles) / Math.max(0.5, VEHICLES[type]?.speed ?? 3) / GAME_HOUR;
  return RAIL_SERVICE_HOURS / (awayHours(st, l, type) + onMap + 1);
}
/**
 * How much your city draws travellers in and out: its size (how much of the map is open), how well
 * Centralen is served (local lines calling there), and whether a line links the airport and
 * Centralen (an airport express helps both trains and flights).
 */
export function cityPull(st) {
  const open = (st.open ?? Object.keys(DISTRICTS)).length, all = Object.keys(DISTRICTS).length || 1;
  const size = 0.7 + 0.45 * (open / all);
  const central = st.central != null ? groupOf(st, st.central) : null;
  const local = runningLines(st);
  const callAt = (g) => local.filter((l) => l.stations.some((id) => groupOf(st, id) === g));
  const conn = central == null ? 1 : Math.min(1.4, 1 + 0.08 * callAt(central).length);
  const ap = st.airport != null ? groupOf(st, st.airport) : null;
  const airLink = central != null && ap != null && callAt(central).some((l) => l.stations.some((id) => groupOf(st, id) === ap));
  return { size, conn, airLink, link: airLink ? 1.15 : 1 };
}
/** What a rail route carries: seats a day, travellers who want to go, and those it takes (each way). */
export function railLoad(st, l) {
  const d = railDest(l.to);
  const line = routeLine(st, l), cut = !line || line.broken || !line.stations.includes(st.central);
  const trains = cut ? [] : st.vehicles.filter((v) => v.line === l.line);
  const seats = Math.round(trains.reduce((a, v) => a + (VEHICLES[v.type]?.cap ?? 0) * railTripsPerDay(st, l, v.type), 0));
  const eraMul = st.mode === "career" ? [0.5, 0.65, 0.85, 1][(st.era ?? 1) - 1] : 1;
  const pull = cityPull(st);
  const demand = Math.round((d?.pop ?? 0.6) * RAIL_DEMAND * eraMul * (d?.regional ? 1.2 : 1) * pull.size * pull.conn * pull.link);
  return { seats, demand, carried: Math.min(seats, demand), trains: trains.length, cut };
}
/** The map edge tiles on a side that have track running off the map. */
function edgeTracks(st, side) {
  const out = [];
  const tiles = side === "N" ? [...Array(W).keys()].map((x) => [x, 0]) : side === "S" ? [...Array(W).keys()].map((x) => [x, H - 1]) : side === "W" ? [...Array(H).keys()].map((y) => [0, y]) : [...Array(H).keys()].map((y) => [W - 1, y]);
  for (const [x, y] of tiles) for (const lv of [SURFACE, ABOVE, UNDER]) if (bitsAt(st, idx(x, y), lv) & HAS) out.push([x, y, lv]);
  return out;
}
export function canOpenRail(st, to) {
  const d = railDest(to);
  if (!d) return { ok: false, reason: "No trains go there from here." };
  if (st.links?.some((l) => l.to === to && l.mode === "rail")) return { ok: false, reason: "You already run trains there." };
  const central = terminalOf(st, "rail");
  if (!central) return { ok: false, reason: "First make a station your Centralen (Station tab)." };
  if (!edgeTracks(st, d.side).length) return { ok: false, reason: `Lay railway to the ${{ N: "north", S: "south", E: "east", W: "west" }[d.side]} edge of the map first: ${d.name} is that way.` };
  if (st.money < railRouteFee(to)) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: railRouteFee(to) };
}
/** Open a rail route: a portal on the edge (or the one already there) and a line from Centralen to it. */
export function openRail(st, to) {
  const c = canOpenRail(st, to);
  if (!c.ok) return c;
  const d = railDest(to), central = terminalOf(st, "rail");
  let line = null, portal = null, made = null;
  for (const [x, y, lv] of edgeTracks(st, d.side)) {
    portal = st.stations.find((q) => q.portal && q.x === x && q.y === y) ?? null;
    if (!portal) {
      const money = st.money;
      const r = placeStation(st, x, y, lv);
      st.money = money; // the portal comes with the route fee
      if (!r.ok) continue;
      portal = r.station;
      made = portal;
      Object.assign(portal, { portal: true, name: `→ ${d.name}`, plenOld: MAX_PLATFORM, res: 0, jobs: 0, fun: 0 });
    }
    const lr = createLine(st, [central.id, portal.id]);
    if (lr.ok) { line = lr.line; break; }
    if (made) { st.stations = st.stations.filter((q) => q !== made); made = null; }
  }
  if (!line) return { ok: false, reason: `Your railway to the edge doesn't connect to ${central.name}. Join them with track (trains need railway, not street track).` };
  st.links ??= [];
  st.nextLink = (st.nextLink ?? 0) + 1;
  const l = { id: st.nextLink, to, mode: "rail", line: line.id, carried: 0, opened: st.t };
  line.intercity = l.id;
  line.name = d.name;
  st.links.push(l);
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "link-open", link: l });
  return { ok: true, link: l, line };
}
export function buyTrainFor(st, linkId, type) {
  const l = st.links?.find((q) => q.id === linkId && q.mode === "rail");
  if (!l?.line) return { ok: false, reason: "That route is gone." };
  if (VEHICLES[type]?.kind !== "train") return { ok: false, reason: "Intercity routes take trains." };
  return buyVehicle(st, l.line, type);
}
export function closeRail(st, linkId) {
  const l = st.links?.find((q) => q.id === linkId && (q.mode === "rail" || q.mode === "freight"));
  if (!l) return { ok: false };
  const line = routeLine(st, l);
  if (line) {
    for (const v of st.vehicles.filter((q) => q.line === line.id)) st.money += Math.round((VEHICLES[v.type]?.cost ?? 0) / 2);
    st.vehicles = st.vehicles.filter((q) => q.line !== line.id);
    st.lines = st.lines.filter((q) => q !== line);
    // the portal goes when no route uses it any more
    for (const p of st.stations.filter((q) => q.portal)) if (!st.lines.some((q) => q.stations.includes(p.id))) st.stations = st.stations.filter((q) => q !== p);
  }
  st.links = st.links.filter((q) => q !== l);
  return { ok: true };
}

// ---------------------------------------------------------------- freight: goods trains from your freight yard
// Make a station near the jobs (the harbour, the works, the offices' deliveries) your freight yard,
// lay railway from it to a map edge, and open a freight route: goods trains carry the district's
// goods out of town. Each tonne pays, every round trip costs like an intercity trip, and the goods
// a train takes don't go by lorry: fewer delivery vans clog that district's streets.
export const YARD_COST = 15000;
export const FREIGHT_RATE = 30; // kr a tonne
const FREIGHT_PER_JOB = 22; // tonnes a day of goods for each unit of a district's jobs
export function setYard(st, id) {
  const s = headOf(st, id);
  if (!s || s.portal || s.bus || s.ferry || s.airport) return { ok: false, reason: "That can't be a freight yard." };
  if (st.yard === s.id) return { ok: false, reason: `${s.name} already is your freight yard.` };
  if (st.money < YARD_COST) return { ok: false, reason: "Not enough money." };
  st.money -= YARD_COST;
  st.spent += YARD_COST;
  st.yard = s.id;
  for (const l of st.links ?? []) {
    const line = l.mode === "freight" ? routeLine(st, l) : null;
    const portal = line?.stations.map((id) => stationById(st, id)).find((q) => q?.portal);
    if (line && portal) updateLine(st, line.id, [s.id, portal.id]);
  }
  emit(st, { type: "news", text: `${s.name} is your freight yard. Lay railway from it to the edge of the map and open freight routes in the City tab.` });
  return { ok: true, station: s };
}
/** Goods a day the yard's district sends out, and what your freight trains carry of it. */
export function freightLoad(st, l) {
  const yard = st.yard != null ? stationById(st, st.yard) : null;
  const line = routeLine(st, l), cut = !yard || !line || line.broken || !line.stations.includes(yard.id);
  const trains = cut ? [] : st.vehicles.filter((v) => v.line === l.line);
  // a goods train carries about three times its seats in tonnes
  const capacity = Math.round(trains.reduce((a, v) => a + (VEHICLES[v.type]?.cap ?? 0) * 3 * railTripsPerDay(st, l, v.type), 0));
  const d = yard ? DISTRICTS[yard.d] : null;
  const built = yard ? districtBuilt(st)[yard.d]?.jobs ?? 1 : 1;
  const others = (st.links ?? []).filter((q) => q.mode === "freight").length || 1;
  const demand = d ? Math.round((d.jobs * built * FREIGHT_PER_JOB * eraDemand(st)) / others) : 0;
  return { capacity, demand, carried: Math.min(capacity, demand), trains: trains.length, cut };
}
/** How much of each district's lorry traffic the freight trains take off the streets (0–0.7). */
export function freightRelief(st) {
  const out = {};
  const yard = st.yard != null ? stationById(st, st.yard) : null;
  if (!yard) return out;
  let carried = 0, demand = 0;
  for (const l of st.links ?? []) if (l.mode === "freight") { const f = freightLoad(st, l); carried += f.carried; demand += f.demand; }
  if (demand > 0) out[yard.d] = Math.min(0.7, (carried / demand) * 0.7);
  return out;
}
export function canOpenFreight(st, to) {
  const d = railDest(to);
  if (!d) return { ok: false, reason: "No goods trains go there from here." };
  if (st.links?.some((l) => l.to === to && l.mode === "freight")) return { ok: false, reason: "You already run goods trains there." };
  if (st.yard == null || !stationById(st, st.yard)) return { ok: false, reason: "First make a station your freight yard (Station tab)." };
  if (!edgeTracks(st, d.side).length) return { ok: false, reason: `Lay railway to the ${{ N: "north", S: "south", E: "east", W: "west" }[d.side]} edge of the map first: ${d.name} is that way.` };
  const fee = Math.round(railRouteFee(to) * 0.6 / 1000) * 1000;
  if (st.money < fee) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: fee };
}
export function openFreight(st, to) {
  const c = canOpenFreight(st, to);
  if (!c.ok) return c;
  const d = railDest(to), yard = stationById(st, st.yard);
  let line = null, made = null;
  for (const [x, y, lv] of edgeTracks(st, d.side)) {
    let portal = st.stations.find((q) => q.portal && q.x === x && q.y === y) ?? null;
    if (!portal) {
      const money = st.money;
      const r = placeStation(st, x, y, lv);
      st.money = money;
      if (!r.ok) continue;
      portal = made = r.station;
      Object.assign(portal, { portal: true, name: `→ ${d.name}`, plenOld: MAX_PLATFORM, res: 0, jobs: 0, fun: 0 });
    }
    const lr = createLine(st, [yard.id, portal.id]);
    if (lr.ok) { line = lr.line; break; }
    if (made) { st.stations = st.stations.filter((q) => q !== made); made = null; }
  }
  if (!line) return { ok: false, reason: `Your railway to the edge doesn't connect to ${yard.name}. Join them with railway.` };
  st.links ??= [];
  st.nextLink = (st.nextLink ?? 0) + 1;
  const l = { id: st.nextLink, to, mode: "freight", line: line.id, carried: 0, opened: st.t };
  line.intercity = l.id;
  line.freight = true;
  line.name = `Goods to ${d.name}`;
  st.links.push(l);
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "link-open", link: l });
  return { ok: true, link: l, line };
}
export function buyFreightTrain(st, linkId, type) {
  const l = st.links?.find((q) => q.id === linkId && q.mode === "freight");
  if (!l?.line) return { ok: false, reason: "That route is gone." };
  if (VEHICLES[type]?.kind !== "train") return { ok: false, reason: "Goods go by train." };
  return buyVehicle(st, l.line, type);
}
/** Paid as the goods go: a little every step, for what the freight trains carry. */
export function runFreight(st, dt) {
  for (const l of st.links ?? []) {
    if (l.mode !== "freight") continue;
    const f = freightLoad(st, l);
    if (!f.carried) continue;
    const pay = (f.carried * FREIGHT_RATE * dt) / DAY;
    st.money += pay;
    st.earned += pay;
    st.freightEarned = (st.freightEarned ?? 0) + pay;
    l.carried = (l.carried ?? 0) + (f.carried * dt) / DAY;
  }
}

// ---------------------------------------------------------------- airlines: routes, and the aircraft that fly them
// From the airport you open routes (domestic, Nordic, Europe, long-haul) and buy aircraft for each.
// A route carries as many travellers a day as its planes have seats for (seats × round trips, which
// depend on the distance and the plane's speed), up to how many people want to fly there. Fares grow
// with the distance; every plane costs its running cost by the hour, full or not.
export const AIRCRAFT = {
  scandia: { name: "Saab 90 Scandia", short: "Scandia", kind: "prop", seats: 32, range: 1500, speed: 400, cost: 40000, era: 2, size: 0.72, engines: 2 },
  dc6: { name: "Douglas DC-6", short: "DC-6", kind: "prop", seats: 70, range: 6500, speed: 500, cost: 90000, era: 2, size: 0.98, engines: 4 },
  caravelle: { name: "Sud Aviation Caravelle", short: "Caravelle", kind: "tailjet", seats: 80, range: 2300, speed: 780, cost: 120000, era: 3, size: 0.92, engines: 2 },
  b747: { name: "Boeing 747", short: "747", kind: "jumbo", seats: 416, range: 13000, speed: 900, cost: 450000, era: 3, size: 1.7, engines: 4 },
  saab340: { name: "Saab 340", short: "Saab 340", kind: "prop", seats: 34, range: 1700, speed: 500, cost: 50000, era: 4, size: 0.66, engines: 2 },
  atr72: { name: "ATR 72", short: "ATR 72", kind: "prop", seats: 70, range: 1500, speed: 510, cost: 80000, era: 4, size: 0.82, engines: 2 },
  a220: { name: "Airbus A220", short: "A220", kind: "jet", seats: 130, range: 5700, speed: 830, cost: 160000, era: 4, size: 1.02, engines: 2 },
  a320: { name: "Airbus A320", short: "A320", kind: "jet", seats: 180, range: 6100, speed: 830, cost: 200000, era: 4, size: 1.12, engines: 2 },
  a350: { name: "Airbus A350", short: "A350", kind: "jet", seats: 325, range: 15000, speed: 900, cost: 400000, era: 4, size: 1.5, engines: 2 },
};
export const PLANE_RUN = 10; // kr an hour for each seat, flying or waiting
export const AIR_SCALE = 0.25; // of the seats sold, the share who travel on into town by your network
export const AIR_DEMAND = 600; // travellers a day each way on the most popular routes
export const TRAVELLERS_PER_UNIT = 150; // a day each way: one old-style "service"
/** Where you can fly: km from Stockholm, Göteborg and Malmö, how popular it is, and which way it lies (degrees, east = 0, south = 90). */
export const AIR_DEST = {
  stockholm: { name: "Stockholm", region: "Sweden", km: [0, 400, 520], pop: 1, dir: -40 },
  goteborg: { name: "Göteborg", region: "Sweden", km: [400, 0, 230], pop: 1, dir: 200 },
  malmo: { name: "Malmö", region: "Sweden", km: [520, 230, 0], pop: 1, dir: 150 },
  visby: { name: "Visby", region: "Sweden", km: [200, 420, 400], pop: 0.6, dir: 60 },
  umea: { name: "Umeå", region: "Sweden", km: [510, 840, 1000], pop: 0.4, dir: -60 },
  lulea: { name: "Luleå", region: "Sweden", km: [710, 1000, 1150], pop: 0.5, dir: -70 },
  kiruna: { name: "Kiruna", region: "Sweden", km: [960, 1230, 1390], pop: 0.3, dir: -80 },
  oslo: { name: "Oslo", region: "Nordic", km: [420, 260, 510], pop: 0.7, dir: 180 },
  copenhagen: { name: "Copenhagen", region: "Nordic", km: [520, 220, 30], pop: 0.8, dir: 120 },
  helsinki: { name: "Helsinki", region: "Nordic", km: [400, 800, 800], pop: 0.6, dir: 10 },
  berlin: { name: "Berlin", region: "Europe", km: [810, 700, 400], pop: 0.8, dir: 110 },
  amsterdam: { name: "Amsterdam", region: "Europe", km: [1140, 770, 620], pop: 0.7, dir: 140 },
  london: { name: "London", region: "Europe", km: [1440, 1050, 980], pop: 1, dir: 160 },
  paris: { name: "Paris", region: "Europe", km: [1550, 1220, 1060], pop: 0.9, dir: 135 },
  newyork: { name: "New York", region: "World", km: [6300, 6200, 6250], pop: 0.9, dir: 190 },
  bangkok: { name: "Bangkok", region: "World", km: [8300, 8600, 8600], pop: 0.7, dir: 70 },
  tokyo: { name: "Tokyo", region: "World", km: [8200, 8500, 8600], pop: 0.6, dir: 20 },
};
const AIR_CITY = { stockholm: 0, goteborg: 1, malmo: 2 };
/** How far it is from this city to a destination, in km. */
export const airKm = (to) => AIR_DEST[to]?.km[AIR_CITY[CITY.id] ?? 0] ?? CITY_KM[CITY.id]?.[to] ?? 500;
export const destName = (to) => AIR_DEST[to]?.name ?? CITIES[to]?.name ?? to;
/** Opening a route: landing rights and a desk at the other end. */
export const routeFee = (to) => Math.round((25000 + airKm(to) * 8) / 1000) * 1000;
/** A ticket to there. */
export const routeFare = (to) => Math.round(120 + airKm(to) * 0.15);
/** Round trips a day one plane of this type makes on a route this long. */
export function tripsPerDay(type, km) {
  const a = AIRCRAFT[type];
  return Math.max(0.5, Math.min(8, 18 / (2 * (km / a.speed + 0.75))));
}
/** Can this aircraft be bought, and fly this far? */
export function aircraftLock(st, type, to) {
  const a = AIRCRAFT[type];
  if (!a) return "No such aircraft.";
  if (st.mode === "career" && (st.era ?? 1) < a.era) return `Arrives in ${ERAS[a.era - 1].year}.`;
  if (to && airKm(to) > a.range) return `${destName(to)} is ${airKm(to).toLocaleString("sv-SE")} km away: too far for the ${a.short} (${a.range.toLocaleString("sv-SE")} km).`;
  return null;
}
/** What a route carries: seats a day, demand a day, and the travellers it actually brings (each way). */
export function routeLoad(st, l) {
  const km = airKm(l.to);
  const seats = Math.round((l.planes ?? []).reduce((a, p) => a + AIRCRAFT[p.type].seats * tripsPerDay(p.type, km), 0));
  const eraMul = st.mode === "career" ? [0.4, 0.6, 0.85, 1][(st.era ?? 1) - 1] : 1;
  const pull = cityPull(st);
  const demand = Math.round((AIR_DEST[l.to]?.pop ?? 0.8) * AIR_DEMAND * eraMul * pull.size * pull.link);
  return { km, seats, demand, carried: Math.min(seats, demand), full: seats ? Math.min(1, demand / seats) : 0 };
}
/** A link's strength in old-style services: rail by its trains, air by the travellers its planes carry. */
export function linkUnits(st, l) {
  if (l.mode === "freight") return 0;
  if (l.mode === "rail" && l.line != null) return (railLoad(st, l).carried * RAIL_SCALE) / TRAVELLERS_PER_UNIT;
  if (l.mode !== "air") return l.services ?? 0;
  return (routeLoad(st, l).carried * AIR_SCALE) / TRAVELLERS_PER_UNIT;
}
/** Running cost an hour: per train on rail, per seat on the planes. */
export function linkRunCost(l) {
  if (l.mode === "freight") return 0;
  if (l.mode === "rail" && l.line != null) return 0; // its trains pay their own way, like any vehicle
  if (l.mode !== "air") return LINK_MODES[l.mode].run * (l.services ?? 0);
  return (l.planes ?? []).reduce((a, p) => a + AIRCRAFT[p.type].seats * PLANE_RUN, 0);
}
export const linkFare = (l) => (l.mode === "air" ? routeFare(l.to) : l.line != null ? railFare(l.to) : LINK_MODES[l.mode].fare);
export function canOpenRoute(st, to) {
  if (!AIR_DEST[to]) return { ok: false, reason: "No airport there." };
  if (to === CITY.id) return { ok: false, reason: "That's this city." };
  if (!terminalOf(st, "air")) return { ok: false, reason: "Build the airport first." };
  if (st.mode === "career" && (st.era ?? 1) < LINK_MODES.air.era) return { ok: false, reason: `Flights start in ${ERAS[LINK_MODES.air.era - 1].year}.` };
  if (st.links?.some((l) => l.to === to && l.mode === "air")) return { ok: false, reason: "You already fly there." };
  const cost = routeFee(to);
  if (st.money < cost) return { ok: false, cost, reason: "Not enough money." };
  return { ok: true, cost };
}
export function openRoute(st, to) {
  const c = canOpenRoute(st, to);
  if (!c.ok) return c;
  st.links ??= [];
  st.nextLink = (st.nextLink ?? 0) + 1;
  const l = { id: st.nextLink, to, mode: "air", services: 0, planes: [], carried: 0, opened: st.t };
  st.links.push(l);
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "link-open", link: l });
  return { ok: true, link: l };
}
export function buyAircraft(st, linkId, type) {
  const l = st.links?.find((q) => q.id === linkId && q.mode === "air");
  if (!l) return { ok: false, reason: "That route is gone." };
  const lock = aircraftLock(st, type, l.to);
  if (lock) return { ok: false, reason: lock };
  if ((l.planes ?? []).length >= 8) return { ok: false, reason: "The airport has no more slots for that route." };
  const a = AIRCRAFT[type];
  if (st.money < a.cost) return { ok: false, reason: "Not enough money." };
  st.money -= a.cost;
  st.spent += a.cost;
  st.nextPlane = (st.nextPlane ?? 0) + 1;
  l.planes = [...(l.planes ?? []), { id: st.nextPlane, type }];
  l.services = l.planes.length;
  emit(st, { type: "news", text: `A new ${a.name} joins the ${destName(l.to)} route: ${a.seats} seats, and the crew already know the way.` });
  return { ok: true, link: l };
}
export function sellAircraft(st, linkId, planeId) {
  const l = st.links?.find((q) => q.id === linkId && q.mode === "air");
  const p = l?.planes?.find((q) => q.id === planeId);
  if (!p) return { ok: false, reason: "That plane is gone." };
  l.planes = l.planes.filter((q) => q !== p);
  l.services = l.planes.length;
  const refund = Math.round(AIRCRAFT[p.type].cost / 2);
  st.money += refund;
  return { ok: true, refund };
}
export function closeRoute(st, linkId) {
  const l = st.links?.find((q) => q.id === linkId && q.mode === "air");
  if (!l) return { ok: false };
  for (const p of [...(l.planes ?? [])]) sellAircraft(st, l.id, p.id);
  st.links = st.links.filter((q) => q !== l);
  return { ok: true };
}
/** The best plane to fly a route with in this era (for old saves and suggestions): the roomiest that reaches. */
export function suggestAircraft(st, to) {
  const ok = Object.keys(AIRCRAFT).filter((t) => !aircraftLock(st, t, to));
  const { demand } = routeLoad(st, { to, planes: [] });
  // the smallest that fills the demand with one plane, else the biggest
  return ok.sort((a, b) => AIRCRAFT[a].seats - AIRCRAFT[b].seats || AIRCRAFT[b].era - AIRCRAFT[a].era).find((t) => AIRCRAFT[t].seats * tripsPerDay(t, airKm(to)) >= demand) ?? ok[ok.length - 1] ?? null;
}
