// The city's history in a career (the tram vote, the switch to the right…) and the people of
// the city, who each get to work their own way. Split out of world.js; world.js re-exports all of it.
import { CITY, DISTRICTS, H, W, ZONE } from "./map.js";
import { DISTRICT_CENTERS } from "./problems.js";
import { BIKE_SHARE, CAR_OWNERSHIP, DAY, VEHICLES, emit, groupOf, headOf, pickWeighted, reachOf, routesNow, runningLines, sellVehicle, stationById, walkClose } from "./world.js";

// ---------------------------------------------------------------- history (careers)
// The city lives through real moments as the eras pass:
//   Dagen H (3 September 1967): Sweden switches from driving on the left to the right overnight.
//   The tram vote: Stockholm (1967) and Malmö (1973) chose to scrap their trams for buses;
//     here it's your call. Göteborg kept its trams, and so it does here.
//   The oil crisis (1973): petrol is short, half the cars stay home and more people ride.
//   Spårväg City (2002): trams return to the inner city.
export const oilCrisis = (st) => (st.history?.oilUntil ?? 0) > st.t;
/** Which side traffic keeps to: Sweden drove on the left until Dagen H. */
export const drivesRight = (st) => (st.mode !== "career" ? !(st.history?.dagenAt != null && !st.history.dagenH) : !!st.history?.dagenH || (st.era ?? 1) >= 4);
export const TRAM_VOTE_YEAR = { stockholm: 1967, malmo: 1973, goteborg: 1967 };
export const SCRAP_GRANT = 4000; // per tram, from the council, if you scrap them
// each city's own moments: when (era, days into it), the story, and what it does
//   boost: days of extra riders · carMult: car ownership from now on · money · trust
export const CITY_MOMENTS = {
  stockholm: [
    { id: "tbana", era: 2, after: 0.4, emoji: "🚇", title: "The T-bana's opening day", text: "1 October 1950: Stockholm's first underground line opens and the whole city wants a ride. For two days, more people take your lines.", boost: 2 },
    { id: "djurgardsfarjan", era: 1, after: 3, emoji: "⛴️", title: "The Djurgården ferries", text: "Little steam ferries have crossed Stockholm's water since the 1800s, and Stockholmers love them. The council puts 6 000 kr towards piers of your own.", money: 6000 },
    { id: "citybanan", era: 4, after: 5, emoji: "🚆", title: "Citybanan", text: "A new commuter rail tunnel under the city centre. The council puts 80 000 kr towards your own tunnels.", money: 80000 },
  ],
  goteborg: [
    { id: "tingstad", era: 3, after: 2, emoji: "🚗", title: "The Tingstad tunnel", text: "1968: a road tunnel under the Göta älv opens. Driving to Hisingen is suddenly easy, and more people buy a car.", carMult: 1.1 },
    { id: "alvsnabben", era: 4, after: 2, emoji: "⛴️", title: "Älvsnabben", text: "A quick ferry across the Göta älv, from the old harbour to the new districts on Hisingen. Riders flock to the water for two days, and the council puts 10 000 kr towards piers.", boost: 2, money: 10000 },
    { id: "vastlanken", era: 4, after: 5, emoji: "🚆", title: "Västlänken", text: "A rail tunnel under central Göteborg gets the go-ahead. The council puts 80 000 kr towards your own tunnels.", money: 80000 },
  ],
  malmo: [
    { id: "oresund", era: 4, after: 1, emoji: "🌉", title: "The Öresund bridge", text: "1 July 2000: the bridge to Copenhagen opens. Travellers pour into Malmö for three days, and the council is proud of its trains (trust +10).", boost: 3, trust: 10 },
    { id: "flygbatar", era: 3, after: 2, emoji: "🚤", title: "Hydrofoils to Copenhagen", text: "Fast hydrofoils skim across the Öresund to Copenhagen, and travellers come through Malmö for two days.", boost: 2 },
    { id: "citytunnel", era: 4, after: 6, emoji: "🚆", title: "The City Tunnel", text: "Malmö's City Tunnel opens under the centre, with stations at Triangeln and Hyllie. The council puts 80 000 kr towards your own tunnels.", money: 80000 },
  ],
};
export function runHistory(st) {
  // moments a challenge books ahead
  const b = st.history;
  if (b?.dagenAt != null && !b.dagenH && st.t >= b.dagenAt) { b.dagenH = st.t; b.chaosUntil = st.t + DAY; emit(st, { type: "history", id: "dagenH" }); }
  if (st.mode !== "career") return;
  const h = (st.history ??= {});
  const era = st.era ?? 1;
  if (era >= 3 && h.era3At == null) h.era3At = st.t;
  // the city's own moments
  h.eraAt ??= {};
  if (h.eraAt[era] == null) h.eraAt[era] = st.t;
  h.moments ??= {};
  for (const m of CITY_MOMENTS[CITY.id] ?? []) {
    if (h.moments[m.id] || era < m.era || st.t < (h.eraAt[m.era] ?? st.t) + DAY * m.after) continue;
    h.moments[m.id] = st.t;
    if (m.boost) h.boostUntil = st.t + DAY * m.boost;
    if (m.carMult) h.carMult = (h.carMult ?? 1) * m.carMult;
    if (m.money) st.money += m.money;
    if (m.trust) st.trust = Math.min(100, (st.trust ?? 50) + m.trust);
    emit(st, { type: "history", id: "moment", moment: m });
  }
  // Dagen H, half a day into the new era
  if (era >= 3 && !h.dagenH && st.t >= h.era3At + DAY * 0.5) {
    h.dagenH = st.t;
    h.chaosUntil = st.t + DAY;
    emit(st, { type: "history", id: "dagenH" });
  }
  // the council's tram vote, a day and a half later
  if (era >= 3 && h.dagenH && !h.tramVote && st.t >= h.dagenH + DAY * 1.5) {
    if (CITY.id === "goteborg") {
      h.tramVote = "kept";
      st.trust = Math.min(100, (st.trust ?? 50) + 5);
      emit(st, { type: "history", id: "goteborgKeeps" });
    } else {
      h.tramVote = "pending";
      emit(st, { type: "history", id: "tramVote" });
    }
  }
  // the oil crisis, about a week into the era
  if (era >= 3 && !h.oil && st.t >= h.era3At + DAY * 6) {
    h.oil = st.t;
    h.oilUntil = st.t + DAY * 3;
    emit(st, { type: "history", id: "oil" });
  }
  if (h.oil && !h.oilOver && st.t >= h.oilUntil) { h.oilOver = st.t; emit(st, { type: "history", id: "oilOver" }); }
  // a week into the last era: the career's finale (and you keep playing)
  if (era >= 4 && !h.finale && st.t >= (h.eraAt?.[4] ?? st.t) + DAY * 7) { h.finale = st.t; emit(st, { type: "history", id: "finale" }); }
  // 2002: trams come back, and a city that kept them celebrates
  if (era >= 4 && (h.tramVote === "scrapped" || h.tramVote === "kept") && !h.tramsBack) {
    h.tramsBack = st.t;
    if (h.tramVote === "kept") { st.trust = Math.min(100, (st.trust ?? 50) + 20); st.money += 50000; }
    emit(st, { type: "history", id: h.tramVote === "kept" ? "tramsKept" : "tramsBack" });
  }
}
/** Scrap the trams (the council pays and trusts you more) or keep them (it's annoyed, for now). */
export function decideTramVote(st, keep) {
  const h = (st.history ??= {});
  if (h.tramVote !== "pending") return { ok: false, reason: "There's no vote on." };
  if (keep) {
    h.tramVote = "kept";
    st.trust = Math.max(0, (st.trust ?? 50) - 20);
    return { ok: true, kept: true };
  }
  const trams = st.vehicles.filter((v) => VEHICLES[v.type]?.kind === "tram");
  const grant = trams.length * SCRAP_GRANT;
  for (const v of trams) sellVehicle(st, v.id);
  st.money += grant;
  h.tramVote = "scrapped";
  h.scrapGrant = grant;
  st.trust = Math.min(100, (st.trust ?? 50) + 10);
  return { ok: true, kept: false, sold: trams.length, grant };
}

