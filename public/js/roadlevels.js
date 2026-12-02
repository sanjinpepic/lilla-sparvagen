// Roads off the street: up on a viaduct (over streets, track, parks and water) or down in a tunnel
// (under anything, hills and the water too). Any road type can go up or down. Like track, each level
// road keeps its own connections per tile, and it meets the street at a ramp: a straight street tile
// in line with it, where the road climbs or dips. Buses and car traffic use them like any street.
// Part of the rules (no graphics); world.js re-exports all of it.
import { DISTRICTS, H, W, ZONE } from "./map.js";
import { ABOVE, E, HAS, N, PRICES, ROAD_TYPES, S, SURFACE, UNDER, WEST, bitsAt, clearLot, closedReason, emit, idx, inBounds, isOpenTile, isStreetJunction, isWater, recomputeLines, stationAt, tileJobs, tileRes } from "./world.js";

/** The two road levels: 1 up on a viaduct, -1 down in a tunnel (0 is the street). */
export const ROAD_UP = 1, ROAD_DOWN = -1;
const DIR4 = () => [[0, -1, N, S], [1, 0, E, WEST], [0, 1, S, N], [-1, 0, WEST, E]];
const arr = (st, lv) => (lv > 0 ? (st.roadUp ??= new Uint8Array(W * H)) : (st.roadDown ??= new Uint8Array(W * H)));
/** Tile i's road on level lv (1 or -1): its connection bits and HAS, 0 for none. */
export const roadLvBits = (st, i, lv) => ((lv > 0 ? st.roadUp?.[i] : st.roadDown?.[i]) ?? 0) & 31;
/** Its road type (an index into ROAD_TYPES). */
export const roadLvType = (st, i, lv) => ((lv > 0 ? st.roadUp?.[i] : st.roadDown?.[i]) ?? 0) >> 5;
export const hasRoadLv = (st, i, lv) => (roadLvBits(st, i, lv) & HAS) !== 0;
/** Any road off the street on tile i? */
export const anyRoadLv = (st, i) => hasRoadLv(st, i, ROAD_UP) || hasRoadLv(st, i, ROAD_DOWN);
/** What a tile of level road costs: the road itself, plus the pillars or the digging. */
export const roadLvCost = (st, i, t, lv) => ROAD_TYPES[t].cost + (lv > 0 ? (isWater(st, i) ? PRICES.viaductWater : PRICES.viaduct) : (isWater(st, i) ? PRICES.tunnelWater : PRICES.tunnel));
/**
 * A street tile where a level road starts: { lv, bit } (bit: the side the level road leaves by), or
 * null. Cars and buses carry straight on up or down there; the street behind it carries on as before.
 */
export function roadRampAt(st, i) {
  if (st.zone[i] !== ZONE.STREET) return null;
  const x = i % W, y = (i / W) | 0;
  for (const [dx, dy, bit, back] of DIR4()) {
    if (!inBounds(x + dx, y + dy)) continue;
    const n = idx(x + dx, y + dy);
    // (a street tile under the viaduct, or over the tunnel, is no ramp: the road just passes it by)
    for (const lv of [ROAD_UP, ROAD_DOWN]) if (roadLvBits(st, n, lv) & back && !hasRoadLv(st, i, lv)) return { lv, bit };
  }
  return null;
}
const nameOf = (lv) => (lv > 0 ? "viaduct" : "tunnel");

/**
 * Plan a road along tiles on level lv. The two ends are its ramps (straight street tiles in line
 * with it) or join a level road there already; the tiles between go up or down. Returns the plan
 * { ok, cost, tiles, demolish, homes, jobs } or { ok: false, reason }.
 */
