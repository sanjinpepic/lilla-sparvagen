// Lilla Spårvägen: game rules and simulation. No graphics in here.
import { W, H, DISTRICTS, LANDMARKS, STATION_NAMES, ZONE, START_DISTRICTS, CITY, CITIES, onCity, setCity, generateMap, districtNeighbours, rng } from "./map.js";
import { MODELS, COUPLED, consistLength } from "./fleet.js";
import { majorityMult, megaBoost, payLoans, rivalCut, runElection, runMegaprojects, runRival } from "./townhall.js";
import { LINK_MODES, awayHours, freightRelief, linkFare, linkRunCost, linkUnits, railTripCost, runFreight, suggestAircraft, terminalOf } from "./intercity.js";
import { BUS_COST, PLOUGH_COST, STRIKE_KIND_NAME, WORKS_HURRY, WORKS_SLOW, rebuildWorks, runStrikes, runWorks, settleCost, strikeOn, strikeStops, worksAt } from "./disruptions.js";
import { congestionAt, rushFactor, trafficKey, trafficNow, updateTraffic } from "./carflow.js";
import { isStreetJunction } from "./junctions.js";
import { DISTRICT_CENTERS, problemReport } from "./problems.js";
import { ERAS, LAST_YEAR, YEAR_OF, advanceEra, eraDemand, eraOf, runRequests, vehicleLock } from "./council.js";
import { NAMES, lotIn, oilCrisis, residentTrip, runHistory } from "./people.js";
export * from "./people.js";
export * from "./council.js";
export * from "./problems.js";
export * from "./junctions.js";
export * from "./carflow.js";
export * from "./disruptions.js";
export * from "./intercity.js";
export * from "./townhall.js";

export const N = 1, E = 2, S = 4, WEST = 8, HAS = 16, TUNNEL = 32;
export const DIRS = [
  [0, -1, N, S],
  [1, 0, E, WEST],
  [0, 1, S, N],
  [-1, 0, WEST, E],
];

export const PRICES = { platform: 1200, street: 80, track: 120, demolish: 180, bridge: 700, tunnel: 450, tunnelWater: 850, viaduct: 400, viaductWater: 800, passage: 150, station: 1800, depot: 6000, busStop: 500, road: 70, roadBridge: 550, pier: 2500, highspeed: 300, highspeedBridge: 1100 };
// every model in the catalog, keyed by id ("tram" and "train" are the Stockholm A32 and X60)
export const VEHICLES = Object.fromEntries(
  [...MODELS, ...COUPLED].map((m) => [m.id, { name: m.name, city: m.city, kind: m.kind, cap: m.cap, speed: m.speed, hs: !!m.hs, run: m.run * 2.5, cost: m.cost, needs: m.needs, len: consistLength(m), accel: m.accel, curve: m.curve, units: m.coupled ?? 1, base: m.base ?? m.id }]),
);
export const FOLLOW_GAP = 0.35; // tiles kept free behind the vehicle ahead in the same lane
export const LINE_COLORS = ["#e4403a", "#2f8ae0", "#3fb35a", "#f2a516", "#9b59d0", "#e0559a", "#1fb5ad", "#8a6d3b"];
// colour-blind safe (after Okabe and Ito): no red next to green, and each one distinct in brightness too
export const SAFE_COLORS = ["#0072b2", "#e69f00", "#009e73", "#d55e00", "#cc79a7", "#56b4e9", "#8a6d3b", "#3a3f44"];
let linePalette = LINE_COLORS;
/** Settings: "classic" or "safe" colours for new lines. */
export function setLinePalette(name) { linePalette = name === "safe" ? SAFE_COLORS : LINE_COLORS; }
/** Give every line in this city a colour from the current palette, in order. */
export function recolourLines(st) { st.lines.forEach((l, k) => (l.color = linePalette[k % linePalette.length])); }
export const RADIUS = 3; // station catchment, tiles each way
export const PATIENCE = 75; // seconds before a waiting passenger gives up (at a plain stop)
export const MAX_WAIT = 48; // passengers a plain stop holds
export const OVERFLOW_LOSS = 0.15; // share of people who give up when they find a full platform (the rest squeeze on later)

// Station upgrades: more room, quicker boarding, calmer passengers, a wider pull.
export const STATION_LEVELS = [
  { name: "Stop", cost: 0, cap: 48, patience: 90, dwell: 2.2, radius: 3, draw: 1.0, perks: [] },
  { name: "Station", cost: 6000, cap: 100, patience: 125, dwell: 1.6, radius: 3, draw: 1.15, perks: ["Shelters and departure boards: passengers wait longer", "Wider doors on the platform: boarding 25% faster", "Room for 100 waiting"] },
  { name: "Hub", cost: 18000, cap: 180, patience: 160, dwell: 1.1, radius: 4, draw: 1.35, perks: ["Big hall: room for 180 waiting", "Boarding twice as fast as a stop", "Serves a wider area (4 tiles)", "Draws 35% more riders"] },
  { name: "Grand Central", cost: 80000, cap: 400, patience: 220, dwell: 0.8, radius: 5, draw: 1.7, grand: true, perks: ["The city's grand station hall, with a clock tower, beside the tracks", "Room for 400 waiting; boarding almost three times as fast as a stop", "Serves a wide area (5 tiles) and draws 70% more riders", "Intercity trains call here: it becomes your Centralen"] },
];
// An interchange (two or more kinds of transport calling: trams, buses, metro, trains, ferries) gets
// signs to every platform: people wait a bit longer, and more of them come.
export const INTERCHANGE = { draw: 1.15, patience: 1.15 };
const INTER_LEVELS = STATION_LEVELS.map((l) => ({ ...l, draw: l.draw * INTERCHANGE.draw, patience: l.patience * INTERCHANGE.patience }));
export const stationLevel = (s) => ((s?.modes?.length ?? 0) >= 2 ? INTER_LEVELS : STATION_LEVELS)[s?.tier ?? 0] ?? STATION_LEVELS[0];
export const GRAND = STATION_LEVELS.length - 1;
/** How far a station reaches: its level's radius, a tile more with a bike-share dock (people cycle the last bit). */
export const reachOf = (s) => stationLevel(s).radius + (s?.bikes ? 1 : 0);
export const DAY = 240; // seconds per in-game day (a game starts on Monday at 06:00)
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DWELL = 2.2;
const VERSION = 3;

export const idx = (x, y) => y * W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const isWater = (st, i) => st.grid[i] === "~";
export const isTunnel = (st, i) => (st.track[i] & TUNNEL) !== 0;
export const hasSurfaceTrack = (st, i) => (st.track[i] & HAS) !== 0 && !(st.track[i] & TUNNEL);

// ---------------------------------------------------------------- three levels: tunnels (-1), the street (0), viaducts (+1)
// Every tile can carry track on each level, each with its own connections, and the levels only meet
// at a ramp: a straight street tile that dips down into a tunnel or climbs up onto a viaduct.
// st.track holds the street level, or the tunnel level (marked TUNNEL) where there's nothing on the
// street; st.deep the tunnel level under a tile with street track; st.high the viaduct level.
export const SURFACE = 0, UNDER = 1, ABOVE = 2;
export const LEVELS = [SURFACE, UNDER, ABOVE];
/** Each level's height: a line's path marks tiles off the street with it ([x, y, -1] or [x, y, 1]). */
export const HEIGHT = [0, -1, 1];
export const levelOfHeight = (h) => (h === -1 ? UNDER : h === 1 ? ABOVE : SURFACE);
/** The levels a ramp reaches from each level. */
const NEXT = [[UNDER, ABOVE], [SURFACE], [SURFACE]];
/** The connection bits (and HAS) of one level of tile i. L: the city, or a draft of its levels. */
export function levelBits(L, i, level) {
  if (level === ABOVE) return (L.high?.[i] ?? 0) & 31;
  const t = L.track[i];
  if (level === SURFACE) return t & HAS && !(t & TUNNEL) ? t & 31 : 0;
  return t & TUNNEL ? t & 31 : (L.deep?.[i] ?? 0) & 31;
}
export const bitsAt = (st, i, level) => levelBits(st, i, level);
export const hasAnyTrack = (st, i) => LEVELS.some((lv) => levelBits(st, i, lv) & HAS);
// ---------------------------------------------------------------- railway and street track
// Track laid in a street is street track: trams (and the cars around them) share it. Track off the
// street (through plots and parks, over water, in tunnels and up on viaducts) is railway: fenced off,
// no cars, full speed. Metros and trains run on railway only; where railway meets a street it crosses
// it straight, at a level crossing with booms.
/** Railway crossing a street: straight across a street tile, with railway on both sides. */
export function isLevelCrossing(st, i) {
  if (st.zone[i] !== ZONE.STREET || isWater(st, i)) return false;
  const m = levelBits(st, i, SURFACE) & 15;
  if (m !== (N | S) && m !== (E | WEST)) return false;
  const x = i % W, y = (i / W) | 0;
  const ends = m === (N | S) ? [[x, y - 1], [x, y + 1]] : [[x - 1, y], [x + 1, y]];
  return ends.every(([nx, ny]) => inBounds(nx, ny) && st.zone[idx(nx, ny)] !== ZONE.STREET && (levelBits(st, idx(nx, ny), SURFACE) & HAS) !== 0);
}
/** "rail" (railway), "crossing" (a level crossing) or "street" (street track) for one level of tile i. */
export function trackKind(st, i, level = SURFACE) {
  if (level !== SURFACE || st.zone[i] !== ZONE.STREET || isWater(st, i)) return "rail";
  return isLevelCrossing(st, i) ? "crossing" : "street";
}
/** Vehicles that need railway (they don't run in the street). */
export const NEEDS_RAIL = new Set(["metro", "train"]);
/** How many tiles of a line's route run along a street (street track, not a level crossing). */
export function streetTilesOn(st, l) {
  let n = 0;
  for (const p of l?.path ?? []) if (!p[2] && trackKind(st, idx(p[0], p[1])) === "street") n++;
  return n;
}

/** Store one level of tile i, keeping the others. */
function setLevelBits(L, i, level, bits) {
  bits &= 31;
  if (level === ABOVE) { L.high[i] = bits & HAS ? bits : 0; return; }
  const s = level === SURFACE ? bits : levelBits(L, i, SURFACE);
  const u = level === UNDER ? bits : levelBits(L, i, UNDER);
  if (s & HAS) { L.track[i] = s; L.deep[i] = u & HAS ? u : 0; }
  else if (u & HAS) { L.track[i] = u | TUNNEL; L.deep[i] = 0; }
  else { L.track[i] = 0; L.deep[i] = 0; }
}
/** Where the connection from one level of tile i in direction `bit` leads: { n, level }, or null. The same level first, else a ramp. */
function linkIn(L, i, level, bit) {
  const d = DIRS.find((q) => q[2] === bit);
  const x = (i % W) + d[0], y = ((i / W) | 0) + d[1];
  if (!inBounds(x, y)) return null;
  const n = idx(x, y);
  if (levelBits(L, n, level) & d[3]) return { n, level };
  for (const o of NEXT[level]) if (levelBits(L, n, o) & d[3]) return { n, level: o };
  return null;
}
export const linkOf = (st, i, level, bit) => linkIn(st, i, level, bit);
/** Make sure a city has all three level arrays (older saves and test cities). */
const levelsOf = (st) => { st.deep ??= new Uint8Array(W * H); st.high ??= new Uint8Array(W * H); return st; };
/** A copy of all three levels, to try a change on before keeping it. */
const draftOf = (st) => { levelsOf(st); return { track: st.track.slice(), deep: st.deep.slice(), high: st.high.slice() }; };
/** Which level a station is on. */
export const levelOfStation = (s) => (s.under ? UNDER : s.high ? ABOVE : SURFACE);

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// ---------------------------------------------------------------- the city grows outward
// You start with Södermalm, Gamla stan and Norrmalm. When your stations cover enough of a
// district, the districts next to it (across the water too) join the map.
export const OPEN_AT = 0.3; // share of a district's land your stations must cover
export const NEIGHBOURS = {}; // filled for the current city (see useCity)
const openCache = new WeakMap();
/** Set of open districts (cached until st.open changes). */
function openSet(st) {
  const c = openCache.get(st);
  if (c && c.n === st.open.length) return c.set;
  const set = new Set(st.open);
  openCache.set(st, { n: st.open.length, set });
  return set;
}
export const isOpenDistrict = (st, d) => !st.open || openSet(st).has(d);
/** Can you build on this tile? Land: its district is open. Water: the nearest land is. */
export function isOpenTile(st, i) {
  if (!st.open) return true;
  const g = st.grid[i];
  if (g !== "~") return openSet(st).has(g);
  return openSet(st).has(districtNear(st, i % W, (i / W) | 0));
}
const landCount = {};

/** Share of each district's land within reach of a station on a line. */
export function coverage(st) {
  const onLine = new Set(st.lines.flatMap((l) => l.stations));
  const seen = new Uint8Array(W * H);
  const n = {};
  for (const s of st.stations) {
    if (!onLine.has(s.id)) continue;
    const head = stationById(st, s.group ?? s.id) ?? s;
    for (const i of catchmentTiles(s.x, s.y, reachOf(head))) {
      if (seen[i] || st.grid[i] === "~") continue;
      seen[i] = 1;
      n[st.grid[i]] = (n[st.grid[i]] ?? 0) + 1;
    }
  }
  const out = {};
  for (const d of Object.keys(DISTRICTS)) out[d] = (n[d] ?? 0) / (landCount[d] || 1);
  return out;
}

/** What opens next and what it takes: [{ d, via, have }] for every closed neighbour. */
export function growthStatus(st) {
  const cov = coverage(st);
  const next = [];
  for (const d of Object.keys(DISTRICTS)) {
    if (isOpenDistrict(st, d)) continue;
    const via = (NEIGHBOURS[d] ?? []).filter((q) => isOpenDistrict(st, q));
    if (!via.length) continue;
    const best = via.reduce((a, b) => (cov[b] > cov[a] ? b : a));
    next.push({ d, via: best, have: cov[best], options: via });
  }
  next.sort((a, b) => b.have - a.have);
  return { cov, next, open: st.open?.length ?? Object.keys(DISTRICTS).length, total: Object.keys(DISTRICTS).length };
}

/** Open any district whose neighbour is covered enough. Returns the newly opened ones. */
export const OPEN_EVERY = DAY * 3.5; // Grow Stockholm: at most one new district this often (two a week)
export function growCity(st) {
  if (!st.open) return [];
  const cov = coverage(st);
  st.coverage = cov;
  const career = st.mode === "career";
  if (career && st.t < (st.nextOpenAt ?? 0)) return [];
  // the best-covered neighbour opens first
  const ready = [];
  for (const d of Object.keys(DISTRICTS)) {
    if (isOpenDistrict(st, d)) continue;
    const via = (NEIGHBOURS[d] ?? []).filter((q) => isOpenDistrict(st, q) && cov[q] >= OPEN_AT).sort((a, b) => cov[b] - cov[a])[0];
    if (via) ready.push({ d, via, c: cov[via] });
  }
  ready.sort((a, b) => b.c - a.c);
  const opened = [];
  for (const { d, via } of career ? ready.slice(0, 1) : ready) {
    st.open.push(d);
    opened.push(d);
    emit(st, { type: "district-open", d, via, name: DISTRICTS[d].name });
  }
  if (career && opened.length) st.nextOpenAt = st.t + OPEN_EVERY;
  return opened;
}

// ---------------------------------------------------------------- goals
export const GOALS = []; // the current city's goals (see useCity)
const GOAL_TEXT = {
  first: () => ({ text: "Build two stations, draw a line between them and buy a tram.", reward: 3000 }),
  underground: () => ({ text: "Open an underground station on a running line.", reward: 8000 }),
  rush: () => ({ text: "Deliver 500 passengers.", reward: 10000 }),
  reach: (g) => ({ text: `Run a line to ${DISTRICTS[g.d]?.name}.` }),
  train: (g) => ({ text: `Run a train to ${DISTRICTS[g.d]?.name}.` }),
  tycoon: () => ({ text: "Have 3 000 000 kr in the bank.", reward: 0, win: true }),
  link: () => ({}),
};

function servedDistricts(st, line) {
  return new Set(line.stations.map((id) => stationById(st, id)?.d).filter(Boolean));
}
export function runningLines(st) {
  // intercity lines carry travellers to other cities, not people across town
  return st.lines.filter((l) => !l.broken && !l.intercity && st.vehicles.some((v) => v.line === l.id));
}
/** Is this goal met? */
function goalMet(st, g) {
  const lines = runningLines(st).filter((l) => !l.heritage); // goals are for your own lines, not the old ferry you start with
  if (g.kind === "first") return lines.length > 0;
  if (g.kind === "link") return lines.some((l) => { const d = servedDistricts(st, l); return g.a.some((x) => d.has(x)) && g.b.some((x) => d.has(x)); });
  if (g.kind === "underground") return lines.some((l) => l.stations.some((id) => stationById(st, id)?.under));
  if (g.kind === "rush") return st.delivered >= 500;
  if (g.kind === "reach") return lines.some((l) => servedDistricts(st, l).has(g.d));
  if (g.kind === "train") return lines.some((l) => servedDistricts(st, l).has(g.d) && st.vehicles.some((v) => v.line === l.id && ["metro", "train"].includes(VEHICLES[v.type]?.kind)));
  if (g.kind === "tycoon") return st.money >= 3000000;
  return false;
}

// ---------------------------------------------------------------- setup
export function newGame(seed = 7) {
  const { grid, zone } = generateMap();
  const r = rng(seed);
  const level = new Uint8Array(W * H);
  const variant = new Uint8Array(W * H);
  const landmark = new Int8Array(W * H).fill(-1);
  LANDMARKS.forEach((l, i) => (landmark[idx(l.x, l.y)] = i));
  for (let i = 0; i < W * H; i++) {
    variant[i] = Math.floor(r() * 256);
    const d = DISTRICTS[grid[i]];
    if (!d || landmark[i] >= 0 || zone[i] !== ZONE.LOT) continue;
    if (d.kind === "park") level[i] = r() < 0.12 ? 1 : 0;
    else if (d.kind === "city" || d.kind === "old" || d.kind === "modern") level[i] = r() < 0.97 ? 1 + Math.floor(r() * 2.4) : 0;
    else level[i] = r() < 0.86 ? (r() < 0.22 ? 2 : 1) : 0;
  }
  const st = {
    version: VERSION,
    city: CITY.id,
    seed,
    open: [...START_DISTRICTS],
    grid,
    zone,
    level,
    variant,
    use: startUses(grid, variant),
    landmark,
    track: new Uint8Array(W * H),
    deep: new Uint8Array(W * H),
    high: new Uint8Array(W * H),
    road: new Uint8Array(W * H),
    roadType: new Uint8Array(W * H), // index into ROAD_TYPES: street, one-way, boulevard, highway
    roadDir: new Uint8Array(W * H), // a one-way street: the direction bit cars may go
    fast: new Uint8Array(W * H), // high-speed railway on the ground
    streetRule: new Uint8Array(W * H),
    stations: [],
    lines: [],
    vehicles: [],
    nextId: 1,
    money: 40000,
    t: 0,
    delivered: 0,
    gaveUp: 0,
    earned: 0,
    spent: 0,
    goals: GOALS.map((g) => ({ id: g.id, done: false })),
    unlocked: { train: false },
    won: false,
    events: [],
    pricing: { ...DEFAULT_PRICING },
    happenings: [],
    nextEvent: 1,
    depots: [],
    weeks: [],
    strikes: 0,
    runCost: 0,
  };
  st.weekStart = weekStart(st);
  attachRandom(st);
  return st;
}

function attachRandom(st) {
  Object.defineProperty(st, "rand", { value: rng(st.seed * 7919 + Math.floor(st.t * 10)), enumerable: false, writable: true });
}

export function stationById(st, id) {
  return st.stations.find((s) => s.id === id);
}
/** The station on tile (x, y): on the given level, or (no level given) the street one first. A tile can hold one on each level. */
export function stationAt(st, x, y, level) {
  let any = null;
  for (const s of st.stations) {
    if (s.x !== x || s.y !== y) continue;
    if (levelOfStation(s) === (level ?? SURFACE)) return s;
    any ??= s;
  }
  return level == null ? any : null;
}
/** The top one of the stations on a tile (what a click or the bulldozer reaches first). */
export const topStationAt = (st, x, y) => stationAt(st, x, y, ABOVE) ?? stationAt(st, x, y, SURFACE) ?? stationAt(st, x, y, UNDER);
export function lineById(st, id) {
  return st.lines.find((l) => l.id === id);
}

export function emit(st, ev) {
  st.events.push(ev);
  if (st.events.length > 400) st.events.splice(0, st.events.length - 400);
}

