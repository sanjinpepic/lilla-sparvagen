// Private traffic: who drives (or cycles) where every day, the flows along the streets, and how
// full that makes them. Split out of world.js; world.js re-exports all of it.
import { CITY, DISTRICTS, H, W, ZONE } from "./map.js";
import { freightRelief } from "./intercity.js";
import { megaBoost, megaCarMult } from "./townhall.js";
import { BIKE_CAP, BIKE_SHARE, CAR_BRIDGE, CAR_CO2, CAR_OWNERSHIP, CONGESTION, DISTRICT_CENTERS, GOODS_PER_JOB, KM_PER_TILE, LORRY_CO2, RAIN_BIKES, RAIN_WALK, SIGN_COST, STREET_CAP, TRAFFIC_EVERY, TRIPS_PER_HOME, TUNNEL, catchmentTiles, coverage, ctlAt, demandAt, districtBuilt, drivable, emit, eraDemand, hasLevelRoads, rampBlocks, roadSteps, roadLvType, lvOfLayer, ROAD_TYPES, groupOf, highwayPull, idx, isHead, isHighway, lineById, oilCrisis, oneWayOk, reachOf, roadTypeAt, routesNow, runningLines, stationById, timeOf, traffic, updateAutoLights, updateResidents, walkClose, HAS } from "./world.js";

