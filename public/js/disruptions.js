// Things that get in the way: roadworks (a street dug up for a day, or rebuilt as another road
// type), strikes, and the ploughs in a snowstorm. Split out of world.js; world.js re-exports all of it.
import { DISTRICTS, H, W } from "./map.js";
import { DAY, GAME_HOUR, TUNNEL, VEHICLES, WEEK, drivable, emit, idx, inBounds, isHead, isStreetJunction, stationAt, timeOf, trafficLevels } from "./world.js";

// ---------------------------------------------------------------- roadworks: a street dug up for a day
// Now and then the city digs up a stretch of street for a day. Cars turn round before the cones,
// trams and buses crawl past them, and you can pay the crew to hurry up.
export const WORKS_SLOW = 0.35; // trams and buses past the cones, share of their speed
export const WORKS_HURRY = 2500; // kr for the crew to finish within the hour
export const WORKS_CHANCE = 0.45; // share of mornings the city digs somewhere
export const WORKS_MAX = 2; // at once
/** Is street tile i behind the cones? */
export function worksAt(st, i) {
  if (!st.works?.length) return false;
  for (const w of st.works) if (w.tiles.includes(i)) return true;
  return false;
}
/** The stretch of street to dig up this morning: three tiles in a row, on a busy street or one of your lines. */
function pickWorks(st, r) {
  const taken = new Set((st.works ?? []).flatMap((w) => w.tiles));
  const ok = (i) => drivable(st, i) && st.grid[i] !== "~" && st.open.includes(st.grid[i]) && !(st.track[i] & TUNNEL) && !isStreetJunction(st, i) && !taken.has(i) && !stationAt(st, i % W, (i / W) | 0);
  let pool = [];
  if (r() < 0.6) {
    // most often somewhere your trams or buses run in the street: you'll notice
    for (const l of st.lines) if (!l.ferry) for (const [x, y, pl] of l.path ?? []) { const i = idx(x, y); if (!pl && ok(i)) pool.push(i); }
  }
  if (!pool.length) {
    const tl = trafficLevels(st);
    for (let i = 0; i < W * H; i++) if (ok(i) && tl.level(i) > 0.15) pool.push(i);
  }
  if (!pool.length) return null;
  const at = pool[Math.floor(r() * pool.length)];
  const x = at % W, y = (at / W) | 0;
  // along the street: the way it runs here
  const okAt = (nx, ny) => inBounds(nx, ny) && ok(idx(nx, ny));
  const across = okAt(x - 1, y) || okAt(x + 1, y) ? [1, 0] : [0, 1];
  const tiles = [at];
  for (const sg of [1, -1]) {
    for (let k = 1; k <= 2 && tiles.length < 3; k++) {
      const nx = x + across[0] * k * sg, ny = y + across[1] * k * sg;
      if (!okAt(nx, ny)) break;
      tiles.push(idx(nx, ny));
    }
  }
  const near = st.stations.filter(isHead).sort((a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - (Math.abs(b.x - x) + Math.abs(b.y - y)))[0];
  const where = near && Math.abs(near.x - x) + Math.abs(near.y - y) <= 6 ? `by ${near.name}` : `in ${DISTRICTS[st.grid[at]]?.name ?? "town"}`;
  return { tiles, x, y, where };
}
// ---------------------------------------------------------------- strikes, and the ploughs
// Now and then the crews of one kind of vehicle strike for a day: half of them stay in the depot.
// Settle (pay the crews, the council likes it) and it ends at once, or hire replacement buses so
// only a quarter stay in. In a snowstorm you can send out the ploughs: the snow slows everything
// half as much until it's over.
export const PLOUGH_COST = 3000, BUS_COST = 2500;
export const strikeOn = (st) => !!st.strike && !st.strike.settled && st.t < st.strike.end;
export function strikeStops(st, v) {
  if (!strikeOn(st)) return false;
  if (VEHICLES[v.type]?.kind !== st.strike.kind) return false;
  return v.id % (st.strike.buses ? 4 : 2) === 0;
}
export const settleCost = (st) => (st.strike ? 4000 + 300 * st.vehicles.filter((v) => VEHICLES[v.type]?.kind === st.strike.kind).length : 0);
export function settleStrike(st) {
  if (!strikeOn(st)) return { ok: false, reason: "There's no strike on." };
  const cost = settleCost(st);
  if (st.money < cost) return { ok: false, reason: "Not enough money." };
  st.money -= cost; st.spent += cost;
  st.strike.settled = true;
  st.trust = Math.min(100, (st.trust ?? 50) + 2);
  emit(st, { type: "news", text: "The strike is settled: a better deal for the crews, and everyone back at work." });
  return { ok: true, cost };
}
export function hireBuses(st) {
  if (!strikeOn(st) || st.strike.buses) return { ok: false, reason: "No need for replacement buses now." };
  if (st.money < BUS_COST) return { ok: false, reason: "Not enough money." };
  st.money -= BUS_COST; st.spent += BUS_COST;
  st.strike.buses = true;
  emit(st, { type: "news", text: "Replacement buses (ersättningsbussar) fill in for the striking crews: slower, but they run." });
  return { ok: true };
}
export function sendPloughs(st) {
  const storm = (st.happenings ?? []).find((e) => e.slow && e.started && !e.done && st.t < e.end);
  if (!storm) return { ok: false, reason: "No snowstorm right now." };
  if (st.plough === storm.uid) return { ok: false, reason: "The ploughs are already out." };
  if (st.money < PLOUGH_COST) return { ok: false, reason: "Not enough money." };
  st.money -= PLOUGH_COST; st.spent += PLOUGH_COST;
  st.plough = storm.uid;
  emit(st, { type: "news", text: "The ploughs are out, clearing the tracks and the streets through the night." });
  return { ok: true };
}
export const STRIKE_KIND_NAME = { tram: "tram drivers", metro: "metro drivers", bus: "bus drivers", train: "train drivers", ferry: "ferry crews" };
export function runStrikes(st) {
  if (st.mode !== "career" || (st.era ?? 1) < 2 || st.tutorial != null) return;
  if (st.strike && st.t >= st.strike.end && !st.strike.over) {
    st.strike.over = true;
    if (!st.strike.settled) emit(st, { type: "news", text: `The ${STRIKE_KIND_NAME[st.strike.kind]} are back at work.` });
  }
  const now = timeOf(st);
  if (now.weekend || Math.floor(now.hour) !== 6 || st._strikeDay === now.day) return;
  st._strikeDay = now.day;
  if (st.strike && st.t - st.strike.start < WEEK * 2) return; // not too often
  if ((st.rand ?? Math.random)() > 0.04) return;
  const count = {};
  for (const v of st.vehicles) { const k = VEHICLES[v.type]?.kind; if (k) count[k] = (count[k] ?? 0) + 1; }
  const kind = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!kind || count[kind] < 4) return;
  st.strike = { kind, start: st.t, end: st.t + DAY * 0.75, settled: false, buses: false };
  emit(st, { type: "news", text: `Strike! The ${STRIKE_KIND_NAME[kind]} walk out for the day: half the ${kind === "bus" ? "buses" : kind === "ferry" ? "boats" : `${kind}s`} stay in the depot. Settle it, or hire replacement buses, from the problems list (P).` });
}
/**
 * A street rebuilt as another road type: barriers and a digger along it for a few hours, in
 * straight stretches of up to four tiles (traffic crawls past, as at any roadworks).
 */
