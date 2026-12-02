// Small geometry helpers shared by the renderer and the vehicle builders.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { W, H } from "./map.js";

export const LAND_TOP = 0.3;
export const RAIL_Y = LAND_TOP + 0.08; // where wheels sit
export const WATER_Y = 0.04;
export const LANE = 0.2; // each direction runs on its own track, this far from the centre line
export const UNDER = 0.95; // how deep tunnels go
export const MOUTH = 0.6; // depth (0..1) at a tunnel mouth, reached at the end of the ramp tile
export const DROP = UNDER * MOUTH; // how far the ramp floor drops across its tile
export const PITCH = Math.atan2(DROP, 1);
/** Ramps (up to a viaduct, down to a tunnel mouth) follow an S-curve across their tile: level with the
 * street at one end and with the deck (or the mouth) at the other, so nothing kinks at either end. */
export const rampEase = (f) => f * f * (3 - 2 * f);
export const RAMP_SEG = 0.125; // they're drawn in eighths of a tile
export const ELEV = 0.62; // how high viaducts carry the track over the street
export const PITCH_UP = Math.atan2(ELEV, 1); // the ramp up climbs the whole height in one tile
export const CURB = 0.014; // how high town sidewalks stand over the road
export const KERB = 0.41; // the kerb line: the sidewalk runs from here to the tile's edge (0.5)
export const WALK = 0.455; // where people walk: the middle of the sidewalk

export const toWorld = (x, y) => [x - W / 2 + 0.5, y - H / 2 + 0.5];

export const FACADES = {
  city: ["#e8b04a", "#d9784a", "#f2d27a", "#ece3cc", "#c9573f", "#e9a46a", "#dcc7a6", "#b8cbd6", "#cfa07a", "#9fb7a6", "#e6c9a0"],
  old: ["#e39b3f", "#c8553d", "#f1c75b", "#e8d6a8", "#d27c48", "#f0b27a", "#b9573d"],
  tech: ["#9cc2de", "#b4cfe2", "#86afd0", "#c8dbe8"],
  suburb: ["#f4f1ea", "#e6dccb", "#c9d6df", "#efe3c4"],
  modern: ["#f4f4ef", "#d8e2e6", "#c9a77f", "#c7d9cf", "#e8e3da"],
  villa: ["#b23a2a", "#b23a2a", "#c2452f", "#efe7d2", "#e7c85a"],
};
export const ROOFS = { city: ["#596266", "#6fa58f", "#4b5459", "#8f4a36", "#6fa58f", "#5c6b70"], old: ["#9d4b33", "#7a3d2c", "#8a4430"], villa: ["#3d3d3d", "#4a4a4a"] };
export const GLASS = ["#2e4356", "#34495c", "#3b5266", "#2b3d4e"];
export const LIT = ["#ffd98a", "#ffe6b0", "#ffcf73"];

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
