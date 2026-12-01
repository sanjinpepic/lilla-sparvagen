// Grow Stockholm: the council's requests (link two districts, serve a new quarter…) and the eras,
// 1904 to today. Split out of world.js; world.js re-exports all of it.
import { DISTRICTS, H, W, ZONE } from "./map.js";
import { DISTRICT_CENTERS } from "./problems.js";
import { trafficNow } from "./carflow.js";
import { DAY, HAS, TRUST_BROKEN, TRUST_KEPT, VEHICLES, WEEK, checkArrivals, emit, headOf, pickWeighted, reachOf, stationById, yearOf } from "./world.js";

// ---------------------------------------------------------------- council requests (Grow Stockholm)
// Now and then the council asks for something, with a deadline: link two districts, or serve a new
// place that's being built. Keeping promises builds trust (a bigger weekly grant); breaking them costs it.
export const PLACE_KINDS = [
  { kind: "hospital", emoji: "🏥", jobs: 60, names: ["Nya sjukhuset", "Södersjukhuset", "Barnsjukhuset"] },
  { kind: "arena", emoji: "🏟️", jobs: 45, names: ["Arenan", "Bandyhallen", "Tennisstadion"] },
  { kind: "school", emoji: "🏫", jobs: 35, names: ["Gymnasiet", "Tekniska skolan", "Musikskolan"] },
  { kind: "office park", emoji: "🏢", jobs: 70, names: ["Kontorsparken", "Innovationshuset", "Datahuset"] },
  { kind: "shopping centre", emoji: "🛍️", jobs: 55, names: ["Gallerian", "Marknadshallen", "Torghuset"] },
  { kind: "museum", emoji: "🖼️", jobs: 30, names: ["Spårvägsmuseet", "Konsthallen", "Fotomuseet"] },
];
const requestEvery = () => DAY * 4; // (a function: world.js's DAY isn't set yet while this file loads)

/** Is this tile within reach of a station on a running line? */
function servedTile(st, x, y) {
  const running = new Set(st.lines.filter((l) => !l.broken && st.vehicles.some((v) => v.line === l.id && !v.depot)).flatMap((l) => l.stations));
  return st.stations.some((q) => running.has(q.id) && Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) <= reachOf(headOf(st, q.id) ?? q));
}
/** Is there a running line that stops in both districts? */
export function linked(st, a, b) {
  return st.lines.some((l) => {
    if (l.broken || !st.vehicles.some((v) => v.line === l.id)) return false;
    const ds = new Set(l.stations.map((id) => stationById(st, id)?.d));
    return ds.has(a) && ds.has(b);
  });
}

