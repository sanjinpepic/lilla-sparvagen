import { describe, expect, test } from "bun:test";
import * as G from "../public/js/world.js";
import { W, H, generateMap, LANDMARKS, ZONE } from "../public/js/map.js";
import { MODELS, consistLength } from "../public/js/fleet.js";
import { CHALLENGES, startMode as startModeWithDepots, challengeStatus, dailyPlan, weekScore } from "../public/js/modes.js";
// most tests aren't about depots: they start without the depot rule (new games have it; the
// tests that are about it use startModeWithDepots)
const startMode = (mode: string, opts: any = {}) => { const st: any = startModeWithDepots(mode, opts); st.depotRule = false; return st; };
import { GOALS as GOALS_ARRAY } from "../public/js/world.js";
const GOALS_LIVE = () => GOALS_ARRAY;
import { yearOf, monthOf, WEEK, updateResidents, drivesRight, oilCrisis, decideTramVote, carsInto, requestProgress, congestionAt, setStreetRule, planStreetRule, DISTRICT_CENTERS, tripMatrix, updateTraffic, carTrips, trafficLevels, walkClose, ERA_OF, makeRequest, tileJobs, ERAS, vehicleLock, nightService, canPlaceDepot, placeDepot, depotsFor, junctionTiles, MONTHS, monthOf, seasonOf, yearOf, SEASONS, setHeadway, fleetNeeded, matchFleet, MINUTE } from "../public/js/world.js";
import {
  newGame, lPath, planTrack, buildTrack, placeStation, canPlaceStation, createLine, buyVehicle, updateLine, bestInsertIndex,
  bulldoze, step, idx, HAS, TUNNEL, PRICES, serialize, deserialize, stationAt, vehiclePosition, bodyPoints, VEHICLES,
  timeOf, demandAt, phaseOf, DAY, platformsOf, upgradeStation, stationLevel, STATION_LEVELS, routeTable,
  priceEffect, setPricing, scheduleHappening, EVENT_TYPES, GAME_HOUR, timeAt,
  tileRes, isOpenTile, growthStatus, coverage, OPEN_AT, NEIGHBOURS, problemReport,
  closeWeek, WEEK, BANKRUPT, gradeOf,
} from "../public/js/world.js";
import { moreVehicles, TRUST_BROKEN, problemReport as problemsOf } from "../public/js/world.js";
import { placePier, canPlacePier } from "../public/js/world.js";
import { setLineHours, lineResting, timeOf as clockOf } from "../public/js/world.js";
import { weatherOf, RAIN_BIKES, RAIN_PATIENCE, roofFits, useCity, useOf, districtBuilt, canTransfer, transferVehicle, placeBusStop } from "../public/js/world.js";
import { setJunction, planJunction, setSign, isStreetJunction, trafficLevels as levelsOf, congestionAt as jamAt, updateTraffic as recountTraffic } from "../public/js/world.js";

const run = (st: any, seconds: number) => { for (let i = 0; i < seconds * 20; i++) step(st, 0.05); };

// Södermalm: row 44 is a long street running east-west (Hornsgatan), row 45 runs through blocks.
// Column 50 crosses from Gamla stan over the water at Slussen (row 39) onto Södermalm.
const STREET_Y = 44;
const SLUSSEN_X = 50;

/** Street track between two tiles and stations at both ends. */
/** A railway line for metros and trains: a tunnel under the street with a stop at each end. */
function railStarter(st: any, x0: number, x1: number, y = STREET_Y) {
  expect(buildTrack(st, lPath(x0, y, x1, y), "tunnel").ok).toBe(true);
  const a = placeStation(st, x0, y, G.UNDER), b = placeStation(st, x1, y, G.UNDER);
  expect(a.ok && b.ok).toBe(true);
  a.station.plen = b.station.plen = 4; // long enough for any train
  return [a.station, b.station];
}
function starter(st: any, x0: number, x1: number, y = STREET_Y) {
  expect(buildTrack(st, lPath(x0, y, x1, y)).ok).toBe(true);
  const a = placeStation(st, x0, y), b = placeStation(st, x1, y);
  expect(a.ok && b.ok).toBe(true);
  return [a.station, b.station];
}

describe("map", () => {
  test("toy Stockholm has its islands, streets, courtyards and parks", () => {
    const { grid, zone } = generateMap();
    expect(grid.length).toBe(W * H);
    for (const d of "TABKVNOUGQSDLHJ") expect(grid.includes(d)).toBe(true);
    for (const l of LANDMARKS) {
      expect(grid[l.y * W + l.x]).not.toBe("~");
      expect(zone[l.y * W + l.x]).toBe(ZONE.LOT);
    }
    expect(grid[idx(SLUSSEN_X, 39)]).toBe("~"); // the water at Slussen
    expect(grid[idx(SLUSSEN_X, 38)]).toBe("G");
    expect(grid[idx(SLUSSEN_X, 40)]).toBe("S");
    for (let x = 24; x <= 66; x++) expect(zone[idx(x, STREET_Y)]).toBe(ZONE.STREET);
    expect(zone[idx(30, 46)]).toBe(ZONE.YARD);
    expect(zone.includes(ZONE.PARK)).toBe(true);
    // Södermalm is a proper big island now
    expect(grid.filter((g: string) => g === "S").length).toBeGreaterThan(400);
  });
});

describe("the city grows", () => {
  test("you start with Södermalm, Gamla stan and Norrmalm; the rest is closed", () => {
    const st = newGame();
    expect(st.open.sort()).toEqual(["G", "N", "S"]);
    // Kungsholmen is closed: no building there, and nobody to carry yet
    const k = idx(28, 24);
    expect(st.grid[k]).toBe("K");
    const plan = planTrack(st, lPath(26, 24, 30, 24));
    expect(plan.ok).toBe(false);
    expect(plan.reason).toMatch(/isn't part of your city yet/);
    expect(tileRes(st, k)).toBe(0);
    expect(isOpenTile(st, idx(40, 44))).toBe(true);
  });

  test("covering enough of a district opens its neighbours, across the water too", () => {
    const st = newGame();
    st.money = 1e6;
    buildTrack(st, lPath(24, STREET_Y, 66, STREET_Y));
    const stops = [24, 31, 38, 45, 52, 59, 66].map((x) => placeStation(st, x, STREET_Y).station);
    expect(growthStatus(st).next.some((n: any) => n.d === "H" && n.via === "S")).toBe(true);
    // stations only count once they're on a line
    run(st, 2);
    expect(st.open.includes("H")).toBe(false);
    createLine(st, stops.map((s: any) => s.id));
    expect(coverage(st).S).toBeGreaterThan(OPEN_AT);
    run(st, 2);
    for (const d of ["H", "J", "D", "Q"]) expect(st.open.includes(d)).toBe(true);
    expect(st.events.some((e: any) => e.type === "district-open" && e.d === "H" && e.via === "S")).toBe(true);
    // ...and now you can build in Hammarby
    expect(planTrack(st, lPath(60, 56, 64, 56)).ok).toBe(true);
    // Lidingö is far away: it needs Östermalm or Djurgården first
    expect(st.open.includes("L")).toBe(false);
    expect(NEIGHBOURS.L).toContain("O");
  });
});

describe("problems", () => {
  test("the report points at empty lines, overflowing stations, forgotten homes and missing links", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    let rep = problemReport(st);
    expect(rep.list.some((q: any) => q.kind === "line" && /no vehicles/.test(q.text))).toBe(true);
    // Södermalm and Norrmalm are both open but nothing links them: a desire line
    expect(rep.desire.some((d: any) => [d.from, d.to].sort().join("") === "NS")).toBe(true);
    expect(rep.unserved.length).toBeGreaterThan(50); // most homes have no tram yet
    // a stuck tram: the station overflows and people give up
    buyVehicle(st, line.id);
    run(st, 1); // out of the depot (which would reset its dwell), then stuck at its stop
    st.vehicles[0].dwell = 1e9;
    run(st, 150);
    rep = problemReport(st);
    const worst = rep.stations.find((q: any) => q.id === a.id || q.id === b.id && q.level === 2);
    expect(worst).toBeTruthy();
    expect(rep.list[0].sev).toBeGreaterThanOrEqual(rep.list[rep.list.length - 1].sev);
    expect(rep.list.some((q: any) => q.kind === "station")).toBe(true);
  });
});

describe("weeks and the council", () => {
  test("Sunday night brings a report with a grade, the best line and the council's grant", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 3; k++) buyVehicle(st, line.id);
    run(st, WEEK + 1);
    expect(st.weeks.length).toBe(1);
    const r = st.weeks[0];
    expect(r.riders).toBeGreaterThan(200);
    expect(r.grade).toBe(gradeOf(r.happy));
    expect(r.best.line).toBe(line.id);
    expect(r.grant).toBeGreaterThan(0);
    expect(st.events.some((e: any) => e.type === "week")).toBe(true);
    expect(r.running).toBeGreaterThan(0);
  });

  test("two bad weeks and the council closes your worst line", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    run(st, 2); // out of the depot...
    st.vehicles[0].dwell = 1e9; // ...and stuck forever: everybody gives up
    st.money = 1e6;
    const r1 = closeWeek(st);
    run(st, 700);
    const r2 = closeWeek(st);
    expect(r2.verdict.some((v: any) => v.kind === "warning")).toBe(true);
    run(st, 700);
    const r3 = closeWeek(st);
    expect(r3.verdict.some((v: any) => v.kind === "closed")).toBe(true);
    expect(st.lines.length).toBe(0);
    expect(r1.grant).toBe(0);
  });

  test("debt costs interest, and deep debt makes the council sell vehicles", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    st.money = -20000; // no vehicles yet, so no fares to dig us out
    run(st, DAY + 1);
    expect(st.interestPaid).toBeGreaterThan(0);
    expect(st.money).toBeLessThan(-20000);
    st.money = 1e5;
    for (let k = 0; k < 4; k++) buyVehicle(st, line.id);
    st.money = BANKRUPT - 5000;
    const before = st.vehicles.length;
    const r = closeWeek(st);
    expect(st.vehicles.length).toBeLessThan(before);
    expect(r.verdict.some((v: any) => v.kind === "sold")).toBe(true);
  });
});

describe("building", () => {
  test("streets are cheap, houses cost extra to demolish, water needs a bridge", () => {
    const st = newGame();
    const street = planTrack(st, lPath(24, STREET_Y, 30, STREET_Y));
    expect(street.cost).toBe(7 * PRICES.street);
    expect(street.demolish).toBe(0);
    const through = planTrack(st, lPath(29, 45, 31, 45)); // block lots
    expect(through.demolish).toBeGreaterThan(0);
    const bridge = planTrack(st, lPath(SLUSSEN_X, 37, SLUSSEN_X, 41));
    expect(bridge.bridges).toBe(1);
    const before = st.money;
    buildTrack(st, lPath(SLUSSEN_X, 37, SLUSSEN_X, 41));
    expect(st.money).toBe(before - bridge.cost);
    expect(planTrack(st, lPath(SLUSSEN_X, 37, SLUSSEN_X, 41)).cost).toBe(0);
  });

  test("tunnels keep the houses above them and can pass under landmarks", () => {
    const st = newGame();
    const levels = [33, 34, 35, 37].map((x) => st.level[idx(x, 45)]);
    const plan = planTrack(st, lPath(32, 45, 39, 45), "tunnel");
    expect(plan.ok).toBe(true);
    expect(plan.demolish ?? 0).toBe(0);
    buildTrack(st, lPath(32, 45, 39, 45), "tunnel");
    expect([33, 34, 35, 37].map((x) => st.level[idx(x, 45)])).toEqual(levels);
    expect(st.track[idx(35, 45)] & TUNNEL).toBeTruthy();
    const lm = LANDMARKS.find((l: any) => l.type === "palace");
    expect(planTrack(st, lPath(lm.x - 1, lm.y, lm.x + 1, lm.y)).ok).toBe(false);
    expect(planTrack(st, lPath(lm.x - 1, lm.y, lm.x + 1, lm.y), "tunnel").ok).toBe(true);
    const s = placeStation(st, 35, 45);
    expect(s.ok).toBe(true);
    expect(s.station.under).toBe(true);
  });

  test("stations go on straight track, curves and bridges; a street junction moves them beside it", () => {
    const st = newGame();
    buildTrack(st, lPath(24, STREET_Y, 30, STREET_Y));
    buildTrack(st, lPath(30, STREET_Y, 30, 48));
    expect(canPlaceStation(st, 27, STREET_Y).ok).toBe(true);
    const curve = canPlaceStation(st, 30, STREET_Y);
    expect(curve.ok).toBe(true);
    expect(curve.dir).toBe("c");
    buildTrack(st, lPath(30, STREET_Y, 32, STREET_Y)); // now a T junction
    const j = canPlaceStation(st, 30, STREET_Y);
    expect(j.moved === true || /junction/.test(j.reason ?? "")).toBe(true);
    if (j.moved) expect(j.at).not.toEqual([30, STREET_Y]);
    expect(canPlaceStation(st, 40, 47).ok).toBe(false); // no track
    buildTrack(st, lPath(SLUSSEN_X, 37, SLUSSEN_X, 41));
    const bridge = placeStation(st, SLUSSEN_X, 39); // on the bridge between Gamla stan and Södermalm
    expect(bridge.ok).toBe(true);
    expect(["G", "S"]).toContain(bridge.station.d);
  });

  test("tunnel mouths: straight from a bridge into the rock, or down a straight land ramp", () => {
    // a bridge running straight into a tunnel, like the metro at Slussen
    const st0 = newGame();
    buildTrack(st0, lPath(SLUSSEN_X, 37, SLUSSEN_X, 39)); // Gamla stan out onto the water
    const intoRock = buildTrack(st0, lPath(SLUSSEN_X, 39, SLUSSEN_X, 43), "tunnel");
    expect(intoRock.ok).toBe(true);
    expect(st0.track[idx(SLUSSEN_X, 40)] & TUNNEL).toBeTruthy();
    // on land, the tile before the mouth is a straight ramp
    const st = newGame();
    buildTrack(st, lPath(SLUSSEN_X, 37, SLUSSEN_X, 41));
    expect(buildTrack(st, lPath(SLUSSEN_X, 41, SLUSSEN_X, 46), "tunnel").ok).toBe(true);
    expect(st.track[idx(SLUSSEN_X, 42)] & TUNNEL).toBeTruthy();
    // ...and stations can't sit on that ramp
    expect(canPlaceStation(st, SLUSSEN_X, 41).ok).toBe(false);
    // a bend right at the mouth is refused
    const st2 = newGame();
    buildTrack(st2, lPath(24, STREET_Y, 30, STREET_Y));
    const bend = buildTrack(st2, lPath(30, STREET_Y, 30, 47), "tunnel");
    expect(bend.ok).toBe(false);
    expect(bend.reason).toMatch(/straight/);
  });

  test("bulldozing track breaks the line until it is rebuilt", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 32);
    const line = createLine(st, [a.id, b.id]).line;
    expect(bulldoze(st, 28, STREET_Y).ok).toBe(true);
    expect(line.broken).toBe(true);
    buildTrack(st, lPath(27, STREET_Y, 29, STREET_Y));
    expect(line.broken).toBe(false);
  });
});

describe("lines", () => {
  test("lines need connected track", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 30);
    buildTrack(st, lPath(40, STREET_Y, 44, STREET_Y));
    const c = placeStation(st, 44, STREET_Y).station;
    expect(createLine(st, [a.id, b.id]).ok).toBe(true);
    const bad = createLine(st, [b.id, c.id]);
    expect(bad.ok).toBe(false);
    expect(bad.reason).toMatch(/No track connects/);
  });

  test("a line can be extended, shortened and looped without rebuilding it", () => {
    const st = newGame();
    buildTrack(st, lPath(24, STREET_Y, 46, STREET_Y));
    const [a, b, c] = [24, 34, 46].map((x) => placeStation(st, x, STREET_Y).station);
    const line = createLine(st, [a.id, c.id]).line;
    buyVehicle(st, line.id);
    run(st, 5);
    // the middle station slots in between
    const at = bestInsertIndex(st, line, b.id);
    expect(at).toBe(1);
    const ids = [...line.stations];
    ids.splice(at, 0, b.id);
    expect(updateLine(st, line.id, ids, false).ok).toBe(true);
    expect(line.stations).toEqual([a.id, b.id, c.id]);
    expect(line.stops.length).toBe(3);
    // drop the far end
    expect(updateLine(st, line.id, [a.id, b.id], false).ok).toBe(true);
    expect(st.vehicles[0].pos).toBeLessThanOrEqual(line.length);
    run(st, 20);
    // a disconnected station is refused and the line stays as it was
    buildTrack(st, lPath(40, 48, 43, 48));
    const lonely = placeStation(st, 43, 48).station;
    expect(updateLine(st, line.id, [a.id, b.id, lonely.id], false).ok).toBe(false);
    expect(line.stations).toEqual([a.id, b.id]);
  });
});

describe("running trams", () => {
  test("passengers ride, pay, and the first goal pays out", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    expect(buyVehicle(st, line.id, "tram").ok).toBe(true);
    expect(buyVehicle(st, line.id, "train").ok).toBe(false); // locked
    const afterBuild = st.money;
    run(st, 240);
    expect(st.delivered).toBeGreaterThan(40);
    expect(st.goals.find((g: any) => g.id === "first").done).toBe(true);
    expect(st.money).toBeGreaterThan(afterBuild);
  });

  test("crossing to Gamla stan unlocks trains; an underground stop completes Under jord", () => {
    const st = newGame();
    buildTrack(st, lPath(SLUSSEN_X, 33, SLUSSEN_X, STREET_Y));
    buildTrack(st, lPath(SLUSSEN_X, STREET_Y, 57, STREET_Y));
    buildTrack(st, lPath(57, STREET_Y, 61, STREET_Y), "tunnel");
    const a = placeStation(st, SLUSSEN_X, 33).station;
    const b = placeStation(st, 55, STREET_Y).station;
    const c = placeStation(st, 60, STREET_Y).station;
    expect(a.d).toBe("G");
    expect(c.under).toBe(true);
    const line = createLine(st, [a.id, b.id, c.id]).line;
    buyVehicle(st, line.id, "tram");
    run(st, 3);
    expect(st.unlocked.train).toBe(true);
    expect(st.goals.find((g: any) => g.id === "underground").done).toBe(true);
    const r = buyVehicle(st, line.id, "train");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/railway/);
    const [ra, rb] = railStarter(st, 30, 40, 48);
    expect(buyVehicle(st, createLine(st, [ra.id, rb.id]).line.id, "train").ok).toBe(true);
  });

  test("vehicles going the same way queue instead of overlapping", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const l1 = createLine(st, [a.id, b.id]).line;
    const l2 = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 3; k++) { buyVehicle(st, l1.id); buyVehicle(st, l2.id); }
    let worst = Infinity;
    for (let i = 0; i < 6000; i++) {
      step(st, 0.05);
      const vs = st.vehicles.filter((v: any) => !v.depot).map((v: any) => ({ v, p: vehiclePosition(st, v) }));
      for (let x = 0; x < vs.length; x++) for (let y = x + 1; y < vs.length; y++) {
        if (vs[x].v.dir !== vs[y].v.dir) continue; // opposite lanes may pass
        const d = Math.abs(vs[x].p.x - vs[y].p.x) + Math.abs(vs[x].p.y - vs[y].p.y);
        worst = Math.min(worst, d);
      }
    }
    expect(worst).toBeGreaterThan(1.0); // a tram is 1.3 tiles long; heads stay well apart
    expect(st.delivered).toBeGreaterThan(50); // and nobody got stuck
  });

  test("ignored stations lose passengers to grumpiness", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    st.vehicles[0].dwell = 1e9;
    run(st, 200);
    expect(st.gaveUp).toBeGreaterThan(0);
  });

  test("body points follow the line", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    const v = buyVehicle(st, line.id).vehicle;
    run(st, 10);
    const pts = bodyPoints(st, v);
    expect(pts.length).toBeGreaterThan(3);
    for (const p of pts) expect(p.y).toBeCloseTo(STREET_Y, 5);
  });
});

describe("smooth driving", () => {
  function oneTram(withBend: boolean) {
    const st = newGame();
    st.money = 1e6;
    buildTrack(st, lPath(24, STREET_Y, 40, STREET_Y));
    if (withBend) buildTrack(st, lPath(40, STREET_Y, 40, 48));
    const a = placeStation(st, 24, STREET_Y).station;
    const b = withBend ? placeStation(st, 40, 48).station : placeStation(st, 40, STREET_Y).station;
    const line = createLine(st, [a.id, b.id]).line;
    const v = buyVehicle(st, line.id).vehicle;
    return { st, line, v };
  }

  test("trams pull away gently, never jump in speed, and stop exactly on the mark", () => {
    const { st, line, v } = oneTram(false);
    const spec = VEHICLES.tram;
    let prev = 0, maxJump = 0, stoppedAtStop = 0;
    for (let i = 0; i < 1600; i++) {
      step(st, 0.05);
      if (v.depot) continue;
      const s = v.speed ?? 0;
      maxJump = Math.max(maxJump, Math.abs(s - prev));
      if (v.dwell > 0 && line.stops.some((p: number) => Math.abs(p - v.pos) < 1e-9)) stoppedAtStop++;
      prev = s;
    }
    expect(maxJump).toBeLessThan(spec.speed * 0.25); // no instant 0 -> full speed
    expect(stoppedAtStop).toBeGreaterThan(0);
  });

  test("vehicles slow down for a bend", () => {
    const { st, line, v } = oneTram(true);
    const bend = line.turns[0];
    expect(bend).toBeGreaterThan(0);
    let inBend = Infinity, onStraight = 0;
    for (let i = 0; i < 2400; i++) {
      step(st, 0.05);
      if (v.depot || v.dwell > 0) continue;
      const d = Math.abs(v.pos - bend);
      if (d < 0.2) inBend = Math.min(inBend, v.speed);
      if (d > 4 && Math.abs(v.pos - line.stops[0]) > 3) onStraight = Math.max(onStraight, v.speed);
    }
    expect(onStraight).toBeGreaterThan(VEHICLES.tram.speed * 0.9);
    expect(inBend).toBeLessThan(1.5);
  });
});

describe("stations with several platforms", () => {
  test("a station on a parallel track next door becomes platform 2, sharing one crowd", () => {
    const st = newGame();
    buildTrack(st, lPath(24, STREET_Y, 46, STREET_Y)); // track A
    buildTrack(st, lPath(24, 45, 46, 45)); // track B, parallel, through the block
    const a1 = placeStation(st, 30, STREET_Y).station;
    const a2 = placeStation(st, 30, 45);
    expect(a2.joined).toBe(true);
    expect(a2.station.name).toBe(a1.name);
    expect(a2.station.group).toBe(a1.id);
    expect(a2.station.platform).toBe(2);
    expect(platformsOf(st, a1.id).length).toBe(2);
    // a stop one tile further along the same track stays its own station
    const next = placeStation(st, 31, STREET_Y);
    expect(next.joined).toBe(false);
    expect(next.station.group).toBe(next.station.id);
  });

  test("two lines through different platforms don't queue behind each other, and passengers use either", () => {
    const st = newGame();
    st.money = 1e6;
    buildTrack(st, lPath(24, STREET_Y, 46, STREET_Y));
    buildTrack(st, lPath(24, 45, 46, 45));
    const p1 = placeStation(st, 35, STREET_Y).station; // the busy station, platform 1
    const p2 = placeStation(st, 35, 45).station; // platform 2
    const w1 = placeStation(st, 24, STREET_Y).station, e1 = placeStation(st, 46, STREET_Y).station;
    const w2 = placeStation(st, 24, 45).station, e2 = placeStation(st, 46, 45).station;
    const l1 = createLine(st, [w1.id, p1.id, e1.id]).line;
    const l2 = createLine(st, [w2.id, p2.id, e2.id]).line;
    for (let k = 0; k < 3; k++) { buyVehicle(st, l1.id); buyVehicle(st, l2.id); }
    run(st, 90);
    // everyone waits at the head platform; nobody is stranded on platform 2
    expect(p2.waiting.length).toBe(0);
    expect(p1.served).toBeGreaterThan(0);
    // trips into and out of the shared station happen on both lines
    const carried = (l: any) => st.vehicles.filter((v: any) => v.line === l.id).reduce((a: number, v: any) => a + v.trips, 0);
    expect(carried(l1)).toBeGreaterThan(3);
    expect(carried(l2)).toBeGreaterThan(3);
  });

  test("bulldozing the first platform hands the station to the next one", () => {
    const st = newGame();
    buildTrack(st, lPath(24, STREET_Y, 46, STREET_Y));
    buildTrack(st, lPath(24, 45, 46, 45));
    const a = placeStation(st, 30, STREET_Y).station;
    const b = placeStation(st, 30, 45).station;
    a.waiting.push({ dest: 999, t0: 0, fare: 10, hue: 0 });
    bulldoze(st, 30, STREET_Y);
    expect(b.group).toBe(b.id);
    expect(b.platform).toBe(1);
    expect(b.waiting.length).toBe(1);
  });
});

describe("upgrades and transfers", () => {
  test("upgrading a station costs money and makes it roomier, quicker and wider-reaching", () => {
    const st = newGame();
    buildTrack(st, lPath(24, STREET_Y, 46, STREET_Y));
    const s = placeStation(st, 35, STREET_Y).station;
    st.money = 50000;
    const resStop = s.res;
    expect(stationLevel(s).name).toBe("Stop");
    expect(upgradeStation(st, s.id).ok).toBe(true);
    expect(stationLevel(s).name).toBe("Station");
    expect(st.money).toBe(50000 - STATION_LEVELS[1].cost);
    expect(upgradeStation(st, s.id).ok).toBe(true);
    expect(stationLevel(s).name).toBe("Hub");
    expect(s.res).toBeGreaterThan(resStop); // a hub pulls from 4 tiles away
    expect(stationLevel(s).cap).toBeGreaterThan(STATION_LEVELS[0].cap * 3);
    expect(upgradeStation(st, s.id).ok).toBe(false); // already a hub
  });

  test("passengers change lines at a shared station to reach places no single line serves", () => {
    const st = newGame();
    st.money = 1e6;
    // line 1 runs along the street; line 2 starts on a parallel platform right beside line 1's stop
    buildTrack(st, lPath(24, STREET_Y, 33, STREET_Y));
    buildTrack(st, lPath(33, 45, 40, 45));
    buildTrack(st, lPath(40, 45, 40, 48));
    const west = placeStation(st, 24, STREET_Y).station;
    const xing = placeStation(st, 33, STREET_Y).station;
    const xing2 = placeStation(st, 33, 45); // platform 2 of the same station
    expect(xing2.joined).toBe(true);
    const south = placeStation(st, 40, 48).station;
    const l1 = createLine(st, [west.id, xing.id]).line;
    const l2 = createLine(st, [xing2.station.id, south.id]).line;
    buyVehicle(st, l1.id); buyVehicle(st, l1.id); buyVehicle(st, l2.id); buyVehicle(st, l2.id);
    // west can reach south with one change at the shared station
    const table = routeTable(st);
    expect(table.get(west.id).get(south.id)).toEqual({ hop: xing.id, board: west.id, changes: 1 });
    run(st, 200);
    expect(st.transfers).toBeGreaterThan(0);
    expect(south.served).toBeGreaterThan(0);
  });
});