// ---------------------------------------------------------------- track
/** Tiles from a to b: along the longer axis first, then the other (an L shape). */
export function lPath(ax, ay, bx, by) {
  const out = [[ax, ay]];
  let x = ax, y = ay;
  const xFirst = Math.abs(bx - ax) >= Math.abs(by - ay);
  const stepX = () => { while (x !== bx) { x += Math.sign(bx - x); out.push([x, y]); } };
  const stepY = () => { while (y !== by) { y += Math.sign(by - y); out.push([x, y]); } };
  if (xFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  return out;
}

/**
 * Which level each tile of a drag goes on: the tool's own (street, tunnel or viaduct), except that a
 * drag starting or ending where track of another level comes to a dead end joins it there (that tile
 * becomes the ramp). Where the other level's track runs on through the tile, or has a station on it,
 * the drag simply passes over or under on its own level, so the order you build things in doesn't
 * matter.
 */
function dragLevels(st, tiles, mode) {
  const want = mode === "tunnel" ? UNDER : mode === "elevated" ? ABOVE : SURFACE;
  return tiles.map(([x, y], k) => {
    if (!inBounds(x, y)) return want;
    const i = idx(x, y);
    const end = k === 0 || k === tiles.length - 1;
    if (bitsAt(st, i, want) & HAS || !end) return want;
    const nb = tiles.length > 1 ? tiles[k === 0 ? 1 : tiles.length - 2] : null;
    const dir = nb && DIRS.find(([dx, dy]) => x + dx === nb[0] && y + dy === nb[1]);
    return NEXT[want].find((o) => {
      if (!(bitsAt(st, i, o) & HAS)) return false;
      if (!dir) return true; // a single click on the other level: it's that track
      if (stationAt(st, x, y, o)) return false; // stations don't go on ramps
      const m = bitsAt(st, i, o) & 15;
      return (m & (m - 1)) === 0; // a dead end: carry on into it (the ramp, which has to be straight)
    }) ?? want;
  });
}
/** Price a stretch of track. mode: "surface" or "tunnel". Existing track is reused for free. */
export function planTrack(st, tiles, mode = "surface") {
  // the kinds of surface track: "street" keeps to streets, "fast" is high-speed railway (never in
  // the street, not even across it: it goes over or under); both are surface track
  const kind = mode;
  if (mode === "street" || mode === "fast") mode = "surface";
  let cost = 0, bridges = 0, fresh = 0, demolish = 0, streets = 0, homes = 0, jobs = 0, under = 0, over = 0, through = 0, rail = 0, crossings = 0;
  const levels = dragLevels(st, tiles, mode);
  for (const [k, [x, y]] of tiles.entries()) {
    if (!inBounds(x, y)) return { ok: false, cost, reason: "That's off the edge of the map." };
    const i = idx(x, y);
    if (bitsAt(st, i, levels[k]) & HAS) {
      // upgrading railway already there to high-speed: pay the difference
      if (kind === "fast" && levels[k] === SURFACE && !st.fast?.[i]) {
        if (st.zone[i] === ZONE.STREET && !isWater(st, i)) return { ok: false, cost, reason: "High-speed track can't run in or across a street: take it over on a viaduct or under in a tunnel." };
        cost += isWater(st, i) ? PRICES.highspeedBridge - PRICES.bridge : PRICES.highspeed - PRICES.track;
        fresh++;
      }
      continue;
    }
    if (!isOpenTile(st, i)) return { ok: false, cost, reason: closedReason(st, i) };
    if (levels[k] === SURFACE && mode === "surface" && isHighway(st, i)) return { ok: false, cost, reason: "Track can't run along or across a highway: take it over on a viaduct or under in a tunnel." };
    if (kind === "street" && levels[k] === SURFACE && (st.zone[i] !== ZONE.STREET || (isWater(st, i) && !st.road?.[i]))) return { ok: false, cost, reason: "Street track goes along streets. For track through the blocks, use Railway (Train tab), or draw a Tram street in the Roads menu." };
    if (kind === "fast" && levels[k] === SURFACE && st.zone[i] === ZONE.STREET && !isWater(st, i)) {
      const n = tiles.filter(([xx, yy]) => inBounds(xx, yy) && st.zone[idx(xx, yy)] === ZONE.STREET && !isWater(st, idx(xx, yy))).length;
      return { ok: false, cost, reason: `High-speed track can't cross a street at level: this way crosses ${n} street tile${n === 1 ? "" : "s"}. Lay a viaduct (or a tunnel) over them, then draw high-speed track up to each end.` };
    }
    if (mode === "tunnel" && hasSurfaceTrack(st, i)) under++; // passing under street track
    if (mode === "tunnel") {
      fresh++;
      cost += isWater(st, i) ? PRICES.tunnelWater : PRICES.tunnel;
      continue;
    }
    if (levels[k] === ABOVE) {
      // up on pillars: over streets, track and water; a house in the way is bought out
      if (st.landmark[i] >= 0) return { ok: false, cost, reason: `Can't build over ${LANDMARKS[st.landmark[i]].name.toLowerCase()}. Go round it, or tunnel under.` };
      if (st.places?.some((q) => q.i === i)) return { ok: false, cost, reason: "That's a council project. Go round it, or tunnel under." };
      fresh++;
      if (hasSurfaceTrack(st, i)) over++;
      if (isWater(st, i)) { cost += PRICES.viaductWater; bridges++; continue; }
      cost += PRICES.viaduct;
      // a house in the way stays: rebuilt round the viaduct (low ones under the deck, tall ones with a passage through)
      if (st.zone[i] === ZONE.LOT && st.level[i] && DISTRICTS[st.grid[i]]?.kind !== "park") { cost += PRICES.passage; through++; }
      continue;
    }
    if (st.landmark[i] >= 0) return { ok: false, cost, reason: `Can't build through ${LANDMARKS[st.landmark[i]].name.toLowerCase()}. Try a tunnel?` };
    const place = st.places?.find((q) => q.i === i);
    if (place) return { ok: false, cost, reason: `That's the new ${place.kind}. Go round it, or tunnel under.` };
    fresh++;
    if (isWater(st, i)) { cost += kind === "fast" ? PRICES.highspeedBridge : PRICES.bridge; bridges++; }
    else if (st.zone[i] === ZONE.STREET) {
      cost += PRICES.street; streets++;
      // straight across the street from off-street track on both sides: a level crossing
      const off = (t) => t && inBounds(t[0], t[1]) && st.zone[idx(t[0], t[1])] !== ZONE.STREET;
      if (off(tiles[k - 1]) && off(tiles[k + 1]) && (tiles[k - 1][0] !== tiles[k + 1][0]) !== (tiles[k - 1][1] !== tiles[k + 1][1])) crossings++;
    }
    else {
      rail++;
      cost += kind === "fast" ? PRICES.highspeed : PRICES.track;
      const d = DISTRICTS[st.grid[i]];
      if (st.level[i] && d.kind !== "park") { cost += PRICES.demolish; demolish++; homes += tileRes(st, i); jobs += tileJobs(st, i); }
    }
  }
  homes = Math.round(homes); jobs = Math.round(jobs);
  if (cost > st.money) return { ok: false, cost, bridges, fresh, demolish, streets, homes, jobs, under, over, through, levels, rail, crossings, reason: "Not enough money." };
  return { ok: true, cost, bridges, fresh, demolish, streets, homes, jobs, under, over, through, levels, rail, crossings, reason: null };
}

/** Street track on tile i leads down into a tunnel: returns the direction bit towards the tunnel, else 0. */
export function rampDir(st, i, L = st) { return rampTo(L, i, UNDER); }
/** Street track on tile i climbs up onto a viaduct: the direction bit towards it, else 0. */
export function rampUpDir(st, i, L = st) { return rampTo(L, i, ABOVE); }
function rampTo(L, i, level) {
  const m = levelBits(L, i, SURFACE);
  if (!(m & HAS)) return 0;
  for (const [, , bit] of DIRS) {
    if (!(m & bit)) continue;
    if (linkIn(L, i, SURFACE, bit)?.level === level) return bit;
  }
  return 0;
}

/** Tunnel mouths need a straight land tile in front of them to ramp down. */
function rampProblem(st, L = st) {
  for (let i = 0; i < W * H; i++) {
    // two levels heading out of the same side of a tile must both carry on, each on its own level
    const bits = LEVELS.map((lv) => levelBits(L, i, lv));
    for (const [, , b] of DIRS) {
      const out = LEVELS.filter((lv) => bits[lv] & HAS && bits[lv] & b);
      if (out.length > 1 && out.some((lv) => linkIn(L, i, lv, b)?.level !== lv)) return "Two levels of track can't both run into the same tile there: one of them would have to change level on top of the other.";
    }
    const down = rampTo(L, i, UNDER), up = rampTo(L, i, ABOVE);
    if (!down && !up) continue;
    if (down && up) return "A ramp can't climb and dip at once: leave a straight tile of street track between the tunnel and the viaduct.";
    // a bridge may run straight into a tunnel mouth in the rock, like at Slussen, or rise onto a high bridge
    if (isWater(st, i)) continue;
    const bit = down || up;
    const m = bits[SURFACE] & 15;
    const opposite = { [N]: S, [S]: N, [E]: WEST, [WEST]: E }[bit];
    if (m !== (bit | opposite)) return down ? "The tile in front of a tunnel mouth must be straight track (that's where the ramp goes)." : "The tile before a viaduct must be straight track (that's where the ramp climbs).";
    if (down && bits[UNDER] & HAS) return "There's a tunnel under the tile where the ramp would go.";
    if (up && bits[ABOVE] & HAS) return "There's a viaduct over the tile where the ramp would climb.";
    if (stationAt(st, i % W, (i / W) | 0, SURFACE)) return down ? "There's a station where the tunnel ramp would go." : "There's a station where the ramp would climb.";
  }
  return null;
}

export function buildTrack(st, tiles, mode = "surface") {
  const plan = planTrack(st, tiles, mode);
  if (!plan.ok) return plan;
  const kind = mode;
  if (mode === "street" || mode === "fast") mode = "surface";
  // lay it on a copy first so a bad tunnel mouth can be refused cleanly
  const L = draftOf(st), lv = plan.levels;
  tiles.forEach(([x, y], k) => {
    const i = idx(x, y);
    if (!(levelBits(L, i, lv[k]) & HAS)) setLevelBits(L, i, lv[k], HAS);
  });
  for (let k = 1; k < tiles.length; k++) {
    const [ax, ay] = tiles[k - 1], [bx, by] = tiles[k];
    const d = DIRS.find(([dx, dy]) => dx === bx - ax && dy === by - ay);
    if (!d) continue;
    const a = idx(ax, ay), b = idx(bx, by);
    setLevelBits(L, a, lv[k - 1], levelBits(L, a, lv[k - 1]) | d[2]);
    setLevelBits(L, b, lv[k], levelBits(L, b, lv[k]) | d[3]);
  }
  const problem = rampProblem(st, L);
  if (problem) return { ...plan, ok: false, reason: problem };
  tiles.forEach(([x, y], k) => {
    const i = idx(x, y);
    if (isWater(st, i) || !st.level[i]) return;
    if (lv[k] === SURFACE && !hasSurfaceTrack(st, i)) clearLot(st, i);
  });
  st.fast ??= new Uint8Array(W * H);
  tiles.forEach(([x, y], k) => {
    const i = idx(x, y);
    if (lv[k] !== SURFACE) return;
    if (kind === "fast") st.fast[i] = 1;
    else if (!(st.track[i] & HAS)) st.fast[i] = 0; // fresh ordinary track (an old flag from bulldozed track goes)
  });
  st.track = L.track;
  st.deep = L.deep;
  st.high = L.high;
  st.money -= plan.cost;
  st.spent += plan.cost;
  emit(st, { type: "build", cost: plan.cost, tiles: tiles.length, mode });
  recomputeLines(st);
  return plan;
}

// ---------------------------------------------------------------- stations
/** Why you can't build here yet. */
export function closedReason(st, i) {
  const d = st.grid[i] === "~" ? districtNear(st, i % W, (i / W) | 0) : st.grid[i];
  const via = (NEIGHBOURS[d] ?? []).filter((q) => isOpenDistrict(st, q)).map((q) => DISTRICTS[q].name);
  return `${DISTRICTS[d]?.name ?? "That area"} isn't part of your city yet. ${via.length ? `Cover more of ${via.join(" or ")} with stations to open it.` : "Grow your network towards it first."}`;
}

/** District a tile belongs to; for water, the nearest land (bridge stations). */
function districtNear(st, x, y) {
  for (let r = 0; r <= 5; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !inBounds(x + dx, y + dy)) continue;
      const g = st.grid[idx(x + dx, y + dy)];
      if (g !== "~") return g;
    }
  }
  return START_DISTRICTS[0];
}

/** Can a station go on tile (x, y)? `want`: the level to try first (SURFACE, UNDER or ABOVE); then the others. */
export function canPlaceStation(st, x, y, want) {
  if (!inBounds(x, y)) return { ok: false, reason: "That's off the map." };
  const i = idx(x, y);
  const has = (lv) => (bitsAt(st, i, lv) & HAS) !== 0;
  if (!LEVELS.some(has)) return { ok: false, reason: "Build track (or a tunnel, or a viaduct) here first." };
  const free = (lv) => has(lv) && !stationAt(st, x, y, lv) && !(lv === UNDER && isWater(st, i));
  const order = [want ?? SURFACE, SURFACE, ABOVE, UNDER];
  const level = order.find(free);
  if (level == null) {
    const n = LEVELS.filter((lv) => stationAt(st, x, y, lv)).length;
    if (n) return { ok: false, reason: n > 1 ? "There's a station on every level here already." : "There's already a station here." };
    return { ok: false, reason: "Underground stations need land above them for the entrance." };
  }
  const under = level === UNDER, high = level === ABOVE;
  // a station on another level of this tile: this becomes its platform on this level
  const other = LEVELS.filter((lv) => lv !== level).map((lv) => stationAt(st, x, y, lv)).find(Boolean) ?? null;
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  if (level === SURFACE && depotAt(st, x, y)) return { ok: false, reason: "That's a depot. Stations go on running track." };
  if (under && st.landmark[i] >= 0) return { ok: false, reason: "No room for an entrance under a landmark." };
  if (level === SURFACE && rampDir(st, i)) return { ok: false, reason: "That's the tunnel ramp. Put the station one tile further out, or in the tunnel." };
  if (level === SURFACE && rampUpDir(st, i)) return { ok: false, reason: "That's the ramp up to the viaduct. Put the station one tile further out, or up on the viaduct." };
  const m = bitsAt(st, i, level) & 15;
  const conns = [N, E, S, WEST].filter((b) => m & b).length;
  if (conns > 2 && level === SURFACE && !other) {
    // a street junction has no room for platforms: the station goes on the track just beside it
    const alt = besideJunction(st, x, y);
    if (alt) return { ...canPlaceStation(st, alt[0], alt[1], SURFACE), at: alt, moved: true };
    return { ok: false, reason: "No room for platforms on a street junction, nor beside it. Put the junction in a tunnel and the station can go right on it." };
  }
  // underground, a junction is a hall: the station goes right in it, and every branch stops there
  const ew = (m & (E | WEST)) !== 0, ns = (m & (N | S)) !== 0;
  const demolish = under && st.level[i] && DISTRICTS[st.grid[i]].kind !== "park";
  const cost = PRICES.station + (demolish ? PRICES.demolish : 0);
  if (cost > st.money) return { ok: false, reason: "Not enough money." };
  return { ok: true, reason: null, dir: conns > 2 ? "x" : ew && ns ? "c" : ns ? "v" : "h", under, high, level, other, bridge: isWater(st, i), cost, demolish: !!demolish };
}
/** The nearest tile of track beside a street junction where a station fits (one tile out, then two). */
function besideJunction(st, x, y) {
  const m = st.track[idx(x, y)] & 15;
  for (const far of [1, 2]) for (const [bit, dx, dy] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [WEST, -1, 0]]) {
    if (!(m & bit)) continue;
    const nx = x + dx * far, ny = y + dy * far;
    if (!inBounds(nx, ny)) continue;
    const j = idx(nx, ny), mj = st.track[j] & 15;
    if (!(st.track[j] & HAS) || [N, E, S, WEST].filter((b) => mj & b).length > 2) continue;
    const c = canPlaceStation(st, nx, ny, SURFACE);
    if (c.ok && !c.under) return [nx, ny];
  }
  return null;
}
/** A street tile where another street crosses the street track on it (platforms there would block it). */
export function streetCrossing(st, i) {
  return st.zone[i] === ZONE.STREET && isStreetJunction(st, i);
}

export function placeStation(st, x, y, want) {
  let c = canPlaceStation(st, x, y, want);
  if (!c.ok) return c;
  if (c.at) { [x, y] = c.at; c = { ...canPlaceStation(st, x, y, SURFACE), at: c.at }; } // clicked a street junction: it goes beside it
  const i = idx(x, y);
  const d = districtNear(st, x, y);
  // the other level of this tile, or right next to an existing station: then this is another platform of it
  const neighbour = c.other ?? stationNextTo(st, x, y);
  const head = neighbour ? headOf(st, neighbour.id) : null;
  const used = new Set(st.stations.map((s) => s.name));
  const name = head ? head.name : (STATION_NAMES[d] || []).find((n) => !used.has(n)) ?? `${DISTRICTS[d].name} ${st.stations.filter((s) => s.d === d).length + 1}`;
  if (c.demolish) clearLot(st, i);
  const id = st.nextId++;
  const platform = head ? platformsOf(st, head.id).length + 1 : 1;
  const s = { id, group: head ? head.id : id, platform, x, y, d: head ? head.d : d, name, dir: c.dir, under: c.under, ...(c.high ? { high: true } : {}), waiting: [], acc: 0, res: 0, jobs: 0, fun: 0, served: 0 };
  updateCatchment(st, s);
  st.stations.push(s);
  st.money -= c.cost;
  st.spent += c.cost;
  if (head && c.other) emit(st, { type: "news", text: `${name} gets ${c.under ? "an underground platform" : c.high ? "a platform up on the viaduct" : "a street-level platform"}, right on top of the others. Change levels without going outside.` });
  else if (head) emit(st, { type: "news", text: `${name} gets platform ${platform}. Lines can now pass through without queueing.` });
  else emit(st, { type: "news", text: c.under ? `${name} opens deep underground. Commuters marvel at the escalators.` : c.high ? `${name} opens up on the viaduct. The view from the platform is the talk of the town.` : `${name} opens! Locals cautiously optimistic.` });
  emit(st, { type: "build", cost: c.cost });
  return { ok: true, station: s, joined: !!head, stacked: !!c.other };
}

// ---------------------------------------------------------------- moving things: a station, stop, pier or depot to another tile
// It keeps its name, its waiting crowd and its place on every line; the lines find their way to
// the new spot over the track. A move that would cut a line off is refused.
export const MOVE_FEE = 0.25; // share of the price of a new one
/** Check a placement as if `thing` weren't there and money were no object (the move fee is checked on its own). */
function asIfGone(st, thing, fn) {
  const stations = st.stations, depots = st.depots, money = st.money;
  st.stations = stations.filter((q) => q !== thing);
  if (depots) st.depots = depots.filter((q) => q !== thing);
  st.money = Infinity;
  try { return fn(); } finally { st.stations = stations; if (depots) st.depots = depots; st.money = money; }
}
/** What moving whatever is at `from` to `to` costs, and whether it can go there. */
export function planMove(st, from, to) {
  if (!from || !to) return { ok: false, reason: "Pick a station, stop or depot to move." };
  const s = stationAt(st, from.x, from.y), dep = s ? null : depotAt(st, from.x, from.y);
  if (!s && !dep) return { ok: false, reason: "Nothing here to move." };
  if (from.x === to.x && from.y === to.y) return { ok: false, reason: "Drag it to where it should go.", same: true };
  if (dep) {
    const c = asIfGone(st, dep, () => canPlaceDepot(st, to.x, to.y));
    if (!c.ok) return c;
    const cost = Math.round(PRICES.depot * MOVE_FEE);
    if (cost > st.money) return { ok: false, reason: "Not enough money." };
    return { ok: true, cost, kind: "depot", name: "The depot", at: [to.x, to.y], thing: dep };
  }
  if (s.airport) return { ok: false, reason: "The airport station stays at the airport." };
  let c, at = [to.x, to.y], cost, kind;
  if (s.bus || s.ferry) {
    c = asIfGone(st, s, () => (s.ferry ? canPlacePier : canPlaceBusStop)(st, to.x, to.y));
    if (!c.ok) return c;
    kind = s.ferry ? "pier" : "stop";
    cost = Math.round((s.ferry ? PRICES.pier : PRICES.busStop) * MOVE_FEE);
  } else {
    c = asIfGone(st, s, () => canPlaceStation(st, to.x, to.y, levelOfStation(s)));
    if (!c.ok) return c;
    if (c.other && groupOf(st, c.other.id) !== groupOf(st, s.id)) return { ok: false, reason: `${headOf(st, c.other.id)?.name} is on the other level of that tile. To make a two-level station, add the platform with the Station tool.` };
    if (c.at) at = c.at; // a street junction: it goes beside it
    if (at[0] === from.x && at[1] === from.y) return { ok: false, reason: "That's where it is already.", same: true };
    // platforms stay together: a platform moves along its station, a lone station doesn't join another
    const others = platformsOf(st, groupOf(st, s.id)).filter((q) => q !== s);
    const beside = asIfGone(st, s, () => stationNextTo(st, at[0], at[1]));
    if (others.length && !(beside && groupOf(st, beside.id) === groupOf(st, s.id))) return { ok: false, reason: `A platform has to stay right beside the rest of ${s.name}.` };
    if (!others.length && beside) return { ok: false, reason: `That's right beside ${headOf(st, beside.id)?.name}. To make it a platform of it, build a new one with the Station tool.` };
    kind = c.under ? "underground" : "station";
    cost = Math.round(PRICES.station * MOVE_FEE) + (c.demolish ? PRICES.demolish : 0);
  }
  if (cost > st.money) return { ok: false, reason: "Not enough money." };
  // every line through it must still reach it over the track
  const cut = linesCutBy(st, s, at);
  if (cut.length) return { ok: false, reason: `${cut.length > 1 ? `Lines ${cut.join(" and ")}` : `Line ${cut[0]}`} couldn't reach it there: no ${s.bus ? "street" : s.ferry ? "water" : "track"} from its neighbours.` };
  return { ok: true, cost, kind, name: s.name, at, thing: s, place: c };
}
/** The lines that would lose their way if station s stood at `at`. */
function linesCutBy(st, s, at) {
  const lines = st.lines.filter((l) => l.stations.includes(s.id) && !l.broken);
  if (!lines.length) return [];
  const [x0, y0] = [s.x, s.y];
  s.x = at[0]; s.y = at[1];
  const cut = [];
  for (const l of lines) { recomputeLine(st, l); if (l.broken) cut.push(l.number); }
  s.x = x0; s.y = y0;
  for (const l of lines) recomputeLine(st, l);
  return cut;
}
/** Move whatever is at `from` to `to`. */
export function moveThing(st, from, to) {
  const p = planMove(st, from, to);
  if (!p.ok) return p;
  const [x, y] = p.at;
  if (p.kind === "depot") {
    p.thing.x = x; p.thing.y = y;
  } else {
    const s = p.thing, c = p.place;
    const i = idx(x, y);
    if (c.demolish || (s.ferry && st.level[i] && st.zone[i] === ZONE.LOT)) clearLot(st, i);
    s.x = x; s.y = y;
    if (s.ferry) s.berth = c.berth;
    else if (!s.bus) { s.dir = c.dir; s.under = c.under; if (c.high) s.high = true; else delete s.high; }
    if (platformsOf(st, groupOf(st, s.id)).length === 1) s.d = s.bus || s.ferry ? st.grid[i] : districtNear(st, x, y);
    updateCatchment(st, headOf(st, s.id) ?? s);
    recomputeLines(st);
  }
  st.money -= p.cost;
  st.spent += p.cost;
  emit(st, { type: "build", cost: p.cost });
  emit(st, { type: "moved", kind: p.kind, x, y, from });
  emit(st, { type: "news", text: p.kind === "depot" ? "The depot moves house. The night crew packs the brushes and the bubble machine." : `${p.name} moves to a new spot${p.kind === "underground" ? ", deep underground" : ""}. The regulars follow, grumbling cheerfully.` });
  return p;
}

// ---------------------------------------------------------------- sinking track: street track into a tunnel, for the difference
/** Price of a surface tile of track, and of the tunnel under it. */
const surfacePrice = (st, i) => (isWater(st, i) ? PRICES.bridge : st.zone[i] === ZONE.STREET ? PRICES.street : PRICES.track);
const tunnelPrice = (st, i) => (isWater(st, i) ? PRICES.tunnelWater : PRICES.tunnel);
/** Sinking existing track along `tiles` underground: cost is the difference to a tunnel. */
export function planTunnelUpgrade(st, tiles) {
  let cost = 0, n = 0, stations = 0;
  const track = st.track.slice();
  for (const [x, y] of tiles) {
    if (!inBounds(x, y)) return { ok: false, cost, reason: "That's off the edge of the map." };
    const i = idx(x, y);
    if (!(st.track[i] & HAS)) return { ok: false, cost, reason: "Drag along existing track to sink it." };
    if (st.track[i] & TUNNEL) continue;
    if (bitsAt(st, i, UNDER) & HAS) return { ok: false, cost, reason: "A tunnel already runs under this track. Sink the stretch beside it, or move one of them." };
    if (depotAt(st, x, y)) return { ok: false, cost, reason: "Depots stay above ground: move it off this stretch first." };
    const s = stationAt(st, x, y, SURFACE);
    if (s?.bus) return { ok: false, cost, reason: `${s.name} is a bus stop on this street, and bus stops can't stand over a tunnel. Move it first.` };
    if (s && isWater(st, i)) return { ok: false, cost, reason: `${s.name} is on a bridge: an underground station needs land above it.` };
    if (s && st.landmark[i] >= 0) return { ok: false, cost, reason: `No room for an entrance to ${s.name} under a landmark.` };
    if (s) stations++;
    cost += tunnelPrice(st, i) - surfacePrice(st, i);
    n++;
    track[i] |= TUNNEL;
  }
  if (!n) return { ok: false, cost, reason: "That's underground already." };
  levelsOf(st);
  const problem = rampProblem(st, { track, deep: st.deep, high: st.high });
  if (problem) return { ok: false, cost, n, reason: problem };
  if (cost > st.money) return { ok: false, cost, n, stations, reason: "Not enough money." };
  return { ok: true, cost, n, stations, reason: null, track };
}
export function upgradeToTunnel(st, tiles) {
  const p = planTunnelUpgrade(st, tiles);
  if (!p.ok) return p;
  st.track = p.track;
  for (const [x, y] of tiles) {
    const s = stationAt(st, x, y, SURFACE);
    if (!s || s.under || s.bus) continue;
    s.under = true;
    const m = st.track[idx(x, y)] & 15;
    if ([N, E, S, WEST].filter((b) => m & b).length > 2) s.dir = "x";
  }
  st.money -= p.cost;
  st.spent += p.cost;
  recomputeLines(st);
  emit(st, { type: "build", cost: p.cost, tiles: p.n, mode: "tunnel" });
  const lines = st.lines.filter((l) => !l.ferry && !l.bus && l.path?.some(([px, py]) => tiles.some(([tx, ty]) => tx === px && ty === py))).map((l) => l.number);
  emit(st, { type: "news", text: `${lines.length ? `${lines.length > 1 ? `Lines ${lines.join(" and ")} go` : `Line ${lines[0]} goes`}` : "The track goes"} underground for ${p.n} tile${p.n === 1 ? "" : "s"}${p.stations ? `, ${p.stations === 1 ? "a station" : `${p.stations} stations`} with ${p.stations === 1 ? "it" : "them"}` : ""}. The street above gets its cobbles back.` });
  const { track, ...plan } = p;
  return plan;
}

// ---------------------------------------------------------------- stations with several platforms
/** The station a platform belongs to (its first platform holds the waiting passengers). */
export const groupOf = (st, id) => stationById(st, id)?.group ?? id;
export const headOf = (st, id) => stationById(st, groupOf(st, id));
export const platformsOf = (st, groupId) => st.stations.filter((s) => (s.group ?? s.id) === groupId).sort((a, b) => (a.platform ?? 1) - (b.platform ?? 1));
export const isHead = (s) => (s.group ?? s.id) === s.id;
/**
 * A station on a parallel track right beside (x, y): the tile across the track, not one
 * joined to this tile by track (that's the next stop along the same line).
 */
export function stationNextTo(st, x, y) {
  const here = st.track[idx(x, y)];
  for (const [dx, dy, bit] of DIRS) {
    if (here & bit) continue; // along the track: same line, different stop
    const s = stationAt(st, x + dx, y + dy);
    if (s) return s;
  }
  return null;
}

/**
 * The kinds of transport calling at a station: its lines' vehicles (tram, metro, train), and buses
 * and ferries stopping right beside any of its platforms.
 */