/** Make up a new request that fits the city as it is now. */
export function makeRequest(st, kind = null) {
  const r = st.rand ?? Math.random;
  const open = st.open ?? Object.keys(DISTRICTS);
  st.nextRequest = (st.nextRequest ?? 0) + 1;
  const id = st.nextRequest;
  const cars = st.mode !== "career" || (st.era ?? 1) >= 2; // traffic requests once cars are on the streets
  const roll = r();
  const want = kind ?? (st.majority?.party === "car" && cars && roll < 0.15 ? "highway" : cars && roll < 0.22 ? "traffic" : cars && roll < 0.34 ? "carfree" : cars && roll < 0.42 ? "promenade" : r() < 0.5 ? "place" : "link");
  if (want === "highway") {
    // the car party wants a fast road into town
    const cands = open.filter((d) => DISTRICTS[d] && ["city", "suburb", "modern"].includes(DISTRICTS[d].kind) && highwayIn(st, d) < AVENUE && streetsIn(st, d) >= 8);
    if (cands.length) {
      const d = cands[Math.floor(r() * cands.length)], name = DISTRICTS[d].name;
      const req = { id, kind: "highway", d, emoji: "🚗", title: `A highway for ${name}`, text: `The car party on the council wants a fast road through ${name}: at least ${AVENUE} tiles of highway. Roads menu. Expect more cars, and the houses beside it won't grow.`, created: st.t, deadline: st.t + DAY * 5, reward: 6000, state: "open" };
      st.requests = [...(st.requests ?? []), req];
      emit(st, { type: "request-new", request: req });
      return req;
    }
  }
  if (want === "promenade") {
    // a busy town district asks for a fine street: a promenade or a boulevard
    const cands = open.filter((d) => ["city", "modern"].includes(DISTRICTS[d]?.kind) && avenueIn(st, d) < AVENUE && streetsIn(st, d) >= 8);
    if (cands.length) {
      const d = cands[Math.floor(r() * cands.length)], name = DISTRICTS[d].name;
      const req = { id, kind: "promenade", d, emoji: "🌳", title: `Give ${name} an avenue`,
        text: `${name} wants a fine street to stroll down: at least ${AVENUE} tiles of promenade or boulevard. Roads menu. The houses along it will grow, too.`,
        created: st.t, deadline: st.t + DAY * 5, reward: 7000, state: "open" };
      st.requests = [...(st.requests ?? []), req];
      emit(st, { type: "request-new", request: req });
      return req;
    }
  }
  if (want === "traffic") {
    // the district with the most cars driving in, town centres first
    const cands = open.filter((d) => DISTRICTS[d] && DISTRICTS[d].kind !== "park").map((d) => ({ d, n: carsInto(st, d) })).filter((q) => q.n >= 60);
    if (cands.length) {
      const pick = pickWeighted(r, cands, (q) => q.n * (["old", "city"].includes(DISTRICTS[q.d].kind) ? 1.6 : 1));
      const base = Math.round(pick.n), target = Math.round(base * 0.7), name = DISTRICTS[pick.d].name;
      const req = { id, kind: "traffic", d: pick.d, base, target, emoji: "🚗", title: `Cut car trips into ${name}`,
        text: `Too many cars squeeze into ${name}. The council wants car trips into it cut by 30%, from ${base} a day to ${target}. Connect it better, paint bus lanes or make streets car-free.`,
        created: st.t, deadline: st.t + DAY * 6, reward: Math.round((8000 + base * 6) / 500) * 500, state: "open" };
      st.requests = [...(st.requests ?? []), req];
      emit(st, { type: "request-new", request: req });
      return req;
    }
  }
  if (want === "carfree") {
    // a busy town district without a car-free street yet, the old town first
    const cands = open.filter((d) => ["old", "city", "modern"].includes(DISTRICTS[d]?.kind) && carFreeIn(st, d) < CARFREE_STREET && streetsIn(st, d) >= 6);
    if (cands.length) {
      const d = pickWeighted(r, cands, (q) => (DISTRICTS[q].kind === "old" ? 3 : 1));
      const name = DISTRICTS[d].name;
      const req = { id, kind: "carfree", d, emoji: "🌳", title: `Make a street in ${name} car-free`,
        text: `Shopkeepers in ${name} want a car-free street: at least ${CARFREE_STREET} tiles of it. Use the Streets tool (0). Make sure people can still get there without a car.`,
        created: st.t, deadline: st.t + DAY * 4, reward: 5000, state: "open" };
      st.requests = [...(st.requests ?? []), req];
      emit(st, { type: "request-new", request: req });
      return req;
    }
  }
  if (want === "link" || want === "traffic" || want === "carfree" || want === "promenade" || want === "highway") {
    // two open districts that no line links yet, the nearer the likelier
    const pairs = [];
    for (const a of open) for (const b of open) {
      if (a >= b || linked(st, a, b)) continue;
      const ca = DISTRICT_CENTERS[a], cb = DISTRICT_CENTERS[b];
      if (!ca || !cb) continue;
      pairs.push({ a, b, w: 1 / (1 + Math.hypot(ca.x - cb.x, ca.y - cb.y)) });
    }
    if (pairs.length) {
      const pick = pickWeighted(r, pairs, (q) => q.w);
      const dist = Math.hypot(DISTRICT_CENTERS[pick.a].x - DISTRICT_CENTERS[pick.b].x, DISTRICT_CENTERS[pick.a].y - DISTRICT_CENTERS[pick.b].y);
      const req = { id, kind: "link", a: pick.a, b: pick.b, emoji: "🤝", title: `Link ${DISTRICTS[pick.a].name} and ${DISTRICTS[pick.b].name}`,
        text: `People keep writing to the council: they want a direct line between ${DISTRICTS[pick.a].name} and ${DISTRICTS[pick.b].name}.`,
        created: st.t, deadline: st.t + DAY * (4 + Math.min(4, dist / 10)), reward: Math.round((5000 + dist * 250) / 500) * 500, state: "open" };
      st.requests = [...(st.requests ?? []), req];
      emit(st, { type: "request-new", request: req });
      return req;
    }
  }
  // a new place in an open district, on a lot nobody serves yet
  const lots = [];
  for (let i = 0; i < W * H; i++) {
    const g = st.grid[i];
    if (g === "~" || !open.includes(g) || st.zone[i] !== ZONE.LOT || st.landmark[i] >= 0 || st.track[i] & HAS || st.places?.some((q) => q.i === i)) continue;
    const x = i % W, y = (i / W) | 0;
    if (servedTile(st, x, y)) continue;
    lots.push(i);
  }
  if (!lots.length) return null;
  const i = lots[Math.floor(r() * lots.length)];
  const k = PLACE_KINDS[Math.floor(r() * PLACE_KINDS.length)];
  const name = k.names[Math.floor(r() * k.names.length)];
  const place = { i, x: i % W, y: (i / W) | 0, kind: k.kind, emoji: k.emoji, name, jobs: k.jobs };
  st.places = [...(st.places ?? []), place];
  st.level[i] = 0;
  const d = DISTRICTS[st.grid[i]].name;
  const req = { id, kind: "place", place: i, x: place.x, y: place.y, emoji: k.emoji, title: `Serve ${name} in ${d}`,
    text: `A new ${k.kind} is going up in ${d}. The council wants a station on a running line within reach of it.`,
    created: st.t, deadline: st.t + DAY * 5, reward: 6000 + Math.round(k.jobs * 60 / 500) * 500, state: "open" };
  st.requests = [...(st.requests ?? []), req];
  emit(st, { type: "request-new", request: req });
  return req;
}