export const REBUILD_HOURS = 3;
export function rebuildWorks(st, tiles) {
  if (!tiles.length || st.backdrop) return;
  st.works ??= [];
  const runs = [];
  let run = [];
  for (const [x, y] of tiles) {
    const last = run[run.length - 1], first = run[0];
    const straight = !last || ((x === first[0] || y === first[1]) && Math.abs(x - last[0]) + Math.abs(y - last[1]) === 1);
    if (!straight || run.length >= 4) { runs.push(run); run = []; }
    run.push([x, y]);
  }
  if (run.length) runs.push(run);
  const near = (x, y) => st.stations.filter(isHead).sort((a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - (Math.abs(b.x - x) + Math.abs(b.y - y)))[0];
  for (const r of runs.slice(0, 8)) {
    const [x, y] = r[0], n = near(x, y);
    const where = n && Math.abs(n.x - x) + Math.abs(n.y - y) <= 6 ? `by ${n.name}` : `in ${DISTRICTS[st.grid[idx(x, y)]]?.name ?? "town"}`;
    st.works.push({ id: (st.worksId = (st.worksId ?? 0) + 1), tiles: r.map(([px, py]) => idx(px, py)), x, y, where, start: st.t, end: st.t + GAME_HOUR * REBUILD_HOURS, rebuild: true });
  }
  st.worksVer = (st.worksVer ?? 0) + 1;
}
/** Once a game second: finish the day's roadworks, and some mornings start new ones. */
export function runWorks(st) {
  st.works ??= [];
  for (const w of [...st.works]) {
    if (st.t < w.end) continue;
    st.works = st.works.filter((q) => q !== w);
    st.worksVer = (st.worksVer ?? 0) + 1;
    emit(st, { type: "worksDone", works: w });
    if (!w.rebuild) emit(st, { type: "news", text: `The roadworks ${w.where} are done${w.hurried ? " (in record time)" : ""}: smooth new asphalt, and the cones go back in the van.` });
  }
  if (st.mode === "challenge" || st.backdrop || st.tutorial != null) return;
  if (st.mode === "career" && st.t < WEEK) return; // the first week is for settling in
  const now = timeOf(st);
  if (Math.floor(now.hour) !== 7 || st._worksDay === now.day) return;
  st._worksDay = now.day;
  const r = st.rand ?? Math.random;
  if (st.works.filter((q) => !q.rebuild).length >= WORKS_MAX || r() > WORKS_CHANCE) return;
  const pick = pickWorks(st, r);
  if (!pick) return;
  const w = { id: (st.worksId = (st.worksId ?? 0) + 1), ...pick, start: st.t, end: st.t + DAY };
  st.works.push(w);
  st.worksVer = (st.worksVer ?? 0) + 1;
  const hit = st.lines.filter((l) => !l.ferry && l.path?.some(([px, py, pl]) => !pl && w.tiles.includes(idx(px, py)))).map((l) => l.number);
  emit(st, { type: "works", works: w, lines: hit });
}
/** Pay the crew to finish within the hour. */
export function hurryWorks(st, id) {
  const w = st.works?.find((q) => q.id === id);
  if (!w) return { ok: false, reason: "Those roadworks are already done." };
  if (w.hurried) return { ok: false, reason: "The crew is already going as fast as it can." };
  if (st.money < WORKS_HURRY) return { ok: false, reason: "Not enough money." };
  st.money -= WORKS_HURRY;
  st.spent += WORKS_HURRY;
  w.hurried = true;
  w.end = Math.min(w.end, st.t + GAME_HOUR);
  emit(st, { type: "news", text: `The roadworks crew ${w.where} gets a bonus and a box of cinnamon buns. Shovels at double speed!` });
  return { ok: true };
}