export function modesAt(st, head) {
  const out = new Set();
  if (!head) return out;
  const plats = platformsOf(st, head.id);
  const tiles = new Set(plats.flatMap((p) => platformTiles(st, p)));
  const ids = new Set(plats.map((p) => p.id));
  // stops right beside the platforms (a bus stop on the street outside, a pier on the quay)
  for (const q of st.stations) {
    if (ids.has(q.id) || !(q.bus || q.ferry)) continue;
    if ([...tiles].some((t) => Math.abs((t % W) - q.x) <= 1 && Math.abs(((t / W) | 0) - q.y) <= 1)) ids.add(q.id);
  }
  for (const l of st.lines) {
    if (!l.stations.some((x) => ids.has(x))) continue;
    for (const v of st.vehicles) if (v.line === l.id) { const k = VEHICLES[v.type]?.kind; if (k) out.add(k); }
  }
  return out;
}
/** Keep every station's list of the transport calling there up to date (interchanges). */
function updateModes(st) {
  for (const s of st.stations) {
    if (s.group != null && s.group !== s.id) continue;
    const m = [...modesAt(st, s)].sort();
    if (m.join() !== (s.modes ?? []).join()) {
      const wasInter = (s.modes?.length ?? 0) >= 2;
      s.modes = m;
      for (const p of platformsOf(st, s.id)) p.modes = m;
      if (!wasInter && m.length >= 2 && !s.bus && !s.ferry) emit(st, { type: "news", text: `${s.name} is an interchange now: ${m.join(", ")} meet here. Signs to every platform, and more riders.` });
    }
  }
}
/** Why this station can't become the Grand Central (null if it can). */
export function grandLock(st, head) {
  const other = st.stations.find((q) => (q.tier ?? 0) >= GRAND && q.id !== head?.id);
  if (other) return `${other.name} is already the city's Grand Central: there's only one.`;
  const m = new Set(head?.modes ?? []);
  const miss = [!m.has("train") && "trains", !m.has("metro") && "the metro", !(m.has("tram") || m.has("bus")) && "trams or buses"].filter(Boolean);
  return miss.length ? `A Grand Central needs trains, the metro, and trams or buses all calling here. Still missing: ${miss.join(", ")}.` : null;
}
/** Upgrade a station (all its platforms) to the next level. */
// ---------------------------------------------------------------- station extras: park and ride, bike share
export const PERKS = {
  parkRide: { name: "Park and ride", cost: 8000, text: "A car park by the station: drivers from the district leave the car here and ride in (a quarter more of them take your network)." },
  bikes: { name: "Bike-share dock", cost: 2500, text: "Rental bikes at the door: people cycle the last bit, so the station reaches a tile further." },
};
/**
 * A museum line: a line whose vehicles are all from before 1950 can run as a museum line. At the
 * weekend its stops draw day-trippers (a third more set off from them, and they're favourite
 * places to go), and the old cars are part of the fun.
 */
export function canMuseum(st, l) {
  const vs = st.vehicles.filter((v) => v.line === l.id);
  if (!vs.length) return { ok: false, reason: "Put some vintage vehicles on it first." };
  const old = vs.every((v) => (YEAR_OF[VEHICLES[v.type]?.base ?? v.type] ?? 1904) < 1950);
  if (!old) return { ok: false, reason: "A museum line runs only vehicles from before 1950." };
  if (st.mode === "career" && (st.era ?? 1) < 3) return { ok: false, reason: "Nobody misses the old cars yet: museum lines from 1968." };
  return { ok: true };
}
export function setMuseum(st, lineId, on) {
  const l = lineById(st, lineId);
  if (!l) return { ok: false };
  if (on) { const c = canMuseum(st, l); if (!c.ok) return c; }
  l.museum = !!on;
  if (on) emit(st, { type: "news", text: `Line ${l.number} becomes a museum line: polished brass, conductors in old uniforms, and day-trippers at the weekend.` });
  return { ok: true };
}
const museumStops = (st) => { const out = new Set(); for (const l of st.lines) if (l.museum && !l.broken) for (const id of l.stations) out.add(groupOf(st, id)); return out; };
export function addPerk(st, id, perk) {
  const head = headOf(st, id), p = PERKS[perk];
  if (!head || !p) return { ok: false, reason: "That station is gone." };
  if (head.portal || head.ferry) return { ok: false, reason: "Not here." };
  if (head[perk]) return { ok: false, reason: `${head.name} already has one.` };
  if (st.money < p.cost) return { ok: false, reason: "Not enough money." };
  st.money -= p.cost; st.spent += p.cost;
  head[perk] = true;
  updateCatchment(st, head);
  st.roadCount = (st.roadCount ?? 0) + 1; // the trips are worked out again
  emit(st, { type: "news", text: `${head.name} gets ${perk === "parkRide" ? "a park-and-ride car park" : "a bike-share dock"}.` });
  return { ok: true };
}
export function upgradeStation(st, id) {
  const head = headOf(st, id);
  if (!head) return { ok: false, reason: "That station is gone." };
  const tier = head.tier ?? 0;
  const next = STATION_LEVELS[tier + 1];
  if (!next) return { ok: false, reason: `${head.name} is already the Grand Central.` };
  if (next.grand) { head.modes = [...modesAt(st, head)].sort(); const lock = grandLock(st, head); if (lock) return { ok: false, reason: lock }; }
  if (next.cost > st.money) return { ok: false, reason: "Not enough money." };
  head.tier = tier + 1;
  for (const p of platformsOf(st, head.id)) p.tier = head.tier;
  if (next.grand) { st.central = head.id; emit(st, { type: "news", text: `${head.name} is the Grand Central! A stone hall with a clock tower, the metro below, trams and buses at the door, and the intercity trains call here.` }); }
  st.money -= next.cost;
  st.spent += next.cost;
  updateCatchment(st, head);
  if (!next.grand) emit(st, { type: "news", text: next.name === "Hub" ? `${head.name} becomes a hub! There's a bakery in the concourse now.` : `${head.name} gets shelters and departure boards. Commuters cautiously delighted.` });
  emit(st, { type: "upgrade", station: head.id, tier: head.tier });
  return { ok: true, tier: head.tier, level: next };
}

export function catchmentTiles(x, y, radius = RADIUS) {
  const out = [];
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    if (inBounds(x + dx, y + dy)) out.push(idx(x + dx, y + dy));
  }
  return out;
}

// ---------------------------------------------------------------- land use
// Every lot is homes (0) or shops and offices (1). A district starts with its own mix; a
// homes lot has lots of homes and a few jobs (a corner shop), a shops lot the other way round,
// scaled so a district's totals come out as before. Building near a station decides what goes up.
export const USE = { HOMES: 0, SHOPS: 1 };
const shopShare = (d) => Math.min(0.85, Math.max(0.08, d.jobs / (d.res + d.jobs + 1e-9)));
const MINOR = 0.25; // the other use's share on a lot
function startUses(grid, variant) {
  const use = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const d = DISTRICTS[grid[i]];
    if (d && d.kind !== "park") use[i] = ((variant[i] * 131 + i * 7) % 256) / 256 < shopShare(d) ? 1 : 0;
  }
  return use;
}
const resMul = (d, u) => (u ? MINOR : 1) / (1 - shopShare(d) + MINOR * shopShare(d));
const jobsMul = (d, u) => (u ? 1 : MINOR) / (shopShare(d) + MINOR * (1 - shopShare(d)));
/** Homes (0) or shops and offices (1) on tile i. */
export const useOf = (st, i) => (st.use ? st.use[i] : 0);

export function tileRes(st, i) {
  if (st.open && st.grid[i] !== "~" && !openSet(st).has(st.grid[i])) return 0;
  const d = DISTRICTS[st.grid[i]];
  return d ? d.res * st.level[i] * (d.kind === "park" ? 1 : resMul(d, useOf(st, i))) : 0;
}
export function tileJobs(st, i) {
  const place = st.places?.find((q) => q.i === i);
  if (place && isOpenDistrict(st, st.grid[i])) return place.jobs;
  const d = DISTRICTS[st.grid[i]];
  if (!d) return 0;
  const park = d.kind === "park" && !hasSurfaceTrack(st, i) ? 1 : 0;
  return d.jobs * Math.max(st.level[i] * (d.kind === "park" ? 1 : jobsMul(d, useOf(st, i))), park) + (st.landmark[i] >= 0 ? 25 : 0);
}

/** Pull down whatever stands on lot i; says how many homes and jobs went with it. */
function clearLot(st, i) {
  if (!st.level[i]) return;
  const homes = Math.round(tileRes(st, i)), jobs = Math.round(tileJobs(st, i));
  st.level[i] = 0;
  st.levelVer = (st.levelVer ?? 0) + 1;
  emit(st, { type: "demolish", i, homes, jobs });
}
const totalsCache = new WeakMap();
/**
 * How built-up each district is now against how it started: homes and jobs on its lots, as a
 * share of the first time we looked. The trip model scales each district by it.
 */
export function districtBuilt(st) {
  const c = totalsCache.get(st);
  if (c && c.ver === (st.levelVer ?? 0)) return c.built;
  const now = {};
  for (let i = 0; i < W * H; i++) {
    const g = st.grid[i];
    if (!DISTRICTS[g] || st.zone[i] !== ZONE.LOT) continue;
    const d = DISTRICTS[g], t = (now[g] ??= { res: 0, jobs: 0 });
    t.res += d.res * st.level[i] * (d.kind === "park" ? 1 : resMul(d, useOf(st, i)));
    t.jobs += d.jobs * st.level[i] * (d.kind === "park" ? 1 : jobsMul(d, useOf(st, i)));
  }
  st.baseTotals ??= now;
  const built = {};
  for (const g of Object.keys(now)) {
    const b = st.baseTotals[g] ?? now[g];
    built[g] = { res: b.res ? Math.min(3, Math.max(0.15, now[g].res / b.res)) : 1, jobs: b.jobs ? Math.min(3, Math.max(0.15, now[g].jobs / b.jobs)) : 1 };
  }
  totalsCache.set(st, { ver: st.levelVer ?? 0, built });
  return built;
}

/** Things people go to on a day out: landmarks, parks, the old town. */
export function tileFun(st, i) {
  const d = DISTRICTS[st.grid[i]];
  if (!d || (st.open && !openSet(st).has(st.grid[i]))) return 0;
  return (st.landmark[i] >= 0 ? 30 : 0) + (d.kind === "park" || st.zone[i] === ZONE.PARK ? 3 : 0) + (d.kind === "old" ? 1.5 * st.level[i] : 0) + (st.streetRule?.[i] === 2 ? 2 : 0) + (st.zone[i] === ZONE.STREET && st.roadType?.[i] === 4 ? 1.5 : 0);
}

export function updateCatchment(st, s) {
  if (s.portal) { s.res = s.jobs = s.fun = 0; return; } // the edge of the map: nobody lives at a portal
  let res = 0, jobs = 0, fun = 0;
  for (const i of catchmentTiles(s.x, s.y, reachOf(s))) { res += tileRes(st, i); jobs += tileJobs(st, i); fun += tileFun(st, i); }
  s.res = Math.round(res); // whole people (lots of homes or shops count in fractions)
  s.jobs = Math.round(jobs);
  s.fun = fun;
}

// ---------------------------------------------------------------- bulldoze
export function bulldozeRefund(st, x, y) {
  const i = idx(x, y);
  if (depotAt(st, x, y)) return Math.round(PRICES.depot / 2);
  if (!hasAnyTrack(st, i) && !stationAt(st, x, y) && st.road?.[idx(x, y)]) return Math.round((isWater(st, idx(x, y)) ? PRICES.roadBridge : PRICES.road) / 2);
  if (stationAt(st, x, y)?.bus) return Math.round(PRICES.busStop / 2);
  if (stationAt(st, x, y)?.ferry) return Math.round(PRICES.pier / 2);
  if (stationAt(st, x, y)) return Math.round(PRICES.station / 2);
  if (bitsAt(st, i, ABOVE) & HAS) return Math.round((isWater(st, i) ? PRICES.viaductWater : PRICES.viaduct) / 2);
  if (!(st.track[i] & HAS)) return 0;
  const price = isTunnel(st, i) ? (isWater(st, i) ? PRICES.tunnelWater : PRICES.tunnel) : isWater(st, i) ? PRICES.bridge : st.zone[i] === ZONE.STREET ? PRICES.street : PRICES.track;
  return Math.round(price / 2);
}

export function bulldoze(st, x, y) {
  if (!inBounds(x, y)) return { ok: false, reason: "Nothing there." };
  const i = idx(x, y);
  const dep = depotAt(st, x, y);
  if (dep) {
    st.depots = st.depots.filter((q) => q !== dep);
    st.money += Math.round(PRICES.depot / 2);
    emit(st, { type: "depot-removed", x, y });
    return { ok: true, depot: true };
  }
  const s = topStationAt(st, x, y);
  if (!s && !hasAnyTrack(st, i) && st.road?.[i]) {
    st.road[i] = 0;
    if (st.streetRule) st.streetRule[i] = 0;
    st.zone[i] = ZONE.LOT;
    st.money += Math.round((isWater(st, i) ? PRICES.roadBridge : PRICES.road) / 2);
    emit(st, { type: "road-removed", i });
    recomputeLines(st);
    return { ok: true, road: true };
  }
  if (s) {
    const refund = bulldozeRefund(st, x, y);
    const others = platformsOf(st, s.group ?? s.id).filter((q) => q !== s);
    st.stations = st.stations.filter((q) => q !== s);
    st.money += refund;
    for (const l of [...st.lines]) {
      if (!l.stations.includes(s.id)) continue;
      l.stations = l.stations.filter((id) => id !== s.id);
      if (l.stations.length < 2) deleteLine(st, l.id);
    }
    if (others.length && isHead(s)) {
      // the station lives on: the next platform takes over the waiting crowd (and being Centralen)
      const heir = others[0];
      if (st.central === s.id) st.central = heir.id;
      if (st.yard === s.id) st.yard = heir.id;
      for (const q of others) q.group = heir.id;
      others.forEach((q, k) => (q.platform = k + 1));
      heir.waiting = s.waiting;
      heir.served = (heir.served ?? 0) + (s.served ?? 0);
      for (const v of st.vehicles) for (const p of v.load) if (p.dest === s.id) p.dest = heir.id;
      for (const q of st.stations) for (const p of q.waiting) if (p.dest === s.id) p.dest = heir.id;
      updateCatchment(st, heir);
    } else if (others.length) {
      others.forEach((q, k) => (q.platform = k + 1));
    } else {
      if (st.yard === s.id) st.yard = null;
      if (st.central === s.id) { st.central = null; emit(st, { type: "news", text: `${s.name} is gone, and with it your Centralen. Make another station Centralen for the trains out of town.` }); }
      for (const v of st.vehicles) v.load = v.load.filter((p) => p.dest !== s.id);
      for (const q of st.stations) q.waiting = q.waiting.filter((p) => p.dest !== s.id);
    }
    recomputeLines(st);
    emit(st, { type: "bulldoze", refund });
    return { ok: true, refund, what: "station" };
  }
  if (hasAnyTrack(st, i)) {
    const refund = bulldozeRefund(st, x, y);
    levelsOf(st);
    // the top level first: the viaduct, then the street track, then the tunnel
    const level = [ABOVE, SURFACE, UNDER].find((lv) => bitsAt(st, i, lv) & HAS);
    const m = bitsAt(st, i, level);
    for (const [, , bit, opp] of DIRS) {
      if (!(m & bit)) continue;
      const r = linkOf(st, i, level, bit);
      if (r) setLevelBits(st, r.n, r.level, bitsAt(st, r.n, r.level) & ~opp);
    }
    setLevelBits(st, i, level, 0);
    st.money += refund;
    recomputeLines(st);
    emit(st, { type: "bulldoze", refund });
    return { ok: true, refund, what: level === ABOVE ? "viaduct" : "track" };
  }
  return { ok: false, reason: "Nothing to bulldoze here." };
}

// ---------------------------------------------------------------- lines
/** A station's place in the track graph: its tile, on the tunnel level if it's underground. */
const nodeOf = (s) => idx(s.x, s.y) + levelOfStation(s) * W * H;
/** Track-graph nodes (tile + level × W·H) one step on from node c. */
function nextNodes(st, c, railOnly = false) {
  const WH = W * H, t = c % WH, level = Math.floor(c / WH);
  const m = bitsAt(st, t, level), out = [];
  for (const [, , bit] of DIRS) {
    if (!(m & bit)) continue;
    const r = linkOf(st, t, level, bit);
    if (r && !(railOnly && r.level === SURFACE && trackKind(st, r.n) === "street")) out.push(r.n + r.level * WH);
  }
  return out;
}
function bfs(st, a, b, railOnly = false) {
  const start = nodeOf(a), goal = nodeOf(b);
  if (start === goal) return [start];
  const prev = new Int32Array(3 * W * H).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === goal) break;
    for (const n of nextNodes(st, c, railOnly)) {
      if (prev[n] !== -1) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[goal] === -1) return null;
  const path = [goal];
  while (path[path.length - 1] !== start) path.push(prev[path[path.length - 1]]);
  return path.reverse();
}

function recomputeLine(st, line) {
  const seq = line.loop ? [...line.stations, line.stations[0]] : line.stations;
  const tiles = [];
  const stops = [];
  for (let k = 0; k < seq.length; k++) {
    const s = stationById(st, seq[k]);
    if (!s) { line.broken = true; line.path = null; return; }
    if (k === 0) { tiles.push(line.ferry ? s.berth ?? idx(s.x, s.y) : line.bus ? idx(s.x, s.y) : nodeOf(s)); stops.push(0); continue; }
    const from = stationById(st, seq[k - 1]);
    const p = line.ferry ? waterBfs(st, from, s) : line.bus ? roadBfs(st, from, s) : (line.rail && bfs(st, from, s, true)) || bfs(st, from, s);
    if (!p) { line.broken = true; line.path = null; return; }
    tiles.push(...p.slice(1));
    stops.push(tiles.length - 1);
  }
  // [x, y] on the street, [x, y, -1] in a tunnel, [x, y, 1] up on a viaduct
  line.path = tiles.map((n) => { const t = n % (W * H), h = HEIGHT[Math.floor(n / (W * H))]; return h ? [t % W, (t / W) | 0, h] : [t % W, (t / W) | 0]; });
  line.stops = stops;
  line.length = tiles.length - 1;
  line.broken = line.length < 1;
  // where the route bends (vehicles slow down there)
  line.turns = [];
  for (let k = 1; k < line.path.length - 1; k++) {
    const [ax, ay] = line.path[k - 1], [bx, by] = line.path[k], [cx, cy] = line.path[k + 1];
    if (bx - ax !== cx - bx || by - ay !== cy - by) line.turns.push(k);
  }
}

export function recomputeLines(st) {
  for (const l of st.lines) recomputeLine(st, l);
  for (const v of st.vehicles) {
    const l = lineById(st, v.line);
    if (l?.path && v.pos > l.length) v.pos = l.length;
  }
}

/** The station's platforms on the other levels of its tile. */
export function siblingsOf(st, id) {
  const s = stationById(st, id);
  if (!s || s.bus || s.ferry) return [];
  return LEVELS.filter((lv) => lv !== levelOfStation(s)).map((lv) => stationAt(st, s.x, s.y, lv)).filter(Boolean);
}
export const twinOf = (st, id) => siblingsOf(st, id)[0] ?? null;
/**
 * Which platform of each stop a line calls at. A station can have a platform on each level of its
 * tile (tunnel, street, viaduct): the line uses whichever ones its track reaches by the shortest way,
 * chosen over the whole line at once, so a street line stays on the street and a tunnel line in the
 * tunnel rather than ramping between them. Only if nothing on the stop's tile connects does it fall
 * back to another platform of the same station, and after that to a new platform on a level whose
 * track runs past the stop (placed for the usual price): a station always works.
 * Returns { ids, add }: add lists the new platforms needed, as { k, x, y, level }.
 */
const FAR = 1e9, OTHER_PLATFORM = 1000, NEW_PLATFORM = 2000;
function planLevels(st, ids, loop = false) {
  const opts = ids.map((id) => {
    const s = stationById(st, id);
    if (!s || s.bus || s.ferry || s.airport) return [{ id, s, pen: 0 }];
    const out = [{ id, s, pen: 0 }];
    for (const q of siblingsOf(st, id)) out.push({ id: q.id, s: q, pen: 0 });
    for (const q of platformsOf(st, groupOf(st, id))) if (!out.some((o) => o.id === q.id) && !q.bus && !q.ferry) out.push({ id: q.id, s: q, pen: OTHER_PLATFORM });
    for (const lv of LEVELS) {
      if (stationAt(st, s.x, s.y, lv) || !(bitsAt(st, idx(s.x, s.y), lv) & HAS)) continue;
      const c = canPlaceStation(st, s.x, s.y, lv);
      if (c.ok && c.level === lv && !c.at) out.push({ id: null, s: { x: s.x, y: s.y, under: lv === UNDER, high: lv === ABOVE }, level: lv, pen: NEW_PLATFORM });
    }
    return out;
  });
  const memo = new Map();
  const dist = (a, b) => {
    const key = `${nodeOf(a.s)}>${nodeOf(b.s)}`;
    if (!memo.has(key)) { const p = bfs(st, a.s, b.s); memo.set(key, p ? p.length - 1 : FAR); }
    return memo.get(key);
  };
  // the cheapest choice along the line (and round, for a loop: each choice at the first stop in turn)
  let best = null;
  for (const first of loop ? opts[0] : [null]) {
    let row = opts[0].map((o) => ({ cost: first && o !== first ? FAR * 4 : o.pen, path: [o] }));
    for (let k = 1; k < opts.length; k++) {
      row = opts[k].map((o) => {
        let pick = null;
        for (const r of row) {
          const c = r.cost + dist(r.path[r.path.length - 1], o) + o.pen;
          if (!pick || c < pick.cost) pick = { cost: c, path: [...r.path, o] };
        }
        return pick;
      });
    }
    for (const r of row) {
      const total = r.cost + (loop ? dist(r.path[r.path.length - 1], r.path[0]) : 0);
      if (!best || total < best.cost) best = { cost: total, path: r.path };
    }
  }
  if (!best || best.cost >= FAR) return { ids: [...ids], add: [] };
  return {
    ids: best.path.map((o) => o.id),
    add: best.path.map((o, k) => (o.id == null ? { k, x: o.s.x, y: o.s.y, level: o.level } : null)).filter(Boolean),
  };
}
/** The platforms a line calls at (see planLevels); a stop needing a new platform keeps the one given. */
export function pickLevels(st, ids, loop = false) {
  const p = planLevels(st, ids, loop);
  return p.ids.map((id, k) => id ?? ids[k]);
}
/** Choose each stop's platform, building any new one the line needs. { ok, ids, added } or { ok: false, reason }. */
function levelsFor(st, ids, loop) {
  const p = planLevels(st, ids, loop);
  const added = [];
  for (const a of p.add) {
    const r = placeStation(st, a.x, a.y, a.level);
    if (!r.ok) return { ok: false, reason: `${stationById(st, ids[a.k])?.name ?? "That station"} needs a platform ${a.level === UNDER ? "underground" : a.level === ABOVE ? "on the viaduct" : "on the street"} for this line: ${r.reason}` };
    p.ids[a.k] = r.station.id;
    added.push(r.station);
  }
  for (const s of added) emit(st, { type: "news", text: `${headOf(st, s.id)?.name ?? s.name} gets a platform ${s.under ? "underground" : s.high ? "up on the viaduct" : "on the street"} for the new line (${PRICES.station.toLocaleString("sv-SE")} kr).` });
  return { ok: true, ids: p.ids, added };
}
export function createLine(st, stationIds, loop = false) {
  const given = stationIds.filter((id, k) => k === 0 || id !== stationIds[k - 1]);
  if (given.length < 2) return { ok: false, reason: "A line needs at least two stations." };
  const lv = levelsFor(st, given, loop);
  if (!lv.ok) return lv;
  const ids = lv.ids;
  const usedColors = new Set(st.lines.map((l) => l.color));
  const color = linePalette.find((c) => !usedColors.has(c)) ?? linePalette[st.lines.length % linePalette.length];
  const number = Math.max(0, ...st.lines.filter((l) => !l.heritage).map((l) => l.number)) + 1; // the heritage ferry keeps its own number
  const kinds = new Set(ids.map((id) => stopMode(stationById(st, id))));
  if (kinds.size > 1) return { ok: false, reason: "A line runs between bus stops, between ferry piers or between tram stations, not a mix." };
  const bus = kinds.has("bus"), ferry = kinds.has("ferry");
  const line = { id: st.nextId++, number, color, stations: ids, loop: loop && ids.length >= 3, path: null, stops: [], length: 0, broken: false, bus };
  if (ferry) line.ferry = true;
  recomputeLine(st, line);
  if (line.broken) {
    const s = ids.map((id) => stationById(st, id));
    if (bus) return { ok: false, reason: "No street connects those bus stops." };
    if (ferry) return { ok: false, reason: "No open water connects those piers." };
    for (let k = 1; k < s.length; k++) {
      if (!bfs(st, s[k - 1], s[k])) return { ok: false, reason: `No track connects ${s[k - 1].name} and ${s[k].name}.` };
    }
    return { ok: false, reason: "Those stations aren't connected by track." };
  }
  st.lines.push(line);
  emit(st, { type: "news", text: `Line ${number} announced: ${ids.map((id) => stationById(st, id).name).join(" – ")}.` });
  return { ok: true, line };
}

