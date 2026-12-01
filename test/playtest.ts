// A bot that plays Grow Stockholm the way a good player might, to check pacing and balance: it
// builds out, tends its fleet, presses the problem list's fixes and puts a big bank balance into
// megaprojects. Habits to try (in single runs none was a clear win everywhere): "prio" gives the
// busiest line priority where lines share a junction, "timetable" timetables lines with five or
// more vehicles, "metro" puts a metro under a line queueing on the street. "naive": no megaprojects.
// Run: bun test/playtest.ts [weeks] [city]   (not part of `bun test`)
import { startMode } from "../public/js/modes.js";
import * as G from "../public/js/world.js";
import { DISTRICTS } from "../public/js/map.js";

const WEEKS = Number(process.argv[2] ?? 8);
const CITY_ID = process.argv[3] ?? "stockholm"; // stockholm, goteborg or malmo
const st: any = startMode("career", { seed: 11, city: CITY_ID });
if (process.argv.includes("norain")) { const k = G.EVENT_TYPES.findIndex((e: any) => e.id === "rain"); if (k >= 0) G.EVENT_TYPES.splice(k, 1); }
const weatherLog: string[] = [];
const DIAG = process.argv.includes("diag");
let nextDiag = 0;
const log = (...a: any[]) => console.log(...a);
const HOUR = G.GAME_HOUR;

/** Best vintage-or-newer tram we may buy now. */
const bestTram = () => ["tram", "vie_ulf", "gbg_m31", "sthlm_lidingo", "se_trailer", "bru_pcc", "sthlm_classic", "lis_28"].find((t) => !G.vehicleLock(st, t))!;
const bestFast = () => ["sthlm_c30", "sj_x40", "sthlm_c20", "train", "sthlm_cx"].find((t) => !G.vehicleLock(st, t)) ?? bestTram();

function placeAlong(tiles: number[][], every = 7) {
  const ids: number[] = [];
  for (let k = 0; k < tiles.length; k += every) {
    const [x, y] = tiles[k];
    const r = G.placeStation(st, x, y);
    if (r.ok) ids.push(r.station.id);
    else { // try the neighbours along the path
      for (const d of [1, -1, 2, -2]) { const t = tiles[k + d]; if (!t) continue; const q = G.placeStation(st, t[0], t[1]); if (q.ok) { ids.push(q.station.id); break; } }
    }
  }
  const [lx, ly] = tiles[tiles.length - 1];
  const end = G.placeStation(st, lx, ly);
  if (end.ok) ids.push(end.station.id);
  return [...new Set(ids)];
}

/** A depot the line can reach (new games need one before any vehicle): a short siding off one of
 * its stations, tried in every direction. */
