// Roads off the street, drawn: asphalt decks on pillars up on viaducts, with railings and lane lines;
// a ramp climbing out of the street, or dipping into a cutting and a tunnel mouth; the tunnel itself
// down where the tunnels are (seen in the Underground view). Cars run along the viaducts as busy as
// the traffic on them. The rules are in roadlevels.js.
import * as THREE from "three";
import { parts, toWorld, LAND_TOP, ELEV, UNDER, hash } from "./geo.js";
import { W, H } from "./map.js";
import { idx, N, E, S, WEST, HAS, roadLvBits, roadRampAt, trafficLevels, ROAD_UP, ROAD_DOWN, LAYER_UP } from "./world.js";

const ARMS = [[N, 0, -1], [E, 1, 0], [S, 0, 1], [WEST, -1, 0]];
const DECK_W = 0.74, ASPHALT = "#6a7074", CONCRETE = "#cfc9bc", RAIL = "#b9bec2", LINE = "#efe9d8";
/** The ramp's S-curve: 0 at the street, 1 at the deck, flat at both ends. */
const ease = (f) => f * f * (3 - 2 * f);
const CAR_COLORS = ["#c0392b", "#2c6fb5", "#e8e4da", "#2f3a40", "#d7a72c", "#5c8f4e", "#8b8f94"];

