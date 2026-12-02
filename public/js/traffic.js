// private traffic
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { parts, toWorld, LAND_TOP, WATER_Y, MOUTH, LANE, RAIL_Y, UNDER, ELEV, hash } from "./geo.js";
import { trafficLevels, drivable, idx, roadTypeAt, HAS as TRACK_HAS, drivesRight, ctlAt, stationAt, isOpenDistrict, SIGNAL_CYCLE, GAME_HOUR, N, S, E, WEST, isStreetJunction, TUNNEL, lineById, VEHICLES, worksAt, bitsAt, platformTiles } from "./world.js";
import { W, H, ZONE, DISTRICTS } from "./map.js";
import { MODEL } from "./fleet.js";
import { boatGeo, sectionGeo, jointGeo } from "./vehicleGeo.js";
import { platformLayout } from "./stations.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTraffic(ctx) {
  // ---------------------------------------------------------------- private traffic
  // Toy road traffic that follows the same history as your trams: horses and wagons in 1904,
  // humpback cars and Beetles in 1950, boxy saloons and VW vans in 1968, modern cars in 2002.
  // How many there are on each street comes from the traffic model in world.js.
  const CAR_LANE = 0.33; // cars keep to the outer lane, beside the tram track and clear of the kerb
  // the lanes each road type has, out from its middle: a one-way street's one lane is in the
  // middle; a boulevard and a highway have two each way, and cars keep to one of them
  const LANES = { street: [CAR_LANE], oneway: [0], boulevard: [0.33, 0.18], promenade: [0.34, 0.21], highway: [0.36, 0.2] };
  const laneOf = (c) => { const ls = c.run.lanes ?? LANES.street; return ls[(c.seed ?? 0) % ls.length]; };
  /** A one-way street: its cars are only seen on the leg that goes the right way. */
  const offLeg = (c, margin = 0.3) => { if (!c.run.oneway) return false; runPose(c.run, c.s / c.loop, 0, 1, 0, 1, 0, margin); return pose.turn || pose.leg !== c.run.oneway; };
  const CAR_GAP = 0.42; // tiles from one car's centre to the next one's (a car is about 0.3 long)
  const CAR_GLASS = "#2a3440", TYRE = "#1b1d20", LAMP = "#fff1c4";
  const carWheel = (p, x, z, r = 0.022, t = 0.016, hub = "#9aa1a7") => {
    p.add(new THREE.CylinderGeometry(r, r, t, 12).rotateX(Math.PI / 2), TYRE, { x, y: r, z });
    p.add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, t + 0.004, 8).rotateX(Math.PI / 2), hub, { x, y: r, z });
  };
  const fourWheels = (p, fx, rx, w, r, hub) => { for (const x of [fx, rx]) for (const z of [-w, w]) carWheel(p, x, z, r, 0.016, hub); };
  const carLamps = (p, x, y, w) => { for (const z of [-w, w]) p.add(new THREE.SphereGeometry(0.008, 6, 5), LAMP, { x, y, z }); };
  function horse(p, x, coat = "#7a4b2a") {
    p.add(new RoundedBoxGeometry(0.11, 0.05, 0.045, 2, 0.015), coat, { x, y: 0.085 });
    p.add(new RoundedBoxGeometry(0.03, 0.06, 0.03, 1, 0.008), coat, { x: x + 0.055, y: 0.115, rz: -0.5 });
    p.add(new RoundedBoxGeometry(0.045, 0.022, 0.024, 1, 0.006), coat, { x: x + 0.08, y: 0.14 });
    for (const dx of [-0.04, 0.04]) for (const z of [-0.013, 0.013]) p.add(new THREE.BoxGeometry(0.012, 0.065, 0.012), "#4a2f1c", { x: x + dx, y: 0.032, z });
    p.add(new THREE.BoxGeometry(0.008, 0.04, 0.008), "#3a2416", { x: x - 0.06, y: 0.08, rz: 0.6 }); // tail
  }
  const CAR_TYPES = {
    // ---- 1904
    wagon: (c) => { const p = parts(); horse(p, 0.1);
      p.add(new THREE.BoxGeometry(0.15, 0.025, 0.1), "#9a7448", { x: -0.05, y: 0.065 });
      for (const z of [-0.05, 0.05]) p.add(new THREE.BoxGeometry(0.15, 0.03, 0.008), "#7d5b35", { x: -0.05, y: 0.09, z });
      for (const z of [-0.055, 0.055]) carWheel(p, -0.06, z, 0.04, 0.01, "#6b4a2b");
      p.add(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 8), c, { x: -0.08, y: 0.1 }); p.add(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 8), c, { x: -0.03, y: 0.1, z: 0.02 });
      p.add(new RoundedBoxGeometry(0.025, 0.045, 0.03, 1, 0.008), "#3d4a5c", { x: 0.0, y: 0.11 }); // the driver
      return p.merge(); },
    carriage: (c) => { const p = parts(); horse(p, 0.11, "#2f2420");
      p.add(new RoundedBoxGeometry(0.13, 0.08, 0.1, 2, 0.02), c, { x: -0.05, y: 0.1 });
      p.add(new THREE.BoxGeometry(0.06, 0.035, 0.102), CAR_GLASS, { x: -0.05, y: 0.115 });
      p.add(new RoundedBoxGeometry(0.14, 0.012, 0.11, 1, 0.005), "#1d1a18", { x: -0.05, y: 0.145 });
      for (const x of [-0.1, 0.0]) for (const z of [-0.055, 0.055]) carWheel(p, x, z, 0.035, 0.01, "#b08a3c");
      return p.merge(); },
    model_t: (c) => { const p = parts();
      p.add(new THREE.BoxGeometry(0.1, 0.035, 0.09), c, { x: 0.05, y: 0.065 });
      p.add(new THREE.BoxGeometry(0.02, 0.04, 0.06), "#b08a3c", { x: 0.1, y: 0.07 }); // brass radiator
      p.add(new THREE.BoxGeometry(0.12, 0.05, 0.1), c, { x: -0.04, y: 0.07 });
      p.add(new THREE.BoxGeometry(0.1, 0.008, 0.1), "#15171a", { x: -0.04, y: 0.16 });
      for (const x of [-0.09, 0.01]) for (const z of [-0.045, 0.045]) p.add(new THREE.BoxGeometry(0.006, 0.06, 0.006), "#15171a", { x, y: 0.125, z });
      fourWheels(p, 0.07, -0.07, 0.05, 0.028, "#e8e2d0"); carLamps(p, 0.112, 0.085, 0.03);
      return p.merge(); },
    // ---- 1950
    humpback: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.24, 0.05, 0.12, 3, 0.022), c, { y: 0.055 });
      p.add(new RoundedBoxGeometry(0.14, 0.05, 0.105, 3, 0.024), c, { x: -0.02, y: 0.095 });
      p.add(new THREE.BoxGeometry(0.11, 0.028, 0.108), CAR_GLASS, { x: -0.02, y: 0.1 });
      p.add(new THREE.BoxGeometry(0.01, 0.012, 0.09), "#c9ced2", { x: 0.122, y: 0.045 });
      fourWheels(p, 0.075, -0.075, 0.055, 0.024); carLamps(p, 0.12, 0.065, 0.04);
      return p.merge(); },
    beetle: (c) => { const p = parts();
      p.add(new THREE.SphereGeometry(0.1, 14, 10).scale(1.15, 0.62, 0.62), c, { y: 0.055 });
      p.add(new THREE.SphereGeometry(0.068, 12, 8).scale(1.15, 0.7, 0.85), CAR_GLASS, { x: -0.005, y: 0.085 });
      p.add(new THREE.SphereGeometry(0.066, 12, 8).scale(1.2, 0.72, 0.9), c, { x: -0.005, y: 0.09 });
      fourWheels(p, 0.07, -0.07, 0.055, 0.024); carLamps(p, 0.1, 0.06, 0.035);
      return p.merge(); },
    delivery: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.09, 0.08, 0.12, 2, 0.02), c, { x: 0.09, y: 0.07 });
      p.add(new THREE.BoxGeometry(0.02, 0.03, 0.11), CAR_GLASS, { x: 0.13, y: 0.09 });
      p.add(new RoundedBoxGeometry(0.18, 0.11, 0.13, 2, 0.012), "#e8e2d0", { x: -0.06, y: 0.085 });
      fourWheels(p, 0.09, -0.1, 0.058, 0.026); carLamps(p, 0.135, 0.06, 0.045);
      return p.merge(); },
    // ---- 1968
    amazon: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.27, 0.045, 0.125, 2, 0.012), c, { y: 0.05 });
      p.add(new RoundedBoxGeometry(0.13, 0.045, 0.11, 2, 0.014), "#f2f0ea", { x: -0.015, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.11, 0.03, 0.113), CAR_GLASS, { x: -0.015, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.01, 0.014, 0.11), "#c9ced2", { x: 0.137, y: 0.045 });
      fourWheels(p, 0.085, -0.085, 0.058, 0.024); carLamps(p, 0.135, 0.055, 0.042);
      return p.merge(); },
    vwbus: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.24, 0.07, 0.13, 3, 0.025), c, { y: 0.06 });
      p.add(new RoundedBoxGeometry(0.24, 0.06, 0.128, 3, 0.025), "#f2f0ea", { y: 0.115 });
      p.add(new THREE.BoxGeometry(0.2, 0.03, 0.131), CAR_GLASS, { x: -0.01, y: 0.115 });
      p.add(new THREE.BoxGeometry(0.01, 0.034, 0.1), CAR_GLASS, { x: 0.121, y: 0.115 });
      fourWheels(p, 0.08, -0.08, 0.06, 0.024); carLamps(p, 0.121, 0.06, 0.045);
      return p.merge(); },
    lorry: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.1, 0.09, 0.13, 2, 0.015), c, { x: 0.12, y: 0.08 });
      p.add(new THREE.BoxGeometry(0.02, 0.035, 0.12), CAR_GLASS, { x: 0.165, y: 0.1 });
      p.add(new THREE.BoxGeometry(0.22, 0.1, 0.135), "#7f8a8f", { x: -0.06, y: 0.09 });
      for (const x of [0.12, -0.04, -0.13]) for (const z of [-0.06, 0.06]) carWheel(p, x, z, 0.026);
      carLamps(p, 0.171, 0.06, 0.05);
      return p.merge(); },
    // ---- 2002
    hatch: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.22, 0.05, 0.12, 3, 0.02), c, { y: 0.05 });
      p.add(new RoundedBoxGeometry(0.15, 0.05, 0.11, 3, 0.022), c, { x: -0.025, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.13, 0.028, 0.113), CAR_GLASS, { x: -0.02, y: 0.093 });
      fourWheels(p, 0.07, -0.07, 0.055, 0.024); carLamps(p, 0.11, 0.06, 0.042);
      return p.merge(); },
    estate: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.28, 0.05, 0.125, 3, 0.02), c, { y: 0.05 });
      p.add(new RoundedBoxGeometry(0.2, 0.048, 0.115, 3, 0.02), c, { x: -0.035, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.18, 0.026, 0.118), CAR_GLASS, { x: -0.03, y: 0.093 });
      p.add(new THREE.BoxGeometry(0.16, 0.005, 0.09), "#2a2e33", { x: -0.04, y: 0.118 }); // roof rails
      fourWheels(p, 0.09, -0.09, 0.058, 0.025); carLamps(p, 0.14, 0.06, 0.045);
      return p.merge(); },
    suv: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.26, 0.07, 0.135, 3, 0.022), c, { y: 0.065 });
      p.add(new RoundedBoxGeometry(0.18, 0.05, 0.125, 3, 0.02), c, { x: -0.025, y: 0.115 });
      p.add(new THREE.BoxGeometry(0.16, 0.03, 0.128), CAR_GLASS, { x: -0.02, y: 0.118 });
      fourWheels(p, 0.085, -0.085, 0.062, 0.03); carLamps(p, 0.13, 0.08, 0.048);
      return p.merge(); },
    van: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.28, 0.12, 0.135, 3, 0.022), c, { y: 0.085 });
      p.add(new THREE.BoxGeometry(0.03, 0.035, 0.128), CAR_GLASS, { x: 0.12, y: 0.115 });
      fourWheels(p, 0.09, -0.09, 0.062, 0.026); carLamps(p, 0.14, 0.06, 0.048);
      return p.merge(); },
  };
  // which vehicles each era puts on the streets, how common they are, their paint and pace
  const ERA_TRAFFIC = {
    1: [{ type: "wagon", w: 5, paints: ["#8a6a3c", "#6d5a3e"], speed: 0.45 }, { type: "carriage", w: 2, paints: ["#1d1a18", "#3a2a22"], speed: 0.55 }, { type: "model_t", w: 1.2, paints: ["#15171a", "#263238"], speed: 0.8 }],
    2: [{ type: "humpback", w: 4, paints: ["#1d2a3a", "#2b2f33", "#c9b98f", "#4d6a55"], speed: 1.0 }, { type: "beetle", w: 2, paints: ["#6f8fa8", "#b8a77a", "#2b2f33"], speed: 0.95 }, { type: "delivery", w: 1.5, paints: ["#3f6a4a", "#8a2f2a"], speed: 0.85 }, { type: "wagon", w: 0.5, paints: ["#8a6a3c"], speed: 0.45 }],
    3: [{ type: "amazon", w: 4, paints: ["#b0342c", "#2f5d8a", "#e6d7a8", "#3f6f4a"], speed: 1.15 }, { type: "beetle", w: 1.5, paints: ["#e3b23c", "#7fa8c9", "#c75c3a"], speed: 1.0 }, { type: "vwbus", w: 1.5, paints: ["#d2553a", "#3d8ac2", "#e0b43a"], speed: 1.0 }, { type: "lorry", w: 1.2, paints: ["#c0392b", "#2c5a8a"], speed: 0.9 }],
    4: [{ type: "hatch", w: 3, paints: ["#c3c8cc", "#1f2328", "#b8312f", "#f2f3f4"], speed: 1.25 }, { type: "estate", w: 3, paints: ["#8c939a", "#1d2a3a", "#f2f3f4", "#4a5056"], speed: 1.25 }, { type: "suv", w: 1.5, paints: ["#2b2f33", "#e8e8e6", "#5a6b5e"], speed: 1.2 }, { type: "van", w: 1.2, paints: ["#f2f3f4", "#d9dcdf"], speed: 1.1 }],
  };
  const MAX_CARS = 520, CAR_DENSITY = 2.2; // vehicles per tile of a jammed street
  const RUSH_MAX = 1.6;
  let streetLife = 1; // settings: 1 full, 0.5 light, 0 off
  function setStreetLife(f) { streetLife = f; }
  let carSets = {}, carMeshes = [], cars = [], carKey = "";
  const carGroup = new THREE.Group();
  ctx.scene.add(carGroup);
  const carDummy = new THREE.Object3D();
  // car headlights and tail lights after dark: two glows at each end, placed every frame
  const CAR_LIGHTS = 1600;
  const carLightGeo = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0); return g; };
  const carHeads = new THREE.Points(carLightGeo(CAR_LIGHTS), ctx.carHeadMat), carTails = new THREE.Points(carLightGeo(CAR_LIGHTS), ctx.carTailMat);
  for (const p of [carHeads, carTails]) { p.frustumCulled = false; carGroup.add(p); }
  function carMeshesFor(era) {
    if (carSets[era]) return carSets[era];
    const list = [];
    for (const k of ERA_TRAFFIC[era]) for (const paint of k.paints) {
      const m = new THREE.InstancedMesh(CAR_TYPES[k.type](paint), ctx.vcMat, 160);
      m.castShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      list.push({ mesh: m, w: k.w / k.paints.length, speed: k.speed, type: k.type });
    }
    carSets[era] = list;
    return list;
  }
  /** Spread vehicles over the streets in proportion to the traffic on them. */
  function placeCars() {
    const era = ctx.st.mode === "career" ? ctx.st.era ?? 1 : ctx.st.look ?? 4;
    const tl = trafficLevels(ctx.st);
    // placed once per traffic update, for the busiest hour; the rush fades them in and out
    const key = `${tl.at}|${era}|${ctx.st.worksVer ?? 0}`;
    if (key === carKey) return;
    const peak = (i) => Math.min(1, (tl.level(i) * RUSH_MAX) / tl.rush);
    carKey = key;
    for (const c of carMeshes) carGroup.remove(c.mesh);
    carMeshes = carMeshesFor(era);
    for (const c of carMeshes) carGroup.add(c.mesh);
    // runs of street (broken at stations and depots), each with its average traffic
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(ctx.st, idx(x, y)) && ctx.st.streetRule?.[idx(x, y)] !== 2 && !surfaceStop(x, y) && !worksAt(ctx.st, idx(x, y));
    const runs = [];
    for (const h of [true, false]) {
      const A = h ? H : W, B = h ? W : H;
      for (let c = 0; c < A; c++) {
        let a = 0;
        while (a < B) {
          const ok = (k) => (h ? street(k, c) : street(c, k));
          if (!ok(a)) { a++; continue; }
          // a run is one kind of road: it breaks where a street becomes a boulevard or a highway
          const typeAt = (k) => ctx.st.roadType?.[h ? idx(k, c) : idx(c, k)] ?? 0;
          let b = a;
          while (b + 1 < B && ok(b + 1) && typeAt(b + 1) === typeAt(a)) b++;
          if (b > a) {
            let lv = 0;
            for (let k = a; k <= b; k++) lv += peak(h ? idx(k, c) : idx(c, k));
            const T = roadTypeAt(ctx.st, h ? idx(a, c) : idx(c, a));
            const dir = ctx.st.roadDir?.[h ? idx(a, c) : idx(c, a)] ?? 0;
            // a one-way street's cars go the drawn way: +1 along the run (east or south), -1 back
            const oneway = T.id === "oneway" ? (dir === (h ? E : S) ? 1 : -1) : 0;
            runs.push({ h, c, a, b, level: lv / (b - a + 1), sum: lv, lanes: LANES[T.id] ?? LANES.street, speed: T.speed, oneway });
          }
          a = b + 1;
        }
      }
    }
    markJunctions(runs);
    const want = runs.reduce((s, r) => s + r.sum * CAR_DENSITY, 0);
    const scale = want > MAX_CARS ? MAX_CARS / want : 1;
    const total = carMeshes.reduce((s, c) => s + c.w, 0);
    const rnd = (n) => { const x = Math.sin(n * 127.1 + tl.at * 0.013) * 43758.5453; return x - Math.floor(x); };
    // the cars already out there stay where they are: each street keeps its own, and only the
    // number changes (new ones join, unseen, and show up as they turn round at a street's end)
    const fresh = !cars.length;
    const old = new Map();
    for (const c of cars) { const k = `${c.run.h}|${c.run.c}|${c.run.a}|${c.run.b}`; (old.get(k) ?? old.set(k, []).get(k)).push(c); }
    const kept = new Set();
    const next = [];
    let n = 0;
    for (const r of runs) {
      // a street's loop: up one side and back down the other, with a U-turn at each end
      const loop = loopLen(r, 0.3);
      const room = Math.floor(loop / CAR_GAP); // bumper to bumper, no closer
      const count = Math.min(room, Math.round(r.sum * CAR_DENSITY * scale + rnd(n++) * 0.6 - 0.3));
      const mine = (old.get(`${r.h}|${r.c}|${r.a}|${r.b}`) ?? []).filter((c) => carMeshes.includes(c.kind));
      // too many now: the ones out of sight go first
      mine.sort((a, b) => (a.shown ? 1 : 0) - (b.shown ? 1 : 0));
      const stay = mine.slice(Math.max(0, mine.length - Math.max(0, count)));
      const list = [...stay];
      while (list.length < count) {
        let pick = rnd(n++) * total, kind = carMeshes[0];
        for (const c of carMeshes) { pick -= c.w; if (pick <= 0) { kind = c; break; } }
        // a newcomer goes in the middle of the biggest gap
        let s0 = rnd(n++) * loop;
        if (list.length) {
          const ss = list.map((c) => c.s).sort((a, b) => a - b);
          let best = 0, gap = -1;
          for (let k = 0; k < ss.length; k++) { const g = ((ss[(k + 1) % ss.length] - ss[k] + loop) % loop) || loop; if (g > gap) { gap = g; best = ss[k] + g / 2; } }
          s0 = best % loop;
        }
        list.push({ run: r, phase: s0 / loop, s: s0, loop, v: 0, vmax: 1, kind, need: rnd(n++), seed: Math.floor(rnd(n++) * 1e9), shown: fresh ? undefined : false });
      }
      if (!list.length) continue;
      // the slowest vehicle sets the pace (a horse and cart holds everyone up), slower in a jam
      const pace = Math.min(...list.map((c) => c.kind.speed)) * (0.9 + rnd(n++) * 0.2) * (1 - 0.5 * r.level) * (r.speed ?? 1);
      for (const c of list) { c.run = r; c.loop = loop; c.s %= loop; c.vmax = pace; if (fresh) c.v = pace; kept.add(c); next.push(c); }
    }
    for (const c of cars) if (!kept.has(c)) { leaveCrossing(c); c.gone = true; }
    cars = next;
    // the very first time, nobody may start out inside a crossing that the cross street holds
    if (fresh) for (const c of cars) {
      const side = drivesRight(ctx.st) ? 1 : -1;
      for (let tries = 0; tries < 3; tries++) {
        const here = streamTile(c, c.s, laneOf(c), side, 0.3);
        if (!streetCross[here]) break;
        const j = crossing.get(here);
        if (!j || j.h === c.run.h) { const jj = j ?? { h: c.run.h, users: new Set(), waitSince: null, waitH: null }; if (!j) crossing.set(here, jj); jj.users.add(c); c.claim = here; break; }
        c.s = (c.s - 1 + c.loop) % c.loop; // back up a tile and try again
      }
    }
  }
  /**
   * A one-way street's cars come in round the corner from a side street at its start and turn off
   * into one at its end (they're only drawn along the street itself, going its way).
   */
  function oneWayCorner(r, q) {
    const dir = r.oneway, h = r.h;
    const along = h ? q.gx : q.gy, enter = dir > 0 ? r.a : r.b, leave = dir > 0 ? r.b : r.a;
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(ctx.st, idx(x, y));
    const sideAt = (c) => { const pick = [1, -1].find((sg) => (h ? street(c, r.c + sg) : street(r.c + sg, c))); return pick ?? 0; };
    const fx = h ? dir : 0, fy = h ? 0 : dir; // heading along the street
    const SPAN = 0.45;
    // distance gone from the start of the visible run, and still to go to its end
    const done = (along - (enter - dir * 0.2)) * dir, left = (leave + dir * 0.2 - along) * dir;
    let k = 0, sg = 0, out = true;
    if (left < SPAN) { sg = sideAt(leave); k = 1 - left / SPAN; }
    else if (done < SPAN) { sg = sideAt(enter); k = 1 - done / SPAN; out = false; }
    if (!sg || k <= 0) return;
    const sx = h ? 0 : sg, sy = h ? sg : 0; // towards the side street
    const e = k * k * 0.32; // a curve: slow at first, then round the corner
    if (out) { q.gx += sx * e; q.gy += sy * e; q.rot += Math.atan2(-(fy + sy * k), fx + sx * k) - Math.atan2(-fy, fx); }
    else { q.gx += sx * e; q.gy += sy * e; q.rot += Math.atan2(-(fy - sy * k), fx - sx * k) - Math.atan2(-fy, fx); }
  }
  /** In a roundabout, keep out of the island: swing round it, facing the way round. */
  function roundIsland(q, r) {
    const tx = Math.round(q.gx), ty = Math.round(q.gy);
    if (ctlAt(ctx.st, idx(tx, ty)) !== "roundabout") return q;
    let dx = q.gx - tx, dy = q.gy - ty, d = Math.hypot(dx, dy);
    if (d >= r) return q;
    const fx = Math.cos(q.rot), fy = -Math.sin(q.rot); // which way it's heading (grid x, grid y)
    if (d < 1e-3) { dx = -fy; dy = fx; d = 1; }
    q.gx = tx + (dx / d) * r; q.gy = ty + (dy / d) * r;
    // the tangent that keeps it going roughly the same way
    let ux = -dy / d, uy = dx / d;
    if (ux * fx + uy * fy < 0) { ux = -ux; uy = -uy; }
    q.rot = Math.atan2(-uy, ux);
    return q;
  }
  /** A stop that takes up the street (not an underground station, which traffic drives over). */
  const surfaceStop = (x, y) => { const q = stationAt(ctx.st, x, y); return !!q && !q.under; };
  /** Mark the tiles where a horizontal street run and a vertical one meet. */
  function markJunctions(runs) {
    const hor = new Uint8Array(W * H), ver = new Uint8Array(W * H);
    for (const r of runs) for (let k = r.a; k <= r.b; k++) { if (r.h) hor[idx(k, r.c)] = 1; else ver[idx(r.c, k)] = 1; }
    streetCross = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) streetCross[i] = hor[i] & ver[i];
  }
  /**
   * Where a vehicle is on its street right now. Vehicles go up and down their street, turning
   * round at each end (a U-turn across the road), so nobody pops in or out of thin air or water.
   * Returns grid position and heading (rotation about y).
   */
  const pose = { gx: 0, gy: 0, rot: 0, turn: false, leg: 1 };
  function runPose(r, phase, speed, dir0, lane, side, gt, margin) {
    const L = Math.max(0.1, r.b - r.a + 1 - 2 * margin), start = r.a - 0.5 + margin;
    const turn = 0.5, loop = 2 * (L + turn);
    let t = ((((phase + (dir0 < 0 ? 0.5 : 0)) * loop + gt * speed) % loop) + loop) % loop;
    let along, lat, th; // along the street, across it (+1 = this leg's own lane), and how far round (0..2π)
    pose.turn = !(t < L || (t >= L + turn && t < 2 * L + turn));
    pose.leg = t < L ? 1 : t >= L + turn && t < 2 * L + turn ? -1 : 0;
    if (t < L) { along = t; lat = 1; th = 0; }
    else if ((t -= L) < turn) { const a = (t / turn) * Math.PI; along = L + Math.sin(a) * 0.06; lat = Math.cos(a); th = a; }
    else if ((t -= turn) < L) { along = L - t; lat = -1; th = Math.PI; }
    else { const a = ((t - L) / turn) * Math.PI; along = -Math.sin(a) * 0.06; lat = -Math.cos(a); th = Math.PI + a; }
    const off = lat * lane * side;
    if (r.h) { pose.gx = start + along; pose.gy = r.c + off; pose.rot = th * side; }
    else { pose.gx = r.c - off; pose.gy = start + along; pose.rot = -Math.PI / 2 + th * side; }
    return pose;
  }
  // ---- street vehicles that wait their turn. Each keeps its own place along its street's loop,
  // brakes for the one ahead in its lane, and takes turns at junctions: traffic along one street
  // holds the crossing while it's busy, the cross street waits at the stop line, and as soon as
  // someone is waiting the next ones let the crossing clear so they get their go.
  const loopLen = (r, margin) => 2 * (Math.max(0.1, r.b - r.a + 1 - 2 * margin) + 0.5);
  let streetCross = new Uint8Array(0); // street tiles where a street of each direction meets
  const crossing = new Map(); // junction tile -> { h: is it horizontal traffic in there, users: Set, waitSince }
  /** The tile under a point s along a street's loop. */
  function streamTile(c, s, lane, side, margin) {
    const q = runPose(c.run, s / c.loop, 0, 1, lane, side, 0, margin);
    return idx(Math.round(q.gx), Math.round(q.gy));
  }
  function leaveCrossing(c) {
    if (c.claim == null) return;
    const j = crossing.get(c.claim);
    if (j) { j.users.delete(c); if (!j.users.size) crossing.delete(c.claim); }
    c.claim = null;
  }
  /** Move every vehicle in the list on by dt seconds. */
  function stepStream(list, dt, lane, margin, gap, look, side, accel) {
    if (dt <= 0) return;
    const laneFor = typeof lane === "function" ? lane : () => lane;
    // the gap to the next one along each street (only ones you can see count)
    const byRun = new Map();
    for (const c of list) { c.room = Infinity; if (c.shown) (byRun.get(c.run) ?? byRun.set(c.run, []).get(c.run)).push(c); }
    for (const cs of byRun.values()) {
      if (cs.length < 2) continue;
      cs.sort((a, b) => a.s - b.s);
      for (let i = 0; i < cs.length; i++) { const c = cs[i], nx = cs[(i + 1) % cs.length]; c.room = ((nx.s - c.s + c.loop) % c.loop) - gap; }
    }
    const now = ctx.st.t;
    for (const c of list) {
      if (!c.shown || offLeg(c, margin)) {
        leaveCrossing(c);
        c.v = c.vmax;
        c.s = (c.s + c.vmax * dt) % c.loop;
        // may it show up here? only with a clear gap to everyone already on the street
        const cs = byRun.get(c.run);
        c.clear = !cs || cs.every((o) => { const d = Math.abs(o.s - c.s) % c.loop; return Math.min(d, c.loop - d) > gap * 1.15; });
        continue;
      }
      const ln = laneFor(c), here = streamTile(c, c.s, ln, side, margin), ahead = streamTile(c, c.s + look, ln, side, margin);
      // out of the crossing (and not about to go back in): let it go
      if (c.claim != null && here !== c.claim && ahead !== c.claim) leaveCrossing(c);
      let want = c.vmax;
      // a zebra crossing by a stop: give way while someone's on it
      const zb = ahead !== here ? ctx.zebraAt.get(ahead) : null;
      if (zb && zb.h === c.run.h && ctx.zebraBusy(ahead)) want = 0;
      // a level crossing with its booms down: wait for the train
      if (ahead !== here && ctx.boomsDown?.has(ahead)) want = 0;
      if (ahead !== here && streetCross[ahead] && c.claim !== ahead) {
        const j = crossing.get(ahead);
        const mine = c.run.h;
        // free, or my direction already has it and nobody across is waiting: in I go, but only
        // with room to get out the other side (the yellow box: never get stuck in a crossing).
        // Lights: only on green. A roundabout: anyone, two at a time.
        const ctl = ctlAt(ctx.st, ahead);
        const red = ((ctl === "lights" || ctl === "priority") && ctx.signNow.get(ahead) !== (mine ? "h" : "v")) || (ctl === "roundabout" && ctx.signNow.get(ahead) === "tram"); // a tram roundabout: wait while a tram crosses
        const free = !red && (ctl === "roundabout" ? !j || j.users.size < 2 : !j || (j.h === mine && !(j.waitSince != null && j.waitH !== mine)));
        const clear = c.room >= look + 0.85;
        if (!clear && (c.wait ?? 0) < 12) { want = 0; c.wait = (c.wait ?? 0) + dt; }
        else if (free || (!red && (c.wait ?? 0) > 12)) {
          leaveCrossing(c);
          const jj = j ?? { h: mine, users: new Set(), waitSince: null, waitH: null };
          if (!j) crossing.set(ahead, jj);
          if (jj.waitH === mine) { jj.waitSince = null; jj.waitH = null; }
          jj.users.add(c);
          c.claim = ahead;
          c.wait = 0;
        } else {
          // wait at the stop line, and let the crossing know someone's waiting
          want = 0;
          c.wait = (c.wait ?? 0) + dt;
          if (!red && j && j.h !== mine && j.waitSince == null) { j.waitSince = now; j.waitH = mine; }
        }
      } else c.wait = 0;
      // keep your distance from the one ahead
      if (c.room < Infinity) want = Math.min(want, Math.max(0, c.room * 3));
      const dv = want - c.v;
      c.v = Math.max(0, c.v + Math.max(-5 * dt, Math.min(accel * dt, dv)));
      c.s = (c.s + Math.min(c.v * dt, Math.max(0, c.room))) % c.loop;
    }
  }
  // little puffs of exhaust behind engines (none behind horses); 1960s cars are the smokiest
  const EXH_N = 420;
  const exhPos = new Float32Array(EXH_N * 3);
  const exhGeo = new THREE.BufferGeometry();
  exhGeo.setAttribute("position", new THREE.BufferAttribute(exhPos, 3));
  const exhaust = new THREE.Points(exhGeo, new THREE.PointsMaterial({ size: 0.13, map: ctx.glowTex, color: "#8d9196", transparent: true, opacity: 0.32, depthWrite: false }));
  exhaust.frustumCulled = false;
  ctx.scene.add(exhaust);
  // diesel buses: bigger, darker puffs
  const BUS_EXH_N = 360, busExhPos = new Float32Array(BUS_EXH_N * 3), busExhGeo = new THREE.BufferGeometry();
  busExhGeo.setAttribute("position", new THREE.BufferAttribute(busExhPos, 3));
  const busExhaust = new THREE.Points(busExhGeo, new THREE.PointsMaterial({ size: 0.27, map: ctx.glowTex, color: "#c4c7cb", transparent: true, opacity: 0.6, depthWrite: false }));
  busExhaust.frustumCulled = false;
  ctx.scene.add(busExhaust);
  // foam behind boats
  const WAKE_N = 400, wakePos = new Float32Array(WAKE_N * 3), wakeGeo = new THREE.BufferGeometry(), tmpV = new THREE.Vector3();
  wakeGeo.setAttribute("position", new THREE.BufferAttribute(wakePos, 3));
  const wake = new THREE.Points(wakeGeo, new THREE.PointsMaterial({ size: 0.12, map: ctx.glowTex, color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
  wake.frustumCulled = false;
  ctx.scene.add(wake);
  let humLevel = 0, lastCarT = null, lastBikeT = null;
  const camTarget = new THREE.Vector3();
  function updateCars() {
    if (!ctx.st) return;
    placeCars();
    for (const c of carMeshes) c.mesh.count = 0;
    const gt = ctx.st.t;
    const era = ctx.st.mode === "career" ? ctx.st.era ?? 1 : ctx.st.look ?? 4;
    const puffs = era === 1 ? 0 : era === 3 ? 2 : 1;
    const side = drivesRight(ctx.st) ? 1 : -1;
    let k = 0, near = 0;
    camTarget.copy(ctx.controls.target);
    const vis = Math.min(1, trafficLevels(ctx.st).rush / RUSH_MAX) * streetLife;
    // smooth game time (between simulation steps), so traffic glides at any frame rate
    const tNow = ctx.st.t + (interp.alpha < 1 ? interp.alpha * 0.05 : 0);
    const dt = Math.max(0, Math.min(0.25, tNow - (lastCarT ?? tNow)));
    lastCarT = tNow;
    ctx.updateStreetSignals();
    stepStream(cars, dt, laneOf, 0.3, CAR_GAP, 0.55, side, 1.2);
    const lightsOn = (ctx.lastTime.glow ?? 0) > 0.03;
    const headPos = carHeads.geometry.attributes.position.array, tailPos = carTails.geometry.attributes.position.array;
    let nLights = 0;
    for (const car of cars) {
      const m = car.kind.mesh;
      if (m.count >= m.instanceMatrix.count) continue;
      // keep to your side in the outer lane, a car's length inside the street's ends, U-turn at each end
      const q = roundIsland(runPose(car.run, car.s / car.loop, 0, 1, laneOf(car), side, 0, 0.3), 0.33);
      // as the rush grows or fades, cars join or leave only while turning round at a street's end
      const want = car.need <= vis;
      if (car.shown === undefined || (want !== car.shown && q.turn)) {
        const here = idx(Math.round(q.gx), Math.round(q.gy)), j = streetCross[here] ? crossing.get(here) : null;
        if (!(want && ((j && j.h !== car.run.h) || (car.shown === false && car.clear === false)))) car.shown = want;
      }
      if (!car.shown) continue;
      if (car.run.oneway && (q.turn || q.leg !== car.run.oneway)) continue; // round the block, out of sight
      if (car.run.oneway) oneWayCorner(car.run, q);
      const [wx, wz] = toWorld(q.gx, q.gy);
      carDummy.position.set(wx, LAND_TOP, wz);
      carDummy.rotation.set(0, q.rot, 0);
      carDummy.updateMatrix();
      m.setMatrixAt(m.count++, carDummy.matrix);
      if (lightsOn && nLights < CAR_LIGHTS - 2) {
        const fx = Math.cos(q.rot), fz = -Math.sin(q.rot), rx = Math.sin(q.rot), rz = Math.cos(q.rot);
        for (const sg of [-1, 1]) {
          headPos.set([wx + fx * 0.13 + rx * sg * 0.04, LAND_TOP + 0.045, wz + fz * 0.13 + rz * sg * 0.04], nLights * 3);
          tailPos.set([wx - fx * 0.13 + rx * sg * 0.04, LAND_TOP + 0.05, wz - fz * 0.13 + rz * sg * 0.04], nLights * 3);
          nLights++;
        }
      }
      if (Math.abs(wx - camTarget.x) + Math.abs(wz - camTarget.z) < 4) near++;
      // exhaust drifts up and back from the tail pipe
      const fx = Math.cos(carDummy.rotation.y), fz = -Math.sin(carDummy.rotation.y);
      for (let j = 0; j < puffs && k < EXH_N; j++, k++) {
        const u = (((gt * 1.4 + car.phase * 13 + j * 0.5) % 1) + 1) % 1;
        exhPos[k * 3] = wx - fx * (0.15 + u * 0.12);
        exhPos[k * 3 + 1] = LAND_TOP + 0.03 + u * 0.16;
        exhPos[k * 3 + 2] = wz - fz * (0.15 + u * 0.12);
      }
    }
    for (const c of carMeshes) c.mesh.instanceMatrix.needsUpdate = true;
    let bk = 0;
    // buses rumble too, and diesel ones puff from the tail pipe: a little while idling at a stop,
    // a thick dark cloud as they pull away, and most from the old ones with chrome grilles
    let wk = 0;
    for (const v of ctx.st.vehicles) {
      const def = modelOf(v);
      if (def.kind === "ferry") {
        const g = vehicleMeshes.get(v.id), sec = g?.userData.secs[0];
        if (!sec || !streetLife) continue;
        const spd = (v.speed ?? 0) / Math.max(0.1, def.speed);
        const fx = Math.cos(sec.rotation.y), fz = -Math.sin(sec.rotation.y), len = def.sections[0].len;
        // the funnel smokes: thick from a steamer, a wisp from a motor boat
        const fu = sec.userData.funnel;
        if (fu) {
          sec.updateWorldMatrix(true, false);
          tmpV.copy(fu);
          sec.localToWorld(tmpV);
          const n = def.shape.boat === "steam" ? 6 : 2;
          for (let j = 0; j < n && bk < BUS_EXH_N; j++, bk++) {
            const u = (((gt * 0.9 + v.id * 0.37 + j / n) % 1) + 1) % 1;
            busExhPos[bk * 3] = tmpV.x - fx * u * 0.25 + Math.sin(v.id + j) * 0.03 * u;
            busExhPos[bk * 3 + 1] = tmpV.y + u * 0.35;
            busExhPos[bk * 3 + 2] = tmpV.z - fz * u * 0.25 + Math.cos(v.id + j) * 0.03 * u;
          }
        }
        // a V of foam behind the stern while under way
        if (spd > 0.1) for (let j = 0; j < 10 && wk < WAKE_N; j++, wk++) {
          const u = (((gt * 0.8 + v.id * 0.13 + j / 10) % 1) + 1) % 1, sg = j % 2 ? 1 : -1;
          const back = len / 2 + u * 0.9, side = sg * (0.05 + u * 0.28) * Math.min(1, spd * 1.5);
          wakePos[wk * 3] = sec.position.x - fx * back + fz * side;
          wakePos[wk * 3 + 1] = WATER_Y + 0.012;
          wakePos[wk * 3 + 2] = sec.position.z - fz * back - fx * side;
        }
        continue;
      }
      if (def.kind !== "bus") continue;
      const g = vehicleMeshes.get(v.id), sec = g?.userData.secs[0];
      if (sec?.visible && Math.abs(sec.position.x - camTarget.x) + Math.abs(sec.position.z - camTarget.z) < 4) near += 2;
      if (def.shape.battery || !streetLife) continue;
      const rear = g?.userData.secs[g.userData.secs.length - 1];
      if (!rear?.visible) continue;
      const len = def.sections[def.sections.length - 1].len;
      const spd = (v.speed ?? 0) / Math.max(0.1, def.speed);
      const pulling = spd > 0.02 && spd < 0.6;
      const n = (def.shape.grille ? 3 : 2) + (pulling ? 4 : 0);
      const fx = Math.cos(rear.rotation.y), fz = -Math.sin(rear.rotation.y);
      const px = rear.position.x - fx * (len / 2 + 0.01) + fz * 0.08, pz = rear.position.z - fz * (len / 2 + 0.01) - fx * 0.08;
      for (let j = 0; j < n && bk < BUS_EXH_N; j++, bk++) {
        const u = (((gt * (pulling ? 2.2 : 1.1) + v.id * 0.37 + j / n) % 1) + 1) % 1;
        const drift = Math.sin(v.id * 3.1 + j * 1.7) * 0.05 * u;
        busExhPos[bk * 3] = px - fx * u * 0.2 + fz * drift;
        busExhPos[bk * 3 + 1] = LAND_TOP + 0.03 + u * (pulling ? 0.32 : 0.18);
        busExhPos[bk * 3 + 2] = pz - fz * u * 0.2 - fx * drift;
      }
    }
    exhGeo.setDrawRange(0, k);
    exhGeo.attributes.position.needsUpdate = true;
    // smoke isn't lit, so fade it at night instead of letting it glow
    const night = ctx.lastTime.glow ?? 0;
    busExhaust.material.opacity = 0.6 - night * 0.38;
    exhaust.material.opacity = 0.32 - night * 0.18;
    wakeGeo.setDrawRange(0, wk);
    wakeGeo.attributes.position.needsUpdate = true;
    busExhGeo.setDrawRange(0, bk);
    busExhGeo.attributes.position.needsUpdate = true;
    for (const p of [carHeads, carTails]) { p.geometry.setDrawRange(0, lightsOn ? nLights : 0); p.geometry.attributes.position.needsUpdate = true; }
    const camDist = ctx.camera.position.distanceTo(ctx.controls.target);
    humLevel = Math.min(1, near / 10) * Math.min(1, 7 / Math.max(1, camDist));
  }
  /** How loud the traffic around the view is (0..1), for the engine sound. */
  const trafficHum = () => humLevel;

  // ---- cyclists along the kerbs, and people strolling on car-free streets
  const BIKE_LANE = 0.385, MAX_BIKES = 260, MAX_STROLL = 320;
  function cyclistGeo(coat) {
    const p = parts();
    for (const x of [-0.05, 0.05]) p.add(new THREE.TorusGeometry(0.026, 0.005, 5, 12), "#22262a", { x, y: 0.03 });
    p.add(new THREE.BoxGeometry(0.1, 0.008, 0.008), "#3b4248", { y: 0.05, rz: 0.15 });
    p.add(new RoundedBoxGeometry(0.03, 0.06, 0.035, 1, 0.01), coat, { x: -0.005, y: 0.095 });
    p.add(new THREE.SphereGeometry(0.016, 8, 6), "#e8c4a0", { x: 0.0, y: 0.14 });
    return p.merge();
  }
  function personGeo(coat) {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.018, 0.022, 0.08, 8), coat, { y: 0.04 });
    p.add(new THREE.SphereGeometry(0.015, 8, 6), "#e8c4a0", { y: 0.095 });
    return p.merge();
  }
  const COATS = ["#e0453a", "#3a7fd0", "#f2c23a", "#4caf6a", "#9a5bc4", "#f4f0e4"];
  const bikeMeshes = COATS.map((c) => { const m = new THREE.InstancedMesh(cyclistGeo(c), ctx.vcMat, 80); m.count = 0; m.frustumCulled = false; m.castShadow = true; carGroup.add(m); return m; });
  const strollMeshes = COATS.map((c) => { const m = new THREE.InstancedMesh(personGeo(c), ctx.vcMat, 90); m.count = 0; m.frustumCulled = false; m.castShadow = true; carGroup.add(m); return m; });
  let bikes = [], strollers = [], peopleKey = "";
  function placePeople() {
    const tl = trafficLevels(ctx.st);
    const key = `${tl.at}|${ctx.st.roadCount ?? 0}`;
    if (key === peopleKey) return;
    peopleKey = key;
    const peakBike = (i) => Math.min(1, (tl.bike(i) * RUSH_MAX) / tl.rush);
    const rnd = (n) => { const x = Math.sin(n * 91.7 + tl.at * 0.021) * 43758.5453; return x - Math.floor(x); };
    // cyclists: runs of street (car-free ones too) with their share of bike trips
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(ctx.st, idx(x, y)) && !surfaceStop(x, y) && ctx.st.roadType?.[idx(x, y)] !== 3; // no cyclists on a highway
    const runs = [];
    for (const h of [true, false]) {
      const A = h ? H : W, B = h ? W : H;
      for (let c = 0; c < A; c++) {
        let a = 0;
        while (a < B) {
          const ok = (k) => (h ? street(k, c) : street(c, k));
          if (!ok(a)) { a++; continue; }
          let b = a;
          while (b + 1 < B && ok(b + 1)) b++;
          if (b > a) { let s = 0; for (let k = a; k <= b; k++) s += peakBike(h ? idx(k, c) : idx(c, k)); runs.push({ h, c, a, b, sum: s }); }
          a = b + 1;
        }
      }
    }
    const want = runs.reduce((s, r) => s + r.sum * 2.4, 0), scale = want > MAX_BIKES ? MAX_BIKES / want : 1;
    // cyclists already riding keep riding; only the number on each street changes
    const freshB = !bikes.length;
    const oldB = new Map();
    for (const b of bikes) { const k = `${b.run.h}|${b.run.c}|${b.run.a}|${b.run.b}`; (oldB.get(k) ?? oldB.set(k, []).get(k)).push(b); }
    const keptB = new Set(), nextB = [];
    let n = 0;
    for (const r of runs) {
      const loop = loopLen(r, 0.22);
      const count = Math.min(Math.floor(loop / 0.3), Math.round(r.sum * 2.4 * scale + rnd(n++) * 0.6 - 0.3));
      const mine = (oldB.get(`${r.h}|${r.c}|${r.a}|${r.b}`) ?? []).sort((a, b) => (a.shown ? 1 : 0) - (b.shown ? 1 : 0));
      const list = mine.slice(Math.max(0, mine.length - Math.max(0, count)));
      const pace = list[0]?.vmax ?? 0.5 + rnd(n++) * 0.25;
      while (list.length < count) {
        let s0 = rnd(n++) * loop;
        if (list.length) {
          const ss = list.map((c) => c.s).sort((a, b) => a - b);
          let gap = -1;
          for (let k = 0; k < ss.length; k++) { const g = ((ss[(k + 1) % ss.length] - ss[k] + loop) % loop) || loop; if (g > gap) { gap = g; s0 = (ss[k] + g / 2) % loop; } }
        }
        list.push({ run: r, phase: s0 / loop, s: s0, loop, v: freshB ? pace : 0, vmax: pace, need: rnd(n++), seed: Math.floor(rnd(n++) * 1e9), mesh: bikeMeshes[Math.floor(rnd(n++) * bikeMeshes.length)], shown: freshB ? undefined : false });
      }
      for (const b of list) { b.run = r; b.loop = loop; b.s %= loop; keptB.add(b); nextB.push(b); }
    }
    for (const b of bikes) if (!keptB.has(b)) { leaveCrossing(b); b.gone = true; }
    bikes = nextB;
    // strollers on car-free streets, placed for a busy afternoon; the hour decides how many are out
    const busy = 2.4;
    strollers = [];
    const isSt = (x, y) => x >= 0 && y >= 0 && x < W && y < H && ctx.st.zone[idx(x, y)] === ZONE.STREET;
    for (let i = 0; i < W * H && strollers.length < MAX_STROLL; i++) {
      if (!isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      // a promenade: people stroll up and down the walk down its middle
      if (ctx.st.roadType?.[i] === 4 && !(ctx.st.track[i] & TRACK_HAS)) {
        const x = i % W, y = (i / W) | 0, ew = isSt(x - 1, y) && isSt(x + 1, y), ns = isSt(x, y - 1) && isSt(x, y + 1);
        if (ew === ns) continue;
        const count = Math.round(busy * 0.8 + rnd(n++) * 1.2 - 0.4);
        for (let k = 0; k < count; k++) strollers.push({ prom: ew ? "h" : "v", need: rnd(n++), x, y, lat: (rnd(n++) - 0.5) * 0.08, phase: rnd(n++) * 6.28, sp: 0.12 + rnd(n++) * 0.1, mesh: strollMeshes[Math.floor(rnd(n++) * strollMeshes.length)] });
        continue;
      }
      if (ctx.st.streetRule?.[i] !== 2) continue;
      const count = Math.round(busy + rnd(n++) * 1.2 - 0.4);
      for (let k = 0; k < count; k++) strollers.push({ need: rnd(n++), x: i % W, y: (i / W) | 0, ox: (rnd(n++) - 0.5) * 0.6, oy: (rnd(n++) - 0.5) * 0.6, phase: rnd(n++) * 6.28, r: 0.1 + rnd(n++) * 0.14, sp: 0.15 + rnd(n++) * 0.15, mesh: strollMeshes[Math.floor(rnd(n++) * strollMeshes.length)] });
    }
  }
  const pDummy = new THREE.Object3D();
  // ---- click a car, cyclist or waiting rider: who are they, and where are they going?
  let picked = null; // { kind, ref } — the one we're showing, followed by a marker
  const pickMarker = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 12).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#f2c23a", fog: false, depthTest: false }));
  pickMarker.renderOrder = 10;
  pickMarker.visible = false;
  ctx.scene.add(pickMarker);
  const pickTmp = new THREE.Vector3();
  /** Where a car, cyclist or rider is in the world right now (or null if it's out of sight). */
  function unitWorld(u) {
    if (!u) return null;
    if (u.kind === "rider") {
      const s = ctx.st.stations.find((q) => q.id === u.ref.sid);
      if (!s || !s.waiting.includes(u.ref.p)) return null;
      const k = ctx.riderAt.findIndex((q) => q && q.p === u.ref.p);
      if (k < 0 || k >= ctx.people.count) { const [x, z] = toWorld(s.x, s.y); return pickTmp.set(x, LAND_TOP + 0.1, z); }
      ctx.people.getMatrixAt(k, pickM); return pickTmp.setFromMatrixPosition(pickM);
    }
    const c = u.ref;
    if (!c.shown || c.gone) return null;
    const q = runPose(c.run, c.s / c.loop, 0, 1, u.kind === "bike" ? BIKE_LANE : laneOf(c), drivesRight(ctx.st) ? 1 : -1, 0, u.kind === "bike" ? 0.22 : 0.3);
    const [x, z] = toWorld(q.gx, q.gy);
    return pickTmp.set(x, LAND_TOP, z);
  }
  const pickM = new THREE.Matrix4();
  /** The car, cyclist or rider nearest the pointer on screen, within a finger's width. */
  function pickUnit(clientX, clientY, radius = 16) {
    const r = ctx.canvas.getBoundingClientRect();
    let best = null, bd = radius;
    const test = (u, wx, wy, wz) => {
      ctx.v3.set(wx, wy + 0.08, wz).project(ctx.camera);
      if (ctx.v3.z > 1 || ctx.v3.z < -1) return;
      const d = Math.hypot(((ctx.v3.x + 1) / 2) * r.width + r.left - clientX, ((1 - ctx.v3.y) / 2) * r.height + r.top - clientY);
      if (d < bd) { bd = d; best = u; }
    };
    const side = drivesRight(ctx.st) ? 1 : -1;
    for (const c of cars) if (c.shown && !c.gone && !offLeg(c)) { const q = runPose(c.run, c.s / c.loop, 0, 1, laneOf(c), side, 0, 0.3); const [x, z] = toWorld(q.gx, q.gy); test({ kind: "car", ref: c }, x, LAND_TOP, z); }
    for (const b of bikes) if (b.shown && !b.gone) { const q = runPose(b.run, b.s / b.loop, 0, 1, BIKE_LANE, side, 0, 0.22); const [x, z] = toWorld(q.gx, q.gy); test({ kind: "bike", ref: b }, x, LAND_TOP, z); }
    for (let k = 0; k < ctx.people.count; k++) { if (!ctx.riderAt[k]) continue; ctx.people.getMatrixAt(k, pickM); pickTmp.setFromMatrixPosition(pickM); test({ kind: "rider", ref: ctx.riderAt[k] }, pickTmp.x, pickTmp.y, pickTmp.z); }
    if (!best) return null;
    const w = unitWorld(best);
    const gx = w ? w.x + W / 2 - 0.5 : 0, gy = w ? w.z + H / 2 - 0.5 : 0;
    const goods = best.kind === "car" && ["wagon", "delivery", "lorry", "van"].includes(best.ref.kind.type);
    return { ...best, kind: goods ? "goods" : best.kind, gx, gy, seed: best.kind === "rider" ? (best.ref.p.hue * 7919 + Math.round(best.ref.p.t0 * 10)) : best.ref.seed, type: best.ref.kind?.type ?? null };
  }
  function selectUnit(u) { picked = u; pickMarker.visible = !!u; }
  function updatePickMarker(t) {
    if (!picked) return;
    const w = unitWorld(picked.kind === "goods" ? { ...picked, kind: "car" } : picked);
    if (!w) { pickMarker.visible = false; return; }
    pickMarker.visible = true;
    pickMarker.position.set(w.x, w.y + 0.42 + Math.sin(t * 4) * 0.03, w.z);
  }
  /**
   * People at lit junctions: four per junction, one per crossing. They wait on the corner and walk
   * over when the cars on their side stop: across the north and south arms while east-west
   * traffic has green, across the east and west arms while north-south has.
   */
  function crossingPeople(gt) {
    const ctl = ctx.allCtl();
    if (!streetLife) return;
    ctx.zebraPeople(gt);
    const half = SIGNAL_CYCLE / 2, walk = half - 1.1;
    let n = 0;
    for (const [key, kind] of Object.entries(ctl)) {
      if (kind === "roundabout") continue;
      const i = Number(key);
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      const tt0 = ctx.st.t + (i % 7) * 1.3, c = Math.floor(tt0 / SIGNAL_CYCLE), tt = tt0 - c * SIGNAL_CYCLE;
      const end = (cyc) => ((cyc + i) % 2 ? -0.46 : 0.46);
      for (let k = 0; k < 4; k++) {
        const m = strollMeshes[(i + k) % strollMeshes.length];
        if (m.count >= m.instanceMatrix.count) continue;
        const across = k < 2; // 0, 1: crossing the north and south arms (walking east-west)
        const side = k % 2 ? 1 : -1;
        let u;
        if (across) u = tt < walk ? end(c - 1) + (end(c) - end(c - 1)) * (tt / walk) : end(c);
        else u = tt < half ? end(c - 1) : tt < half + walk ? end(c - 1) + (end(c) - end(c - 1)) * ((tt - half) / walk) : end(c);
        const moving = across ? tt < walk : tt >= half && tt < half + walk;
        const x = across ? wx + u : wx + side * 0.46, z = across ? wz + side * 0.46 : wz + u;
        const dir = Math.sign(end(c) - end(c - 1));
        pDummy.position.set(x, LAND_TOP + (moving ? Math.abs(Math.sin(gt * 9 + k)) * 0.008 : 0), z);
        pDummy.rotation.set(0, across ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
        pDummy.scale.setScalar(1.5);
        pDummy.updateMatrix();
        m.setMatrixAt(m.count++, pDummy.matrix);
        n++;
      }
      if (n > 160) break;
    }
  }
  function updateBikesAndPeople() {
    if (!ctx.st) return;
    placePeople();
    for (const m of bikeMeshes) m.count = 0;
    for (const m of strollMeshes) m.count = 0;
    const gt = ctx.st.t, side = drivesRight(ctx.st) ? 1 : -1;
    const hour = (((ctx.st.t / (GAME_HOUR * 24)) * 24 + 6) % 24);
    const bikeVis = Math.min(1, trafficLevels(ctx.st).rush / RUSH_MAX) * streetLife;
    const tNow = ctx.st.t + (interp.alpha < 1 ? interp.alpha * 0.05 : 0);
    const dtB = Math.max(0, Math.min(0.25, tNow - (lastBikeT ?? tNow)));
    lastBikeT = tNow;
    stepStream(bikes, dtB, BIKE_LANE, 0.22, 0.3, 0.42, side, 1.0);
    const strollVis = (hour >= 9 && hour < 21 ? 1 : hour >= 7 && hour < 23 ? 0.5 : 0.12) * streetLife;
    for (const b of bikes) {
      const m = b.mesh;
      if (m.count >= m.instanceMatrix.count) continue;
      const q = roundIsland(runPose(b.run, b.s / b.loop, 0, 1, BIKE_LANE, side, 0, 0.22), 0.4);
      const want = b.need <= bikeVis;
      if (b.shown === undefined || (want !== b.shown && q.turn && !(want && b.clear === false))) b.shown = want;
      if (!b.shown) continue;
      const [wx, wz] = toWorld(q.gx, q.gy);
      pDummy.position.set(wx, LAND_TOP, wz);
      pDummy.rotation.set(0, q.rot, 0);
      pDummy.scale.setScalar(1.9);
      pDummy.updateMatrix();
      m.setMatrixAt(m.count++, pDummy.matrix);
    }
    for (const p of strollers) {
      if (p.need > strollVis) continue;
      const m = p.mesh;
      if (m.count >= m.instanceMatrix.count) continue;
      const a = p.phase + gt * p.sp;
      if (p.prom) {
        // up and down the walk: along it, turning round at each end of the tile
        const u = Math.sin(a) * 0.42, back = Math.cos(a) < 0;
        const [wx, wz] = toWorld(p.x + (p.prom === "h" ? u : p.lat), p.y + (p.prom === "h" ? p.lat : u));
        pDummy.position.set(wx, LAND_TOP + 0.018 + Math.abs(Math.sin(gt * 6 + p.phase)) * 0.006, wz);
        pDummy.rotation.set(0, (p.prom === "h" ? 0 : -Math.PI / 2) + (back ? Math.PI : 0), 0);
      } else {
        const [wx, wz] = toWorld(p.x + p.ox * 0.5 + Math.cos(a) * p.r, p.y + p.oy * 0.5 + Math.sin(a * 0.8) * p.r);
        pDummy.position.set(wx, LAND_TOP + Math.abs(Math.sin(gt * 6 + p.phase)) * 0.006, wz);
        pDummy.rotation.set(0, -a, 0);
      }
      pDummy.scale.setScalar(1.5);
      pDummy.updateMatrix();
      m.setMatrixAt(m.count++, pDummy.matrix);
    }
    crossingPeople(gt);
    for (const m of bikeMeshes) m.instanceMatrix.needsUpdate = true;
    for (const m of strollMeshes) m.instanceMatrix.needsUpdate = true;
  }

  const stationPops = new Map(); // station group id -> when it was upgraded (for the grow animation)
  function popStation(id) { stationPops.set(id, performance.now()); }

  /** A plot beside an underground station's street tile for its entrance: {x, y, dx, dy} towards the street. */
  function entranceSpot(s, skip = null) {
    let best = null;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = s.x + dx, y = s.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (skip?.(dx, dy)) continue;
      const i = idx(x, y);
      if (ctx.st.grid[i] === "~" || ctx.st.zone[i] === ZONE.STREET || ctx.st.landmark[i] >= 0 || stationAt(ctx.st, x, y) || ctx.surface(i) || !isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      if (ctx.st.places?.some((q) => q.i === i) || ctx.festTiles.has(i)) continue;
      // a park or courtyard beside the street is the nicest place for it
      const green = ctx.st.zone[i] === ZONE.PARK || ctx.st.zone[i] === ZONE.YARD || DISTRICTS[ctx.st.grid[i]]?.kind === "park";
      if (green) return { x, y, dx: -dx, dy: -dy };
      best ??= { x, y, dx: -dx, dy: -dy };
    }
    if (best) return best;
    // under a junction the sides are all street: try the plots on the corners
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = s.x + dx, y = s.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (skip?.(dx, dy)) continue;
      const i = idx(x, y);
      if (ctx.st.grid[i] === "~" || ctx.st.zone[i] === ZONE.STREET || ctx.st.landmark[i] >= 0 || stationAt(ctx.st, x, y) || ctx.surface(i) || !isOpenDistrict(ctx.st, ctx.st.grid[i])) continue;
      if (ctx.st.places?.some((q) => q.i === i) || ctx.festTiles.has(i)) continue;
      // the corner house's door faces the street beside it (along x), not the middle of the crossing
      return { x, y, dx: -dx, dy: 0, corner: true, off: [dx, dy] };
    }
    return null;
  }
  /**
   * The Grand Central's hall, beside the tracks on whichever side has plots for it (three tiles along
   * the track), facing the city. The houses there make way for it.
   */
  function grandCentral(s) {
    const m = bitsAt(ctx.st, idx(s.x, s.y), s.high ? 2 : s.under ? 1 : 0) & 15;
    const along = (m & (N | S)) && !(m & (E | WEST)) ? [0, 1] : [1, 0];
    const lateral = [along[1], along[0]];
    const fits = (side) => [-1, 0, 1].every((k) => {
      const x = s.x + lateral[0] * side + along[0] * k, y = s.y + lateral[1] * side + along[1] * k;
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const i = idx(x, y);
      return ctx.st.zone[i] !== ZONE.STREET && ctx.st.grid[i] !== "~" && ctx.st.landmark[i] < 0 && !stationAt(ctx.st, x, y) && !(ctx.st.track[i] & 16);
    });
    const side = fits(1) ? 1 : fits(-1) ? -1 : 1;
    const hall = ctx.grandHall(ctx.st.city ?? "stockholm");
    const g = new THREE.Group();
    g.userData.sid = s.id;
    g.add(new THREE.Mesh(hall.geo, ctx.vcMat), ctx.glowPoints(hall.glow, ctx.stationGlowMat));
    const cx = s.x + lateral[0] * side, cy = s.y + lateral[1] * side;
    const [wx, wz] = toWorld(cx, cy);
    g.position.set(wx, LAND_TOP, wz);
    // the model's long side runs along x and its front faces +z: turn it so the front faces away from the tracks
    g.rotation.y = Math.atan2(lateral[0] * side, lateral[1] * side);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    ctx.stationsKit.stationGroup.add(g);
    if (fits(side)) for (const k of [-1, 0, 1]) nextEntrances.add(idx(cx + along[0] * k, cy + along[1] * k));
  }
  // where an intercity route leaves the map: a signal gantry over the track, a blue board with the
  // destination's arrow, green lights for the way out
  const portalGeo = (() => {
    const p = parts(), steel = "#5b646b";
    for (const z of [-0.46, 0.46]) p.add(new THREE.BoxGeometry(0.03, 0.82, 0.03), steel, { y: 0.41, z });
    p.add(new THREE.BoxGeometry(0.04, 0.04, 0.96), steel, { y: 0.8 });
    p.add(new THREE.BoxGeometry(0.012, 0.12, 0.5), "#1f4e8c", { x: 0.012, y: 0.7 });
    for (const z of [-LANE, LANE]) { p.add(new THREE.BoxGeometry(0.03, 0.08, 0.04), "#22262a", { y: 0.58, z }); p.add(new THREE.BoxGeometry(0.032, 0.022, 0.022), "#4cdc6a", { x: 0.002, y: 0.6, z }); }
    return p.merge();
  })();
  const boardTex = new Map(); // destination name -> its painted board
  function portalModel(s, wx, wz, vertical) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(portalGeo, ctx.vcMat);
    m.castShadow = true;
    g.add(m);
    // the destination painted on the board, both faces
    const name = String(s.name ?? "").replace(/^→\s*/, "");
    if (!boardTex.has(name)) {
      const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
      const c2 = cv.getContext("2d");
      c2.fillStyle = "#1f4e8c"; c2.fillRect(0, 0, 256, 64);
      c2.fillStyle = "#f4f1ea"; c2.font = "700 34px Nunito, Arial, sans-serif"; c2.textAlign = "center"; c2.textBaseline = "middle";
      c2.fillText(name, 128, 34, 240);
      const t = new THREE.CanvasTexture(cv); t.anisotropy = 4;
      boardTex.set(name, t);
    }
    const mat = new THREE.MeshBasicMaterial({ map: boardTex.get(name) });
    for (const sg of [-1, 1]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), mat);
      plane.position.set(sg * 0.0195, 0.7, 0);
      plane.rotation.y = sg * Math.PI / 2;
      g.add(plane);
    }
    g.position.set(wx, (s.high ? ELEV : s.under ? -0.6 : 0) + LAND_TOP, wz);
    g.rotation.y = vertical ? Math.PI / 2 : 0;
    return g;
  }
  let nextEntrances = new Set();
  function buildStations() {
    nextEntrances = new Set();
    ctx.entranceAt.clear();
    if (ctx.stationsKit.stationGroup) ctx.world.remove(ctx.stationsKit.stationGroup);
    ctx.stationsKit.stationGroup = new THREE.Group();
    for (const s of ctx.st.stations) {
      const i = idx(s.x, s.y);
      const [wx, wz] = toWorld(s.x, s.y);
      const { vertical, corner, crossing } = platformLayout(ctx.st, s);
      const head = ctx.st.stations.find((q) => q.id === (s.group ?? s.id)) ?? s;
      const tier = Math.min(2, Math.max(head.id === ctx.st.central ? 2 : 0, head.tier ?? 0)); // Centralen always gets the big hall
      if (s.id === head.id && (head.tier ?? 0) >= 3) grandCentral(s);
      if (s.airport) { ctx.stationsKit.stationGroup.add(ctx.airportModel(s)); continue; }
      if (s.portal) { ctx.stationsKit.stationGroup.add(portalModel(s, wx, wz, !!vertical)); continue; }
      if (s.bus) { ctx.stationsKit.stationGroup.add(ctx.busStopModel(s)); continue; }
      if (s.ferry) { ctx.stationsKit.stationGroup.add(ctx.pierModel(s)); continue; }
      const kind = DISTRICTS[ctx.st.grid[i]]?.kind ?? "city";
      const g = new THREE.Group();
      g.userData.sid = head.id;
      const addTier = (t) => {
        g.add(new THREE.Mesh(t.geo, ctx.vcMat));
        if (t.glass) { const gl = new THREE.Mesh(t.glass, ctx.glassMat((ctx.STATION_STYLE[kind] ?? ctx.STATION_STYLE.city).glass)); gl.renderOrder = 2; g.add(gl); }
      };
      if (corner !== null) {
        g.add(new THREE.Mesh(ctx.curvePlatformGeo, ctx.vcMat), ctx.glowPoints([[0.05, 0.4, -0.05]], ctx.stationGlowMat));
        if (tier) { addTier(ctx.curveTier(tier, kind)); g.add(ctx.glowPoints([[-0.2, 0.4, -0.3], [0.3, 0.4, 0.2], [0.3, 0.25, -0.3]], ctx.stationGlowMat)); }
        g.position.set(wx, LAND_TOP, wz);
        g.rotation.y = corner;
      } else if (s.under) {
        // an underground station's way in, to suit where it is. Under a street it goes beside it:
        // a kiosk on the grass if that's a park, a doorway in the house if it's a town house (the
        // way many T-bana entrances are), else a little square with an entrance building. An
        // upgraded station gets its own hall on a square. Off the street, on its own tile.
        const spot = ctx.st.zone[i] === ZONE.STREET ? entranceSpot(s) : null;
        const si = spot ? idx(spot.x, spot.y) : -1;
        const green = !!spot && (ctx.st.zone[si] === ZONE.PARK || ctx.st.zone[si] === ZONE.YARD || DISTRICTS[ctx.st.grid[si]]?.kind === "park");
        const houseDoor = (q, qi) => !!q && !tier && ctx.st.zone[qi] === ZONE.LOT && ctx.st.level[qi] > 0 && ctx.URBAN_KINDS.has(DISTRICTS[ctx.st.grid[qi]]?.kind);
        const inHouse = !green && houseDoor(spot, si);
        // a second way in on the far side of the street (or the far corner of a crossing): a door in
        // a house or a kiosk on the grass there, never in the road
        if (spot) {
          const [ox, oy] = spot.off ?? [-spot.dx, -spot.dy];
          const far = entranceSpot(s, (dx, dy) => dx !== -ox || dy !== -oy); // only straight across
          const fi = far ? idx(far.x, far.y) : -1;
          const farGreen = !!far && (ctx.st.zone[fi] === ZONE.PARK || ctx.st.zone[fi] === ZONE.YARD || DISTRICTS[ctx.st.grid[fi]]?.kind === "park");
          if (far && (farGreen || houseDoor(far, fi))) {
            const g2 = new THREE.Group();
            g2.userData.sid = head.id;
            const [fx, fz] = toWorld(far.x, far.y);
            if (farGreen) {
              g2.add(new THREE.Mesh(ctx.kioskGeo, ctx.vcMat), ctx.glowPoints([[0.3, 0.92, 0], [0, 0.3, 0.2]], ctx.stationGlowMat));
              g2.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.36).translate(0, 0.006, 0.32), ctx.plainMat("#cfc6b4")));
              g2.position.set(fx, LAND_TOP, fz);
            } else {
              g2.add(new THREE.Mesh(ctx.portalGeo, ctx.vcMat), ctx.glowPoints([[0, 0.215, 0.04], [0, 0.34, 0.13]], ctx.stationGlowMat));
              g2.position.set(fx + far.dx * 0.48, LAND_TOP, fz + far.dy * 0.48);
            }
            g2.rotation.y = Math.atan2(far.dx, far.dy);
            g2.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
            ctx.stationsKit.stationGroup.add(g2);
          }
        }
        if (inHouse) {
          const [ex, ez] = toWorld(spot.x, spot.y);
          g.add(new THREE.Mesh(ctx.portalGeo, ctx.vcMat), ctx.glowPoints([[0, 0.215, 0.04], [0, 0.34, 0.13]], ctx.stationGlowMat));
          g.position.set(ex + spot.dx * 0.48, LAND_TOP, ez + spot.dy * 0.48); // on the house front
          g.rotation.y = Math.atan2(spot.dx, spot.dy); // the doorway (the model's +z) towards the street
          ctx.entranceAt.set(head.id, [ex + spot.dx * 0.62, ez + spot.dy * 0.62]);
        } else {
          g.add(new THREE.Mesh(ctx.kioskGeo, ctx.vcMat), ctx.glowPoints([[0.3, 0.92, 0], [0, 0.3, 0.2]], ctx.stationGlowMat));
          if (tier) { addTier(ctx.kioskTier(tier, kind)); g.add(ctx.glowPoints([[-0.3, 0.3, 0.2], [0.2, 0.38, 0.2]], ctx.stationGlowMat)); }
          g.position.set(wx, LAND_TOP, wz);
          g.rotation.y = vertical ? 0 : Math.PI / 2;
          if (spot) {
            const [ex, ez] = toWorld(spot.x, spot.y);
            nextEntrances.add(si);
            // a kiosk on the grass with a path to the street, or a paved square
            if (green) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.36).translate(0, 0.006, 0.32), ctx.plainMat("#cfc6b4")));
            else g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.012, 1).translate(0, 0.006, 0), ctx.plainMat("#cfc6b4")));
            g.position.set(ex, LAND_TOP, ez);
            g.rotation.y = Math.atan2(spot.dx, spot.dy); // the door (the model's +z) towards the street
            ctx.entranceAt.set(head.id, [ex + spot.dx * 0.32, ez + spot.dy * 0.32]);
          } else if (ctx.st.zone[i] === ZONE.STREET) {
            // nowhere beside it: a small entrance in the corner of the tile, outside every lane
            // (on a junction's corner, or on the pavement edge of a plain street)
            const junction = isStreetJunction(ctx.st, i);
            const side = junction ? [0.44, 0.44] : vertical ? [0.45, 0] : [0, 0.45];
            g.position.set(wx + side[0], LAND_TOP, wz + side[1]);
            g.rotation.y = Math.atan2(-side[0], -side[1]);
            g.scale.setScalar(junction ? 0.38 : 0.5);
            ctx.entranceAt.set(head.id, [wx + side[0] * 0.8, wz + side[1] * 0.8]);
          }
        }
      } else if (crossing) {
        // a stop right on a street crossing: painted waiting areas level with the road, so the cross
        // street stays open (no walls, canopy or hall across it)
        g.add(new THREE.Mesh(ctx.crossingPlatformGeo, ctx.vcMat), ctx.glowPoints([[0.47, 0.5, 0.48]], ctx.stationGlowMat));
        g.position.set(wx, LAND_TOP, wz);
        if (vertical) g.rotation.y = Math.PI / 2;
      } else {
        g.add(new THREE.Mesh(ctx.platformGeo, ctx.vcMat), ctx.glowPoints([[-0.25, 0.4, -0.44], [0.25, 0.4, -0.44], [-0.25, 0.4, 0.44], [0.25, 0.4, 0.44]], ctx.stationGlowMat));
        if (tier) {
          addTier(ctx.straightTier(tier, kind));
          g.add(ctx.glowPoints([[-0.45, 0.42, -0.44], [0.45, 0.42, -0.44], [-0.45, 0.42, 0.44], [0.45, 0.42, 0.44], ...(tier >= 2 ? [[0, 0.62, 0], [-0.3, 0.6, 0], [0.3, 0.6, 0]] : [])], ctx.stationGlowMat));
        }
        // a longer platform carries on along the track either side
        for (const ti of platformTiles(ctx.st, s).slice(1)) {
          const ox = (ti % W) - s.x, oy = ((ti / W) | 0) - s.y;
          const ext = new THREE.Mesh(ctx.platformGeo, ctx.vcMat);
          ext.position.set(vertical ? -oy : ox, 0, 0);
          g.add(ext);
        }
        const lines = ctx.st.lines.filter((l) => l.stations.includes(s.id));
        lines.slice(0, 4).forEach((l, k) => {
          for (const side of [-1, 1]) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.018, 0.012), ctx.plainMat(l.color));
            band.position.set(0, (tier ? 0.425 : 0.405) - k * 0.02, side * (tier ? 0.555 : 0.53));
            g.add(band);
          }
        });
        g.position.set(wx, LAND_TOP, wz);
        if (vertical) g.rotation.y = Math.PI / 2;
      }
      if (s.high) {
        // up on the viaduct, with a lift tower down to the street beside it
        g.position.y += ELEV;
        // the lift tower goes on the side of the viaduct that isn't street (local +z is south, or east
        // when the station runs north–south); with street on both sides it tucks onto the pavement edge
        const offStreet = (side) => {
          const nx = s.x + (vertical ? side : 0), ny = s.y + (vertical ? 0 : side);
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) return false;
          const j = idx(nx, ny);
          return ctx.st.zone[j] !== ZONE.STREET && ctx.st.grid[j] !== "~" && !stationAt(ctx.st, nx, ny);
        };
        const side = offStreet(1) ? 1 : offStreet(-1) ? -1 : 0;
        const tz = side ? side * 0.58 : 0.43, gz = side ? side * 0.65 : 0.5;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.16, ELEV + 0.16, side ? 0.16 : 0.1).translate(0.36, -ELEV / 2 + 0.08, tz), ctx.plainMat("#d9d2c3"));
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.17, ELEV * 0.7, 0.06).translate(0.36, -ELEV / 2 + 0.1, gz), ctx.plainMat("#7fb3c9"));
        g.add(tower, glass);
      }
      g.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
      ctx.stationsKit.stationGroup.add(g);
    }
    ctx.buildDepots();
    ctx.stationsKit.stationGroup.add(ctx.busRoutes());
    ctx.world.add(ctx.stationsKit.stationGroup);
    // plots that became (or stopped being) entrance squares: put the houses right
    const changed = nextEntrances.size !== ctx.entranceTiles.size || [...nextEntrances].some((i) => !ctx.entranceTiles.has(i));
    if (changed) { ctx.entranceTiles.clear(); for (const i of nextEntrances) ctx.entranceTiles.add(i); if (ctx.st) ctx.buildBuildings(); }
    if (ctx.st) ctx.buildTrafficControls(); // zebras by the stops follow the stops
  }
  /** Upgraded stations grow up out of the ground with a little bounce. */
  function animateStationPops(now) {
    if (!stationPops.size || !ctx.stationsKit.stationGroup) return;
    for (const g of ctx.stationsKit.stationGroup.children) {
      const t0 = stationPops.get(g.userData.sid);
      if (t0 == null) continue;
      const k = Math.min(1, (now - t0) / 900);
      const e = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 5) : 1;
      g.scale.set(1, Math.max(0.05, e), 1);
    }
    for (const [id, t0] of stationPops) if (now - t0 > 900) stationPops.delete(id);
  }

  const vehicleMeshes = new Map();
  const modelOf = (v) => MODEL[v.type] ?? MODEL.tram;
  const G_SPEED = (v) => modelOf(v).speed;
  // where each vehicle was one game step ago, and how far we are into the current step
  let interp = { prev: null, alpha: 1 };
  function setInterp(prev, alpha) { interp = { prev, alpha: Math.min(1, Math.max(0, alpha)) }; }

  const poolGeo = new THREE.PlaneGeometry(0.72, 0.5).rotateX(-Math.PI / 2);
  function vehicleGroup(v, color) {
    const def = modelOf(v);
    const g = new THREE.Group();
    const last = def.sections.length - 1;
    const secs = def.sections.map((sec, k) => {
      const geo = def.kind === "ferry" ? boatGeo(def, color) : sectionGeo(def, sec, color, k === last && sec.cab !== -1 && sec.cab !== 2);
      const mesh = new THREE.Mesh(geo.body, ctx.vcSmooth);
      mesh.castShadow = true;
      mesh.rotation.order = "YZX";
      // window glass that glows warm at night, and headlight halos
      mesh.add(new THREE.Mesh(geo.glass, ctx.cabinMat));
      if (geo.tails.length) {
        const tg = new THREE.BufferGeometry();
        tg.setAttribute("position", new THREE.Float32BufferAttribute(geo.tails.flat(), 3));
        mesh.add(new THREE.Points(tg, ctx.tailGlowMat));
      }
      if (geo.lamps.length) {
        const lg = new THREE.BufferGeometry();
        lg.setAttribute("position", new THREE.Float32BufferAttribute(geo.lamps.flat(), 3));
        mesh.add(new THREE.Points(lg, ctx.headGlowMat));
        // a pool of light on the road (or the tunnel floor) ahead of the headlights
        const lx = geo.lamps.reduce((a, q) => a + q[0], 0) / geo.lamps.length, fw = Math.sign(lx) || 1;
        const pool = new THREE.Mesh(poolGeo, ctx.poolMat);
        pool.position.set(lx + fw * 0.36, 0.006, 0);
        pool.rotation.y = fw > 0 ? 0 : Math.PI;
        pool.renderOrder = 2;
        mesh.add(pool);
      }
      if (geo.doors) {
        const d = geo.doors;
        const parts3 = [d.opening, d.leafL, d.leafR].map((gg) => { const m = new THREE.Mesh(gg, ctx.vcMat); m.visible = false; mesh.add(m); return m; });
        const hole = new THREE.Mesh(d.hole, ctx.cabinMat);
        hole.visible = false;
        mesh.add(hole);
        mesh.userData.doors = { opening: parts3[0], hole, L: parts3[1], R: parts3[2], slide: d.slide };
      }
      if (geo.spark) mesh.userData.spark = new THREE.Vector3(...geo.spark);
      mesh.userData.slots = geo.slots ?? [];
      mesh.userData.inside = geo.inside ?? null;
      mesh.userData.sec = sec;
      if (geo.funnel) mesh.userData.funnel = new THREE.Vector3(...geo.funnel);
      g.add(mesh);
      return mesh;
    });
    const joints = def.sections.slice(1).map((sec, k) => {
      const loco = sec.role === "loco" || def.sections[k].role === "loco";
      const j = new THREE.Mesh(jointGeo(def, loco ? "coupler" : def.shape.joints), ctx.vcMat);
      j.rotation.order = "YZX";
      g.add(j);
      return j;
    });
    g.userData = { secs, joints, color, type: v.type, id: v.id, def };
    ctx.scene.add(g);
    return g;
  }

  // Point on a line's track: straight through tiles, true quarter circles round corners.
  function trackPoint(path, s) {
    const L = path.length - 1;
    if (L < 1) return { x: path[0][0], z: path[0][1], tx: 1, tz: 0 };
    if (s < 0 || s > L) {
      const [a, b] = s < 0 ? [path[1], path[0]] : [path[L - 1], path[L]];
      const over = s < 0 ? -s : s - L;
      const tx = b[0] - a[0], tz = b[1] - a[1];
      return { x: b[0] + tx * over, z: b[1] + tz * over, tx: s < 0 ? -tx : tx, tz: s < 0 ? -tz : tz };
    }
    const k = Math.min(L - 1, Math.floor(s));
    const f = s - k;
    const A = path[k], B = path[k + 1];
    const turn = (p, q, r) => p && r && (q[0] - p[0]) !== (r[0] - q[0]) && (q[1] - p[1]) !== (r[1] - q[1]);
    const arc = (P, T, Q, u) => {
      const sx = (P[0] + T[0]) / 2, sz = (P[1] + T[1]) / 2, ex = (T[0] + Q[0]) / 2, ez = (T[1] + Q[1]) / 2;
      const cx = sx + ex - T[0], cz = sz + ez - T[1];
      const a0 = Math.atan2(sz - cz, sx - cx);
      let da = Math.atan2(ez - cz, ex - cx) - a0;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      const a = a0 + da * u;
      const sg = Math.sign(da);
      return { x: cx + 0.5 * Math.cos(a), z: cz + 0.5 * Math.sin(a), tx: -Math.sin(a) * sg, tz: Math.cos(a) * sg };
    };
    if (f < 0.5 && k > 0 && turn(path[k - 1], A, B)) return arc(path[k - 1], A, B, 0.5 + f);
    if (f >= 0.5 && k + 2 <= L && turn(A, B, path[k + 2])) return arc(A, B, path[k + 2], f - 0.5);
    return { x: A[0] + (B[0] - A[0]) * f, z: A[1] + (B[1] - A[1]) * f, tx: B[0] - A[0], tz: B[1] - A[1] };
  }

  // 0 on the surface, 1 deep in a tunnel. Trams dip down the ramp tile's cutting to the
  // mouth (MOUTH), then keep going down inside the tunnel tile.
  // (depth is negative going up: a viaduct is ELEV above the street)
  const UP = -ELEV / UNDER;
  const isTunnel = (p) => p[2] === -1; // the line's path marks tiles on the tunnel level
  const isHigh = (p) => p[2] === 1; // and on the viaduct level
  const isRamp = (p) => !p[2] && ctx.ramps.has(idx(p[0], p[1]));
  const isRampUp = (p) => !p[2] && ctx.rampsUp.has(idx(p[0], p[1]));
  const centreDepth = (p) => (isTunnel(p) ? 1 : isHigh(p) ? UP : isRamp(p) ? MOUTH / 2 : isRampUp(p) ? UP / 2 : 0);
  function edgeDepth(a, b) {
    const ta = isTunnel(a), tb = isTunnel(b);
    if (ta && tb) return 1;
    if (ta || tb) return isRamp(ta ? b : a) ? MOUTH : 0; // 0: an old bridge-into-tunnel, covered portal
    const ha = isHigh(a), hb = isHigh(b);
    if (ha && hb) return UP;
    if (ha || hb) return isRampUp(ha ? b : a) ? UP : 0;
    return 0;
  }
  const busPaths = new WeakSet(); // bus routes: on the street, or up and down roads of their own (not the track's tunnels)
  const BUS_DEEP = 0.78; // a road tunnel's deck, as a depth
  const busDepth = (p) => (p[2] === 1 ? UP : p[2] === -1 ? BUS_DEEP : 0);
  /** Which side of ramp tile j of the path is the tunnel or the viaduct: 1 ahead, -1 behind, 0 not a ramp. */
  function rampSide(path, j, bus) {
    const P = path[j];
    if (!P || P[2] || (!bus && !isRamp(P) && !isRampUp(P))) return 0;
    const on = (q) => !!q && (bus ? !!q[2] : isTunnel(q) || isHigh(q));
    return on(path[j + 1]) ? 1 : on(path[j - 1]) ? -1 : 0;
  }
  function depthAt(path, s) {
    const bus = busPaths.has(path);
    if (bus && !path.levels) return 0;
    const L = path.length - 1;
    const c = Math.max(0, Math.min(L, s));
    // on a ramp tile: along the S-curve, level with the street at one edge and the deck (or the mouth) at the other
    const j = Math.round(c), side = rampSide(path, j, bus);
    if (side) {
      const full = bus ? busDepth(path[j + side]) : edgeDepth(path[j], path[j + side]);
      const u = Math.max(0, Math.min(1, side > 0 ? c - (j - 0.5) : j + 0.5 - c));
      return full * u * u * (3 - 2 * u);
    }
    const k = Math.min(Math.max(0, L - 1), Math.floor(c));
    const f = c - k;
    const A = path[k], B = path[k + 1] ?? path[k];
    if (bus) return busDepth(A) + (busDepth(B) - busDepth(A)) * f;
    const edge = edgeDepth(A, B);
    return f < 0.5 ? centreDepth(A) + (edge - centreDepth(A)) * f * 2 : edge + (centreDepth(B) - edge) * (f - 0.5) * 2;
  }

  function lanePoint(path, s, dir) {
    const p = trackPoint(path, s);
    const tx = p.tx * dir, tz = p.tz * dir;
    const n = Math.hypot(tx, tz) || 1;
    // keep right (keep left in Sweden before Dagen H, 1967): the lane is offset to that side
    const side = ctx.st && !drivesRight(ctx.st) ? -1 : 1;
    const rx = (-tz / n) * side, rz = (tx / n) * side;
    const [wx, wz] = toWorld(p.x + rx * LANE, p.z + rz * LANE);
    return { x: wx, z: wz, y: RAIL_Y - depthAt(path, s) * UNDER, d: depthAt(path, s) };
  }

  /** From path position s, move `dist` world units along the lane used by travel direction laneDir. */
  function walk(path, s, sign, laneDir, dist) {
    const step = 0.02 * Math.sign(sign);
    let p = lanePoint(path, s, laneDir), cur = s, acc = 0;
    for (let n = 0; n < 400; n++) {
      const nxt = cur + step;
      const q = lanePoint(path, nxt, laneDir);
      const d = Math.hypot(q.x - p.x, q.z - p.z) || 1e-6;
      if (acc + d >= dist) return cur + step * ((dist - acc) / d);
      acc += d;
      cur = nxt;
      p = q;
    }
    return cur;
  }

  function placeBetween(mesh, a, b, t, sway) {
    mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    mesh.rotation.y = Math.atan2(-(a.z - b.z), a.x - b.x);
    const run = Math.hypot(a.x - b.x, a.z - b.z) || 1;
    mesh.rotation.z = Math.atan2(a.y - b.y, run);
    mesh.rotation.x = sway;
    mesh.visible = (a.d + b.d) / 2 < 0.88;
  }

  const SPARK_N = 64, sparkPos = new Float32Array(SPARK_N * 3), sparkGeo = new THREE.BufferGeometry(), sparkV = new THREE.Vector3();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.22, map: ctx.glowTex, color: "#9fd4ff", transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  ctx.scene.add(sparks);
  const snd = { whine: 0, pitchW: 0, diesel: 0, squeal: 0 }; // what the vehicles near the view sound like
  const doorQueue = []; // doors opening and closing near the view, for the sound
  /**
   * What can be heard around the view right now: motors, curve squeal and doors from vehicles
   * nearby, and how much water and green there is close by (for gulls, waves and birdsong).
   */
  function soundscape() {
    const camDist = ctx.camera.position.distanceTo(ctx.controls.target);
    const ear = Math.min(1, 7 / Math.max(1, camDist));
    const cx = Math.round(ctx.controls.target.x + W / 2 - 0.5), cy = Math.round(ctx.controls.target.z + H / 2 - 0.5);
    let water = 0, green = 0, n = 0;
    if (ctx.st) for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const x = cx + dx, y = cy + dy;
      n++;
      if (x < 0 || y < 0 || x >= W || y >= H) { water++; continue; }
      const i = idx(x, y);
      if (ctx.st.grid[i] === "~") water++;
      else if (ctx.st.zone[i] === ZONE.PARK || ctx.st.zone[i] === ZONE.YARD) green++;
    }
    return {
      whine: Math.min(1, snd.whine), pitch: snd.whine > 0 ? snd.pitchW / snd.whine : 0, diesel: Math.min(1, snd.diesel), squeal: snd.squeal,
      water: (water / n) * ear, green: (green / n) * ear, night: ctx.lastTime.glow ?? 0, season: ctx.cityscapeKit.season, cab: !!ctx.follow?.cab, rain: ctx.eventsKit.rainAmt,
      doors: doorQueue.splice(0),
    };
  }
  // ---- people at the windows: seated riders seen through the glass, as many as the vehicle carries.
  // Colourful by day; dark against the warm lit windows at night. Only drawn close up.
  const WIN_MAX = 2400;
  const winHeadGeo = new THREE.SphereGeometry(1, 8, 6).scale(0.0135, 0.015, 0.0012).translate(0, 0.031, 0);
  const winBodyGeo = new THREE.BoxGeometry(0.04, 0.026, 0.0012).translate(0, 0.009, 0);
  const winMat = (op) => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: op, depthWrite: false });
  const winHeads = new THREE.InstancedMesh(winHeadGeo, winMat(0.85), WIN_MAX), winBodies = new THREE.InstancedMesh(winBodyGeo, winMat(0.8), WIN_MAX);
  for (const m of [winHeads, winBodies]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 3; ctx.scene.add(m); }
  const SKIN = ["#f1c9a5", "#e0ac84", "#c68863", "#8d5a3b", "#f5d6bd", "#5a3a29"], WEAR = ["#2f5d8a", "#c8352b", "#f2c23a", "#2f7d5b", "#e8e2d6", "#7a3d8c", "#1d2329", "#d9784a"];
  const winM = new THREE.Matrix4(), winL = new THREE.Matrix4(), winC = new THREE.Color(), WIN_NIGHT = new THREE.Color("#2a2420");
  function updateWindowPeople() {
    const camDist = ctx.camera.position.distanceTo(ctx.controls.target);
    let n = 0;
    if (camDist < 24) {
      const near = Math.max(6, camDist * 1.4);
      for (const v of ctx.st.vehicles) {
        const g = vehicleMeshes.get(v.id);
        if (!g?.visible || !v.load?.length) continue;
        const cap = Math.max(1, VEHICLES[v.type]?.cap ?? 40);
        const share = Math.min(1, v.load.length / cap);
        for (const sec of g.userData.secs) {
          if (!sec.visible || !sec.userData.slots?.length || sec.userData.seated) continue;
          if (Math.hypot(sec.position.x - ctx.controls.target.x, sec.position.z - ctx.controls.target.z) > near) continue;
          const slots = sec.userData.slots;
          sec.updateWorldMatrix(true, false); // where it is this frame, not the last
          for (let k = 0; k < slots.length && n < WIN_MAX; k++) {
            // the same people keep the same seats while they ride
            if (hash(k, v.id * 7 + 3) > share * 1.05) continue;
            const q = slots[k];
            const sc = Math.min(1, q.h / 0.05);
            winL.makeScale(sc, sc, 1).setPosition(q.x, q.y + 0.002, q.z * (sec.userData.inside.wd / 2 + 0.0038));
            winM.multiplyMatrices(sec.matrixWorld, winL);
            winHeads.setMatrixAt(n, winM);
            winBodies.setMatrixAt(n, winM);
            winHeads.setColorAt(n, winC.set(SKIN[Math.floor(hash(k, v.id) * SKIN.length)]));
            winBodies.setColorAt(n, winC.set(WEAR[Math.floor(hash(k + 11, v.id) * WEAR.length)]));
            n++;
          }
        }
      }
    }
    for (const m of [winHeads, winBodies]) {
      m.count = n;
      if (!n) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    // at night they're shapes against the lit windows
    const glow = ctx.lastTime.glow ?? 0;
    winHeads.material.color.setRGB(1, 1, 1).lerp(WIN_NIGHT, glow * 0.9);
    winBodies.material.color.setRGB(1, 1, 1).lerp(WIN_NIGHT, glow * 0.9);
  }

  function updateVehicles(t) {
    const alive = new Set();
    let sparkN = 0;
    snd.whine = snd.pitchW = snd.diesel = snd.squeal = 0;
    const earShot = Math.min(1, 6 / Math.max(1, ctx.camera.position.distanceTo(ctx.controls.target)));
    for (const v of ctx.st.vehicles) {
      const l = lineById(ctx.st, v.line);
      if (!l?.path || (v.depot && !v.trip)) continue; // in the depot: out of sight (on its way out of it: drawn on its way)
      if (l.bus) { busPaths.add(l.path); l.path.levels = l.path.some((p) => p[2]); } // (a bus up on a viaduct or down a road tunnel)
      alive.add(v.id);
      let g = vehicleMeshes.get(v.id);
      // an intercity train away beyond the edge of the map
      if (v.away) { if (g) g.visible = false; continue; }
      if (g && !g.visible && !g.userData.hidden) g.visible = true;
      if (!g || g.userData.color !== l.color || g.userData.type !== v.type) {
        if (g) ctx.scene.remove(g);
        g = vehicleGroup(v, l.color);
        g.userData.type = v.type;
        vehicleMeshes.set(v.id, g);
      }
      const def = modelOf(v);
      const total = def.sections.reduce((a, s) => a + s.len, 0) + def.gap * (def.sections.length - 1);
      // gentle sway that grows with speed
      const spd = Math.min(1, (v.speed ?? 0) / Math.max(0.1, G_SPEED(v)));
      const sway = Math.sin(t * 5.5 + v.id) * 0.011 * spd;
      // blend between the last two game steps so motion is smooth at any frame rate
      const prev = interp.prev?.get(v.id);
      // on its way out of the depot it follows its own way to the line, not the line itself
      const P = v.trip ? v.trip.path : l.path, D = v.trip ? 1 : v.dir;
      const pos = v.trip ? v.trip.pos : prev && prev.dir === v.dir && Math.abs(v.pos - prev.pos) < 0.6 ? prev.pos + (v.pos - prev.pos) * interp.alpha : v.pos;
      // lay the sections out by real distance along this lane, so curves don't squash or stretch them
      let front = walk(P, pos, D, D, total / 2);
      // where the driver sits and what's straight ahead (for the cab view and following)
      if (ctx.follow?.id === v.id) {
        const nose = lanePoint(P, front, D);
        const eyeAt = lanePoint(P, walk(P, front, -D, D, 0.1), D);
        const far = lanePoint(P, walk(P, front, D, D, 2.2), D);
        const ahead = lanePoint(P, walk(P, front, D, D, 0.75), D);
        const mid = lanePoint(P, pos, D);
        g.userData.cab = { nose, eye: eyeAt, far, ahead, mid, eyeH: (def.shape?.floor ?? 0.08) + (def.shape?.height ?? 0.29) * 0.95 };
      }
      def.sections.forEach((sec, k) => {
        const back = walk(P, front, -D, D, sec.len);
        placeBetween(g.userData.secs[k], lanePoint(P, front, D), lanePoint(P, back, D), t, sway);
        if (k < def.sections.length - 1) {
          const next = walk(P, back, -D, D, def.gap);
          placeBetween(g.userData.joints[k], lanePoint(P, back, D), lanePoint(P, next, D), t, sway);
          front = next;
        }
      });
      {
        const ud0 = g.userData, dtv = Math.min(0.1, Math.max(1e-3, t - (ud0.physT ?? t - 0.016)));
        ud0.physT = t;
        const v0 = v.speed ?? 0, a = (v0 - (ud0.lastV ?? v0)) / dtv;
        ud0.lastV = v0;
        // smoothed longitudinal acceleration (tiles/s²), for the pitch
        ud0.acc = (ud0.acc ?? 0) + (Math.max(-3, Math.min(3, a)) - (ud0.acc ?? 0)) * Math.min(1, dtv * 6);
        const bus = def.kind === "bus", boat = def.kind === "ferry";
        const pitchK = boat ? 0.004 : bus ? 0.016 : 0.008, rollK = boat ? 0.02 : bus ? 0.05 : 0.025;
        const tilts = !!VEHICLES[v.type]?.curve; // the X2 leans into bends
        for (const sec of ud0.secs) {
          const su = sec.userData;
          let yaw = sec.rotation.y - (su.lastYaw ?? sec.rotation.y);
          yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
          su.lastYaw = sec.rotation.y;
          // sideways pull = speed × turn rate; the body rolls away from the bend (or into it, tilting)
          const lateral = Math.max(-4, Math.min(4, (yaw / dtv) * v0));
          su.roll = (su.roll ?? 0) + ((tilts ? -1.6 : 1) * rollK * lateral * 0.25 - (su.roll ?? 0)) * Math.min(1, dtv * 5);
          sec.rotation.x += su.roll;
          sec.rotation.z += ud0.acc * pitchK;
          if (bus && v0 > 0.05) sec.position.y += Math.sin(t * 11 + v.id * 1.3) * 0.0025 * spd; // a bit of road under the tyres
        }
      }
      if (def.kind === "ferry") for (const sec of g.userData.secs) {
        sec.position.y = WATER_Y + Math.sin(t * 1.7 + v.id) * 0.008;
        sec.rotation.x = Math.sin(t * 1.1 + v.id * 2) * 0.03;
        sec.rotation.z = Math.sin(t * 0.9 + v.id) * 0.012 + spd * 0.035;
        sec.visible = true;
      }
      // doors slide open once it has stopped, and shut just before it pulls away
      const ud = g.userData;
      if (v.dwell > 0 && !(v.speed > 0)) ud.stopAt ??= ctx.st.t;
      else ud.stopAt = null;
      const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
      const open = ud.stopAt == null ? 0 : ease(Math.min((ctx.st.t - ud.stopAt - 0.12) / 0.32, v.dwell / 0.3));
      if (open > 0 || ud.open > 0) for (const sec of ud.secs) {
        const d = sec.userData.doors;
        if (!d) continue;
        const show = open > 0.01;
        d.opening.visible = d.hole.visible = d.L.visible = d.R.visible = show;
        d.L.position.x = -d.slide * open;
        d.R.position.x = d.slide * open;
      }
      // what you hear of it around the view: its motor, wheels squealing round a curve, its doors
      const s0 = ud.secs[0];
      const near = ctx.follow?.id === v.id ? 1 : s0.visible ? Math.max(0, 1 - Math.hypot(s0.position.x - ctx.controls.target.x, s0.position.z - ctx.controls.target.z) / 4.5) * earShot : 0;
      if (near > 0) {
        if (def.kind === "bus") { if (def.shape.battery) snd.whine += near * spd * 0.6; else snd.diesel += near * (0.35 + 0.65 * spd); }
        else if (def.kind === "ferry") snd.diesel += near * (0.25 + 0.5 * spd);
        else { snd.whine += near * spd; snd.pitchW += near * spd * spd; }
        if (ud.lastRot != null && def.kind === "tram" && spd > 0.08) {
          let da = Math.abs(s0.rotation.y - ud.lastRot) % (Math.PI * 2);
          if (da > Math.PI) da = Math.PI * 2 - da;
          const rate = da / Math.max(1e-3, t - ud.lastT);
          if (rate > 0.45) snd.squeal = Math.max(snd.squeal, near * Math.min(1, rate / 1.4));
        }
      }
      ud.lastRot = s0.rotation.y; ud.lastT = t;
      const was = def.kind === "ferry" ? (ud.open = open) : ud.open ?? 0, manual = def.shape.nose === "vintage";
      if (open > was + 1e-4 && !ud.doorsOpen) { ud.doorsOpen = true; if (near > 0.05) doorQueue.push({ kind: def.kind, open: true, vol: near, manual }); }
      if (open < was - 1e-4 && ud.doorsOpen) { ud.doorsOpen = false; if (near > 0.05) doorQueue.push({ kind: def.kind, open: false, vol: near, manual }); }
      if (doorQueue.length > 12) doorQueue.shift();
      ud.open = open;
      // now and then a blue spark where the collector meets the wire (more on frosty winter wires)
      if (spd > 0.15) for (let k = 0; k < ud.secs.length && sparkN < SPARK_N; k++) {
        const sec = ud.secs[k], sp = sec.userData.spark;
        if (!sp || !sec.visible) continue;
        const tick = Math.floor(t * 9);
        if (hash(tick * 31 + k, v.id + 77) > (ctx.cityscapeKit.season === "winter" ? 0.07 : 0.025) * spd) continue;
        sec.updateWorldMatrix(true, false);
        sparkV.copy(sp);
        sec.localToWorld(sparkV);
        sparkPos[sparkN * 3] = sparkV.x; sparkPos[sparkN * 3 + 1] = sparkV.y; sparkPos[sparkN * 3 + 2] = sparkV.z;
        sparkN++;
      }
    }
    sparkGeo.setDrawRange(0, sparkN);
    sparkGeo.attributes.position.needsUpdate = true;
    for (const [id, g] of vehicleMeshes) if (!alive.has(id)) { ctx.scene.remove(g); vehicleMeshes.delete(id); }
  }

  return {
    carGroup,
    setStreetLife,
    crossing,
    updateCars,
    trafficHum,
    strollMeshes,
    pDummy,
    pickUnit,
    selectUnit,
    updatePickMarker,
    updateBikesAndPeople,
    popStation,
    buildStations,
    animateStationPops,
    vehicleMeshes,
    setInterp,
    soundscape,
    updateWindowPeople,
    updateVehicles,
    get cars() { return cars; }, set cars(v) { cars = v; },
    get carKey() { return carKey; }, set carKey(v) { carKey = v; },
    get lastCarT() { return lastCarT; }, set lastCarT(v) { lastCarT = v; },
    get lastBikeT() { return lastBikeT; }, set lastBikeT(v) { lastBikeT = v; },
    get bikes() { return bikes; }, set bikes(v) { bikes = v; },
    get peopleKey() { return peopleKey; }, set peopleKey(v) { peopleKey = v; },
    get picked() { return picked; }, set picked(v) { picked = v; },
  };
}