function ensureDepot(l: any) {
  if (!st.depotRule || l.ferry) return true;
  const near = () => { const r = G.depotRoute(st, l); return !!r && r.path.length <= 24; };
  if (near()) return true;
  if (l.bus) {
    // a bus garage on a lot beside a street near one of its stops
    for (const id of l.stations) {
      const s = G.stationById(st, id);
      if (!s) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (G.canPlaceDepot(st, s.x + dx, s.y + dy).ok && G.placeDepot(st, s.x + dx, s.y + dy).ok && near()) return true;
      }
    }
    return !!G.depotRoute(st, l);
  }
  // a siding straight on past the end of the line, so the depot doesn't make a junction at a stop
  const P = l.path ?? [];
  for (const [a, b] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {
    if (!a || !b || a[2] || b[2]) continue;
    const dx = Math.sign(a[0] - b[0]), dy = Math.sign(a[1] - b[1]);
    const ex = a[0] + dx * 2, ey = a[1] + dy * 2;
    if (!G.buildTrack(st, G.lPath(a[0], a[1], ex, ey)).ok) continue;
    if (G.placeDepot(st, ex, ey).ok && near()) return true;
  }
  // else a short spur off the track a few tiles from a terminus (not off the stop itself)
  for (const k of [3, P.length - 4, 5, P.length - 6]) {
    const a = P[k];
    if (!a || a[2] || G.stationAt(st, a[0], a[1])) continue;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const sx = a[0] + dx * 2, sy = a[1] + dy * 2;
      if (!G.buildTrack(st, G.lPath(a[0], a[1], sx, sy)).ok) continue;
      if (G.placeDepot(st, sx, sy).ok && near()) return true;
    }
  }
  return !!G.depotRoute(st, l);
}
// ---------------------------------------------------------------- opening: a long street line + depot
// In Stockholm, Hornsgatan; elsewhere the longest straight street through the open districts.
function longestStreet(): [number, number, number, number] {
  let best: [number, number, number, number] = [0, 0, 0, 0], bestLen = 0;
  const ok = (x: number, y: number) => st.zone[G.idx(x, y)] === 1 && st.open.includes(st.grid[G.idx(x, y)]);
  for (let y = 1; y < 59; y++) for (let x = 0, run = 0; x <= 96; x++) {
    if (x < 96 && ok(x, y)) { run++; continue; }
    if (run > bestLen) { bestLen = run; best = [x - run, y, x - 1, y]; }
    run = 0;
  }
  for (let x = 1; x < 95; x++) for (let y = 0, run = 0; y <= 60; y++) {
    if (y < 60 && ok(x, y)) { run++; continue; }
    if (run > bestLen) { bestLen = run; best = [x, y - run, x, y - 1]; }
    run = 0;
  }
  return best;
}
const [ax, ay, bx, by] = CITY_ID === "stockholm" ? [24, 44, 66, 44] : longestStreet();
G.buildTrack(st, G.lPath(ax, ay, bx, by));
const first = placeAlong(G.lPath(ax, ay, bx, by), 7);
const l1 = G.createLine(st, first).line;
{
  // a depot on a short siding off one end (new games: vehicles roll out of it, so it comes first)
  const hz = ay === by;
  for (const [sx, sy, dx, dy] of [[ax, ay, hz ? -1 : 0, hz ? 0 : -1], [bx, by, hz ? 1 : 0, hz ? 0 : 1]]) {
    if (G.buildTrack(st, G.lPath(sx, sy, sx + dx * 2, sy + dy * 2)).ok && G.placeDepot(st, sx + dx * 2, sy + dy * 2).ok) break;
  }
}
ensureDepot(l1);
for (let k = 0; k < 7; k++) G.buyVehicle(st, l1.id, bestTram());
log(`${CITY_ID}: opening line ${ax},${ay} to ${bx},${by}`);
log(`opening: ${first.length} stations, ${st.vehicles.length} trams, money left ${Math.round(st.money)}`);