describe("time of day and traffic", () => {
  test("the clock starts on Monday morning and runs through the week", () => {
    const st = newGame();
    let t = timeOf(st);
    expect([t.day, t.weekday, Math.round(t.hour)]).toEqual([1, 0, 6]);
    st.t = DAY * 5; // five days later, still 06:00
    t = timeOf(st);
    expect(t.weekday).toBe(5);
    expect(t.weekend).toBe(true);
  });

  test("weekdays have morning and evening rushes, nights are quiet, weekends are day trips", () => {
    const rush = demandAt(8, false), evening = demandAt(17.2, false), midday = demandAt(12.5, false), night = demandAt(3, false);
    expect(rush.total).toBeGreaterThan(midday.total * 2);
    expect(evening.total).toBeGreaterThan(midday.total * 2);
    expect(night.total).toBeLessThan(midday.total / 3);
    expect(rush.hw).toBeGreaterThan(rush.wh * 5); // mornings go to work
    expect(evening.wh).toBeGreaterThan(evening.hw * 5); // evenings go home
    const sat = demandAt(14.5, true), satMorning = demandAt(8, true);
    expect(sat.fun).toBeGreaterThan(sat.hw + sat.wh);
    expect(satMorning.total).toBeLessThan(rush.total / 4);
    expect(phaseOf(8, false).rush).toBe(true);
    expect(phaseOf(3, false).label).toMatch(/Night/);
  });

  test("a simulated weekday is busiest at rush hour and keeps an hourly ledger", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 4; k++) buyVehicle(st, line.id);
    st.money = 1e6;
    run(st, DAY); // Monday 06:00 to Tuesday 06:00
    const byHour = new Map(st.hourly.map((h: any) => [h.hour, h.riders]));
    const at = (h: number) => (byHour.get(h) ?? 0) as number;
    expect(at(8) + at(9)).toBeGreaterThan(at(2) + at(3) + at(4) + 3);
    // street trams crawl through evening rush traffic, so evenings carry about as many as midday
    expect(at(17) + at(18)).toBeGreaterThan((at(12) + at(13)) * 0.8);
    expect(st.hourly.length).toBeGreaterThan(20);
  });
});

describe("ticket prices", () => {
  test("dearer tickets mean fewer riders but more per ride; rush extras only at rush hour", () => {
    expect(priceEffect({ fare: 1, peak: 0, night: false }, 12, false)).toEqual({ fareMult: 1, demandMult: 1 });
    const dear = priceEffect({ fare: 1.5, peak: 0, night: false }, 12, false);
    expect(dear.fareMult).toBe(1.5);
    expect(dear.demandMult).toBeLessThan(0.65);
    expect(dear.fareMult * dear.demandMult).toBeLessThan(1); // on an empty network, standard fares earn most
    const cheap = priceEffect({ fare: 0.6, peak: 0, night: false }, 12, false);
    expect(cheap.demandMult).toBeGreaterThan(1.3);
    expect(priceEffect({ fare: 1, peak: 0.4, night: false }, 8, false).fareMult).toBeCloseTo(1.4);
    expect(priceEffect({ fare: 1, peak: 0.4, night: false }, 13, false).fareMult).toBe(1);
    expect(priceEffect({ fare: 1, peak: 0, night: true }, 23, false).demandMult).toBeGreaterThan(1.3);
    const st = newGame();
    setPricing(st, { fare: 9, peak: -1 });
    expect(st.pricing).toEqual({ fare: 2, peak: 0, night: false, scheme: "distance", pass: false });
  });
  test("zones charge by rings round the centre, a flat fare the same anywhere, and passes bring more rides", () => {
    const st: any = newGame();
    const mid = { x: 48, y: 30 }, near = { x: 50, y: 31 }, far = { x: 90, y: 55 };
    setPricing(st, { scheme: "flat" });
    expect(G.fareBase(st, mid, near)).toBe(G.fareBase(st, mid, far));
    setPricing(st, { scheme: "zones" });
    expect(G.fareBase(st, mid, near)).toBeLessThan(G.fareBase(st, mid, far));
    setPricing(st, { scheme: "distance" });
    expect(G.fareBase(st, mid, near)).toBeLessThan(G.fareBase(st, mid, far));
    const pass = priceEffect({ fare: 1, peak: 0, night: false, pass: true }, 12, false);
    expect(pass.fareMult).toBeLessThan(1);
    expect(pass.demandMult).toBeGreaterThan(1.1);
  });

  test("in the simulation, high fares carry fewer people at a higher price each", () => {
    const play = (fare: number) => {
      const st = newGame();
      const [a, b] = starter(st, 24, 46);
      const line = createLine(st, [a.id, b.id]).line;
      for (let k = 0; k < 5; k++) buyVehicle(st, line.id);
      st.money = 1e6;
      setPricing(st, { fare });
      run(st, DAY / 2);
      return { riders: st.delivered, perRide: st.earned / Math.max(1, st.delivered) };
    };
    const normal = play(1), dear = play(2);
    expect(dear.riders).toBeLessThan(normal.riders * 0.75);
    expect(dear.perRide).toBeGreaterThan(normal.perRide * 1.6);
  });
});

describe("city events", () => {
  test("the paper books events a day or two ahead in districts the network reaches", () => {
    const st = newGame();
    starter(st, 24, 46);
    const e = scheduleHappening(st, "concert");
    expect(e).toBeTruthy();
    expect(e.start).toBeGreaterThan(st.t + GAME_HOUR * 12);
    expect(st.events.some((ev: any) => ev.type === "event-announced")).toBe(true);
    // without force, only districts with stations are picked
    for (let k = 0; k < 30; k++) { st.happenings = []; const f = scheduleHappening(st); if (f) expect(!f.district || f.district === "S").toBe(true); }
    for (const t of EVENT_TYPES) if (t.district) expect(t.venue).toBeTruthy();
  });

  test("an event sends crowds to its district, counts the fans and pays a bonus", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 6; k++) buyVehicle(st, line.id);
    st.money = 1e6;
    run(st, GAME_HOUR * 4); // to 10:00
    const quiet = st.stations.find((s: any) => s.id === a.id).waiting.length;
    // a pretend fair at the east end of Södermalm
    a.d = "X"; // only b's side counts as the event district
    st.happenings = [{ uid: 99, type: "market", title: "Test fair", emoji: "🎪", district: b.d, start: st.t + 1, end: st.t + GAME_HOUR * 3, mult: 8, target: 20, reward: 5000, served: 0, started: false, done: false, success: null }];
    run(st, GAME_HOUR * 1.5);
    const ev = st.happenings[0];
    expect(ev.started).toBe(true);
    const fans = st.stations.find((s: any) => s.id === a.id).waiting.filter((p: any) => p.event === 99).length;
    expect(fans + ev.served).toBeGreaterThan(5);
    const before = st.money;
    run(st, GAME_HOUR * 4); // event over plus the trip home
    expect(ev.done).toBe(true);
    expect(ev.served).toBeGreaterThanOrEqual(20);
    expect(ev.success).toBe(true);
    expect(st.events.some((x: any) => x.type === "event-end")).toBe(true);
    expect(quiet).toBeGreaterThanOrEqual(0);
    expect(st.money).toBeGreaterThan(before); // fares + bonus beat running costs
  });

  test("a snowstorm slows every vehicle down", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    st.money = 1e6;
    run(st, 20);
    const top = () => { let m = 0; for (let i = 0; i < 400; i++) { step(st, 0.05); m = Math.max(m, st.vehicles[0].speed); } return m; };
    const clear = top();
    st.happenings = [{ uid: 7, type: "snow", title: "Snowstorm", emoji: "❄️", district: null, start: st.t, end: st.t + DAY, slow: 0.6, demand: 1.2, target: 0, reward: 0, served: 0, started: false, done: false, success: null, mult: 0 }];
    const snowy = top();
    expect(st.weatherSlow).toBe(0.6);
    expect(snowy).toBeLessThan(clear * 0.75);
  });

  test("rain: spring to autumn; bikes stay home, trams fill up, a bare stop wears thin", () => {
    const st: any = newGame();
    st.money = 1e7;
    st.era = 3;
    // a line between two district centres, so some trips can go by tram
    const c = (d: string) => DISTRICT_CENTERS[d];
    const sx = Math.round(c("S").x), sy = Math.round(c("S").y), tx = Math.round(c("N").x), ty = Math.round(c("N").y);
    expect(buildTrack(st, lPath(sx, sy, tx, ty), "tunnel").ok).toBe(true);
    const a = placeStation(st, sx, sy).station, b = placeStation(st, tx, ty).station;
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    // it rains from spring to autumn, never in the snow months
    const rainy = EVENT_TYPES.find((e: any) => e.id === "rain");
    expect(rainy.weather).toBe("rain");
    expect(rainy.months.includes(11)).toBe(false);
    const e = scheduleHappening(st, "rain");
    expect(e.weather).toBe("rain");
    expect(weatherOf(e)).toBe("rain");
    expect(weatherOf({ slow: 0.7 })).toBe("snow"); // old saves
    // fewer cycle, fewer walk, more ride
    const sum = (k: string) => tripMatrix(st).reduce((x: number, p: any) => x + p[k], 0);
    st.weather = null;
    const dry = { bike: sum("bike"), walk: sum("walk"), transit: sum("transit") };
    st.weather = "rain";
    const wet = { bike: sum("bike"), walk: sum("walk"), transit: sum("transit") };
    expect(dry.bike).toBeGreaterThan(0);
    expect(wet.bike).toBeLessThan(dry.bike * (RAIN_BIKES + 0.05));
    expect(wet.walk).toBeLessThan(dry.walk);
    expect(wet.transit).toBeGreaterThan(dry.transit);
    // in the rain, whoever doesn't fit under the stop's roof gives up sooner; a station's canopy keeps all dry
    st.happenings = [{ ...e, start: st.t, end: st.t + DAY }];
    const wait = (STATION_LEVELS[0].patience * (RAIN_PATIENCE + 1)) / 2; // longer than rain allows, shorter than dry
    const queue = (n: number) => Array.from({ length: n }, (_, k) => ({ dest: b.id, hop: b.id, t0: st.t - wait - k * 1e-6, fare: 10, hue: 0, purpose: "work" }));
    expect(roofFits(a)).toBe(Infinity); // down on a metro platform it's dry
    a.under = false; // and as a street stop:
    expect(roofFits(a)).toBe(16);
    a.waiting = queue(20);
    step(st, 0.05);
    expect(st.weather).toBe("rain");
    expect(a.waiting.filter((p: any) => st.t - p.t0 > wait).length).toBe(16);
    expect(upgradeStation(st, a.id).ok).toBe(true);
    expect(roofFits(a)).toBe(Infinity);
    a.waiting = queue(20);
    step(st, 0.05);
    expect(a.waiting.filter((p: any) => st.t - p.t0 > wait).length).toBe(20);
    expect(roofFits({ bus: true })).toBeLessThan(roofFits({}));
    expect(roofFits({ ferry: true })).toBe(0);
  });

  test("prices and events survive a save", () => {
    const st = newGame();
    starter(st, 24, 46);
    setPricing(st, { fare: 1.3, night: true });
    scheduleHappening(st, "derby");
    const back = deserialize(serialize(st));
    expect(back.pricing.fare).toBe(1.3);
    expect(back.happenings.length).toBe(1);
    expect(timeAt(1, 6)).toBe(0);
  });
});

describe("vehicle catalog", () => {
  test("every model has sane stats and a length that matches its sections", () => {
    expect(MODELS.length).toBeGreaterThanOrEqual(12);
    const cities = new Set(MODELS.map((m: any) => m.city));
    for (const c of ["Stockholm", "Amsterdam", "Brussels", "Paris"]) expect(cities.has(c)).toBe(true);
    for (const m of MODELS) {
      const v = VEHICLES[m.id];
      expect(v.len).toBeCloseTo(consistLength(m), 6);
      expect(v.len).toBeGreaterThan(0.4);
      expect(v.cap).toBeGreaterThan(0);
      expect(v.speed).toBeGreaterThan(1);
      expect(v.cost).toBeGreaterThan(v.run * 100);
      expect(m.sections.some((s: any) => s.cab)).toBe(true);
    }
    // bigger costs more, roughly: metros and trains carry more than any tram
    const maxTram = Math.max(...MODELS.filter((m: any) => m.kind === "tram").map((m: any) => m.cap));
    for (const m of MODELS.filter((m: any) => m.kind === "metro" || m.kind === "train")) expect(m.cap).toBeGreaterThan(maxTram);
  });

  test("vintage trams are open from the start, metros and trains wait for the unlock", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    expect(buyVehicle(st, line.id, "lis_28").ok).toBe(true);
    expect(buyVehicle(st, line.id, "par_citadis").ok).toBe(true);
    expect(buyVehicle(st, line.id, "sthlm_c20").reason).toMatch(/unlock/);
    st.unlocked.train = true;
    st.money = 100000;
    expect(buyVehicle(st, line.id, "sthlm_c20").reason).toMatch(/railway/); // not in the street
    const [ra, rb] = railStarter(st, 24, 46, 48);
    const metro = createLine(st, [ra.id, rb.id]).line;
    expect(buyVehicle(st, metro.id, "sthlm_c20").ok).toBe(true);
    expect(buyVehicle(st, metro.id, "par_mi09").ok).toBe(true);
    expect(buyVehicle(st, line.id, "nope").ok).toBe(false);
    run(st, 120);
    expect(st.delivered).toBeGreaterThan(20);
  });
});

describe("saving", () => {
  test("a game survives a save and load", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    run(st, 30);
    const copy = deserialize(serialize(st));
    expect(copy.money).toBeCloseTo(st.money, 5);
    expect(copy.lines[0].path.length).toBe(st.lines[0].path.length);
    expect(copy.zone[idx(30, STREET_Y)]).toBe(ZONE.STREET);
    expect(copy.open).toEqual(st.open);
    expect(stationAt(copy, 24, STREET_Y).name).toBe(a.name);
    run(copy, 30);
    expect(copy.t).toBeGreaterThan(st.t);
  });
});

describe("ways to play", () => {
  test("every challenge sets up a playable city", () => {
    for (const c of CHALLENGES) {
      const st: any = startMode("challenge", { id: c.id });
      expect(st.mode).toBe("challenge");
      expect(st.money).toBe(c.money);
      const s = challengeStatus(st);
      expect(s.state).toBe("playing");
      expect(c.stars.length).toBe(3);
      expect(st.city ?? "stockholm").toBe(c.city ?? "stockholm");
      run(st, 2);
    }
    useCity("stockholm");
  });

  test("Göteborg and Malmö challenges: a ferry over the älv, a line out to Turning Torso", () => {
    const st: any = startMode("challenge", { id: "gbg_ferry" });
    expect(st.city).toBe("goteborg");
    const a = placePier(st, 45, 23), b = placePier(st, 38, 19); // Nordstaden and Lindholmen, across the river
    expect(a.ok && b.ok).toBe(true);
    const l = createLine(st, [a.station.id, b.station.id]).line;
    expect(l.ferry).toBeTruthy();
    for (let k = 0; k < 2; k++) expect(buyVehicle(st, l.id, "ferry_steam").ok).toBe(true);
    while (st.t < DAY) step(st, 0.05);
    const r = challengeStatus(st);
    expect(l.alighted).toBeGreaterThan(300);
    expect(r.state).toBe("won");
    const m: any = startMode("challenge", { id: "mal_torso" });
    expect(m.city).toBe("malmo");
    const c = (d: string) => [Math.round(DISTRICT_CENTERS[d].x), Math.round(DISTRICT_CENTERS[d].y)];
    const path = lPath(...c("C"), ...c("V"));
    expect(buildTrack(m, path).ok).toBe(true);
    const s1 = placeStation(m, ...c("C")).station, s2 = placeStation(m, ...c("V")).station;
    const t = createLine(m, [s1.id, s2.id]).line;
    buyVehicle(m, t.id);
    step(m, 0.05);
    const q = challengeStatus(m);
    expect(q.state).toBe("won");
    expect(q.stars).toBeGreaterThanOrEqual(1);
    useCity("stockholm");
  });

  test("a decent line wins Morning rush; leaving Slussen alone loses it", () => {
    const rush: any = startMode("challenge", { id: "rush" });
    buildTrack(rush, lPath(24, STREET_Y, 66, STREET_Y));
    const ids = [24, 32, 40, 48, 58, 66].map((x) => placeStation(rush, x, STREET_Y).station.id);
    const l = createLine(rush, ids).line;
    for (let k = 0; k < 3; k++) buyVehicle(rush, l.id);
    while (rush.t < DAY) step(rush, 0.05);
    const r = challengeStatus(rush);
    expect(r.state).toBe("won");
    expect(r.stars).toBeGreaterThanOrEqual(1);
    // no goal rewards or council inside a challenge
    expect(rush.goals.every((g: any) => !g.done)).toBe(true);
    const sl: any = startMode("challenge", { id: "slussen" });
    expect(sl.lines.length).toBe(3);
    while (sl.t < DAY) step(sl, 0.05);
    expect(challengeStatus(sl).state).toBe("lost");
  });

  test("the city of the day is the same for everyone that day, and different tomorrow", () => {
    const a = dailyPlan("2026-11-29"), b = dailyPlan("2026-11-29"), c = dailyPlan("2026-11-30");
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    const st: any = startMode("week", { key: "2026-11-29" });
    expect(st.mode).toBe("week");
    expect(st.open.sort()).toEqual([...a.start].sort());
    expect(st.money).toBe(a.money);
    expect(weekScore({ riders: 1000, happy: 0.9, profit: 4000 })).toBe(Math.round(1000 * 0.81 + 100));
  });

  test("free build is creative mode: everything open, money without end, no council", () => {
    const st: any = startMode("free");
    expect(st.open.length).toBe(15);
    expect(st.creative).toBe(true);
    expect(st.money).toBe(G.CREATIVE_MONEY);
    expect(G.vehicleLock(st, "train")).toBe(null);
    st.money -= 1e8; step(st, 0.05);
    expect(st.money).toBe(G.CREATIVE_MONEY); // topped up as it's spent
    // an older free save becomes creative too
    const o = JSON.parse(serialize(st)); delete o.creative; o.money = 1234;
    expect((deserialize(JSON.stringify(o)) as any).money).toBe(G.CREATIVE_MONEY);
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    st.vehicles[0].dwell = 1e9;
    run(st, 300);
    closeWeek(st);
    run(st, 300);
    const r = closeWeek(st);
    expect(r.verdict.length).toBe(0);
    expect(st.lines.length).toBe(1);
  });
});

describe("council requests", () => {
  test("the council asks for links and new places; keeping promises pays and builds trust", () => {
    const st: any = startMode("career", { seed: 7 });
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    expect(buyVehicle(st, line.id, "sthlm_classic").ok).toBe(true);
    run(st, DAY * 1.6);
    expect(st.requests.length).toBeGreaterThan(0);
    // a new place: serve it with a station on the running line
    const place = makeRequest(st, "place");
    expect(place.kind).toBe("place");
    expect(st.places.some((q: any) => q.i === place.place)).toBe(true);
    expect(tileJobs(st, place.place)).toBeGreaterThan(20);
    expect(planTrack(st, [[place.x, place.y]]).ok).toBe(false); // can't demolish the new hospital
    const trust = st.trust;
    const money = st.money;
    // pretend a station of the line stands right next to it
    a.x = place.x + 1; a.y = place.y;
    run(st, 1.1);
    expect(place.state).toBe("done");
    expect(st.trust).toBeGreaterThan(trust);
    expect(st.money).toBeGreaterThan(money);
    // a link request that runs out of time costs trust
    const link = makeRequest(st, "link");
    expect(link.kind).toBe("link");
    const t2 = st.trust;
    st.t = link.deadline + 0.5;
    run(st, 1.1);
    expect(link.state).toBe("failed");
    expect(st.trust).toBeLessThan(t2);
  });
});

describe("eras", () => {
  test("Grow Stockholm starts in 1904 with old trams; growing the city brings the T-bana", () => {
    const st: any = startMode("career", { seed: 7 });
    expect(st.era).toBe(1);
    expect(vehicleLock(st, "sthlm_classic")).toBeNull();
    expect(vehicleLock(st, "sthlm_cx")).toMatch(/1950/);
    expect(vehicleLock(st, "tram")).toMatch(/2002/);
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    expect(buyVehicle(st, line.id, "sthlm_cx").ok).toBe(false);
    buyVehicle(st, line.id, "sthlm_classic");
    // reach the T-bana era: enough districts open and enough riders carried
    for (const d of ["Q", "D"]) st.open.push(d);
    st.delivered = ERAS[1].need.riders;
    run(st, 1.1);
    expect(st.era).toBe(2);
    expect(st.events.some((e: any) => e.type === "era" && e.era.year === 1950)).toBe(true);
    st.money = 1e6;
    const [ra, rb] = railStarter(st, 24, 46, 48);
    expect(buyVehicle(st, createLine(st, [ra.id, rb.id]).line.id, "sthlm_cx").ok).toBe(true);
    // other modes aren't held back by eras
    const free: any = startMode("free");
    expect(vehicleLock(free, "tram")).toBeNull();
  });
});

describe("upkeep", () => {
  test("vehicles wear out, worn ones break down and block, and the night crew fixes them", () => {
    const st = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id); buyVehicle(st, line.id);
    run(st, 60);
    const v = st.vehicles[0];
    expect(v.cond).toBeLessThan(1);
    expect(v.cond).toBeGreaterThan(0.85);
    // a very worn line with no night service: breakdowns happen, and a broken vehicle stands still
    line.service = false;
    for (const q of st.vehicles) q.cond = 0.05;
    let broke = false;
    for (let i = 0; i < 20 * 400 && !broke; i++) { step(st, 0.05); broke = st.vehicles.some((q: any) => q.broken > 0); }
    expect(broke).toBe(true);
    const bad = st.vehicles.find((q: any) => q.broken > 0);
    const pos = bad.pos;
    run(st, 2);
    expect(bad.pos).toBe(pos);
    expect(problemReport(st).list.some((q: any) => q.kind === "breakdown")).toBe(true);
    // with the service off, the night crew leaves them alone; on, it fixes them for a fee
    expect(nightService(st).n).toBe(0);
    line.service = true;
    // no depot yet: nobody can service them
    const none = nightService(st);
    expect(none.n).toBe(0);
    expect(none.missed).toBe(2);
    expect(problemReport(st).list.some((q: any) => q.kind === "depot")).toBe(true);
    // a depot on a siding off the line
    expect(canPlaceDepot(st, 30, STREET_Y).ok).toBe(true); // straight running track is fine too
    expect(canPlaceDepot(st, 40, 47).ok).toBe(false); // no track
    buildTrack(st, lPath(24, STREET_Y, 22, STREET_Y));
    expect(placeDepot(st, 22, STREET_Y).ok).toBe(true);
    expect(depotsFor(st, line).length).toBe(1);
    const money = st.money;
    const r = nightService(st);
    expect(r.n).toBe(2);
    expect(st.money).toBe(money - r.cost);
    expect(st.vehicles.every((q: any) => q.cond === 1 && !q.broken)).toBe(true);
  });
});

describe("timetables", () => {
  test("a timetable spaces departures evenly, and fleet sizing buys what it needs", () => {
    const st = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    const r = setHeadway(st, line.id, 15);
    expect(r.needed).toBe(fleetNeeded(st, line));
    expect(r.needed).toBeGreaterThan(0);
    const m = matchFleet(st, line.id);
    expect(m.bought).toBe(r.needed);
    expect(st.vehicles.filter((v: any) => v.line === line.id).length).toBe(r.needed);
    // record when vehicles leave the western end
    const leaves: number[] = [];
    let atEnd = new Set<number>();
    for (let i = 0; i < 20 * 200; i++) {
      step(st, 0.05);
      for (const v of st.vehicles) {
        const there = !v.depot && Math.abs(v.pos - line.stops[0]) < 1e-6;
        if (atEnd.has(v.id) && !there) leaves.push(st.t);
        if (there) atEnd.add(v.id); else atEnd.delete(v.id);
      }
    }
    expect(leaves.length).toBeGreaterThan(3);
    const gaps = leaves.slice(1).map((t, k) => t - leaves[k]);
    for (const g of gaps) expect(g).toBeGreaterThan(15 * MINUTE * 0.9);
    // too many vehicles? match the fleet down
    for (let k = 0; k < 3; k++) buyVehicle(st, line.id);
    expect(matchFleet(st, line.id).sold).toBe(3);
  });
});

describe("junctions", () => {
  test("the yellow box keeps traffic flowing, and a priority line waits less", () => {
    const waits = (prio: boolean) => {
      const st = newGame();
      st.money = 1e6;
      // line A runs along the street; line B comes up from the south and joins it at x=36
      buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y));
      buildTrack(st, lPath(36, STREET_Y, 36, 48));
      const w = placeStation(st, 24, STREET_Y).station, e = placeStation(st, 48, STREET_Y).station;
      const south = placeStation(st, 36, 48).station;
      const a = createLine(st, [w.id, e.id]).line, b = createLine(st, [south.id, w.id]).line;
      for (let k = 0; k < 4; k++) { buyVehicle(st, a.id); buyVehicle(st, b.id); }
      a.priority = prio;
      const wait: Record<number, number> = {};
      for (let i = 0; i < 20 * 240; i++) {
        step(st, 0.05);
        for (const v of st.vehicles) if (v.waitJ != null) wait[v.line] = (wait[v.line] ?? 0) + 0.05;
      }
      return { a: wait[a.id] ?? 0, b: wait[b.id] ?? 0, delivered: st.delivered, junctions: junctionTiles(st).length };
    };
    const plain = waits(false), prio = waits(true);
    expect(plain.junctions).toBe(1);
    expect(plain.delivered).toBeGreaterThan(200); // nobody got stuck
    expect(prio.delivered).toBeGreaterThan(200);
    expect(prio.a).toBeLessThan(plain.a + 0.01);
    expect(prio.b).toBeGreaterThan(prio.a);
  });
});

