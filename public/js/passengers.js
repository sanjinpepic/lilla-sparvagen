// passengers
import * as THREE from "three";
import { toWorld, LAND_TOP, hash } from "./geo.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { idx, N, S, E, WEST, PATIENCE, roofFits } from "./world.js";
import { ZONE } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createPassengers(ctx) {
  // ---------------------------------------------------------------- passengers
  const MAX_PEOPLE = 1600;
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.07, 2, 6).translate(0, 0.07, 0), ctx.plainMat("#ffffff", { flatShading: false }), MAX_PEOPLE);
  people.castShadow = true;
  people.count = 0;
  ctx.scene.add(people);
  const riderAt = [];
  const BUS_ORDER = [0, -1, 1, -2, 2, -3, 3, -4];
  // umbrellas, when it rains: up over the people who don't fit under the stop's roof, and everyone
  // gathered outside a metro entrance
  const umbrellaGeo = mergeGeometries([
    new THREE.ConeGeometry(0.078, 0.036, 8).translate(0, 0.215, 0),
    new THREE.CylinderGeometry(0.0035, 0.0035, 0.11, 4).translate(0, 0.16, 0),
  ]);
  const umbrellas = new THREE.InstancedMesh(umbrellaGeo, ctx.plainMat("#ffffff", { flatShading: true }), MAX_PEOPLE);
  umbrellas.castShadow = true;
  umbrellas.count = 0;
  ctx.scene.add(umbrellas);
  const UMBRELLA = ["#1d2329", "#c8352b", "#f2c23a", "#1f4e8c", "#2f7d5b", "#e8e2d6", "#7a3d8c", "#1d2329"];
  function updatePeople(t) {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    let k = 0, u = 0;
    const rain = ctx.eventsKit.rainAmt;
    for (const s of ctx.st.stations) {
      const [wx, wz] = toWorld(s.x, s.y);
      const i = idx(s.x, s.y);
      const m4 = ctx.st.track[i] & 15;
      const vertical = (m4 & (N | S)) && !(m4 & (E | WEST));
      const shown = Math.min(s.waiting.length, 24);
      const fits = roofFits(s);
      for (let j = 0; j < shown && k < MAX_PEOPLE; j++) {
        const p = s.waiting[j];
        let lx, lz, y = LAND_TOP + 0.1;
        const corner = !s.under ? ctx.cornerOf(m4) : null;
        if (corner !== null) {
          // along the outer platform of a bend, rotated with the corner
          const a = -Math.PI / 2 + (((j % 10) + 0.5) / 10) * (Math.PI / 2);
          const rr = ctx.OUTER + Math.floor(j / 10) * 0.035;
          const bx = -0.5 + rr * Math.cos(a), bz = 0.5 + rr * Math.sin(a);
          lx = bx * Math.cos(corner) + bz * Math.sin(corner);
          lz = -bx * Math.sin(corner) + bz * Math.cos(corner);
        } else if (s.bus) {
          // along the kerb by the shelter, middle first (the shelter keeps the first few dry)
          const along = BUS_ORDER[j % 8] * 0.08, back = 0.34 - Math.floor(j / 8) * 0.05;
          const street = (x, y) => ctx.st.zone[idx(x, y)] === ZONE.STREET;
          const turned = street(s.x, s.y - 1) || street(s.x, s.y + 1); // same as the shelter's model
          lx = turned ? back : along;
          lz = turned ? -along : back;
        } else if (s.under) {
          // a small crowd around the entrance
          const a = j * 2.4, rr = 0.12 + (j % 4) * 0.04;
          const at = ctx.entranceAt.get(s.group ?? s.id);
          lx = Math.cos(a) * rr + (at ? at[0] - wx : 0); lz = Math.sin(a) * rr + (at ? at[1] - wz : 0); y = LAND_TOP;
        } else {
          const side = j % 2 ? 1 : -1;
          const row = Math.floor(j / 2);
          const along = ((row % 8) - 3.5) * 0.11;
          const across = side * (0.42 + Math.floor(row / 8) * 0.03);
          lx = vertical ? across : along;
          lz = vertical ? along : across;
        }
        const wait = (ctx.st.t - p.t0) / PATIENCE;
        const angry = wait > 0.65;
        const hop = angry ? Math.abs(Math.sin(t * 10 + j * 1.7)) * 0.07 : Math.abs(Math.sin(t * 2.2 + j * 1.7)) * 0.008;
        m.makeTranslation(wx + lx, y + hop, wz + lz);
        people.setMatrixAt(k, m);
        // a few forgot theirs; the rest open them as the rain sets in
        const sheltered = !s.under && j < fits;
        if (rain > 0.05 && !sheltered && hash(j, s.id) < 0.86 * Math.min(1, rain * 1.6)) {
          m.makeTranslation(wx + lx, y + hop, wz + lz);
          umbrellas.setMatrixAt(u, m);
          umbrellas.setColorAt(u, c.set(UMBRELLA[Math.floor(hash(j + 7, s.id) * UMBRELLA.length)]));
          u++;
        }
        riderAt[k] = { sid: s.id, p };
        people.setColorAt(k, angry ? c.set("#e5484d") : c.setHSL(p.hue / 360, 0.45, 0.5));
        k++;
      }
    }
    people.count = k;
    umbrellas.count = u;
    umbrellas.visible = u > 0;
    if (u) { umbrellas.instanceMatrix.needsUpdate = true; if (umbrellas.instanceColor) umbrellas.instanceColor.needsUpdate = true; }
    people.instanceMatrix.needsUpdate = true;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
  }

  return {
    people,
    riderAt,
    updatePeople,
  };
}