/** Change a line's stops (and loop setting) in place. Vehicles keep running. */
export function updateLine(st, id, stationIds, loop) {
  const l = lineById(st, id);
  if (!l) return { ok: false, reason: "That line is gone." };
  const given = stationIds.filter((s, k) => k === 0 || s !== stationIds[k - 1]);
  if (given.length < 2) return { ok: false, reason: "A line needs at least two stations." };
  const mode = l.ferry ? "ferry" : l.bus ? "bus" : "rail";
  if (given.some((x) => stopMode(stationById(st, x)) !== mode)) return { ok: false, reason: l.ferry ? "Ferry lines only call at piers." : l.bus ? "Bus lines only stop at bus stops." : "Tram lines only stop at tram stations." };
  const lv = levelsFor(st, given, loop);
  if (!lv.ok) return lv;
  const ids = lv.ids;
  if (ids.some((x) => stopMode(stationById(st, x)) !== mode)) return { ok: false, reason: l.ferry ? "Ferry lines only call at piers." : l.bus ? "Bus lines only stop at bus stops." : "Tram lines only stop at tram stations." };
  const before = { stations: l.stations, loop: l.loop };
  l.stations = ids;
  l.loop = !!loop && ids.length >= 3;
  recomputeLine(st, l);
  if (l.broken) {
    const s = ids.map((x) => stationById(st, x));
    let reason = "Those stations aren't connected by track.";
    for (let k = 1; k < s.length; k++) if (!bfs(st, s[k - 1], s[k])) { reason = `No track connects ${s[k - 1].name} and ${s[k].name}.`; break; }
    l.stations = before.stations;
    l.loop = before.loop;
    recomputeLine(st, l);
    return { ok: false, reason };
  }
  for (const v of st.vehicles) if (v.line === id) v.pos = Math.min(v.pos, l.length);
  // passengers riding to a stop that left the line get off for free at the next stop
  const onLine = new Set(ids);
  for (const v of st.vehicles) if (v.line === id) for (const p of v.load) if (!onLine.has(p.dest)) p.dest = ids[0];
  return { ok: true, line: l };
}

/** Where to slot a new station into a line so the detour is smallest. */
export function bestInsertIndex(st, line, stationId) {
  const s = stationById(st, stationId);
  const pts = line.stations.map((id) => stationById(st, id));
  let best = pts.length, bestCost = Infinity;
  const d = (a, b) => manhattan(a, b);
  // at either end
  const endCost = d(pts[pts.length - 1], s);
  const startCost = d(pts[0], s);
  if (endCost < bestCost) { bestCost = endCost; best = pts.length; }
  if (startCost < bestCost) { bestCost = startCost; best = 0; }
  for (let k = 1; k < pts.length; k++) {
    const extra = d(pts[k - 1], s) + d(s, pts[k]) - d(pts[k - 1], pts[k]);
    if (extra < bestCost) { bestCost = extra; best = k; }
  }
  return best;
}

export function deleteLine(st, id) {
  const l = lineById(st, id);
  if (!l) return { ok: false };
  let refund = 0;
  for (const v of st.vehicles.filter((v) => v.line === id)) refund += Math.round(VEHICLES[v.type].cost / 2);
  st.vehicles = st.vehicles.filter((v) => v.line !== id);
  st.lines = st.lines.filter((q) => q !== l);
  st.money += refund;
  // an intercity line gone (Centralen or its portal bulldozed): its route closes, and an unused portal goes
  if (l.intercity) {
    const link = st.links?.find((q) => q.id === l.intercity);
    if (link) { st.links = st.links.filter((q) => q !== link); emit(st, { type: "news", text: `The trains to ${l.name ?? "out of town"} have stopped: the line to the edge is gone. Open the route again from the City tab.` }); }
    for (const p of st.stations.filter((q) => q.portal)) if (!st.lines.some((q) => q.stations.includes(p.id))) st.stations = st.stations.filter((q) => q !== p);
  }
  return { ok: true, refund };
}

export function buyVehicle(st, lineId, type = "tram") {
  const l = lineById(st, lineId);
  const spec = VEHICLES[type];
  if (!spec) return { ok: false, reason: "There's no such vehicle." };
  if (!l || l.broken) return { ok: false, reason: "That line isn't running." };
  if (l.intercity && spec.kind !== "train") return { ok: false, reason: "Only trains run out of town." };
  const lock = vehicleLock(st, type);
  if (lock) return { ok: false, reason: lock };
  if (l.ferry || spec.kind === "ferry") { if (!(l.ferry && spec.kind === "ferry")) return { ok: false, reason: l.ferry ? "Ferry lines need boats." : "Boats run on ferry lines, between piers." }; }
  else if ((spec.kind === "bus") !== !!l.bus) return { ok: false, reason: l.bus ? "Bus lines need buses." : "Buses run on bus lines (bus stops), not on track." };
  if (NEEDS_RAIL.has(spec.kind)) { const n = railRoute(st, l); if (n) return { ok: false, reason: railReason(spec, l, n) }; }
  const short = platformLock(st, l, type);
  if (short) return { ok: false, reason: short };
  if (spec.cost > st.money) return { ok: false, reason: "Not enough money." };
  const n = st.vehicles.filter((v) => v.line === lineId).length;
  const k = l.stops.length > 1 ? (n * Math.max(1, Math.floor(l.stops.length / 2))) % (l.stops.length - (l.loop ? 1 : 0)) : 0;
  // starts in the depot and rolls out as soon as its first stop is clear
  const v = { id: st.nextId++, line: lineId, type, pos: l.stops[k] ?? 0, dir: 1, dwell: 1, load: [], trips: 0, depot: true, cond: 1 };
  st.vehicles.push(v);
  st.money -= spec.cost;
  st.spent += spec.cost;
  const quips = {
    tram: "The driver has already rung the bell 40 times.",
    metro: "Commuters admire its shiny doors.",
    train: "It's so long the conductor needs a bike.",
    bus: "The driver already knows every regular by name.",
    ferry: "The skipper toots hello to every rowing boat.",
  };
  emit(st, { type: "news", text: `New on line ${l.number}: ${spec.name} from ${spec.city}. ${quips[spec.kind] ?? ""}` });
  return { ok: true, vehicle: v };
}

/**
 * Put line l on the railway for trains: it keeps to railway from now on, if its stops are linked by
 * railway. Returns how many tiles still run along a street (0: trains can use it). A line that can't
 * avoid the street goes back to how it was unless it already had trains.
 */
function railRoute(st, l) {
  if (!l || l.bus || l.ferry) return 0;
  const had = !!l.rail;
  l.rail = true;
  recomputeLine(st, l);
  const n = streetTilesOn(st, l);
  if (n && !had) { l.rail = false; recomputeLine(st, l); }
  return n;
}
/** Could trains run on line l (a railway route between all its stops), without changing anything? */
export function railOk(st, l) {
  if (!l || l.bus || l.ferry) return false;
  const seq = l.loop ? [...l.stations, l.stations[0]] : l.stations;
  for (let k = 0; k < seq.length; k++) {
    const s = stationById(st, seq[k]);
    if (!s || (levelOfStation(s) === SURFACE && trackKind(st, idx(s.x, s.y)) === "street")) return false;
    if (k && !bfs(st, stationById(st, seq[k - 1]), s, true)) return false;
  }
  return true;
}
const railReason = (spec, l, n) => `The ${spec.name} needs railway, but line ${l.number} runs ${n} tile${n === 1 ? "" : "s"} along a street. Give it railway off the street (it can cross streets), in a tunnel or on a viaduct.`;
/** Can vehicle vid run on line lineId? Trams and trains on track, buses on bus lines, boats on ferry lines. */
export function canTransfer(st, vid, lineId) {
  const v = st.vehicles.find((q) => q.id === vid), l = lineById(st, lineId);
  if (!v || !l) return { ok: false, reason: "No such vehicle or line." };
  if (v.line === lineId) return { ok: false, reason: "It already runs on that line." };
  if (l.broken) return { ok: false, reason: "That line isn't running." };
  const kind = VEHICLES[v.type]?.kind;
  if (l.intercity && kind !== "train") return { ok: false, reason: "Only trains run out of town." };
  if (lineById(st, v.line)?.intercity && !l.intercity) return { ok: false, reason: "Intercity trains stay on their route (sell them in the City tab)." };
  if (!!l.ferry !== (kind === "ferry")) return { ok: false, reason: l.ferry ? "Ferry lines need boats." : "Boats only sail between piers." };
  if (!l.ferry && !!l.bus !== (kind === "bus")) return { ok: false, reason: l.bus ? "Bus lines need buses." : "Buses can't run on track." };
  if (NEEDS_RAIL.has(kind)) { const n = railRoute(st, l); if (n) return { ok: false, reason: railReason(VEHICLES[v.type], l, n) }; }
  const short = platformLock(st, l, v.type);
  if (short) return { ok: false, reason: short };
  return { ok: true };
}
/** Whoever's aboard v gets off at the nearest stop on line l, to wait for the next one. */
function unload(st, v, l, keep = 0) {
  if (v.load.length <= keep) return;
  const off = v.load.splice(keep);
  const p = l && vehiclePosition(st, v);
  const stop = p && l.stations.map((id) => headOf(st, id)).filter(Boolean).sort((x, y) => Math.abs(x.x - p.x) + Math.abs(x.y - p.y) - (Math.abs(y.x - p.x) + Math.abs(y.y - p.y)))[0];
  if (stop) for (const q of off) if (q.dest !== stop.id) stop.waiting.push({ ...q, t0: st.t });
}
/**
 * Move a vehicle to another line. Whoever's aboard gets off at the nearest stop on the old line to
 * wait for the next one, and the vehicle rolls out of the new line's depot like a new one.
 */
export function transferVehicle(st, vid, lineId) {
  const c = canTransfer(st, vid, lineId);
  if (!c.ok) return c;
  const v = st.vehicles.find((q) => q.id === vid), from = lineById(st, v.line), to = lineById(st, lineId);
  unload(st, v, from);
  const n = st.vehicles.filter((q) => q.line === lineId).length;
  const k = to.stops.length > 1 ? (n * Math.max(1, Math.floor(to.stops.length / 2))) % (to.stops.length - (to.loop ? 1 : 0)) : 0;
  Object.assign(v, { line: lineId, pos: to.stops[k] ?? 0, dir: 1, dwell: 1, load: [], depot: true, speed: 0, waitJ: null, queued: false, qSm: 0 });
  return { ok: true, from: from?.number, to: to.number };
}
// ---------------------------------------------------------------- coupled sets
// Two of the same rail vehicle can run coupled as one: twice the room, one driver (so cheaper to run
// than two), and only one slot on the track, so a full-up line can carry more. A pair needs longer
// platforms: every stop on the line a Station for trams, a Hub for metros and trains.
export const COUPLE_FEE = 400; // the workshop's fee for each pair coupled
/** The station tier every stop needs for this vehicle: 0 for single ones. */
// ---------------------------------------------------------------- platform length
// A platform runs along the track either side of its stop, 1 to 6 tiles long, and a vehicle only
// calls where it fits: a tram on one tile, a metro on two or three, a long-distance train on four.
// A vehicle may overhang the ends a little (0.6 of a tile in all).
export const MAX_PLATFORM = 6, PLATFORM_SLACK = 0.6;
/** The platform length (tiles) a vehicle of this type needs. */
export const platformNeed = (type) => Math.max(1, Math.ceil((VEHICLES[type]?.len ?? 1) - PLATFORM_SLACK - 1e-9));
/** The tiles platform s covers: its own, then along the track either way (straight, same level, free). */
export function platformTiles(st, s, want = s?.plen ?? 1) {
  if (!s || s.bus || s.ferry || s.airport) return s ? [idx(s.x, s.y)] : [];
  const level = levelOfStation(s), i0 = idx(s.x, s.y);
  const m = bitsAt(st, i0, level) & 15;
  const out = [i0];
  // straight through, or the end of the line (it grows back along the track)
  const end = m === N || m === S || m === E || m === WEST;
  if (m !== (N | S) && m !== (E | WEST) && !end) return out; // bends and junctions: just the one tile
  const axis = m & (N | S) ? N | S : E | WEST;
  const [dx, dy] = axis === (N | S) ? [0, 1] : [1, 0];
  const ok = (x, y) => {
    if (!inBounds(x, y)) return false;
    const i = idx(x, y), mi = bitsAt(st, i, level) & 15;
    if (!mi || (mi & ~axis) || stationAt(st, x, y, level)) return false;
    if (level === SURFACE && (rampDir(st, i) || rampUpDir(st, i) || isLevelCrossing(st, i) || (st.zone[i] === ZONE.STREET && isStreetJunction(st, i)))) return false;
    return true;
  };
  const open = { 1: !end || m === S || m === E, [-1]: !end || m === N || m === WEST };
  for (let d = 1; out.length < want && (open[1] || open[-1]); d++) {
    for (const side of [1, -1]) {
      if (out.length >= want || !open[side]) continue;
      const x = s.x + dx * d * side, y = s.y + dy * d * side;
      if (ok(x, y)) out.push(idx(x, y)); else open[side] = false;
    }
  }
  return out;
}
/** How long platform s is now (older saves keep the length their vehicles needed). */
export const platformLen = (st, s) => Math.max(platformTiles(st, s).length, s?.plenOld ?? 1);
/** Why line l's platforms are too short for this vehicle (null when they all fit it). */
export function platformLock(st, l, type) {
  if (!l || l.bus || l.ferry || !VEHICLES[type]) return null;
  const need = platformNeed(type);
  if (need <= 1) return null;
  const short = [...new Set(l.stations)].map((id) => stationById(st, id)).filter((q) => q && platformLen(st, q) < need);
  if (!short.length) return null;
  return `The ${VEHICLES[type].name} needs ${need}-tile platforms: ${short.length === 1 ? `${short[0].name} is` : `${short.length} stops are`} too short. Lengthen them (on the line page, or a stop's card).`;
}
/** What lengthening line l's short platforms for this vehicle would take: { need, stops, tiles, cost, blocked } */
export function lengthenPlan(st, l, type) {
  const need = platformNeed(type), stops = [], blocked = [];
  let tiles = 0;
  for (const id of new Set(l?.stations ?? [])) {
    const q = stationById(st, id);
    if (!q || platformLen(st, q) >= need) continue;
    const can = platformTiles(st, q, need).length;
    if (can < need) { blocked.push(q.name); continue; }
    stops.push(q);
    tiles += need - platformTiles(st, q).length;
  }
  return { need, stops, tiles, cost: tiles * PRICES.platform, blocked };
}
/** Lengthen line l's platforms so this vehicle fits everywhere. */
export function lengthenFor(st, lineId, type) {
  const l = lineById(st, lineId), p = lengthenPlan(st, l, type);
  if (p.blocked.length) return { ok: false, reason: `No room to lengthen ${p.blocked.join(", ")}: the platform needs ${p.need} tiles of straight track (no junctions, ramps, crossings or other stops in the way).` };
  if (!p.stops.length) return { ok: false, reason: "The platforms already fit it." };
  if (p.cost > st.money) return { ok: false, reason: "Not enough money." };
  for (const q of p.stops) q.plen = p.need;
  st.money -= p.cost;
  st.spent += p.cost;
  emit(st, { type: "news", text: `Longer platforms at ${p.stops.map((q) => q.name).join(", ")}: ${p.need} tiles now, room for longer trains.` });
  return { ok: true, n: p.stops.length, cost: p.cost, need: p.need };
}
/** Lengthen one platform by a tile. */
export function lengthenPlatform(st, id) {
  const q = stationById(st, id);
  if (!q || q.bus || q.ferry || q.airport) return { ok: false, reason: "That's not a platform." };
  const now = platformTiles(st, q).length;
  if (now >= MAX_PLATFORM) return { ok: false, reason: `Platforms go up to ${MAX_PLATFORM} tiles.` };
  if (platformTiles(st, q, now + 1).length <= now) return { ok: false, reason: "No room: a platform needs straight track either side (no junctions, ramps, crossings or other stops)." };
  if (PRICES.platform > st.money) return { ok: false, reason: "Not enough money." };
  q.plen = now + 1;
  st.money -= PRICES.platform;
  st.spent += PRICES.platform;
  return { ok: true, len: now + 1 };
}
/** How line l could couple its single vehicles in pairs: { base, type, pairs, fee, lock } or null. */
export function couplePlan(st, l) {
  if (!l) return null;
  const count = {};
  for (const v of st.vehicles) if (v.line === l.id && VEHICLES[v.type]?.units === 1 && VEHICLES[v.type + "+2"]) count[v.type] = (count[v.type] ?? 0) + 1;
  const [base, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!base || n < 2) return null;
  const type = base + "+2", pairs = Math.floor(n / 2);
  return { base, type, pairs, fee: pairs * COUPLE_FEE, lock: platformLock(st, l, type) };
}
/** Couple a line's single vehicles of its commonest kind in pairs. */
export function coupleVehicles(st, lineId) {
  const l = lineById(st, lineId), plan = couplePlan(st, l);
  if (!plan) return { ok: false, reason: "It takes two of the same vehicle on the line to make a pair." };
  if (plan.lock) return { ok: false, reason: plan.lock };
  if (plan.fee > st.money) return { ok: false, reason: "Not enough money." };
  const singles = st.vehicles.filter((v) => v.line === lineId && v.type === plan.base);
  for (let k = 0; k + 1 < singles.length; k += 2) {
    const a = singles[k], b = singles[k + 1];
    unload(st, b, l);
    a.type = plan.type;
    a.cond = Math.min(a.cond ?? 1, b.cond ?? 1);
    st.vehicles = st.vehicles.filter((q) => q !== b);
  }
  st.money -= plan.fee;
  st.spent += plan.fee;
  const spec = VEHICLES[plan.type];
  emit(st, { type: "news", text: `Line ${l.number} now runs ${plan.pairs} coupled ${spec.name.replace(" ×2", "")} set${plan.pairs === 1 ? "" : "s"}: ${spec.cap} aboard each, one driver.` });
  return { ok: true, n: plan.pairs };
}
/** Split a line's coupled sets back into single vehicles (the second half rolls out of the depot). */
export function uncoupleVehicles(st, lineId) {
  const l = lineById(st, lineId);
  const sets = st.vehicles.filter((v) => v.line === lineId && (VEHICLES[v.type]?.units ?? 1) > 1);
  if (!l || !sets.length) return { ok: false, reason: "No coupled sets on this line." };
  for (const v of sets) {
    v.type = VEHICLES[v.type].base;
    unload(st, v, l, VEHICLES[v.type].cap);
    st.vehicles.push({ id: st.nextId++, line: lineId, type: v.type, pos: v.pos, dir: v.dir, dwell: 1, load: [], trips: 0, depot: true, cond: v.cond ?? 1 });
  }
  return { ok: true, n: sets.length };
}
export function sellVehicle(st, vid) {
  const v = st.vehicles.find((q) => q.id === vid);
  if (!v) return { ok: false };
  st.vehicles = st.vehicles.filter((q) => q !== v);
  const refund = Math.round(VEHICLES[v.type].cost / 2);
  st.money += refund;
  return { ok: true, refund };
}

// ---------------------------------------------------------------- simulation
function stopStation(line, k) {
  return line.loop && k === line.stations.length ? line.stations[0] : line.stations[k];
}

export const MAX_CHANGES = 2;

/**
 * Journey planner. For each station (by its head platform): every station reachable with at
 * most MAX_CHANGES changes of line, the first station to get off at (hop), and how many changes.
 */
export const WALK_TRANSFER = 3; // tiles: stops this close are a short walk apart (bus stop to metro, say)
/** Are these two stations a short walk apart? */
export function walkClose(st, a, b) {
  const x = headOf(st, a), y = headOf(st, b);
  return !!x && !!y && x.id !== y.id && Math.abs(x.x - y.x) + Math.abs(x.y - y.y) <= WALK_TRANSFER;
}
/**
 * For every station: how to reach every other one. hop = where you first get off,
 * board = where you get on (a nearby stop if the first line doesn't call here), changes = lines - 1.
 * A short walk between nearby stops is allowed when starting, when changing and at the end.
 */
export function routeTable(st) {
  const lines = runningLines(st).map((l) => [...new Set(l.stations.map((id) => groupOf(st, id)))]);
  const linesAt = new Map();
  lines.forEach((gs, li) => gs.forEach((g) => { if (!linesAt.has(g)) linesAt.set(g, []); linesAt.get(g).push(li); }));
  const groups = [...linesAt.keys()];
  const near = new Map(groups.map((g) => [g, []]));
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
    if (walkClose(st, groups[i], groups[j])) { near.get(groups[i]).push(groups[j]); near.get(groups[j]).push(groups[i]); }
  }
  const table = new Map();
  for (const origin of groups) {
    const rides = new Map([[origin, 0]]);
    const hop = new Map(), board = new Map();
    const queue = [origin];
    for (let qi = 0; qi < queue.length; qi++) {
      const u = queue[qi];
      if (rides.get(u) > MAX_CHANGES) continue;
      for (const b of [u, ...near.get(u)]) {
        for (const li of linesAt.get(b) ?? []) {
          for (const w of lines[li]) {
            if (rides.has(w) || w === b) continue;
            rides.set(w, rides.get(u) + 1);
            hop.set(w, u === origin ? w : hop.get(u));
            board.set(w, u === origin ? b : board.get(u));
            queue.push(w);
          }
        }
      }
    }
    // a short walk from where you get off gets you there too
    for (const w of queue) {
      if (w === origin) continue;
      for (const n of near.get(w)) {
        if (rides.has(n)) continue;
        rides.set(n, rides.get(w));
        hop.set(n, hop.get(w));
        board.set(n, board.get(w));
      }
    }
    const m = new Map();
    for (const [g, n] of rides) if (g !== origin && n > 0 && !near.get(origin).includes(g)) m.set(g, { hop: hop.get(g), board: board.get(g), changes: n - 1 });
    table.set(origin, m);
  }
  return table;
}

export function pickWeighted(r, items, weight) {
  let total = 0;
  for (const it of items) total += weight(it);
  if (total <= 0) return items[Math.floor(r() * items.length)];
  let x = r() * total;
  for (const it of items) { x -= weight(it); if (x <= 0) return it; }
  return items[items.length - 1];
}

function grow(st, s, n) {
  const r = st.rand;
  const tiles = catchmentTiles(s.x, s.y, reachOf(s));
  for (let k = 0; k < n; k++) {
    const i = tiles[Math.floor(r() * tiles.length)];
    if (r() > 0.07 * lotAppeal(st, i)) continue; // a boulevard draws new building, a highway's noise keeps it away
    const d = DISTRICTS[st.grid[i]];
    if (!d || d.kind === "park" || !isOpenDistrict(st, st.grid[i]) || st.landmark[i] >= 0 || st.zone[i] !== ZONE.LOT || hasSurfaceTrack(st, i) || stationAt(st, i % W, (i / W) | 0) || st.level[i] >= 3) continue;
    const homes0 = tileRes(st, i), jobs0 = tileJobs(st, i);
    // a new building (or now and then a rebuild) decides what it is: shops right by the station,
    // otherwise whatever the neighbourhood is short of
    if (st.use && (!st.level[i] || r() < 0.2)) {
      const byStation = Math.abs((i % W) - s.x) + Math.abs(((i / W) | 0) - s.y) <= 1;
      const short = (s.jobs ?? 0) / Math.max(1, (s.res ?? 0) + (s.jobs ?? 0)) < shopShare(d) * 0.9;
      const promenade = lotAppeal(st, i) > 1 && r() < 0.4; // shops and cafés like a promenade
      // a dear lot, rebuilt, goes to offices and shops: the people who lived there are priced out
      const dear = st.level[i] && landValue(st, i) > 1.7 && r() < 0.35 && !useOf(st, i);
      st.use[i] = (byStation ? r() < 0.75 : short || promenade || dear) ? 1 : 0;
      if (dear && st.use[i]) { st.pricedOut = (st.pricedOut ?? 0) + 1; if (st.pricedOut % 12 === 1) emit(st, { type: "news", text: `Rents are rising in ${DISTRICTS[st.grid[i]].name}: another block of flats turns into offices and shops, and its tenants move out to cheaper districts.` }); }
    }
    st.level[i]++;
    st.levelVer = (st.levelVer ?? 0) + 1;
    const dHomes = Math.round(tileRes(st, i) - homes0), dJobs = Math.round(tileJobs(st, i) - jobs0);
    s.grown ??= { homes: 0, jobs: 0, storeys: 0, shops: 0 };
    s.grown.homes += Math.max(0, dHomes); s.grown.jobs += Math.max(0, dJobs); s.grown.storeys++;
    if (st.level[i] === 1 && useOf(st, i)) s.grown.shops++;
    emit(st, { type: "grow", i, level: st.level[i], use: useOf(st, i), homes: dHomes, jobs: dJobs, station: s.id });
  }
}