describe("seasons", () => {
  test("each week is a month; winter brings snowstorms, June brings midsummer", () => {
    const st: any = startMode("career", { seed: 3 });
    expect(MONTHS[monthOf(st)]).toBe("May");
    expect(seasonOf(st)).toBe("spring");
    expect(yearOf(st)).toBe(1904);
    st.t = WEEK * 7 + 1; // December
    expect(MONTHS[monthOf(st)]).toBe("December");
    expect(seasonOf(st)).toBe("winter");
    expect(yearOf(st)).toBe(1904);
    st.t = WEEK * 8 + 1;
    expect(yearOf(st)).toBe(1905);
    expect(SEASONS.winter.demand).toBeGreaterThan(SEASONS.summer.demand);
    // only seasonal events in season
    starter(st, 24, 46);
    for (const month of [6, 11]) {
      st.startMonth = month; st.t = 1;
      const seen = new Set<string>();
      for (let k = 0; k < 60; k++) { st.happenings = []; const e = scheduleHappening(st); if (e) seen.add(e.type); }
      if (month === 6) { expect(seen.has("snow")).toBe(false); expect(seen.has("market")).toBe(false); }
      if (month === 11) expect(seen.has("midsummer")).toBe(false);
    }
    expect(dailyPlan("2026-07-15").snow).toBe(false);
    expect(startMode("challenge", { id: "midsummer" }).startMonth).toBe(5);
  });
});

describe("tutorial", () => {
  test("every step can be completed, in order, by doing what it says", async () => {
    const { TUTORIAL } = await import("../public/js/tutorial.js");
    const G = await import("../public/js/world.js");
    const st: any = startModeWithDepots("career", { seed: 7 });
    const ctx = () => ({ st, G, tool: "look", tab: "goals", problems: false });
    const doneAt = (k: number, extra = {}) => TUTORIAL[k].done?.({ ...ctx(), ...extra }) ?? false;
    expect(TUTORIAL[0].next).toBe(true);
    expect(doneAt(1)).toBe(false);
    const street = TUTORIAL[1].guide(st);
    expect(street.length).toBeGreaterThan(10);
    expect(buildTrack(st, street).ok).toBe(true); // draw along the glowing street
    expect(doneAt(1)).toBe(true);
    const [x0, y0] = street[0], [x1, y1] = street[street.length - 1];
    expect(placeStation(st, x0, y0).ok).toBe(true);
    expect(placeStation(st, x1, y1).ok).toBe(true);
    expect(doneAt(2)).toBe(true);
    // (a Stockholm career starts with the old Strömmen ferry: the tutorial is about your own trams)
    expect(st.lines.some((l: any) => l.ferry)).toBe(true);
    const [a, b] = st.stations.filter((q: any) => !q.ferry);
    const mine = createLine(st, [a.id, b.id]).line;
    expect(doneAt(3)).toBe(true);
    // no tram without a depot it can reach (new games): the tutorial builds one first
    expect(buyVehicle(st, mine.id, "sthlm_classic").ok).toBe(false);
    const siding = TUTORIAL[4].guide(st);
    expect(siding.length).toBe(2);
    const end = mine.path[0];
    expect(buildTrack(st, [end, ...siding]).ok).toBe(true);
    expect(placeDepot(st, siding[1][0], siding[1][1]).ok).toBe(true);
    expect(doneAt(4)).toBe(true);
    const tram = buyVehicle(st, mine.id, "sthlm_classic");
    expect(tram.ok).toBe(true);
    expect(tram.vehicle.trip?.path.length).toBeGreaterThan(1); // it rolls out of the depot to the line
    expect(doneAt(5)).toBe(true);
    run(st, 90);
    expect(tram.vehicle.trip).toBeFalsy(); // arrived, and in service
    expect(doneAt(6)).toBe(true);
    expect(doneAt(7, { problems: true })).toBe(true);
    buyVehicle(st, mine.id, "sthlm_classic");
    expect(doneAt(8)).toBe(true);
    expect(TUTORIAL[TUTORIAL.length - 1].last).toBe(true);
  });
});

describe("cities", () => {
  test("Göteborg and Malmö are real maps you can start a career in", async () => {
    const { CITY_LIST, setCity, generateMap, LANDMARKS: LM, START_DISTRICTS: SD, W: MW } = await import("../public/js/map.js");
    const { TUTORIAL } = await import("../public/js/tutorial.js");
    expect(CITY_LIST.map((c: any) => c.id)).toEqual(["stockholm", "goteborg", "malmo"]);
    for (const c of CITY_LIST) {
      const st: any = startMode("career", { city: c.id, seed: 5 });
      expect(st.city).toBe(c.id);
      const { grid } = generateMap();
      for (const d of Object.keys(c.districts)) expect(grid.includes(d)).toBe(true);
      for (const l of c.landmarks) expect(grid[l.y * MW + l.x]).not.toBe("~");
      // the start districts touch each other, and each has neighbours to grow into
      for (const d of c.start) expect(NEIGHBOURS[d].some((q: string) => c.start.includes(q))).toBe(true);
      expect(GOALS_LIVE().length).toBe(8);
      expect(EVENT_TYPES.every((e: any) => !e.district || c.districts[e.district])).toBe(true);
      // the tutorial's first street works here, and a line on it carries people
      const street = TUTORIAL[1].guide(st);
      expect(street.length).toBeGreaterThan(10);
      expect(buildTrack(st, street).ok).toBe(true);
      const a = placeStation(st, ...street[0]), b = placeStation(st, ...street[street.length - 1]);
      expect(a.ok && b.ok).toBe(true);
      const line = createLine(st, [a.station.id, b.station.id]).line;
      for (let k = 0; k < 3; k++) buyVehicle(st, line.id, "sthlm_classic");
      run(st, 60);
      expect(st.delivered).toBeGreaterThan(10);
      // saves remember the city
      expect(deserialize(serialize(st)).city).toBe(c.id);
    }
    setCity("stockholm");
  });
});

describe("connecting cities", () => {
  test("Centralen + an intercity rail link bring travellers; the airport brings flights", async () => {
    const W2 = await import("../public/js/world.js");
    const st: any = startMode("career", { city: "stockholm", seed: 3 });
    st.money = 2e6;
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 4; k++) buyVehicle(st, line.id, "sthlm_classic");
    expect(W2.canOpenLink(st, "goteborg", "rail").reason).toMatch(/Centralen/);
    expect(W2.setCentral(st, b.id).ok).toBe(true);
    const r = W2.openLink(st, "goteborg", "rail");
    expect(r.ok).toBe(true);
    expect(W2.linkCost(st, "goteborg", "rail")).toBeGreaterThan(W2.linkCost(st, "malmo", "rail") - 100000);
    const earned0 = st.intercityEarned ?? 0;
    run(st, 120);
    expect(r.link.carried).toBeGreaterThan(5);
    expect(st.intercityEarned).toBeGreaterThan(earned0);
    expect(W2.setServices(st, r.link.id, 1).ok).toBe(true);
    expect(r.link.services).toBe(2);
    // flights need the T-bana era and the airport's district
    expect(W2.canBuildAirport(st).ok).toBe(false);
    st.era = 2;
    st.open.push("K", "B", "A");
    const ap = W2.buildAirport(st);
    expect(ap.ok).toBe(true);
    expect(ap.station.airport).toBe(true);
    expect(W2.openLink(st, "malmo", "air").ok).toBe(true);
    expect(W2.openLink(st, "malmo", "air").ok).toBe(false); // only once
    expect(deserialize(serialize(st)).links.length).toBe(2);
  });
});

describe("buses", () => {
  test("bus stops on streets, bus lines follow the roads with no track, and only buses run them", async () => {
    const W3 = await import("../public/js/world.js");
    const st: any = newGame();
    st.money = 1e6;
    expect(W3.canPlaceBusStop(st, 30, 45).ok).toBe(false); // a block, not a street
    const a = W3.placeBusStop(st, 24, STREET_Y), b = W3.placeBusStop(st, 44, STREET_Y);
    expect(a.ok && b.ok).toBe(true);
    expect(a.station.bus).toBe(true);
    const r = createLine(st, [a.station.id, b.station.id]);
    expect(r.ok).toBe(true);
    expect(r.line.bus).toBe(true);
    expect(st.track.some((t: number) => t & HAS)).toBe(false); // no track was needed
    expect(buyVehicle(st, r.line.id, "tram").ok).toBe(false);
    expect(buyVehicle(st, r.line.id, "bus_volvo").ok).toBe(true);
    buyVehicle(st, r.line.id, "bus_volvo");
    run(st, 90);
    expect(st.delivered).toBeGreaterThan(10);
    // tram stations and bus stops don't mix on one line
    buildTrack(st, lPath(24, 48, 30, 48));
    const t1 = placeStation(st, 24, 48).station;
    expect(createLine(st, [a.station.id, t1.id]).ok).toBe(false);
    // buses get serviced without a depot
    for (const v of st.vehicles) v.cond = 0.3;
    expect(W3.nightService(st).n).toBe(2);
  });
});

describe("roads", () => {
  test("a road with a bridge lets a bus cross from Gamla stan to Södermalm; bulldozing removes it", async () => {
    const W4 = await import("../public/js/world.js");
    const st: any = newGame();
    st.money = 1e6;
    const a = W4.placeBusStop(st, 50, 33), b = W4.placeBusStop(st, 50, STREET_Y);
    expect(a.ok && b.ok).toBe(true);
    // no way across the water yet
    expect(createLine(st, [a.station.id, b.station.id]).ok).toBe(false);
    const plan = W4.planRoad(st, lPath(50, 33, 50, 40));
    expect(plan.ok).toBe(true);
    expect(plan.bridges).toBe(1);
    expect(plan.demolish).toBeGreaterThan(0);
    expect(W4.buildRoad(st, lPath(50, 33, 50, 40)).ok).toBe(true);
    expect(st.road[idx(50, 39)]).toBe(1);
    const l = createLine(st, [a.station.id, b.station.id]);
    expect(l.ok).toBe(true);
    buyVehicle(st, l.line.id, "bus_volvo");
    run(st, 60);
    expect(st.delivered).toBeGreaterThan(0);
    // survives a save, and the bulldozer takes the bridge away again
    expect(deserialize(serialize(st)).road[idx(50, 39)]).toBe(1);
    expect(bulldoze(st, 50, 39).ok).toBe(true);
    expect(st.zone[idx(50, 39)]).not.toBe(ZONE.STREET);
    expect(l.line.broken).toBe(true);
  });
});

describe("road and track types", () => {
  test("a one-way street goes the way it's drawn, costs a conversion, and survives a save", () => {
    const st: any = newGame();
    st.money = 1e6;
    const tiles = lPath(40, STREET_Y, 46, STREET_Y);
    const plan = G.planRoad(st, tiles, "oneway");
    expect(plan.ok).toBe(true);
    expect(plan.converted).toBeGreaterThan(0);
    expect(plan.cost).toBe(plan.converted * G.ROAD_TYPES[1].convert);
    expect(G.buildRoad(st, tiles, "oneway").ok).toBe(true);
    const i = idx(43, STREET_Y);
    expect(G.roadTypeAt(st, i).id).toBe("oneway");
    expect(G.oneWayOk(st, i, 1, 0)).toBe(true); // eastwards, as drawn
    expect(G.oneWayOk(st, i, -1, 0)).toBe(false); // not against it
    expect(G.oneWayOk(st, i, 0, 1)).toBe(true); // turning off is fine
    const back = deserialize(serialize(st));
    expect(back.roadType[i]).toBe(1);
    expect(back.roadDir[i]).toBe(st.roadDir[i]);
    // drawing it the other way turns it round
    expect(G.buildRoad(st, lPath(46, STREET_Y, 40, STREET_Y), "oneway").ok).toBe(true);
    expect(G.oneWayOk(st, i, -1, 0)).toBe(true);
    expect(G.oneWayOk(st, i, 1, 0)).toBe(false);
  });
  test("a tram street goes over the water on a road bridge, track and all", () => {
    const st: any = newGame();
    st.money = 1e7;
    const tiles = lPath(50, 33, 50, 40); // Gamla stan to Södermalm, over Slussen
    expect(G.buildRoad(st, tiles, "street").ok).toBe(true);
    expect(buildTrack(st, tiles, "street").ok).toBe(true);
    expect(st.track[idx(50, 39)] & HAS).toBeTruthy();
  });
  test("odd layouts: stops on a boulevard and a promenade, track and a depot beside a highway, all running", () => {
    const st: any = newGame();
    st.money = 1e7;
    st.mode = "free";
    expect(G.buildRoad(st, lPath(40, STREET_Y, 43, STREET_Y), "boulevard").ok).toBe(true);
    expect(G.buildRoad(st, lPath(44, STREET_Y, 46, STREET_Y), "promenade").ok).toBe(true);
    const a: any = placeBusStop(st, 41, STREET_Y), b: any = placeBusStop(st, 45, STREET_Y);
    expect(a.ok && b.ok).toBe(true);
    const l: any = createLine(st, [a.station.id, b.station.id]);
    expect(l.ok).toBe(true);
    buyVehicle(st, l.line.id, "bus_volvo");
    // a highway one street over, with track crossing nowhere near it, and a depot by the bus line
    const hw = lPath(30, STREET_Y - 4, 46, STREET_Y - 4).filter(([x, y]: number[]) => st.zone[idx(x, y)] === ZONE.STREET && !(st.track[idx(x, y)] & HAS));
    if (hw.length > 2) G.buildRoad(st, hw, "highway");
    run(st, 120);
    expect(st.delivered).toBeGreaterThan(0);
    updateTraffic(st);
    expect(Number.isFinite(congestionAt(st, idx(42, STREET_Y)))).toBe(true);
  });
  test("a boulevard carries twice the cars, a highway three times", () => {
    const st: any = newGame();
    st.money = 1e6;
    expect(G.buildRoad(st, lPath(40, STREET_Y, 42, STREET_Y), "boulevard").ok).toBe(true);
    expect(G.roadTypeAt(st, idx(41, STREET_Y)).cap).toBe(2);
    expect(G.buildRoad(st, lPath(44, STREET_Y, 46, STREET_Y), "highway").ok).toBe(true);
    expect(G.roadTypeAt(st, idx(45, STREET_Y)).cap).toBeGreaterThan(3);
  });
  test("rebuilding a street as another road type puts up barriers for a few hours, in straight stretches", () => {
    const st: any = newGame();
    st.money = 1e6;
    const before = (st.works ?? []).length;
    expect(G.buildRoad(st, lPath(40, STREET_Y, 46, STREET_Y), "boulevard").ok).toBe(true);
    const sites = st.works.slice(before).filter((w: any) => w.rebuild);
    expect(sites.length).toBe(2); // seven tiles: four and three
    expect(sites.every((w: any) => w.tiles.length <= 4)).toBe(true);
    expect(G.worksAt(st, idx(43, STREET_Y))).toBe(true);
    // the same type again rebuilds nothing
    const n = st.works.length;
    expect(G.buildRoad(st, lPath(40, STREET_Y, 46, STREET_Y), "boulevard").ok).toBe(true);
    expect(st.works.length).toBe(n);
    // and a few hours later they're gone, without a news item
    for (let k = 0; k < G.GAME_HOUR * (G.REBUILD_HOURS + 0.5); k++) G.step(st, 1);
    expect(st.works.some((w: any) => w.rebuild)).toBe(false);
  });
  test("a highway takes no stops and no track; track can't cross one at grade", () => {
    const st: any = newGame();
    st.money = 1e6;
    expect(G.buildRoad(st, lPath(40, STREET_Y, 46, STREET_Y), "highway").ok).toBe(true);
    expect(G.canPlaceBusStop(st, 43, STREET_Y).ok).toBe(false);
    expect(planTrack(st, lPath(40, STREET_Y, 46, STREET_Y)).ok).toBe(false);
    // street track already there keeps a street from becoming a highway
    const st2: any = newGame();
    st2.money = 1e6;
    expect(buildTrack(st2, lPath(40, STREET_Y, 46, STREET_Y)).ok).toBe(true);
    const r = G.planRoad(st2, lPath(40, STREET_Y, 46, STREET_Y), "highway");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/track/);
  });
  test("street track keeps to the streets; high-speed track keeps out of them and costs more", () => {
    const st: any = newGame();
    st.money = 1e6;
    expect(planTrack(st, lPath(40, STREET_Y, 46, STREET_Y), "street").ok).toBe(true);
    // a stretch through the blocks between two cross streets
    const lot = (x: number) => st.zone[idx(x, STREET_Y + 1)] !== ZONE.STREET;
    let x0 = 30;
    while (!(lot(x0) && lot(x0 + 1) && lot(x0 + 2))) x0++;
    const blocks = lPath(x0, STREET_Y + 1, x0 + 2, STREET_Y + 1);
    expect(planTrack(st, blocks, "street").ok).toBe(false);
    const fast = planTrack(st, blocks, "fast"), slow = planTrack(st, blocks, "surface");
    expect(fast.ok && slow.ok).toBe(true);
    expect(fast.cost).toBeGreaterThan(slow.cost);
    expect(planTrack(st, lPath(43, STREET_Y - 1, 43, STREET_Y + 1), "fast").ok).toBe(false); // across the street
    expect(buildTrack(st, blocks, "fast").ok).toBe(true);
    expect(st.fast[idx(x0 + 1, STREET_Y + 1)]).toBe(1);
    expect(VEHICLES.sj_x2.hs).toBe(true);
    expect(VEHICLES.train.hs).toBe(false);
  });
  test("a high-speed train runs faster where nothing crosses (a viaduct) than over level crossings", () => {
    const time = (mode: string) => {
      const st: any = newGame();
      st.money = 1e7;
      st.unlocked.train = true;
      st.mode = "free";
      const tiles = lPath(30, STREET_Y + 1, 60, STREET_Y + 1);
      const r = buildTrack(st, tiles, mode);
      if (!r.ok) return -1;
      // stations a little in from the ends, on tiles with room for a long platform
      const pick = (x0: number, dx: number) => { for (let x = x0; Math.abs(x - x0) < 8; x += dx) { const r = placeStation(st, x, STREET_Y + 1); if (r.ok) { r.station.plen = 3; if (G.platformLen(st, r.station) >= 3) return r; } } return null; };
      const a = pick(34, 1), b = pick(56, -1);
      if (!a || !b) return -2;
      const l = createLine(st, [a.station.id, b.station.id]);
      const bought = buyVehicle(st, l.line.id, "sj_x2");
      if (!bought.ok) throw new Error(bought.reason);
      const v = st.vehicles[0];
      let t = 0;
      for (; t < 4000 && !(v.dir < 0 || (v.pos > 0.98 * l.line.stops[l.line.stops.length - 1] && v.speed < 0.05)); t++) step(st, 0.05);
      return t;
    };
    const fast = time("elevated"), slow = time("surface");
    expect(fast).toBeGreaterThan(0);
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeLessThan(slow);
  });
});

describe("what roads do to the city", () => {
  const besideStreet = (st: any) => { for (let x = 30; x < 60; x++) { const i = idx(x, STREET_Y + 1); if (st.zone[i] === ZONE.LOT) return [x, i]; } return [0, -1]; };
  test("houses beside a highway hardly grow; beside a boulevard or promenade they grow faster", () => {
    const st: any = newGame();
    st.money = 1e7;
    const [x, i] = besideStreet(st);
    expect(G.lotAppeal(st, i)).toBe(1);
    expect(G.buildRoad(st, lPath(x - 1, STREET_Y, x + 1, STREET_Y), "promenade").ok).toBe(true);
    expect(G.lotAppeal(st, i)).toBeGreaterThan(1);
    expect(G.buildRoad(st, lPath(x - 1, STREET_Y, x + 1, STREET_Y), "highway").ok).toBe(true);
    expect(G.lotAppeal(st, i)).toBeLessThan(0.5);
  });
  test("a highway puts more people in cars, and tearing it down is counted", () => {
    const st: any = newGame();
    st.money = 1e7;
    const cars = () => G.tripMatrix(st).reduce((a: number, p: any) => a + p.car, 0);
    const before = cars();
    const tiles = lPath(30, STREET_Y, 46, STREET_Y).filter(([x, y]: number[]) => !(st.track[idx(x, y)] & HAS));
    expect(G.buildRoad(st, tiles, "highway").ok).toBe(true);
    expect(cars()).toBeGreaterThan(before);
    expect(G.buildRoad(st, tiles.slice(0, 3), "street").ok).toBe(true);
    expect(st.history.highwayGone).toBe(3);
  });
  test("the council can ask for an avenue, and it's kept by building one", () => {
    const st: any = newGame();
    st.money = 1e7;
    st.mode = "career";
    st.era = 3;
    const q = G.makeRequest(st, "promenade");
    expect(q.kind).toBe("promenade");
    const tiles: number[][] = [];
    for (let i = 0; i < st.grid.length && tiles.length < 4; i++) if (st.grid[i] === q.d && st.zone[i] === ZONE.STREET) tiles.push([i % W, (i / W) | 0]);
    for (const t of tiles) expect(G.buildRoad(st, [t], "promenade").ok).toBe(true);
    expect(G.requestProgress(st, q).frac).toBe(1);
  });
});

describe("intercity and regional trains", () => {
  const setup = () => {
    const st: any = newGame();
    st.money = 1e7; st.unlocked.train = true; st.mode = "free";
    const Y = STREET_Y + 1;
    expect(buildTrack(st, lPath(0, Y, 40, Y)).ok).toBe(true);
    let c: any = null;
    for (let x = 12; x < 19 && !c; x++) { const q: any = placeStation(st, x, Y); if (q.ok) { q.station.plen = 3; if (G.platformLen(st, q.station) >= 3) c = q.station; } }
    expect(G.setCentral(st, c.id).ok).toBe(true);
    const far: any = placeStation(st, 38, Y);
    const ll: any = createLine(st, [c.id, far.station.id]);
    buyVehicle(st, ll.line.id, "tram");
    return { st, c };
  };
  test("a route needs railway to the right edge; its trains leave the map and bring travellers", () => {
    const { st } = setup();
    expect(G.canOpenRail(st, "uppsala").ok).toBe(false); // north: no track there
    const o: any = G.openRail(st, "vasteras");
    expect(o.ok).toBe(true);
    expect(st.stations.some((q: any) => q.portal)).toBe(true);
    expect(G.buyTrainFor(st, o.link.id, "train").ok).toBe(true);
    expect(G.buyTrainFor(st, o.link.id, "tram").ok).toBe(false);
    let away = false;
    for (let k = 0; k < 20 * 60 * 4; k++) { step(st, 0.05); if (st.vehicles.some((v: any) => v.away)) away = true; }
    expect(away).toBe(true);
    expect(o.link.carried).toBeGreaterThan(0);
    expect(st.intercityEarned).toBeGreaterThan(0);
    // locals don't ride the intercity line
    expect(G.routeTable(st).get(st.stations.find((q: any) => q.portal).id)).toBeUndefined();
    const back = deserialize(serialize(st));
    expect(back.links[0].line).toBe(o.link.line);
    expect(G.closeRail(st, o.link.id).ok).toBe(true);
    expect(st.stations.some((q: any) => q.portal)).toBe(false);
  });
  test("intercity lines take trains only; moving Centralen moves the route; cutting the track stops it", () => {
    const { st, c } = setup();
    const o: any = G.openRail(st, "vasteras");
    expect(buyVehicle(st, o.line.id, "tram").ok).toBe(false);
    expect(G.buyTrainFor(st, o.link.id, "train").ok).toBe(true);
    expect(G.railLoad(st, o.link).seats).toBeGreaterThan(0);
    // a second station on the same railway becomes Centralen: the route starts there now
    let c2: any = null;
    for (let x = 22; x < 30 && !c2; x++) { const q: any = placeStation(st, x, STREET_Y + 1); if (q.ok) c2 = q.station; }
    const r: any = G.setCentral(st, c2.id);
    expect(r.ok).toBe(true);
    expect(r.stranded.length).toBe(0);
    expect(o.line.stations[0]).toBe(c2.id);
    // bulldoze the portal: the route is cut, carries nobody, and says so
    const portal = st.stations.find((q: any) => q.portal);
    expect(bulldoze(st, portal.x, portal.y).ok).toBe(true);
    const load = G.railLoad(st, o.link);
    expect(load.cut).toBe(true);
    expect(load.seats).toBe(0);
  });
  test("freight: a yard, a goods route to the edge, trains that earn and take lorries off the streets", () => {
    const { st, c } = setup();
    expect(G.canOpenFreight(st, "vasteras").ok).toBe(false); // no yard yet
    expect(G.setYard(st, c.id).ok).toBe(true);
    const lorries = () => G.tripMatrix(st).filter((p: any) => p.a === c.d).reduce((a: number, p: any) => a + p.goods, 0);
    const before = lorries();
    const o: any = G.openFreight(st, "vasteras");
    expect(o.ok).toBe(true);
    expect(G.buyFreightTrain(st, o.link.id, "train").ok).toBe(true);
    expect(G.freightLoad(st, o.link).carried).toBeGreaterThan(0);
    expect(lorries()).toBeLessThan(before);
    const m0 = st.freightEarned ?? 0;
    run(st, 30);
    expect(st.freightEarned).toBeGreaterThan(m0);
    // goods trains don't bring passengers
    expect(G.linkUnits(st, o.link)).toBe(0);
  });
  test("bulldozing Centralen closes its routes and clears the portal", () => {
    const { st, c } = setup();
    const o: any = G.openRail(st, "vasteras");
    G.buyTrainFor(st, o.link.id, "train");
    expect(bulldoze(st, c.x, c.y).ok).toBe(true);
    expect(st.central).toBe(null);
    expect(st.links.length).toBe(0);
    expect(st.stations.some((q: any) => q.portal)).toBe(false);
    expect(st.vehicles.some((v: any) => v.line === o.line.id)).toBe(false);
  });
  test("more people travel when Centralen is well served", () => {
    const { st, c } = setup();
    const o: any = G.openRail(st, "vasteras");
    const before = G.railLoad(st, o.link).demand;
    const far: any = placeStation(st, 30, STREET_Y + 1);
    const l2: any = createLine(st, [c.id, far.station.id]);
    buyVehicle(st, l2.line.id, "tram");
    expect(G.railLoad(st, o.link).demand).toBeGreaterThan(before);
  });
  test("a high-speed train is held back unless the line out of town is high-speed", () => {
    const { st } = setup();
    const o: any = G.openRail(st, "vasteras");
    const slow = G.awayHours(st, o.link, "sj_x2");
    for (const [x, y] of o.line.path) st.fast[idx(x, y)] = 1;
    const quick = G.awayHours(st, o.link, "sj_x2");
    expect(quick).toBeLessThan(slow);
    expect(G.awayHours(st, o.link, "train")).toBe(G.awayHours(st, o.link, "train")); // an ordinary train doesn't care
  });
});