// ---------------------------------------------------------------- the people of the city
// A handful of named residents per district, each with a home, somewhere to be every day and a
// way of getting there. They make the trip numbers personal: when your network finally connects
// someone's home to their work, they leave the car at home, and the paper hears about it.
export const NAMES = ["Astrid", "Erik", "Karin", "Gustav", "Ingrid", "Olle", "Greta", "Nils", "Elsa", "Sven", "Märta", "Harald", "Signe", "Arvid", "Maja", "Lars", "Britt", "Kalle", "Sigrid", "Bertil", "Ebba", "Johan", "Stina", "Folke", "Tove", "Anders", "Lena", "Oskar", "Ylva", "Per", "Saga", "Hugo", "Alma", "Viktor", "Elin", "Agnes", "Leo", "Freja", "Amira", "Mehmet", "Sara", "Ali", "Selma", "Ture", "Dagny", "Rut"];
const PURPOSES = { work: "work", school: "school", park: "the park", shops: "the shops" };
const PER_DISTRICT = 3;
const FREE_MODES = new Set(["walk", "ride", "bike"]);

/** The nearest station on a running line whose catchment covers (x, y), or null. */
function stationNear(st, x, y, groups) {
  let best = null, bd = Infinity;
  for (const g of groups) {
    const s = stationById(st, g);
    if (!s) continue;
    const d = Math.max(Math.abs(s.x - x), Math.abs(s.y - y));
    if (d <= reachOf(s) && d < bd) { best = g; bd = d; }
  }
  return best;
}
/** A random lot in district d (with a house if we can), as [x, y]. */
export function lotIn(st, d, r, park = false) {
  const tiles = [];
  for (let i = 0; i < W * H; i++) if (st.grid[i] === d && (park ? st.zone[i] !== ZONE.STREET : st.zone[i] === ZONE.LOT)) tiles.push(i);
  if (!tiles.length) return null;
  const i = tiles[Math.floor(r() * tiles.length)];
  return [i % W, (i / W) | 0];
}
/** Keep a few residents in every open district. */
function growResidents(st) {
  const r = st.rand ?? Math.random;
  st.residents ??= [];
  const open = (st.open ?? Object.keys(DISTRICTS)).filter((d) => DISTRICTS[d] && DISTRICT_CENTERS[d]);
  const homes = open.filter((d) => DISTRICTS[d].kind !== "park");
  const pull = (d) => DISTRICTS[d].jobs + (DISTRICTS[d].kind === "park" ? 3 : 0) + 0.5;
  for (const a of homes) {
    let have = st.residents.filter((p) => p.a === a).length;
    for (; have < PER_DISTRICT; have++) {
      const A = DISTRICT_CENTERS[a];
      const dests = open.filter((d) => d !== a);
      if (!dests.length) return;
      const b = pickWeighted(r, dests, (d) => pull(d) / (1 + (Math.abs(DISTRICT_CENTERS[d].x - A.x) + Math.abs(DISTRICT_CENTERS[d].y - A.y)) / 25));
      const kind = DISTRICTS[b].kind;
      const purpose = kind === "park" ? "park" : kind === "old" && r() < 0.5 ? "shops" : r() < 0.15 ? "school" : "work";
      const home = lotIn(st, a, r), dest = lotIn(st, b, r, kind === "park");
      if (!home || !dest) break;
      const used = new Set(st.residents.map((p) => p.name));
      const free = NAMES.filter((n) => !used.has(n));
      const name = (free.length ? free : NAMES)[Math.floor(r() * (free.length || NAMES.length))];
      st.residents.push({ id: (st.nextResident = (st.nextResident ?? 0) + 1), name, a, b, purpose, hx: home[0], hy: home[1], dx: dest[0], dy: dest[1], carDice: r(), bikeDice: r(), mode: null });
    }
  }
}
/** How a resident gets there today, with a line of story. */
export function residentTrip(st, p, routes, groups, lines) {
  const era = st.mode === "career" ? st.era ?? 1 : st.look ?? 4;
  const dist = Math.abs(p.hx - p.dx) + Math.abs(p.hy - p.dy);
  const to = p.purpose === "work" || p.purpose === "school" ? `${PURPOSES[p.purpose]} in ${DISTRICTS[p.b].name}` : `${PURPOSES[p.purpose]} in ${DISTRICTS[p.b].name}`;
  if (dist <= 5) return { mode: "walk", minutes: Math.max(3, dist * 3), text: `walks to ${to}` };
  const home = stationNear(st, p.hx, p.hy, groups), dest = stationNear(st, p.dx, p.dy, groups);
  if (home && dest) {
    const same = home === dest || walkClose(st, home, dest);
    const r = same ? { changes: 0, hop: dest, board: home } : routes.get(home)?.get(dest);
    if (r) {
      const board = r.board ?? home;
      const line = lines.find((l) => l.g.includes(board) && l.g.includes(r.hop)) ?? lines.find((l) => l.g.includes(board));
      const name = (g) => headOf(st, g)?.name ?? "the station";
      const walkFirst = board !== home ? `walks to ${name(board)}, ` : "";
      const ride = line ? `takes ${line.l.bus ? "bus" : "line"} ${line.l.number} from ${name(board)}` : `rides from ${name(board)}`;
      const change = r.changes ? `, changes at ${name(r.hop)}` : "";
      return { mode: "ride", line: line?.l.id, minutes: Math.round(6 + dist * 0.8 + r.changes * 5), text: `${walkFirst}${ride}${change} to ${to}` };
    }
  }
  const why = !home ? `no stop near home in ${DISTRICTS[p.a].name}` : !dest ? `no stop near ${PURPOSES[p.purpose]} in ${DISTRICTS[p.b].name}` : "your lines don't connect them";
  const near = (home ? 1 : 0) + (dest ? 1 : 0); // how close you are to helping them
  if (dist <= 24 && p.bikeDice < BIKE_SHARE[era - 1] * 3) return { mode: "bike", minutes: Math.max(4, dist), text: `cycles to ${to}`, why, near };
  const own = Math.min(0.95, CAR_OWNERSHIP[era - 1] * (oilCrisis(st) ? 0.5 : 1) * (st.history?.carMult ?? 1));
  if (p.carDice < own) return { mode: "car", minutes: Math.round(5 + dist * 0.6), text: era === 1 ? `takes the horse and cart to ${to}` : `drives to ${to}`, why, near };
  return { mode: "stuck", minutes: null, text: `can't get to ${to}`, why, near };
}
/** Work out everyone's trip again; tell the paper when someone gives up their car. */
export function updateResidents(st) {
  growResidents(st);
  const routes = routesNow(st);
  const running = runningLines(st);
  const groups = [...new Set(running.flatMap((l) => l.stations.map((id) => groupOf(st, id))))];
  const lines = running.map((l) => ({ l, g: [...new Set(l.stations.map((id) => groupOf(st, id)))] }));
  for (const p of st.residents ?? []) {
    const t = residentTrip(st, p, routes, groups, lines);
    const was = p.mode;
    Object.assign(p, { mode: t.mode, minutes: t.minutes, text: t.text, why: t.why ?? null, line: t.line ?? null, near: t.near ?? 2 });
    if (was && !FREE_MODES.has(was) && FREE_MODES.has(t.mode)) {
      const from = DISTRICTS[p.a].name;
      const text = was === "car"
        ? (st.era ?? 4) === 1 && st.mode === "career" ? `${p.name} from ${from} sold the horse: now ${t.text}.` : `${p.name} from ${from} left the car at home: now ${t.text}.`
        : `${p.name} from ${from} can finally get there: now ${t.text}.`;
      p.switched = st.t;
      emit(st, { type: "resident", resident: p.id, text });
    }
  }
}