function arrive(st, v, line, sid) {
  // passengers wait at the station as a whole, whichever platform the vehicle uses
  const s = headOf(st, sid);
  if (!s) return;
  const here = s.id;
  const spec = VEHICLES[v.type];
  const lvl = stationLevel(s);
  let paid = 0, n = 0, changing = 0;
  const routes = routesNow(st);
  v.load = v.load.filter((p) => {
    if (p.dest === here || ((p.hop ?? p.dest) === here && walkClose(st, here, p.dest))) {
      paid += p.fare;
      n++;
      if (p.event && p.leg === "there") { const e = st.happenings?.find((q) => q.uid === p.event); if (e) e.served++; }
      if (p.trip) { const l = st.links?.find((q) => q.id === p.trip); const fare = l ? linkFare(l) : 0; st.money += fare; st.intercityEarned = (st.intercityEarned ?? 0) + fare; if (l) l.carried = (l.carried ?? 0) + 1; }
      return false;
    }
    if ((p.hop ?? p.dest) === here) {
      // change lines here: wait for the next leg
      const next = routes.get(here)?.get(p.dest);
      // the next line may call at a stop round the corner: walk over there
      const at = next?.board && next.board !== here ? headOf(st, next.board) ?? s : s;
      // people changing lines squeeze onto a crowded platform; only on a packed one do some give up
      const squeeze = at.waiting.length < stationLevel(at).cap * 1.5 || (at.overflow = (at.overflow ?? 0) + OVERFLOW_LOSS) < 1;
      if (!squeeze) at.overflow -= 1;
      if (next && squeeze) {
        p.hop = next.hop;
        p.t0 = st.t;
        p.changes = (p.changes ?? 0) + 1;
        if (at !== s) p.walked = (p.walked ?? 0) + 1;
        at.waiting.push(p);
        changing++;
      } else { st.gaveUp++; lostWhy(st, next ? "change-full" : "change-noroute"); }
      return false;
    }
    return true;
  });
  line.alighted = (line.alighted ?? 0) + n + changing; // everyone this line carried to a stop
  if (n) {
    paid *= rivalCut(st, s); // a rival's buses take some of the riders here
    st.money += paid;
    st.earned += paid;
    st.delivered += n;
    s.served += n;
    emit(st, { type: "coin", station: here, amount: paid, n });
    grow(st, s, n);
  }
  if (changing) {
    st.transfers = (st.transfers ?? 0) + changing;
    emit(st, { type: "transfer", station: here, n: changing });
  }
  const onLine = new Set(line.stations.map((id) => groupOf(st, id)));
  onLine.delete(here);
  // off duty: "Not in service", nobody new gets on, it heads for the depot once empty
  const room = lineResting(st, line) ? 0 : spec.cap - v.load.length;
  let boarded = 0;
  if (room > 0) {
    s.waiting = s.waiting.filter((p) => {
      if (boarded < room && onLine.has(p.hop ?? p.dest)) { v.load.push(p); boarded++; return false; }
      return true;
    });
  }
  v.dwell = lvl.dwell;
  if (s.portal) {
    // off the map and back: away for the trip, and paying for it
    const link = st.links?.find((q) => q.id === line.intercity);
    v.dwell = awayHours(st, link ?? {}, v.type) * GAME_HOUR;
    v.away = true;
    if (link) { const c = railTripCost(link.to); st.money -= c; st.runCost = (st.runCost ?? 0) + c; link.costs = (link.costs ?? 0) + c; }
  }
  else v.away = false;
  v.trips++;
  emit(st, { type: "arrive", vehicle: v.id, station: sid, off: n, on: boarded });
}

/** Point and travel direction along a line's tile path (straight segments, tile units). */
function pathAt(line, s, dir) {
  const L = line.length;
  const c = Math.max(0, Math.min(L, s));
  const k = Math.min(L - 1, Math.floor(c));
  const a = line.path[k], b = line.path[k + 1] ?? a;
  const f = c - k;
  const dx = (b[0] - a[0]) * dir, dy = (b[1] - a[1]) * dir;
  // extrapolate past the ends so a vehicle at a terminus keeps its full length
  const over = s - c;
  // lv: 0 on the street, 1 on the tunnel level, in between on a ramp
  const lv = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * f;
  return { x: a[0] + (b[0] - a[0]) * f + (b[0] - a[0]) * over, y: a[1] + (b[1] - a[1]) * f + (b[1] - a[1]) * over, dx, dy, lv };
}

/** Sample points along a vehicle's body, tail to head. */
export function bodyPoints(st, v) {
  const line = lineById(st, v.line);
  if (!line?.path || line.length < 1) return [];
  const len = VEHICLES[v.type].len;
  const out = [];
  const n = Math.max(2, Math.ceil(len / 0.25));
  for (let i = 0; i <= n; i++) out.push(pathAt(line, v.pos - v.dir * (len / 2) + v.dir * (len * i) / n, v.dir));
  return out;
}

/** Is there room for this vehicle centred at position s on its line? */
function spotFree(st, v, line, s) {
  const len = VEHICLES[v.type].len;
  const c = pathAt(line, s, 1);
  const boat = VEHICLES[v.type].kind === "ferry";
  for (const o of st.vehicles) {
    if (o === v || o.depot || o.stalled || (VEHICLES[o.type]?.kind === "ferry") !== boat) continue;
    const oLen = VEHICLES[o.type].len;
    for (const q of bodyPoints(st, o)) {
      if (Math.abs(q.lv - c.lv) >= 0.5) continue; // one on the street, one in the tunnel below
      if (Math.abs(q.x - c.x) + Math.abs(q.y - c.y) < len / 2 + oLen / 4 + FOLLOW_GAP + 0.6) return false;
    }
  }
  return true;
}

/** How far this vehicle may move before running into the one ahead in its lane. */
function roomAhead(st, v, line, want) {
  return roomAndBlocker(st, v, line, want).room;
}
/** The vehicle holding this one up (for the UI and for debugging), or null. */
export function blockerOf(st, v) {
  const line = lineById(st, v.line);
  if (!line?.path || v.depot) return null;
  const r = roomAndBlocker(st, v, line, 4);
  return r.room < 0.1 ? r.by : null;
}
function roomAndBlocker(st, v, line, want) {
  const len = VEHICLES[v.type].len;
  const head = pathAt(line, v.pos + v.dir * (len / 2), v.dir);
  if (!head.dx && !head.dy) return { room: want, by: null };
  let room = want, by = null;
  const boat = VEHICLES[v.type].kind === "ferry";
  for (const o of st.vehicles) {
    if (o === v || o.stalled || o.depot || (VEHICLES[o.type]?.kind === "ferry") !== boat) continue;
    for (const q of bodyPoints(st, o)) {
      if (q.dx !== head.dx || q.dy !== head.dy) continue; // other lane or crossing traffic
      if (Math.abs(q.lv - head.lv) >= 0.5) continue; // one on the street, one in the tunnel below
      const rx = q.x - head.x, ry = q.y - head.y;
      const along = rx * head.dx + ry * head.dy;
      const lat = Math.abs(rx * head.dy - ry * head.dx);
      if (lat > 0.3 || along < -0.05) continue;
      // side by side where two tracks merge: the vehicle that's been running longer goes first
      // (otherwise both see the other as "ahead" and wait forever)
      if (along < 0.05 && o.id > v.id) continue;
      const r = Math.max(0, along - FOLLOW_GAP);
      if (r < room) { room = r; by = o.id; }
    }
  }
  return { room, by };
}

function moveVehicle(st, v, dt) {
  const line = lineById(st, v.line);
  if (!line || line.broken || !line.path) { v.stalled = true; return; }
  v.stalled = false;
  const resting = lineResting(st, line) || strikeStops(st, v);
  if (v.depot && resting) { v.resting = true; return; }
  v.resting = false;
  // the line's hours are over: finish at the next stop once everyone is off, then back to the depot
  if (resting && !v.depot && v.dwell > 0 && !v.load.length && !v.broken) {
    v.depot = true;
    v.resting = true;
    v.speed = 0;
    return;
  }
  if (v.depot) {
    // try every stop on the line, starting with the planned one
    const order = [...line.stops.keys()].sort((a, b) => Math.abs(line.stops[a] - v.pos) - Math.abs(line.stops[b] - v.pos));
    for (const k of order) {
      const s = line.stops[k];
      if (line.loop && k === line.stops.length - 1) continue;
      const at = pathAt(line, s, 1), ti = idx(Math.round(at.x), Math.round(at.y));
      if (st.vehicles.some((o) => o.waitJ === ti)) continue; // don't block a busy junction from the depot
      if (spotFree(st, v, line, s)) { v.pos = s; v.dir = k === line.stops.length - 1 && !line.loop ? -1 : 1; v.depot = false; v.dwell = 1; break; }
    }
    return;
  }
  if (v.broken > 0) {
    v.broken -= dt;
    v.speed = 0;
    if (v.broken <= 0) { v.broken = 0; v.cond = Math.max(v.cond ?? 1, 0.45); emit(st, { type: "repaired", vehicle: v.id, line: v.line }); }
    return;
  }
  if (v.dwell > 0) { v.dwell -= dt; v.speed = 0; return; }
  if (v.away) v.away = false; // back from the trip beyond the edge
  const spec = VEHICLES[v.type];
  const { accel, brake } = drivingOf(spec);

  // which stop are we heading for? (turn round at the ends, wrap round on loops)
  let k = -1;
  for (let guard = 0; guard < 2; guard++) {
    k = -1;
    if (v.dir > 0) k = line.stops.findIndex((p) => p > v.pos + 1e-6);
    else for (let j = line.stops.length - 1; j >= 0; j--) if (line.stops[j] < v.pos - 1e-6) { k = j; break; }
    if (k >= 0) break;
    if (line.loop) v.pos = 0;
    else { v.dir = -v.dir; v.speed = 0; }
  }
  if (k < 0) return;
  const target = line.stops[k];
  const dist = Math.abs(target - v.pos);

  // the fastest we may go right now: line speed, slower round bends,
  // and slow enough to stop in time for the platform or the vehicle ahead
  let limit = spec.speed;
  const curveSpeed = Math.min(spec.speed, spec.curve ?? CURVE_BY_KIND[spec.kind] ?? CURVE_SPEED); // tilting trains take bends faster
  for (const c of line.turns ?? []) {
    const d = (c - v.pos) * v.dir; // distance to the corner's centre, ahead if positive
    if (d < -0.6 || d > 4) continue;
    const toCurve = Math.max(0, d - 0.5);
    limit = Math.min(limit, Math.sqrt(curveSpeed * curveSpeed + 2 * brake * toCurve));
  }
  limit *= st.weatherSlow ?? 1; // snow slows everything down
  if (line.ferry && iceOn(st)) limit *= ICE_SLOW; // ferries break their way through the ice
  let boosted = false;
  if (!line.ferry) {
    const at = pathAt(line, v.pos, v.dir), ti = idx(Math.round(at.x), Math.round(at.y));
    if (at.lv < 0.5) {
      limit *= congestionAt(st, ti); // and so do cars
      if (st.works?.length && worksAt(st, ti)) limit *= WORKS_SLOW; // and the roadworks
      // a train in the street (built before railway was a thing) crawls along it
      if (NEEDS_RAIL.has(spec.kind) && trackKind(st, ti) === "street") limit = Math.min(limit, STREET_CRAWL);
    }
    // high-speed trains open up on high-speed track, and on viaducts and in tunnels (nothing crosses there)
    if (spec.hs && (at.lv > 0.5 || at.lv < -0.5 || st.fast?.[ti])) { limit *= HS_BOOST; boosted = true; }
  }
  limit = Math.min(limit, Math.sqrt(2 * brake * dist) + 0.12);
  // a train looks 4 tiles ahead for what it may have to stop for, which tops it out at about
  // 3 tiles a second; a high-speed train on high-speed track looks further and goes faster
  let room = roomAhead(st, v, line, boosted ? 4 * HS_BOOST * HS_BOOST : 4);
  const box = line.ferry ? null : junctionHold(st, v, line);
  const waitJ = box && box.room < 0.08 ? box.j : null;
  if (waitJ !== v.waitJ) v.waitSince = waitJ == null ? null : st.t;
  v.waitJ = waitJ;
  if (box) room = Math.min(room, box.room);
  limit = Math.min(limit, Math.sqrt(2 * brake * Math.max(0, room - 0.03)));

  const prev = v.speed ?? 0;
  // pull away gently: the push builds up over half a second instead of jumping to full (no jerk)
  const push = Math.min(accel, (v.push ?? 0) + (accel / JERK_TIME) * dt);
  let speed = prev + push * dt;
  if (speed > limit) speed = Math.max(limit, prev - brake * 1.6 * dt); // brake firmly but not instantly
  v.push = speed > prev + 1e-6 ? push : 0;
  speed = Math.max(0, Math.min(speed, limit + 0.02));
  if (dist < 0.08) speed = Math.max(speed, 0.25); // creep the last bit onto the stop mark
  let stepLen = Math.min(speed * dt, dist, room);
  v.pos += v.dir * stepLen;
  v.speed = stepLen / dt;
  // wear and tear: worn vehicles sometimes break down where they stand
  v.cond = Math.max(0, (v.cond ?? 1) - stepLen * WEAR * SEASONS[seasonOf(st)].wear);
  if (v.cond < BREAK_BELOW && stepLen > 0 && (st.rand ?? Math.random)() < (BREAK_BELOW - v.cond) * 0.03 * dt) {
    v.broken = GAME_HOUR * 1.5;
    v.breakdowns = (v.breakdowns ?? 0) + 1;
    st.breakdowns = (st.breakdowns ?? 0) + 1;
    emit(st, { type: "breakdown", vehicle: v.id, line: v.line });
  }
  v.queued = room < 0.08 && v.speed < 0.05;
  // how much of the time it spends stuck behind another (smoothed over half a minute)
  v.qSm = (v.qSm ?? 0) + ((v.queued || v.waitJ != null ? 1 : 0) - (v.qSm ?? 0)) * Math.min(1, dt / 30);
  if (dist - stepLen < 1e-4) {
    v.pos = target;
    v.speed = 0;
    arrive(st, v, line, stopStation(line, k));
    holdForTimetable(st, v, line, k);
  }
}

const CURVE_SPEED = 1.3; // tiles per second through a 90° bend
/** Long, heavy trains take a bend slower than a tram: high speed only pays on long straight runs. */
const CURVE_BY_KIND = { metro: 1.1, train: 0.9 };
const STREET_CRAWL = 0.8; // tiles per second for a metro or train stuck on street track
const HS_BOOST = 1.45; // how much faster a high-speed train runs where the track lets it
const JERK_TIME = 0.5; // seconds for the pull-away push to build up to full
/** Acceleration and braking, in tiles/s². Long trains are heavier and gentler. */
const DRIVING = { tram: { accel: 1.3, brake: 1.7 }, metro: { accel: 1.1, brake: 1.5 }, bus: { accel: 1.0, brake: 1.5 }, train: { accel: 0.8, brake: 1.2 }, ferry: { accel: 0.45, brake: 0.6 } };
function drivingOf(spec) {
  const base = DRIVING[spec.kind] ?? DRIVING.train;
  return { accel: spec.accel ?? base.accel, brake: base.brake };
}

let routeCache = null, routeAt = -1;
/** The journey planner, refreshed about once a second. */
export function routesNow(st) {
  if (routeAt < 0 || Math.abs(st.t - routeAt) > 1 || routeCache?.st !== st || routeCache.lines !== st.lines.length + st.vehicles.length * 1000) {
    routeCache = { st, table: routeTable(st), lines: st.lines.length + st.vehicles.length * 1000 };
    routeAt = st.t;
  }
  return routeCache.table;
}

export function step(st, dt) {
  if (!st.rand) attachRandom(st);
  st.t += dt;
  const r = st.rand;

  const wage = wageOf(st);
  for (const v of st.vehicles) { if (v.resting) continue; const c = VEHICLES[v.type].run * wage * dt; st.money -= c; st.runCost = (st.runCost ?? 0) + c; }
  for (const l of st.links ?? []) { const c = linkRunCost(l) * dt / GAME_HOUR; st.money -= c; st.runCost = (st.runCost ?? 0) + c; }
  runFreight(st, dt);

  const routes = routesNow(st);
  { const t = traffic.get(st); if (!t || st.t - t.at > TRAFFIC_EVERY || t.key !== trafficKey(st)) updateTraffic(st); }
  st.rushNow = rushFactor(st);
  const now = timeOf(st);
  const demand = demandAt(now.hour, now.weekend);
  const price = priceEffect(st.pricing, now.hour, now.weekend);
  const museum = museumStops(st);
  const live = runHappenings(st, now);
  const weather = live.find((e) => e.slow);
  // the ploughs out (you paid for them): the snow slows things half as much
  st.weatherSlow = weather ? (st.plough === weather.uid ? 1 - (1 - weather.slow) / 2 : weather.slow) : 1;
  st.weather = weatherOf(weather);
  const weatherBoost = weather?.demand ?? 1;
  for (const s of st.stations) {
    if (!isHead(s)) continue; // extra platforms share their station's crowd
    const dests = routes.get(s.id);
    if (!dests || !dests.size) { s.acc = 0; continue; }
    const lvl = stationLevel(s);
    const options = [...dests.keys()].map((id) => stationById(st, id)).filter(Boolean);
    const board = (dest, purpose, extra = {}) => {
      const route = dests.get(dest.id);
      const at = route.board && route.board !== s.id ? stationById(st, route.board) ?? s : s; // walk to a nearby stop if need be
      if (at.waiting.length >= stationLevel(at).cap) {
        // a packed platform: about three in ten turn round and walk (the rest squeeze on later)
        s.overflow = (s.overflow ?? 0) + OVERFLOW_LOSS;
        if (s.overflow >= 1) { s.overflow -= 1; st.gaveUp++; s.lost = (s.lost ?? 0) + 1; lostWhy(st, "full"); }
        s.angry = (s.angry ?? 0) + 0.2;
        return;
      }
      at.waiting.push({ dest: dest.id, hop: route.hop, t0: st.t, fare: Math.round(fareBase(st, s, dest) * price.fareMult * (st.mode === "career" ? CAREER_FARE : 1)), hue: Math.floor(r() * 360), purpose, ...extra });
    };
    // who sets off from here right now: commuters from homes, commuters from offices, day-trippers
    const flows = stationFlows(s, demand);
    s.acc += flows.total * (now.weekend && museum.has(s.id) ? 1.33 : 1) * lvl.draw * price.demandMult * weatherBoost * eraDemand(st) * SEASONS[seasonOf(st)].demand * (oilCrisis(st) ? 1.15 : 1) * ((st.history?.boostUntil ?? 0) > st.t ? 1.2 : 1) * dt;
    while (s.acc >= 1) {
      s.acc -= 1;
      const x = r() * flows.total;
      const purpose = x < flows.hw ? "work" : x < flows.hw + flows.wh ? "home" : "fun";
      const base = purpose === "work" ? (q) => q.jobs + 2 : purpose === "home" ? (q) => q.res + 2 : (q) => (q.fun ?? 0) * 3 + q.jobs * 0.4 + q.res * 0.2 + 2;
      // trips that need changes are a bit less popular
      const weight = (q) => (base(q) + (purpose === "fun" && museum.has(q.id) ? 8 : 0)) / (1 + 0.7 * dests.get(q.id).changes);
      board(pickWeighted(r, options, weight), purpose);
    }
    // intercity travellers: arriving at the terminal, and heading to it from everywhere else
    for (const l of st.links ?? []) {
      if (l.mode === "freight") continue; // goods, not people
      const term = terminalOf(st, l.mode);
      const units = linkUnits(st, l);
      if (!term || !units) continue;
      const m = LINK_MODES[l.mode];
      s.tacc ??= {};
      const toTerminal = options.find((q) => q.id === term.id);
      let rate = 0, targets = null, arriving = false;
      if (s.id === term.id) { rate = m.flow * units * demand.total / 1.2; targets = options; arriving = true; }
      else if (toTerminal) { const heads = Math.max(1, st.stations.filter(isHead).length - 1); rate = (m.flow * units * demand.total / 1.2) / heads; targets = [toTerminal]; }
      if (!targets?.length || rate <= 0) continue;
      s.tacc[l.id] = (s.tacc[l.id] ?? 0) + rate * dt;
      while (s.tacc[l.id] >= 1) {
        s.tacc[l.id] -= 1;
        const dest = arriving ? pickWeighted(r, targets, (q) => q.jobs + (q.fun ?? 0) * 2 + q.res * 0.5 + 2) : targets[0];
        if (arriving) { const fare = linkFare(l); st.money += fare; st.intercityEarned = (st.intercityEarned ?? 0) + fare; l.carried = (l.carried ?? 0) + 1; }
        board(dest, "travel", arriving ? { from: l.to } : { trip: l.id });
      }
    }
    // event crowds: everybody heads for the event, then home again afterwards
    s.eacc ??= {};
    for (const e of live) {
      if (!e.district) continue;
      let rate = 0, targets = null, leg = "there";
      if (st.t < e.end && s.d !== e.district) {
        targets = options.filter((q) => q.d === e.district);
        rate = 0.0015 * e.mult * (s.res + s.jobs * 0.3) * price.demandMult;
      } else if (st.t >= e.end && s.d === e.district) {
        targets = options.filter((q) => q.d !== e.district);
        const hosts = Math.max(1, st.stations.filter((q) => isHead(q) && q.d === e.district).length);
        rate = e.served / (2 * GAME_HOUR) / hosts; // the crowd that came goes home over two hours
        leg = "home";
      }
      if (!targets?.length || rate <= 0) continue;
      s.eacc[e.uid] = (s.eacc[e.uid] ?? 0) + rate * dt;
      while (s.eacc[e.uid] >= 1) {
        s.eacc[e.uid] -= 1;
        const dest = pickWeighted(r, targets, leg === "home" ? (q) => q.res + 2 : (q) => (q.fun ?? 0) * 2 + q.jobs + 2);
        board(dest, leg === "home" ? "home" : "fun", { event: e.uid, leg });
      }
    }
    const before = s.waiting.length;
    // first come, first under the roof
    const dry = st.weather === "rain" ? roofFits(s) : Infinity;
    s.waiting = s.waiting.filter((p, i) => st.t - p.t0 < lvl.patience * (i < dry ? 1 : RAIN_PATIENCE));
    const left = before - s.waiting.length;
    if (left) {
      st.gaveUp += left;
      lostWhy(st, "waited", left);
      s.angry = (s.angry ?? 0) + left;
      s.lost = (s.lost ?? 0) + left;
      emit(st, { type: "grumpy", station: s.id, n: left });
    }
  }

  for (const v of st.vehicles) moveVehicle(st, v, dt);

  if (Math.floor(st.t) !== Math.floor(st.t - dt)) {
    for (const s of st.stations) if (s.angry) s.angry = s.angry < 0.05 ? 0 : s.angry * 0.85;
    st.jam ??= {};
    for (const k of Object.keys(st.jam)) { st.jam[k] *= 0.9; if (st.jam[k] < 0.05) delete st.jam[k]; }
    for (const v of st.vehicles) if (v.waitJ != null) st.jam[v.waitJ] = (st.jam[v.waitJ] ?? 0) + 1;
    growCity(st);
    runRequests(st);
    runHistory(st);
    runWorks(st);
    runStrikes(st);
    advanceEra(st);
    if (Math.floor(st.t) % 5 === 0) updateModes(st);
    for (const s of st.stations) updateCatchment(st, s);
    checkGoals(st);
  }

  // a new day: interest on debt. A new week: the report, the council's grant and verdict.
  if (Math.floor(st.t / DAY) !== Math.floor((st.t - dt) / DAY)) newDay(st);
  if (Math.floor(st.t / WEEK) !== Math.floor((st.t - dt) / WEEK)) { closeWeek(st); emit(st, { type: "month", month: monthOf(st), season: seasonOf(st) }); }

  if (Math.floor(now.hour) === 2 && st._serviceDay !== now.day) { st._serviceDay = now.day; nightService(st); }

  // hourly ledger for the stats panel
  const hourKey = now.day * 24 + Math.floor(now.hour);
  st.hourly ??= [];
  let cur = st.hourly[st.hourly.length - 1];
  if (!cur || cur.key !== hourKey) {
    if (cur) emit(st, { type: "hour", hour: Math.floor(now.hour), day: now.day });
    cur = { key: hourKey, day: now.day, hour: Math.floor(now.hour), earned: 0, riders: 0, gaveUp: 0, startEarned: st.earned, startRiders: st.delivered, startGaveUp: st.gaveUp };
    st.hourly.push(cur);
    if (st.hourly.length > 48) st.hourly.shift();
  }
  cur.earned = st.earned - cur.startEarned;
  cur.riders = st.delivered - cur.startRiders;
  cur.gaveUp = st.gaveUp - cur.startGaveUp;
}

// ---------------------------------------------------------------- ticket prices
export const GAME_HOUR = DAY / 24;
export const DEFAULT_PRICING = { fare: 1, peak: 0, night: false, scheme: "distance", pass: false };
/**
 * How tickets are priced. "distance": by how far you go (the default). "flat": one price anywhere,
 * short hops dearer and long rides cheaper. "zones": the SL way, rings round the centre (A, B, C):
 * one zone cheap, each zone crossed adds a step.
 */
export const FARE_SCHEMES = ["distance", "flat", "zones"];
const ZONE_RING = 14; // tiles from the city's centre per fare zone
/** The fare base (before the multipliers) for a trip from station a to station b. */
export function fareBase(st, a, b) {
  const scheme = st.pricing?.scheme ?? "distance";
  if (scheme === "flat") return 22;
  if (scheme === "zones") {
    const zone = (s) => Math.min(2, Math.floor(Math.hypot(s.x - W / 2, s.y - H / 2) / ZONE_RING));
    return 14 + 12 * (Math.max(zone(a), zone(b)) - Math.min(zone(a), zone(b)) + (Math.max(zone(a), zone(b)) > 0 ? 1 : 0));
  }
  return 8 + 1.6 * manhattan(a, b);
}
/** The zone (0 = A) a station is in, for the map and the station card. */
export const fareZone = (s) => Math.min(2, Math.floor(Math.hypot(s.x - W / 2, s.y - H / 2) / ZONE_RING));