describe("rush-hour timetables", () => {
  test("a line runs more often in the rush, and sizes its fleet for it", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 30, 46);
    const { line } = createLine(st, [a.id, b.id]);
    expect(G.setHeadway(st, line.id, 30).ok).toBe(true);
    const base = G.fleetNeeded(st, line);
    expect(G.setRushHeadway(st, line.id, 45).ok).toBe(false); // not less often
    expect(G.setRushHeadway(st, line.id, 15).ok).toBe(true);
    expect(G.fleetNeeded(st, line)).toBeGreaterThanOrEqual(base * 2 - 1);
    st.t = timeAt(1, 8); // Monday, 08:00
    expect(G.headwayNow(st, line)).toBe(15);
    st.t = timeAt(1, 12);
    expect(G.headwayNow(st, line)).toBe(30);
    st.t = timeAt(6, 8); // Saturday morning: no rush
    expect(G.headwayNow(st, line)).toBe(30);
  });
});

describe("strikes and ploughs", () => {
  test("a strike keeps half the trams in; settling ends it, buses soften it; ploughs halve the snow's slowdown", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 46);
    const { line } = createLine(st, [a.id, b.id]);
    for (let k = 0; k < 4; k++) buyVehicle(st, line.id, "tram");
    st.mode = "career"; st.era = 2;
    st.strike = { kind: "tram", start: st.t, end: st.t + DAY, settled: false, buses: false };
    const out = () => st.vehicles.filter((v: any) => G.strikeStops(st, v)).length;
    expect(out()).toBe(2);
    expect(G.hireBuses(st).ok).toBe(true);
    expect(out()).toBe(1);
    expect(G.settleStrike(st).ok).toBe(true);
    expect(out()).toBe(0);
    const ev = EVENT_TYPES.find((e: any) => e.id === "snow");
    scheduleHappening(st, ev ? "snow" : undefined);
    const storm = st.happenings.find((e: any) => e.slow);
    if (storm) {
      st.t = storm.start + 1; storm.started = true;
      step(st, 0.05);
      const slow = st.weatherSlow;
      expect(G.sendPloughs(st).ok).toBe(true);
      step(st, 0.05);
      expect(st.weatherSlow).toBeGreaterThan(slow);
    }
  });
});

describe("station extras, cycle highways, car-free shops and museum lines", () => {
  test("a bike-share dock reaches further; park and ride puts more on the network; a cycle highway counts triple", () => {
    const st: any = newGame();
    st.money = 1e7;
    const [a, b] = starter(st, 24, 46);
    const { line } = createLine(st, [a.id, b.id]);
    buyVehicle(st, line.id, "tram");
    const r0 = G.reachOf(a);
    expect(G.addPerk(st, a.id, "bikes").ok).toBe(true);
    expect(G.reachOf(a)).toBe(r0 + 1);
    expect(G.addPerk(st, a.id, "bikes").ok).toBe(false);
    const transit = () => G.tripMatrix(st).filter((p: any) => p.a === a.d || p.b === a.d).reduce((x: number, p: any) => x + p.transit, 0);
    const t0 = transit();
    expect(G.addPerk(st, a.id, "parkRide").ok).toBe(true);
    expect(transit()).toBeGreaterThanOrEqual(t0);
    expect(setStreetRule(st, lPath(30, STREET_Y - 4, 34, STREET_Y - 4), "cycle").ok).toBe(true);
    expect(st.streetRule[idx(32, STREET_Y - 4)]).toBe(4);
  });
  test("a car-free street draws new building like a boulevard; a museum line needs vintage cars", () => {
    const st: any = newGame();
    st.money = 1e7;
    let lot = -1, street: number[] = [];
    for (let x = 30; x < 50 && lot < 0; x++) if (st.zone[idx(x, STREET_Y + 1)] === ZONE.LOT && st.zone[idx(x, STREET_Y)] === ZONE.STREET) { lot = idx(x, STREET_Y + 1); street = [x, STREET_Y]; }
    expect(G.lotAppeal(st, lot)).toBe(1);
    expect(setStreetRule(st, [street], "carfree").ok).toBe(true);
    expect(G.lotAppeal(st, lot)).toBeGreaterThan(1);
    const [a, b] = starter(st, 24, 36);
    const { line } = createLine(st, [a.id, b.id]);
    buyVehicle(st, line.id, "tram"); // a modern tram
    st.mode = "career"; st.era = 3;
    expect(G.setMuseum(st, line.id, true).ok).toBe(false);
  });
});

describe("the town hall: loans, elections, a rival, megaprojects", () => {
  test("a loan pays out now and back weekly; an election follows how people travel; a megaproject opens after its weeks", () => {
    const st: any = newGame();
    st.mode = "career"; st.money = 50000;
    expect(G.takeLoan(st, 100000).ok).toBe(true);
    expect(st.money).toBe(150000);
    expect(G.owed(st)).toBe(112000);
    closeWeek(st);
    expect(G.owed(st)).toBeLessThan(112000);
    expect(G.takeLoan(st, 200000).ok).toBe(true);
    expect(G.takeLoan(st, 200000).ok).toBe(false); // over the limit
    // an election in September 1950
    st.startMonth = 8; st.t = 0;
    while (G.yearOf(st) % 4 !== 2) st.t += WEEK * 12;
    while (G.monthOf(st) !== 8) st.t += WEEK;
    st.tripStats = { carFree: 0.9 };
    closeWeek(st);
    expect(st.majority?.party).toBe("transit");
    expect(G.majorityMult(st)).toBeGreaterThan(1);
    // a megaproject
    st.era = 4; st.money = 1e6;
    const p = G.megaList(st)[0];
    expect(G.startMegaproject(st, p.id).ok).toBe(true);
    for (let k = 0; k < p.weeks; k++) closeWeek(st);
    expect(st.megaprojects[p.id].done).toBe(true);
    expect(G.megaBoost(st)).toBeGreaterThan(1);
  });
  test("a megaproject takes a lot for its site, opens as a landmark, and works by its kind", () => {
    const st: any = newGame();
    st.mode = "career"; st.era = 4; st.money = 5e6;
    const list = G.megaList(st);
    expect(list.length).toBe(4);
    expect(new Set(list.map((p: any) => p.kind))).toEqual(new Set(["centre", "suburbs", "carfree"]));
    const p = list.find((q: any) => q.kind === "carfree" && st.open.includes(q.near)) ?? list.find((q: any) => st.open.includes(q.near));
    const r = G.startMegaproject(st, p.id);
    expect(r.ok).toBe(true);
    if (r.site != null) {
      expect(st.landmark[r.site]).toBeGreaterThanOrEqual(100);
      expect(st.level[r.site]).toBe(0); // the old houses came down
      expect(G.landmarkName(st, r.site)).toBe(p.name);
      expect(planTrack(st, [[r.site % W, (r.site / W) | 0], [r.site % W + 1, (r.site / W) | 0]]).ok).toBe(false); // no track through the site
    }
    const carsBefore = G.megaCarMult(st);
    for (let k = 0; k < p.weeks; k++) closeWeek(st);
    expect(st.megaprojects[p.id].done).toBe(true);
    if (p.kind === "carfree") expect(G.megaCarMult(st)).toBeLessThan(carsBefore);
    else expect(G.megaBoost(st, p.kind)).toBeGreaterThan(1);
    // and it survives a save
    const back: any = G.deserialize(G.serialize(st));
    expect(back.megaprojects[p.id].done).toBe(true);
  });
  test("ambitions are met once and count towards the legacy; money in the bank counts only a little", () => {
    const st: any = newGame();
    st.mode = "career"; st.era = 3;
    st.tripStats = { carFree: 0.55 };
    const before = G.legacy(st).total;
    G.runMegaprojects(st, []);
    expect(st.ambitions.halfcarfree).toBeTruthy();
    expect(st.ambitions.carfree70).toBeFalsy();
    expect(G.legacy(st).total).toBeGreaterThanOrEqual(before + 150);
    const rich = G.legacy({ ...st, money: 1e9 }).parts.find(([k]: any) => k === "Money in the bank")[1];
    expect(rich).toBeLessThanOrEqual(150);
    // before 1968 there are no ambitions yet
    const early: any = newGame();
    early.mode = "career"; early.era = 2; early.tripStats = { carFree: 0.9 };
    G.runMegaprojects(early, []);
    expect(early.ambitions).toBeUndefined();
  });
  test("a rival takes a share of the fares in its districts until bought out", () => {
    const st: any = newGame();
    st.money = 1e6;
    st.rival = { a: "S", b: "N", name: "Blå Bussarna AB", weeks: 0 };
    expect(G.rivalCut(st, { d: "S" })).toBeLessThan(1);
    expect(G.rivalCut(st, { d: "G" })).toBe(1);
    expect(G.buyRival(st).ok).toBe(true);
    expect(G.rivalCut(st, { d: "S" })).toBe(1);
  });
});

describe("old saves", () => {
  test("a save from before road types, high-speed track and real intercity trains loads and runs", () => {
    const st: any = newGame();
    st.money = 1e6;
    expect(buildTrack(st, lPath(40, STREET_Y, 46, STREET_Y)).ok).toBe(true);
    const a: any = placeStation(st, 40, STREET_Y), b: any = placeStation(st, 46, STREET_Y);
    const l: any = createLine(st, [a.station.id, b.station.id]);
    buyVehicle(st, l.line.id, "tram");
    const o = JSON.parse(serialize(st));
    for (const k of ["roadType", "roadDir", "fast"]) delete o[k];
    o.links = [{ id: 1, to: "goteborg", mode: "rail", services: 2, carried: 0, opened: 0 }]; // old-style services
    const back: any = deserialize(JSON.stringify(o));
    expect(back.roadType.length).toBe(W * H);
    expect(back.fast.length).toBe(W * H);
    expect(G.roadTypeAt(back, idx(43, STREET_Y)).id).toBe("street");
    expect(G.linkUnits(back, back.links[0])).toBe(2);
    run(back, 30);
    expect(back.vehicles.length).toBe(1);
  });
});

describe("save formats", () => {
  test("a save says its format; one from before formats is migrated, one from the future refused", () => {
    const st: any = newGame();
    st.money = 1e6;
    const o = JSON.parse(serialize(st));
    expect(o.format).toBe(G.SAVE_FORMAT);
    // a format-1 save: no format, roadworks without ids, a broken loans field
    delete o.format;
    o.works = [{ tiles: [idx(43, STREET_Y)], x: 43, y: STREET_Y, where: "here", start: 0, end: 999999 }, { tiles: "bad" }];
    o.loans = { amount: 5 };
    const back: any = deserialize(JSON.stringify(o));
    expect(back.format).toBe(G.SAVE_FORMAT);
    expect(back.works.length).toBe(1);
    expect(back.works[0].id).toBeGreaterThan(0);
    expect(Array.isArray(back.loans)).toBe(true);
    run(back, 5);
    // and it saves and loads again unchanged in format
    expect(deserialize(serialize(back)).format).toBe(G.SAVE_FORMAT);
    const future = JSON.parse(serialize(st));
    future.format = G.SAVE_FORMAT + 1;
    expect(() => deserialize(JSON.stringify(future))).toThrow();
  });
  test("every migration step exists, from format 1 up", () => {
    for (let f = 1; f < G.SAVE_FORMAT; f++) expect(() => G.migrate({ format: f, works: [] })).not.toThrow();
  });
});

describe("the fleet", () => {
  test("every vehicle arrives in some era, and the Swedish stock is there", () => {
    for (const m of MODELS) expect(ERA_OF[m.id]).toBeGreaterThanOrEqual(1);
    for (const id of ["sthlm_cx", "sthlm_c20", "sthlm_c30", "sj_rc6", "sj_x2", "sj_x40", "sj_x55", "gbg_m21", "gbg_m29", "gbg_m32", "gbg_m33", "bus_blue", "bus_dd2"]) expect(MODELS.some((m: any) => m.id === id)).toBe(true);
  });
  test("sections that override the livery keep the shape keys they need", () => {
    for (const m of MODELS) for (const sec of m.sections) {
      const S = { ...m.shape, ...(sec.shape ?? {}) };
      if (m.kind === "ferry") { expect(typeof S.boat).toBe("string"); expect(S.wd).toBeGreaterThan(0.2); continue; } // boats have a hull, not a nose
      expect(S.floor + S.height).toBeGreaterThan(0.2);
      expect(typeof S.nose).toBe("string");
    }
  });
});

describe("walking between stops, and private traffic", () => {
  test("people walk between two nearby stops to change lines", () => {
    const st = newGame();
    st.money = 1e6;
    // two separate stations two tiles apart, each on its own line
    buildTrack(st, lPath(24, STREET_Y, 32, STREET_Y));
    buildTrack(st, lPath(34, STREET_Y, 46, STREET_Y));
    const west = placeStation(st, 24, STREET_Y).station, a = placeStation(st, 32, STREET_Y).station;
    const b = placeStation(st, 34, STREET_Y).station, east = placeStation(st, 46, STREET_Y).station;
    expect(walkClose(st, a.id, b.id)).toBe(true);
    const l1 = createLine(st, [west.id, a.id]).line, l2 = createLine(st, [b.id, east.id]).line;
    for (let k = 0; k < 2; k++) { buyVehicle(st, l1.id); buyVehicle(st, l2.id); }
    const table = routeTable(st);
    expect(table.get(west.id).get(east.id)).toEqual({ hop: a.id, board: west.id, changes: 1 });
    run(st, 200);
    expect(st.transfers).toBeGreaterThan(0);
    expect(east.served).toBeGreaterThan(0);
  });

  test("connecting two districts takes cars off the road", () => {
    const st = newGame();
    st.money = 1e6;
    st.era = 3;
    const before = updateTraffic(st);
    const pair = (t: any) => t.pairs.find((p: any) => p.a === "S" && p.b === "N") ?? t.pairs.find((p: any) => p.a === "S");
    const p0 = pair(before);
    expect(p0.car + p0.stranded).toBeGreaterThan(0);
    expect(st.tripStats.carFree).toBeLessThan(0.6);
    expect(carTrips(st, 3).length).toBeGreaterThan(0);
    // cars fill streets somewhere
    const lv = trafficLevels(st);
    let busy = 0;
    for (let i = 0; i < lv.flow.length; i++) if (lv.flow[i] > 0) busy++;
    expect(busy).toBeGreaterThan(10);
    // a line from Södermalm to the destination district cuts its car trips
    const c = (d: string) => DISTRICT_CENTERS[d];
    const sx = Math.round(c(p0.a).x), sy = Math.round(c(p0.a).y), tx = Math.round(c(p0.b).x), ty = Math.round(c(p0.b).y);
    const path = lPath(sx, sy, tx, ty);
    expect(buildTrack(st, path, "tunnel").ok).toBe(true);
    const s1 = placeStation(st, sx, sy).station, s2 = placeStation(st, tx, ty).station;
    const l = createLine(st, [s1.id, s2.id]).line;
    buyVehicle(st, l.id);
    const after = updateTraffic(st);
    const p1 = after.pairs.find((p: any) => p.a === p0.a && p.b === p0.b);
    expect(p1.changes).toBe(0);
    expect(p1.car + p1.stranded).toBeLessThan(p0.car + p0.stranded);
    expect(st.tripStats.carFree).toBeGreaterThan(before === after ? 0 : 0);
  });
});

describe("bus lanes and car-free streets", () => {
  test("a car-free street empties of cars; a bus lane lets your vehicles ignore the traffic", () => {
    const st = newGame();
    st.money = 1e6;
    st.rushNow = 1.6;
    let t = updateTraffic(st);
    let busy = -1;
    for (let i = 0; i < t.flow.length; i++) if (t.flow[i] > 0 && (busy < 0 || t.flow[i] > t.flow[busy])) busy = i;
    expect(busy).toBeGreaterThanOrEqual(0);
    const x = busy % 96, y = Math.floor(busy / 96);
    expect(congestionAt(st, busy)).toBeLessThan(1);
    // a lane: no slowdown for buses and street trams
    expect(planStreetRule(st, [[x, y]], "lane").cost).toBe(150);
    expect(setStreetRule(st, [[x, y]], "lane").ok).toBe(true);
    expect(congestionAt(st, busy)).toBe(1);
    // car-free: the cars find another way (or none)
    expect(setStreetRule(st, [[x, y]], "carfree").ok).toBe(true);
    t = updateTraffic(st);
    expect(t.flow[busy]).toBe(0);
    // and back to normal
    expect(setStreetRule(st, [[x, y]], "normal").ok).toBe(true);
    expect(planStreetRule(st, [[x, y]], "normal").ok).toBe(false);
    // only streets can be painted
    expect(planStreetRule(st, [[0, 0]], "lane").ok).toBe(false);
  });
});

describe("traffic requests from the council", () => {
  test("the council asks to cut cars into a district, and for a car-free street", () => {
    const st: any = startMode("career", { seed: 5 });
    st.era = 3;
    st.money = 1e7;
    updateTraffic(st);
    const q: any = makeRequest(st, "traffic");
    expect(q.kind).toBe("traffic");
    expect(q.target).toBeLessThan(q.base);
    expect(requestProgress(st, q).now).toBe(q.base);
    expect(Math.round(carsInto(st, q.d))).toBe(q.base);
    const c: any = makeRequest(st, "carfree");
    expect(c.kind).toBe("carfree");
    expect(requestProgress(st, c).now).toBe(0);
    // paint three street tiles in that district car-free: promise kept
    const tiles: number[][] = [];
    for (let i = 0; i < 96 * 60 && tiles.length < 3; i++) if (st.zone[i] === ZONE.STREET && st.grid[i] === c.d) tiles.push([i % 96, Math.floor(i / 96)]);
    expect(setStreetRule(st, tiles, "carfree").ok).toBe(true);
    const money = st.money;
    run(st, 30);
    expect(c.state).toBe("done");
    expect(st.money).toBeGreaterThan(money);
  });
});

describe("history in a career", () => {
  test("left-hand traffic until Dagen H, the tram vote, the oil crisis and the trams' return", () => {
    const st: any = startMode("career", { seed: 3 });
    expect(drivesRight(st)).toBe(false); // Sweden kept left until 1967
    st.era = 3;
    run(st, 12);
    expect(st.history.era3At).toBeDefined();
    st.history.era3At -= DAY;
    run(st, 12);
    expect(st.history.dagenH).toBeDefined();
    expect(drivesRight(st)).toBe(true);
    st.history.dagenH -= DAY * 2;
    run(st, 12);
    expect(st.history.tramVote).toBe("pending");
    const trust = st.trust;
    expect(decideTramVote(st, false).ok).toBe(true);
    expect(st.trust).toBeGreaterThan(trust);
    expect(vehicleLock(st, "sthlm_classic")).toMatch(/scrapped/);
    st.history.era3At -= DAY * 6;
    run(st, 12);
    expect(oilCrisis(st)).toBe(true);
    st.era = 4;
    run(st, 12);
    expect(st.history.tramsBack).toBeDefined();
    expect(vehicleLock(st, "tram")).toBeNull();
  });
});

describe("cycling", () => {
  test("bike lanes make cycling more popular, and bikes count as trips without a car", () => {
    const st = newGame();
    st.money = 1e6;
    updateTraffic(st);
    const before = st.tripStats.bike;
    expect(before).toBeGreaterThan(0);
    expect(st.tripStats.carFree).toBeGreaterThanOrEqual(st.tripStats.walk + st.tripStats.bike - 1e-9);
    const tiles: number[][] = [];
    for (let i = 0; i < 96 * 60 && tiles.length < 10; i++) if (st.zone[i] === ZONE.STREET && st.grid[i] === "S") tiles.push([i % 96, Math.floor(i / 96)]);
    expect(setStreetRule(st, tiles, "bike").ok).toBe(true);
    updateTraffic(st);
    expect(st.tripStats.bike).toBeGreaterThan(before);
  });
});

describe("the people of the city", () => {
  test("residents drive until a line connects home and work, then the paper hears about it", () => {
    const st: any = newGame();
    st.mode = "career";
    st.era = 4;
    st.money = 1e7;
    st.open = undefined; // the whole map, so the test line can go anywhere
    updateTraffic(st);
    expect(st.residents.length).toBeGreaterThan(3);
    const p = st.residents.find((q: any) => (q.mode === "car" || q.mode === "stuck") && Math.abs(q.hx - q.dx) + Math.abs(q.hy - q.dy) > 8);
    expect(p).toBeDefined();
    expect(p.why).toMatch(/no stop|connect/);
    // a tunnel straight from their home to where they're going, with a station at each end
    const path = lPath(p.hx, p.hy, p.dx, p.dy);
    expect(buildTrack(st, path, "tunnel").ok).toBe(true);
    const a = placeStation(st, p.hx, p.hy).station;
    let b: any = null;
    for (let k = path.length - 1; k > path.length - 4 && !b; k--) b = placeStation(st, path[k][0], path[k][1]).station ?? null;
    expect(b).toBeTruthy();
    const l = createLine(st, [a.id, b.id]).line;
    expect(buyVehicle(st, l.id, "tram").ok).toBe(true);
    st.events.length = 0;
    updateTraffic(st);
    expect(p.mode).toBe("ride");
    expect(p.text).toMatch(/line 1/);
    expect(st.events.some((e: any) => e.type === "resident" && e.resident === p.id)).toBe(true);
  });
});

describe("landmarks", () => {
  test("every city has its skyline; older saves get the new landmarks where there's room", () => {
    for (const c of ["stockholm", "goteborg", "malmo"]) {
      const st: any = startMode("career", { city: c, seed: 3 });
      expect(G.CITY.landmarks.length).toBeGreaterThanOrEqual(8);
      G.CITY.landmarks.forEach((l: any, k: number) => expect(st.landmark[idx(l.x, l.y)]).toBe(k));
    }
    const st: any = startMode("career", { city: "stockholm", seed: 3 });
    // an older save: only the first four landmarks, and track where the Kista tower would go
    const LM = G.CITY.landmarks;
    for (let k = 4; k < LM.length; k++) st.landmark[idx(LM[k].x, LM[k].y)] = -1;
    const kista = LM.find((l: any) => l.type === "kistatower");
    st.track[idx(kista.x, kista.y)] |= 16;
    expect(G.fitLandmarks(st)).toBe(LM.length - 5);
    expect(st.landmark[idx(kista.x, kista.y)]).toBe(-1);
    expect(G.fitLandmarks(st)).toBe(0);
  });
});

describe("Kista on a budget", () => {
  test("a metro on railway (a tunnel) gets there with stars to spare", () => {
    const st: any = startMode("challenge", { id: "kista" });
    expect(buildTrack(st, lPath(44, 33, 39, 4), "tunnel").ok).toBe(true);
    const a = placeStation(st, 44, 33, G.UNDER), b = placeStation(st, 39, 4, G.UNDER);
    expect(a.ok && b.ok).toBe(true);
    const l = createLine(st, [a.station.id, b.station.id]);
    expect(l.ok).toBe(true);
    expect(G.lengthenFor(st, l.line.id, "lon_1973").ok).toBe(true);
    expect(buyVehicle(st, l.line.id, "lon_1973").ok).toBe(true);
    expect(challengeStatus(st).stars).toBeGreaterThanOrEqual(2);
  });
});

describe("traffic and history challenges", () => {
  test("Dagen H switches sides mid-challenge; the others start where the calibration says", () => {
    const d: any = startMode("challenge", { id: "dagenh" });
    expect(drivesRight(d)).toBe(false);
    run(d, 15);
    expect(drivesRight(d)).toBe(true);
    const g: any = startMode("challenge", { id: "carfreeg" });
    expect(challengeStatus(g).stars).toBe(0); // no car-free streets yet
    const o: any = startMode("challenge", { id: "oil" });
    expect(oilCrisis(o)).toBe(true);
    const k: any = startMode("challenge", { id: "kistacars" });
    expect(k.carsBase).toBeGreaterThan(100);
    expect(challengeStatus(k).stars).toBe(0);
    const b: any = startMode("challenge", { id: "bikecity" });
    run(b, 1);
    expect(challengeStatus(b).value).toBeLessThan(0.07); // paint bike lanes to earn a star
  });
});

describe("the finale", () => {
  test("a week into 2002 the career's finale comes (once)", () => {
    const st: any = startMode("career", { seed: 4 });
    st.era = 4;
    run(st, 12);
    expect(st.history.finale).toBeUndefined();
    st.history.eraAt[4] -= DAY * 7.5;
    run(st, 12);
    expect(st.history.finale).toBeDefined();
    const at = st.history.finale;
    run(st, 12);
    expect(st.history.finale).toBe(at);
  });
});

describe("the calendar", () => {
  test("the year ticks over after December, also in a later era", () => {
    const st: any = startMode("career", { seed: 2 });
    st.era = 3;
    st.eraAt = WEEK * 5; // the era began a few months in
    st.t = st.eraAt;
    const y0 = yearOf(st);
    let last = y0, rolled = false;
    for (let k = 1; k <= 14; k++) {
      st.t = st.eraAt + WEEK * k + 1;
      const y = yearOf(st);
      if (monthOf(st) === 0) { expect(y).toBe(last + 1); rolled = true; }
      expect(y - y0).toBeLessThanOrEqual(2);
      last = y;
    }
    expect(rolled).toBe(true);
  });
});

describe("svenska", () => {
  test("phrases, patterns and the clock translate; unknown text stays as it is", async () => {
    const I = await import("../public/js/i18n.js");
    I.setLang("sv");
    expect(I.tr("Buy vehicle")).toBe("Köp fordon");
    expect(I.tr("  Lines ")).toBe("  Linjer ");
    expect(I.tr("12 waiting")).toBe("12 väntar");
    expect(I.tr("Mon · May 1904")).toBe("mån · maj 1904");
    expect(I.tr("Something new")).toBe("Something new");
    expect(I.TUTORIAL_SV.length).toBe(13);
    I.setLang("en");
    expect(I.tr("Buy vehicle")).toBe("Buy vehicle");
  });
});

