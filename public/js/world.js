// Lilla Spårvägen: game rules and simulation. No graphics in here.
import { W, H, DISTRICTS, LANDMARKS, STATION_NAMES, ZONE, START_DISTRICTS, CITY, CITIES, onCity, setCity, generateMap, districtNeighbours, rng } from "./map.js";
import { MODELS, COUPLED, consistLength } from "./fleet.js";
import { landmarkName, majorityMult, megaBoost, payLoans, rivalCut, runElection, runMegaprojects, runRival } from "./townhall.js";
import { LINK_MODES, awayHours, freightRelief, linkFare, linkRunCost, linkUnits, railTripCost, runFreight, suggestAircraft, terminalOf } from "./intercity.js";
import { BUS_COST, PLOUGH_COST, STRIKE_KIND_NAME, WORKS_HURRY, WORKS_SLOW, rebuildWorks, runStrikes, runWorks, settleCost, strikeOn, strikeStops, worksAt } from "./disruptions.js";
import { congestionAt, rushFactor, trafficKey, trafficNow, updateTraffic } from "./carflow.js";
import { isStreetJunction } from "./junctions.js";
import { DISTRICT_CENTERS, problemReport } from "./problems.js";
import { ERAS, LAST_YEAR, YEAR_OF, advanceEra, eraDemand, eraOf, runRequests, vehicleLock } from "./council.js";
import { NAMES, lotIn, oilCrisis, residentTrip, runHistory } from "./people.js";
import { MAX_PLATFORM, buyVehicle, deleteLine, nextNodes, platformNeed, platformTiles, recomputeLine, recomputeLines, sellVehicle } from "./lines.js";
import { bodyPoints, farFrom, pickWeighted, routesNow } from "./simulation.js";
import { DEPOT_CAP, canPlaceDepot, depotAt, depotsFor } from "./timetables.js";
export * from "./landvalue.js";
export * from "./timetables.js";
export * from "./simulation.js";
export * from "./lines.js";
export * from "./people.js";
export * from "./council.js";
export * from "./problems.js";
export * from "./junctions.js";
export * from "./carflow.js";
export * from "./disruptions.js";
export * from "./intercity.js";
import { runDecline } from "./urban.js";
import { ROAD_DOWN, ROAD_UP, hasLevelRoads, hasRoadLv, removeRoadLevel, roadSteps } from "./roadlevels.js";
export * from "./urban.js";
export * from "./townhall.js";
export * from "./relief.js";
export * from "./creative.js";
export * from "./linetools.js";
export * from "./roadlevels.js";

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
export let linePalette = LINE_COLORS;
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
export const MINUTE = DAY / 1440; // real seconds per game minute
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

export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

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

