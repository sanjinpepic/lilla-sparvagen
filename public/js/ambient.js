// ambient life
import * as THREE from "three";
import { hash, toWorld } from "./geo.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CITY } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createAmbient(ctx) {
  // ---------------------------------------------------------------- ambient life
  const gulls = [];
  for (let k = 0; k < 8; k++) {
    const g = new THREE.Group();
    const wingGeo = new THREE.BoxGeometry(0.2, 0.012, 0.06).translate(0.1, 0, 0);
    const l = new THREE.Mesh(wingGeo, ctx.plainMat("#ffffff")), r = new THREE.Mesh(wingGeo, ctx.plainMat("#ffffff"));
    r.rotation.y = Math.PI;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4).scale(1, 0.8, 1.8), ctx.plainMat("#f4f4f4"));
    g.add(l, r, body);
    g.userData = { l, r, cx: (hash(k, 1) - 0.5) * 70, cz: (hash(k, 2) - 0.5) * 44, rad: 2 + hash(k, 3) * 5, sp: 0.25 + hash(k, 4) * 0.35, h: 3 + hash(k, 5) * 2.5, ph: hash(k, 6) * 6 };
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    ctx.scene.add(g);
    gulls.push(g);
  }
  const boats = [];
  function makeBoat(color) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.15, 0.26, 2, 0.06), ctx.plainMat(color, { flatShading: false }));
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.18), ctx.plainMat("#ffffff"));
    cabin.position.set(-0.05, 0.13, 0);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), ctx.plainMat("#222"));
    chimney.position.set(0.02, 0.26, 0);
    g.add(hull, cabin, chimney);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    ctx.scene.add(g);
    return g;
  }
  const boatAt = (tx, ty) => toWorld(tx, ty);
  let boatCity = null;
  function buildBoats() {
    for (const b of boats) ctx.scene.remove(b.g);
    boats.length = 0;
    boatCity = CITY.id;
    for (const [tx, ty, rx, rz, color, sp] of CITY.boats ?? []) {
      const [cx, cz] = boatAt(tx, ty);
      boats.push({ g: makeBoat(color), cx, cz, rx, rz, sp, ph: tx });
    }
  }

  return {
    gulls,
    boats,
    buildBoats,
    get boatCity() { return boatCity; }, set boatCity(v) { boatCity = v; },
  };
}