/** Built once by the renderer; `ctx`: st, world, vcMat. */
export function createRoadView(ctx) {
  let group = null, cars = null, carSlots = [];
  const top = LAND_TOP + ELEV, low = LAND_TOP - UNDER * 0.7;

  function build() {
    if (group) ctx.world.remove(group);
    group = new THREE.Group();
    carSlots = [];
    const st = ctx.st;
    if (!st?.roadUp && !st?.roadDown) { ctx.world.add(group); return; }
    const p = parts();
    let n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y), [wx, wz] = toWorld(x, y);
      // up on the viaduct: a deck, its railings and lane lines, and a pillar
      const up = roadLvBits(st, i, ROAD_UP);
      if (up & HAS) {
        n++;
        const ns = (up & 15) === (N | S), ew = (up & 15) === (E | WEST);
        if (ns || ew) {
          // a straight stretch: one deck, one railing each side, edge to edge (no seams between tiles)
          p.add(new THREE.BoxGeometry(ew ? 1 : DECK_W, 0.07, ew ? DECK_W : 1), ASPHALT, { x: wx, y: top - 0.035, z: wz });
          p.add(new THREE.BoxGeometry(ew ? 1 : 0.03, 0.005, ew ? 0.03 : 1), LINE, { x: wx, y: top + 0.003, z: wz });
          for (const sd of [-1, 1]) p.add(new THREE.BoxGeometry(ew ? 1 : 0.025, 0.05, ew ? 0.025 : 1), RAIL, { x: wx + (ew ? 0 : sd * DECK_W / 2), y: top + 0.025, z: wz + (ew ? sd * DECK_W / 2 : 0) });
        } else {
          // a bend or a junction: the middle, an arm each way it goes, railings round the rest
          p.add(new THREE.BoxGeometry(DECK_W, 0.07, DECK_W), ASPHALT, { x: wx, y: top - 0.035, z: wz });
          for (const [bit, dx, dz] of ARMS) {
            const along = dx !== 0, armLen = 0.5 - DECK_W / 2, mid = DECK_W / 2 + armLen / 2;
            if (up & bit) {
              p.add(new THREE.BoxGeometry(along ? armLen : DECK_W, 0.07, along ? DECK_W : armLen), ASPHALT, { x: wx + dx * mid, y: top - 0.035, z: wz + dz * mid });
              p.add(new THREE.BoxGeometry(along ? 0.5 : 0.03, 0.005, along ? 0.03 : 0.5), LINE, { x: wx + dx * 0.25, y: top + 0.003, z: wz + dz * 0.25 });
              for (const sd of [-1, 1]) p.add(new THREE.BoxGeometry(along ? armLen : 0.025, 0.05, along ? 0.025 : armLen), RAIL, { x: wx + dx * mid + (along ? 0 : sd * DECK_W / 2), y: top + 0.025, z: wz + dz * mid + (along ? sd * DECK_W / 2 : 0) });
            } else p.add(new THREE.BoxGeometry(along ? 0.025 : DECK_W, 0.05, along ? DECK_W : 0.025), RAIL, { x: wx + dx * (DECK_W / 2), y: top + 0.025, z: wz + dz * (DECK_W / 2) });
          }
        }
        p.add(new THREE.CylinderGeometry(0.08, 0.1, top - 0.07 + 0.6, 8), CONCRETE, { x: wx, y: (top - 0.07 - 0.6) / 2, z: wz });
        // cars along a straight stretch: one each way
        if (ns || ew) carSlots.push({ i, wx, wz, ns, y: top, slope: 0 });
      }
      // down in the tunnel: a flat road in a dark box (the Underground view shows it)
      const down = roadLvBits(st, i, ROAD_DOWN);
      if (down & HAS) {
        n++;
        p.add(new THREE.BoxGeometry(DECK_W, 0.05, DECK_W), "#4a4f53", { x: wx, y: low, z: wz });
        for (const [bit, dx, dz] of ARMS) {
          if (down & bit) {
            p.add(new THREE.BoxGeometry(dx ? 0.5 : DECK_W, 0.05, dx ? DECK_W : 0.5), "#4a4f53", { x: wx + dx * 0.25, y: low, z: wz + dz * 0.25 });
            p.add(new THREE.BoxGeometry(dx ? 0.5 : 0.03, 0.005, dx ? 0.03 : 0.5), "#e8c35a", { x: wx + dx * 0.25, y: low + 0.028, z: wz + dz * 0.25 });
            for (const s of [-1, 1]) p.add(new THREE.BoxGeometry(dx ? 0.5 : 0.05, 0.32, dx ? 0.05 : 0.5), "#7a7d80", { x: wx + dx * 0.25 + (dx ? 0 : s * DECK_W / 2), y: low + 0.16, z: wz + dz * 0.25 + (dz ? 0 : s * DECK_W / 2) });
          } else p.add(new THREE.BoxGeometry(dx ? 0.05 : DECK_W, 0.32, dx ? DECK_W : 0.05), "#7a7d80", { x: wx + dx * (DECK_W / 2), y: low + 0.16, z: wz + dz * (DECK_W / 2) });
        }
      }
      // a ramp: climbing up onto the viaduct, or dipping down to the tunnel mouth
      const ramp = roadRampAt(st, i);
      if (ramp) {
        n++;
        const arm = ARMS.find((a) => a[0] === ramp.bit), [, dx, dz] = arm;
        const rise = ramp.lv > 0 ? top - LAND_TOP : low - LAND_TOP;
        if (ramp.lv > 0) {
          // the slope, in short pieces along an S-curve: it leaves the street level and arrives level
          // with the deck, so there's no kink at either end
          const SEG = 10, ry = -Math.atan2(dz, dx);
          for (let k = 0; k < SEG; k++) {
            const f0 = k / SEG, f1 = (k + 1) / SEG, h0 = rise * ease(f0), h1 = rise * ease(f1);
            const sl = Math.hypot(1 / SEG, h1 - h0) + 0.004, a = Math.atan2(h1 - h0, 1 / SEG), fm = (f0 + f1) / 2 - 0.5;
            const g = new THREE.BoxGeometry(sl, 0.07, DECK_W);
            g.rotateZ(a);
            g.rotateY(ry);
            p.add(g, ASPHALT, { x: wx + dx * fm, y: LAND_TOP + (h0 + h1) / 2 - 0.025, z: wz + dz * fm });
            for (const sd of [-1, 1]) {
              const rg = new THREE.BoxGeometry(sl, 0.05, 0.025);
              rg.rotateZ(a);
              rg.rotateY(ry);
              p.add(rg, RAIL, { x: wx + dx * fm + (dx ? 0 : sd * (DECK_W / 2)), y: LAND_TOP + (h0 + h1) / 2 + 0.025, z: wz + dz * fm + (dz ? 0 : sd * (DECK_W / 2)) });
            }
          }
        } else {
          // the cutting down to the mouth, seen from above: darker the deeper it goes
          for (let s = 0; s < 4; s++) {
            const f = (s + 0.5) / 4, cx = wx + dx * (f - 0.5), cz = wz + dz * (f - 0.5);
            const col = new THREE.Color("#5d6367").lerp(new THREE.Color("#1d2124"), f).getStyle();
            p.add(new THREE.BoxGeometry(dx ? 0.25 : DECK_W, 0.01, dx ? DECK_W : 0.25), col, { x: cx, y: LAND_TOP + 0.006, z: cz });
          }
        }
        // its side walls: an embankment going up, a concrete cutting going down
        for (const s of [-1, 1]) {
          const ox = dx ? 0 : s * (DECK_W / 2 + 0.02), oz = dz ? 0 : s * (DECK_W / 2 + 0.02);
          if (ramp.lv < 0) p.add(new THREE.BoxGeometry(dx ? 1 : 0.05, 0.1, dx ? 0.05 : 1), CONCRETE, { x: wx + ox, y: LAND_TOP + 0.05, z: wz + oz });
        }
        if (ramp.lv < 0) {
          // the tunnel mouth at the far edge: a concrete frame round a dark opening
          const mx = wx + dx * 0.5, mz = wz + dz * 0.5, across = dx === 0;
          p.add(new THREE.BoxGeometry(across ? DECK_W + 0.16 : 0.08, 0.1, across ? 0.08 : DECK_W + 0.16), CONCRETE, { x: mx, y: LAND_TOP + 0.05, z: mz });
          p.add(new THREE.BoxGeometry(across ? DECK_W + 0.16 : 0.12, 0.22, across ? 0.12 : DECK_W + 0.16), CONCRETE, { x: mx, y: LAND_TOP + 0.11, z: mz });
          p.add(new THREE.BoxGeometry(across ? DECK_W - 0.06 : 0.02, 0.16, across ? 0.02 : DECK_W - 0.06), "#15191c", { x: mx - dx * 0.065, y: LAND_TOP + 0.08, z: mz - dz * 0.065 });
        } else carSlots.push({ i, wx, wz, ns: dz !== 0, y: LAND_TOP, slope: rise, dir: dx + dz });
      }
    }
    if (n) {
      const m = new THREE.Mesh(p.merge(), ctx.vcMat);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
    }
    // the cars on the viaducts: a few small boxes, moved every frame
    if (carSlots.length) {
      const g = new THREE.BoxGeometry(0.17, 0.08, 0.09).translate(0, 0.045, 0);
      cars = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), carSlots.length * 2);
      cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const c = new THREE.Color();
      for (let k = 0; k < carSlots.length * 2; k++) cars.setColorAt(k, c.set(CAR_COLORS[Math.floor(hash(k, 7) * CAR_COLORS.length)]));
      cars.castShadow = true;
      group.add(cars);
    } else cars = null;
    ctx.world.add(group);
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), yAxis = new THREE.Vector3(0, 1, 0);
  /** Each frame: the cars roll along, as many as the traffic up there (and the hour) puts on them. */
  function update(t) {
    if (!cars || !ctx.st) return;
    let flow = null, rush = 1;
    try { const tl = trafficLevels(ctx.st); flow = tl.flow; rush = tl.rush; } catch { /* no traffic yet */ }
    let k = 0;
    for (const s of carSlots) {
      const f = flow ? flow[s.i + LAYER_UP * W * H] ?? flow[s.i] ?? 0 : 0;
      const busy = Math.min(1, (f / 900) * rush);
      for (const lane of [-1, 1]) {
        const on = hash(s.i, lane + 3) < busy * 0.9 + 0.05;
        if (!on) { m4.makeScale(0, 0, 0); cars.setMatrixAt(k++, m4); continue; }
        // along the tile, each lane its own way (right-hand traffic)
        const u = ((t * 0.35 + hash(s.i, lane + 9)) % 1) - 0.5, a = u * lane;
        const off = lane * 0.16;
        const x = s.wx + (s.ns ? off : a), z = s.wz + (s.ns ? a : -off);
        const yy = s.slope ? s.y + s.slope * ease(0.5 + a * (s.dir ?? 1)) : s.y;
        q.setFromAxisAngle(yAxis, s.ns ? (lane > 0 ? Math.PI / 2 : -Math.PI / 2) : lane > 0 ? 0 : Math.PI);
        m4.compose(v.set(x, yy, z), q, one);
        cars.setMatrixAt(k++, m4);
      }
    }
    cars.instanceMatrix.needsUpdate = true;
  }
  return { build, update };
}