/**
 * What the fare settings do right now. Commuters at rush hour have to travel anyway, so a
 * peak surcharge costs fewer riders than a general rise. Cheap night fares bring out night owls.
 */
export function priceEffect(pricing = DEFAULT_PRICING, hour, weekend) {
  const p = { ...DEFAULT_PRICING, ...(pricing ?? {}) };
  const rush = phaseOf(hour, weekend).rush;
  const night = hour < 5 || hour >= 22;
  // dearer than normal scares riders off faster than cheaper tickets win them (so the default is
  // about the best for income on an empty network, and raising prices pays off once trams are full)
  let fareMult = p.fare, demandMult = Math.pow(p.fare, p.fare > 1 ? -1.3 : -0.7);
  if (rush && p.peak) { fareMult *= 1 + p.peak; demandMult *= Math.pow(1 + p.peak, -0.45); }
  if (night && p.night) { fareMult *= 0.6; demandMult *= 1.35; }
  // monthly passes: regulars pay less per ride, and ride more (the pass is already paid for)
  if (p.pass) { fareMult *= 0.7; demandMult *= 1.18; }
  // a simple fare is easy to understand: a few more come for a flat fare or zones
  if (p.scheme === "flat" || p.scheme === "zones") demandMult *= 1.04;
  return { fareMult, demandMult };
}

export function setPricing(st, change) {
  st.pricing = { ...DEFAULT_PRICING, ...(st.pricing ?? {}), ...change };
  st.pricing.fare = Math.min(2, Math.max(0.5, st.pricing.fare));
  st.pricing.peak = Math.min(0.6, Math.max(0, st.pricing.peak));
  if (!FARE_SCHEMES.includes(st.pricing.scheme)) st.pricing.scheme = "distance";
  return st.pricing;
}

// ---------------------------------------------------------------- city events
// district: where the crowd goes (null = citywide). hours: how long it runs. mult: how big the
// crowd is. target: fans to bring in for the city's bonus. slow/demand: weather effects.
export const EVENT_TYPES = []; // the current city's events, plus snow (see useCity)
const SNOW = { id: "snow", weather: "snow", months: [11, 0, 1, 2], title: "Snowstorm", emoji: "❄️", district: null, startH: 3, hours: 18, slow: 0.72, demand: 1.2, target: 0, reward: 0, weight: 0.5 };
// rain: wet rails slow things a little, people leave the bike at home and take the tram, and
// whoever doesn't fit under the stop's roof gives up sooner (see roofFits and RAIN_PATIENCE)
const RAIN = { id: "rain", weather: "rain", months: [3, 4, 5, 6, 7, 8, 9, 10], title: "Rainy day", emoji: "🌧️", district: null, startH: 6, hours: 14, slow: 0.94, demand: 1.1, target: 0, reward: 0, weight: 0.3, gapDays: 4 };
export const RAIN_BIKES = 0.35; // share of the usual cyclists still cycling in the rain
export const RAIN_WALK = 0.7; // and of the people who'd usually walk
export const RAIN_PATIENCE = 0.8; // how long people put up with standing out in the rain
/** How many waiting people a stop's roof keeps dry; the rest stand in the rain. */
export function roofFits(s) {
  if (s.under || (s.tier ?? 0) > 0) return Infinity; // down on the platform, or a station's long canopy
  if (s.ferry) return 0; // an open pier
  if (s.bus) return 4; // a little bus shelter
  return 16; // a plain stop: one row under the canopy on each side
}
/** "snow", "rain" or null: the weather an event brings (old saves: anything slowing traffic was snow). */
export const weatherOf = (e) => e?.weather ?? (e?.slow ? "snow" : null);

/** Game time (seconds) for a given day (1-based) and hour. */
export const timeAt = (day, hour) => (((day - 1) * 24 + hour - 6) / 24) * DAY;

/** Book an event a day or two ahead, sometimes. Called each morning. */
export function scheduleHappening(st, force = null) {
  st.happenings ??= [];
  const r = st.rand ?? Math.random;
  const upcoming = st.happenings.filter((e) => e.start > st.t);
  if (!force && (upcoming.length >= 2 || r() > 0.6)) return null;
  const served = new Set(st.stations.map((s) => s.d));
  const month = monthOf(st);
  // weather keeps a few days between spells (gapDays), so a city with few events isn't rained on daily
  const recent = (e) => e.gapDays && st.happenings.some((h) => h.type === e.id && Math.abs(h.start - st.t) < e.gapDays * DAY);
  const options = force ? EVENT_TYPES.filter((e) => e.id === force) : EVENT_TYPES.filter((e) => (!e.district || served.has(e.district)) && (!e.months || e.months.includes(month)) && !recent(e));
  if (!options.length) return null;
  const type = pickWeighted(r, options, (e) => e.weight);
  const now = timeOf(st);
  let day = now.day + 1 + (r() < 0.5 ? 1 : 0);
  for (let k = 0; k < 7; k++) {
    const wd = (day - 1) % 7;
    if ((type.weekend && wd < 5) || (type.weekday && wd >= 5)) day++;
    else break;
  }
  const start = timeAt(day, type.startH);
  if (upcoming.some((e) => Math.abs(e.start - start) < type.hours * GAME_HOUR)) return null;
  st.nextEvent = (st.nextEvent ?? 1) + 1;
  // a bigger network can bring more people, so the city expects more (and pays more)
  const size = Math.max(1, st.stations.filter(isHead).length / 6);
  const target = type.target ? Math.round((type.target * size) / 10) * 10 : 0;
  const reward = type.reward ? Math.round((type.reward * Math.sqrt(size)) / 500) * 500 : 0;
  const e = { uid: st.nextEvent, type: type.id, title: type.title, emoji: type.emoji, district: type.district, start, end: start + type.hours * GAME_HOUR, mult: type.mult ?? 0, target, reward, slow: type.slow ?? null, demand: type.demand ?? null, weather: type.weather ?? null, served: 0, started: false, done: false, success: null };
  st.happenings.push(e);
  emit(st, { type: "event-announced", event: e });
  return e;
}

/** Start and finish events; returns the ones affecting the city right now (incl. the trip home). */
function runHappenings(st, now) {
  st.happenings ??= [];
  // the morning paper may book a new one
  const hourNow = Math.floor(now.hour);
  const booking = !st.mode || st.mode === "career" || st.mode === "free"; // challenges and the daily city have their own
  if (booking && hourNow === 9 && st._lastBookingDay !== now.day) { st._lastBookingDay = now.day; scheduleHappening(st); }
  const live = [];
  for (const e of st.happenings) {
    if (e.done) continue;
    if (!e.started && st.t >= e.start) { e.started = true; emit(st, { type: "event-start", event: e }); }
    const after = e.district ? 2 * GAME_HOUR : 0;
    if (st.t >= e.end + after) {
      e.done = true;
      e.success = !e.target || e.served >= e.target;
      if (e.success && e.reward) st.money += e.reward;
      emit(st, { type: "event-end", event: e });
      continue;
    }
    if (e.started) live.push(e);
  }
  // keep the list short: future, running, and the last few results
  const past = st.happenings.filter((e) => e.done);
  if (past.length > 6) st.happenings = st.happenings.filter((e) => !e.done || past.slice(-6).includes(e));
  return live;
}

// ---------------------------------------------------------------- time of day and demand
/** Game clock: day number (1-based), weekday (0 = Monday), hour (0..24, fractional). */
export function timeOf(st) {
  const mins = (st.t / DAY) * 1440 + 360;
  const dayIdx = Math.floor(mins / 1440);
  const hour = (mins % 1440) / 60;
  const weekday = dayIdx % 7;
  return { day: dayIdx + 1, weekday, weekend: weekday >= 5, hour };
}

const bump = (x, mu, s) => Math.exp(-((x - mu) ** 2) / (2 * s * s));

/**
 * How many people set off at this hour, by purpose. 1.0 is a normal busy moment.
 * Weekdays have a morning rush to work and an evening rush home; weekends are slow
 * mornings and afternoon day trips. Nights are nearly empty.
 */
export function demandAt(hour, weekend) {
  let hw, wh, fun;
  if (!weekend) {
    hw = 1.8 * bump(hour, 8, 1.1) + 0.12 * bump(hour, 12, 3);
    wh = 1.6 * bump(hour, 17.2, 1.4) + 0.1 * bump(hour, 13, 3);
    fun = 0.3 * bump(hour, 13, 3) + 0.25 * bump(hour, 20, 1.6);
  } else {
    hw = 0.12 * bump(hour, 10, 2);
    wh = 0.18 * bump(hour, 18, 2);
    fun = 1.0 * bump(hour, 14.5, 3) + 0.3 * bump(hour, 21, 1.5);
  }
  const night = hour < 5 || hour > 23.5 ? 0.04 : 0.08;
  fun += night;
  return { hw, wh, fun, total: hw + wh + fun };
}

/** Departures per second from one station, split by purpose. */
export function stationFlows(s, d) {
  const A = 0.008;
  const hw = A * d.hw * s.res;
  const wh = A * d.wh * s.jobs * 0.8;
  const fun = A * d.fun * (s.res * 0.6 + s.jobs * 0.4 + (s.fun ?? 0) * 2);
  return { hw, wh, fun, total: hw + wh + fun };
}

/** A friendly name for what's happening right now. */
export function phaseOf(hour, weekend) {
  if (hour < 5 || hour >= 23) return { label: "Night owls", rush: false };
  if (weekend) return hour < 10 ? { label: "Lazy morning", rush: false } : hour < 19 ? { label: "Day trips", rush: hour > 12 && hour < 17 } : { label: "Evening out", rush: false };
  if (hour < 6.5) return { label: "Early birds", rush: false };
  if (hour < 9.5) return { label: "Morning rush", rush: true };
  if (hour < 15.5) return { label: "Midday", rush: false };
  if (hour < 19) return { label: "Evening rush", rush: true };
  return { label: "Evening", rush: false };
}

export function checkGoals(st) {
  if (st.mode && st.mode !== "career") return; // goals belong to Grow Stockholm
  for (const g of st.goals) {
    if (g.done) continue;
    const def = GOALS.find((q) => q.id === g.id);
    if (!def || !goalMet(st, def)) continue;
    g.done = true;
    st.money += def.reward;
    if (def.unlock) st.unlocked[def.unlock] = true;
    emit(st, { type: "goal", id: g.id, title: def.title, reward: def.reward, unlock: def.unlock ?? null });
    if (def.win) { st.won = true; emit(st, { type: "win" }); }
  }
}

// ---------------------------------------------------------------- helpers for the UI
/** Level crossings (tile indices) with a vehicle on them or about to be: the booms are down. */
export function crossingsBusy(st, reach = 1.3) {
  const busy = new Set();
  for (const v of st.vehicles) {
    if (v.depot) continue;
    const l = lineById(st, v.line);
    if (!l?.path || l.bus || l.ferry) continue;
    // the stretch the vehicle covers, plus the way ahead while it's moving (not standing at a stop)
    const len = VEHICLES[v.type]?.len ?? 1, back = v.pos - v.dir * len;
    const moving = !(v.dwell > 0) && (v.speed ?? 0) > 0.02;
    const ahead = moving ? v.pos + v.dir * reach : v.pos;
    const lo = Math.min(back, v.pos, ahead) - 0.45, hi = Math.max(back, v.pos, ahead) + 0.45;
    for (let k = Math.max(0, Math.floor(lo)); k <= Math.min(l.path.length - 1, Math.ceil(hi)); k++) {
      const p = l.path[k];
      if (p[2]) continue;
      const i = idx(p[0], p[1]);
      if (!busy.has(i) && isLevelCrossing(st, i)) busy.add(i);
    }
  }
  return busy;
}
export function vehiclePosition(st, v) {
  const l = lineById(st, v.line);
  if (!l?.path) return null;
  const p = Math.max(0, Math.min(l.length, v.pos));
  const k = Math.min(l.length - 1, Math.floor(p));
  const f = p - k;
  const a = l.path[k], b = l.path[k + 1] ?? a;
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) * v.dir, dy: (b[1] - a[1]) * v.dir };
}

export function clock(st) {
  const t = timeOf(st);
  const mins = Math.floor(t.hour * 60);
  return { day: t.day, weekday: t.weekday, weekend: t.weekend, hour: t.hour, hh: Math.floor(mins / 60), mm: mins % 60 };
}

export function rating(st) {
  const tot = st.delivered + st.gaveUp;
  return tot ? st.delivered / tot : 1;
}

// ---------------------------------------------------------------- save / load
// passengers are most of a save: thousands of them in a big city. Kept as short arrays
// [dest, hop, t0, fare, hue, purpose, extras?] instead of objects with the same six names each time.
const P_KEYS = ["dest", "hop", "t0", "fare", "hue", "purpose"];
function packPassenger(p) {
  const a = [p.dest, p.hop ?? null, Math.round(p.t0 * 10) / 10, p.fare, p.hue, p.purpose];
  let rest = null;
  for (const k in p) if (!P_KEYS.includes(k)) (rest ??= {})[k] = p[k];
  if (rest) a.push(rest);
  return a;
}
function unpackPassenger(a) {
  if (!Array.isArray(a)) return a; // saves from before the arrays
  const p = { dest: a[0], hop: a[1] ?? undefined, t0: a[2], fare: a[3], hue: a[4], purpose: a[5] };
  if (p.hop === undefined) delete p.hop;
  return a[6] ? Object.assign(p, a[6]) : p;
}

// The save's layout, step by step: each step's migration brings a save one step up. A save with no
// `format` predates the numbering (format 1): everything since is filled in by the defaults below
// and by MIGRATIONS[1]. A save from a newer game than this one is refused rather than garbled.
export const SAVE_FORMAT = 2;
const MIGRATIONS = {
  // 1 → 2: roadworks got ids and an end time from the start; the town hall's books (loans, bonds) are lists
  1: (o) => {
    o.works = (o.works ?? []).filter((w) => Array.isArray(w.tiles) && w.end != null);
    for (const w of o.works) w.id ??= (o.worksId = (o.worksId ?? 0) + 1);
    if (o.loans && !Array.isArray(o.loans)) o.loans = [];
  },
};
/** Bring a parsed save up to SAVE_FORMAT, one step at a time. */
export function migrate(o) {
  o.format ??= 1;
  if (o.format > SAVE_FORMAT) throw new Error("Save from a newer version of the game");
  for (let f = o.format; f < SAVE_FORMAT; f++) MIGRATIONS[f]?.(o);
  o.format = SAVE_FORMAT;
  return o;
}

export function serialize(st) {
  const o = { ...st, events: [], format: SAVE_FORMAT };
  o.stations = st.stations.map((s) => (s.waiting?.length ? { ...s, waiting: s.waiting.map(packPassenger) } : s));
  o.vehicles = st.vehicles.map((v) => (v.load?.length ? { ...v, load: v.load.map(packPassenger) } : v));
  for (const k of ["level", "variant", "use", "landmark", "track", "deep", "high", "zone", "road", "roadType", "roadDir", "fast", "streetRule", "streetSign"]) if (st[k]) o[k] = Array.from(st[k]);
  return JSON.stringify(o);
}

export function deserialize(json) {
  const o = JSON.parse(json);
  if (o.version !== VERSION) throw new Error("Save from an older version");
  migrate(o);
  o.level = Uint8Array.from(o.level);
  o.variant = Uint8Array.from(o.variant);
  o.use = o.use ? Uint8Array.from(o.use) : startUses(o.grid, o.variant); // older saves: the starting mix
  o.landmark = Int8Array.from(o.landmark);
  o.track = Uint8Array.from(o.track);
  o.deep = o.deep ? Uint8Array.from(o.deep) : new Uint8Array(W * H); // older saves: one level per tile
  o.high = o.high ? Uint8Array.from(o.high) : new Uint8Array(W * H);
  for (const s of o.stations) { s.group ??= s.id; s.platform ??= 1; s.fun ??= 0; }
  for (const s of o.stations) if (s.waiting) s.waiting = s.waiting.map(unpackPassenger);
  for (const v of o.vehicles) if (v.load) v.load = v.load.map(unpackPassenger);
  o.zone = Uint8Array.from(o.zone);
  o.road = o.road ? Uint8Array.from(o.road) : new Uint8Array(W * H);
  for (const k of ["roadType", "roadDir", "fast"]) o[k] = o[k] ? Uint8Array.from(o[k]) : new Uint8Array(W * H);
  o.streetRule = o.streetRule ? Uint8Array.from(o.streetRule) : new Uint8Array(W * H);
  o.streetSign = o.streetSign ? Uint8Array.from(o.streetSign) : new Uint8Array(W * H);
  o.junctionCtl ??= {};
  o.works ??= [];
  o.autoCtl ??= {};
  o.events = [];
  o.pricing = { ...DEFAULT_PRICING, ...(o.pricing ?? {}) };
  o.happenings ??= [];
  o.open ??= [...START_DISTRICTS];
  o.weeks ??= [];
  o.requests ??= [];
  o.links ??= [];
  for (const l of o.links) if (l.mode === "air" && !l.planes) {
    // flights from before the airline: each service becomes a plane of the day, fit for the distance
    const type = suggestAircraft(o, l.to) ?? "scandia";
    l.planes = Array.from({ length: l.services ?? 0 }, () => ({ id: (o.nextPlane = (o.nextPlane ?? 0) + 1), type }));
    l.services = l.planes.length;
  }
  o.places ??= [];
  o.weekStart ??= weekStart(o);
  o.nextEvent ??= 1;
  attachRandom(o);
  // older saves: every platform is as long as the vehicles calling there already need
  for (const sq of o.stations) {
    if (sq.plen != null || sq.bus || sq.ferry || sq.airport) continue;
    let need = 1;
    for (const l of o.lines) if (l.stations.includes(sq.id)) for (const v of o.vehicles) if (v.line === l.id) need = Math.max(need, platformNeed(v.type));
    sq.plen = Math.min(MAX_PLATFORM, need);
    if (need > 1) sq.plenOld = sq.plen;
  }
  // lines that already run metros or trains keep to the railway where they can (older saves)
  for (const l of o.lines) if (!l.bus && !l.ferry && o.vehicles.some((v) => v.line === l.id && NEEDS_RAIL.has(VEHICLES[v.type]?.kind))) l.rail = true;
  recomputeLines(o);
  return o;
}

// ---------------------------------------------------------------- weeks, the council, and money trouble
export const WEEK = DAY * 7;
export const GRANT = 4000; // the council's weekly grant at full happiness
// Wages and everything else rise with the decades: running a vehicle costs more in each era, so a
// network that carries more people in later years doesn't simply print money.
export const WAGES = [1, 1.2, 1.45, 1.7];
/** The wage level now: it climbs to the new era's over the era's first week, not overnight. */
export function wageOf(st) {
  if (st.mode !== "career") return 1;
  const now = WAGES[(st.era ?? 1) - 1] ?? 1, before = WAGES[(st.era ?? 1) - 2];
  if (before == null || st.eraAt == null) return now;
  return before + (now - before) * Math.min(1, Math.max(0, (st.t - st.eraAt) / WEEK));
}
/** How much of the grant the council pays at this happiness: a little even in a bad week (no cliff). */
export const grantShare = (happy) => Math.max(0, Math.min(1, (happy - 0.3) / 0.6));
export const GRANT_TAPER = 0.4, TAPER_FROM = 100000; // the council keeps back this share of a week's operating surplus above 100 000 kr
export const INTEREST = 0.02; // per day, on a negative balance
export const BANKRUPT = -30000; // below this at the end of a week, the council sells vehicles
export const CAREER_FARE = 0.65; // careers pay a little less per ride, so money stays worth something
export const GRACE_WEEKS = 3; // Grow Stockholm: no closures or forced sales in the first weeks
const GRADES = [[0.9, "A"], [0.78, "B"], [0.64, "C"], [0.5, "D"], [0, "E"]];
// how the council's trust moves with each week's grade (on top of keeping or breaking promises)
const TRUST_BY_GRADE = { A: 7, B: 5, C: 3, D: 1, E: -3 };
export const TRUST_KEPT = 10, TRUST_BROKEN = 8; // a kept promise, a broken one
const TRUST_DRIFT = 1.5; // a day: low trust creeps back towards 40 as the council forgets
export const BAD_WEEK = 0.5; // below this share of happy riders, the council gives a strike
export const gradeOf = (happy) => GRADES.find(([min]) => happy >= min)[1];

/** Snapshot of the counters at the start of a week. */
function weekStart(st) {
  const trips = {};
  for (const v of st.vehicles) trips[v.line] = (trips[v.line] ?? 0) + (v.trips ?? 0);
  const lost = {};
  for (const q of st.stations) if (q.lost) lost[q.id] = q.lost;
  return { t: st.t, delivered: st.delivered, gaveUp: st.gaveUp, earned: st.earned, money: st.money, runCost: st.runCost ?? 0, spent: st.spent, trips, lost, serviceCost: st.serviceCost ?? 0, breakdowns: st.breakdowns ?? 0 };
}

export const WEAR = 0.0006; // condition lost per tile driven
export const BREAK_BELOW = 0.5; // below this condition, breakdowns start
export const SERVICE_BELOW = 0.75; // the night service fixes vehicles worn below this
export const SERVICE_COST = 0.06; // share of a vehicle's price per service

/**
 * 02:00: the night crew fixes worn vehicles on lines with night service. Vehicles go to a depot
 * their line is connected to by track; each depot handles DEPOT_CAP vehicles a night, most worn first.
 * (Saves from before depots existed have st.depots undefined: service works everywhere.)
 */
export function nightService(st) {
  let n = 0, cost = 0, missed = 0;
  const worn = st.vehicles
    .filter((v) => { const l = lineById(st, v.line); return l && l.service !== false && (v.cond ?? 1) < SERVICE_BELOW; })
    .sort((a, b) => (a.cond ?? 1) - (b.cond ?? 1));
  let todo = worn;
  if (st.depots) {
    const free = new Map(st.depots.map((d) => [d.id, DEPOT_CAP]));
    todo = [];
    for (const v of worn) {
      const l = lineById(st, v.line);
      if (l?.bus || l?.ferry) { todo.push(v); continue; } // buses go to the bus garage, boats to the boatyard
      const d = depotsFor(st, l).find((q) => free.get(q.id) > 0);
      if (!d) { missed++; continue; }
      free.set(d.id, free.get(d.id) - 1);
      todo.push(v);
    }
  }
  for (const v of todo) {
    const c = Math.round(VEHICLES[v.type].cost * SERVICE_COST);
    st.money -= c;
    cost += c;
    v.cond = 1;
    v.broken = 0;
    n++;
  }
  if (n) st.serviceCost = (st.serviceCost ?? 0) + cost;
  if (n || missed) emit(st, { type: "service", n, cost, missed });
  return { n, cost, missed };
}

function newDay(st) {
  // the council forgets: low trust creeps back up a little each day
  if (st.mode === "career" && (st.trust ?? 50) < 40) st.trust = Math.min(40, st.trust + TRUST_DRIFT);
  if (st.money < 0) {
    const interest = Math.round(-st.money * INTEREST);
    st.money -= interest;
    st.interestPaid = (st.interestPaid ?? 0) + interest;
    emit(st, { type: "interest", amount: interest });
  }
}