// ---------------------------------------------------------------- the bot's habits
const tried = new Set<string>();
function expand() {
  // push a line into the most promising newly opened district that has no station yet
  const served = new Set(st.stations.map((s: any) => s.d));
  const targets = st.open.filter((d: string) => !served.has(d) && !tried.has(d));
  if (!targets.length || st.money < 30000) return;
  const happyNow = (() => { const w = st.weekStart; const r = st.delivered - w.delivered, l = st.gaveUp - w.gaveUp; return r + l ? r / (r + l) : 1; })();
  if (happyNow < 0.8 && st.money < 80000) return; // fix what we have first, unless we can afford both
  const d = targets[0];
  tried.add(d);
  const c = G.DISTRICT_CENTERS[d];
  // start from the nearest existing station
  const from = [...st.stations].filter((s: any) => !s.ferry && !s.bus).sort((a: any, b: any) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  const tx = Math.round(c.x), ty = Math.round(c.y);
  const path = G.lPath(from.x, from.y, tx, ty);
  const plan = G.planTrack(st, path);
  if (!plan.ok || plan.cost > st.money - 8000) { log(`  can't reach ${DISTRICTS[d].name}: ${plan.reason ?? "too dear " + plan.cost}`); return; }
  G.buildTrack(st, path);
  const ids = placeAlong(path.slice(1), 7);
  const r = G.createLine(st, [G.groupOf(st, from.id), ...ids].filter((v, i, a) => a.indexOf(v) === i));
  if (!r.ok) { log(`  line to ${DISTRICTS[d].name} failed: ${r.reason}`); return; }
  ensureDepot(r.line);
  for (let k = 0; k < 2; k++) G.buyVehicle(st, r.line.id, bestTram());
  log(`  week ${week + 1}: new line ${r.line.number} to ${DISTRICTS[d].name} (${ids.length} stations, ${plan.cost} kr of track)`);
}
function tend() {
  // more vehicles where they're packed, upgrades where people give up, depots for a growing fleet
  for (const l of st.lines) {
    const vs = st.vehicles.filter((v: any) => v.line === l.id);
    const load = vs.reduce((a: number, v: any) => a + v.load.length, 0) / Math.max(1, vs.reduce((a: number, v: any) => a + G.VEHICLES[v.type].cap, 0));
    // a line only fits so many vehicles: about one per three tiles of route, both ways
    const room = Math.max(4, Math.floor((l.path?.length ?? 12) / 2.5));
    const best = l.stations.length > 6 && !G.streetTilesOn(st, l) ? bestFast() : bestTram();
    if (vs.length > room) { G.sellVehicle(st, vs[vs.length - 1].id); continue; }
    // vehicles queueing nose to tail: the track is full, more only makes it worse
    const queued = vs.reduce((q: number, v: any) => q + (v.qSm ?? 0), 0) / Math.max(1, vs.length);
    if (vs.length > 4 && queued > 0.45) { G.sellVehicle(st, vs[vs.length - 1].id); continue; }
    if ((queued > G.QUEUE_FULL || vs.length >= room) && load > 0.6) {
      // full up: couple them in pairs, lengthening the platforms first if need be
      const cp = G.couplePlan(st, l);
      if (cp?.lock && st.money > 60000) G.lengthenFor(st, l.id, cp.type);
      if (cp && G.coupleVehicles(st, l.id).ok) { couples += cp.pairs; continue; }
    }
    if (queued > G.QUEUE_FULL) continue;
    if (load > 0.6 || vs.length < 4) {
      if (vs.length < room && st.money > 5000) G.buyVehicle(st, l.id, best);
      else if (st.money > G.VEHICLES[best].cost + 20000) {
        // full up: swap the smallest vehicle for a bigger one
        const small = [...vs].sort((a: any, b: any) => G.VEHICLES[a.type].cap - G.VEHICLES[b.type].cap)[0];
        if (G.VEHICLES[best].cap > G.VEHICLES[small.type].cap * (st.money > 200000 ? 1.05 : 1.3)) { G.sellVehicle(st, small.id); G.buyVehicle(st, l.id, best); }
      }
    }
  }
  // upgrade every station where people are giving up, busiest first, while we can afford it
  for (const s of st.stations.filter(G.isHead).sort((a: any, b: any) => (b.angry ?? 0) - (a.angry ?? 0))) {
    if ((s.angry ?? 0) <= 1 || (s.tier ?? 0) >= 2) continue;
    const cost = G.STATION_LEVELS[(s.tier ?? 0) + 1].cost;
    if (st.money > cost + 20000) G.upgradeStation(st, s.id);
  }
  if (st.vehicles.length > st.depots.length * G.DEPOT_CAP && st.money > 12000) {
    // a new depot on a short siding off a random station
    for (const s of st.stations) {
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const sx = s.x + dx * 2, sy = s.y + dy * 2;
        const r = G.buildTrack(st, G.lPath(s.x + dx, s.y + dy, sx, sy));
        if (r.ok && G.placeDepot(st, sx, sy).ok) return;
      }
    }
  }
}