// ---------------------------------------------------------------- private traffic: who drives where, and how full the streets get
/** Nearest street tile to (x, y), for cars (or bikes) to start and end at. */
function nearestStreet(st, x, y, bikes = false) {
  x = Math.round(x); y = Math.round(y);
  for (let r = 0; r <= 8; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const tx = x + dx, ty = y + dy;
      if (tx >= 0 && ty >= 0 && tx < W && ty < H && drivable(st, idx(tx, ty)) && (bikes || st.streetRule?.[idx(tx, ty)] !== 2)) return idx(tx, ty);
    }
  }
  return -1;
}
/** For each district, the stations (on running lines) whose catchment reaches into it. */
function stationsServing(st) {
  const out = {};
  const onLine = new Set(runningLines(st).flatMap((l) => l.stations.map((id) => groupOf(st, id))));
  for (const g of onLine) {
    const s = stationById(st, g);
    if (!s) continue;
    const seen = new Set();
    for (const i of catchmentTiles(s.x, s.y, reachOf(s))) {
      const d = st.grid[i];
      if (d === "~" || seen.has(d)) continue;
      seen.add(d);
      (out[d] ??= []).push(g);
    }
  }
  return out;
}
/** How people would travel between every pair of open districts today. */
export function tripMatrix(st) {
  const ds = (st.open ?? Object.keys(DISTRICTS)).filter((d) => DISTRICTS[d] && DISTRICT_CENTERS[d]);
  const cov = coverage(st), serving = stationsServing(st), routes = routesNow(st);
  const own = Math.min(0.95, (st.mode === "career" ? CAR_OWNERSHIP[(st.era ?? 1) - 1] : 0.7) * (oilCrisis(st) ? 0.5 : 1) * (st.history?.carMult ?? 1) * megaCarMult(st));
  const hw = highwayPull(st);
  const relief = freightRelief(st);
  const mega = megaBoost(st, "centre"), megaOut = megaBoost(st, "suburbs");
  const parkRide = new Set(st.stations.filter((q) => q.parkRide && isHead(q)).map((q) => q.d));
  const built = districtBuilt(st), bRes = (d) => built[d]?.res ?? 1, bJobs = (d) => built[d]?.jobs ?? 1;
  const pull = (d) => DISTRICTS[d].jobs * bJobs(d) + (DISTRICTS[d].kind === "park" ? 2 : 0) + 0.5;
  const allPull = ds.reduce((a, d) => a + pull(d), 0) || 1;
  const reach = (c) => Math.min(1, (c ?? 0) / 0.35);
  const era = st.mode === "career" ? st.era ?? 1 : st.look ?? 4;
  // bike lanes in a district make cycling there more popular
  const lanes = {}, calm = {};
  if (st.streetRule) for (let i = 0; i < W * H; i++) if (st.streetRule[i] === 3 || st.streetRule[i] === 4) lanes[st.grid[i]] = (lanes[st.grid[i]] ?? 0) + (st.streetRule[i] === 4 ? 3 : 1); // a cycle highway counts three times
  // 30 zones count half a bike lane each: calm streets are nicer to cycle in
  if (st.streetSign) for (let i = 0; i < W * H; i++) if (st.streetSign[i] === 1) { lanes[st.grid[i]] = (lanes[st.grid[i]] ?? 0) + 0.5; calm[st.grid[i]] = (calm[st.grid[i]] ?? 0) + 1; }
  const pairs = [];
  for (const a of ds) for (const b of ds) {
    if (a === b) continue;
    const A = DISTRICT_CENTERS[a], B = DISTRICT_CENTERS[b];
    const dist = Math.abs(A.x - B.x) + Math.abs(A.y - B.y);
    const trips = (TRIPS_PER_HOME * eraDemand(st) * DISTRICTS[a].res * bRes(a) * pull(b)) / allPull / (1 + dist / 25);
    if (trips < 1) continue;
    // the best connection between any stop serving A and any serving B (0 = no change needed)
    let changes = null;
    for (const ga of serving[a] ?? []) for (const gb of serving[b] ?? []) {
      const c = ga === gb || walkClose(st, ga, gb) ? 0 : routes.get(ga)?.get(gb)?.changes;
      if (c != null && (changes == null || c < changes)) changes = c;
    }
    const wet = st.weather === "rain";
    const walk = Math.max(0.04, 0.45 - dist / 40) * (wet ? RAIN_WALK : 1);
    const bikeP = (wet ? RAIN_BIKES : 1) * Math.min(0.4, BIKE_SHARE[era - 1] * Math.max(0, 1 - dist / 40) * (1 + Math.min(1.5, ((lanes[a] ?? 0) + (lanes[b] ?? 0)) / 6)));
    const transit = changes == null ? 0 : Math.min(0.95, 0.88 * reach(cov[a]) * reach(cov[b]) * ([1, 0.78, 0.58][changes] ?? 0.5) * (parkRide.has(a) || parkRide.has(b) ? 1.25 : 1) * (CITY.start.includes(a) || CITY.start.includes(b) ? mega : megaOut));
    // and a district of 30 zones puts some people off driving there
    const calmed = 1 - Math.min(0.12, ((calm[a] ?? 0) + (calm[b] ?? 0)) / 160);
    const rest = trips * (1 - walk) * (1 - bikeP) * (1 - transit) * calmed;
    const goods = ((GOODS_PER_JOB * eraDemand(st) * DISTRICTS[a].jobs * bJobs(a) * pull(b)) / allPull / (1 + dist / 25)) * (1 - (relief[a] ?? 0)); // what the goods trains take, the lorries don't
    // a highway at either end makes the car the easy choice: more of those who can, drive
    const ownP = Math.min(0.95, own * (1 + 0.25 * Math.max(hw[a] ?? 0, hw[b] ?? 0)));
    pairs.push({ a, b, trips, goods, dist, changes, walk: trips * walk, bike: trips * (1 - walk) * bikeP, transit: trips * (1 - walk) * (1 - bikeP) * transit, car: rest * ownP, stranded: rest * (1 - ownP) });
  }
  return pairs;
}
export const trafficKey = (st) => `${(st.links ?? []).filter((l) => l.mode === "freight").length}|${st.yard ?? ""}|${st.vehicles.filter((v) => lineById(st, v.line)?.freight).length}|${st.lines.length}|${st.stations.length}|${st.vehicles.length}|${st.open?.length}|${st.era}|${st.roadCount ?? 0}|${oilCrisis(st) ? 1 : 0}|${st.weather === "rain" ? 1 : 0}|${(st.levelVer ?? 0) >> 4}`;
/** Work out trips and where the cars go. Cheap enough to redo every couple of game hours. */
export function updateTraffic(st) {
  const pairs = tripMatrix(st);
  // (with roads up on viaducts or down in tunnels, the flow has a layer for each: see roadlevels.js)
  const flow = new Float32Array(W * H * (hasLevelRoads(st) ? 3 : 1)), bikeFlow = new Float32Array(W * H);
  routeFlows(st, pairs, (p) => p.car + p.goods, flow, false);
  routeFlows(st, pairs, (p) => p.bike, bikeFlow, true);
  const sum = (k) => pairs.reduce((a, p) => a + p[k], 0);
  const total = sum("trips") || 1;
  const era = st.mode === "career" ? st.era ?? 1 : st.look ?? 4;
  st.tripStats = {
    trips: Math.round(total), walk: sum("walk") / total, bike: sum("bike") / total, transit: sum("transit") / total, car: sum("car") / total, stranded: sum("stranded") / total,
    carFree: (sum("walk") + sum("bike") + sum("transit")) / total,
    horses: era === 1,
    // tonnes of CO2 a day from cars and lorries
    co2: pairs.reduce((a, p) => a + p.dist * KM_PER_TILE * (p.car * CAR_CO2[era - 1] + p.goods * LORRY_CO2[era - 1]), 0) / 1e6,
  };
  const t = { flow, bikeFlow, pairs, key: trafficKey(st), at: st.t };
  traffic.set(st, t);
  if (updateAutoLights(st, flow)) emit(st, { type: "traffic-ctl", auto: Object.keys(st.autoCtl).length });
  updateResidents(st);
  return t;
}
/** Add each pair's trips (amount(p)) to the street tiles on its way. Bikes may use car-free streets. */
function routeFlows(st, pairs, amount, flow, bikes) {
  const byOrigin = new Map();
  for (const p of pairs) if (amount(p) >= 3) { if (!byOrigin.has(p.a)) byOrigin.set(p.a, []); byOrigin.get(p.a).push(p); }
  for (const [a, list] of byOrigin) {
    const c = DISTRICT_CENTERS[a];
    const from = nearestStreet(st, c.x, c.y, bikes);
    if (from < 0) continue;
    // one search over the streets from this district reaches all the others; cars weigh each
    // street (a 30 zone is slower, a "no through traffic" street is for its own residents)
    const levels = !bikes && hasLevelRoads(st), WH = W * H;
    const prev = new Int32Array(WH * (levels ? 3 : 1)).fill(-2), dist = new Int32Array(WH * (levels ? 3 : 1)).fill(1 << 30);
    prev[from] = -1;
    dist[from] = 0;
    const buckets = [[from]];
    for (let d = 0; d < buckets.length; d++) {
      const bq = buckets[d];
      if (!bq) continue;
      for (let qi = 0; qi < bq.length; qi++) {
        const i = bq[qi];
        if (dist[i] !== d) continue;
        if (levels) {
          // up on a viaduct or down in a tunnel, or onto one from its ramp
          const onLevel = i >= WH;
          for (const [j] of roadSteps(st, i, (n) => drivable(st, n) && st.streetRule?.[n] !== 2)) {
            if (!onLevel && j < WH) continue; // (along the street: below, as ever)
            const t = j >= WH ? roadLvType(st, j % WH, lvOfLayer((j / WH) | 0)) : -1;
            const nd = d + (t >= 0 ? ROAD_TYPES[t].step : roadTypeAt(st, j).step);
            if (nd < dist[j]) { dist[j] = nd; prev[j] = i; (buckets[nd] ??= []).push(j); }
          }
          if (onLevel) continue;
        }
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          // the next street tile; the city's own bridges carry cars over short stretches of water
          // a one-way street lets cars go its own way only (cyclists may go both ways)
          if (!bikes && !oneWayOk(st, i, dx, dy)) continue;
          for (let k = 1; k <= CAR_BRIDGE; k++) {
            const nx = x + dx * k, ny = y + dy * k;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) break;
            const j = idx(nx, ny);
            if (drivable(st, j)) {
              if (levels && k === 1 && rampBlocks(st, i, j, dx, dy)) break; // a ramp: up or down, not on along the street
              if (bikes ? !isHighway(st, j) : st.streetRule?.[j] !== 2 && oneWayOk(st, j, dx, dy)) {
                // in half-tile steps: a highway is quick, so the traffic heads for it
                const nd = d + k * (bikes ? 2 : roadTypeAt(st, j).step) + (bikes ? 0 : SIGN_COST[st.streetSign?.[j] ?? 0]);
                if (nd < dist[j]) { dist[j] = nd; prev[j] = i; (buckets[nd] ??= []).push(j); }
              }
              break;
            }
            if (st.grid[j] !== "~") break;
          }
        }
      }
    }
    for (const p of list) {
      const d = DISTRICT_CENTERS[p.b];
      let i = nearestStreet(st, d.x, d.y, bikes);
      if (i < 0 || prev[i] === -2) continue;
      const n0 = amount(p);
      for (let n = 0; i >= 0 && n < W * H * 3; n++) { flow[i] += n0; i = prev[i]; }
    }
  }
}
export function trafficNow(st) {
  const t = traffic.get(st);
  if (!t || t.key !== trafficKey(st) || st.t - t.at > TRAFFIC_EVERY || st.t < t.at) return updateTraffic(st);
  return t;
}
/** How busy the roads are right now compared with an average day (rush hours are worst). */
export function rushFactor(st) {
  const now = timeOf(st);
  return Math.max(0.15, Math.min(1.6, demandAt(now.hour, now.weekend).total / 1.1));
}
/** Traffic on the streets right now: level(i) is 0 (empty) to 1 (jammed). */
export function trafficLevels(st) {
  const t = trafficNow(st);
  const rush = rushFactor(st);
  return { flow: t.flow, rush, at: t.at, bike: (i) => Math.min(1, (t.bikeFlow[i] / (t.bikeFlow[i] + BIKE_CAP)) * rush * (st.streetRule?.[i] === 4 ? 2.2 : st.streetRule?.[i] === 3 ? 1.5 : 1)), level: (i) => Math.min(1, (t.flow[i] / (t.flow[i] + capAt(st, i))) * rush * (st.streetRule?.[i] === 1 ? 1.4 : 1)) };
}
/** The trips that still need a car, worst first: what to connect next. */
export function carTrips(st, n = 6) {
  return trafficNow(st).pairs.filter((p) => p.car + p.stranded >= 5)
    .sort((x, y) => y.car + y.stranded - (x.car + x.stranded)).slice(0, n)
    .map((p) => ({ ...p, from: DISTRICTS[p.a].name, to: DISTRICTS[p.b].name, need: Math.round(p.car + p.stranded) }));
}
/** Speed factor for a vehicle on tile i: buses and street trams crawl through traffic. */
export function congestionAt(st, i) {
  if (st.zone[i] !== ZONE.STREET || st.track[i] & TUNNEL || st.streetRule?.[i] === 1) return 1;
  const ctl = ctlAt(st, i);
  if (ctl === "priority") return 1; // the lights turn green for your trams and buses
  const t = traffic.get(st);
  if (!t) return 1;
  const chaos = st.history?.chaosUntil > st.t ? 1.6 : 1; // Dagen H: everyone on the wrong side, carefully
  const jam = 1 - Math.min(0.8, CONGESTION * chaos * Math.min(1, (t.flow[i] / (t.flow[i] + capAt(st, i))) * (st.rushNow ?? 1)));
  return ctl === "lights" ? jam * 0.95 : jam; // plain lights: now and then a red
}
/** Car trips a day this street tile carries before it fills up. */
function capAt(st, i) {
  const ctl = ctlAt(st, i);
  return STREET_CAP * roadTypeAt(st, i).cap * (ctl === "roundabout" ? (st.track[i] & HAS ? 1.4 : 1.6) : ctl === "lights" ? 1.25 : ctl === "priority" ? 1.15 : 1);
}