/** Share of trips into a district that can be made without a car (walking, cycling or riding). */
export function carFreeInto(st, d) {
  let free = 0, all = 0;
  for (const p of trafficNow(st).pairs) if (p.b === d) { free += p.walk + p.bike + p.transit; all += p.trips; }
  return all ? free / all : 1;
}
/** Car trips a day into a district right now. */
export function carsInto(st, d) {
  return trafficNow(st).pairs.reduce((a, p) => a + (p.b === d ? p.car : 0), 0);
}
const CARFREE_STREET = 3; // tiles of car-free street the council counts as "a street"
/** Tiles of car-free street in a district. */
export function carFreeIn(st, d) {
  let n = 0;
  if (st.streetRule) for (let i = 0; i < W * H; i++) if (st.streetRule[i] === 2 && st.grid[i] === d) n++;
  return n;
}
const AVENUE = 4; // tiles of promenade or boulevard the council counts as an avenue
/** Tiles of promenade or boulevard in a district. */
export function avenueIn(st, d) {
  let n = 0;
  if (st.roadType) for (let i = 0; i < W * H; i++) if ((st.roadType[i] === 2 || st.roadType[i] === 4) && st.zone[i] === ZONE.STREET && st.grid[i] === d) n++;
  return n;
}
export function highwayIn(st, d) {
  let n = 0;
  if (st.roadType) for (let i = 0; i < W * H; i++) if (st.roadType[i] === 3 && st.zone[i] === ZONE.STREET && st.grid[i] === d) n++;
  return n;
}
const streetsIn = (st, d) => { let n = 0; for (let i = 0; i < W * H; i++) if (st.zone[i] === ZONE.STREET && st.grid[i] === d) n++; return n; };
/** How far along an open request is, for the panel: { now, goal, text }. */
export function requestProgress(st, q) {
  if (q.kind === "traffic") { const now = Math.round(carsInto(st, q.d)); return { now, goal: q.target, frac: Math.max(0, Math.min(1, (q.base - now) / Math.max(1, q.base - q.target))), text: `${now} car trips a day, need ${q.target} or fewer` }; }
  if (q.kind === "highway") { const now = highwayIn(st, q.d); return { now, goal: AVENUE, frac: Math.min(1, now / AVENUE), text: `${now} of ${AVENUE} tiles of highway` }; }
  if (q.kind === "promenade") { const now = avenueIn(st, q.d); return { now, goal: AVENUE, frac: Math.min(1, now / AVENUE), text: `${now} of ${AVENUE} tiles of promenade or boulevard` }; }
  if (q.kind === "carfree") { const now = carFreeIn(st, q.d); return { now, goal: CARFREE_STREET, frac: Math.min(1, now / CARFREE_STREET), text: `${now} of ${CARFREE_STREET} car-free tiles` }; }
  return null;
}
/** Check requests, pay out, and ask for new ones now and then. */
export function runRequests(st) {
  if (st.mode !== "career") return;
  st.trust ??= 50;
  for (const q of st.requests ?? []) {
    if (q.state !== "open") continue;
    const ok = q.kind === "link" ? linked(st, q.a, q.b) : q.kind === "traffic" ? carsInto(st, q.d) <= q.target : q.kind === "carfree" ? carFreeIn(st, q.d) >= CARFREE_STREET : q.kind === "promenade" ? avenueIn(st, q.d) >= AVENUE : q.kind === "highway" ? highwayIn(st, q.d) >= AVENUE : servedTile(st, q.x, q.y);
    if (ok) {
      q.state = "done";
      st.kept = (st.kept ?? 0) + 1;
      st.money += q.reward;
      st.trust = Math.min(100, st.trust + TRUST_KEPT);
      emit(st, { type: "request-done", request: q });
    } else if (st.t > q.deadline) {
      q.state = "failed";
      st.trust = Math.max(0, st.trust - TRUST_BROKEN);
      emit(st, { type: "request-failed", request: q });
    }
  }
  st.requests = (st.requests ?? []).filter((q) => q.state === "open" || st.t - q.deadline < DAY * 2);
  const open = (st.requests ?? []).filter((q) => q.state === "open").length;
  // the first request comes once you have a line running, then every day and a half or so
  if (open < ((st.trust ?? 50) < 30 ? 1 : 2) && st.lines.length && st.t >= (st.requestAt ?? DAY * 1.5)) {
    makeRequest(st);
    st.requestAt = st.t + requestEvery() * (0.7 + (st.rand?.() ?? 0.5) * 0.6);
  }
}