// the problems list's one-click fixes, as a player would press them (a few at a time)
let fixesUsed = 0, swaps = 0, upgrades = 0, couples = 0;
function fixes() {
  for (const q of G.problemReport(st).list.slice(0, 4)) {
    if (q.upgrade && st.money >= q.upgrade.cost + 15000) { if (G.upgradeStation(st, q.upgrade.id).ok) { fixesUsed++; upgrades++; } continue; }
    if (q.swap && st.money >= q.swap.cost + 15000) { const r = G.swapVehicles(st, q.swap.line, q.swap.type); if (r.ok) { fixesUsed++; swaps += r.n; } continue; }
    if (!q.buy || st.money < q.buy.cost + 15000) continue;
    const l = G.lineById(st, q.buy.line);
    const vs = st.vehicles.filter((v: any) => v.line === l?.id);
    if (!l || vs.length >= Math.max(4, Math.floor((l.path?.length ?? 12) / 2.5)) + 2) continue;
    for (let k = 0; k < q.buy.n; k++) if (G.buyVehicle(st, q.buy.line, q.buy.type).ok) fixesUsed++;
  }
}
// spending the surplus: a good player with money in the bank doesn't leave lines overflowing.
// Lines that are packed, or whose stops have crowds waiting, get another vehicle (of the kind they
// run), up to a generous cap; never past queueing nose to tail (more wouldn't help then)
let bought = 0;
function spend() {
  if (process.argv.includes("nospend") || st.money < 120000) return;
  let budget = (st.money - 100000) / 2;
  const scored = st.lines.filter((l: any) => !l.ferry && !l.freight && !l.intercity && !l.broken && l.path).map((l: any) => {
    const vs = st.vehicles.filter((v: any) => v.line === l.id);
    const cap = vs.reduce((a: number, v: any) => a + G.VEHICLES[v.type].cap, 0) || 1;
    const load = vs.reduce((a: number, v: any) => a + v.load.length, 0) / cap;
    const waiting = l.stations.reduce((a: number, id: number) => a + (G.stationById(st, id)?.waiting.length ?? 0), 0) / Math.max(1, l.stations.length);
    const queued = vs.reduce((a: number, v: any) => a + (v.qSm ?? 0), 0) / Math.max(1, vs.length);
    return { l, vs, need: load + waiting / 40, queued };
  }).filter((x: any) => x.vs.length && x.need > 0.8 && x.queued < G.QUEUE_FULL).sort((a: any, b: any) => b.need - a.need);
  for (const { l, vs } of scored) {
    if (vs.length >= Math.max(4, Math.floor(l.path.length / 2.5))) continue; // the same room tend() keeps to (else it sells them back)
    const type = vs[vs.length - 1].type, cost = G.VEHICLES[type].cost;
    if (cost > budget) continue;
    if (G.buyVehicle(st, l.id, type).ok) { bought++; budget -= cost; }
  }
}
const atCap = () => st.lines.filter((l: any) => st.vehicles.filter((v: any) => v.line === l.id).length >= Math.max(4, Math.floor((l.path?.length ?? 12) / 2.5))).length;

// newer habits: streets for people, and keeping the council's easy promises
const streetsIn = (d: string, n: number, rule: string) => { const t: number[][] = []; for (let i = 0; i < 96 * 60 && t.length < n; i++) if (st.zone[i] === 1 && st.grid[i] === d && (st.streetRule?.[i] ?? 0) === 0 && !(st.track[i] & G.HAS)) t.push([i % 96, Math.floor(i / 96)]); return t; };
let lastStreets = -1;
function streets() {
  // car-free requests are cheap promises to keep
  for (const q of st.requests ?? []) if (q.state === "open" && q.kind === "carfree" && st.money > 5000) G.setStreetRule(st, streetsIn(q.d, 4, "carfree"), "carfree");
  // once a day with money to spare: bike lanes in every open district, bus lanes where lines run on busy streets
  const day = Math.floor(st.t / G.DAY);
  if (day === lastStreets || st.money < 150000) return;
  lastStreets = day;
  for (const d of st.open) G.setStreetRule(st, streetsIn(d, 3, "bike"), "bike");
  const tl = G.trafficLevels(st);
  for (const l of st.lines) {
    const busy = (l.path ?? []).filter(([x, y]: number[]) => { const i = G.idx(x, y); return st.zone[i] === 1 && !(st.track[i] & G.TUNNEL) && tl.level(i) > 0.25 && (st.streetRule?.[i] ?? 0) === 0; });
    if (busy.length && st.money > busy.length * 150 + 100000) G.setStreetRule(st, busy, "lane");
  }
}

