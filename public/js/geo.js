// Small geometry helpers shared by the renderer and the vehicle builders.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function hash(i, k = 0) {
  let h = (i * 374761393 + k * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const choose = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];

export function colored(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  if (g.attributes.uv) g.deleteAttribute("uv");
  if (g.attributes.uv1) g.deleteAttribute("uv1");
  return g;
}

/** Collect coloured parts and merge them into one geometry. */
export function parts() {
  const list = [];
  const api = {
    add(geo, color, { x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0 } = {}) {
      const g = geo.clone();
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      list.push(colored(g, color));
      return api;
    },
    merge: () => mergeGeometries(list),
  };
  return api;
}