// ---------------------------------------------------------------- eras (Grow Stockholm)
// The long game starts in 1904 with the first electric trams. Grow the city to move on:
// the T-bana in 1950, commuter trains in 1968, and modern low-floor trams from 2002.
export const ERAS = [
  { n: 1, year: 1904, title: "Electric trams", text: "The first electric trams rattle through the city's stone streets.", demand: 0.3 },
  { n: 2, year: 1950, title: "Tunnelbanan", text: "The T-bana opens! Metros can now run under the city.", demand: 0.42, need: { open: 5, riders: 100000 } },
  { n: 3, year: 1968, title: "Pendeltåget", text: "Commuter trains link the suburbs to the centre.", demand: 0.55, need: { open: 8, riders: 350000 } },
  { n: 4, year: 2002, title: "Spårväg City", text: "Modern low-floor trams return to the inner city.", demand: 0.66, need: { open: 11, riders: 800000 } },
];
// The clock in the long game runs with the city: each era's years pass as its riders add up, so a
// bigger network lives in a later year, and the vehicles of those years arrive one after another.
/** Riders it takes to bring the clock to today in the last era. */
export const LAST_YEAR = { year: 2026, riders: 1800000 };
/** The year each vehicle reaches the shop in the long game. */
export const YEAR_OF = {
  lis_28: 1904, sthlm_classic: 1904, gbg_m21: 1904, bus_vabis: 1904, ferry_steam: 1904,
  ferry_vaporetto: 1925, bus_tn6: 1932, bus_bulldog: 1946, se_trailer: 1910, mel_w: 1918, mil_ventotto: 1924, sthlm_lidingo: 1930, tor_pcc: 1937, mlm_mustang: 1944,
  bus_routemaster: 1956, ferry_star: 1958, bus_ikarus: 1975, ferry_staten: 1981, bus_o405: 1987, bus_nrm: 2012, bus_exquicity: 2017, ferry_candela: 2023,
  sthlm_cx: 1950, bus_dd: 1950, ferry_waxholm: 1950, bru_pcc: 1952, de_gt6: 1955, gbg_m25: 1957, ams_3g: 1959, cz_t3: 1961, par_mp89: 1963, jp_0: 1964, cz_k2: 1966,
  train: 1968, sj_rc6: 1968, bus_volvo: 1968, gbg_m29: 1969, bus_gbg_gs: 1972, bus_mlm_ml: 1972, lon_1973: 1974, zh_tram2000: 1976, be_am08: 1978, msk_717: 1979, fr_tgv: 1981, gbg_m31: 1984, cz_kt8: 1986, par_mi09: 1988, sj_x2: 1990, de_ice1: 1991, nl_sng: 1993, sthlm_c20: 1997,
  tram: 2002, cph_metro: 2002, cz_14t: 2006, cz_15t: 2011, jp_e5: 2011, bus_blue: 2002, oresund_x31: 2002, vie_ulf: 2004, ams_m5: 2005, sj_x40: 2005, bus_mlm_green: 2005, par_citadis: 2007, gbg_m32: 2007,
  ferry_alvsnabben: 2009, skane_x61: 2010, sj_x55: 2012, bru_t4000: 2014, bus_mlm_mex: 2014, bus_electric: 2015, bus_gbg_electricity: 2015, ams_15g: 2016, bus_dd2: 2018, gbg_m33: 2020, sthlm_c30: 2020,
};
/** The first era each vehicle can be bought in (from the year it arrives). */
export const ERA_OF = Object.fromEntries(Object.entries(YEAR_OF).map(([id, y]) => [id, ERAS.filter((e) => e.year <= y).length]));
export const eraOf = (st) => ERAS[(st.era ?? 4) - 1] ?? ERAS[3];
// A new era's extra riders don't all turn up the morning it starts: demand climbs to the new level
// over a week, so a network that just earned the era has time to grow into it.
const eraRamp = () => WEEK;
export function eraDemand(st) {
  if (st.mode !== "career") return 1;
  const now = eraOf(st).demand, before = ERAS[(st.era ?? 1) - 2]?.demand;
  if (before == null || st.eraAt == null) return now;
  const k = Math.min(1, Math.max(0, (st.t - st.eraAt) / eraRamp()));
  return before + (now - before) * k;
}

