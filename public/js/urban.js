// How the city answers your network, beyond the passengers themselves:
//   reach:   a station that can reach many jobs within about half an hour on your network grows its
//            neighbourhood faster; a dead end grows slower
//   decline: the storeys your network brought (st.grownLv) need it. A lot that loses its service
//            closes its shop first, then loses those storeys one by one, and their people with
//            them. The city as it was before you came stays standing.
//   log:     every storey gained or lost, for the growth view and its timelapse
// Part of the rules (no graphics); world.js re-exports all of it.
import { W, H, DISTRICTS, ZONE } from "./map.js";
import { DAY, MINUTE, catchmentTiles, emit, headOf, reachOf, roundTrip, stationById } from "./world.js";

// ---------------------------------------------------------------- reach
export const REACH_MINUTES = 30; // what counts as within reach
const CHANGE_MINUTES = 5; // walking between platforms and waiting for the next one
const access = new WeakMap(); // st -> { key, by: Map(head id -> jobs within reach), median }
const accessKey = (st) => `${Math.floor(st.t / DAY)}|${st.lines.length}|${st.stations.length}|${st.vehicles.length}`; // once a day, or when the network changes
/** Jobs within reach of every station on a running line: by your network, within half an hour. */
export function accessMap(st) {
  const key = accessKey(st);
  const have = access.get(st);
  if (have?.key === key) return have;
  // the graph: one node per station (the head of its group), an edge for each hop of each line
  // that has vehicles, timed from the line's round trip
  const edges = new Map();
  const add = (a, b, min, line) => { if (!edges.has(a)) edges.set(a, []); edges.get(a).push({ b, min, line }); };
  for (const l of st.lines) {
    if (l.freight || !l.path || l.stations.length < 2) continue;
    if (!st.vehicles.some((v) => v.line === l.id)) continue;
    const hops = l.loop ? l.stations.length : (l.stations.length - 1) * 2;
    const hop = roundTrip(st, l) / Math.max(1, hops) / MINUTE;
    const ids = l.stations.map((id) => headOf(st, id)?.id ?? id);
    for (let k = 1; k < ids.length; k++) { add(ids[k - 1], ids[k], hop, l.id); add(ids[k], ids[k - 1], hop, l.id); }
    if (l.loop) { add(ids[ids.length - 1], ids[0], hop, l.id); add(ids[0], ids[ids.length - 1], hop, l.id); }
  }
  const jobsAt = (id) => stationById(st, id)?.jobs ?? 0;
  const by = new Map();
  for (const from of edges.keys()) {
    // the shortest times out from here, a few minutes extra each time you change lines
    const best = new Map([[from, { min: 0, line: null }]]);
    const open = [[0, from, null]];
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [t, at, line] = open.shift();
      if (t > (best.get(at)?.min ?? Infinity)) continue;
      for (const e of edges.get(at) ?? []) {
        const nt = t + e.min + (line != null && e.line !== line ? CHANGE_MINUTES : 0);
        if (nt > REACH_MINUTES || nt >= (best.get(e.b)?.min ?? Infinity)) continue;
        best.set(e.b, { min: nt, line: e.line });
        open.push([nt, e.b, e.line]);
      }
    }
    let jobs = 0;
    for (const [id, { min }] of best) jobs += jobsAt(id) * (1 - (min / REACH_MINUTES) * 0.5); // nearer counts more
    by.set(from, jobs);
  }
  const vals = [...by.values()].sort((a, b) => a - b);
  const out = { key, by, median: vals.length ? vals[Math.floor(vals.length / 2)] : 0 };
  access.set(st, out);
  return out;
}
/** How much faster the town round station s grows for what it reaches: 0.5 for a dead end, up to 2. */
export function reachMult(st, s) {
  const a = accessMap(st);
  const head = headOf(st, s.id) ?? s;
  const mine = a.by.get(head.id);
  if (mine == null || !a.median) return 1;
  return Math.max(0.5, Math.min(2, Math.sqrt(mine / a.median)));
}

// ---------------------------------------------------------------- the log, for the growth view
const LOG_MAX = 6000;
/** Note a storey gained (+1) or lost (-1) on tile i. Packed: sign × (day × 8192 + i). */
export function logGrowth(st, i, d) {
  st.growLog ??= [];
  st.growLog.push(d * (Math.floor(st.t / DAY) * 8192 + i + 1));
  if (st.growLog.length > LOG_MAX) st.growLog.splice(0, st.growLog.length - LOG_MAX);
}
/** The log unpacked: [{ day, i, d }], oldest first. */
export const growthEvents = (st) => (st.growLog ?? []).map((v) => { const a = Math.abs(v) - 1; return { day: Math.floor(a / 8192), i: a % 8192, d: Math.sign(v) }; });

// ---------------------------------------------------------------- decline
export const DECLINE_CHANCE = 0.2; // a day, for each unserved lot with storeys your network brought
/** Tiles within reach of a station on a line that has vehicles. */
export function servedMask(st) {
  const mask = new Uint8Array(W * H);
  const running = new Set(st.vehicles.map((v) => v.line));
  for (const l of st.lines) {
    if (l.freight || !running.has(l.id)) continue;
    for (const id of l.stations) {
      const s = headOf(st, id);
      if (!s || s.portal) continue;
      for (const i of catchmentTiles(s.x, s.y, reachOf(s))) mask[i] = 1;
    }
  }
  return mask;
}
/** Once a day: lots that lost their service let go of what the network built there. */
export function runDecline(st) {
  if (!st.grownLv || st.backdrop) return 0;
  const r = st.rand ?? Math.random;
  const served = servedMask(st);
  const lost = {};
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    if (!st.grownLv[i] || served[i] || st.zone[i] !== ZONE.LOT) continue;
    if (r() > DECLINE_CHANCE) continue;
    // the shop closes first (its people stay a while longer), then a storey comes down
    if (st.use?.[i] === 1 && st.level[i] > 0 && !st.shopClosed?.[i]) { st.use[i] = 0; (st.shopClosed ??= {})[i] = 1; }
    else { st.level[i] = Math.max(0, st.level[i] - 1); st.grownLv[i]--; logGrowth(st, i, -1); }
    st.levelVer = (st.levelVer ?? 0) + 1;
    lost[st.grid[i]] = (lost[st.grid[i]] ?? 0) + 1;
    n++;
  }
  for (const [d, k] of Object.entries(lost)) {
    st.declined ??= {};
    const before = st.declined[d] ?? 0;
    st.declined[d] = before + k;
    // a word in the news the first time, and then now and then
    if (before === 0 || Math.floor(before / 25) !== Math.floor((before + k) / 25)) emit(st, { type: "news", text: `${DISTRICTS[d]?.name ?? "A district"} has lost its trams: shops shut, and the people who came with the line are leaving.` });
  }
  if (n) emit(st, { type: "decline", n });
  return n;
}
/** Storeys your network built that stand today, and how many have come down again. */
export function growthTotals(st) {
  let built = 0;
  if (st.grownLv) for (let i = 0; i < W * H; i++) built += st.grownLv[i];
  const lost = (st.growLog ?? []).filter((v) => v < 0).length;
  return { built, lost };
}
