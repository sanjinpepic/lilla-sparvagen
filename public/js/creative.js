// Creative mode (free build): the bank never runs dry, and a few tools to play with the city itself.
//   look:   the era the city looks like (1904 to 2002): its districts, shelters, cars and people
//   growth: how fast the town builds up round your stops (off, normal, fast, very fast)
//   fill / clear a district: build it up at once, or clear its lots
//   events: the city's festivals and matches on or off
// Part of the rules (no graphics); world.js re-exports all of it.
import { DISTRICTS, H, W, ZONE } from "./map.js";
import { hasSurfaceTrack, stationAt } from "./world.js";

export const LOOKS = [[1, "1904"], [2, "1950"], [3, "1968"], [4, "2002"]];
export const GROWTH_SPEEDS = [[0, "Off"], [1, "Normal"], [3, "Fast"], [8, "Very fast"]];
export const FULL_LEVEL = 3; // as high as the town grows by itself

/** The era the city looks like: a career's own, or the one picked in free build (modern by default). */
export const lookOf = (st) => (st.mode === "career" ? st.era ?? 1 : st.look ?? 4);
export function setLook(st, era) {
  if (!st.creative || !LOOKS.some(([e]) => e === era)) return { ok: false, reason: "Only in free build." };
  st.look = era;
  return { ok: true };
}
/** How fast the town builds up round your stops: 0 (not at all) to 8 times the usual. */
export const growthSpeed = (st) => (st.creative ? st.growth ?? 1 : 1);
export function setGrowth(st, v) {
  if (!st.creative || !GROWTH_SPEEDS.some(([g]) => g === v)) return { ok: false, reason: "Only in free build." };
  st.growth = v;
  return { ok: true };
}
/** The lots of district d that can be built on (not landmarks, track, stations or bus garages). */
function lotsOf(st, d) {
  const out = [];
  for (let i = 0; i < W * H; i++) {
    if (st.grid[i] !== d || st.zone[i] !== ZONE.LOT || st.landmark[i] >= 0 || hasSurfaceTrack(st, i)) continue;
    const x = i % W, y = (i / W) | 0;
    if (stationAt(st, x, y) || st.depots?.some((dp) => dp.x === x && dp.y === y)) continue;
    out.push(i);
  }
  return out;
}
/** Build district d up at once (fill) or clear its lots (clear). Returns how many lots changed. */
export function shapeDistrict(st, d, fill) {
  if (!st.creative) return { ok: false, reason: "Only in free build." };
  if (!DISTRICTS[d] || DISTRICTS[d].kind === "park") return { ok: false, reason: "Nothing to build in a park." };
  let n = 0;
  for (const i of lotsOf(st, d)) {
    const to = fill ? Math.max(st.level[i], FULL_LEVEL) : 0;
    if (st.level[i] === to) continue;
    st.level[i] = to;
    if (st.grownLv) st.grownLv[i] = 0; // the city's own now: it doesn't come down when service goes
    n++;
  }
  st.levelVer = (st.levelVer ?? 0) + 1;
  return { ok: true, n };
}
/** The city's festivals, matches and the like: on or off (off clears any not yet started). */
export function setEvents(st, on) {
  if (!st.creative) return { ok: false, reason: "Only in free build." };
  st.noEvents = !on;
  if (!on) st.happenings = (st.happenings ?? []).filter((e) => e.started);
  return { ok: true };
}
