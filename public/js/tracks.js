// track geometry (double track)
import * as THREE from "three";
import { parts, LANE, colored, DROP, toWorld, WATER_Y, LAND_TOP, ELEV, hash, CURB, rampEase, RAMP_SEG } from "./geo.js";
import { N, E, S, WEST, HAS, TUNNEL, isWater, idx, stationAt, bitsAt, linkOf, isLevelCrossing, crossingsBusy } from "./world.js";
import { W, H, ZONE } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createTracks(ctx) {
  // ---------------------------------------------------------------- track geometry (double track)
  const BALLAST = "#8d877e", SLEEPER = "#6b4f3a", RAIL = "#cfd6dc", STREETBED = "#8f9394", GROOVE = "#5d6366";

  let BAL = BALLAST, SLP = SLEEPER; // high-speed track swaps these for pale ballast and concrete sleepers
  function laneStraight(p, x0, x1, z, street) {
    const BALLAST = BAL, SLEEPER = SLP;
    const len = x1 - x0, cx = (x0 + x1) / 2;
    if (street) {
      p.add(new THREE.BoxGeometry(len, 0.012, 0.26), STREETBED, { x: cx, y: 0.006, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(len, 0.02, 0.02), GROOVE, { x: cx, y: 0.016, z: z + dz });
    } else {
      p.add(new THREE.BoxGeometry(len, 0.045, 0.27), BALLAST, { x: cx, y: 0.0225, z });
      for (let s = x0 + 0.06; s < x1; s += 0.125) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: s, y: 0.056, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(len, 0.028, 0.022), RAIL, { x: cx, y: 0.075, z: z + dz });
    }
  }
  const RD = 0.075 - 0.016, BD = 0.045 - 0.012; // how far railway rails and ballast drop to meet street track
  function laneArc(p, radius, street, edge = "") {
    const BALLAST = BAL, SLEEPER = SLP;
    // quarter circle around (-0.5, 0.5) from the west edge (angle -90°) to the south edge (0°).
    // edge "A" (west end) and/or "B" (south end) meets street track: rails and ballast slope down there
    const n = street || edge ? 24 : 10, cx = -0.5, cz = 0.5; // fine steps: a smooth edge, a smooth slope
    const drop = (t) => Math.min(1, Math.max(edge.includes("A") ? 1 - t / 0.5 : 0, edge.includes("B") ? (t - 0.5) / 0.5 : 0, 0));
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = -Math.PI / 2 + ((k + 1) / n) * (Math.PI / 2), am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am)); // box X axis along the tangent
      const at = (rad) => ({ x: cx + rad * Math.cos(am), z: cz + rad * Math.sin(am) });
      const chord = (rad) => 2 * rad * Math.sin((a1 - a0) / 2) + 0.004;
      if (street) {
        const b = at(radius);
        p.add(new THREE.BoxGeometry(chord(radius), 0.012, 0.26), STREETBED, { x: b.x, y: 0.006, z: b.z, ry });
        for (const dr of [-0.07, 0.07]) { const q = at(radius + dr); p.add(new THREE.BoxGeometry(chord(radius + dr), 0.02, 0.02), GROOVE, { x: q.x, y: 0.016, z: q.z, ry }); }
      } else {
        const b = at(radius), t0 = k / n, t1 = (k + 1) / n, f = drop((t0 + t1) / 2), df = drop(t1) - drop(t0);
        p.add(new THREE.BoxGeometry(chord(radius) + 0.01, 0.045, 0.27), BALLAST, { x: b.x, y: 0.0225 - BD * f, z: b.z, ry, rz: -Math.atan2(BD * df, chord(radius)) });
        if (k % (edge ? 4 : 2) === 0 && f < 0.7) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: b.x, y: 0.056 - RD * f, z: b.z, ry });
        for (const dr of [-0.07, 0.07]) { const q = at(radius + dr); p.add(new THREE.BoxGeometry(chord(radius + dr) + (edge ? 0.003 : 0), 0.028, 0.022), RAIL, { x: q.x, y: 0.075 - RD * f, z: q.z, ry, rz: -Math.atan2(RD * df, chord(radius + dr)) }); }
      }
    }
  }
  const GEO = {};
  for (const street of [false, true]) {
    const key = street ? "street" : "ballast";
    GEO[key + "Half"] = (() => { const p = parts(); for (const z of [-LANE, LANE]) laneStraight(p, 0, 0.5, z, street); return p.merge(); })();
    GEO[key + "Arc"] = (() => { const p = parts(); laneArc(p, 0.5 - LANE, street); laneArc(p, 0.5 + LANE, street); return p.merge(); })();
  }
  // high-speed: pale granite ballast and concrete sleepers
  [BAL, SLP] = ["#aaa79f", "#c8c4ba"];
  // an eighth of a tile of railway (and of catenary, below): ramps are laid in these along an S-curve
  GEO.ballastSeg = (() => { const p = parts(); for (const z of [-LANE, LANE]) laneStraight(p, 0, RAMP_SEG, z, false); return p.merge(); })();
  GEO.fastHalf = (() => { const p = parts(); for (const z of [-LANE, LANE]) laneStraight(p, 0, 0.5, z, false); return p.merge(); })();
  GEO.fastArc = (() => { const p = parts(); laneArc(p, 0.5 - LANE, false); laneArc(p, 0.5 + LANE, false); return p.merge(); })();
  [BAL, SLP] = [BALLAST, SLEEPER];
  for (const edge of ["A", "B", "AB"]) GEO["ballastArc" + edge] = (() => { const p = parts(); laneArc(p, 0.5 - LANE, false, edge); laneArc(p, 0.5 + LANE, false, edge); return p.merge(); })();
  // railway running into street track: the ballast slopes down and the rails drop to the grooves,
  // so they meet the street's rails at its edge instead of stepping down (local +X towards the street)
  GEO.ballastEdge = (() => {
    const p = parts();
    for (const z of [-LANE, LANE]) {
      p.add(new THREE.BoxGeometry(0.505, 0.045, 0.27), BALLAST, { x: 0.25, y: 0.0285 - 0.0225, z, rz: -Math.atan2(BD, 0.5) });
      for (let s = 0.06; s < 0.36; s += 0.125) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: s, y: 0.056 - RD * s / 0.5, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(Math.hypot(0.5, RD) + 0.004, 0.028, 0.022), RAIL, { x: 0.25, y: 0.075 - RD / 2, z: z + dz, rz: -Math.atan2(RD, 0.5) });
    }
    return p.merge();
  })();
  GEO.buffer = (() => {
    const p = parts();
    for (const z of [-LANE, LANE]) {
      p.add(new THREE.BoxGeometry(0.06, 0.1, 0.24), "#e4403a", { x: -0.02, y: 0.1, z });
      p.add(new THREE.BoxGeometry(0.062, 0.03, 0.242), "#ffffff", { x: -0.02, y: 0.11, z });
    }
    return p.merge();
  })();
  GEO.deck = colored(new THREE.BoxGeometry(1.0, 0.1, 0.9).translate(0, -0.05, 0), "#d7cfc0");
  GEO.deckSquare = colored(new THREE.BoxGeometry(1.0, 0.1, 1.0).translate(0, -0.05, 0), "#d7cfc0");
  GEO.pillar = colored(new THREE.CylinderGeometry(0.07, 0.09, 1, 6).translate(0, 0.5, 0), "#e8e2d6");
  GEO.railing = (() => {
    const p = parts();
    for (const z of [-0.43, 0.43]) {
      p.add(new THREE.BoxGeometry(1.0, 0.025, 0.025), "#f4f1ea", { y: 0.13, z });
      for (const x of [-0.375, -0.125, 0.125, 0.375]) p.add(new THREE.BoxGeometry(0.02, 0.13, 0.02), "#f4f1ea", { x, y: 0.065, z });
    }
    return p.merge();
  })();
  GEO.dash = (() => { const p = parts(); for (const x of [0.12, 0.37]) p.add(new THREE.BoxGeometry(0.14, 0.006, 0.07), "#3c4248", { x, y: 0.003 }); return p.merge(); })();
  GEO.portal = (() => {
    // Where a bridge runs into a tunnel: a granite knoll (think Slussen and the Södermalm cliffs)
    // with the tunnel mouth in its face at the west edge (x = -0.5), opening towards -X.
    const p = parts();
    const rock = "#9b958b", rockDark = "#878177";
    p.add(new THREE.CylinderGeometry(0.5, 0.66, 0.62, 7), rock, { x: 0.14, y: 0.31 });
    p.add(new THREE.CylinderGeometry(0.36, 0.5, 0.2, 6), rockDark, { x: 0.22, y: 0.7, z: 0.08, ry: 0.4 });
    p.add(new THREE.CylinderGeometry(0.46, 0.52, 0.05, 7), "#7fb86a", { x: 0.14, y: 0.635 });
    p.add(new THREE.CylinderGeometry(0.3, 0.36, 0.05, 6), "#8fc27a", { x: 0.22, y: 0.81, z: 0.08, ry: 0.4 });
    for (const [x, z, s] of [[0.3, -0.2, 1], [0.05, 0.3, 0.8], [0.35, 0.3, 0.9]]) {
      p.add(new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.14 * s, 5), "#7a5a3a", { x, y: 0.66 + 0.07 * s, z });
      p.add(new THREE.IcosahedronGeometry(0.13 * s, 0), "#4f9d4a", { x, y: 0.66 + 0.2 * s, z });
    }
    // concrete portal and the dark mouth
    p.add(new THREE.BoxGeometry(0.08, 0.56, 0.9), "#c9c3b7", { x: -0.46, y: 0.28 });
    p.add(new THREE.BoxGeometry(0.1, 0.06, 0.96), "#b3ada1", { x: -0.47, y: 0.57 });
    p.add(new THREE.BoxGeometry(0.02, 0.46, 0.74), "#12161a", { x: -0.505, y: 0.23 });
    return p.merge();
  })();
  const dashMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false });

  let trackGroup = null;
  const ROT = { E: 0, N: Math.PI / 2, W: Math.PI, S: -Math.PI / 2 };
  const BIT = { N, E, S, W: WEST };
  // corner piece base joins W and S; each step of -90° rotates it clockwise
  const CORNERS = [[["W", "S"], 0], [["N", "W"], -Math.PI / 2], [["E", "N"], -Math.PI], [["S", "E"], Math.PI / 2]];

  // open cutting where track ramps down to a tunnel mouth; local +X points at the mouth
  GEO.trough = (() => {
    const p = parts();
    // the floor dips along the same S-curve as the track (local +X towards the mouth)
    for (let k = 0; k < 1 / RAMP_SEG; k++) {
      const f0 = k * RAMP_SEG, f1 = f0 + RAMP_SEG, h0 = -DROP * rampEase(f0), h1 = -DROP * rampEase(f1);
      p.add(new THREE.BoxGeometry(Math.hypot(RAMP_SEG, h1 - h0) + 0.01, 0.04, 0.9), "#9b958a", { x: (f0 + f1) / 2 - 0.5, y: (h0 + h1) / 2 - 0.02, rz: Math.atan2(h1 - h0, RAMP_SEG) });
    }
    for (const z of [-0.47, 0.47]) {
      p.add(new THREE.BoxGeometry(1.0, DROP + 0.05, 0.05), "#cfc9bd", { y: (-DROP + 0.05) / 2, z });
      p.add(new THREE.BoxGeometry(1.0, 0.03, 0.09), "#e4dfd5", { y: 0.04, z });
    }
    p.add(new THREE.BoxGeometry(0.07, DROP + 0.16, 1.0), "#bdb7ab", { x: 0.535, y: (-DROP + 0.16) / 2 });
    p.add(new THREE.BoxGeometry(0.02, 0.5, 0.82), "#15191c", { x: 0.495, y: -DROP + 0.25 });
    p.add(new THREE.BoxGeometry(0.09, 0.05, 1.04), "#a39d91", { x: 0.535, y: 0.17 });
    return p.merge();
  })();

  // the ramp up to a viaduct: a concrete embankment that climbs the whole tile; local +X points up the ramp
  GEO.rampUp = (() => {
    const p = parts();
    // an embankment and its top along the S-curve: it leaves the street level and meets the deck level
    for (let k = 0; k < 1 / RAMP_SEG; k++) {
      const f0 = k * RAMP_SEG, f1 = f0 + RAMP_SEG, h0 = ELEV * rampEase(f0), h1 = ELEV * rampEase(f1), hm = Math.max(0.01, (h0 + h1) / 2 - 0.04);
      p.add(new THREE.BoxGeometry(RAMP_SEG, hm, 0.66), "#cfc9bd", { x: (f0 + f1) / 2 - 0.5, y: hm / 2 });
      p.add(new THREE.BoxGeometry(Math.hypot(RAMP_SEG, h1 - h0) + 0.01, 0.05, 0.74), "#bdb7ab", { x: (f0 + f1) / 2 - 0.5, y: (h0 + h1) / 2 - 0.035, rz: Math.atan2(h1 - h0, RAMP_SEG) });
    }
    return p.merge();
  })();
  // the same ramp over water: no embankment in the canal, a deck on two piers
  GEO.rampUpDeck = (() => {
    const p = parts();
    for (let k = 0; k < 1 / RAMP_SEG; k++) {
      const f0 = k * RAMP_SEG, f1 = f0 + RAMP_SEG, h0 = ELEV * rampEase(f0), h1 = ELEV * rampEase(f1);
      p.add(new THREE.BoxGeometry(Math.hypot(RAMP_SEG, h1 - h0) + 0.01, 0.06, 0.74), "#bdb7ab", { x: (f0 + f1) / 2 - 0.5, y: (h0 + h1) / 2 - 0.04, rz: Math.atan2(h1 - h0, RAMP_SEG) });
    }
    for (const f of [0.35, 0.8]) { const h = ELEV * rampEase(f) - 0.07 + 0.45; p.add(new THREE.CylinderGeometry(0.08, 0.1, h, 8), "#cfc9bd", { x: f - 0.5, y: ELEV * rampEase(f) - 0.07 - h / 2 }); }
    return p.merge();
  })();
  // ---------------------------------------------------------------- overhead wires
  // A contact wire over each lane, just where the pantographs reach. Street track hangs it from
  // span wires between two poles at the kerbs; railway gets proper catenary, a messenger wire
  // above with droppers, on steel portals. Both hang the contact wire at the same height, so it
  // runs straight on where railway meets street track. Wire pieces have the wire at y = 0 (placed at WIRE_Y, or CAT_Y, over
  // the rails) so they can tilt up a ramp; poles stand on y = 0.
  const WIRE_Y = 0.66, CAT_Y = WIRE_Y, WIRE = "#2a2e32", POLE = "#5b646b", MSG = 0.07;
  const wire = (p, len, x, z, ry = 0, y = 0) => p.add(new THREE.BoxGeometry(len, 0.007, 0.007), WIRE, { x, y, z, ry });
  function wireArc(p, cat) {
    const n = 8, cx = -0.5, cz = 0.5;
    for (const rad of [0.5 - LANE, 0.5 + LANE]) for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = a0 + Math.PI / 2 / n, am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am)), len = 2 * rad * Math.sin((a1 - a0) / 2) + 0.004;
      const x = cx + rad * Math.cos(am), z = cz + rad * Math.sin(am);
      wire(p, len, x, z, ry);
      if (cat) { wire(p, len, x, z, ry, MSG); if (k % 3 === 1) p.add(new THREE.BoxGeometry(0.004, MSG, 0.004), WIRE, { x, y: MSG / 2, z }); }
    }
  }
  GEO.wireHalf = (() => { const p = parts(); for (const z of [-LANE, LANE]) wire(p, 0.5, 0.25, z); return p.merge(); })();
  GEO.catSeg = (() => {
    const p = parts();
    for (const z of [-LANE, LANE]) { wire(p, RAMP_SEG, RAMP_SEG / 2, z); wire(p, RAMP_SEG, RAMP_SEG / 2, z, 0, MSG); }
    return p.merge();
  })();
  GEO.catHalf = (() => {
    const p = parts();
    for (const z of [-LANE, LANE]) {
      wire(p, 0.5, 0.25, z); wire(p, 0.5, 0.25, z, 0, MSG);
      for (const x of [0.12, 0.37]) p.add(new THREE.BoxGeometry(0.004, MSG, 0.004), WIRE, { x, y: MSG / 2, z });
    }
    return p.merge();
  })();
  // where catenary gives way to plain street wire: the messenger comes down to meet the contact wire
  GEO.catEnd = (() => {
    const p = parts(), run = 0.32;
    for (const z of [-LANE, LANE]) {
      wire(p, 0.5, 0.25, z);
      p.add(new THREE.BoxGeometry(Math.hypot(run, MSG), 0.007, 0.007), WIRE, { x: run / 2, y: MSG / 2, z, rz: -Math.atan2(MSG, run) });
      p.add(new THREE.BoxGeometry(0.004, MSG * (1 - 0.12 / run), 0.004), WIRE, { x: 0.12, y: MSG * (1 - 0.12 / run) / 2, z });
      p.add(new THREE.BoxGeometry(0.02, 0.012, 0.012), "#3a3f44", { x: run, y: 0.004, z }); // the clamp where they join
    }
    return p.merge();
  })();
  GEO.wireArc = (() => { const p = parts(); wireArc(p, false); return p.merge(); })();
  GEO.catArc = (() => { const p = parts(); wireArc(p, true); return p.merge(); })();
  // street: a span wire across, with a little ear holding each contact wire. Each half (local +X
  // towards its kerb) ends at a pole, or, where a house stands at the pavement, at a rosette on
  // its facade, the way the wires hang in the old streets
  const spanHalf = (wall) => {
    const p = parts(), top = WIRE_Y + 0.13, end = wall ? 0.5 : 0.47;
    if (wall) {
      p.add(new THREE.BoxGeometry(0.012, 0.05, 0.05), "#3a3f44", { x: 0.5, y: WIRE_Y + 0.05 }); // the rosette
      p.add(new THREE.BoxGeometry(0.03, 0.012, 0.012), "#3a3f44", { x: 0.485, y: WIRE_Y + 0.05 });
    } else {
      p.add(new THREE.CylinderGeometry(0.014, 0.02, top, 6), POLE, { x: end, y: top / 2 });
      p.add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 6), POLE, { x: end, y: top + 0.01 }); // the cap
    }
    p.add(new THREE.BoxGeometry(end, 0.005, 0.005), WIRE, { x: end / 2, y: WIRE_Y + 0.05 });
    p.add(new THREE.BoxGeometry(0.01, 0.05, 0.018), "#3a3f44", { x: LANE, y: WIRE_Y + 0.025 });
    return p.merge();
  };
  GEO.spanPole = spanHalf(false);
  GEO.spanWall = spanHalf(true);
  // where the street crosses another, the poles stand back on the corners of the pavement (or the
  // wire runs to the corner of a house), and the span comes in on the diagonal: local corner (+X, +Z)
  const DIAG = 0.472;
  const diagHalf = (wall) => {
    const p = parts(), top = WIRE_Y + 0.13, end = wall ? 0.5 : DIAG, wy = WIRE_Y + 0.05;
    if (wall) p.add(new THREE.BoxGeometry(0.04, 0.05, 0.04), "#3a3f44", { x: 0.49, y: wy, z: 0.49, ry: Math.PI / 4 }); // the rosette on the corner
    else {
      p.add(new THREE.CylinderGeometry(0.014, 0.02, top, 6), POLE, { x: end, y: top / 2, z: end });
      p.add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 6), POLE, { x: end, y: top + 0.01, z: end });
    }
    p.add(new THREE.BoxGeometry(end * Math.SQRT2, 0.005, 0.005), WIRE, { x: end / 2, y: wy, z: end / 2, ry: -Math.PI / 4 });
    p.add(new THREE.BoxGeometry(0.018, 0.05, 0.018), "#3a3f44", { x: LANE, y: WIRE_Y + 0.025, z: LANE, ry: Math.PI / 4 });
    return p.merge();
  };
  GEO.diagPole = diagHalf(false);
  GEO.diagWall = diagHalf(true);
  // railway: two lattice-ish masts and a beam across, droppers to the messenger wires
  const portal = (half) => {
    const p = parts(), top = CAT_Y + MSG + 0.06;
    for (const z of [-half, half]) {
      p.add(new THREE.BoxGeometry(0.035, top, 0.035), POLE, { y: top / 2, z });
      p.add(new THREE.BoxGeometry(0.06, 0.03, 0.06), "#8d877e", { y: 0.015, z }); // foundation
    }
    p.add(new THREE.BoxGeometry(0.03, 0.035, half * 2 + 0.04), POLE, { y: top });
    for (const z of [-LANE, LANE]) {
      p.add(new THREE.BoxGeometry(0.006, 0.05, 0.006), WIRE, { y: top - 0.04, z });
      p.add(new THREE.CylinderGeometry(0.01, 0.01, 0.03, 5), "#c9b48a", { y: CAT_Y + MSG + 0.02, z }); // insulator
    }
    return p.merge();
  };
  GEO.portalLow = portal(0.45);
  GEO.portalHigh = portal(0.33); // on a viaduct deck, inside the railings
  // on a bend: one pole on the outside corner, pulling both wires out round the curve
  const cornerPole = (wy, cat) => {
    const p = parts(), top = wy + 0.13 + (cat ? MSG : 0), px = 0.44, pz = -0.44, ix = -0.5 + 0.7071 * (0.5 - LANE), iz = 0.5 - 0.7071 * (0.5 - LANE);
    p.add(new THREE.CylinderGeometry(0.014, 0.02, top, 6), POLE, { x: px, y: top / 2, z: pz });
    p.add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 6), POLE, { x: px, y: top + 0.01, z: pz });
    const len = Math.hypot(ix - px, iz - pz);
    p.add(new THREE.BoxGeometry(len, 0.005, 0.005), WIRE, { x: (px + ix) / 2, y: wy + 0.02, z: (pz + iz) / 2, ry: Math.atan2(-(iz - pz), ix - px) });
    return p.merge();
  };
  GEO.cornerPole = cornerPole(WIRE_Y, false);
  GEO.cornerMast = cornerPole(CAT_Y, true);
  // a bend with a house on its outside corner: the pull-off wire runs to a rosette on the corner of its facade
  GEO.cornerWall = (() => {
    const p = parts(), px = 0.5, pz = -0.5, ix = -0.5 + 0.7071 * (0.5 - LANE), iz = 0.5 - 0.7071 * (0.5 - LANE), wy = WIRE_Y + 0.02;
    const len = Math.hypot(ix - px, iz - pz);
    p.add(new THREE.BoxGeometry(len, 0.005, 0.005), WIRE, { x: (px + ix) / 2, y: wy, z: (pz + iz) / 2, ry: Math.atan2(-(iz - pz), ix - px) });
    p.add(new THREE.BoxGeometry(0.04, 0.05, 0.04), "#3a3f44", { x: px - 0.01, y: wy, z: pz + 0.01, ry: Math.PI / 4 });
    return p.merge();
  })();
  const WIRE_KEYS = new Set(["wireHalf", "catHalf", "catEnd", "wireArc", "catArc"]);
  let wiresOn = true;
  const wireMeshes = [];

  GEO.highDeck = colored(new THREE.BoxGeometry(1.0, 0.12, 0.74).translate(0, -0.06, 0), "#cfc9bd");
  GEO.highDeckSquare = colored(new THREE.BoxGeometry(1.0, 0.12, 1.0).translate(0, -0.06, 0), "#cfc9bd");

  // ---------------------------------------------------------------- level crossings
  // Where railway crosses a street: a boom on each side of the rails, red and white, with red lamps.
  // They swing down while a train or tram is near, and cars wait at them.
  const boomPostGeo = (() => {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.018, 0.022, 0.3, 6), "#e9e6df", { y: 0.15 });
    p.add(new THREE.BoxGeometry(0.06, 0.05, 0.05), "#2a2f33", { y: 0.26 });
    // the St Andrew's cross on top
    p.add(new THREE.BoxGeometry(0.16, 0.025, 0.006), "#e9e6df", { y: 0.33, rz: Math.PI / 4 });
    p.add(new THREE.BoxGeometry(0.16, 0.025, 0.006), "#e9e6df", { y: 0.33, rz: -Math.PI / 4 });
    return p.merge();
  })();
  const boomArmGeo = (() => {
    const p = parts();
    for (let k = 0; k < 6; k++) p.add(new THREE.BoxGeometry(0.075, 0.022, 0.022), k % 2 ? "#e9e6df" : "#d23b33", { x: 0.04 + k * 0.075 });
    return p.merge();
  })();
  // and while they're down, people on foot and on bikes wait on the sidewalk either side
  const waitGeos = ["#3a5f7a", "#b2463a", "#5d6b3a", "#c9a23a"].map((coat, k) => {
    const p = parts();
    if (k === 3) { // a cyclist, astride the bike
      for (const x of [-0.04, 0.04]) p.add(new THREE.TorusGeometry(0.022, 0.004, 4, 10), "#1d2329", { x, y: 0.024 });
      p.add(new THREE.BoxGeometry(0.08, 0.006, 0.006), "#2f6fd1", { y: 0.03 });
      p.add(new THREE.CapsuleGeometry(0.015, 0.03, 1, 6), coat, { y: 0.07 });
      p.add(new THREE.SphereGeometry(0.013, 6, 5), "#f1c9a5", { y: 0.106 });
    } else {
      p.add(new THREE.CapsuleGeometry(0.016, 0.03, 1, 6), coat, { y: 0.032 });
      p.add(new THREE.SphereGeometry(0.014, 6, 5), "#f1c9a5", { y: 0.072 });
    }
    return p.merge();
  });
  const boomLampMat = new THREE.MeshBasicMaterial({ color: "#ff3b2f" });
  const boomLampGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
  let booms = [];
  const boomsDown = new Set();
  function buildBooms(group) {
    booms = [];
    for (let i = 0; i < W * H; i++) {
      if (!isLevelCrossing(ctx.st, i)) continue;
      const tx = i % W, ty = (i / W) | 0, [wx, wz] = toWorld(tx, ty);
      const ns = (bitsAt(ctx.st, i, 0) & (N | S)) !== 0; // rails run north–south, the street east–west
      const g = new THREE.Group();
      g.position.set(wx, LAND_TOP, wz);
      g.rotation.y = ns ? 0 : Math.PI / 2;
      const arms = [], lamps = [];
      // one on each side of the rails, each closing its own half of the street
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(boomPostGeo, ctx.vcMat);
        post.position.set(side * 0.4, 0, side * 0.44);
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.4, 0.26, side * 0.44);
        pivot.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; // the arm reaches across the carriageway
        const arm = new THREE.Mesh(boomArmGeo, ctx.vcMat);
        pivot.add(arm);
        const lamp = new THREE.Mesh(boomLampGeo, boomLampMat);
        lamp.position.set(side * 0.4, 0.22, side * 0.44 - side * 0.03);
        lamp.visible = false;
        g.add(post, pivot, lamp);
        arms.push(pivot);
        lamps.push(lamp);
      }
      const waiting = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        if (hash(i, 90 + sx + sz * 3) < 0.35) continue;
        const k = Math.floor(hash(i, 95 + sx + sz * 3) * waitGeos.length);
        const m = new THREE.Mesh(waitGeos[k], ctx.vcMat);
        m.position.set(sx * (k === 3 ? 0.66 : 0.6), CURB, sz * (k === 3 ? 0.38 : 0.455));
        m.rotation.y = k === 3 ? 0 : sx > 0 ? Math.PI : 0;
        m.visible = false; m.castShadow = true;
        g.add(m);
        waiting.push(m);
      }
      group.add(g);
      booms.push({ i, arms, lamps, waiting, a: 0 });
    }
  }
  /** Swing the booms: down (and the lamps blinking) while a vehicle is near. Cars read boomsDown. */
  function updateBooms(t, dt) {
    if (!booms.length || !ctx.st) { boomsDown.clear(); return; }
    const busy = crossingsBusy(ctx.st);
    boomsDown.clear();
    const blink = Math.floor(t * 2.4) % 2 === 0;
    for (const b of booms) {
      const want = busy.has(b.i) ? 1 : 0;
      b.a += Math.max(-dt * 1.2, Math.min(dt * 1.6, want - b.a));
      if (want || b.a > 0.05) boomsDown.add(b.i);
      for (const p of b.arms) p.rotation.z = (1 - b.a) * (Math.PI / 2) * 0.95; // upright when open, flat across when shut
      for (const m of b.waiting) m.visible = b.a > 0.6;
      for (const [k, l] of b.lamps.entries()) l.visible = want > 0 && (k % 2 === 0 ? blink : !blink);
    }
  }

  function buildTrack() {
    if (trackGroup) ctx.world.remove(trackGroup);
    trackGroup = new THREE.Group();
    wireMeshes.length = 0;
    buildBooms(trackGroup);
    const lists = {};
    // o: { ry, sy, sx, pitch }
    const add = (key, x, y, z, ry = 0, o = {}) => (lists[key] ??= []).push([x, y, z, ry, o.sy ?? 1, o.sx ?? 1, o.pitch ?? 0]);
    // a ramp's track (and wires), an eighth of a tile at a time along the S-curve: from the street
    // edge (f 0) to the edge where it meets the tunnel or the viaduct (f 1), rising (or dropping) h
    const layRamp = (to, wx, y, wz, h, wires) => {
      const [ux, uz] = STEP[to];
      for (let k = 0; k < 1 / RAMP_SEG; k++) {
        const f0 = k * RAMP_SEG, h0 = h * rampEase(f0), h1 = h * rampEase(f0 + RAMP_SEG);
        const sx = Math.hypot(RAMP_SEG, h1 - h0) / RAMP_SEG, pitch = Math.atan2(h1 - h0, RAMP_SEG);
        const x = wx + ux * (f0 - 0.5), z = wz + uz * (f0 - 0.5);
        add("ballastSeg", x, y + h0, z, ROT[to], { pitch, sx });
        if (wires) add("catSeg", x, y + h0 + CAT_Y, z, ROT[to], { pitch, sx });
      }
    };
    const OPP = { N: "S", S: "N", E: "W", W: "E" };
    const STEP = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
    /** Is the neighbour towards d street track (on the ground, in a street)? */
    const streetTrackNext = (tx, ty, d) => {
      const nx = tx + STEP[d][0], ny = ty + STEP[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) return false;
      const j = ny * W + nx, t = ctx.st.track[j];
      return !!(t & HAS) && !(t & TUNNEL) && !isWater(ctx.st, j) && ctx.st.zone[j] === ZONE.STREET && !ctx.ramps.has(j) && !ctx.rampsUp.has(j);
    };
    // overhead wires over one tile, following the rails; poles on every other straight tile and on bends
    const POLE_KEYS = new Set(["spanPole", "spanWall", "diagPole", "diagWall", "portalLow", "portalHigh", "cornerPole", "cornerMast", "cornerWall"]);
    /** Which ends of a bend (pair[0] = "A", pair[1] = "B") run into street track. */
    const edgeOf = (tx, ty, pair) => (streetTrackNext(tx, ty, pair[0]) ? "A" : "") + (streetTrackNext(tx, ty, pair[1]) ? "B" : "");
    const facadeNext = (tx, ty, d) => {
      const nx = tx + STEP[d][0], ny = ty + STEP[d][1];
      const f = nx >= 0 && ny >= 0 && nx < W && ny < H ? ctx.facadeAt?.(ny * W + nx, OPP[d]) : null;
      return f && f.top > WIRE_Y + 0.1 ? f : null;
    };
    // the street's corners: is the tile at (tx+dx, ty+dy) street, so there's no pavement corner to stand on?
    const streetAt = (x, y) => x < 0 || y < 0 || x >= W || y >= H || ctx.st.zone[y * W + x] === ZONE.STREET;
    const DIAG_RY = (dx, dy) => (dx > 0 ? (dy > 0 ? 0 : Math.PI / 2) : dy > 0 ? -Math.PI / 2 : Math.PI);
    /** A house standing right at the pavement on the corner (dx, dy): the wire can go to its wall. */
    const cornerHouse = (tx, ty, dx, dy) => {
      const j = (ty + dy) * W + tx + dx;
      const a = ctx.facadeAt?.(j, dx > 0 ? "W" : "E"), b = ctx.facadeAt?.(j, dy > 0 ? "N" : "S");
      return a && b && a.reach > 0.44 && b.reach > 0.44 && a.top > WIRE_Y + 0.1 && b.top > WIRE_Y + 0.1;
    };
    /** A span from each of these corners to the middle, if every one has pavement to stand on. */
    const diagonals = (tx, ty, wx, wz, y, corners) => {
      if (corners.some(([dx, dy]) => streetAt(tx + dx, ty + dy))) return false;
      for (const [dx, dy] of corners) add(cornerHouse(tx, ty, dx, dy) ? "diagWall" : "diagPole", wx, y, wz, DIAG_RY(dx, dy));
      return true;
    };
    const hang = (tx, ty, wx, wz, y, dirs, cat, poleKey, quiet, ground = false) => {
      const has = (d) => dirs.includes(d), half = cat ? "catHalf" : "wireHalf", arc = cat ? "catArc" : "wireArc", wy = y + (cat ? CAT_Y : WIRE_Y);
      const straightNS = has("N") && has("S"), straightEW = has("E") && has("W");
      if (dirs.length === 2 && !straightNS && !straightEW) {
        const c = CORNERS.find(([pair]) => has(pair[0]) && has(pair[1]));
        // a bend running into street track carries only the contact wire, like the street
        add(cat && ground && c[0].some((d) => streetTrackNext(tx, ty, d)) ? "wireArc" : arc, wx, wy, wz, c[1]);
        const outside = ["N", "E", "S", "W"].filter((d) => !has(d));
        const odx = Math.sign(Math.round(Math.cos(c[1]) - Math.sin(c[1]))), ody = Math.sign(Math.round(-Math.sin(c[1]) - Math.cos(c[1])));
        if (!quiet && !(poleKey === "span" && streetAt(tx + odx, ty + ody))) add(cat ? "cornerMast" : outside.some((d) => facadeNext(tx, ty, d)) ? "cornerWall" : "cornerPole", wx, y, wz, c[1]);
        return;
      }
      if (dirs.length === 3) {
        const st = (d) => cat && ground && streetTrackNext(tx, ty, d);
        for (const d of straightNS ? ["N", "S"] : ["E", "W"]) add(st(d) ? "catEnd" : half, wx, wy, wz, ROT[d]);
        for (const [pair, ry] of CORNERS) if (has(pair[0]) && has(pair[1])) add(pair.some(st) ? "wireArc" : arc, wx, wy, wz, ry);
        // a pole on the side the branch doesn't go, its span holding the wires over the junction
        if (!quiet) {
          const free = ["N", "E", "S", "W"].find((d) => !has(d));
          if (cat) add(poleKey, wx, y, wz, straightNS ? Math.PI / 2 : 0);
          else if (poleKey === "span" && streetAt(tx + STEP[free][0], ty + STEP[free][1])) {
            // the street carries on that way: from the two corners on that side instead, never out in the road
            const [fx, fy] = STEP[free];
            diagonals(tx, ty, wx, wz, y, fx ? [[fx, -1], [fx, 1]] : [[-1, fy], [1, fy]]);
          } else { const f = facadeNext(tx, ty, free); if (f) add("spanWall", wx, y, wz, ROT[free], { sx: (1 - f.reach) / 0.5 }); else add("spanPole", wx, y, wz, ROT[free]); }
        }
        return;
      }
      if (dirs.length === 4) {
        for (const d of dirs) add(half, wx, wy, wz, ROT[d]);
        if (quiet) return;
        if (cat) { add("cornerMast", wx, y, wz, CORNERS[0][1]); return; }
        // a pull-off from a corner that has pavement (or a house) on it
        for (const [, ry] of CORNERS) {
          const dx = Math.sign(Math.round(Math.cos(ry) - Math.sin(ry))), dy = Math.sign(Math.round(-Math.sin(ry) - Math.cos(ry)));
          if (poleKey === "span" && streetAt(tx + dx, ty + dy)) continue;
          add(poleKey === "span" && cornerHouse(tx, ty, dx, dy) ? "cornerWall" : "cornerPole", wx, y, wz, ry);
          break;
        }
        return;
      }
      // railway running into street track: the messenger wire ends at a mast here, and only the
      // contact wire carries on over the street
      const meets = cat && ground && dirs.some((d) => streetTrackNext(tx, ty, d));
      for (const d of dirs) add(meets && streetTrackNext(tx, ty, d) ? "catEnd" : half, wx, wy, wz, ROT[d]);
      if (dirs.length !== 2 || quiet) return;
      // a street crossing ours: poles on two opposite corners, the span on the diagonal, nothing in the road
      const across = poleKey === "span" && (straightNS ? ["E", "W"] : ["N", "S"]).some((d) => streetAt(tx + STEP[d][0], ty + STEP[d][1]));
      if (across) { diagonals(tx, ty, wx, wz, y, [[1, -1], [-1, 1]]) || diagonals(tx, ty, wx, wz, y, [[-1, -1], [1, 1]]); return; }
      if ((tx + ty) % 2 && !meets) return;
      if (poleKey !== "span") { add(poleKey, wx, y, wz, straightNS ? Math.PI / 2 : 0); return; }
      // street: each side to a facade if a tall enough house stands at the pavement, else a pole
      for (const side of straightNS ? ["E", "W"] : ["N", "S"]) {
        const f = facadeNext(tx, ty, side);
        if (f) add("spanWall", wx, y, wz, ROT[side], { sx: (1 - f.reach) / 0.5 });
        else add("spanPole", wx, y, wz, ROT[side]);
      }
    };
    for (let i = 0; i < W * H; i++) {
      const t = ctx.st.track[i];
      if (!(t & HAS)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const [wx, wz] = toWorld(tx, ty);
      const dirs = ["N", "E", "S", "W"].filter((d) => t & BIT[d]);
      if (t & TUNNEL) {
        const yy = isWater(ctx.st, i) ? WATER_Y + 0.04 : LAND_TOP + 0.002;
        for (const d of dirs) add("dash", wx, yy, wz, ROT[d]);
        // a bridge running straight into a tunnel: the mouth sits in a granite knoll
        for (const d of dirs) {
          const r = linkOf(ctx.st, i, 1, BIT[d]);
          if (r && r.level === 0 && !ctx.ramps.has(r.n)) add("portal", wx, LAND_TOP, wz, ROT[d] + Math.PI);
        }
        continue;
      }
      // a tunnel under this street track: the same, below it
      const below = bitsAt(ctx.st, i, 1);
      if (below & HAS) for (const d of ["N", "E", "S", "W"]) {
        if (!(below & BIT[d])) continue;
        const r = linkOf(ctx.st, i, 1, BIT[d]);
        if (r && r.level === 0 && !ctx.ramps.has(r.n)) add("portal", wx, LAND_TOP, wz, ROT[d] + Math.PI);
      }
      const wet = isWater(ctx.st, i);
      const street = !wet && ctx.st.zone[i] === ZONE.STREET;
      const k = street ? "street" : ctx.st.fast?.[i] ? "fast" : "ballast";
      const y = LAND_TOP;
      const has = (d) => dirs.includes(d);
      const station = stationAt(ctx.st, tx, ty);
      const straightNS = has("N") && has("S"), straightEW = has("E") && has("W");
      if (ctx.rampsUp.has(i)) {
        // straight ramp up onto the viaduct
        const to = Object.keys(BIT).find((d) => BIT[d] === ctx.rampsUp.get(i));
        add(wet ? "rampUpDeck" : "rampUp", wx, y, wz, ROT[to]);
        layRamp(to, wx, y, wz, ELEV, true);
        continue;
      }
      if (ctx.ramps.has(i)) {
        // straight ramp down to the tunnel mouth
        const to = Object.keys(BIT).find((d) => BIT[d] === ctx.ramps.get(i));
        add("trough", wx, y, wz, ROT[to]);
        layRamp(to, wx, y, wz, -DROP, false);
        continue;
      }
      if (dirs.length === 2 && !straightNS && !straightEW) {
        const c = CORNERS.find(([pair]) => has(pair[0]) && has(pair[1]));
        add(k + "Arc" + (k === "ballast" ? edgeOf(tx, ty, c[0]) : ""), wx, y, wz, c[1]);
      } else if (dirs.length === 3) {
        // T junction: the through route straight, the branch curving off both ways
        const through = straightNS ? ["N", "S"] : ["E", "W"];
        for (const d of through) add(!street && streetTrackNext(tx, ty, d) ? "ballastEdge" : k + "Half", wx, y, wz, ROT[d]);
        for (const [pair, ry] of CORNERS) if (has(pair[0]) && has(pair[1])) add(k + "Arc" + (k === "ballast" ? edgeOf(tx, ty, pair) : ""), wx, y, wz, ry);
      } else {
        for (const d of dirs) add(!street && streetTrackNext(tx, ty, d) ? "ballastEdge" : k + "Half", wx, y, wz, ROT[d]);
        if (dirs.length === 1 && tx > 0 && ty > 0 && tx < W - 1 && ty < H - 1) add("buffer", wx, y, wz, ROT[dirs[0]]); // none at the map edge: the track runs on beyond it
      }
      // no wire under a viaduct: the deck is in the way
      if (!(bitsAt(ctx.st, i, 2) & HAS)) hang(tx, ty, wx, wz, y, dirs, !street, street ? "span" : wet ? "portalHigh" : "portalLow", !!station || isLevelCrossing(ctx.st, i), true);
      if (wet) {
        const horiz = straightEW && !has("N") && !has("S");
        const vert = straightNS && !has("E") && !has("W");
        const slim = (horiz || vert) && !station;
        add(slim ? "deck" : "deckSquare", wx, y, wz, vert ? Math.PI / 2 : 0);
        for (const off of [-0.3, 0.3]) {
          const px = vert ? wx : wx + off, pz = vert ? wz + off : wz;
          add("pillar", px, -0.9, pz, 0, { sy: y - 0.1 + 0.9 });
        }
        if (slim) add("railing", wx, y, wz, vert ? Math.PI / 2 : 0);
      }
    }
    // the viaduct level: the same rails up on a deck, on pillars. Over a street the pillars stand at
    // its edges so the trams and cars pass underneath; elsewhere, like a bridge, along the middle
    for (let i = 0; i < W * H; i++) {
      const t = bitsAt(ctx.st, i, 2);
      if (!(t & HAS)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const [wx, wz] = toWorld(tx, ty);
      const dirs = ["N", "E", "S", "W"].filter((d) => t & BIT[d]);
      const has = (d) => dirs.includes(d);
      const y = LAND_TOP + ELEV;
      const straightNS = has("N") && has("S"), straightEW = has("E") && has("W");
      if (dirs.length === 2 && !straightNS && !straightEW) {
        const c = CORNERS.find(([pair]) => has(pair[0]) && has(pair[1]));
        add("ballastArc", wx, y, wz, c[1]);
      } else if (dirs.length === 3) {
        const through = straightNS ? ["N", "S"] : ["E", "W"];
        for (const d of through) add("ballastHalf", wx, y, wz, ROT[d]);
        for (const [pair, ry] of CORNERS) if (has(pair[0]) && has(pair[1])) add("ballastArc", wx, y, wz, ry);
      } else {
        for (const d of dirs) add("ballastHalf", wx, y, wz, ROT[d]);
        if (dirs.length === 1 && tx > 0 && ty > 0 && tx < W - 1 && ty < H - 1) add("buffer", wx, y, wz, ROT[dirs[0]]); // none at the map edge: the track runs on beyond it
      }
      const vert = straightNS && !has("E") && !has("W"), horiz = straightEW && !has("N") && !has("S");
      const slim = (vert || horiz) && !stationAt(ctx.st, tx, ty, 2);
      add(slim ? "highDeck" : "highDeckSquare", wx, y, wz, vert ? Math.PI / 2 : 0);
      hang(tx, ty, wx, wz, y, dirs, true, "portalHigh", !!stationAt(ctx.st, tx, ty, 2));
      if (slim) add("railing", wx, y, wz, vert ? Math.PI / 2 : 0);
      const wet = isWater(ctx.st, i);
      const base = wet ? -0.9 : LAND_TOP;
      const street = !wet && (ctx.st.zone[i] === ZONE.STREET || (ctx.st.track[i] & HAS));
      const offs = street ? [[vert ? 0.44 : 0, vert ? 0 : 0.44], [vert ? -0.44 : 0, vert ? 0 : -0.44]] : [[vert ? 0 : 0.3, vert ? 0.3 : 0], [vert ? 0 : -0.3, vert ? -0.3 : 0]];
      for (const [ox, oz] of offs) add("pillar", wx + ox, base, wz + oz, 0, { sy: y - 0.12 - base });
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YZX"), sc = new THREE.Vector3();
    for (const [key, list] of Object.entries(lists)) {
      const mat = key === "dash" ? dashMat : ctx.vcMat;
      const mesh = new THREE.InstancedMesh(GEO[key], mat, list.length);
      mesh.name = `track:${key}`;
      list.forEach(([x, y, z, ry, sy, sx, pitch], k) => {
        q.setFromEuler(e.set(0, ry, pitch, "YZX"));
        m.compose(new THREE.Vector3(x, y, z), q, sc.set(sx, sy, 1));
        mesh.setMatrixAt(k, m);
      });
      mesh.castShadow = key !== "dash" && !WIRE_KEYS.has(key);
      mesh.receiveShadow = !WIRE_KEYS.has(key);
      if (WIRE_KEYS.has(key) || POLE_KEYS.has(key)) { mesh.visible = wiresOn; wireMeshes.push(mesh); }
      trackGroup.add(mesh);
    }
    ctx.world.add(trackGroup);
  }

  /** Show or hide the overhead wires and their poles (a setting). */
  function setWires(v) { wiresOn = !!v; for (const m of wireMeshes) m.visible = wiresOn; }

  return {
    BIT,
    buildTrack,
    setWires,
    updateBooms,
    boomsDown,
  };
}