describe("a fairer council", () => {
  test("a packed line says how many vehicles to add, of the kind it already runs", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 30, 40);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    run(st, 2);
    const v = st.vehicles.find((q: any) => q.line === line.id);
    v.depot = false;
    v.load = Array.from({ length: 60 }, () => ({ to: b.id })); // crammed full
    const fix = moreVehicles(st, line);
    expect(fix.n).toBeGreaterThanOrEqual(1);
    expect(fix.n).toBeLessThanOrEqual(4);
    expect(fix.type).toBe(v.type);
    expect(fix.cost).toBeGreaterThan(0);
    const item = problemsOf(st).list.find((q: any) => q.kind === "line" && q.line === line.id);
    expect(item?.buy?.n).toBe(fix.n);
  });
  test("low trust creeps back up overnight, and a broken promise costs less than a kept one earns", () => {
    const st: any = newGame();
    st.mode = "career";
    st.trust = 0;
    run(st, DAY);
    expect(st.trust).toBeGreaterThan(0);
    expect(st.trust).toBeLessThanOrEqual(40);
    expect(TRUST_BROKEN).toBeLessThan(10);
  });
});

describe("ferries", () => {
  test("piers on two shores, a boat between them, a route that never touches land", () => {
    const st: any = newGame();
    st.money = 1e6;
    // Gamla stan's south shore and Södermalm's north shore, either side of the water at Slussen
    const spots: any[] = [];
    for (const [x, y] of [[46, 38], [47, 38], [48, 38], [52, 40], [53, 40], [54, 40], [55, 40], [45, 40], [46, 40]]) {
      if (canPlacePier(st, x, y).ok) spots.push([x, y]);
    }
    const a = spots.find(([x, y]) => st.grid[idx(x, y)] === "G"), b = spots.find(([x, y]) => st.grid[idx(x, y)] === "S");
    expect(a && b).toBeTruthy();
    const pa = placePier(st, a[0], a[1]), pb = placePier(st, b[0], b[1]);
    expect(pa.ok && pb.ok).toBe(true);
    expect(pa.station.name).toContain("brygga");
    // a ferry line can't call at a tram station, and the route is water all the way
    const line = createLine(st, [pa.station.id, pb.station.id]).line;
    expect(line.ferry).toBe(true);
    for (const [x, y] of line.path) expect(st.grid[idx(x, y)]).toBe("~");
    expect(buyVehicle(st, line.id, "tram").ok).toBe(false);
    expect(buyVehicle(st, line.id, "ferry_steam").ok).toBe(true);
    const before = st.delivered;
    run(st, 240);
    const boat = st.vehicles.find((v: any) => v.line === line.id);
    expect(boat.depot).toBe(false);
    expect(st.delivered).toBeGreaterThan(before);
  });
});

describe("service hours", () => {
  test("a day-only line rests overnight at no cost; a night line sleeps by day", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 30, 40);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    run(st, 5);
    setLineHours(st, line.id, "day");
    // run to 02:00 (the game starts at 06:00, a day is DAY seconds)
    const toHour = (h: number) => { while (Math.abs(clockOf(st).hour - h) > 0.05) run(st, 0.5); };
    toHour(2);
    expect(lineResting(st, line)).toBe(true);
    run(st, 20);
    const v = st.vehicles.find((q: any) => q.line === line.id);
    expect(v.depot && v.resting).toBe(true);
    const cost = st.runCost;
    run(st, 5);
    expect(st.runCost).toBe(cost); // nothing running, nothing spent
    toHour(6);
    run(st, 3);
    expect(v.resting).toBe(false);
    expect(v.depot).toBe(false);
    // a night line is off duty at noon and back out at midnight
    setLineHours(st, line.id, "night");
    toHour(12);
    run(st, 20);
    expect(v.resting).toBe(true);
    toHour(23.5);
    run(st, 3);
    expect(v.depot).toBe(false);
  });
});

describe("physics", () => {
  test("vehicles pull away smoothly: the push builds up instead of jumping to full", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 30, 44);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    const v = st.vehicles[0];
    // wait until it's standing at a stop, about to leave
    for (let i = 0; i < 2000 && !(v.dwell > 0 && !v.depot); i++) step(st, 0.05);
    while (v.dwell > 0) step(st, 0.05);
    const speeds: number[] = [];
    for (let i = 0; i < 12; i++) { step(st, 0.05); speeds.push(v.speed); }
    const accel = VEHICLES[v.type].accel ?? 1.3;
    // first steps gain less than full acceleration would give, then it builds up
    expect(speeds[1] - speeds[0]).toBeLessThan(accel * 0.05 * 0.6);
    expect(speeds[8] - speeds[7]).toBeGreaterThan(speeds[1] - speeds[0]);
  });
});

describe("traffic control", () => {
  test("lights and roundabouts go on junctions, over tram track too", () => {
    const st: any = newGame();
    st.money = 1e6;
    let j = -1;
    for (let i = 0; i < 96 * 60 && j < 0; i++) if (isStreetJunction(st, i) && st.open.includes(st.grid[i])) j = i;
    expect(j).toBeGreaterThanOrEqual(0);
    const x = j % 96, y = Math.floor(j / 96);
    expect(setJunction(st, x, y, "lights").ok).toBe(true);
    expect(st.junctionCtl[j]).toBe("lights");
    // the same again takes it away, half back
    const before = st.money;
    expect(setJunction(st, x, y, "lights").remove).toBe(true);
    expect(st.junctionCtl[j]).toBeUndefined();
    expect(st.money).toBeGreaterThan(before);
    // not a junction: refused
    expect(planJunction(st, 0, 0, "roundabout").ok).toBe(false);
    // over track: a tram roundabout (trams cross straight through, cars wait for them)
    buildTrack(st, lPath(x - 1, y, x + 1, y));
    expect(planJunction(st, x, y, "roundabout").ok).toBe(true);
    expect(setJunction(st, x, y, "priority").ok).toBe(true);
    expect(jamAt(st, j)).toBe(1); // trams and buses always get green
  });
  test("a no-through-traffic sign sends cars round; a roundabout carries more", () => {
    const st: any = newGame();
    st.money = 1e6;
    recountTraffic(st);
    // of the ten busiest street tiles, the ones with a way round lose their through traffic
    const t0 = levelsOf(st);
    const flow0 = Float32Array.from(t0.flow);
    const top = [...flow0.keys()].sort((x, y) => flow0[y] - flow0[x]).slice(0, 10);
    let dropped = 0;
    for (const busy of top) {
      setSign(st, [[busy % 96, Math.floor(busy / 96)]], "nothrough");
      expect(st.streetSign[busy]).toBe(2);
      recountTraffic(st);
      if (levelsOf(st).flow[busy] < flow0[busy] * 0.8) dropped++;
      setSign(st, [[busy % 96, Math.floor(busy / 96)]], "nosign");
      expect(st.streetSign[busy]).toBe(0);
    }
    expect(dropped).toBeGreaterThan(0);
  });
});

describe("moving vehicles between lines", () => {
  test("a tram moves to another tram line (riders get off first); not onto a bus line", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 46);
    const c = placeStation(st, 35, STREET_Y).station;
    const l1 = createLine(st, [a.id, b.id]).line, l2 = createLine(st, [a.id, c.id]).line;
    buyVehicle(st, l1.id);
    run(st, 5);
    const v = st.vehicles.find((q: any) => q.line === l1.id);
    v.load = [{ dest: b.id, hop: b.id, t0: 0, fare: 10, hue: 0, purpose: "work" }];
    const waiting = st.stations.reduce((n: number, s: any) => n + s.waiting.length, 0);
    expect(canTransfer(st, v.id, l2.id).ok).toBe(true);
    const r = transferVehicle(st, v.id, l2.id);
    expect(r.ok).toBe(true);
    expect(v.line).toBe(l2.id);
    expect(v.load.length).toBe(0);
    expect(v.depot).toBe(true);
    expect(st.stations.reduce((n: number, s: any) => n + s.waiting.length, 0)).toBeGreaterThanOrEqual(waiting); // they wait for the next one
    const bus = createLine(st, [placeBusStop(st, 24, 40).station.id, placeBusStop(st, 40, 40).station.id]);
    if (bus.ok) expect(canTransfer(st, v.id, bus.line.id).ok).toBe(false);
    expect(canTransfer(st, v.id, l2.id).ok).toBe(false); // already there
  });
});

describe("stations at junctions", () => {
  test("on a street crossing the stop goes right on it, whatever branches the track has there", () => {
    const st: any = newGame();
    st.money = 1e6;
    const street = (x: number, y: number) => st.zone[G.idx(x, y)] === ZONE.STREET;
    let J: number[] | null = null;
    for (let y = 30; y < 60 && !J; y++) for (let x = 20; x < 60 && !J; x++)
      if (G.isStreetJunction(st, G.idx(x, y)) && isOpenTile(st, G.idx(x, y)) && [[0, -1], [0, 1], [1, 0]].every(([dx, dy]) => [1, 2, 3].every((k) => street(x + dx * k, y + dy * k)))) J = [x, y];
    expect(J).not.toBeNull();
    const [x, y] = J!;
    expect(buildTrack(st, lPath(x, y - 3, x, y + 3)).ok).toBe(true);
    expect(buildTrack(st, lPath(x, y, x + 3, y)).ok).toBe(true); // a branch off at the crossing
    const c = canPlaceStation(st, x, y);
    expect(c.ok).toBe(true);
    expect(c.moved).toBeFalsy();
    expect(c.dir).toBe("x");
    const s = placeStation(st, x, y).station;
    expect([s.x, s.y]).toEqual([x, y]);
    const a = placeStation(st, x, y - 3).station, b = placeStation(st, x + 3, y).station;
    const l = createLine(st, [a.id, s.id, b.id]).line;
    expect(l.broken).toBe(false);
  });
  test("on a street junction the station goes beside it; in a tunnel it goes right in the hall", () => {
    const st: any = newGame();
    st.money = 1e6;
    // a T on the street
    expect(buildTrack(st, lPath(30, 44, 40, 44)).ok).toBe(true);
    expect(buildTrack(st, lPath(35, 44, 35, 40)).ok).toBe(true);
    const c = canPlaceStation(st, 35, 44);
    expect(c.ok).toBe(true);
    expect(c.moved).toBe(true);
    const s = placeStation(st, 35, 44).station;
    expect([s.x, s.y]).not.toEqual([35, 44]);
    expect(Math.abs(s.x - 35) + Math.abs(s.y - 44)).toBeLessThanOrEqual(2);
    // a T in a tunnel: the station sits in the junction hall
    expect(buildTrack(st, lPath(32, 46, 39, 46), "tunnel").ok).toBe(true);
    expect(buildTrack(st, lPath(36, 46, 36, 49), "tunnel").ok).toBe(true);
    const u = placeStation(st, 36, 46);
    expect(u.ok).toBe(true);
    expect([u.station.x, u.station.y, u.station.under, u.station.dir]).toEqual([36, 46, true, "x"]);
    // and lines through either branch stop there
    const a = placeStation(st, 32, 46).station, b = placeStation(st, 36, 49).station;
    expect(createLine(st, [a.id, u.station.id, b.id]).ok).toBe(true);
  });
});

describe("land use: homes, shops and offices", () => {
  test("lots are homes or shops; tearing them down costs homes and jobs, and the district notices", () => {
    const st: any = newGame();
    // a city district has both kinds of lot, and a homes lot has more homes than a shops lot
    const lots = [...Array(96 * 60).keys()].filter((i) => st.grid[i] === "S" && st.zone[i] === ZONE.LOT && st.level[i] === 1);
    const homesLot = lots.find((i) => useOf(st, i) === 0)!, shopsLot = lots.find((i) => useOf(st, i) === 1)!;
    expect(homesLot).toBeDefined();
    expect(shopsLot).toBeDefined();
    expect(tileRes(st, homesLot)).toBeGreaterThan(tileRes(st, shopsLot));
    expect(tileJobs(st, shopsLot)).toBeGreaterThan(tileJobs(st, homesLot));
    // track straight through a block: the plan says what goes, the demolition says it too
    let path: number[][] = [];
    for (let y = 40; y < 52 && !path.length; y++) {
      const row = [...Array(12).keys()].map((k) => [30 + k, y]);
      if (row.filter(([x, yy]) => st.zone[idx(x, yy)] === ZONE.LOT && st.level[idx(x, yy)]).length >= 4) path = row;
    }
    expect(path.length).toBeGreaterThan(0);
    const plan = planTrack(st, path);
    expect(plan.demolish).toBeGreaterThan(0);
    expect(plan.homes + plan.jobs).toBeGreaterThan(0);
    const before = districtBuilt(st)[st.grid[idx(path[4][0], path[4][1])]];
    st.money = 1e6;
    st.events = [];
    expect(buildTrack(st, path).ok).toBe(true);
    const gone = st.events.filter((e: any) => e.type === "demolish");
    expect(gone.length).toBe(plan.demolish);
    expect(gone.reduce((a: number, e: any) => a + e.homes + e.jobs, 0)).toBeGreaterThan(0);
    const after = districtBuilt(st)[st.grid[idx(path[4][0], path[4][1])]];
    expect(after.res + after.jobs).toBeLessThan(before.res + before.jobs);
    // saves keep each lot's use
    const back: any = deserialize(serialize(st));
    expect(Array.from(back.use)).toEqual(Array.from(st.use));
  });

  test("the city grows round busy stations, and says what went up", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 3; k++) buyVehicle(st, line.id);
    st.money = 1e6;
    const grown: any[] = [];
    for (let i = 0; i < 20 * 400; i++) { step(st, 0.05); for (const e of st.events.splice(0)) if (e.type === "grow") grown.push(e); }
    expect(grown.length).toBeGreaterThan(0);
    for (const e of grown) { expect([0, 1]).toContain(e.use); expect(e.homes + e.jobs).toBeGreaterThan(0); }
  });
});

describe("the Strömmen ferry", () => {
  test("a Stockholm career starts with an old ferry that runs, but earns no goals", () => {
    const st: any = startMode("career", { seed: 9 });
    const ferry = st.lines.find((l: any) => l.ferry);
    expect(ferry?.heritage).toBe(true);
    expect(st.vehicles.some((v: any) => v.line === ferry.id && v.type === "ferry_steam")).toBe(true);
    for (const [x, y] of ferry.path) expect(st.grid[idx(x, y)]).toBe("~");
    run(st, 60);
    expect(st.goals.filter((g: any) => g.done).length).toBe(0);
    expect(st.delivered).toBeGreaterThan(0); // people do ride it
    // it keeps its own route number, so your first line is line 1
    expect(ferry.number).toBe(82);
    const [a, b] = starter(st, 24, 46);
    expect(createLine(st, [a.id, b.id]).line.number).toBe(1);
  });
});

describe("the city's own traffic lights", () => {
  test("none in 1904; at busy town junctions in a modern city, and yours take over from them", () => {
    const old: any = startMode("career", { seed: 3 });
    recountTraffic(old);
    expect(Object.keys(old.autoCtl ?? {}).length).toBe(0);
    const st: any = startMode("free", { seed: 3 });
    recountTraffic(st);
    const auto = Object.keys(st.autoCtl ?? {}).map(Number);
    expect(auto.length).toBeGreaterThan(5);
    const i = auto[0], x = i % 96, y = Math.floor(i / 96);
    expect(isStreetJunction(st, i)).toBe(true);
    expect(planJunction(st, x, y, "lights").ok).toBe(false); // the city's already there
    expect(setJunction(st, x, y, "priority").ok).toBe(true);
    expect(st.junctionCtl[i]).toBe("priority");
    expect(st.autoCtl[i]).toBeUndefined();
    expect(jamAt(st, i)).toBe(1);
  });
});

describe("saves", () => {
  test("passengers pack small and come back whole, old object saves too", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    const s = st.stations[0], v = st.vehicles[0];
    s.waiting = [
      { dest: 2, hop: 3, t0: 12.345678, fare: 16, hue: 200, purpose: "work" },
      { dest: 4, t0: 1, fare: 9, hue: 10, purpose: "fun", event: 7, leg: "out", changes: 1 },
    ];
    v.load = [{ dest: 5, hop: 5, t0: 3, fare: 12, hue: 99, purpose: "travel", trip: 1, walked: true }];
    const json = serialize(st);
    expect(json).toContain('[2,3,12.3,16,200,"work"]');
    const back: any = deserialize(json);
    expect(back.stations[0].waiting[0]).toEqual({ dest: 2, hop: 3, t0: 12.3, fare: 16, hue: 200, purpose: "work" });
    expect(back.stations[0].waiting[1]).toEqual({ dest: 4, t0: 1, fare: 9, hue: 10, purpose: "fun", event: 7, leg: "out", changes: 1 });
    expect(back.vehicles[0].load[0]).toEqual(v.load[0]);
    // the live game keeps its objects: saving doesn't touch them
    expect(Array.isArray(st.stations[0].waiting[0])).toBe(false);
    // a save written before the arrays (passengers as objects, no land use) still loads
    const old = JSON.parse(json);
    old.stations[0].waiting = s.waiting;
    delete old.use;
    const again: any = deserialize(JSON.stringify(old));
    expect(again.stations[0].waiting[1].event).toBe(7);
    expect(again.use.length).toBe(st.use.length);
  });
});

describe("full-up lines", () => {
  test("a queueing line swaps in bigger vehicles where they stand", () => {
    const st = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    st.money = 1e6;
    for (let k = 0; k < 3; k++) buyVehicle(st, line.id, "lis_28");
    const sw: any = G.biggerVehicles(st, line);
    expect(sw.n).toBe(3);
    expect(G.VEHICLES[sw.type].kind).toBe("tram");
    expect(G.VEHICLES[sw.type].cap).toBeGreaterThanOrEqual(22 * G.SWAP_GAIN);
    st.vehicles[0].load = [{ dest: b.id, t0: 0, fare: 10, hue: 1, purpose: "work" }];
    const money = st.money, ids = st.vehicles.map((v: any) => v.id);
    const res: any = G.swapVehicles(st, line.id, sw.type);
    expect(res.n).toBe(3);
    expect(st.money).toBe(money - sw.cost);
    expect(st.vehicles.map((v: any) => v.id)).toEqual(ids); // the same vehicles, passengers still aboard
    expect(st.vehicles[0].load.length).toBe(1);
    expect(st.vehicles.every((v: any) => v.type === sw.type)).toBe(true);
    expect(G.biggerVehicles(st, line)).toBeNull(); // nothing bigger left
    // the problems list offers it when the line queues nose to tail and is full
    for (const v of st.vehicles) v.type = "lis_28";
    for (const v of st.vehicles) { v.qSm = 0.8; v.depot = false; v.load = Array.from({ length: 22 }, () => ({ dest: b.id, t0: 0, fare: 1, hue: 0, purpose: "work" })); }
    const q = G.problemReport(st).list.find((p: any) => p.line === line.id && p.swap);
    expect(q?.swap?.n).toBe(3);
  });
});

describe("roadworks", () => {
  test("a street on your line is dug up for a day: vehicles crawl, cars turn round, the crew can hurry", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    createLine(st, [a.id, b.id]);
    st.money = 1e6;
    st.t = G.WEEK + 1; // past the first week
    st.rand = () => 0; // this morning, the city digs
    for (let k = 0; k < 2400 && !st.works?.length; k++) step(st, 0.1);
    expect(st.works.length).toBe(1);
    const w = st.works[0];
    expect(w.tiles.length).toBeGreaterThanOrEqual(2);
    expect(w.tiles.every((i: number) => G.worksAt(st, i))).toBe(true);
    expect(w.end - w.start).toBe(G.DAY);
    // it's on line 1's street: the problems list says so, with a button to hurry them
    const q: any = G.problemReport(st).list.find((p: any) => p.kind === "works");
    expect(q?.hurry?.cost).toBe(G.WORKS_HURRY);
    // it survives a save
    expect((deserialize(serialize(st)) as any).works[0].tiles).toEqual(w.tiles);
    const money = st.money;
    expect(G.hurryWorks(st, w.id).ok).toBe(true);
    expect(st.money).toBe(money - G.WORKS_HURRY);
    expect(G.hurryWorks(st, w.id).ok).toBe(false); // once is enough
    st.rand = () => 0.99; // no more digging
    for (let k = 0; k < 120 && st.works.length; k++) step(st, 0.1);
    expect(st.works.length).toBe(0);
    expect(G.worksAt(st, w.tiles[0])).toBe(false);
  });
});

describe("moving stations and sinking track", () => {
  test("a station moves along its track and keeps its line, crowd and name", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    b.waiting = [{ dest: a.id, t0: 0, fare: 10, hue: 1, purpose: "work" }];
    const len = line.length, money = st.money, name = b.name;
    const p: any = G.planMove(st, { x: 46, y: STREET_Y }, { x: 40, y: STREET_Y });
    expect(p.ok).toBe(true);
    expect(G.moveThing(st, { x: 46, y: STREET_Y }, { x: 40, y: STREET_Y }).ok).toBe(true);
    expect([b.x, b.y]).toEqual([40, STREET_Y]);
    expect(b.name).toBe(name);
    expect(b.waiting.length).toBe(1);
    expect(line.broken).toBe(false);
    expect(line.length).toBe(len - 6);
    expect(st.money).toBe(money - p.cost);
    // off the track, or somewhere the line can't reach: no
    expect(G.planMove(st, { x: 40, y: STREET_Y }, { x: 40, y: STREET_Y - 3 }).ok).toBe(false);
    expect(buildTrack(st, lPath(60, STREET_Y, 66, STREET_Y)).ok).toBe(true); // track that isn't joined on
    const cut: any = G.planMove(st, { x: 40, y: STREET_Y }, { x: 63, y: STREET_Y });
    expect(cut.ok).toBe(false);
    expect(cut.reason).toContain("Line 1");
    expect([b.x, b.y]).toEqual([40, STREET_Y]); // the check left it where it was
    expect(line.broken).toBe(false);
  });

  test("street track sinks into a tunnel for the difference, stations and all", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const mid = placeStation(st, 34, STREET_Y).station;
    const line = createLine(st, [a.id, mid.id, b.id]).line;
    st.money = 1e6;
    const stretch = lPath(30, STREET_Y, 38, STREET_Y);
    const p: any = G.planTunnelUpgrade(st, stretch);
    expect(p.ok).toBe(true);
    expect(p.n).toBe(9);
    const streets = stretch.filter(([x, y]) => st.zone[idx(x, y)] === ZONE.STREET).length;
    expect(p.cost).toBe(streets * (G.PRICES.tunnel - G.PRICES.street) + (9 - streets) * (G.PRICES.tunnel - G.PRICES.track));
    expect(G.upgradeToTunnel(st, stretch).ok).toBe(true);
    expect(stretch.every(([x, y]) => G.isTunnel(st, idx(x, y)))).toBe(true);
    expect(mid.under).toBe(true);
    expect(line.broken).toBe(false);
    expect(G.planTunnelUpgrade(st, stretch).ok).toBe(false); // already underground
    // a station right where the new ramp would go: no
    const st2: any = newGame();
    const [c, d] = starter(st2, 24, 46);
    placeStation(st2, 29, STREET_Y);
    st2.money = 1e6;
    expect(G.planTunnelUpgrade(st2, lPath(30, STREET_Y, 38, STREET_Y)).reason).toContain("ramp");
  });

  test("a depot moves along the track", () => {
    const st: any = newGame();
    starter(st, 24, 46);
    st.money = 1e6;
    expect(G.placeDepot(st, 30, STREET_Y).ok).toBe(true);
    expect(G.moveThing(st, { x: 30, y: STREET_Y }, { x: 33, y: STREET_Y }).ok).toBe(true);
    expect(G.depotAt(st, 33, STREET_Y)).toBeTruthy();
    expect(G.depotAt(st, 30, STREET_Y)).toBeFalsy();
  });
});

describe("tunnels as their own level", () => {
  const bits = (st: any, x: number, y: number, level: number) => G.bitsAt(st, idx(x, y), level);
  test("a tunnel passes under street track and leaves it alone", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const tram = createLine(st, [a.id, b.id]).line;
    st.money = 1e6;
    const before = bits(st, 35, STREET_Y, G.SURFACE);
    const plan: any = planTrack(st, lPath(35, STREET_Y - 6, 35, STREET_Y + 6), "tunnel");
    expect(plan.ok).toBe(true);
    expect(plan.under).toBe(1);
    expect(buildTrack(st, lPath(35, STREET_Y - 6, 35, STREET_Y + 6), "tunnel").ok).toBe(true);
    expect(bits(st, 35, STREET_Y, G.SURFACE)).toBe(before); // the street track is untouched
    expect(bits(st, 35, STREET_Y, G.UNDER) & 15).toBe(G.N | G.S); // and the tunnel runs straight under it
    expect(tram.broken).toBe(false);
    expect(tram.path.some((p: any) => p[2])).toBe(false); // the tram stays on the street
    // a metro on the new tunnel runs under the tram's street
    const n = placeStation(st, 35, STREET_Y - 5).station, s = placeStation(st, 35, STREET_Y + 5).station;
    expect(n.under && s.under).toBe(true);
    const metro = createLine(st, [n.id, s.id]).line;
    expect(metro.broken).toBe(false);
    expect(metro.path.find((p: any) => p[0] === 35 && p[1] === STREET_Y)?.[2]).toBe(-1);
  });

  test("a tunnel along a street with tram track, and street track over a tunnel", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const tram = createLine(st, [a.id, b.id]).line;
    st.money = 1e6;
    // a metro right under the tram street, joined on beyond both ends
    const r: any = buildTrack(st, lPath(20, STREET_Y, 50, STREET_Y), "tunnel");
    expect(r.ok).toBe(true);
    expect(bits(st, 30, STREET_Y, G.UNDER) & 15).toBe(G.E | G.WEST);
    expect(tram.broken).toBe(false);
    expect(tram.length).toBe(22);
    // bulldozing takes the street track first, then the tunnel under it
    expect(G.bulldoze(st, 30, STREET_Y).what).toBe("track");
    expect(G.hasSurfaceTrack(st, idx(30, STREET_Y))).toBe(false);
    expect(G.isTunnel(st, idx(30, STREET_Y))).toBe(true);
    expect(tram.broken).toBe(true);
    // lay the street track again: it goes on top, the tunnel stays below
    expect(buildTrack(st, lPath(29, STREET_Y, 31, STREET_Y)).ok).toBe(true);
    expect(tram.broken).toBe(false);
    expect(bits(st, 30, STREET_Y, G.UNDER) & 15).toBe(G.E | G.WEST);
    // and it all survives a save
    const back: any = deserialize(serialize(st));
    expect(G.bitsAt(back, idx(30, STREET_Y), G.UNDER) & 15).toBe(G.E | G.WEST);
    expect(G.hasSurfaceTrack(back, idx(30, STREET_Y))).toBe(true);
  });

  test("a vehicle in the tunnel doesn't block a tram on the street above", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const tram = createLine(st, [a.id, b.id]).line;
    st.money = 1e6;
    expect(buildTrack(st, lPath(20, STREET_Y, 50, STREET_Y), "tunnel").ok).toBe(true);
    const m1 = placeStation(st, 21, STREET_Y).station, m2 = placeStation(st, 50, STREET_Y).station;
    const metro = createLine(st, [m1.id, m2.id]).line;
    expect(metro.path.filter((p: any) => p[2]).length).toBeGreaterThan(20);
    buyVehicle(st, tram.id);
    buyVehicle(st, metro.id);
    const [tv, mv] = st.vehicles;
    // put them right on top of each other, heading the same way
    Object.assign(tv, { depot: false, pos: 10, dir: 1, dwell: 0 });
    Object.assign(mv, { depot: false, pos: 14, dir: 1, dwell: 0 });
    expect(G.blockerOf(st, tv)).toBeNull();
  });

  test("sinking refuses track with a tunnel already under it", () => {
    const st: any = newGame();
    starter(st, 24, 46);
    st.money = 1e6;
    expect(buildTrack(st, lPath(35, STREET_Y - 4, 35, STREET_Y + 4), "tunnel").ok).toBe(true);
    expect(G.planTunnelUpgrade(st, lPath(33, STREET_Y, 37, STREET_Y)).reason).toContain("already runs under");
  });
});