/** Why this vehicle can't be bought yet (or null if it can). */
export function vehicleLock(st, type) {
  const spec = VEHICLES[type];
  if (!spec) return "No such vehicle.";
  if (st.mode === "career") {
    const base = spec.base ?? type, y = YEAR_OF[base] ?? 1904, e = ERA_OF[base] ?? 1;
    if (e > (st.era ?? 1)) return e > 1 && y === ERAS[e - 1].year ? `Arrives in ${y} (${ERAS[e - 1].title}).` : `Arrives in ${y}.`;
    if (y > yearOf(st)) return `Arrives in ${y}.`;
    if (spec.kind === "tram" && st.history?.tramVote === "scrapped" && (st.era ?? 1) < 4) return "The council scrapped the trams. They come back in 2002.";
    return null;
  }
  if (spec.needs === "train" && !st.unlocked.train) return "Metros and trains unlock when you complete “Över vattnet”.";
  return null;
}

/** What it takes to reach the next era, and how close you are (null in the last era). */
export function nextEra(st) {
  const e = ERAS[st.era ?? 4];
  if (!e) return null;
  const open = st.open?.length ?? 15;
  return { era: e, open, riders: st.delivered, progress: Math.min(1, Math.min(open / e.need.open, st.delivered / e.need.riders)) };
}

export function advanceEra(st) {
  if (st.mode !== "career") return;
  checkArrivals(st);
  st.era ??= 1;
  const n = nextEra(st);
  if (!n || n.open < n.era.need.open || n.riders < n.era.need.riders) return;
  st.era = n.era.n;
  st.eraAt = st.t;
  emit(st, { type: "era", era: n.era });
}