export function planRoadLevel(st, tiles, type = "street", lv = ROAD_UP) {
  const t = Math.max(0, ROAD_TYPES.findIndex((q) => q.id === type));
  if (tiles.length < 3) return { ok: false, reason: `Drag it longer: a road ${lv > 0 ? "up on a viaduct" : "in a tunnel"} starts and ends at a street, with at least one tile ${lv > 0 ? "over" : "under"} the city between.` };
  for (const [x, y] of tiles) if (!inBounds(x, y)) return { ok: false, reason: "That's off the edge of the map." };
  for (let k = 1; k < tiles.length; k++) if (Math.abs(tiles[k][0] - tiles[k - 1][0]) + Math.abs(tiles[k][1] - tiles[k - 1][1]) !== 1) return { ok: false, reason: "Draw it tile by tile." };
  const I = tiles.map(([x, y]) => idx(x, y));
  const last = I.length - 1;
  let cost = 0, demolish = 0, homes = 0, jobs = 0;
  // the ends: a ramp on a straight street, or a level road of the same kind already there
  for (const k of [0, last]) {
    const i = I[k];
    if (hasRoadLv(st, i, lv)) continue;
    const inward = k === 0 ? [tiles[1][0] - tiles[0][0], tiles[1][1] - tiles[0][1]] : [tiles[last - 1][0] - tiles[last][0], tiles[last - 1][1] - tiles[last][1]];
    const where = `at ${k === 0 ? "the start" : "the end"}`;
    if (st.zone[i] !== ZONE.STREET || isWater(st, i)) return { ok: false, reason: `Start and end it on a street: that's where it ${lv > 0 ? "climbs up" : "dips down"} (${where}).` };
    if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
    if (isStreetJunction(st, i)) return { ok: false, reason: `The ramp needs a straight bit of street, not a crossing (${where}).` };
    if (bitsAt(st, i, SURFACE) & HAS) return { ok: false, reason: `There's track in the street where the ramp would go (${where}): a tile further along.` };
    if (stationAt(st, i % W, (i / W) | 0, SURFACE)) return { ok: false, reason: `There's a stop where the ramp would go (${where}).` };
    if (roadRampAt(st, i)) return { ok: false, reason: `There's a ramp there already (${where}).` };
    // in line with the street: the street goes on behind the ramp (or ends there)
    const bx = (i % W) - inward[0], by = ((i / W) | 0) - inward[1];
    const sides = DIR4().filter(([dx, dy]) => !(dx === inward[0] && dy === inward[1]) && !(dx === -inward[0] && dy === -inward[1]));
    if (sides.some(([dx, dy]) => inBounds((i % W) + dx, ((i / W) | 0) + dy) && st.zone[idx((i % W) + dx, ((i / W) | 0) + dy)] === ZONE.STREET && !(inBounds(bx, by) && st.zone[idx(bx, by)] === ZONE.STREET)))
      return { ok: false, reason: `Leave the street straight there: the ramp runs along it (${where}).` };
  }
  // the tiles between: up over the city, or down under it
  const seen = new Set();
  for (let k = 1; k < last; k++) {
    const i = I[k], x = i % W, y = (i / W) | 0;
    if (seen.has(i)) return { ok: false, reason: "It crosses itself there: draw two roads instead." };
    seen.add(i);
    if (hasRoadLv(st, i, lv)) continue; // joins the one there
    if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
    if (lv > 0) {
      if (st.landmark[i] >= 0) return { ok: false, reason: "A road viaduct can't go over a landmark: round it, or a tunnel under it." };
      if (bitsAt(st, i, ABOVE) & HAS) return { ok: false, reason: "There's a railway viaduct up there already." };
      if (stationAt(st, x, y, ABOVE)) return { ok: false, reason: "There's a station up there." };
      if (st.depots?.some((d) => d.x === x && d.y === y)) return { ok: false, reason: "That's a depot." };
      // over a house: the house goes, the pillars stand in a little green
      if (st.zone[i] === ZONE.LOT && !isWater(st, i) && st.level[i] && DISTRICTS[st.grid[i]]?.kind !== "park") { cost += PRICES.demolish; demolish++; homes += tileRes(st, i); jobs += tileJobs(st, i); }
    } else {
      if (bitsAt(st, i, UNDER) & HAS) return { ok: false, reason: "There's a railway tunnel down there already: go round it." };
      if (stationAt(st, x, y, UNDER)) return { ok: false, reason: "There's an underground station there." };
    }
    cost += roadLvCost(st, i, t, lv);
  }
  homes = Math.round(homes); jobs = Math.round(jobs);
  if (cost > st.money) return { ok: false, cost, demolish, homes, jobs, reason: "Not enough money." };
  return { ok: true, cost, demolish, homes, jobs, n: last - 1, reason: null };
}
/** Build it. */
export function buildRoadLevel(st, tiles, type = "street", lv = ROAD_UP) {
  const plan = planRoadLevel(st, tiles, type, lv);
  if (!plan.ok) return plan;
  const t = Math.max(0, ROAD_TYPES.findIndex((q) => q.id === type));
  const A = arr(st, lv), I = tiles.map(([x, y]) => idx(x, y)), last = I.length - 1;
  const bitTo = (a, b) => DIR4().find(([dx, dy]) => (b % W) - (a % W) === dx && ((b / W) | 0) - ((a / W) | 0) === dy)[2];
  for (let k = 0; k <= last; k++) {
    const i = I[k];
    const onLevel = (k > 0 && k < last) || hasRoadLv(st, i, lv);
    if (!onLevel) continue; // a ramp: the street stays as it is
    let bits = A[i] & 15;
    if (k > 0) bits |= bitTo(i, I[k - 1]);
    if (k < last) bits |= bitTo(i, I[k + 1]);
    const keepT = A[i] & HAS ? A[i] >> 5 : t;
    A[i] = bits | HAS | (keepT << 5);
    if (lv > 0 && st.zone[i] === ZONE.LOT && !isWater(st, i)) { if (st.level[i]) clearLot(st, i); st.zone[i] = ZONE.PARK; } // under the deck: a strip of green
  }
  st.money -= plan.cost;
  st.spent += plan.cost;
  st.roadCount = (st.roadCount ?? 0) + 1;
  emit(st, { type: "build", cost: plan.cost, tiles: tiles.length, mode: lv > 0 ? "road-viaduct" : "road-tunnel" });
  recomputeLines(st);
  return plan;
}
/** Take the level road off tile (x, y) (and the way into it from its neighbours). Half back. */
export function removeRoadLevel(st, x, y, lv) {
  const i = idx(x, y);
  if (!hasRoadLv(st, i, lv)) return { ok: false, reason: `No road ${lv > 0 ? "up there" : "down there"}.` };
  const A = arr(st, lv), t = A[i] >> 5;
  for (const [dx, dy, bit, back] of DIR4()) {
    if (!(A[i] & bit) || !inBounds(x + dx, y + dy)) continue;
    const n = idx(x + dx, y + dy);
    if (A[n] & HAS) { A[n] &= ~back; if (!(A[n] & 15)) A[n] = 0; }
  }
  A[i] = 0;
  const refund = Math.round(roadLvCost(st, i, t, lv) / 2);
  st.money += refund;
  st.roadCount = (st.roadCount ?? 0) + 1;
  recomputeLines(st);
  return { ok: true, refund, what: `road ${nameOf(lv)}` };
}