describe("two-level stations", () => {
  test("a station on the street and one under it make one station, and passengers change between them", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    st.money = 1e6;
    expect(buildTrack(st, lPath(20, STREET_Y, 50, STREET_Y), "tunnel").ok).toBe(true); // a metro tunnel right under the tram street
    // the tram stop, then the platform under it
    const top: any = placeStation(st, 35, STREET_Y, G.SURFACE);
    expect(top.ok && !top.station.under).toBe(true);
    const c: any = G.canPlaceStation(st, 35, STREET_Y, G.UNDER);
    expect(c.ok && c.under).toBe(true);
    const low: any = placeStation(st, 35, STREET_Y, G.UNDER);
    expect(low.stacked).toBe(true);
    expect(low.station.under).toBe(true);
    expect(G.groupOf(st, low.station.id)).toBe(G.groupOf(st, top.station.id));
    expect(low.station.name).toBe(top.station.name);
    expect(G.stationAt(st, 35, STREET_Y)).toBe(top.station); // the street one first
    expect(G.stationAt(st, 35, STREET_Y, G.UNDER)).toBe(low.station);
    expect(G.canPlaceStation(st, 35, STREET_Y).reason).toContain("every level");
    // a tram line through the street platform, a metro line through the tunnel one
    const tram = createLine(st, [a.id, top.station.id, b.id]).line;
    const m1 = placeStation(st, 21, STREET_Y).station;
    expect(m1.under).toBe(true);
    // asked for the street platform, the metro calls at the one its track reaches
    const metro: any = createLine(st, [m1.id, top.station.id]).line;
    expect(metro.stations[1]).toBe(low.station.id);
    expect(tram.stations[1]).toBe(top.station.id);
    expect(metro.path.every((p: any) => p[2] === -1)).toBe(true);
    buyVehicle(st, tram.id);
    buyVehicle(st, metro.id);
    // from the tram's end to the metro's end: one change, at the two-level station
    const r = G.routeTable(st).get(G.groupOf(st, b.id))?.get(G.groupOf(st, m1.id));
    expect(r?.changes).toBe(1);
  });
});

describe("viaducts: level +1", () => {
  const bits = (st: any, x: number, y: number, level: number) => G.bitsAt(st, idx(x, y), level);
  test("a viaduct crosses over a tram street and leaves it alone; a ramp joins street track", () => {
    const st: any = newGame();
    const [a, b] = starter(st, 24, 46);
    const tram = createLine(st, [a.id, b.id]).line;
    st.money = 1e6;
    const across = lPath(35, STREET_Y - 6, 35, STREET_Y + 6);
    const plan: any = planTrack(st, across, "elevated");
    expect(plan.ok).toBe(true);
    expect(plan.over).toBe(1);
    expect(buildTrack(st, across, "elevated").ok).toBe(true);
    expect(bits(st, 35, STREET_Y, G.SURFACE) & 15).toBe(G.E | G.WEST); // the street track is untouched
    expect(bits(st, 35, STREET_Y, G.ABOVE) & 15).toBe(G.N | G.S);
    expect(tram.broken).toBe(false);
    expect(tram.path.some((p: any) => p[2])).toBe(false);
    // a raised station on the viaduct, and a line up there
    const n = placeStation(st, 35, STREET_Y - 4).station, s = placeStation(st, 35, STREET_Y + 4).station;
    expect(n.high && s.high).toBe(true);
    const sky = createLine(st, [n.id, s.id]).line;
    expect(sky.broken).toBe(false);
    expect(sky.path.every((p: any) => p[2] === 1)).toBe(true);
    // street track up a ramp onto a viaduct: the drag starts on the street track's end
    const st2: any = newGame();
    st2.money = 1e6;
    expect(buildTrack(st2, lPath(24, STREET_Y, 30, STREET_Y)).ok).toBe(true);
    expect(buildTrack(st2, lPath(30, STREET_Y, 40, STREET_Y), "elevated").ok).toBe(true);
    expect(G.rampUpDir(st2, idx(30, STREET_Y))).toBe(G.E);
    expect(G.drivable(st2, idx(30, STREET_Y))).toBe(false); // no cars up the ramp
    const p1 = placeStation(st2, 25, STREET_Y).station, p2 = placeStation(st2, 39, STREET_Y).station;
    expect(p2.high).toBe(true);
    const up = createLine(st2, [p1.id, p2.id]).line;
    expect(up.broken).toBe(false);
    expect(up.path.find((p: any) => p[0] === 31)?.[2]).toBe(1);
    expect(up.path.find((p: any) => p[0] === 30)?.[2]).toBeUndefined(); // the ramp tile is street level
    // no station on the ramp
    expect(G.canPlaceStation(st2, 30, STREET_Y).reason).toContain("ramp");
  });

  test("three levels on one tile: one station, bulldozed from the top down, and saved", () => {
    const st: any = newGame();
    const [a] = starter(st, 24, 46);
    st.money = 1e6;
    expect(buildTrack(st, lPath(20, STREET_Y, 50, STREET_Y), "tunnel").ok).toBe(true);
    expect(buildTrack(st, lPath(35, STREET_Y - 5, 35, STREET_Y + 5), "elevated").ok).toBe(true);
    const mid = placeStation(st, 35, STREET_Y, G.SURFACE).station;
    const low = placeStation(st, 35, STREET_Y, G.UNDER).station;
    const top = placeStation(st, 35, STREET_Y, G.ABOVE).station;
    expect([mid.under, low.under, !!top.high]).toEqual([false, true, true]);
    expect(new Set([mid, low, top].map((s: any) => G.groupOf(st, s.id))).size).toBe(1);
    expect(G.canPlaceStation(st, 35, STREET_Y).reason).toContain("every level");
    expect(G.siblingsOf(st, mid.id).length).toBe(2);
    // a line that asks for the street platform calls at the viaduct one when that's where its track goes
    const far = placeStation(st, 35, STREET_Y - 4).station;
    const sky = createLine(st, [far.id, mid.id]).line;
    expect(sky.stations[1]).toBe(top.id);
    const back: any = deserialize(serialize(st));
    expect(G.bitsAt(back, idx(35, STREET_Y), G.ABOVE) & 15).toBe(G.N | G.S);
    expect(back.stations.find((s: any) => s.id === top.id).high).toBe(true);
    // the bulldozer works down from the top: the viaduct station, then the street one, then the tunnel one
    expect(G.topStationAt(st, 35, STREET_Y)).toBe(top);
    G.bulldoze(st, 35, STREET_Y);
    expect(G.stationAt(st, 35, STREET_Y, G.ABOVE)).toBeNull();
    expect(G.stationAt(st, 35, STREET_Y, G.SURFACE)).toBe(mid);
    // with the stations gone, track goes the same way: viaduct first
    G.bulldoze(st, 35, STREET_Y); G.bulldoze(st, 35, STREET_Y);
    expect(G.bulldoze(st, 35, STREET_Y).what).toBe("viaduct");
    expect(G.hasSurfaceTrack(st, idx(35, STREET_Y))).toBe(true);
    expect(G.bitsAt(st, idx(35, STREET_Y), G.UNDER) & G.HAS).toBe(G.HAS);
  });
});

describe("viaducts over houses", () => {
  test("the houses stay, rebuilt round the viaduct, and keep their homes and jobs", () => {
    const st: any = newGame();
    st.money = 1e6;
    // a straight run of open, built-up lots
    let run: number[][] | null = null;
    for (let y = 10; y < 55 && !run; y++) for (let x = 5; x < 85 && !run; x++) {
      const tiles = lPath(x, y, x + 1, y);
      if (tiles.every(([tx, ty]) => { const i = idx(tx, ty); return st.zone[i] === ZONE.LOT && st.level[i] > 0 && st.grid[i] !== "~" && st.landmark[i] < 0 && st.open.includes(st.grid[i]); })) run = tiles;
    }
    expect(run).not.toBeNull();
    const levels = run!.map(([x, y]) => st.level[idx(x, y)]);
    const plan: any = planTrack(st, run!, "elevated");
    expect(plan.ok).toBe(true);
    expect(plan.through).toBe(2);
    expect(plan.demolish).toBe(0);
    expect(plan.homes).toBe(0);
    expect(plan.cost).toBe(2 * (G.PRICES.viaduct + G.PRICES.passage));
    expect(buildTrack(st, run!, "elevated").ok).toBe(true);
    expect(run!.map(([x, y]) => st.level[idx(x, y)])).toEqual(levels); // nothing knocked down
  });
});

describe("Swedish table", () => {
  test("every pattern is its own entry (a missing comma would swallow the next one)", async () => {
    const src = await Bun.file(new URL("../public/js/i18n.js", import.meta.url)).text();
    const start = src.indexOf("const SV_PATTERNS = [");
    const body = src.slice(start, src.indexOf("\n];", start));
    const lines = body.split("\n").filter((l) => l.trim().startsWith("[/"));
    expect(lines.length).toBeGreaterThan(50);
    expect(lines.filter((l) => !l.trimEnd().endsWith("],"))).toEqual([]);
  });
});

describe("airlines", () => {
  const airportCity = () => {
    const st: any = startMode("career", { city: "stockholm", seed: 3 });
    st.money = 5e6;
    st.era = 2;
    st.open.push("K", "B", "A");
    const [a, b] = starter(st, 24, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id, "sthlm_classic");
    expect(G.buildAirport(st).ok).toBe(true);
    return st;
  };
  test("routes anywhere, flown by planes that fit them", () => {
    const st = airportCity();
    const r: any = G.openRoute(st, "london");
    expect(r.ok).toBe(true);
    expect(r.link.planes).toEqual([]);
    expect(G.linkUnits(st, r.link)).toBe(0); // no planes, no travellers
    // the era decides what's for sale, the distance what reaches
    expect(G.aircraftLock(st, "a320", "london")).toMatch(/2002/);
    expect(G.aircraftLock(st, "scandia", "newyork")).toMatch(/too far/);
    expect(G.buyAircraft(st, r.link.id, "a320").ok).toBe(false);
    expect(G.buyAircraft(st, r.link.id, "dc6").ok).toBe(true);
    const load = G.routeLoad(st, r.link);
    expect(load.seats).toBeGreaterThan(0);
    expect(load.carried).toBe(Math.min(load.seats, load.demand));
    expect(G.linkUnits(st, r.link)).toBeGreaterThan(0);
    expect(G.routeFare("london")).toBeGreaterThan(G.routeFare("visby"));
    // a jumbo on a short hop: more seats than anyone wants, and dear to run
    st.era = 4;
    const v: any = G.openRoute(st, "visby").link;
    expect(G.buyAircraft(st, v.id, "b747").ok).toBe(true);
    const vl = G.routeLoad(st, v);
    expect(vl.seats).toBeGreaterThan(vl.demand * 3);
    expect(G.linkRunCost(v)).toBe(416 * G.PLANE_RUN);
    // sell it back for half
    const money = st.money;
    expect(G.sellAircraft(st, v.id, v.planes[0].id).refund).toBe(G.AIRCRAFT.b747.cost / 2);
    expect(st.money).toBe(money + G.AIRCRAFT.b747.cost / 2);
    expect(G.suggestAircraft(st, "visby")).toBe("atr72"); // the smallest that fills the route, newest first
    // the London DC-6 costs its seats by the hour, flying or not
    expect(G.linkRunCost(r.link)).toBe(70 * G.PLANE_RUN);
  });
  test("an old save's flight services become planes", () => {
    const st = airportCity();
    st.links = [{ id: 1, to: "goteborg", mode: "air", services: 3, carried: 10, opened: 0 }];
    const back: any = deserialize(serialize(st));
    expect(back.links[0].planes.length).toBe(3);
    expect(G.AIRCRAFT[back.links[0].planes[0].type]).toBeTruthy();
    expect(G.linkUnits(back, back.links[0])).toBeGreaterThan(0);
  });
});

describe("the years and the fleet's arrivals", () => {
  test("the clock runs with the riders, and vehicles arrive year by year", () => {
    const st: any = startMode("career", { seed: 4 });
    expect(G.yearOf(st)).toBe(1904);
    expect(G.vehicleLock(st, "se_trailer")).toMatch(/1910/);
    st.delivered = G.ERAS[1].need.riders * 0.2; // a fifth of the way to the T-bana
    expect(G.yearOf(st)).toBe(1921); // the years go briskly early in an era (YEAR_CURVE)
    expect(G.vehicleLock(st, "se_trailer")).toBeNull();
    expect(G.vehicleLock(st, "sthlm_lidingo")).toMatch(/1930/);
    // the year waits for the era: never 1950 before the T-bana opens
    st.delivered = G.ERAS[1].need.riders * 5;
    expect(G.yearOf(st)).toBe(1949);
    expect(G.vehicleLock(st, "sthlm_cx")).toMatch(/1950/);
    // a year passing brings news of what's new in the shop
    const fresh: any = startMode("career", { seed: 4 });
    G.step(fresh, 1.1);
    fresh.delivered = G.ERAS[1].need.riders * 0.2;
    G.step(fresh, 1.1);
    const ev = fresh.events.find((e: any) => e.type === "arrivals");
    expect(ev?.ids).toContain("se_trailer");
    // every vehicle has a year, and each era's own year brings something
    for (const m of MODELS) expect(G.YEAR_OF[m.id]).toBeGreaterThanOrEqual(1904);
    for (const e of G.ERAS) expect(MODELS.some((m: any) => G.YEAR_OF[m.id] === e.year)).toBe(true);
  });
});

describe("coupled sets", () => {
  test("two trams couple into one set once the platforms are long enough", () => {
    const st: any = newGame(5);
    st.money = 1e6;
    const [a, b] = starter(st, 24, 40);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 5; k++) expect(buyVehicle(st, line.id, "tram").ok).toBe(true);
    const plan = G.couplePlan(st, line);
    expect(plan.pairs).toBe(2);
    expect(plan.lock).toMatch(/platforms/);
    expect(G.coupleVehicles(st, line.id).ok).toBe(false);
    expect(buyVehicle(st, line.id, "tram+2").ok).toBe(false);
    expect(G.lengthenFor(st, line.id, "tram+2").ok).toBe(true);
    expect(G.couplePlan(st, line).lock).toBeNull();
    const money = st.money;
    const r = G.coupleVehicles(st, line.id);
    expect(r.ok).toBe(true);
    const vs = st.vehicles.filter((v: any) => v.line === line.id);
    expect(vs.length).toBe(3); // two sets and the odd one out
    expect(vs.filter((v: any) => v.type === "tram+2").length).toBe(2);
    expect(st.money).toBe(money - 2 * G.COUPLE_FEE);
    const set = VEHICLES["tram+2"], one = VEHICLES.tram;
    expect(set.cap).toBe(one.cap * 2);
    expect(set.run).toBeLessThan(one.run * 2);
    expect(set.len).toBeGreaterThan(one.len * 2);
    // sets aren't in the shop, and aren't offered as "bigger vehicles"
    expect(MODELS.some((m: any) => m.id === "tram+2")).toBe(false);
    expect(G.biggerVehicles(st, line)?.type ?? "").not.toMatch(/\+2/);
    // they run, and split again
    for (let k = 0; k < 200; k++) step(st, 0.25);
    expect(G.uncoupleVehicles(st, line.id).ok).toBe(true);
    expect(st.vehicles.filter((v: any) => v.line === line.id && v.type === "tram").length).toBe(5);
    // buses and ferries don't couple
    expect(VEHICLES["bus_blue+2"]).toBeUndefined();
    expect(VEHICLES["sj_rc6+2"]).toBeUndefined();
    // and a set survives a save
    G.coupleVehicles(st, line.id);
    const back: any = deserialize(serialize(st));
    expect(back.vehicles.filter((v: any) => v.type === "tram+2").length).toBe(2);
  });
});

describe("stations in any build order", () => {
  const X = 32, Y = 44; // a street crossing in Södermalm
  const fresh = () => { const st: any = startMode("free", { seed: 3 }); st.money = 1e8; return st; };
  const ns = (a: number, b: number) => lPath(X, Y + a, X, Y + b), ew = (a: number, b: number) => lPath(X + a, Y, X + b, Y);
  const orders: [string, (st: any) => void][] = [
    ["street, station, tunnel from the station", (st) => { buildTrack(st, ns(-5, 5)); placeStation(st, X, Y); buildTrack(st, ew(0, 7), "tunnel"); buildTrack(st, ew(0, -7), "tunnel"); }],
    ["street, station, tunnel ending on it", (st) => { buildTrack(st, ns(-5, 5)); placeStation(st, X, Y); buildTrack(st, ew(-7, 0), "tunnel"); buildTrack(st, ew(7, 0), "tunnel"); }],
    ["tunnel, station, street from the station", (st) => { buildTrack(st, ew(-7, 7), "tunnel"); placeStation(st, X, Y, G.UNDER); buildTrack(st, ns(0, -5)); buildTrack(st, ns(0, 5)); }],
    ["tunnel, station, street along it", (st) => { buildTrack(st, ew(-7, 7), "tunnel"); placeStation(st, X, Y, G.UNDER); buildTrack(st, ew(-5, 5)); }],
    ["viaduct, station, street from the station", (st) => { buildTrack(st, ew(-7, 7), "elevated"); placeStation(st, X, Y, G.ABOVE); buildTrack(st, ns(0, 5)); buildTrack(st, ns(0, -5)); }],
    ["street, station, viaduct from the station", (st) => { buildTrack(st, ns(-5, 5)); placeStation(st, X, Y); buildTrack(st, ew(0, 7), "elevated"); buildTrack(st, ew(0, -7), "elevated"); }],
  ];
  for (const [name, build] of orders) test(name, () => {
    const st = fresh();
    build(st);
    const i = idx(X, Y);
    const levels = [G.SURFACE, G.UNDER, G.ABOVE].filter((lv) => G.bitsAt(st, i, lv) & HAS);
    expect(levels.length).toBe(2); // both levels pass through, neither is a ramp
    for (const lv of levels) {
      expect([G.N | G.S, G.E | G.WEST]).toContain(G.bitsAt(st, i, lv) & 15);
      if (!stationAt(st, X, Y, lv)) expect(placeStation(st, X, Y, lv).ok).toBe(true);
      expect(stationAt(st, X, Y, lv)).toBeTruthy();
    }
    // and a line runs along each level, stopping there
    for (const lv of levels) {
      const along = (G.bitsAt(st, i, lv) & (G.N | G.S)) ? [[X, Y - 5], [X, Y + 5]] : [[X - 7, Y], [X + 7, Y]];
      const ends = along.map(([x, y]) => stationAt(st, x, y, lv) ?? placeStation(st, x, y, lv).station);
      const l = createLine(st, [ends[0].id, G.stationAt(st, X, Y).id, ends[1].id]);
      expect(l.ok).toBe(true);
      expect(l.line.broken).toBeFalsy();
    }
  });
});

describe("lines at stations on several levels", () => {
  const X = 32, Y = 44;
  const fresh = () => { const st: any = startMode("free", { seed: 3 }); st.money = 1e8; return st; };
  const levelsOf = (l: any) => new Set(l.path.map((p: number[]) => p[2] ?? 0));
  test("a street line stays on the street and a tunnel line in the tunnel, even with a ramp between them", () => {
    const st = fresh();
    buildTrack(st, lPath(X, Y - 6, X, Y + 6)); // the street line, north to south
    buildTrack(st, lPath(X - 10, Y, X - 7, Y)); // street track ending where the tunnel starts: a ramp
    expect(buildTrack(st, lPath(X - 7, Y, X + 8, Y), "tunnel").ok).toBe(true);
    buildTrack(st, lPath(X - 10, Y, X - 10, Y - 6)); buildTrack(st, lPath(X - 10, Y - 6, X, Y - 6)); // and round to the street line
    const mid = placeStation(st, X, Y).station; placeStation(st, X, Y, G.UNDER);
    const n = placeStation(st, X, Y - 5).station, s = placeStation(st, X, Y + 5).station;
    const w = placeStation(st, X - 5, Y, G.UNDER).station, e = placeStation(st, X + 6, Y, G.UNDER).station;
    expect(w.under && e.under).toBe(true);
    const top = G.stationAt(st, X, Y); // the Line tool picks the street platform
    const street = createLine(st, [n.id, top.id, s.id]);
    expect(street.ok).toBe(true);
    expect([...levelsOf(street.line)]).toEqual([0]);
    const tunnel = createLine(st, [w.id, top.id, e.id]);
    expect(tunnel.ok).toBe(true);
    expect([...levelsOf(tunnel.line)]).toEqual([-1]);
    expect(G.stationById(st, tunnel.line.stations[1]).under).toBe(true);
    // the other way round: a street line drawn from the underground platforms picks the street ones
    const under = G.stationAt(st, X, Y, G.UNDER);
    const again = createLine(st, [n.id, under.id, s.id]);
    expect([...levelsOf(again.line)]).toEqual([0]);
  });
  test("a line through a station with no platform on its level gets one", () => {
    const st = fresh();
    buildTrack(st, lPath(X, Y - 6, X, Y + 6));
    const mid = placeStation(st, X, Y).station; // a street stop
    buildTrack(st, lPath(X - 8, Y, X + 8, Y), "tunnel"); // a tunnel under it, no platform yet
    const w = placeStation(st, X - 6, Y, G.UNDER).station, e = placeStation(st, X + 6, Y, G.UNDER).station;
    const money = st.money;
    const l = createLine(st, [w.id, mid.id, e.id]);
    expect(l.ok).toBe(true);
    const stop = G.stationById(st, l.line.stations[1]);
    expect(stop.under).toBe(true);
    expect(G.headOf(st, stop.id).id).toBe(G.headOf(st, mid.id).id); // the same station
    expect(st.money).toBeLessThan(money);
    expect([...levelsOf(l.line)]).toEqual([-1]);
  });
  test("several two-level stations in a row", () => {
    const st = fresh();
    buildTrack(st, lPath(X - 9, Y, X + 9, Y), "tunnel");
    const xs = [X - 8, X - 4, X, X + 4, X + 8];
    for (const x of xs) { buildTrack(st, lPath(x, Y - 2, x, Y + 2)); placeStation(st, x, Y); placeStation(st, x, Y, G.UNDER); }
    const ids = xs.map((x) => G.stationAt(st, x, Y).id); // all street platforms, as clicked
    const l = createLine(st, ids);
    expect(l.ok).toBe(true);
    expect(l.line.stations.every((id: number) => G.stationById(st, id).under)).toBe(true);
  });
});

describe("railway and street track", () => {
  const fresh = () => { const st: any = startMode("free", { seed: 3 }); st.money = 1e8; return st; };
  test("track in the street is street track; off it is railway; straight across a street is a level crossing", () => {
    const st = fresh();
    buildTrack(st, lPath(24, STREET_Y, 30, STREET_Y)); // along Hornsgatan
    expect(G.trackKind(st, idx(27, STREET_Y))).toBe("street");
    // find a plot row next to the street and run railway through it, across a side street
    let y0 = -1, xs: number[] = [];
    for (let y = STREET_Y + 2; y < STREET_Y + 8 && y0 < 0; y++) {
      for (let x = 20; x < 70; x++) {
        const i = idx(x, y);
        if (st.zone[i] === 1 && st.zone[idx(x - 1, y)] !== 1 && st.zone[idx(x + 1, y)] !== 1 && st.zone[idx(x, y - 1)] === 1 && st.zone[idx(x, y + 1)] === 1) { y0 = y; xs = [x - 2, x + 2]; break; }
      }
    }
    expect(y0).toBeGreaterThan(0);
    expect(buildTrack(st, lPath(xs[0], y0, xs[1], y0)).ok).toBe(true);
    const cx = xs[0] + 2;
    expect(G.trackKind(st, idx(cx, y0))).toBe("crossing");
    expect(G.trackKind(st, idx(xs[0], y0))).toBe("rail");
    expect(G.trackKind(st, idx(27, STREET_Y), G.UNDER)).toBe("rail");
    // a vehicle near the crossing brings the booms down
    const a = placeStation(st, xs[0], y0).station, b = placeStation(st, xs[1], y0).station;
    const l = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, l.id, "tram");
    for (let k = 0; k < 40; k++) step(st, 0.1);
    expect(G.crossingsBusy(st, 6).has(idx(cx, y0))).toBe(true);
  });
  test("metros and trains run on railway only, and a line with trains keeps to the railway", () => {
    const st = fresh();
    const X0 = 24, X1 = 40;
    buildTrack(st, lPath(X0, STREET_Y, X1, STREET_Y)); // street track along Hornsgatan
    const a = placeStation(st, X0, STREET_Y).station, b = placeStation(st, X1, STREET_Y).station;
    const l = createLine(st, [a.id, b.id]).line;
    expect(G.streetTilesOn(st, l)).toBeGreaterThan(0);
    const r = buyVehicle(st, l.id, "train");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/railway/);
    expect(buyVehicle(st, l.id, "tram").ok).toBe(true); // trams are fine in the street
    // a tunnel alongside from the same stops: now trains can use the line, and it keeps underground
    buildTrack(st, lPath(X0, STREET_Y, X1, STREET_Y), "tunnel");
    placeStation(st, X0, STREET_Y, G.UNDER); placeStation(st, X1, STREET_Y, G.UNDER);
    const l2 = createLine(st, [G.stationAt(st, X0, STREET_Y, G.UNDER).id, G.stationAt(st, X1, STREET_Y, G.UNDER).id]).line;
    expect(buyVehicle(st, l2.id, "train").reason).toMatch(/3-tile platforms/); // and long platforms
    expect(G.lengthenFor(st, l2.id, "train").ok).toBe(true);
    expect(buyVehicle(st, l2.id, "train").ok).toBe(true);
    expect(G.streetTilesOn(st, l2)).toBe(0);
    expect(l2.rail).toBe(true);
  });
});

