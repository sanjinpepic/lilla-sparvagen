// Street furniture, toy-style: bikes leaning on the facades, benches and bins, yellow post boxes
// on the walls, chalkboard signs outside the shops, blade signs over the pavement, and on the
// squares and park corners a newspaper kiosk and green advertising columns. Cars use the outer
// lane (0.33 from a street's middle) and the sidewalk runs from the kerb (0.41) to the wall, so everything on a street stands in the thin strip between
// the kerb and the wall. Rebuilt with the buildings; one instanced mesh per kind of thing.
import * as THREE from "three";
import { parts, colored, toWorld, LAND_TOP, hash, CURB } from "./geo.js";
import { W, H, ZONE, DISTRICTS } from "./map.js";
import { stationAt, isOpenDistrict, useOf, isLevelCrossing, HAS, N, E, S, WEST, bitsAt } from "./world.js";

const BIKES = ["#c8352b", "#1f4e8c", "#2b2f33", "#e8e2d6", "#2f7d5b", "#e0892f", "#7aa6c9"];
const SIGNS = ["#c8352b", "#1f4e8c", "#2f7d5b", "#e0a42f", "#7a3d6a", "#2b2f33", "#d9784a"];

/**
 * A kiosk or an advertising column on a park tile by a street in town, or null: where it stands
 * (offset from the tile's middle), so the park's trees can keep off it.
 */