export function attachRandom(st) {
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
  st.evN = (st.evN ?? 0) + 1; // counts every event: a cheap sign that something changed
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
  const out = tiles.map(([x, y], k) => {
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
      // a dead end: carry on into it (the ramp, which has to be straight); or the middle of a line:
      // a branch off it onto the new level (as long as that line isn't already heading this way)
      return (m & (m - 1)) === 0 || !(m & dir[2]);
    }) ?? want;
  });
  // a branch off the middle of a street line (that tile becomes a junction, and a junction can't
  // ramp): the next tile stays on the street too, and that's where the ramp goes down or up
  if (tiles.length >= 3) for (const [k, n] of [[0, 1], [tiles.length - 1, tiles.length - 2]]) {
    if (out[k] !== SURFACE || want === SURFACE || !inBounds(tiles[k][0], tiles[k][1])) continue;
    const m = bitsAt(st, idx(tiles[k][0], tiles[k][1]), SURFACE) & 15;
    if (m & (m - 1)) out[n] = SURFACE;
  }
  return out;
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
      if (st.landmark[i] >= 0) return { ok: false, cost, reason: `Can't build over ${landmarkName(st, i).toLowerCase()}. Go round it, or tunnel under.` };
      if (st.places?.some((q) => q.i === i)) return { ok: false, cost, reason: "That's a council project. Go round it, or tunnel under." };
      fresh++;
      if (hasSurfaceTrack(st, i)) over++;
      if (isWater(st, i)) { cost += PRICES.viaductWater; bridges++; continue; }
      cost += PRICES.viaduct;
      // a house in the way stays: rebuilt round the viaduct (low ones under the deck, tall ones with a passage through)
      if (st.zone[i] === ZONE.LOT && st.level[i] && DISTRICTS[st.grid[i]]?.kind !== "park") { cost += PRICES.passage; through++; }
      continue;
    }
    if (st.landmark[i] >= 0) return { ok: false, cost, reason: `Can't build through ${landmarkName(st, i).toLowerCase()}. Try a tunnel?` };
    if (st.depots?.some((d) => d.bus && idx(d.x, d.y) === i)) return { ok: false, cost, reason: "That's a bus garage: go round it (or bulldoze it first)." };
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
  const bus = inBounds(x, y) ? busStopToShare(st, x, y, want) : null;
  if (bus) {
    // checked as if the bus stop weren't there: it becomes the shared stop
    st.stations = st.stations.filter((q) => q !== bus);
    try { const c = canPlaceStation(st, x, y, SURFACE); return c.ok ? { ...c, share: bus.name } : c; }
    finally { st.stations.push(bus); }
  }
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
  if (conns > 2 && level === SURFACE && !other && !streetCrossing(st, i)) {
    // a junction of track has no room for platforms: the station goes on the track just beside it
    // (on a street crossing the stop is painted on the road, so it can go right on it)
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

/** A bus stop on a street with tram track: the Station tool turns it into one stop for both. */
function busStopToShare(st, x, y, want) {
  if ((want ?? SURFACE) !== SURFACE) return null;
  const bus = st.stations.find((q) => q.bus && q.x === x && q.y === y);
  return bus && (bitsAt(st, idx(x, y), SURFACE) & HAS) ? bus : null;
}
export function placeStation(st, x, y, want) {
  // a bus stop already here, on tram track: it becomes a tram stop that buses still call at
  const bus = busStopToShare(st, x, y, want);
  if (bus) {
    st.stations = st.stations.filter((q) => q !== bus); // out of the way while the tram stop is checked
    const r = placeStation(st, x, y, SURFACE);
    if (!r.ok) { st.stations.push(bus); return r; }
    // the new stop takes over the bus stop's id, name, crowd and lines: one stop for both
    const tram = r.station;
    tram.id = bus.id; tram.group = tram.group === r.station.id ? bus.id : tram.group;
    tram.name = bus.name; tram.waiting = bus.waiting; tram.served = bus.served ?? 0;
    st.nextId = Math.max(st.nextId, bus.id + 1);
    recomputeLines(st);
    emit(st, { type: "news", text: `${bus.name} is now one stop for trams and buses: change between them on the same platform.` });
    return { ...r, shared: true };
  }
  let c = canPlaceStation(st, x, y, want);
  if (!c.ok) return c;
  if (c.at) { [x, y] = c.at; c = { ...canPlaceStation(st, x, y, SURFACE), at: c.at }; } // clicked a street junction: it goes beside it
  const i = idx(x, y);
  const d = districtNear(st, x, y);
  // the other level of this tile, or right next to an existing station: then this is another platform of it
  const neighbour = c.other ?? stationNextTo(st, x, y) ?? busStopBeside(st, x, y);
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
/** A bus stop right beside (x, y), diagonals too: a station built there takes it in. */
function busStopBeside(st, x, y) {
  return st.stations.find((q) => q.bus && Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) === 1) ?? null;
}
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
export function updateModes(st) {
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
export const museumStops = (st) => { const out = new Set(); for (const l of st.lines) if (l.museum && !l.broken) for (const id of l.stations) out.add(groupOf(st, id)); return out; };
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
export const shopShare = (d) => Math.min(0.85, Math.max(0.08, d.jobs / (d.res + d.jobs + 1e-9)));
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
export function clearLot(st, i) {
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

export function bulldoze(st, x, y, under = false) {
  if (!inBounds(x, y)) return { ok: false, reason: "Nothing there." };
  const i = idx(x, y);
  // a road up on a viaduct is the top of the tile (a road tunnel, in the Underground view, the first thing there)
  if (hasRoadLv(st, i, under ? ROAD_DOWN : ROAD_UP)) return removeRoadLevel(st, x, y, under ? ROAD_DOWN : ROAD_UP);
  const dep = depotAt(st, x, y);
  if (dep) {
    st.depots = st.depots.filter((q) => q !== dep);
    st.money += Math.round(PRICES.depot / 2);
    emit(st, { type: "depot-removed", x, y });
    return { ok: true, depot: true };
  }
  const s = topStationAt(st, x, y);
  if (!s && !hasAnyTrack(st, i) && !st.road?.[i] && hasRoadLv(st, i, ROAD_DOWN)) return removeRoadLevel(st, x, y, ROAD_DOWN);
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
export function runHappenings(st, now) {
  st.happenings ??= [];
  // the morning paper may book a new one
  const hourNow = Math.floor(now.hour);
  const booking = (!st.mode || st.mode === "career" || st.mode === "free") && !st.noEvents; // challenges and the daily city have their own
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
  if (v.trip) {
    // on its way out of the depot
    const P = v.trip.path, p = Math.max(0, Math.min(v.trip.length, v.trip.pos)), k = Math.min(P.length - 1, Math.floor(p)), f = p - k;
    const a = P[k], b = P[k + 1] ?? a;
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: b[0] - a[0], dy: b[1] - a[1] };
  }
  const l = lineById(st, v.line);
  if (!l?.path?.length) return null; // a line with no route (its track went)
  const last = Math.min(l.length ?? 0, l.path.length - 1);
  const p = Math.max(0, Math.min(last, v.pos));
  const k = Math.max(0, Math.min(last - 1, Math.floor(p)));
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
export const SAVE_FORMAT = 3;
const MIGRATIONS = {
  // 1 → 2: roadworks got ids and an end time from the start; the town hall's books (loans, bonds) are lists
  1: (o) => {
    o.works = (o.works ?? []).filter((w) => Array.isArray(w.tiles) && w.end != null);
    for (const w of o.works) w.id ??= (o.worksId = (o.worksId ?? 0) + 1);
    if (o.loans && !Array.isArray(o.loans)) o.loans = [];
  },
  // 2 -> 3: storeys the network built are counted per lot (they come down when service goes);
  // what grew before stays for good, so the count starts at nothing
  2: (o) => { o.grownLv ??= null; o.growLog ??= []; },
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
  for (const k of ["level", "variant", "use", "landmark", "track", "deep", "high", "zone", "road", "roadType", "roadDir", "fast", "streetRule", "streetSign", "grownLv", "roadUp", "roadDown"]) if (st[k]) o[k] = Array.from(st[k]);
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
  o.grownLv = o.grownLv ? Uint8Array.from(o.grownLv) : new Uint8Array(W * H); // older saves: what grew before stays for good
  for (const k of ["roadUp", "roadDown"]) if (o[k]) o[k] = Uint8Array.from(o[k]); // roads up on viaducts and down in tunnels
  if (o.mode === "free") { o.creative = true; topUp(o); } // free build is creative mode (older free saves too)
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
// Free build is creative mode: the bank never runs dry (kept topped up to this, far beyond any build)
export const CREATIVE_MONEY = 1e9;
export function topUp(st) { if (st.creative && st.money < CREATIVE_MONEY) st.money = CREATIVE_MONEY; }
export const GRANT = 4000; // the council's weekly grant at full happiness
// Wages and everything else rise with the decades: running a vehicle costs more in each era, so a
// network that carries more people in later years doesn't simply print money.
export const WAGES = [1, 1.3, 1.75, 1.95];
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

export function newDay(st) {
  // the council forgets: low trust creeps back up a little each day
  if (st.mode === "career" && (st.trust ?? 50) < 40) st.trust = Math.min(40, st.trust + TRUST_DRIFT);
  runDecline(st); // lots that lost their service let go of what the network built there
  adviseFull(st);
  // the station flows fade, so they show the last few days
  for (const q of st.stations) for (const k of ["flowOut", "flowIn"]) {
    if (!q[k]) continue;
    for (const [id, n] of Object.entries(q[k])) { const m = n * 0.5; if (m < 0.5) delete q[k][id]; else q[k][id] = m; }
  }
  if (st.money < 0) {
    const interest = Math.round(-st.money * INTEREST);
    st.money -= interest;
    st.interestPaid = (st.interestPaid ?? 0) + interest;
    emit(st, { type: "interest", amount: interest });
  }
}

/** Once a day: if many gave up because lines are full, say which and what helps (every other day at most). */
export const ADVISE_SHARE = 0.25;
function adviseFull(st) {
  const mark = st.dayMark ?? { delivered: st.delivered, gaveUp: st.gaveUp };
  st.dayMark = { delivered: st.delivered, gaveUp: st.gaveUp };
  if (st.backdrop || (st.mode !== "career" && st.mode !== "free" && st.mode !== "week")) return;
  const rode = st.delivered - mark.delivered, lost = st.gaveUp - mark.gaveUp;
  if (lost < 200 || lost / Math.max(1, rode + lost) < ADVISE_SHARE || st.t < (st.adviseAt ?? 0)) return;
  const full = problemReport(st).list.filter((q) => q.buy).map((q) => lineById(st, q.buy.line)?.number).filter((n) => n != null);
  const lines = [...new Set(full)].slice(0, 3);
  if (!lines.length) return;
  st.adviseAt = st.t + DAY * 2;
  const which = lines.length === 1 ? `Line ${lines[0]} is` : `Lines ${lines.slice(0, -1).join(", ")} and ${lines[lines.length - 1]} are`;
  emit(st, { type: "news", text: `${lost.toLocaleString("sv-SE")} people gave up yesterday. ${which} full: buy vehicles there (press P, then Buy) before you open more lines.` });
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
  // and a new era (more riders all at once) gets the rest of that week and the next to catch up
  const eraGrace = st.mode === "career" && (st.era ?? 1) > 1 && st.eraAt != null && st.t - st.eraAt < WEEK * 1.5;
  const trustMult = 0.7 + (st.trust ?? 50) * 0.008; // 0.7x at no trust, 1.5x at full trust
  // it subsidises a network that costs more than it takes in, not one that makes a profit
  const surplus = Math.max(0, fares - running - ((st.serviceCost ?? 0) - (w0.serviceCost ?? 0)));
  const grant = !council || riders < 20 ? 0 : Math.max(0, Math.round(((GRANT + fares * 0.2) * grantShare(happy) * trustMult * majorityMult(st) - Math.max(0, surplus - TAPER_FROM) * GRANT_TAPER) / 100) * 100);
  st.money += grant;
  const grade = gradeOf(happy);
  if ((grade === "A" || grade === "B") && riders + lost > 100) st.goodWeeks = (st.goodWeeks ?? 0) + 1; // for your legacy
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
  if (council && !grace && !eraGrace && happy < BAD_WEEK && riders + lost > 100) {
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
  if (council && !grace && eraGrace && happy < BAD_WEEK && riders + lost > 100) verdict.push({ kind: "warning", text: `A new era, and more riders than your network carries: only ${Math.round(happy * 100)}% were happy. The council gives you a week to catch up: add vehicles where lines are packed (press P to see where).` });
  if (council && grace && happy < BAD_WEEK && riders + lost > 100) verdict.push({ kind: "warning", text: `The council is watching: only ${Math.round(happy * 100)}% of riders were happy. Add vehicles where lines are packed (press P to see where). From week ${GRACE_WEEKS + 1}, bad weeks have consequences.` });
  // deep in debt: the council sells vehicles to pay it off
  if (council && !grace && !eraGrace && st.money < BANKRUPT) {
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
  // each line's riders this week, for the chart on its page (the last twelve weeks)
  for (const l of st.lines) {
    const n = Math.round((l.alighted ?? 0) - (l.alightedWeek ?? 0));
    l.alightedWeek = l.alighted ?? 0;
    l.weekly = [...(l.weekly ?? []), n].slice(-12);
    // and its books: fares it shared in, what it cost to run
    l.weeklyFares = [...(l.weeklyFares ?? []), Math.round(l.fareNow ?? 0)].slice(-12);
    l.weeklyRun = [...(l.weeklyRun ?? []), Math.round(l.runNow ?? 0)].slice(-12);
    l.fareNow = 0; l.runNow = 0;
  }
  st.weekStart = weekStart(st);
  emit(st, { type: "week", report });
  return report;
}

// ---------------------------------------------------------------- junctions: the yellow box, priority, signals
const connCount = (m) => (m & N ? 1 : 0) + (m & E ? 1 : 0) + (m & S ? 1 : 0) + (m & WEST ? 1 : 0);
export const isJunction = (st, i) => (st.track[i] & HAS) !== 0 && connCount(st.track[i] & 15) >= 3;
/** Would a stop at (x, y) stand on a street-level track junction, or right beside one? Then a tram
 * standing at it blocks the junction for everyone else. Returns the junction's tile, or null. */
export function junctionBeside(st, x, y) {
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (!inBounds(nx, ny)) continue;
    const i = idx(nx, ny);
    if (isJunction(st, i) && !(st.track[i] & TUNNEL)) return i;
  }
  return null;
}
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
export function lostWhy(st, why, n = 1) { st.lostWhy ??= {}; st.lostWhy[why] = (st.lostWhy[why] ?? 0) + n; }
/** Is any part of this vehicle on tile (x, y)? */
function inside(st, v, x, y) {
  return bodyPoints(st, v).some((q) => Math.round(q.x) === x && Math.round(q.y) === y);
}
export const PRIORITY_WAIT = 2; // seconds (about twelve game minutes) a vehicle gives way to priority lines before it goes anyway
export function junctionHold(st, v, line) {
  const ahead = junctionsAhead(st, v, line);
  if (!ahead.length) return null;
  const { k, jx, jy, jl, entry } = ahead[0];
  // right of way: a priority line everywhere, or the line the signals favour at this tunnel junction
  const sig = jl === -1 ? st.junctionPrio?.[idx(jx, jy)] : undefined;
  const first = (l) => !!l?.priority || (sig != null && l?.id === sig);
  const [px, py] = line.path[k - v.dir] ?? line.path[k];
  const inDx = (jx - px), inDy = (jy - py);
  const ex = line.path[k + v.dir];
  const outDx = ex ? ex[0] - jx : inDx, outDy = ex ? ex[1] - jy : inDy;
  let blocked = null, why = null;
  for (const o of st.vehicles) {
    if (o === v || o.depot || o.stalled) continue;
    if (farFrom(st, o, jx, jy) > 3) continue; // nowhere near this junction or the tile after it
    for (const q of bodyPoints(st, o)) {
      const tx = Math.round(q.x), ty = Math.round(q.y);
      if (Math.abs(q.lv - jl) >= 0.5) continue; // on the other level
      // crossing traffic inside the box
      if (tx === jx && ty === jy) {
        const crossing = (q.dx * inDx + q.dy * inDy) === 0 && !(q.dx === outDx && q.dy === outDy);
        if (crossing) { blocked = o.id; why = "box"; break; }
      }
      // a slow or stopped vehicle right after the box, in our lane: we wouldn't fit
      if (ex && tx === ex[0] && ty === ex[1] && q.dx === outDx && q.dy === outDy && (o.speed ?? 0) < 0.3) { blocked = o.id; why = "exit"; break; }
    }
    if (blocked) break;
  }
  // take turns: crossing traffic that has been waiting longer for this junction goes first,
  // so a busy line can never starve another one
  if (!blocked && !first(line) && !inside(st, v, jx, jy)) {
    const mine = v.waitJ === idx(jx, jy) ? v.waitSince ?? st.t : st.t;
    for (const o of st.vehicles) {
      if (o === v || o.depot || o.stalled || o.waitJ !== idx(jx, jy) || o.waitSince == null) continue;
      const ol = lineById(st, o.line);
      const oa = ol?.path && junctionsAhead(st, o, ol).find((q) => q.jx === jx && q.jy === jy && q.jl === jl);
      if (!oa) continue;
      const [opx, opy] = ol.path[oa.k - o.dir] ?? ol.path[oa.k];
      if ((jx - opx) * inDx + (jy - opy) * inDy !== 0) continue; // same or opposite direction: no conflict
      if (o.waitSince < mine - 1e-9 || (Math.abs(o.waitSince - mine) < 1e-9 && o.id < v.id)) { blocked = o.id; why = "turns"; break; }
    }
  }
  // give way to a priority line about to use the same junction: one that's on its way in, not
  // one standing still (queued, held by its timetable, or waiting on us: that would lock both
  // for good), and never for longer than PRIORITY_WAIT, so priority can't starve a line
  const waited = v.waitJ === idx(jx, jy) && v.waitSince != null ? st.t - v.waitSince : 0;
  if (!blocked && !first(line) && waited < PRIORITY_WAIT) {
    for (const o of st.vehicles) {
      if (o === v || o.depot || o.stalled || o.line === v.line) continue;
      const ol = lineById(st, o.line);
      if (!first(ol) || !ol.path || o.dwell > 0 || o.resting || (o.speed ?? 0) < 0.15 || o.waitJ != null) continue;
      if (junctionsAhead(st, o, ol).some((q) => q.jx === jx && q.jy === jy && q.jl === jl && q.entry < 1.6)) { blocked = o.id; why = "priority"; break; }
    }
  }
  if (blocked == null) return null;
  return { room: Math.max(0, entry - 0.05), by: blocked, j: idx(jx, jy), why };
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
export const ICE_SLOW = 0.5;
export function seasonOf(st) {
  const m = monthOf(st);
  return m === 11 || m <= 1 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn";
}
/**
 * The year on the clock. In the long game it runs with the city: from the era's year towards the next
 * era's as the riders add up (and at least a year each time the calendar passes December), stopping
 * the year before the next era until you earn it.
 */
/** How the years in an era follow its riders (1 = evenly; lower = faster at first). */
export const YEAR_CURVE = 0.6;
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
  // a curve, not a straight line: the first riders of an era move the calendar along briskly (1904,
  // 1905... within the first week or two), the years slow as the era fills up and its next one nears
  const kk = Math.pow(k, YEAR_CURVE);
  const riders = e.year + Math.floor((to.year - e.year) * kk);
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
  const here = stationAt(st, x, y, SURFACE); // (a station below or above is fine: the bus stop joins it)
  if (here) return { ok: false, reason: !here.bus && busCalls(st, here) ? `${headOf(st, here.id)?.name ?? here.name} is a tram stop on the street: bus lines can call at it already, no bus stop needed.` : "There's already a stop here." };
  if (depotAt(st, x, y)) return { ok: false, reason: "That's a depot." };
  if (!isOpenTile(st, i)) return { ok: false, reason: closedReason(st, i) };
  if (isWater(st, i) || st.zone[i] !== ZONE.STREET) return { ok: false, reason: "Bus stops go on a street." };
  if (isHighway(st, i)) return { ok: false, reason: "No stops on a highway: put it on a street beside it." };
  if (PRICES.busStop > st.money) return { ok: false, reason: "Not enough money." };
  const join = stopToJoin(st, x, y);
  return { ok: true, cost: PRICES.busStop, join: join ? headOf(st, join.id)?.name ?? join.name : null };
}
/**
 * The station a new stop at (x, y) becomes part of: one on another level of the same tile (a bus
 * stop on the street over the T-bana), else one right beside it, diagonals too. One name, one
 * station, people change on the spot (Gullmarsplan: metro, trams and buses, all one place).
 */
export function stopToJoin(st, x, y) {
  const other = st.stations.find((q) => q.x === x && q.y === y && !q.ferry);
  if (other) return other;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const q = st.stations.find((p) => p.x === x + dx && p.y === y + dy && !p.ferry && !p.airport);
    if (q) return q;
  }
  return null;
}
/** Can station b's group join station a's as one station? (they stand within a couple of tiles) */
export function canJoinStations(st, aId, bId) {
  const A = headOf(st, aId), B = headOf(st, bId);
  if (!A || !B) return { ok: false, reason: "Pick two stations." };
  if (A.id === B.id) return { ok: false, reason: "That's the same station already." };
  if (A.ferry || B.ferry || A.airport || B.airport) return { ok: false, reason: "Piers and airports stay on their own." };
  const near = platformsOf(st, A.id).some((p) => platformsOf(st, B.id).some((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 2));
  if (!near) return { ok: false, reason: `${B.name} is too far from ${A.name}: one station's platforms stand within a couple of tiles.` };
  return { ok: true };
}
/** Make station b (all its platforms) part of station a: a's name, one station, changes on the spot. */
export function joinStations(st, aId, bId) {
  const c = canJoinStations(st, aId, bId);
  if (!c.ok) return c;
  const A = headOf(st, aId), B = headOf(st, bId);
  let n = platformsOf(st, A.id).length;
  for (const p of platformsOf(st, B.id)) { p.group = A.id; p.name = A.name; p.d = A.d; p.platform = ++n; }
  A.served = (A.served ?? 0) + (B.served ?? 0);
  A.waiting.push(...B.waiting.splice(0));
  recomputeLines(st);
  emit(st, { type: "news", text: `${B.name} and ${A.name} are one station now: ${A.name}. People change between them on the spot.` });
  return { ok: true, station: A };
}
export function placeBusStop(st, x, y) {
  const c = canPlaceBusStop(st, x, y);
  if (!c.ok) return c;
  const d = st.grid[idx(x, y)];
  const used = new Set(st.stations.map((q) => q.name));
  const name = (STATION_NAMES[d] || []).find((n) => !used.has(n)) ?? `${DISTRICTS[d].name} ${st.stations.filter((q) => q.d === d).length + 1}`;
  // over or beside a station: part of it (its name, its platforms, changes on the spot)
  const near = stopToJoin(st, x, y), head = near ? headOf(st, near.id) : null;
  const s = { id: st.nextId++, x, y, name: head ? head.name : name, d: head ? head.d : d, waiting: [], acc: 0, res: 0, jobs: 0, fun: 0, served: 0, under: false, group: null, platform: head ? platformsOf(st, head.id).length + 1 : 1, bus: true };
  s.group = head ? head.id : s.id;
  st.stations.push(s);
  st.money -= c.cost;
  st.spent += c.cost;
  updateCatchment(st, s);
  emit(st, { type: "station", station: s.id });
  return { ok: true, station: s };
}
/** Can a bus drive on this tile? Streets (road bridges included), and track bridges over water. Not
 * a tram's own track through the blocks, not a ramp, never a tunnel or a viaduct. */
const roadOk = (st, i) => drivable(st, i) || (isWater(st, i) && (st.track[i] & HAS) && !(st.track[i] & TUNNEL) && !rampDir(st, i) && !rampUpDir(st, i));
/** Can a bus drive on tile i? (the same rule bus routes use) */
export const busDrives = (st, i) => roadOk(st, i);
export function roadBfs(st, a, b) {
  const start = idx(a.x, a.y), goal = idx(b.x, b.y);
  if (start === goal) return [start];
  if (hasLevelRoads(st)) {
    // roads up on viaducts and down in tunnels: the search takes all three layers (nodes as for track)
    const prev = new Int32Array(W * H * 3).fill(-1);
    prev[start] = start;
    const q = [start], ok = (n) => n === goal || roadOk(st, n);
    for (let h = 0; h < q.length && prev[goal] === -1; h++) for (const [n] of roadSteps(st, q[h], ok)) if (prev[n] === -1) { prev[n] = q[h]; q.push(n); }
    if (prev[goal] === -1) return null;
    const path = [goal];
    while (path[path.length - 1] !== start) path.push(prev[path[path.length - 1]]);
    return path.reverse();
  }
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
/** Can a bus line call here? At a bus stop, and at a tram stop down on a street buses can drive
 * (the shared tram and bus stop): passengers change between the two right there. */
export const busCalls = (st, s) => !!s && !s.ferry && !s.airport && !s.portal && (s.bus || (!s.under && !s.high && drivable(st, idx(s.x, s.y))));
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
  if (st.landmark[i] >= 0) return { ok: false, reason: `Not on ${landmarkName(st, i).toLowerCase()}.` };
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
  const era = st.mode === "career" ? st.era ?? 1 : st.look ?? 4;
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