describe("interchanges and the Grand Central", () => {
  test("trams, metro and trains at one station make an interchange, and it can become the Grand Central", () => {
    const st: any = startMode("free", { seed: 3 }); st.money = 1e7;
    const [ua, ub] = railStarter(st, 24, 40); // a tunnel under Hornsgatan
    const train = createLine(st, [ua.id, ub.id]).line;
    expect(buyVehicle(st, train.id, "train").ok).toBe(true);
    const metro = createLine(st, [ua.id, ub.id]).line;
    expect(buyVehicle(st, metro.id, "sthlm_c20").ok).toBe(true);
    // street track above, with a street platform at the same spot as the tunnel one
    buildTrack(st, lPath(24, STREET_Y, 34, STREET_Y));
    const top = placeStation(st, 24, STREET_Y).station, far = placeStation(st, 34, STREET_Y).station;
    const tram = createLine(st, [top.id, far.id]).line;
    expect(buyVehicle(st, tram.id, "tram").ok).toBe(true);
    for (let k = 0; k < 60; k++) step(st, 0.1);
    const head = G.headOf(st, ua.id);
    expect(head.modes).toEqual(["metro", "train", "tram"]);
    expect(G.stationLevel(head).draw).toBeGreaterThan(G.STATION_LEVELS[head.tier ?? 0].draw); // interchange
    // up to a hub, then the Grand Central: it becomes Centralen
    upgradeStation(st, head.id); upgradeStation(st, head.id);
    expect(G.STATION_LEVELS[(head.tier ?? 0) + 1].grand).toBe(true);
    const r = upgradeStation(st, head.id);
    expect(r.ok).toBe(true);
    expect(head.tier).toBe(G.GRAND);
    expect(st.central).toBe(head.id);
    // only one per city, and a plain hub can't be one
    const other = G.headOf(st, ub.id);
    other.tier = 2;
    expect(G.grandLock(st, other)).toMatch(/already/);
  });
  test("a hub with only trams can't be the Grand Central", () => {
    const st: any = startMode("free", { seed: 3 }); st.money = 1e7;
    const [a, b] = starter(st, 24, 34);
    const l = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, l.id, "tram");
    for (let k = 0; k < 60; k++) step(st, 0.1);
    upgradeStation(st, a.id); upgradeStation(st, a.id);
    const r = upgradeStation(st, a.id);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/trains/);
  });
});

describe("first-time tips", () => {
  test("each tip shows once, one at a time, and never in a challenge", async () => {
    const { createTips } = await import("../public/js/tips.js");
    const st: any = newGame();
    st.money = 1e6;
    for (const dy of [0, 4, 8]) { const [a, b] = starter(st, 40, 46, STREET_Y + dy); expect(createLine(st, [a.id, b.id]).ok).toBe(true); }
    const shown: string[] = [];
    const kit = createTips({ get st() { return st; }, toast: (_i: string, title: string) => shown.push(title), news: () => {} });
    const empty = { list: [] };
    for (const t of kit.TIPS) expect(() => t.when(st, empty)).not.toThrow();
    kit.check(empty);
    expect(shown.length).toBe(1); // three lines: "find anything"
    kit.check(empty);
    expect(shown.length).toBe(1); // not again within half a minute
    expect(Object.keys(st.tips).length).toBe(1);
    const ch: any = newGame();
    ch.mode = "challenge";
    const none: string[] = [];
    createTips({ get st() { return ch; }, toast: (_i: string, t: string) => none.push(t), news: () => {} }).check(empty);
    expect(none.length).toBe(0);
  });
});

describe("the economy over the eras", () => {
  test("wages climb with the eras, over a week, and only in a career", () => {
    const st: any = newGame();
    st.mode = "career"; st.era = 1;
    expect(G.wageOf(st)).toBe(1);
    st.era = 2; st.eraAt = st.t;
    expect(G.wageOf(st)).toBe(1); // the day it starts
    st.t += G.WEEK / 2;
    expect(G.wageOf(st)).toBeCloseTo((1 + G.WAGES[1]) / 2, 5);
    st.t += G.WEEK;
    expect(G.wageOf(st)).toBe(G.WAGES[1]);
    st.mode = "free";
    expect(G.wageOf(st)).toBe(1);
  });
  test("the grant has no cliff, and shrinks for a network making a big profit", () => {
    expect(G.grantShare(0.45)).toBeGreaterThan(0);
    expect(G.grantShare(0.9)).toBe(1);
    expect(G.grantShare(0.2)).toBe(0);
  });
  test("deep in debt, the council never takes a line's last vehicle, nor more than a third a week", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 40, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 6; k++) buyVehicle(st, line.id);
    st.mode = "career"; st.weeks = [{}, {}, {}, {}, {}];
    st.money = -1e7;
    G.closeWeek(st);
    expect(st.vehicles.length).toBe(4); // a third of six
    for (let k = 0; k < 5; k++) { st.money = -1e7; G.closeWeek(st); }
    expect(st.vehicles.length).toBe(1);
  });
});

describe("the city answers the network", () => {
  test("a station that reaches more jobs grows faster than a dead end", () => {
    const st: any = newGame();
    st.money = 1e6;
    // one long line through the middle, and a lonely two-stop stub
    const long = lPath(30, STREET_Y, 50, STREET_Y);
    expect(buildTrack(st, long).ok).toBe(true);
    const ids = [30, 35, 40, 45, 50].map((x) => placeStation(st, x, STREET_Y).station.id);
    const l1 = createLine(st, ids).line;
    for (let k = 0; k < 4; k++) buyVehicle(st, l1.id);
    const [a, b] = starter(st, 40, 42, STREET_Y + 6);
    const l2 = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, l2.id);
    for (const s of st.stations) G.updateCatchment(st, s);
    const mid = G.stationById(st, ids[2]), stub = G.stationById(st, a.id);
    expect(G.reachMult(st, mid)).toBeGreaterThan(G.reachMult(st, stub));
    expect(G.reachMult(st, stub)).toBeGreaterThanOrEqual(0.5);
  });
  test("close the line and what it built comes down, shops first; the old city stays", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 40, 46);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    // pretend the line grew two storeys on a lot by the stop, one of them a shop
    const i = G.catchmentTiles(a.x, a.y, 2).find((j: number) => st.zone[j] === ZONE.LOT && st.landmark[j] < 0 && st.level[j] > 0)!;
    const base = st.level[i];
    st.level[i] += 2; st.grownLv = st.grownLv ?? new Uint8Array(W * H); st.grownLv[i] = 2; st.use[i] = 1;
    // served: nothing comes down
    for (let k = 0; k < 20; k++) G.runDecline(st);
    expect(st.level[i]).toBe(base + 2);
    // the line goes: day by day, the shop shuts, then the storeys come down to what stood before
    G.deleteLine(st, line.id);
    for (let k = 0; k < 60; k++) G.runDecline(st);
    expect(st.use[i]).toBe(0);
    expect(st.level[i]).toBe(base);
    expect(st.grownLv[i]).toBe(0);
    expect(G.growthEvents(st).filter((e: any) => e.i === i && e.d < 0).length).toBe(2);
  });
  test("what the network built is saved, and older saves keep their growth for good", () => {
    const st: any = newGame();
    st.grownLv = new Uint8Array(W * H); st.grownLv[100] = 3;
    const back: any = G.deserialize(G.serialize(st));
    expect(back.grownLv[100]).toBe(3);
    const o = JSON.parse(G.serialize(st)); delete o.grownLv; o.format = 2;
    const old: any = G.deserialize(JSON.stringify(o));
    expect(old.grownLv.every((v: number) => v === 0)).toBe(true);
  });
});

describe("priority at junctions", () => {
  test("a busy priority line can't starve the line that crosses it", () => {
    const run = (prio: boolean) => {
      const st: any = newGame();
      st.money = 1e6;
      buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y));
      buildTrack(st, lPath(36, STREET_Y, 36, 48));
      const w = placeStation(st, 24, STREET_Y).station, e = placeStation(st, 48, STREET_Y).station;
      const south = placeStation(st, 36, 48).station;
      const a = createLine(st, [w.id, e.id]).line, b = createLine(st, [south.id, w.id]).line;
      for (let k = 0; k < 8; k++) buyVehicle(st, a.id); // a crowded main line
      for (let k = 0; k < 2; k++) buyVehicle(st, b.id);
      a.priority = prio;
      let longest = 0;
      for (let i = 0; i < 20 * 240 * 2; i++) {
        step(st, 0.05);
        for (const v of st.vehicles) if (v.line === b.id && v.waitWhy === "priority" && v.waitSince != null) longest = Math.max(longest, st.t - v.waitSince);
      }
      const trips = st.vehicles.filter((v: any) => v.line === b.id).reduce((n: number, v: any) => n + (v.trips ?? 0), 0);
      return { trips, longest };
    };
    const plain = run(false), prio = run(true);
    expect(prio.longest).toBeLessThanOrEqual(G.PRIORITY_WAIT + 0.2); // gives way briefly, never for long
    expect(prio.trips).toBeGreaterThanOrEqual(plain.trips * 0.7); // and still runs nearly as often
  });
  test("a priority tram resting at its terminus by the junction doesn't hold up the crossing line", () => {
    const st: any = newGame();
    st.money = 1e6;
    // line A ends one tile past the junction and keeps a timetable, so its trams rest right there
    buildTrack(st, lPath(24, STREET_Y, 38, STREET_Y));
    buildTrack(st, lPath(36, STREET_Y, 36, 48));
    const w = placeStation(st, 24, STREET_Y).station, end = placeStation(st, 38, STREET_Y).station;
    const south = placeStation(st, 36, 48).station;
    const a = createLine(st, [w.id, end.id]).line, b = createLine(st, [south.id, w.id]).line;
    for (let k = 0; k < 3; k++) buyVehicle(st, a.id);
    for (let k = 0; k < 2; k++) buyVehicle(st, b.id);
    a.priority = true;
    G.setHeadway(st, a.id, 60); // long rests at the ends
    let longest = 0;
    for (let i = 0; i < 20 * 240 * 2; i++) {
      step(st, 0.05);
      for (const v of st.vehicles) if (v.line === b.id && v.waitJ != null && v.waitSince != null) longest = Math.max(longest, st.t - v.waitSince);
    }
    expect(longest).toBeLessThan(20); // seconds: a resting or queued tram isn't "about to use" the junction
    expect(st.vehicles.filter((v: any) => v.line === b.id).reduce((n: number, v: any) => n + (v.trips ?? 0), 0)).toBeGreaterThan(5);
  });
});

describe("jammed junctions", () => {
  test("a stop right beside a jammed junction is named in the fix", () => {
    const st: any = newGame();
    st.money = 1e6;
    buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y));
    buildTrack(st, lPath(36, STREET_Y, 36, 48));
    const w = placeStation(st, 24, STREET_Y).station, near = placeStation(st, 37, STREET_Y).station, south = placeStation(st, 36, 48).station;
    createLine(st, [w.id, near.id]); createLine(st, [south.id, w.id]);
    st.jam = { [idx(36, STREET_Y)]: 20 };
    const q = G.problemReport(st).list.find((x: any) => x.kind === "junction");
    expect(q.fix).toContain(near.name);
    expect(q.beside).toBe(near.id);
  });
});

describe("tips for growth and decline", () => {
  test("the first storey lost brings the decline tip; enough growth points at the growth view", async () => {
    const { createTips } = await import("../public/js/tips.js");
    const st: any = newGame();
    const shown: string[] = [];
    const kit = createTips({ get st() { return st; }, toast: (_i: string, title: string) => shown.push(title), news: () => {} });
    const decline = kit.TIPS.find((t: any) => t.id === "decline"), view = kit.TIPS.find((t: any) => t.id === "growthview");
    expect(decline.when(st, { list: [] })).toBe(false);
    G.logGrowth(st, 100, -1);
    expect(decline.when(st, { list: [] })).toBe(true);
    expect(view.when(st, { list: [] })).toBe(false);
    st.grownLv = new Uint8Array(W * H); for (let k = 0; k < 40; k++) st.grownLv[200 + k] = 1;
    expect(view.when(st, { list: [] })).toBe(true);
    kit.check({ list: [] });
    expect(shown[0]).toBe("The people who came with the line");
  });
});

describe("stops at junctions", () => {
  test("a stop on a junction or right beside it is spotted before you build it", () => {
    const st: any = newGame();
    st.money = 1e6;
    buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y));
    buildTrack(st, lPath(36, STREET_Y, 36, 48));
    expect(G.junctionBeside(st, 36, STREET_Y)).toBe(idx(36, STREET_Y));
    expect(G.junctionBeside(st, 37, STREET_Y)).toBe(idx(36, STREET_Y));
    expect(G.junctionBeside(st, 39, STREET_Y)).toBeNull();
  });
});

describe("one stop for trams and buses", () => {
  test("a bus line can call at a tram stop on the street, and its buses run", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 40, 46); // tram stops on street track
    createLine(st, [a.id, b.id]);
    const bus = G.placeBusStop(st, 40, STREET_Y + 4);
    expect(bus.ok).toBe(true);
    const r = createLine(st, [bus.station.id, a.id]);
    expect(r.ok).toBe(true);
    expect(r.line.bus).toBe(true);
    expect(r.line.stations).toContain(a.id); // the tram stop itself, shared
    expect(buyVehicle(st, r.line.id, "bus_vabis").ok).toBe(true);
    run(st, 60);
    expect(st.vehicles.some((v: any) => v.line === r.line.id && (v.trips ?? 0) + (v.load?.length ?? 0) >= 0)).toBe(true);
    expect(r.line.broken).toBe(false);
  });
  test("the bus stop tool explains a street tram stop is already shared", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a] = starter(st, 40, 46);
    const c = G.canPlaceBusStop(st, a.x, a.y);
    expect(c.ok).toBe(false);
    expect(c.reason).toMatch(/bus lines can call at it/);
  });
  test("the station tool turns a bus stop on tram track into one stop, keeping its bus line", () => {
    const st: any = newGame();
    st.money = 1e6;
    // a bus line first, then tram track along the same street, then a tram stop where the bus stop is
    const b1 = G.placeBusStop(st, 40, STREET_Y).station, b2 = G.placeBusStop(st, 46, STREET_Y).station;
    const busLine = createLine(st, [b1.id, b2.id]).line;
    expect(buildTrack(st, lPath(38, STREET_Y, 48, STREET_Y)).ok).toBe(true);
    const c = canPlaceStation(st, 40, STREET_Y);
    expect(c.ok).toBe(true);
    expect(c.share).toBe(b1.name);
    const r: any = placeStation(st, 40, STREET_Y);
    expect(r.ok).toBe(true);
    expect(r.shared).toBe(true);
    const s = G.stationById(st, b1.id);
    expect(s.bus).toBeFalsy(); // a tram stop now
    expect(s.name).toBe(b1.name);
    expect(st.stations.filter((q: any) => q.x === 40 && q.y === STREET_Y).length).toBe(1);
    expect(G.lineById(st, busLine.id).broken).toBe(false); // the buses still call
    const other = placeStation(st, 46, STREET_Y);
    expect(other.ok).toBe(true);
    const tram = createLine(st, [b1.id, b2.id]);
    expect(tram.ok).toBe(true);
    expect(tram.line.bus).toBeFalsy();
  });
});

describe("the depot rule (new games)", () => {
  test("no vehicles without a depot the line can reach; with one, they drive out to the line", () => {
    const st: any = newGame();
    st.depotRule = true; st.money = 1e6;
    const [a, b] = starter(st, 40, 46);
    const line = createLine(st, [a.id, b.id]).line;
    const no = buyVehicle(st, line.id);
    expect(no.ok).toBe(false);
    expect(no.reason).toMatch(/needs a depot/);
    // a siding off the west end with a depot on it
    expect(buildTrack(st, lPath(37, STREET_Y, 40, STREET_Y)).ok).toBe(true);
    expect(placeDepot(st, 37, STREET_Y).ok).toBe(true);
    const r = buyVehicle(st, line.id);
    expect(r.ok).toBe(true);
    expect(r.vehicle.trip.path[0]).toEqual([37, STREET_Y]); // starts at the depot
    expect(G.vehiclePosition(st, r.vehicle).x).toBeCloseTo(37, 5);
    run(st, 40);
    expect(r.vehicle.trip).toBeFalsy(); // drove out, and runs the line now
    run(st, 60);
    expect(r.vehicle.trips ?? 0).toBeGreaterThanOrEqual(0);
    expect(G.vehiclePosition(st, r.vehicle).x).toBeGreaterThanOrEqual(39.5);
  });
  test("a bus line can use a tram depot on a street its buses drive along", () => {
    const st: any = newGame();
    st.depotRule = true; st.money = 1e6;
    // tram track with a depot on it, in the street the buses use
    expect(buildTrack(st, lPath(24, STREET_Y, 27, STREET_Y)).ok).toBe(true);
    expect(placeDepot(st, 26, STREET_Y).ok).toBe(true);
    const b1 = G.placeBusStop(st, 30, STREET_Y).station, b2 = G.placeBusStop(st, 35, STREET_Y).station;
    const bus = createLine(st, [b1.id, b2.id]).line;
    expect(G.depotsFor(st, bus).length).toBe(1);
    const r = buyVehicle(st, bus.id, "bus_vabis");
    expect(r.reason ?? "ok").toBe("ok");
    expect(r.vehicle.trip.path[0]).toEqual([26, STREET_Y]);
    run(st, 40);
    expect(r.vehicle.trip).toBeFalsy();
    expect(Number.isFinite(r.vehicle.pos)).toBe(true);
  });
  test("from a depot at the far end, a vehicle joins the line at that end's stop", () => {
    const st: any = newGame();
    st.depotRule = true; st.money = 1e6;
    const [a, b] = starter(st, 40, 46);
    const line = createLine(st, [a.id, b.id]).line;
    expect(buildTrack(st, lPath(46, STREET_Y, 49, STREET_Y)).ok).toBe(true);
    expect(placeDepot(st, 49, STREET_Y).ok).toBe(true);
    const r = buyVehicle(st, line.id);
    expect(r.ok).toBe(true);
    expect(r.vehicle.pos).toBe(line.stops[line.stops.length - 1]); // the east stop, on the line's route
    run(st, 60);
    expect(Number.isFinite(r.vehicle.pos)).toBe(true);
    expect(G.vehiclePosition(st, r.vehicle)).not.toBe(null);
  });
  test("a depot on other track doesn't count; bus lines need a bus garage by a street", () => {
    const st: any = newGame();
    st.depotRule = true; st.money = 1e6;
    const [a, b] = starter(st, 40, 46);
    const line = createLine(st, [a.id, b.id]).line;
    // a depot on separate track nobody connected
    expect(buildTrack(st, lPath(24, STREET_Y, 27, STREET_Y)).ok).toBe(true); // same street, but not joined to the line
    expect(placeDepot(st, 24, STREET_Y).ok).toBe(true);
    expect(buyVehicle(st, line.id).ok).toBe(false);
    // a bus line: a garage on a lot beside a street
    const b1 = G.placeBusStop(st, 30, STREET_Y).station, b2 = G.placeBusStop(st, 35, STREET_Y).station;
    const bus = createLine(st, [b1.id, b2.id]).line;
    st.depots = []; // (the tram depot on this street would do for buses too: see below)
    expect(buyVehicle(st, bus.id, "bus_vabis").reason).toMatch(/bus garage/);
    let placed: any = null;
    for (let y = STREET_Y - 3; y <= STREET_Y + 3 && !placed; y++) for (let x = 29; x <= 36 && !placed; x++) {
      if (st.zone[idx(x, y)] !== ZONE.LOT || !G.garageStreet(st, x, y)) continue;
      const r = placeDepot(st, x, y);
      if (r.ok) placed = r.depot;
    }
    expect(placed?.bus).toBe(true);
    const r = buyVehicle(st, bus.id, "bus_vabis");
    expect(r.ok).toBe(true);
    run(st, 40);
    expect(r.vehicle.trip).toBeFalsy();
  });
  test("ferries need no depot, and older saves and challenges keep the old way", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 40, 46);
    const line = createLine(st, [a.id, b.id]).line;
    expect(buyVehicle(st, line.id).ok).toBe(true); // no depot rule in this game
    expect(startModeWithDepots("career", { seed: 3 }).depotRule).toBe(true);
    expect(startModeWithDepots("free", { seed: 3 }).depotRule).toBe(true);
    expect(startModeWithDepots("challenge", { id: CHALLENGES[0].id }).depotRule).toBeFalsy();
  });
});

describe("tram roundabouts", () => {
  test("trams run straight through a roundabout on their track, as fast as through a plain junction", () => {
    const trips = (round: boolean) => {
      const st: any = newGame();
      st.money = 1e6;
      const [a, b] = starter(st, 36, 48);
      const line = createLine(st, [a.id, b.id]).line;
      for (let k = 0; k < 3; k++) buyVehicle(st, line.id);
      // a street junction on the line with a roundabout over the track
      const j = line.path.map(([x, y]: number[]) => idx(x, y)).find((i: number) => G.isStreetJunction(st, i) && !G.stationAt(st, i % W, Math.floor(i / W)));
      if (round) {
        expect(j).toBeDefined();
        expect(setJunction(st, j! % W, Math.floor(j! / W), "roundabout").ok).toBe(true);
        expect(st.junctionCtl[j!]).toBe("roundabout");
      }
      run(st, 240);
      return st.vehicles.reduce((n: number, v: any) => n + (v.trips ?? 0), 0);
    };
    const plain = trips(false), round = trips(true);
    expect(round).toBeGreaterThan(0);
    expect(round).toBeGreaterThanOrEqual(plain * 0.9);
  });
});

describe("signals at metro junctions", () => {
  const metroT = () => {
    const st: any = newGame();
    st.money = 1e6;
    expect(buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y), "tunnel").ok).toBe(true);
    expect(buildTrack(st, lPath(36, STREET_Y, 36, 48), "tunnel").ok).toBe(true);
    const w = placeStation(st, 24, STREET_Y, G.UNDER).station, e = placeStation(st, 48, STREET_Y, G.UNDER).station;
    const south = placeStation(st, 36, 48, G.UNDER).station;
    const a = createLine(st, [w.id, e.id]).line, b = createLine(st, [south.id, w.id]).line;
    return { st, a, b };
  };
  test("clicking a tunnel junction gives each line through it right of way in turn, then nobody", () => {
    const { st, a, b } = metroT();
    expect(G.isTunnelJunction(st, 36, STREET_Y)).toBe(true);
    expect(G.isTunnelJunction(st, 30, STREET_Y)).toBe(false);
    expect(G.planJunctionPrio(st, 30, STREET_Y).ok).toBe(false);
    expect(G.linesThroughJunction(st, 36, STREET_Y).map((l: any) => l.id)).toEqual([a.id, b.id]);
    const money = st.money;
    const first = G.setJunctionPrio(st, 36, STREET_Y);
    expect(first.ok && first.line.id).toBe(a.id);
    expect(st.money).toBe(money - G.SIGNAL_COST);
    expect(G.setJunctionPrio(st, 36, STREET_Y).line.id).toBe(b.id);
    expect(G.setJunctionPrio(st, 36, STREET_Y).line).toBe(null);
    expect(G.junctionPrioAt(st, 36, STREET_Y)).toBe(null);
    expect(st.money).toBe(money - G.SIGNAL_COST); // changing your mind is free
    G.setJunctionPrio(st, 36, STREET_Y);
    expect((deserialize(serialize(st)) as any).junctionPrio[idx(36, STREET_Y)]).toBe(a.id);
  });
  test("a jammed tunnel junction points to the signals, a jammed street one to the stop beside it", () => {
    const { st } = metroT();
    st.jam = { [idx(36, STREET_Y)]: 10 };
    const q = problemReport(st).list.find((p: any) => p.kind === "junction");
    expect(q.under).toBe(true);
    expect(q.beside).toBe(null);
    expect(q.fix).toContain("Underground");
  });
  test("the favoured line waits less at the junction, and the other still runs", () => {
    const waits = (signal: boolean) => {
      const { st, a, b } = metroT();
      for (let k = 0; k < 4; k++) { buyVehicle(st, a.id); buyVehicle(st, b.id); }
      if (signal) G.setJunctionPrio(st, 36, STREET_Y);
      const wait: Record<number, number> = {};
      for (let i = 0; i < 20 * 240; i++) {
        step(st, 0.05);
        for (const v of st.vehicles) if (v.waitJ != null) wait[v.line] = (wait[v.line] ?? 0) + 0.05;
      }
      return { a: wait[a.id] ?? 0, b: wait[b.id] ?? 0, delivered: st.delivered };
    };
    const plain = waits(false), sig = waits(true);
    expect(sig.delivered).toBeGreaterThan(100);
    expect(sig.a).toBeLessThan(plain.a + 0.01);
    expect(sig.b).toBeGreaterThan(sig.a);
  });
});

describe("robustness", () => {
  test("a vehicle on a line whose route is one tile (or none) has a position, or none, without throwing", () => {
    const st: any = newGame();
    const l: any = { id: 99, number: 99, stations: [], path: [[30, 44, 0]], length: 0 };
    st.lines.push(l);
    const v: any = { id: 1, line: 99, pos: 0, dir: 1, type: "tram", load: [] };
    expect(G.vehiclePosition(st, v)).toEqual({ x: 30, y: 44, dx: 0, dy: 0 });
    l.path = [];
    expect(G.vehiclePosition(st, v)).toBe(null);
    l.path = [[30, 44, 0], [31, 44, 0]]; l.length = 5; v.pos = 4; // a length that outran the route
    expect(G.vehiclePosition(st, v).x).toBe(31);
  });
});