/** Sunday night: count the week, pay the grant, and let the council have its say. */
export function closeWeek(st) {
  const w0 = st.weekStart ?? { t: st.t - WEEK, delivered: 0, gaveUp: 0, earned: 0, money: 30000, runCost: 0, spent: 0, trips: {}, lost: {} };
  const riders = st.delivered - w0.delivered;
  const lost = st.gaveUp - w0.gaveUp;
  const happy = riders + lost ? riders / (riders + lost) : 1;
  const fares = st.earned - w0.earned;
  const running = Math.round((st.runCost ?? 0) - w0.runCost);
  const built = st.spent - w0.spent;
  // the grant: a base sum plus a fifth of the fares, all of it when people are happy, a little below 50%
  const council = !st.mode || st.mode === "career" || st.mode === "week";
  // a new Stockholm gets three weeks to settle in before the council closes lines or sells vehicles
  const grace = st.mode === "career" && (st.weeks?.length ?? 0) < GRACE_WEEKS;
  const trustMult = 0.7 + (st.trust ?? 50) * 0.008; // 0.7x at no trust, 1.5x at full trust
  // it subsidises a network that costs more than it takes in, not one that makes a profit
  const surplus = Math.max(0, fares - running - ((st.serviceCost ?? 0) - (w0.serviceCost ?? 0)));
  const grant = !council || riders < 20 ? 0 : Math.max(0, Math.round(((GRANT + fares * 0.2) * grantShare(happy) * trustMult * majorityMult(st) - Math.max(0, surplus - TAPER_FROM) * GRANT_TAPER) / 100) * 100);
  st.money += grant;
  const grade = gradeOf(happy);
  // best line: most trips this week. Worst station: most people gave up there.
  const trips = {};
  for (const v of st.vehicles) trips[v.line] = (trips[v.line] ?? 0) + (v.trips ?? 0);
  let best = null;
  for (const l of st.lines) {
    const n = (trips[l.id] ?? 0) - (w0.trips[l.id] ?? 0);
    if (n > 0 && (!best || n > best.trips)) best = { line: l.id, number: l.number, color: l.color, trips: n };
  }
  let worst = null;
  for (const q of st.stations) {
    const n = (q.lost ?? 0) - (w0.lost[q.id] ?? 0);
    if (n > 0 && (!worst || n > worst.lost)) worst = { station: q.id, name: headOf(st, q.id)?.name ?? q.name, lost: n };
  }
  // two bad weeks in a row and the council closes your worst line
  const verdict = [];
  if (st.mode === "career" && riders + lost > 100) st.trust = Math.max(0, Math.min(100, (st.trust ?? 50) + TRUST_BY_GRADE[grade]));
  if (council && !grace && happy < BAD_WEEK && riders + lost > 100) {
    st.strikes = (st.strikes ?? 0) + 1;
    if (st.strikes >= 2) {
      const lineLoss = (l) => l.stations.reduce((a, id) => a + ((stationById(st, id)?.lost ?? 0) - (w0.lost[id] ?? 0)), 0);
      const victim = [...st.lines].sort((a, b) => lineLoss(b) - lineLoss(a))[0];
      if (victim) {
        const n = victim.number;
        deleteLine(st, victim.id);
        verdict.push({ kind: "closed", text: `The council closed line ${n}. Too many people gave up waiting.` });
      }
      st.strikes = 0;
    } else verdict.push({ kind: "warning", text: "Warning from the council: another week like this and they close your worst line." });
  } else st.strikes = 0;
  if (council && grace && happy < BAD_WEEK && riders + lost > 100) verdict.push({ kind: "warning", text: `The council is watching: only ${Math.round(happy * 100)}% of riders were happy. Add vehicles where lines are packed (press P to see where). From week ${GRACE_WEEKS + 1}, bad weeks have consequences.` });
  // deep in debt: the council sells vehicles to pay it off
  if (council && !grace && st.money < BANKRUPT) {
    // newest first, at most a third of the fleet a week, and never a line's last vehicle: a
    // network that still runs can earn its way back
    let sold = 0;
    const most = Math.ceil(st.vehicles.length / 3);
    for (const v of [...st.vehicles].reverse()) {
      if (st.money >= BANKRUPT / 2 || sold >= most) break;
      if (st.vehicles.filter((q) => q.line === v.line).length <= 1) continue;
      sellVehicle(st, v.id);
      sold++;
    }
    if (sold) verdict.push({ kind: "sold", text: `You're deep in debt, so the council sold ${sold} vehicle${sold === 1 ? "" : "s"} to pay for it.` });
    else verdict.push({ kind: "debt", text: `You're deep in debt. The council won't take the last vehicle off a line, but every week in the red costs interest: raise fares, cut empty runs or take a loan.` });
  } else if (st.money < 0) verdict.push({ kind: "debt", text: `You're ${Math.round(-st.money).toLocaleString("sv-SE")} kr in debt and paying ${INTEREST * 100}% interest a day. Below ${(-BANKRUPT).toLocaleString("sv-SE")} kr the council starts selling vehicles.` });
  // the bank, the ballot box, the rival and the big projects
  const repaid = payLoans(st);
  if (repaid) verdict.push({ kind: "loan", text: `Loan repayments: ${repaid.toLocaleString("sv-SE")} kr this week.` });
  runElection(st, happy, verdict);
  runRival(st, verdict);
  runMegaprojects(st, verdict);
  const tip = problemReport(st).list[0] ?? null;
  const report = {
    week: (st.weekNo = (st.weekNo ?? st.weeks?.length ?? 0) + 1), riders, lost, happy, grade, fares, running, built, grant,
    carFree: st.tripStats?.carFree ?? null, carFreeWas: st.weeks?.[st.weeks.length - 1]?.carFree ?? null,
    upkeep: Math.round((st.serviceCost ?? 0) - (w0.serviceCost ?? 0)), breakdowns: (st.breakdowns ?? 0) - (w0.breakdowns ?? 0),
    profit: Math.round(st.money - w0.money), money: Math.round(st.money), best, worst, verdict,
    tip: tip && { text: tip.text, fix: tip.fix, x: tip.x, y: tip.y },
  };
  st.weeks = [...(st.weeks ?? []), report].slice(-12);
  st.weekStart = weekStart(st);
  emit(st, { type: "week", report });
  return report;
}

// ---------------------------------------------------------------- timetables
// A line can run "a vehicle every N minutes": vehicles wait at the ends of the line so they
// leave at even gaps instead of bunching up. Fleet sizing tells you how many vehicles that takes.
export const MINUTE = DAY / 1440; // real seconds per game minute
export const HEADWAYS = [20, 30, 45, 60, 90, 120]; // game minutes: a game day lasts 4 real minutes
export const RUSH_HEADWAYS = [10, 15, 20, 30, 45, 60]; // a line can run more often in the rush hours
/** Weekday rush hours, 07–09 and 16–18:30. */
export const inRush = (st) => { const c = timeOf(st); return !c.weekend && ((c.hour >= 7 && c.hour < 9) || (c.hour >= 16 && c.hour < 18.5)); };
/** The gap between departures right now: the rush timetable in the rush, else the everyday one. */
export const headwayNow = (st, line) => (line.rushHeadway && inRush(st) ? line.rushHeadway : line.headway);

/** At the ends of a timetabled line, wait for the next departure slot. */
function holdForTimetable(st, v, line, k) {
  if (!headwayNow(st, line)) { v.held = false; return; }
  const last = line.stops.length - 1;
  const end = line.loop ? k === last : k === 0 || k === last;
  if (!end) return;
  const key = line.loop ? "loop" : k === 0 ? "a" : "b";
  line.departs ??= {};
  const gap = headwayNow(st, line) * MINUTE;
  const earliest = (line.departs[key] ?? -Infinity) + gap;
  const leave = Math.max(st.t + v.dwell, earliest);
  v.held = leave - st.t > v.dwell + 0.05;
  v.dwell = leave - st.t;
  line.departs[key] = leave;
}

/** Rough time (real seconds) for one vehicle of this type to go round the whole line and back. */
export function roundTrip(st, line, type = null) {
  if (!line?.path) return 0;
  const t = type ?? mainType(st, line);
  const spec = VEHICLES[t] ?? VEHICLES.tram;
  const dist = line.loop ? line.length : line.length * 2;
  const stops = line.loop ? line.stations.length : Math.max(1, line.stations.length * 2 - 2);
  const dwell = line.stations.reduce((a, id) => a + stationLevel(headOf(st, id)).dwell, 0) / Math.max(1, line.stations.length);
  return dist / (spec.speed * 0.72) + stops * (dwell + 0.6);
}
/** The vehicle type a line mostly runs (or the best one you can buy for it). */
export function mainType(st, line) {
  const count = {};
  for (const v of st.vehicles) if (v.line === line.id) count[v.type] = (count[v.type] ?? 0) + 1;
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  if (top) return top[0];
  // nothing running yet: the city's own everyday vehicle for this kind of line
  const picks = line.ferry
    ? (CITY.id === "goteborg" ? ["ferry_alvsnabben", "ferry_waxholm", "ferry_steam"] : ["ferry_waxholm", "ferry_steam"])
    : line.bus
    ? { stockholm: ["bus_volvo", "bus_vabis"], goteborg: ["bus_gbg_gs", "bus_vabis"], malmo: ["bus_mlm_ml", "bus_vabis"] }[CITY.id] ?? ["bus_volvo", "bus_vabis"]
    : { goteborg: ["gbg_m33", "gbg_m31", "gbg_m29", "gbg_m25", "gbg_m21", "lis_28"], malmo: ["mlm_mustang", "sthlm_classic", "lis_28"] }[CITY.id] ?? ["tram", "sthlm_classic", "lis_28"];
  return picks.find((t) => !vehicleLock(st, t)) ?? picks[picks.length - 1];
}
/** How many vehicles the timetable needs. */
export function fleetNeeded(st, line) {
  if (!line?.headway || !line.path) return null;
  // enough for the busier of the two timetables (the extra vehicles rest at the ends outside the rush)
  const h = Math.min(line.headway, line.rushHeadway ?? Infinity);
  return Math.max(1, Math.ceil(roundTrip(st, line) / (h * MINUTE)));
}
/** Minutes between vehicles with the fleet you have now (no timetable). */
export function natural(st, line) {
  const n = st.vehicles.filter((v) => v.line === line.id).length;
  if (!n || !line.path) return null;
  return roundTrip(st, line) / n / MINUTE;
}
export function setHeadway(st, lineId, minutes) {
  const l = lineById(st, lineId);
  if (!l) return { ok: false };
  l.headway = minutes || null;
  if (!l.headway || (l.rushHeadway && l.rushHeadway >= l.headway)) l.rushHeadway = null; // a rush timetable only ever runs more often
  l.departs = {};
  return { ok: true, needed: fleetNeeded(st, l) };
}
/** Run line `lineId` more often in the rush hours: every `minutes` (0 for the same as all day). */
export function setRushHeadway(st, lineId, minutes) {
  const l = lineById(st, lineId);
  if (!l) return { ok: false };
  if (minutes && !l.headway) return { ok: false, reason: "Set the everyday timetable first." };
  if (minutes && minutes >= l.headway) return { ok: false, reason: "The rush timetable has to run more often than the everyday one." };
  l.rushHeadway = minutes || null;
  l.departs = {};
  return { ok: true, needed: fleetNeeded(st, l) };
}
/** Buy or sell vehicles so the line has exactly what its timetable needs. */
export function matchFleet(st, lineId) {
  const l = lineById(st, lineId);
  const need = fleetNeeded(st, l);
  if (need == null) return { ok: false, reason: "Set a timetable first." };
  const type = mainType(st, l);
  let bought = 0, sold = 0, reason = null;
  while (st.vehicles.filter((v) => v.line === l.id).length < need) {
    const r = buyVehicle(st, l.id, type);
    if (!r.ok) { reason = r.reason; break; }
    bought++;
  }
  while (st.vehicles.filter((v) => v.line === l.id).length > need) {
    const vs = st.vehicles.filter((v) => v.line === l.id);
    sellVehicle(st, (vs.find((v) => v.depot) ?? vs[vs.length - 1]).id);
    sold++;
  }
  return { ok: !reason, bought, sold, reason, need };
}

// ---------------------------------------------------------------- depots
export const DEPOT_CAP = 8; // vehicles one depot can service in a night
export const depotAt = (st, x, y) => st.depots?.find((d) => d.x === x && d.y === y) ?? null;

export function canPlaceDepot(st, x, y) {
  if (!inBounds(x, y)) return { ok: false, reason: "That's off the map." };
  const i = idx(x, y);
  if (!(st.track[i] & HAS)) return { ok: false, reason: "Depots go on track: build a spur or a siding first." };
  if (isTunnel(st, i) || isWater(st, i)) return { ok: false, reason: "Depots need solid ground above the surface." };
  if (stationAt(st, x, y)) return { ok: false, reason: "There's a station here." };
  if (depotAt(st, x, y)) return { ok: false, reason: "There's already a depot here." };
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  const m = st.track[i] & 15;
  const conns = [N, E, S, WEST].filter((b) => m & b).length;
  const straight = m === (N | S) || m === (E | WEST);
  if (conns > 2 || (conns === 2 && !straight)) return { ok: false, reason: "Depots need straight track or the end of a siding." };
  if (PRICES.depot > st.money) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: PRICES.depot, dir: m & (N | S) ? "v" : "h" };
}
export function placeDepot(st, x, y) {
  const c = canPlaceDepot(st, x, y);
  if (!c.ok) return c;
  st.depots ??= [];
  const d = { id: st.nextId++, x, y };
  st.depots.push(d);
  st.money -= c.cost;
  st.spent += c.cost;
  emit(st, { type: "depot", x, y });
  return { ok: true, depot: d };
}
/** Depots a line can reach along the track. */
export function depotsFor(st, line) {
  if (!st.depots?.length || !line?.path) return [];
  const onLine = new Set(line.path.map(([x, y]) => idx(x, y)));
  return st.depots.filter((d) => {
    // flood along connected track from the depot until we touch the line
    const seen = new Uint8Array(3 * W * H);
    const q = [idx(d.x, d.y)];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (onLine.has(c % (W * H))) return true;
      for (const n of nextNodes(st, c)) if (!seen[n]) { seen[n] = 1; q.push(n); }
    }
    return false;
  });
}

// ---------------------------------------------------------------- junctions: the yellow box, priority, signals
const connCount = (m) => (m & N ? 1 : 0) + (m & E ? 1 : 0) + (m & S ? 1 : 0) + (m & WEST ? 1 : 0);
export const isJunction = (st, i) => (st.track[i] & HAS) !== 0 && connCount(st.track[i] & 15) >= 3;
export function junctionTiles(st) {
  const out = [];
  for (let i = 0; i < W * H; i++) if (isJunction(st, i) && !(st.track[i] & TUNNEL)) out.push(i);
  return out;
}

/** The next junction tiles a vehicle will drive into (within two tiles), with the distance to each. */
function junctionsAhead(st, v, line) {
  const len = VEHICLES[v.type].len;
  const hs = v.pos + v.dir * (len / 2);
  const k0 = Math.round(hs);
  const out = [];
  for (let j = 1; j <= 2; j++) {
    const k = k0 + v.dir * j;
    if (k < 0 || k > line.length) break;
    const [jx, jy, jl = 0] = line.path[k];
    if (connCount(bitsAt(st, idx(jx, jy), levelOfHeight(jl)) & 15) < 3) continue; // a junction on this vehicle's level
    const entry = (k - v.dir * 0.5 - hs) * v.dir;
    if (entry < 0) continue;
    out.push({ k, jx, jy, jl, entry });
  }
  return out;
}

/**
 * Don't drive into a junction you can't get out of (the yellow box), and give way to lines with
 * priority. Returns how far the vehicle may go, or null if no junction is near.
 */
/** Count why people gave up (for the problems view and balancing). */
function lostWhy(st, why, n = 1) { st.lostWhy ??= {}; st.lostWhy[why] = (st.lostWhy[why] ?? 0) + n; }
/** Is any part of this vehicle on tile (x, y)? */
function inside(st, v, x, y) {
  return bodyPoints(st, v).some((q) => Math.round(q.x) === x && Math.round(q.y) === y);
}
function junctionHold(st, v, line) {
  const ahead = junctionsAhead(st, v, line);
  if (!ahead.length) return null;
  const { k, jx, jy, jl, entry } = ahead[0];
  const [px, py] = line.path[k - v.dir] ?? line.path[k];
  const inDx = (jx - px), inDy = (jy - py);
  const ex = line.path[k + v.dir];
  const outDx = ex ? ex[0] - jx : inDx, outDy = ex ? ex[1] - jy : inDy;
  let blocked = null;
  for (const o of st.vehicles) {
    if (o === v || o.depot || o.stalled) continue;
    for (const q of bodyPoints(st, o)) {
      const tx = Math.round(q.x), ty = Math.round(q.y);
      if (Math.abs(q.lv - jl) >= 0.5) continue; // on the other level
      // crossing traffic inside the box
      if (tx === jx && ty === jy) {
        const crossing = (q.dx * inDx + q.dy * inDy) === 0 && !(q.dx === outDx && q.dy === outDy);
        if (crossing) { blocked = o.id; break; }
      }
      // a slow or stopped vehicle right after the box, in our lane: we wouldn't fit
      if (ex && tx === ex[0] && ty === ex[1] && q.dx === outDx && q.dy === outDy && (o.speed ?? 0) < 0.3) { blocked = o.id; break; }
    }
    if (blocked) break;
  }
  // take turns: crossing traffic that has been waiting longer for this junction goes first,
  // so a busy line can never starve another one
  if (!blocked && !line.priority && !inside(st, v, jx, jy)) {
    const mine = v.waitJ === idx(jx, jy) ? v.waitSince ?? st.t : st.t;
    for (const o of st.vehicles) {
      if (o === v || o.depot || o.stalled || o.waitJ !== idx(jx, jy) || o.waitSince == null) continue;
      const ol = lineById(st, o.line);
      const oa = ol?.path && junctionsAhead(st, o, ol).find((q) => q.jx === jx && q.jy === jy && q.jl === jl);
      if (!oa) continue;
      const [opx, opy] = ol.path[oa.k - o.dir] ?? ol.path[oa.k];
      if ((jx - opx) * inDx + (jy - opy) * inDy !== 0) continue; // same or opposite direction: no conflict
      if (o.waitSince < mine - 1e-9 || (Math.abs(o.waitSince - mine) < 1e-9 && o.id < v.id)) { blocked = o.id; break; }
    }
  }
  // give way to a priority line about to use the same junction
  if (!blocked && !line.priority) {
    for (const o of st.vehicles) {
      if (o === v || o.depot || o.stalled || o.line === v.line) continue;
      const ol = lineById(st, o.line);
      if (!ol?.priority || !ol.path || o.dwell > 0) continue;
      if (junctionsAhead(st, o, ol).some((q) => q.jx === jx && q.jy === jy && q.jl === jl && q.entry < 1.6)) { blocked = o.id; break; }
    }
  }
  if (blocked == null) return null;
  return { room: Math.max(0, entry - 0.05), by: blocked, j: idx(jx, jy) };
}

// ---------------------------------------------------------------- seasons
// Each game week is a month. Winter brings snow on the ground and short days; summer long light
// evenings. Winter also means a few more riders (nobody cycles in the snow) and more wear.
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const SEASONS = {
  winter: { name: "Winter", emoji: "❄️", demand: 1.1, wear: 1.3, rise: 8.7, set: 15.2 },
  spring: { name: "Spring", emoji: "🌸", demand: 1.0, wear: 1.0, rise: 5.8, set: 19.6 },
  summer: { name: "Summer", emoji: "☀️", demand: 0.95, wear: 1.0, rise: 3.8, set: 21.8 },
  autumn: { name: "Autumn", emoji: "🍂", demand: 1.02, wear: 1.1, rise: 7.2, set: 17.6 },
};
export const monthOf = (st) => ((st.startMonth ?? 4) + Math.floor(Math.max(0, st.t) / WEEK)) % 12;
/** January and February: the water is frozen, and ferries go at icebreaking pace. */
export const iceOn = (st) => { const m = monthOf(st); return m === 0 || m === 1; };
const ICE_SLOW = 0.5;
export function seasonOf(st) {
  const m = monthOf(st);
  return m === 11 || m <= 1 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn";
}
/**
 * The year on the clock. In the long game it runs with the city: from the era's year towards the next
 * era's as the riders add up (and at least a year each time the calendar passes December), stopping
 * the year before the next era until you earn it.
 */
export function yearOf(st) {
  // the era's year, plus a year each time the calendar passes December since the era began
  const start = st.eraAt ?? 0;
  const monthAtStart = ((st.startMonth ?? 4) + Math.floor(Math.max(0, start) / WEEK)) % 12;
  const months = Math.floor(Math.max(0, st.t - start) / WEEK);
  const e = eraOf(st);
  const calendar = e.year + Math.floor((monthAtStart + months) / 12);
  if (st.mode !== "career") return calendar;
  const next = ERAS[e.n] ?? null, to = next ? { year: next.year, riders: next.need.riders } : LAST_YEAR;
  const from = e.need?.riders ?? 0;
  const k = Math.max(0, Math.min(1, ((st.delivered ?? 0) - from) / Math.max(1, to.riders - from)));
  const riders = e.year + Math.floor((to.year - e.year) * k);
  return Math.min(next ? next.year - 1 : Infinity, Math.max(calendar, riders));
}
/** Vehicles that reached the shop after year `from`, up to and including `to` (single ones, not sets). */
export function arrivalsBetween(from, to) {
  return MODELS.filter((m) => (YEAR_OF[m.id] ?? 1904) > from && (YEAR_OF[m.id] ?? 1904) <= to).map((m) => m.id);
}
/** A year passed: tell the player what's new in the shop (an era's own card lists its arrivals). */
export function checkArrivals(st) {
  if (st.mode !== "career") return;
  const y = yearOf(st), era = st.era ?? 1;
  if (st.shopYear == null || st.shopEra !== era) { st.shopYear = y; st.shopEra = era; return; }
  if (y <= st.shopYear) return;
  const ids = arrivalsBetween(st.shopYear, y).filter((id) => !vehicleLock(st, id));
  st.shopYear = y;
  if (ids.length) emit(st, { type: "arrivals", year: y, ids });
}

// ---------------------------------------------------------------- cities
/** Switch the rules to another city's map (goals, events, neighbours). */
export function useCity(id) { return setCity(id); }
/**
 * Older saves: put the city's newer landmarks on the map where their tile is still free (no
 * street, track, station or council project there). Where it isn't, that landmark just isn't built.
 */
export function fitLandmarks(st) {
  if (!st?.landmark) return 0;
  const have = new Set(Array.from(st.landmark).filter((k) => k >= 0));
  let added = 0;
  LANDMARKS.forEach((l, k) => {
    if (have.has(k) || !inBounds(l.x, l.y)) return;
    const i = idx(l.x, l.y);
    if (st.grid[i] === "~" || st.zone[i] !== ZONE.LOT || st.landmark[i] >= 0 || st.road?.[i]) return;
    if (bitsAt(st, i, SURFACE) & HAS || bitsAt(st, i, ABOVE) & HAS) return;
    if (st.stations.some((s) => s.x === l.x && s.y === l.y) || st.places?.some((q) => q.i === i)) return;
    st.landmark[i] = k;
    added++;
  });
  return added;
}
export { CITY, CITIES };
export { CITY_LIST } from "./map.js";
onCity((c) => {
  const { grid } = generateMap();
  for (const k of Object.keys(NEIGHBOURS)) delete NEIGHBOURS[k];
  Object.assign(NEIGHBOURS, districtNeighbours(grid));
  for (const k of Object.keys(landCount)) delete landCount[k];
  for (const g of grid) if (g !== "~") landCount[g] = (landCount[g] ?? 0) + 1;
  const acc = {};
  grid.forEach((g, i) => {
    if (g === "~") return;
    const a = (acc[g] ??= { x: 0, y: 0, n: 0 });
    a.x += i % W; a.y += (i / W) | 0; a.n++;
  });
  for (const k of Object.keys(DISTRICT_CENTERS)) delete DISTRICT_CENTERS[k];
  for (const [d, a] of Object.entries(acc)) DISTRICT_CENTERS[d] = { x: a.x / a.n, y: a.y / a.n };
  GOALS.length = 0;
  for (const g of c.goals) GOALS.push({ ...g, ...GOAL_TEXT[g.kind](g), ...(g.text ? { text: g.text } : {}), ...(g.reward != null ? { reward: g.reward } : {}) });
  EVENT_TYPES.length = 0;
  EVENT_TYPES.push(...c.events, SNOW, RAIN);
});

// ---------------------------------------------------------------- buses
// Bus stops go on streets. Bus lines follow the roads (streets, and track over bridges), so no
// track is needed. Buses share the street with trams and queue behind them like anyone else.
export function canPlaceBusStop(st, x, y) {
  if (!inBounds(x, y)) return { ok: false, reason: "That's off the map." };
  const i = idx(x, y);
  if (stationAt(st, x, y)) return { ok: false, reason: "There's already a stop here." };
  if (depotAt(st, x, y)) return { ok: false, reason: "That's a depot." };
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  if (isWater(st, i) || st.zone[i] !== ZONE.STREET) return { ok: false, reason: "Bus stops go on a street." };
  if (isHighway(st, i)) return { ok: false, reason: "No stops on a highway: put it on a street beside it." };
  if (PRICES.busStop > st.money) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: PRICES.busStop };
}
export function placeBusStop(st, x, y) {
  const c = canPlaceBusStop(st, x, y);
  if (!c.ok) return c;
  const d = st.grid[idx(x, y)];
  const used = new Set(st.stations.map((q) => q.name));
  const name = (STATION_NAMES[d] || []).find((n) => !used.has(n)) ?? `${DISTRICTS[d].name} ${st.stations.filter((q) => q.d === d).length + 1}`;
  const s = { id: st.nextId++, x, y, name, d, waiting: [], acc: 0, res: 0, jobs: 0, fun: 0, served: 0, under: false, group: null, platform: 1, bus: true };
  s.group = s.id;
  st.stations.push(s);
  st.money -= c.cost;
  st.spent += c.cost;
  updateCatchment(st, s);
  emit(st, { type: "station", station: s.id });
  return { ok: true, station: s };
}
/** Can a bus drive on this tile? Streets, and surface track (bridges included). */
const roadOk = (st, i) => drivable(st, i) || ((st.track[i] & HAS) && !(st.track[i] & TUNNEL));
function roadBfs(st, a, b) {
  const start = idx(a.x, a.y), goal = idx(b.x, b.y);
  if (start === goal) return [start];
  const prev = new Int32Array(W * H).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === goal) break;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (prev[n] !== -1 || (n !== goal && !roadOk(st, n))) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[goal] === -1) return null;
  const path = [goal];
  while (path[path.length - 1] !== start) path.push(prev[path[path.length - 1]]);
  return path.reverse();
}