// a good player's habits: what a bot stuck at grade D wasn't doing
let reliefs = 0, prios = 0, timetabled = 0, megas = 0;
const relieved = new Set<number>();
let lastRelief = -1;
function relief() {
  if (!process.argv.includes("metro")) return; // off unless asked: its short L-shaped metros cost more than they relieve
  // a line queueing nose to tail on its street track: a metro underneath between its ends, with
  // stations every few tiles (where they meet the street stops, people change)
  if ((st.era ?? 1) < 2 || st.money < 300000) return;
  const day = Math.floor(st.t / G.DAY);
  if (day === lastRelief) return;
  lastRelief = day;
  const busy = st.lines.filter((l: any) => !l.ferry && !l.bus && !l.freight && !relieved.has(l.id) && (l.path?.length ?? 0) >= 10)
    .map((l: any) => { const vs = st.vehicles.filter((v: any) => v.line === l.id); const q = vs.reduce((a: number, v: any) => a + (v.qSm ?? 0), 0) / Math.max(1, vs.length); return { l, q }; })
    .filter((x: any) => x.q > 0.3).sort((a: any, b: any) => b.q - a.q)[0];
  if (!busy) return;
  relieved.add(busy.l.id);
  const a = G.stationById(st, busy.l.stations[0]), b = G.stationById(st, busy.l.stations[busy.l.stations.length - 1]);
  if (!a || !b) return;
  const path = G.lPath(a.x, a.y, b.x, b.y);
  const plan = G.planTrack(st, path, "tunnel");
  if (!plan.ok || plan.cost > st.money - 150000) { log(`  week ${week + 1}: no metro under line ${busy.l.number}: ${plan.reason ?? "too dear " + plan.cost}`); return; }
  G.buildTrack(st, path, "tunnel");
  const ids: number[] = [];
  for (let k = 0; k < path.length; k += 5) { const [x, y] = path[k]; const r = G.placeStation(st, x, y, G.UNDER); if (r.ok) ids.push(r.station.id); }
  const [lx, ly] = path[path.length - 1];
  const end = G.placeStation(st, lx, ly, G.UNDER);
  if (end.ok) ids.push(end.station.id);
  const r = ids.length >= 2 ? G.createLine(st, ids) : { ok: false, reason: "no stations" };
  if (!r.ok) { log(`  week ${week + 1}: metro under line ${busy.l.number} failed: ${r.reason}`); return; }
  ensureDepot(r.line);
  for (let k = 0; k < 3; k++) G.buyVehicle(st, r.line.id, bestFast());
  reliefs++;
  log(`  week ${week + 1}: metro line ${r.line.number} under line ${busy.l.number} (${ids.length} stations, ${plan.cost} kr of tunnel)`);
}
function smarts() {
  const rep = G.problemReport(st);
  // priority and timetables are opt-in: in single runs they helped one city and hurt another
  if (process.argv.includes("prio")) prioritise(rep);
  if (process.argv.includes("timetable")) timetable();
  megaprojects();
}
function prioritise(rep: any) {
  // lines squeezing through one track junction: the busiest gets priority (the ⭐ on its page),
  // unless one of them already has it
  for (const q of rep.list.filter((x: any) => x.kind === "junction" && x.lines?.length > 1)) {
    const ls = q.lines.map((n: number) => st.lines.find((l: any) => l.number === n)).filter(Boolean);
    if (ls.some((l: any) => l.priority)) continue;
    const busiest = ls.sort((a: any, b: any) => st.vehicles.filter((v: any) => v.line === b.id).length - st.vehicles.filter((v: any) => v.line === a.id).length)[0];
    if (busiest) { busiest.priority = true; prios++; }
  }
}
function timetable() {
  // established lines get a timetable (even gaps, no bunching), and run more often in the rush
  for (const l of st.lines) {
    if (l.headway || l.ferry || l.freight) continue;
    const n = st.vehicles.filter((v: any) => v.line === l.id).length;
    const nat = G.natural(st, l);
    if (n < 5 || !nat) continue;
    const every = Math.max(5, Math.round(nat / 5) * 5);
    G.setHeadway(st, l.id, every);
    const rush = [...G.RUSH_HEADWAYS].reverse().find((h: number) => h <= every * 0.7);
    if (rush) G.setRushHeadway(st, l.id, rush);
    timetabled++;
  }
}
function megaprojects() {
  // a big bank balance goes into the city
  for (const p of G.megaList(st)) {
    if (st.megaprojects?.[p.id] || (st.era ?? 1) < p.era || st.money < p.cost * 2 + 200000) continue;
    if (G.startMegaproject(st, p.id).ok) { megas++; log(`  week ${week + 1}: megaproject ${p.name}`); }
    break;
  }
}