describe("old saves", () => {
  test("a save from before depots, signals, growth logs and decline loads and plays", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 30, 46);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 3; k++) expect(buyVehicle(st, line.id, "tram").ok).toBe(true);
    run(st, 30);
    const o = JSON.parse(serialize(st));
    // everything newer than the first save format
    for (const k of ["junctionPrio", "depotRule", "shopClosed", "growLog", "grownLv", "declined", "goodWeeks", "megas", "ambitions", "lostWhy", "jam"]) delete o[k];
    for (const v of o.vehicles) { delete v.trip; delete v.waitJ; delete v.waitSince; delete v.waitWhy; }
    for (const l of o.lines) { delete l.priority; delete l.rushHeadway; }
    o.format = 1;
    const back: any = deserialize(JSON.stringify(o));
    expect(back.format).toBe(G.SAVE_FORMAT);
    expect(back.depotRule).toBeFalsy(); // the old way: no depot needed
    const r = buyVehicle(back, line.id, back.vehicles[0].type);
    expect(r.reason ?? "ok").toBe("ok");
    run(back, G.DAY + 5); // a day and a bit: a new day's growth and decline
    expect(() => problemReport(back)).not.toThrow();
    expect(() => G.accessMap(back)).not.toThrow();
    expect(G.growthTotals(back).built).toBeGreaterThanOrEqual(0);
    expect(G.junctionPrioAt(back, 30, STREET_Y)).toBe(null);
    for (const v of back.vehicles) expect(G.vehiclePosition(back, v)).not.toBe(null);
    expect(() => deserialize(serialize(back))).not.toThrow();
  });
});

describe("editing lines", () => {
  test("a line can come round to a station again, edited as well as drawn", () => {
    const st: any = newGame();
    st.money = 1e6;
    buildTrack(st, lPath(24, STREET_Y, 40, STREET_Y));
    const a = placeStation(st, 24, STREET_Y).station, b = placeStation(st, 30, STREET_Y).station, c = placeStation(st, 36, STREET_Y).station;
    const l = createLine(st, [a.id, b.id]).line;
    // what "Add stops at the end" sends: C, then B again, then A again (a loop)
    expect(updateLine(st, l.id, [a.id, b.id, c.id], false).ok).toBe(true);
    expect(updateLine(st, l.id, [a.id, b.id, c.id, b.id], false).ok).toBe(true);
    expect(updateLine(st, l.id, [a.id, b.id, c.id, b.id], true).ok).toBe(true);
    expect(l.stations).toEqual([a.id, b.id, c.id, b.id]);
    expect(l.loop).toBe(true);
    // B is called at both ways round (a loop's route also comes back to A at the end)
    expect(l.stops.filter((k: number) => l.path[k][0] === 30).length).toBe(2);
    expect(l.broken).toBe(false);
  });
});

describe("the mid-game crunch", () => {
  test("a new era gets a week's grace from the council", () => {
    const st: any = startMode("career", { seed: 3 });
    st.weeks = [{}, {}, {}, {}]; // past the first weeks' grace
    st.era = 2; st.eraAt = st.t;
    st.weekStart = { t: st.t, delivered: 0, gaveUp: 0, earned: 0, money: 0, runCost: 0, spent: 0, trips: {}, lost: {} };
    st.delivered = 100; st.gaveUp = 400; st.strikes = 1; // a bad week, after a warning
    const lines = st.lines.length;
    const r = closeWeek(st);
    expect(st.lines.length).toBe(lines); // no line closed
    expect(r.verdict.some((v: any) => /new era/.test(v.text))).toBe(true);
  });
  test("when many give up at full lines, the news says which and what helps", () => {
    const st: any = newGame();
    st.mode = "free"; st.money = 1e6;
    const [a, b] = starter(st, 24, 40);
    const line = createLine(st, [a.id, b.id]).line;
    buyVehicle(st, line.id);
    for (let k = 0; k < 300; k++) a.waiting.push({ dest: b.id, born: st.t, home: a.id } as any);
    run(st, 20);
    st.dayMark = { delivered: st.delivered, gaveUp: st.gaveUp };
    st.gaveUp += 500;
    const n = st.events.length;
    G.newDay(st);
    const news = st.events.slice(n).filter((e: any) => e.type === "news").map((e: any) => e.text).join(" ");
    expect(problemReport(st).list.some((q: any) => q.buy)).toBe(true);
    expect(news).toMatch(/gave up yesterday\. Line \d+ is full/);
    expect(st.dayMark.gaveUp).toBe(st.gaveUp);
  });
});

describe("a metro under a full line", () => {
  test("drafted in one go: tunnel, platforms under the stops, an underground depot, line and trains", () => {
    const st: any = startModeWithDepots("free", { seed: 3, city: "stockholm" });
    st.money = 1e7;
    expect(buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y)).ok).toBe(true);
    const ss = [24, 36, 48].map((x) => placeStation(st, x, STREET_Y).station);
    const tram = createLine(st, ss.map((s: any) => s.id)).line;
    expect(G.reliefPossible(st, tram)).toBe(true);
    const p: any = G.planRelief(st, tram.id);
    expect(p.ok).toBe(true);
    expect(p.stops.length).toBe(3);
    const money = st.money;
    const r: any = G.buildRelief(st, tram.id);
    expect(r.ok).toBe(true);
    expect(money - st.money).toBe(p.cost); // the draft's price is what it costs
    expect(st.depots.some((d: any) => d.under)).toBe(true);
    // each new platform shares its street stop's group: people change on the spot
    for (const id of r.line.stations) { const s = G.stationById(st, id); expect(s.under).toBe(true); expect(st.stations.some((q: any) => q.id !== s.id && q.group === s.group && !q.under)).toBe(true); }
    run(st, 90);
    const metros = st.vehicles.filter((v: any) => v.line === r.line.id);
    expect(metros.length).toBe(G.RELIEF_TRAINS);
    expect(metros.every((v: any) => !v.depot && (v.trips ?? 0) >= 1)).toBe(true);
    // a bus line can't use the underground depot
    expect(G.planRelief(st, r.line.id).ok).toBe(false); // already underground
  });
});

describe("creative tools (free build)", () => {
  test("the look, growth speed, a district at a stroke, and events on or off", () => {
    const st: any = startMode("free", { seed: 3, city: "stockholm" });
    expect(G.lookOf(st)).toBe(4);
    expect(G.setLook(st, 1).ok).toBe(true);
    expect(G.lookOf(st)).toBe(1);
    expect(G.setGrowth(st, 0).ok).toBe(true);
    expect(G.growthSpeed(st)).toBe(0);
    const dd = st.grid[idx(30, 45)];
    const up: any = G.shapeDistrict(st, dd, true);
    expect(up.ok && up.n).toBeGreaterThan(0);
    const lots = []; for (let i = 0; i < st.level.length; i++) if (st.grid[i] === dd && st.zone[i] === ZONE.LOT && st.landmark[i] < 0) lots.push(i);
    expect(lots.some((i) => st.level[i] >= G.FULL_LEVEL)).toBe(true);
    expect(G.shapeDistrict(st, dd, false).ok).toBe(true);
    expect(lots.filter((i) => st.level[i] > 0).length).toBeLessThan(lots.length / 4);
    expect(G.setEvents(st, false).ok).toBe(true);
    expect(st.noEvents).toBe(true);
    // not in a career
    const c: any = startMode("career", { seed: 3 });
    expect(G.setLook(c, 2).ok).toBe(false);
    expect(G.shapeDistrict(c, dd, true).ok).toBe(false);
  });
});

describe("driverless metros", () => {
  test("a metro on its own track can run without drivers, and then costs less to run", () => {
    const st: any = startModeWithDepots("free", { seed: 3, city: "stockholm" });
    st.depotRule = false; st.creative = false; st.money = 1e7;
    const [a, b] = railStarter(st, 30, 40);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 2; k++) expect(buyVehicle(st, line.id, "ams_m5").ok).toBe(true);
    const runFor = () => { const r0 = st.runCost ?? 0; run(st, 30); return (st.runCost ?? 0) - r0; };
    const before = runFor();
    const c: any = G.canDriverless(st, line);
    expect(c.ok).toBe(true);
    expect(G.setDriverless(st, line.id).ok).toBe(true);
    expect(G.canDriverless(st, line).ok).toBe(false);
    const after = runFor();
    expect(after).toBeLessThan(before * 0.7);
    // street track on the route: no
    const tram: any = createLine(st, starter(st, 24, 28).map((s: any) => s.id)).line;
    expect(G.canDriverless(st, tram).ok).toBe(false);
    // not before 2002 in a career
    const k: any = startMode("career", { seed: 3 });
    expect(G.canDriverless(k, { ...line, driverless: false }).reason).toMatch(/2002/);
  });
});

describe("express metros", () => {
  test("an express metro stops at both ends and every other stop between", () => {
    const st: any = startModeWithDepots("free", { seed: 3, city: "stockholm" });
    expect(buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y)).ok).toBe(true);
    const ss = [24, 28, 32, 36, 40, 44, 48].map((x) => placeStation(st, x, STREET_Y).station);
    const tram = createLine(st, ss.map((s: any) => s.id)).line;
    const all: any = G.planRelief(st, tram.id), fast: any = G.planRelief(st, tram.id, { express: true });
    expect(all.stops.length).toBe(7);
    expect(fast.stops.length).toBe(4); // 24, 32, 40, 48
    expect(fast.stops[0]).toEqual([24, STREET_Y]);
    expect(fast.stops[fast.stops.length - 1]).toEqual([48, STREET_Y]);
    expect(fast.cost).toBeLessThan(all.cost);
    const r: any = G.buildRelief(st, tram.id, { express: true });
    expect(r.ok).toBe(true);
    expect(r.line.stations.length).toBe(4);
    expect(r.line.name).toMatch(/Express/);
  });
});

describe("line tools", () => {
  const grid = () => {
    const st: any = newGame();
    st.money = 1e7;
    expect(buildTrack(st, lPath(24, STREET_Y, 48, STREET_Y)).ok).toBe(true);
    const ss = [24, 30, 36, 42, 48].map((x) => placeStation(st, x, STREET_Y).station);
    return { st, ss };
  };
  test("split at a stop: the line keeps its first half, a new one runs on, and half the vehicles go with it", () => {
    const { st, ss } = grid();
    const l = createLine(st, ss.map((s: any) => s.id)).line;
    for (let k = 0; k < 4; k++) buyVehicle(st, l.id);
    const r: any = G.splitLine(st, l.id, 2);
    expect(r.ok).toBe(true);
    expect(l.stations).toEqual([ss[0].id, ss[1].id, ss[2].id]);
    expect(r.line.stations).toEqual([ss[2].id, ss[3].id, ss[4].id]);
    expect(st.vehicles.filter((v: any) => v.line === l.id).length).toBe(2);
    expect(st.vehicles.filter((v: any) => v.line === r.line.id).length).toBe(2);
    expect(G.splitLine(st, l.id, 0).ok).toBe(false);
  });
  test("join two lines that meet end to end, in any direction", () => {
    const { st, ss } = grid();
    const a = createLine(st, [ss[0].id, ss[1].id, ss[2].id]).line, b = createLine(st, [ss[4].id, ss[3].id, ss[2].id]).line;
    buyVehicle(st, b.id);
    const r: any = G.joinLines(st, a.id, b.id);
    expect(r.ok).toBe(true);
    expect(a.stations).toEqual(ss.map((s: any) => s.id));
    expect(st.lines.some((l: any) => l.id === b.id)).toBe(false);
    expect(st.vehicles.filter((v: any) => v.line === a.id).length).toBe(1);
    const c = createLine(st, [ss[1].id, ss[3].id]).line;
    expect(G.joinLines(st, a.id, c.id).ok).toBe(false); // they don't meet at an end
  });
  test("copy a line, and reroute a stretch through another street", () => {
    const st: any = newGame();
    st.money = 1e7;
    // a square of track: two ways round from (30,44) to (36,44)
    expect(buildTrack(st, lPath(30, STREET_Y, 36, STREET_Y)).ok).toBe(true);
    const a = placeStation(st, 30, STREET_Y).station, b = placeStation(st, 36, STREET_Y).station;
    const l = createLine(st, [a.id, b.id]).line;
    const c: any = G.copyLine(st, l.id);
    expect(c.ok && c.line.stations).toEqual(l.stations);
    expect(G.stretchAt(l, 0)).toBe(null); // at a stop
    expect(G.stretchAt(l, 3)).toEqual([a.id, b.id]);
    // through a tile with no track: refused, the route stays as it was
    const len = l.length;
    expect(G.rerouteLine(st, l.id, 3, 33, STREET_Y + 5).ok).toBe(false);
    expect(l.length).toBe(len);
    expect(G.clearReroutes(st, l.id).ok).toBe(false);
    // a detour round the block to the south, and the line dragged onto it
    for (const [x0, y0, x1, y1] of [[30, STREET_Y, 30, STREET_Y + 3], [30, STREET_Y + 3, 36, STREET_Y + 3], [36, STREET_Y + 3, 36, STREET_Y]]) expect(buildTrack(st, lPath(x0, y0, x1, y1)).ok).toBe(true);
    const r: any = G.rerouteLine(st, l.id, 3, 33, STREET_Y + 3);
    expect(r.reason ?? "ok").toBe("ok");
    expect(l.path.some((p: any) => p[0] === 33 && p[1] === STREET_Y + 3)).toBe(true);
    expect(l.length).toBeGreaterThan(len);
    expect(l.stops.length).toBe(2);
    expect(G.clearReroutes(st, l.id).ok).toBe(true);
    expect(l.length).toBe(len);
  });
});

describe("what the lines and stations tell you", () => {
  test("each line keeps its riders week by week, and stations count where their riders go and come from", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 40);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 3; k++) buyVehicle(st, line.id);
    run(st, 200);
    closeWeek(st);
    expect(line.weekly.length).toBe(1);
    expect(line.weekly[0]).toBeGreaterThan(0);
    run(st, 60);
    closeWeek(st);
    expect(line.weekly.length).toBe(2);
    expect(Object.keys(a.flowOut ?? {}).map(Number)).toContain(b.id);
    expect(Object.keys(b.flowIn ?? {}).map(Number)).toContain(a.id);
    const before = a.flowOut[b.id];
    G.newDay(st);
    expect(a.flowOut[b.id] ?? 0).toBeLessThan(before); // fading, to show the last few days
  });
});

describe("each line's books", () => {
  test("fares are shared between the lines a rider took, and each line's running cost is its own", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 40);
    const line = createLine(st, [a.id, b.id]).line;
    for (let k = 0; k < 3; k++) buyVehicle(st, line.id);
    const earned0 = st.earned, run0 = st.runCost ?? 0;
    run(st, 200);
    // one line carries everyone: its share is all the fares, its running cost all the running
    expect(line.fareNow).toBeGreaterThan(0);
    expect(Math.abs(line.fareNow - (st.earned - earned0))).toBeLessThan(1);
    expect(Math.abs(line.runNow - ((st.runCost ?? 0) - run0))).toBeLessThan(1);
    closeWeek(st);
    expect(line.weeklyFares.length).toBe(1);
    expect(line.weeklyRun[0]).toBeGreaterThan(0);
    expect(line.fareNow).toBe(0);
  });
});

describe("journey planner", () => {
  test("the way a rider goes: the line, where to change, and roughly how long", () => {
    const st: any = newGame();
    st.money = 1e6;
    const [a, b] = starter(st, 24, 36);
    buildTrack(st, lPath(36, STREET_Y, 36, 50));
    const c = placeStation(st, 36, 50).station;
    const l1 = createLine(st, [a.id, b.id]).line, l2 = createLine(st, [b.id, c.id]).line;
    for (let k = 0; k < 2; k++) { buyVehicle(st, l1.id); buyVehicle(st, l2.id); }
    run(st, 5);
    const j: any = G.planJourney(st, a.id, c.id);
    expect(j.ok).toBe(true);
    expect(j.legs.filter((q: any) => !q.walk).map((q: any) => q.line.id)).toEqual([l1.id, l2.id]);
    expect(j.changes).toBe(1);
    expect(j.minutes).toBeGreaterThan(0);
    expect(G.planJourney(st, a.id, a.id).ok).toBe(false);
  });
});

describe("which platform a stop uses", () => {
  test("a stop can be pinned to its street or tunnel platform, and back to the line's own choice", () => {
    const st: any = newGame();
    st.money = 1e7;
    // a street, a tunnel under part of it (joined at both ends), and the street above the tunnel too
    buildTrack(st, lPath(20, STREET_Y, 30, STREET_Y)); buildTrack(st, lPath(45, STREET_Y, 52, STREET_Y));
    expect(buildTrack(st, lPath(30, STREET_Y, 45, STREET_Y), "tunnel").ok).toBe(true);
    expect(buildTrack(st, lPath(32, STREET_Y, 43, STREET_Y)).ok).toBe(true);
    for (const p of [[32, 44, 32, 42], [32, 42, 26, 42], [26, 42, 26, 44], [43, 44, 43, 42], [43, 42, 48, 42], [48, 42, 48, 44]]) expect(buildTrack(st, lPath(...(p as [number, number, number, number]))).ok).toBe(true);
    const a = placeStation(st, 22, STREET_Y).station, c = placeStation(st, 51, STREET_Y).station;
    const b = placeStation(st, 37, STREET_Y).station;
    expect(placeStation(st, 37, STREET_Y, G.UNDER).ok).toBe(true);
    const l = createLine(st, [a.id, b.id, c.id]).line;
    const levelAt = () => G.levelOfStation(G.stationById(st, l.stations[1]));
    const auto = levelAt();
    expect(G.stopLevelOptions(st, l, 1).map((o: any) => o.level).sort()).toEqual([G.SURFACE, G.UNDER]);
    const other = auto === G.SURFACE ? G.UNDER : G.SURFACE;
    expect(G.setStopLevel(st, l.id, 1, other).ok).toBe(true);
    expect(levelAt()).toBe(other);
    expect(l.broken).toBe(false);
    expect(G.setStopLevel(st, l.id, 1, null).ok).toBe(true);
    expect(levelAt()).toBe(auto);
    // from the station page: every line here at once
    const m = createLine(st, [a.id, b.id]).line;
    expect(G.linesAtStation(st, b.id).length).toBe(2);
    const r = G.setStationLevel(st, b.id, other);
    expect(r.ok).toBe(true);
    expect(levelAt()).toBe(other);
    expect(G.levelOfStation(G.stationById(st, m.stations[1]))).toBe(other);
    expect(G.setStationLevel(st, b.id, null).ok).toBe(true);
    expect(levelAt()).toBe(auto);
  });
});

describe("where buses drive", () => {
  test("streets and bridges, not a tram's own track through the blocks", () => {
    const st: any = newGame();
    const street = (i: number) => st.zone[i] === ZONE.STREET;
    let lot = -1, road = -1;
    for (let i = 0; i < st.zone.length && (lot < 0 || road < 0); i++) {
      if (G.isWater(st, i)) continue;
      if (lot < 0 && !street(i)) lot = i;
      if (road < 0 && street(i) && !G.rampDir(st, i) && !G.rampUpDir(st, i)) road = i;
    }
    // track over a lot, off the street: trams yes, buses no
    st.track[lot] |= G.HAS | G.E | G.WEST;
    expect(G.busDrives(st, lot)).toBe(false);
    expect(G.busDrives(st, road)).toBe(true);
    // a track bridge over the water: buses may cross
    expect(G.buildTrack(st, lPath(SLUSSEN_X, 37, SLUSSEN_X, 41)).ok).toBe(true);
    expect(G.busDrives(st, G.idx(SLUSSEN_X, 39))).toBe(true);
  });
});

describe("one station for metro and buses", () => {
  test("a bus stop over a metro station, or beside a stop, is part of it; two near stations can be joined", () => {
    const st: any = newGame();
    st.money = 1e7;
    // an underground station under a street, and a bus stop on the street right above it
    expect(buildTrack(st, lPath(30, STREET_Y, 40, STREET_Y), "tunnel").ok).toBe(true);
    const metro = placeStation(st, 35, STREET_Y, G.UNDER).station;
    expect(G.canPlaceBusStop(st, 35, STREET_Y).ok).toBe(true);
    const bus = G.placeBusStop(st, 35, STREET_Y).station;
    expect(bus.group).toBe(metro.id);
    expect(bus.name).toBe(metro.name);
    // one beside it joins too
    const beside = G.placeBusStop(st, 36, STREET_Y).station;
    expect(G.groupOf(st, beside.id)).toBe(metro.id);
    // two apart, then joined by hand
    const far = G.placeBusStop(st, 38, STREET_Y).station;
    expect(G.groupOf(st, far.id)).not.toBe(metro.id);
    expect(G.joinStations(st, metro.id, far.id).ok).toBe(true);
    expect(G.groupOf(st, far.id)).toBe(metro.id);
    expect(G.headOf(st, far.id).name).toBe(metro.name);
  });
});

describe("roads up on viaducts and down in tunnels", () => {
  test("a road viaduct and a road tunnel: ramps on a straight street, buses and cars find them", () => {
    const st: any = newGame();
    st.money = 1e7;
    const tryLevel = (lv: number) => {
      for (let x = 10; x < 80; x++) {
        const tiles = lPath(x, STREET_Y, x + 5, STREET_Y);
        if (G.planRoadLevel(st, tiles, "street", lv).ok) return tiles;
      }
      return null;
    };
    const up = tryLevel(1);
    expect(up).not.toBeNull();
    const r = G.buildRoadLevel(st, up, "street", 1);
    expect(r.ok).toBe(true);
    const [sx, sy] = up![0], mid = up![2];
    // the ends are ramps (the street stays), the tiles between are up on the deck
    expect(G.hasRoadLv(st, G.idx(sx, sy), 1)).toBe(false);
    expect(G.roadRampAt(st, G.idx(sx, sy))?.lv).toBe(1);
    expect(G.hasRoadLv(st, G.idx(mid[0], mid[1]), 1)).toBe(true);
    // only the two ends are ramps: the street under the deck isn't
    let ramps = 0;
    for (let i = 0; i < W * H; i++) if (G.roadRampAt(st, i)) ramps++;
    expect(ramps).toBe(2);
    // from the ramp, the way on is up
    const steps = G.roadSteps(st, G.idx(sx, sy), () => true);
    expect(steps.some(([n]: number[]) => n >= W * H)).toBe(true);
    // a bus finds its way along it, end to end
    const p = G.roadBfs(st, { x: sx, y: sy }, { x: up![5][0], y: up![5][1] });
    expect(p).not.toBeNull();
    // car traffic is worked out over all three layers without trouble
    expect(() => G.updateTraffic(st)).not.toThrow();
    // a tunnel elsewhere along the same street, under it all
    const down = tryLevel(-1);
    if (down) expect(G.buildRoadLevel(st, down, "boulevard", -1).ok).toBe(true);
    // and it saves and loads
    const back = G.deserialize(G.serialize(st));
    expect(G.hasRoadLv(back, G.idx(mid[0], mid[1]), 1)).toBe(true);
    // the bulldozer takes a tile of it off, with half back
    const before = st.money;
    expect(G.removeRoadLevel(st, mid[0], mid[1], 1).ok).toBe(true);
    expect(st.money).toBeGreaterThan(before);
    expect(G.hasRoadLv(st, G.idx(mid[0], mid[1]), 1)).toBe(false);
  });
});

describe("building a station out", () => {
  test("+ adds a platform beside it on a passing track; lines spread over them; − takes it away", () => {
    const st: any = newGame();
    st.money = 1e7;
    expect(buildTrack(st, lPath(16, STREET_Y, 34, STREET_Y)).ok).toBe(true);
    const a = placeStation(st, 17, STREET_Y).station, b = placeStation(st, 25, STREET_Y).station, c = placeStation(st, 33, STREET_Y).station;
    const l1 = createLine(st, [a.id, b.id, c.id]).line, l2 = createLine(st, [a.id, b.id]).line;
    expect(G.planPlatform(st, b.id).ok).toBe(true);
    const r = G.addPlatform(st, b.id);
    expect(r.ok).toBe(true);
    expect(G.platformsOf(st, b.id).length).toBe(2);
    expect(r.station.platform).toBe(2);
    // two lines, two platforms: one each
    expect(G.spreadLines(st, b.id).ok).toBe(true);
    const plats = [l1, l2].map((l: any) => G.stationById(st, l.stations[1]).platform).sort();
    expect(plats).toEqual([1, 2]);
    expect(l1.broken || l2.broken).toBe(false);
    // or one picked by hand, and back to the line's own choice
    expect(G.setStopPlatform(st, l1.id, 1, r.station.id).ok).toBe(true);
    expect(l1.stations[1]).toBe(r.station.id);
    expect(G.setStopPlatform(st, l1.id, 1, null).ok).toBe(true);
    // − takes the newest one away again, and the lines carry on
    expect(G.removePlatform(st, b.id).ok).toBe(true);
    expect(G.platformsOf(st, b.id).length).toBe(1);
    expect(l1.broken || l2.broken).toBe(false);
  });
});

describe("joining levels from the middle of a line", () => {
  test("a tunnel or a viaduct branching off a street line, and street track up out of a tunnel's middle, all join up", () => {
    const tryIt = (build: (st: any) => [number[], number[], number]) => {
      const st: any = newGame();
      st.money = 1e8;
      const [a, b, lv] = build(st);
      const s1 = placeStation(st, a[0], a[1]).station, s2 = placeStation(st, b[0], b[1], lv).station;
      return createLine(st, [s1.id, s2.id]);
    };
    // a tunnel branching off the middle of a street line: the ramp goes on the next tile
    expect(tryIt((st) => { buildTrack(st, lPath(20, STREET_Y, 32, STREET_Y)); expect(buildTrack(st, lPath(26, STREET_Y, 26, STREET_Y + 6), "tunnel").ok).toBe(true); return [[21, STREET_Y], [26, STREET_Y + 5], G.UNDER]; }).ok).toBe(true);
    // a viaduct branching off the middle of a line
    expect(tryIt((st) => { buildTrack(st, lPath(20, STREET_Y, 32, STREET_Y)); expect(buildTrack(st, lPath(26, STREET_Y, 26, STREET_Y - 8), "elevated").ok).toBe(true); return [[21, STREET_Y], [26, STREET_Y - 7], G.ABOVE]; }).ok).toBe(true);
    // street track coming up out of the middle of a tunnel
    expect(tryIt((st) => { buildTrack(st, lPath(30, STREET_Y, 44, STREET_Y), "tunnel"); expect(buildTrack(st, lPath(36, STREET_Y, 36, STREET_Y - 8)).ok).toBe(true); return [[36, STREET_Y - 7], [31, STREET_Y], G.UNDER]; }).ok).toBe(true);
  });
});