export function kioskAt(st, i) {
  const d = DISTRICTS[st.grid[i]];
  if (!d || !(st.zone[i] === ZONE.PARK || d.kind === "park") || !(d.kind === "city" || d.kind === "old" || d.kind === "modern" || DISTRICTS[st.grid[i]]?.kind === "park") || st.track[i] & HAS || st.landmark[i] >= 0) return null;
  const roll = hash(i, 360);
  if (roll > 0.35) return null;
  const tx = i % W, ty = (i / W) | 0;
  const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && st.zone[y * W + x] === ZONE.STREET;
  const town = (x, y) => { const q = DISTRICTS[st.grid[y * W + x]]; return q && (q.kind === "city" || q.kind === "old" || q.kind === "modern"); };
  const sides = [[0, -1], [0, 1], [1, 0], [-1, 0]].filter(([dx, dy]) => street(tx + dx, ty + dy) && town(tx + dx, ty + dy));
  if (!sides.length) return null;
  const [dx, dy] = sides[Math.floor(hash(i, 361) * sides.length)];
  const u = hash(i, 362) < 0.5 ? -0.3 : 0.3;
  return { kiosk: roll < 0.14, dx, dy, ox: dx * 0.36 + (dx ? 0 : u), oz: dy * 0.36 + (dy ? 0 : u) };
}

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createFurniture(ctx) {
  let group = null;
  // Every piece is built facing the street: local +Z points from the wall out to the street, X along it.
  const GEO = {
    // a bike leant on the wall, white so its instance colour paints the frame
    bike: (() => {
      const p = parts(), r = 0.017, tyre = "#2b2f33";
      for (const x of [-0.032, 0.032]) {
        p.add(new THREE.TorusGeometry(r, 0.0035, 3, 6), tyre, { x, y: r + 0.002 }); // a few pixels across: a hexagon will do
      }
      const rod = (ax, ay, bx, by, t = 0.004) => p.add(new THREE.BoxGeometry(Math.hypot(bx - ax, by - ay), t, t), "#ffffff", { x: (ax + bx) / 2, y: (ay + by) / 2, rz: Math.atan2(by - ay, bx - ax) });
      const hy = r + 0.002;
      rod(-0.032, hy, -0.004, hy); // chain stay
      rod(-0.004, hy, 0.022, 0.044); // down tube
      rod(-0.032, hy, -0.008, 0.046); // seat stay
      rod(-0.008, 0.046, 0.022, 0.044); // top tube
      rod(-0.004, hy, -0.01, 0.05); // seat tube
      rod(0.032, hy, 0.022, 0.052); // fork
      p.add(new THREE.BoxGeometry(0.014, 0.004, 0.006), "#2b2f33", { x: -0.011, y: 0.052 }); // saddle
      p.add(new THREE.BoxGeometry(0.004, 0.004, 0.028), "#2b2f33", { x: 0.021, y: 0.054 }); // handlebar
      p.add(new THREE.BoxGeometry(0.014, 0.01, 0.012), "#8a6a48", { x: 0.036, y: 0.044 }); // a basket
      return p.merge().rotateX(-0.12); // leaning back on the wall
    })(),
    // a park bench: green iron ends, wooden slats
    bench: (() => {
      const p = parts(), wood = "#9a7350", iron = "#2f4d3c";
      for (const x of [-0.04, 0.04]) p.add(new THREE.BoxGeometry(0.005, 0.024, 0.026), iron, { x, y: 0.012 });
      for (const z of [-0.007, 0.004]) p.add(new THREE.BoxGeometry(0.095, 0.004, 0.009), wood, { y: 0.024, z });
      for (const y of [0.034, 0.045]) p.add(new THREE.BoxGeometry(0.095, 0.008, 0.003), wood, { y, z: -0.013, rx: -0.15 });
      return p.merge();
    })(),
    bin: (() => {
      const p = parts();
      p.add(new THREE.CylinderGeometry(0.011, 0.009, 0.034, 8), "#3d5a47", { y: 0.017 });
      p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 8), "#2b3a30", { y: 0.035 });
      return p.merge();
    })(),
    // a yellow post box on the wall, with its blue post horn
    postbox: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.026, 0.03, 0.014), "#f2c23a", { y: 0.05, z: 0.007 });
      p.add(new THREE.BoxGeometry(0.03, 0.006, 0.018), "#e0a42f", { y: 0.068, z: 0.008 }); // the lid
      p.add(new THREE.BoxGeometry(0.012, 0.008, 0.002), "#1f4e8c", { y: 0.052, z: 0.0145 }); // the horn
      p.add(new THREE.BoxGeometry(0.014, 0.002, 0.002), "#2b2f33", { y: 0.062, z: 0.0145 }); // the slot
      return p.merge();
    })(),
    // a chalkboard on the pavement outside a shop or café
    aframe: (() => {
      const p = parts();
      for (const sg of [-1, 1]) {
        p.add(new THREE.BoxGeometry(0.026, 0.04, 0.003), "#2b2f33", { y: 0.019, z: sg * 0.005, rx: sg * 0.22 });
        p.add(new THREE.BoxGeometry(0.03, 0.044, 0.002), "#a07a52", { y: 0.019, z: sg * 0.0045, rx: sg * 0.22 }); // frame behind
      }
      for (const y of [0.025, 0.016]) for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(0.016, 0.002, 0.001), "#f4f1ea", { y, z: sg * (0.0075 + (0.04 - y) * 0.22 * 0.5) , rx: sg * 0.22 });
      return p.merge();
    })(),
    // a blade sign over the pavement, white so its instance colour paints it; hung on a bracket
    // old guild signs, in gilt on a wrought bracket: the baker's pretzel, the café's cup, the barber's bowl
    pretzel: (() => {
      const p = parts(), gilt = "#c9a24a";
      p.add(new THREE.BoxGeometry(0.004, 0.004, 0.08), "#22262a", { y: 0.064, z: 0.04 });
      p.add(new THREE.TorusGeometry(0.018, 0.005, 5, 12), gilt, { x: 0, y: 0.036, z: 0.058, ry: Math.PI / 2 });
      for (const sg of [-1, 1]) p.add(new THREE.TorusGeometry(0.011, 0.005, 5, 10), gilt, { y: 0.032, z: 0.058 + sg * 0.012, ry: Math.PI / 2 });
      return p.merge();
    })(),
    cup: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.004, 0.004, 0.08), "#22262a", { y: 0.064, z: 0.04 });
      p.add(new THREE.CylinderGeometry(0.016, 0.012, 0.024, 10), "#f4f1ea", { y: 0.036, z: 0.06 });
      p.add(new THREE.TorusGeometry(0.008, 0.003, 4, 8), "#f4f1ea", { y: 0.037, z: 0.078, ry: Math.PI / 2 });
      p.add(new THREE.CylinderGeometry(0.022, 0.022, 0.003, 12), "#c9a24a", { y: 0.023, z: 0.06 }); // the saucer
      return p.merge();
    })(),
    bowl: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.004, 0.004, 0.08), "#22262a", { y: 0.064, z: 0.04 });
      p.add(new THREE.SphereGeometry(0.022, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), "#c9a24a", { y: 0.04, z: 0.06 });
      p.add(new THREE.BoxGeometry(0.002, 0.016, 0.002), "#22262a", { y: 0.05, z: 0.06 });
      return p.merge();
    })(),
    blade: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.004, 0.004, 0.07), "#555555", { y: 0.064, z: 0.035 }); // bracket
      p.add(new THREE.BoxGeometry(0.006, 0.05, 0.05), "#ffffff", { y: 0.035, z: 0.042 }); // the board
      return p.merge();
    })(),
    // a wrought-iron wall lantern, old-town style; its glass is lanternLit
    lantern: (() => {
      const p = parts(), iron = "#22262a";
      p.add(new THREE.BoxGeometry(0.004, 0.004, 0.04), iron, { y: 0.03, z: 0.02 }); // the arm
      p.add(new THREE.BoxGeometry(0.004, 0.02, 0.004), iron, { y: 0.02, z: 0.003, rx: 0.6 }); // the strut
      p.add(new THREE.ConeGeometry(0.016, 0.014, 4), iron, { y: 0.024, z: 0.04, ry: Math.PI / 4 }); // its hat
      p.add(new THREE.BoxGeometry(0.02, 0.003, 0.02), iron, { y: -0.012, z: 0.04 }); // the base
      return p.merge();
    })(),
    lanternLit: (() => { const p = parts(); p.add(new THREE.BoxGeometry(0.016, 0.022, 0.016), "#ffe2a0", { y: 0.004, z: 0.04 }); return p.merge(); })(),
    // Stortorget's well: an eight-sided stone basin, a pillar and its little roof
    well: (() => {
      const p = parts(), stone = "#cfc6b4", dark = "#a89f8e";
      p.add(new THREE.CylinderGeometry(0.15, 0.16, 0.012, 8), dark, { y: 0.006 }); // the step
      p.add(new THREE.CylinderGeometry(0.12, 0.125, 0.05, 8), stone, { y: 0.037 });
      p.add(new THREE.CylinderGeometry(0.105, 0.105, 0.004, 8), "#3f6f86", { y: 0.058 }); // water
      p.add(new THREE.CylinderGeometry(0.025, 0.03, 0.12, 8), stone, { y: 0.11 });
      p.add(new THREE.CylinderGeometry(0.045, 0.04, 0.014, 8), dark, { y: 0.172 });
      p.add(new THREE.ConeGeometry(0.04, 0.05, 8), "#6fa58f", { y: 0.204 }); // copper top
      p.add(new THREE.SphereGeometry(0.008, 6, 4), "#c9a24a", { y: 0.234 });
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; p.add(new THREE.BoxGeometry(0.006, 0.02, 0.006), "#8a9aa0", { x: Math.cos(a) * 0.03, y: 0.075, z: Math.sin(a) * 0.03 }); } // spouts
      return p.merge();
    })(),
    // a market stall: trestle table, produce, four poles; its canopy stripes are stallTop
    stall: (() => {
      const p = parts(), wood = "#a07a52";
      p.add(new THREE.BoxGeometry(0.15, 0.008, 0.08), wood, { y: 0.045 });
      for (const x of [-0.065, 0.065]) for (const z of [-0.035, 0.035]) p.add(new THREE.BoxGeometry(0.006, 0.045, 0.006), wood, { x, y: 0.022, z });
      const produce = ["#d9382c", "#e8902a", "#f2d23a", "#6fae3a", "#7a3d6a", "#c8352b", "#9bc24a"];
      for (let k = 0; k < 6; k++) {
        p.add(new THREE.BoxGeometry(0.04, 0.012, 0.03), "#c9a77f", { x: -0.05 + (k % 3) * 0.05, y: 0.055, z: k < 3 ? -0.017 : 0.017 }); // crates
        p.add(new THREE.BoxGeometry(0.034, 0.01, 0.024), produce[(k * 3) % produce.length], { x: -0.05 + (k % 3) * 0.05, y: 0.065, z: k < 3 ? -0.017 : 0.017 });
      }
      for (const x of [-0.072, 0.072]) for (const z of [-0.045, 0.045]) p.add(new THREE.BoxGeometry(0.004, 0.13, 0.004), "#d9d2c3", { x, y: 0.065, z });
      p.add(new THREE.BoxGeometry(0.16, 0.004, 0.1), "#f4f1ea", { y: 0.131 }); // the white canopy under the stripes
      return p.merge();
    })(),
    stallTop: (() => { const p = parts(); for (let k = 0; k < 4; k++) p.add(new THREE.BoxGeometry(0.02, 0.006, 0.104), "#ffffff", { x: -0.06 + k * 0.04, y: 0.134 }); return p.merge(); })(),
    // the statue on the market square: two workers on a granite plinth, in bronze
    statue: (() => {
      const p = parts(), bronze = "#4f6152";
      p.add(new THREE.BoxGeometry(0.1, 0.07, 0.1), "#9a948a", { y: 0.035 });
      p.add(new THREE.BoxGeometry(0.11, 0.01, 0.11), "#8a847a", { y: 0.075 });
      for (const [x, h] of [[-0.018, 0.075], [0.02, 0.068]]) {
        p.add(new THREE.CapsuleGeometry(0.012, h - 0.03, 2, 6), bronze, { x, y: 0.08 + h / 2 });
        p.add(new THREE.SphereGeometry(0.011, 6, 4), bronze, { x, y: 0.085 + h });
      }
      p.add(new THREE.BoxGeometry(0.006, 0.05, 0.006), bronze, { x: 0.035, y: 0.14, rz: -0.5 }); // a raised arm with a hammer
      return p.merge();
    })(),
    paving: (() => { const p = parts(); p.add(new THREE.BoxGeometry(1.0, 0.01, 1.0), "#cdc4b2", { y: 0.005 }); for (let k = -2; k <= 2; k++) { p.add(new THREE.BoxGeometry(1.0, 0.0105, 0.006), "#bdb3a0", { y: 0.005, z: k * 0.2 }); p.add(new THREE.BoxGeometry(0.006, 0.0105, 1.0), "#bdb3a0", { x: k * 0.2, y: 0.005 }); } return p.merge(); })(),
    // a park-and-ride sign: a blue square with a white P, on a pole
    pSign: (() => {
      const p = parts();
      p.add(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5), "#8a9095", { y: 0.1 });
      p.add(new THREE.BoxGeometry(0.06, 0.06, 0.006), "#1f5fae", { y: 0.2 });
      p.add(new THREE.BoxGeometry(0.008, 0.036, 0.0065), "#f4f1ea", { x: -0.009, y: 0.2 });
      p.add(new THREE.BoxGeometry(0.02, 0.008, 0.0065), "#f4f1ea", { x: 0.002, y: 0.214 });
      p.add(new THREE.BoxGeometry(0.02, 0.008, 0.0065), "#f4f1ea", { x: 0.002, y: 0.198 });
      p.add(new THREE.BoxGeometry(0.008, 0.024, 0.0065), "#f4f1ea", { x: 0.012, y: 0.206 });
      return p.merge();
    })(),
    // a bike-share dock: a grey rail with a pay post at the end (its bikes are ordinary bikes, in the share's colour)
    dock: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.26, 0.012, 0.02), "#6b747a", { y: 0.012 });
      p.add(new THREE.BoxGeometry(0.03, 0.08, 0.03), "#2f7fd0", { x: 0.15, y: 0.04 });
      p.add(new THREE.BoxGeometry(0.02, 0.02, 0.031), "#cfe2ee", { x: 0.15, y: 0.06 });
      return p.merge();
    })(),
    // its light panels, both faces: drawn with the lit material, so they glow in their colour at night
    bladeLit: (() => { const p = parts(); p.add(new THREE.BoxGeometry(0.0068, 0.036, 0.036), "#ffffff", { y: 0.035, z: 0.042 }); return p.merge(); })(),
    // the kiosk's window and name board, lit up in the evening
    kioskLit: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.1, 0.045, 0.002), "#cfe2ee", { y: 0.075, z: 0.0612 });
      p.add(new THREE.BoxGeometry(0.09, 0.008, 0.001), "#fff6d8", { y: 0.142, z: 0.0722 });
      return p.merge();
    })(),
    // the green advertising column on a corner, with posters and a little dome
    column: (() => {
      const p = parts();
      p.add(new THREE.CylinderGeometry(0.032, 0.036, 0.012, 12), "#2e5e45", { y: 0.006 });
      p.add(new THREE.CylinderGeometry(0.029, 0.029, 0.14, 12), "#e8e2d6", { y: 0.082 });
      const posters = ["#c8352b", "#f2c23a", "#1f4e8c", "#f4f1ea", "#e0892f", "#2f7d5b"];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        p.add(new THREE.BoxGeometry(0.026, 0.05, 0.003), posters[k], { x: Math.sin(a) * 0.03, y: 0.06 + (k % 2) * 0.05, z: Math.cos(a) * 0.03, ry: a });
      }
      p.add(new THREE.CylinderGeometry(0.034, 0.03, 0.012, 12), "#2e5e45", { y: 0.158 });
      p.add(new THREE.SphereGeometry(0.03, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#2e5e45", { y: 0.164 });
      p.add(new THREE.SphereGeometry(0.006, 6, 4), "#c9a24a", { y: 0.198 });
      return p.merge();
    })(),
    // a newspaper and sweets kiosk: green walls, a striped awning, a window full of papers
    kiosk: (() => {
      const p = parts();
      p.add(new THREE.BoxGeometry(0.15, 0.12, 0.12), "#2f6b4f", { y: 0.06 });
      p.add(new THREE.BoxGeometry(0.17, 0.014, 0.14), "#e8e2d6", { y: 0.127 });
      p.add(new THREE.BoxGeometry(0.1, 0.045, 0.002), "#a9c4d6", { y: 0.075, z: 0.061 }); // the window
      for (let k = 0; k < 5; k++) p.add(new THREE.BoxGeometry(0.016, 0.02, 0.002), ["#f4f1ea", "#c8352b", "#f2c23a", "#f4f1ea", "#1f4e8c"][k], { x: -0.04 + k * 0.02, y: 0.07, z: 0.0625 });
      p.add(new THREE.BoxGeometry(0.12, 0.006, 0.02), "#d9c9a6", { y: 0.05, z: 0.07 }); // the counter
      for (let k = 0; k < 6; k++) p.add(new THREE.BoxGeometry(0.025, 0.005, 0.04), k % 2 ? "#f4f1ea" : "#c8352b", { x: -0.0625 + k * 0.025, y: 0.11, z: 0.075, rx: 0.4 }); // awning
      p.add(new THREE.BoxGeometry(0.15, 0.022, 0.003), "#c8352b", { y: 0.142, z: 0.07 }); // the name board
      p.add(new THREE.BoxGeometry(0.09, 0.008, 0.001), "#f4f1ea", { y: 0.142, z: 0.072 });
      return p.merge();
    })(),
  };
  const TINTED = new Set(["bike", "blade", "bladeLit", "roofLit", "stallTop"]);
  const LIT = new Set(["bladeLit", "kioskLit", "roofLit", "lanternLit"]);
  GEO.roofLit = colored(new THREE.BoxGeometry(1, 1, 1), "#ffffff"); // scaled to each rooftop sign's face
  // Lit panels: vertex and instance colour, and an emissive glow in that same colour after dark
  const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: "#ffffff", emissiveIntensity: 0 });
  litMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive * vColor;"); };
  /** Evening and night: 0 by day, 1 in the dark. */
  // and a soft halo round each sign, in its colour
  const haloMat = new THREE.PointsMaterial({ size: 0.32, map: ctx.glowTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  function setGlow(g) { litMat.emissiveIntensity = g * 0.85; haloMat.opacity = g * 0.75; }
  // the smallest things (a bike against a wall, a bin, the guild signs) are under a pixel from far
  // off: draw them only when the camera is close enough to see them
  const FINE = new Set(["bike", "bin", "pretzel", "cup", "bowl", "dock"]);
  let fineShown = true;
  function setDetail(camDist) {
    const show = camDist < 30;
    if (show === fineShown || !group) return;
    fineShown = show;
    for (const o of group.children) if (o.name?.startsWith("furniture:") && FINE.has(o.name.slice(10))) o.visible = show;
  }
  const SCALE = { blade: 1.4, bladeLit: 1.4, aframe: 1.35, postbox: 1.2 }; // small things you should still spot from above

  /** Where a lot's facade meets the street on `side`, if it stands at the pavement. */
  const facadeAt = (i, side) => {
    const f = ctx.facadeAt?.(i, side);
    return f && f.reach > 0.44 ? f : null;
  };
  const SIDES = [["N", 0, -1], ["S", 0, 1], ["E", 1, 0], ["W", -1, 0]];
  const OPP = { N: "S", S: "N", E: "W", W: "E" };

  const lighter = new THREE.Color(), WHITE = new THREE.Color("#ffffff");
  function build() {
    if (group) ctx.world.remove(group);
    group = new THREE.Group();
    const st = ctx.st;
    if (!st) return;
    const lists = {};
    // x, z: world position; yaw turns local +Z to point at the street; col: instance colour
    const put = (kind, x, z, yaw, col = null, y = LAND_TOP + CURB) => { // on the sidewalk unless told otherwise
      (lists[kind] ??= []).push({ x, y, z, yaw, col });
      if (kind === "blade") (lists.bladeLit ??= []).push({ x, y, z, yaw, col: lighter.set(col).lerp(WHITE, 0.15).getStyle() });
      if (kind === "kiosk") (lists.kioskLit ??= []).push({ x, y, z, yaw, col: null });
      if (kind === "lantern") (lists.lanternLit ??= []).push({ x, y, z, yaw, col: null });
    };
    const yawTo = (dx, dy) => Math.atan2(dx, dy); // local +Z towards (dx, dy) in tile steps
    const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && st.zone[y * W + x] === ZONE.STREET;

    for (let i = 0; i < W * H; i++) {
      const tx = i % W, ty = (i / W) | 0;
      const d = DISTRICTS[st.grid[i]];
      if (!d || !isOpenDistrict(st, st.grid[i])) continue;
      const dense = d.kind === "city" || d.kind === "old" || d.kind === "modern";
      const busy = dense ? 1 : d.kind === "tech" ? 0.6 : 0.35;
      if (st.zone[i] === ZONE.STREET) {
        if (stationAt(st, tx, ty) || isLevelCrossing(st, i) || st.roadType?.[i] === 3) continue; // nothing to stand on along a highway
        const [wx, wz] = toWorld(tx, ty);
        // a promenade: a bench each side of the walk, facing in, now and then
        if (st.roadType?.[i] === 4 && !(st.track[i] & HAS)) {
          const ew = isStreet(tx - 1, ty) && isStreet(tx + 1, ty), ns = isStreet(tx, ty - 1) && isStreet(tx, ty + 1);
          if (ew !== ns && hash(i, 370) < 0.7) {
            const u = hash(i, 371) < 0.5 ? -0.25 : 0.25;
            for (const sg of [-1, 1]) put("bench", wx + (ew ? u : sg * 0.055), wz + (ew ? sg * 0.055 : u), ew ? (sg < 0 ? 0 : Math.PI) : (sg < 0 ? Math.PI / 2 : -Math.PI / 2), null, LAND_TOP + 0.018);
            if (hash(i, 372) < 0.4) put("bin", wx + (ew ? -u : 0.06), wz + (ew ? 0.06 : -u), 0, null, LAND_TOP + 0.018);
          }
        }
        for (const [side, dx, dy] of SIDES) {
          // the lot on this side of the street, its wall at the back of the pavement
          const nx = tx + dx, ny = ty + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx, out = yawTo(-dx, -dy); // facing back into the street
          const along = (u, depth) => [wx + dx * depth + (dx ? 0 : u), wz + dy * depth + (dy ? 0 : u)];
          if (st.zone[j] === ZONE.PARK || DISTRICTS[st.grid[j]]?.kind === "park") {
            // a bench on the park's edge, facing the street, and a bin beside it
            if (hash(i, 300 + dx * 3 + dy) < 0.45 * busy + 0.15) {
              const [bx, bz] = along(-0.2, 0.47);
              put("bench", bx, bz, out);
              const [cx, cz] = along(-0.08, 0.475);
              if (hash(i, 310 + dx * 3 + dy) < 0.6) put("bin", cx, cz, out);
            }
            continue;
          }
          if (st.zone[j] !== ZONE.LOT || !st.level[j]) continue;
          const f = facadeAt(j, OPP[side]);
          if (!f) continue;
          const wall = 1 - f.reach; // from the street's middle to the wall
          const shop = useOf(st, j) === 1, r = (k) => hash(i * 4 + (dx + 1) * 2 + dy + 1, k);
          // two spots on this pavement, clear of the span pole in the middle and the lamp on the corner
          for (const [u, k] of [[-0.24, 0], [0.2, 1]]) {
            const roll = r(320 + k);
            const [px, pz] = along(u, wall - 0.018);
            if (shop) {
              if (roll < 0.3 * busy) { for (const o of [-0.05, 0.05]) { const [bx, bz] = along(u + o, wall - 0.016); put("bike", bx, bz, out, BIKES[Math.floor(r(330 + k + o * 100) * BIKES.length)]); } }
              else if (roll < 0.45 * busy) put("aframe", ...along(u, wall - 0.06), out);
              else if (roll < 0.55 * busy) put("bin", ...along(u, wall - 0.03), out);
            } else {
              if (roll < 0.22 * busy) put("bike", px, pz, out, BIKES[Math.floor(r(340 + k) * BIKES.length)]);
              else if (roll < 0.3 * busy) put("bench", ...along(u, wall - 0.03), out);
              else if (roll < 0.36 * busy) put("postbox", ...along(u, wall), out);
              else if (roll < 0.42 * busy) put("bin", ...along(u, wall - 0.03), out);
            }
          }
          // the old towns: a wrought-iron lantern on the wall
          if (DISTRICTS[st.grid[j]]?.kind === "old" && r(355) < 0.75) {
            const [lx, lz] = along(-0.4, wall);
            put("lantern", lx, lz, out, null, LAND_TOP + 0.21);
          }
          // shops hang a blade sign over the pavement, up on the first floor
          if (shop && f.top > 0.36 && r(350) < 0.7) {
            const [sx, sz] = along(r(351) < 0.5 ? -0.2 : 0.16, wall); // clear of the lamps on the corners and the span pole in the middle
            const g = r(353); // now and then an old guild sign instead (more of them in the old towns)
            const guild = DISTRICTS[st.grid[j]]?.kind === "old" ? 0.55 : 0.2;
            if (g < guild) put(g < guild / 3 ? "pretzel" : g < (guild * 2) / 3 ? "cup" : "bowl", sx, sz, out, null, LAND_TOP + 0.26);
            else put("blade", sx, sz, out, SIGNS[Math.floor(r(352) * SIGNS.length)], LAND_TOP + 0.26);
          }
        }
        continue;
      }
      // the signs on the roofs: a lit panel on both faces of the board
      if (st.zone[i] === ZONE.LOT) {
        const [wx, wz] = toWorld(tx, ty);
        for (const b of ctx.roofSignsAt?.(i) ?? []) {
          const thinX = b.w < b.d; // the board runs along z
          (lists.roofLit ??= []).push({ x: wx + (b.dx ?? 0), y: LAND_TOP + b.y + b.h * 0.5, z: wz + (b.dz ?? 0), yaw: 0, col: lighter.set(b.color).lerp(WHITE, 0.2).getStyle(), sc: [thinX ? b.w + 0.008 : b.w * 0.88, b.h * 0.72, thinX ? b.d * 0.88 : b.d + 0.008] });
        }
      }
      // a park or square on a street corner in town: a kiosk, or an advertising column
      const k = kioskAt(st, i);
      if (k) {
        const [wx, wz] = toWorld(tx, ty);
        put(k.kiosk ? "kiosk" : "column", wx + k.ox, wz + k.oz, yawTo(k.dx, k.dy), null, LAND_TOP);
      }
    }

    // station extras: a park-and-ride sign and a bike-share dock on the sidewalk beside the stop
    for (const q of st.stations) {
      if ((q.group ?? q.id) !== q.id || !(q.parkRide || q.bikes)) continue;
      // the side the track doesn't run out of (the pavement beside the stop, not the track itself),
      // a street side if there is one; on a stop down in a tunnel, any side clear of its track
      const bits = { N, S, E, W: WEST }, tr = bitsAt(st, q.y * W + q.x, 0) & 15;
      const clear = SIDES.filter(([sd]) => !(tr & bits[sd]));
      const s0 = clear.find(([, dx, dy]) => isStreet(q.x + dx, q.y + dy)) ?? clear.find(([, dx, dy]) => !isStreet(q.x + dx, q.y + dy)) ?? clear[0] ?? SIDES[0];
      const [, dx, dy] = s0, [wx, wz] = toWorld(q.x, q.y);
      const along = (u, depth) => [wx + dx * depth + (dx ? 0 : u), wz + dy * depth + (dy ? 0 : u)];
      const yaw = yawTo(-dx, -dy);
      if (q.parkRide) put("pSign", ...along(0.3, 0.46), yaw);
      if (q.bikes) {
        put("dock", ...along(-0.22, 0.46), yaw + Math.PI / 2);
        for (const u of [-0.32, -0.26, -0.2, -0.14]) put("bike", ...along(u, 0.47), yaw + Math.PI / 2, "#2f7fd0");
      }
    }
    // the districts' squares: paving, and the well or the market
    const done = new Set();
    for (const [j, sq] of ctx.squares?.() ?? []) {
      const [px, pz] = toWorld(j % W, (j / W) | 0);
      put("paving", px, pz, 0, null, LAND_TOP);
      if (done.has(sq.tiles[0])) continue;
      done.add(sq.tiles[0]);
      const cs = sq.tiles.map((t) => toWorld(t % W, (t / W) | 0));
      const cx = cs.reduce((a, c) => a + c[0], 0) / cs.length, cz = cs.reduce((a, c) => a + c[1], 0) / cs.length;
      if (sq.kind === "well") {
        put("well", cx, cz, 0, null, LAND_TOP + 0.01);
        for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; put("bench", cx + Math.cos(a) * 0.33, cz + Math.sin(a) * 0.33, Math.atan2(-Math.cos(a), -Math.sin(a)), null, LAND_TOP + 0.01); }
      } else if (sq.kind === "market") {
        put("statue", cx, cz, 0, null, LAND_TOP + 0.01);
        const alongX = cs.length > 1 && Math.abs(cs[1][0] - cs[0][0]) > 0.5;
        let n = 0;
        for (const [tx, tz] of cs) for (const row of [-0.27, 0.27]) for (const u of [-0.3, 0, 0.3]) {
          const sx = tx + (alongX ? u : row), sz = tz + (alongX ? row : u);
          if (Math.hypot(sx - cx, sz - cz) < 0.16) continue; // room round the statue
          put("stall", sx, sz, alongX ? (row < 0 ? 0 : Math.PI) : (row < 0 ? Math.PI / 2 : -Math.PI / 2), null, LAND_TOP + 0.01);
          (lists.stallTop ??= []).push({ ...lists.stall[lists.stall.length - 1], col: ["#c8352b", "#2f7d5b", "#1f4e8c", "#e0892f", "#d9a21b"][n++ % 5] });
        }
      }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), c = new THREE.Color();
    // halos: in front of each blade sign (both faces) and each kiosk window
    const hp = [], hc = [];
    for (const it of lists.bladeLit ?? []) { c.set(it.col); for (const sg of [-1, 1]) { hp.push(it.x + Math.sin(it.yaw) * 0.059 + Math.cos(it.yaw) * sg * 0.012, it.y + 0.049, it.z + Math.cos(it.yaw) * 0.059 - Math.sin(it.yaw) * sg * 0.012); hc.push(c.r, c.g, c.b); } }
    for (const it of lists.roofLit ?? []) { c.set(it.col); hp.push(it.x, it.y, it.z); hc.push(c.r, c.g, c.b); }
    for (const it of lists.lanternLit ?? []) { hp.push(it.x + Math.sin(it.yaw) * 0.04, it.y + 0.004, it.z + Math.cos(it.yaw) * 0.04); hc.push(1, 0.85, 0.55); }
    for (const it of lists.kioskLit ?? []) { hp.push(it.x + Math.sin(it.yaw) * 0.08, it.y + 0.08, it.z + Math.cos(it.yaw) * 0.08); hc.push(1, 0.92, 0.75); }
    if (hp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(hc, 3));
      group.add(new THREE.Points(g, haloMat));
    }
    for (const [kind, list] of Object.entries(lists)) {
      const mesh = new THREE.InstancedMesh(GEO[kind], LIT.has(kind) ? litMat : ctx.vcMat, list.length);
      mesh.name = `furniture:${kind}`;
      list.forEach((it, k) => {
        m.compose(pos.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.yaw), it.sc ? one.set(...it.sc) : one.setScalar(SCALE[kind] ?? 1));
        mesh.setMatrixAt(k, m);
        if (TINTED.has(kind)) mesh.setColorAt(k, c.set(it.col ?? "#ffffff"));
      });
      mesh.visible = !FINE.has(kind) || fineShown;
      mesh.castShadow = kind === "kiosk" || kind === "column" || kind === "bench";
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    ctx.world.add(group);
  }
  /** How many of each piece stand in town (for tests and the debug handle). */
  const counts = () => Object.fromEntries((group?.children ?? []).map((m) => [Object.keys(GEO).find((k) => GEO[k] === m.geometry), m.count]));
  /** Where the n-th piece of a kind stands (debug: to point the camera at it). */
  function where(kind, n = 0) {
    const mesh = group?.children.find((m) => m.geometry === GEO[kind]);
    if (!mesh || !mesh.count) return null;
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(n % mesh.count, m);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    return [p.x, p.z];
  }
  return { build, counts, where, setGlow, setDetail, get group() { return group; } };
}