/** The share of all the storeys your network built that stand round the single busiest station. */
function hubShare() {
  const total = G.growthTotals(st).built;
  if (!total) return 0;
  let best = 0;
  for (const s of st.stations.filter(G.isHead)) {
    let n = 0;
    for (const i of G.catchmentTiles(s.x, s.y, G.reachOf(s))) n += st.grownLv?.[i] ?? 0;
    best = Math.max(best, n);
  }
  return Math.round((best / total) * 100);
}

// ---------------------------------------------------------------- play
let week = 0;
const seen = { requestsDone: 0, requestsFailed: 0, eras: [] as string[], history: [] as string[], switched: 0 };
const t0 = Date.now();
while (week < WEEKS) {
  const end = (week + 1) * G.WEEK + 0.1;
  let nextHabit = st.t;
  while (st.t < end) {
    G.step(st, 0.05);
    if (st.t >= nextHabit) { nextHabit = st.t + HOUR * 3; tend(); fixes(); spend(); expand(); streets(); if (!process.argv.includes("naive")) { relief(); smarts(); } }
    if (DIAG && st.t >= nextDiag) {
      nextDiag = st.t + HOUR * 6;
      const c = G.timeOf(st);
      const moving = st.vehicles.filter((v: any) => !v.depot && (v.speed ?? 0) > 0.05).length;
      const stopped = st.vehicles.filter((v: any) => !v.depot && (v.speed ?? 0) <= 0.05);
      const atStop = stopped.filter((v: any) => v.dwell > 0 || v.state === "boarding").length;
      const top = st.stations.filter(G.isHead).sort((a: any, b: any) => b.waiting.length - a.waiting.length).slice(0, 3).map((q: any) => `${q.name}:${q.waiting.length}`).join(" ");
      if (process.argv.includes("why")) {
        const why: Record<string, number> = {};
        const cong: number[] = [];
        for (const v of stopped) {
          const l = G.lineById(st, v.line);
          const k = v.dwell > 0 ? "dwell" : v.broken > 0 ? "broken" : v.stalled ? "stalled" : v.resting ? "resting" : v.waitJ != null ? "junction" : v.queued ? "queued" : "other";
          why[k] = (why[k] ?? 0) + 1;
          if (k === "other" || k === "queued") { const p = G.vehiclePosition(st, v); const i = G.idx(Math.round(p.x), Math.round(p.y)); cong.push(+G.congestionAt(st, i).toFixed(2)); }
        }
        const jw = stopped.filter((v: any) => v.waitJ != null).map((v: any) => `#${v.id}/L${G.lineById(st, v.line)?.number}@${v.waitJ % 96},${Math.floor(v.waitJ / 96)} ${Math.round(st.t - (v.waitSince ?? st.t))}s`);
        log(`      junction waits: ${jw.join("  ")}`);
        log(`      why ${JSON.stringify(why)} congestion at the stuck ones: ${cong.join(" ")}`);
      }
      log(`    d${c.day} ${String(Math.floor(c.hour)).padStart(2)}h money ${Math.round(st.money)} moving ${moving} stopped ${stopped.length} (dwell ${atStop}) depot ${st.vehicles.filter((v: any) => v.depot).length} | ${top} | weather ${st.weather ?? "-"}`);
    }
    for (const e of st.events) {
      if (e.type === "request-done") seen.requestsDone++;
      if (e.type === "request-failed") seen.requestsFailed++;
      if (e.type === "era") seen.eras.push(`${e.era.year} in week ${week + 1}`);
      if (e.type === "district-open") log(`  week ${week + 1}: ${e.name} opened`);
      if (e.type === "history") { seen.history.push(`${e.id} w${week + 1}`); if (e.id === "tramVote") G.decideTramVote(st, true); }
      if (e.type === "resident") seen.switched++;
      if (e.type === "event-start" && G.weatherOf(e.event)) weatherLog.push(`${G.weatherOf(e.event)} w${week + 1}`);
    }
    st.events.length = 0;
  }
  const r = st.weeks[st.weeks.length - 1];
  log(`week ${String(r.week).padStart(2)} ${G.MONTHS[(G.monthOf(st) + 11) % 12].slice(0, 3)} ${G.yearOf(st)} | grade ${r.grade} happy ${Math.round(r.happy * 100)}% | riders ${r.riders} lost ${r.lost} | fares ${Math.round(r.fares)} run ${r.running} built ${r.built} upkeep ${r.upkeep} grant ${r.grant} | money ${r.money} | open ${st.open.length} lines ${st.lines.length} veh ${st.vehicles.length} depots ${st.depots.length} | breakdowns ${r.breakdowns} trust ${st.trust} ${r.verdict.map((v: any) => v.kind).join(",")} | carFree ${Math.round((st.tripStats?.carFree ?? 0) * 100)}% bike ${Math.round((st.tripStats?.bike ?? 0) * 100)}% people ${(st.residents ?? []).filter((q: any) => ["walk", "ride", "bike"].includes(q.mode)).length}/${(st.residents ?? []).length} | atCap ${atCap()}/${st.lines.length} bought ${bought} fixes ${fixesUsed} swaps ${swaps} upgrades ${upgrades} couples ${couples} metros ${reliefs} prio ${prios} tt ${timetabled} mega ${megas} legacy ${G.legacy(st).total} | grown ${G.growthTotals(st).built} lost ${G.growthTotals(st).lost} hub ${hubShare()}% | why ${JSON.stringify(st.lostWhy ?? {})} waiting ${st.stations.reduce((a: number, q: any) => a + q.waiting.length, 0)}`);
  st.lostWhy = {};
  week++;
}
log(`weather: ${weatherLog.join(", ") || "none"}`);
log(`history: ${seen.history.join(", ") || "none"} · residents switched ${seen.switched}`);
log(`eras: ${seen.eras.join("; ") || "still 1904"} · requests done ${seen.requestsDone}, missed ${seen.requestsFailed} · goals ${st.goals.filter((g: any) => g.done).map((g: any) => g.id).join(",")} · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
// save=path: keep the city the bot built (to load in the browser with ?slot=…, or to profile)
const saveArg = process.argv.find((a) => a.startsWith("save="));
if (saveArg) { require("fs").writeFileSync(saveArg.slice(5), G.serialize(st)); log(`saved to ${saveArg.slice(5)}`); }
