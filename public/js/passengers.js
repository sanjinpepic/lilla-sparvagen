// passengers
import * as THREE from "three";
import { toWorld, LAND_TOP } from "./geo.js";
import { idx, N, S, E, WEST, PATIENCE } from "./world.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createPassengers(ctx) {
  // ---------------------------------------------------------------- passengers
  const MAX_PEOPLE = 1600;
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.07, 2, 6).translate(0, 0.07, 0), ctx.plainMat("#ffffff", { flatShading: false }), MAX_PEOPLE);
  people.castShadow = true;
  people.count = 0;
  ctx.scene.add(people);
  const riderAt = [];
  function updatePeople(t) {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    let k = 0;
    for (const s of ctx.st.stations) {
      const [wx, wz] = toWorld(s.x, s.y);
      const i = idx(s.x, s.y);
      const m4 = ctx.st.track[i] & 15;
      const vertical = (m4 & (N | S)) && !(m4 & (E | WEST));
      const shown = Math.min(s.waiting.length, 24);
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
        riderAt[k] = { sid: s.id, p };
        people.setColorAt(k, angry ? c.set("#e5484d") : c.setHSL(p.hue / 360, 0.45, 0.5));
        k++;
      }
    }
    people.count = k;
    people.instanceMatrix.needsUpdate = true;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
  }

  return {
    people,
    riderAt,
    updatePeople,
  };
}