// ---------------------------------------------------------------- driving on them
// A road network on three layers: node = tile + layer * W * H, layer 0 the street, 1 down, 2 up
// (the same numbering as track: UNDER and ABOVE), so a bus line's route reads like a tram line's.
export const LAYER_DOWN = 1, LAYER_UP = 2; // (UNDER and ABOVE: literals, as world.js may not be loaded yet here)
export const layerOfLv = (lv) => (lv > 0 ? LAYER_UP : lv < 0 ? LAYER_DOWN : 0);
export const lvOfLayer = (layer) => (layer === LAYER_UP ? ROAD_UP : layer === LAYER_DOWN ? ROAD_DOWN : 0);
/**
 * The nodes a road vehicle can go on to from node, as [next node, dx, dy]. onStreet(i): may it drive on
 * street tile i at all (buses and cars have their own rules there).
 */
export function roadSteps(st, node, onStreet) {
  const WH = W * H, layer = (node / WH) | 0, i = node % WH, x = i % W, y = (i / W) | 0, out = [];
  if (layer === 0) {
    const ramp = roadRampAt(st, i);
    for (const [dx, dy, bit, back] of DIR4()) {
      if (!inBounds(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      // up or down the ramp onto the level road
      let up = false;
      for (const lv of [ROAD_UP, ROAD_DOWN]) if (roadLvBits(st, n, lv) & back) { out.push([n + layerOfLv(lv) * WH, dx, dy]); up = true; }
      if (up || (ramp && ramp.bit === bit) || roadRampAt(st, n)?.bit === back) continue; // (the street doesn't go on through a ramp)
      if (onStreet(n)) out.push([n, dx, dy]);
    }
    return out;
  }
  const lv = lvOfLayer(layer), b = roadLvBits(st, i, lv);
  for (const [dx, dy, bit] of DIR4()) {
    if (!(b & bit) || !inBounds(x + dx, y + dy)) continue;
    const n = idx(x + dx, y + dy);
    if (hasRoadLv(st, n, lv)) out.push([n + layer * WH, dx, dy]);
    else if (st.zone[n] === ZONE.STREET) out.push([n, dx, dy]); // down (or up) the ramp onto the street
  }
  return out;
}
/** On the street, does a ramp stand in the way from tile i to its neighbour j (dx, dy)? */
export function rampBlocks(st, i, j, dx, dy) {
  const d = DIR4().find((q) => q[0] === dx && q[1] === dy);
  return roadRampAt(st, i)?.bit === d[2] || roadRampAt(st, j)?.bit === d[3];
}
/** Does anywhere in the city have a road off the street? (then searches take the three layers) */
export const hasLevelRoads = (st) => !!(st.roadUp?.some((b) => b & HAS) || st.roadDown?.some((b) => b & HAS));