// ---------------------------------------------------------------- roads
// Draw streets for buses: on land a road buys out whatever stands there, over water it's a road
// bridge. Trams can share them (draw track on top as usual). Each street is one of the road types:
// drawing a type over a street that's another type rebuilds it as that.
export const ROAD_TYPES = [
  { id: "street", name: "Street", cost: 70, convert: 40, cap: 1, step: 2, speed: 1, walks: true, text: "Two lanes, a sidewalk each side." },
  { id: "oneway", name: "One-way street", cost: 60, convert: 40, cap: 0.8, step: 2, speed: 1, walks: true, text: "One lane, one way: the way you drag it. Cyclists may go both ways." },
  { id: "boulevard", name: "Boulevard", cost: 240, convert: 180, cap: 2, step: 2, speed: 1.1, walks: true, text: "Two lanes each way and a row of trees down the middle. Twice the cars." },
  { id: "highway", name: "Highway", cost: 380, convert: 320, cap: 3.2, step: 1, speed: 1.7, walks: false, text: "Fast and wide: three times the cars. No stops, no cyclists, no sidewalks, and no track: trams and trains cross over or under it." },
  { id: "promenade", name: "Promenade", cost: 260, convert: 200, cap: 2, step: 2, speed: 1.1, walks: true, text: "A boulevard with a paved walk down the middle, benches and lamps: two lanes each way, twice the cars, and people come for a stroll." },
];
/** A boulevard of either kind: trees down the middle, or a walk. */
export const isBoulevard = (st, i) => st.roadType?.[i] === 2 || st.roadType?.[i] === 4;
export const roadTypeAt = (st, i) => ROAD_TYPES[st.roadType?.[i] ?? 0] ?? ROAD_TYPES[0];
export const isHighway = (st, i) => st.zone[i] === ZONE.STREET && st.roadType?.[i] === 3;
/**
 * How keen a lot is to grow, from the streets beside it: a highway's noise keeps people away
 * (0.3), a boulevard or a promenade draws them (1.6). The strongest neighbour decides; the noise wins.
 */
export function lotAppeal(st, i) {
  if (!st.roadType && !st.streetRule) return 1;
  const x = i % W, y = (i / W) | 0;
  let noisy = false, fine = false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const j = idx(nx, ny);
    if (st.zone[j] !== ZONE.STREET) continue;
    if (st.roadType?.[j] === 3) noisy = true;
    else if (st.roadType?.[j] === 2 || st.roadType?.[j] === 4 || st.streetRule?.[j] === 2) fine = true; // a boulevard, a promenade or a car-free street
  }
  return noisy ? 0.3 : fine ? 1.6 : 1;
}
// ---------------------------------------------------------------- land value, noise and air
// Each lot has a value: what its district is worth, more within a few tiles of a running stop,
// more along a boulevard or promenade, less beside a highway or a busy road. Noise and bad air
// come from the traffic in the streets round a lot (a highway worst), a little from street track
// and railway. Dear lots, as they're rebuilt, turn into shops and offices: people get priced out.
const KIND_VALUE = { old: 1.4, city: 1.2, modern: 1.15, villa: 1.3, tech: 1, suburb: 0.8, park: 1 };
const valueCache = new WeakMap();
export function cityMaps(st) {
  const key = `${st.levelVer ?? 0}|${st.roadCount ?? 0}|${st.lines.length}|${st.vehicles.length}|${traffic.get(st)?.at ?? 0}`;
  const c = valueCache.get(st);
  if (c && c.key === key) return c;
  const value = new Float32Array(W * H), noise = new Float32Array(W * H), air = new Float32Array(W * H);
  const t = traffic.get(st);
  const served = new Uint8Array(W * H);
  for (const l of runningLines(st)) for (const id of l.stations) { const q = stationById(st, id); if (!q) continue; for (const i of catchmentTiles(q.x, q.y, 3)) served[i] = 1; }
  for (let i = 0; i < W * H; i++) {
    const d = DISTRICTS[st.grid[i]];
    if (!d || st.grid[i] === "~") continue;
    const x = i % W, y = (i / W) | 0;
    let n = 0, a = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = idx(xx, yy), near = dx || dy ? 0.6 : 1;
      if (st.zone[j] === ZONE.STREET && t) { const f = Math.min(1, (t.flow[j] ?? 0) / 4000) * (st.roadType?.[j] === 3 ? 1.6 : 1); n += f * near; a += f * near; }
      if (st.track[j] & HAS && !(st.track[j] & TUNNEL)) n += (st.zone[j] === ZONE.STREET ? 0.08 : 0.15) * near;
    }
    noise[i] = Math.min(1, n / 2.2);
    air[i] = Math.min(1, a / 2.4);
    value[i] = KIND_VALUE[d.kind] * (served[i] ? 1.3 : 1) * (1 + 0.25 * (lotAppeal(st, i) - 1)) * (1 - 0.35 * noise[i]);
  }
  const out = { key, value, noise, air };
  valueCache.set(st, out);
  return out;
}
export const landValue = (st, i) => cityMaps(st).value[i];
const hwCache = new WeakMap();
/** Each district's highway tiles, as a share of 10 (a highway makes driving there easy). */
export function highwayPull(st) {
  const c = hwCache.get(st);
  if (c && c.k === st.roadCount) return c.m;
  const m = {};
  if (st.roadType) for (let i = 0; i < W * H; i++) if (st.roadType[i] === 3 && st.zone[i] === ZONE.STREET) m[st.grid[i]] = (m[st.grid[i]] ?? 0) + 1;
  for (const k in m) m[k] = Math.min(1, m[k] / 10);
  hwCache.set(st, { k: st.roadCount, m });
  return m;
}
const OPP_BIT = { [N]: S, [S]: N, [E]: WEST, [WEST]: E };
const bitOf = (dx, dy) => (dx > 0 ? E : dx < 0 ? WEST : dy > 0 ? S : N);
/** May a car on (or into) tile i move by (dx, dy)? Not against a one-way street. */
export function oneWayOk(st, i, dx, dy) {
  if (st.roadType?.[i] !== 1) return true;
  return st.roadDir[i] !== OPP_BIT[bitOf(dx, dy)];
}
export function planRoad(st, tiles, type = "street") {
  const t = Math.max(0, ROAD_TYPES.findIndex((q) => q.id === type)), T = ROAD_TYPES[t];
  let cost = 0, bridges = 0, fresh = 0, demolish = 0, homes = 0, jobs = 0, converted = 0;
  for (const [k, [x, y]] of tiles.entries()) {
    if (!inBounds(x, y)) return { ok: false, cost, reason: "That's off the edge of the map." };
    const i = idx(x, y);
    if (t === 3) {
      if (stationAt(st, x, y)) return { ok: false, cost, reason: "There's a stop or station on that street: a highway can't have one." };
      if (hasSurfaceTrack(st, i)) return { ok: false, cost, reason: "There's track in that street: a highway can't carry it. Sink the track into a tunnel or lift it onto a viaduct first." };
    }
    if (st.zone[i] === ZONE.STREET) {
      if (!isOpenTile(st, i)) return { ok: false, cost, reason: closedReason(st, i) };
      const dir = t === 1 ? roadDirAt(tiles, k) : 0;
      if ((st.roadType?.[i] ?? 0) === t && (st.roadDir?.[i] ?? 0) === dir) continue;
      cost += isWater(st, i) ? Math.round(T.convert * 1.5) : T.convert;
      converted++;
      continue;
    }
    if (!isOpenTile(st, i)) return { ok: false, cost, reason: closedReason(st, i) };
    if (st.landmark[i] >= 0) return { ok: false, cost, reason: `Can't build a road through ${LANDMARKS[st.landmark[i]].name.toLowerCase()}.` };
    if (st.places?.some((q) => q.i === i)) return { ok: false, cost, reason: "That's a council project." };
    if (stationAt(st, x, y) || depotAt(st, x, y)) return { ok: false, cost, reason: "There's a station there." };
    fresh++;
    if (isWater(st, i)) { cost += Math.round(PRICES.roadBridge * T.cost / ROAD_TYPES[0].cost); bridges++; }
    else {
      cost += T.cost;
      if (st.level[i] && DISTRICTS[st.grid[i]]?.kind !== "park") { cost += PRICES.demolish; demolish++; homes += tileRes(st, i); jobs += tileJobs(st, i); }
    }
  }
  homes = Math.round(homes); jobs = Math.round(jobs);
  if (cost > st.money) return { ok: false, cost, bridges, fresh, demolish, homes, jobs, converted, reason: "Not enough money." };
  return { ok: true, cost, bridges, fresh, demolish, homes, jobs, converted, reason: null };
}
/** A one-way street drawn from tiles[0] to the end: the way it goes at tile k. */
function roadDirAt(tiles, k) {
  const a = tiles[Math.max(0, k === tiles.length - 1 ? k - 1 : k)], b = tiles[Math.min(tiles.length - 1, k === tiles.length - 1 ? k : k + 1)];
  if (!a || !b || (a[0] === b[0] && a[1] === b[1])) return E;
  return bitOf(b[0] - a[0], b[1] - a[1]);
}
export function buildRoad(st, tiles, type = "street") {
  const plan = planRoad(st, tiles, type);
  if (!plan.ok) return plan;
  const t = Math.max(0, ROAD_TYPES.findIndex((q) => q.id === type));
  st.road ??= new Uint8Array(W * H);
  st.roadType ??= new Uint8Array(W * H);
  st.roadDir ??= new Uint8Array(W * H);
  const conv = [], fresh = new Set(tiles.map(([x, y]) => idx(x, y)).filter((i) => st.zone[i] !== ZONE.STREET));
  for (const [k, [x, y]] of tiles.entries()) {
    const i = idx(x, y);
    if (st.zone[i] !== ZONE.STREET) {
      if (st.level[i]) clearLot(st, i);
      st.zone[i] = ZONE.STREET;
      st.road[i] = 1;
    }
    conv[k] = st.zone[i] === ZONE.STREET && st.roadType[i] !== t && !fresh.has(i);
    if (st.roadType[i] === 3 && t !== 3) { st.history ??= {}; st.history.highwayGone = (st.history.highwayGone ?? 0) + 1; } // a highway torn down
    st.roadType[i] = t;
    st.roadDir[i] = t === 1 ? roadDirAt(tiles, k) : 0;
    if (t === 3 && st.streetRule) st.streetRule[i] = 0; // a highway has no bus lanes or strollers
  }
  st.roadCount = (st.roadCount ?? 0) + 1;
  rebuildWorks(st, tiles.filter(([x, y], k) => conv[k]));
  st.money -= plan.cost;
  st.spent += plan.cost;
  emit(st, { type: "build", cost: plan.cost, tiles: tiles.length, mode: "road" });
  recomputeLines(st);
  return plan;
}

// ---------------------------------------------------------------- private traffic
// Every day people in each district want to get to every other one: to work, to the park, into
// town. Short hops they walk; where your network connects the two districts (walking between
// nearby stops counts) they ride; the rest drive, or without a car can't make the trip at all.
// Cars fill the streets on the way and slow down buses and street trams.
// The aim of the game: every trip possible without a car.
export const CAR_OWNERSHIP = [0.15, 0.5, 0.8, 0.7]; // by era: hardly anyone had a car in 1904
// share of trips cycled (short ones most): bikes were everywhere before the car boom and are back by 2002
export const BIKE_SHARE = [0.1, 0.12, 0.05, 0.12];
export const BIKE_CAP = 250; // bike trips a day that fill a street with cyclists
export const TRIPS_PER_HOME = 420; // trips a day per unit of a district's homes
// grams of CO2 per km by era: horses in 1904, thirsty engines in 1968, cleaner ones by 2002
export const CAR_CO2 = [0, 210, 270, 160], LORRY_CO2 = [0, 700, 900, 600];
export const KM_PER_TILE = 0.25;
export const GOODS_PER_JOB = 70; // deliveries a day per unit of a district's jobs: wagons, later lorries and vans
export const STREET_CAP = 2600; // car trips a day that fill one street tile
export const CONGESTION = 0.5; // a jammed street halves the speed of buses and street trams
export const TRAFFIC_EVERY = GAME_HOUR * 2;
export const CAR_BRIDGE = 5; // longest stretch of water a city road bridge spans
export const traffic = new WeakMap(); // st -> { flow, pairs, key, at } (worked out again, never saved)

/**
 * Solid road a car, bike or bus can use: a street on land or a built road bridge, and not the
 * open cutting where track ramps down into a tunnel.
 */
export function drivable(st, i) {
  if (st.zone[i] !== ZONE.STREET) return false;
  if (st.grid[i] === "~" && !st.road?.[i]) return false;
  return !rampDir(st, i) && !rampUpDir(st, i);
}
// ---------------------------------------------------------------- street rules: bus lanes and car-free streets
// Paint a street as a bus and tram lane (your vehicles there ignore the traffic) or make it
// car-free (cars go round; buses and trams still run; people come for a stroll).
export const STREET_RULES = [
  { id: "normal", name: "Normal street", cost: 0 },
  { id: "lane", name: "Bus and tram lane", cost: 150 },
  { id: "carfree", name: "Car-free street", cost: 300 },
  { id: "bike", name: "Bike lane", cost: 120 },
  { id: "cycle", name: "Cycle highway", cost: 400 },
];
export const streetRuleAt = (st, x, y) => STREET_RULES[st.streetRule?.[idx(x, y)] ?? 0];
export function planStreetRule(st, tiles, rule) {
  const r = Math.max(0, STREET_RULES.findIndex((q) => q.id === rule));
  let cost = 0, n = 0, streets = 0;
  for (const [x, y] of tiles) {
    if (!inBounds(x, y)) continue;
    const i = idx(x, y);
    if (st.zone[i] !== ZONE.STREET || !isOpenTile(st, i)) continue;
    streets++;
    if ((st.streetRule?.[i] ?? 0) === r) continue;
    n++;
    cost += STREET_RULES[r].cost;
  }
  if (!streets) return { ok: false, cost: 0, n: 0, reason: "Only streets can get lanes or go car-free." };
  if (!n) return { ok: false, cost: 0, n: 0, reason: r ? `Already a ${STREET_RULES[r].name.toLowerCase()}.` : "Already a normal street." };
  if (cost > st.money) return { ok: false, cost, n, reason: "Not enough money." };
  return { ok: true, cost, n, reason: null };
}
export function setStreetRule(st, tiles, rule) {
  const plan = planStreetRule(st, tiles, rule);
  if (!plan.ok) return plan;
  const r = Math.max(0, STREET_RULES.findIndex((q) => q.id === rule));
  st.streetRule ??= new Uint8Array(W * H);
  for (const [x, y] of tiles) {
    if (!inBounds(x, y)) continue;
    const i = idx(x, y);
    if (st.zone[i] === ZONE.STREET && isOpenTile(st, i)) st.streetRule[i] = r;
  }
  st.money -= plan.cost;
  st.spent += plan.cost;
  st.roadCount = (st.roadCount ?? 0) + 1; // the traffic finds new ways
  for (const s of st.stations) updateCatchment(st, s); // strollers count as fun nearby
  emit(st, { type: "build", cost: plan.cost, tiles: plan.n, mode: "street" });
  return plan;
}

// ---------------------------------------------------------------- ferries
// Piers go on the shore next to open water. Each pier has a berth: the water tile beside it where
// boats tie up. Ferry lines sail between berths over open water (under bridges too), so they
// link islands without a bridge or a tunnel. Slow, cheap, and very Stockholm.
/** "rail", "bus" or "ferry": what kind of line can call at this stop. */
export const stopMode = (s) => (s?.ferry ? "ferry" : s?.bus ? "bus" : "rail");
/** Can a boat sail on this tile? Open water, under any bridge. */
const waterOk = (st, i) => isWater(st, i);
/** The water tile beside (x, y) where boats tie up: the one with the most open water round it. */
export function pierBerth(st, x, y) {
  let best = null, bw = -1;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (!inBounds(nx, ny)) continue;
    const i = idx(nx, ny);
    if (!waterOk(st, i) || stationAt(st, nx, ny)) continue;
    let w = 0;
    for (const [ex, ey] of DIRS) if (inBounds(nx + ex, ny + ey) && isWater(st, idx(nx + ex, ny + ey))) w++;
    if (w > bw) { bw = w; best = i; }
  }
  return best;
}
export function canPlacePier(st, x, y) {
  if (!inBounds(x, y)) return { ok: false, reason: "That's off the map." };
  const i = idx(x, y);
  if (stationAt(st, x, y)) return { ok: false, reason: "There's already a stop here." };
  if (depotAt(st, x, y)) return { ok: false, reason: "That's a depot." };
  if (isWater(st, i)) return { ok: false, reason: "Piers go on the shore, next to the water." };
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  if (st.landmark[i] >= 0) return { ok: false, reason: `Not on ${LANDMARKS[st.landmark[i]].name.toLowerCase()}.` };
  if (st.track[i] & HAS) return { ok: false, reason: "Not on track." };
  if (st.places?.some((q) => q.i === i)) return { ok: false, reason: "That's a council project." };
  const berth = pierBerth(st, x, y);
  if (berth == null) return { ok: false, reason: "Piers go on the shore, next to open water." };
  if (st.stations.some((q) => q.ferry && q.berth === berth)) return { ok: false, reason: "Another pier already uses that berth." };
  if (PRICES.pier > st.money) return { ok: false, reason: "Not enough money." };
  return { ok: true, cost: PRICES.pier, berth };
}
export function placePier(st, x, y) {
  const c = canPlacePier(st, x, y);
  if (!c.ok) return c;
  const i = idx(x, y);
  const d = st.grid[i];
  const used = new Set(st.stations.map((q) => q.name));
  const base = (STATION_NAMES[d] || []).find((n) => !used.has(n + " brygga") && !used.has(n)) ?? DISTRICTS[d].name;
  const name = used.has(base + " brygga") ? `${base} brygga ${st.stations.filter((q) => q.ferry).length + 1}` : base + " brygga";
  if (st.level[i] && st.zone[i] === ZONE.LOT) clearLot(st, i);
  const s = { id: st.nextId++, x, y, name, d, waiting: [], acc: 0, res: 0, jobs: 0, fun: 0, served: 0, under: false, group: null, platform: 1, ferry: true, berth: c.berth };
  s.group = s.id;
  st.stations.push(s);
  st.money -= c.cost;
  st.spent += c.cost;
  updateCatchment(st, s);
  emit(st, { type: "station", station: s.id });
  return { ok: true, station: s };
}
/** A sea route from one pier's berth to another's, or null. */
export function waterBfs(st, a, b) {
  const start = a.berth ?? pierBerth(st, a.x, a.y), goal = b.berth ?? pierBerth(st, b.x, b.y);
  if (start == null || goal == null) return null;
  if (start === goal) return [start];
  const prev = new Int32Array(W * H).fill(-1);
  prev[start] = start;
  const q = [start];
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === goal) break;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (prev[n] !== -1 || !waterOk(st, n)) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (prev[goal] === -1) return null;
  const path = [goal];
  while (path[path.length - 1] !== start) path.push(prev[path[path.length - 1]]);
  return path.reverse();
}

// ---------------------------------------------------------------- service hours
// Lines run all day by default. A "day only" line rests from 01:00 to 05:00 (no running costs, but
// nobody gets home late), and a "night only" line, a nattbuss, runs 23:00 to 05:00 only.
export const LINE_HOURS = ["all", "day", "night"];
export const NIGHT_FROM = 23, NIGHT_TO = 5, REST_FROM = 1;
/** Is this line off duty right now (its vehicles resting in the depot)? */
export function lineResting(st, l) {
  const h = l?.hours;
  if (!h || h === "all") return false;
  const hour = timeOf(st).hour;
  if (h === "day") return hour >= REST_FROM && hour < NIGHT_TO;
  return hour >= NIGHT_TO && hour < NIGHT_FROM; // night only: rests by day
}
export function setLineHours(st, id, hours) {
  const l = lineById(st, id);
  if (!l || !LINE_HOURS.includes(hours)) return { ok: false };
  l.hours = hours === "all" ? undefined : hours;
  return { ok: true, line: l };
}

// ---------------------------------------------------------------- who's that? (click a car, a cyclist or a rider)
/**
 * A person (or a delivery) for a car, cyclist or rider you clicked on the map: where they live,
 * where they're going and why, and how they could get there without a car. The same seed always
 * gives the same person. kind: "car" | "goods" | "bike" | "rider"; (x, y) is where they are now.
 */
export function travellerFor(st, kind, x, y, seed, extra = {}) {
  let a0 = (seed * 2654435761) >>> 0;
  const r = () => { a0 = (a0 + 0x6d2b79f5) >>> 0; let t = a0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const name = NAMES[Math.floor(r() * NAMES.length)];
  const hereD = inBounds(Math.round(x), Math.round(y)) ? (st.grid[idx(Math.round(x), Math.round(y))] === "~" ? districtNear(st, Math.round(x), Math.round(y)) : st.grid[idx(Math.round(x), Math.round(y))]) : null;
  let a, b;
  if (kind === "rider" && extra.from != null && extra.to != null) {
    a = stationById(st, extra.from)?.d; b = stationById(st, extra.to)?.d;
  } else {
    // a trip that plausibly passes here: from or to this district, or between two either side of it
    const pairs = trafficNow(st).pairs ?? [];
    const amount = (p) => (kind === "goods" ? p.goods ?? 0 : kind === "bike" ? p.bike : p.car);
    const near = (p) => {
      if (p.a === hereD || p.b === hereD) return 4;
      const A = DISTRICT_CENTERS[p.a], B = DISTRICT_CENTERS[p.b];
      if (!A || !B) return 0;
      const inBox = x >= Math.min(A.x, B.x) - 3 && x <= Math.max(A.x, B.x) + 3 && y >= Math.min(A.y, B.y) - 3 && y <= Math.max(A.y, B.y) + 3;
      return inBox ? 1 : 0.02;
    };
    const cands = pairs.filter((p) => amount(p) > 0 && near(p) > 0);
    const pick = cands.length ? pickWeighted(r, cands, (p) => amount(p) * near(p)) : null;
    a = pick?.a ?? hereD; b = pick?.b ?? hereD;
  }
  if (!a || !b || !DISTRICTS[a] || !DISTRICTS[b]) return null;
  const kindB = DISTRICTS[b].kind;
  const purpose = extra.purpose === "home" ? "home" : kindB === "park" ? "park" : kindB === "old" && r() < 0.5 ? "shops" : r() < 0.15 ? "school" : "work";
  // a rider coming home from work lives at the far end
  const homeD = purpose === "home" ? b : a, awayD = purpose === "home" ? a : b;
  const home = lotIn(st, homeD, r) ?? [Math.round(x), Math.round(y)], dest = lotIn(st, awayD, r, kindB === "park") ?? [Math.round(x), Math.round(y)];
  const era = st.mode === "career" ? st.era ?? 1 : 4;
  if (kind === "goods") {
    const what = era === 1 ? "A delivery wagon" : era === 2 ? "A delivery van" : era === 3 ? "A lorry" : "A delivery van";
    return { kind, name: null, title: `${what} from ${DISTRICTS[a].name}`, a, b, hx: home[0], hy: home[1], dx: dest[0], dy: dest[1], text: `Carrying goods from ${DISTRICTS[a].name} to ${DISTRICTS[b].name}. Deliveries always go by road: there's no avoiding them, but the fewer cars around them the quicker they get through.` };
  }
  const p = { name, a: homeD, b: awayD, purpose: purpose === "home" ? "work" : purpose, hx: home[0], hy: home[1], dx: dest[0], dy: dest[1], carDice: 0, bikeDice: kind === "bike" ? 0 : 1 };
  const routes = routesNow(st);
  const running = runningLines(st);
  const groups = [...new Set(running.flatMap((l) => l.stations.map((id) => groupOf(st, id))))];
  const lines = running.map((l) => ({ l, g: [...new Set(l.stations.map((id) => groupOf(st, id)))] }));
  const t = residentTrip(st, p, routes, groups, lines);
  const to = p.purpose === "park" ? "the park" : p.purpose === "shops" ? "the shops" : p.purpose;
  const homeName = DISTRICTS[homeD].name, awayName = DISTRICTS[awayD].name;
  let title, text;
  if (kind === "rider") {
    title = `${name}, waiting at ${extra.at ?? "the stop"}`;
    text = purpose === "home" ? `On the way home to ${homeName}, from ${awayName}.` : `Lives in ${homeName}, going to ${to} in ${awayName}.`;
    if (extra.waited != null) text += ` Waiting ${extra.waited} min${extra.angry ? ", and getting fed up" : ""}.`;
  } else {
    const how = kind === "bike" ? "cycling" : era === 1 && !extra.vehicle ? "driving a horse and cart" : `driving ${extra.vehicle ?? "a car"}`;
    title = `${name}, ${how}`;
    text = `Lives in ${homeName}, going to ${to} in ${awayName}.`;
    if (kind === "car") text += t.mode === "ride" ? ` Without the car: ${t.text.replace(/ to .*$/, "")}, about ${t.minutes} min. Not tempted yet.` : t.why ? ` Can't go by tram or bus: ${t.why}.` : "";
    if (kind === "bike") text += t.mode === "ride" ? ` In the rain: ${t.text.replace(/ to .*$/, "")}.` : "";
  }
  return { kind, name, title, a: homeD, b: awayD, hx: home[0], hy: home[1], dx: dest[0], dy: dest[1], text, mode: t.mode, why: t.why ?? null };
}
