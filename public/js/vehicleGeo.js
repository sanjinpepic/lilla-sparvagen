// Vehicle geometry: tram, bus, train and boat bodies built from each model's shape.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { noseProfile, noseReach, colorOf } from "./fleet.js";
import { parts, colored } from "./geo.js";

const sectionCache = new Map();
const ends = (cab) => (cab === 2 ? [1, -1] : cab ? [cab] : []);
const DARK = "#2a2f33", STEEL = "#3b4248", CHROME = "#c9ced2", RUBBER = "#151719", TAIL = "#c4262c";
const tint = (hex, toward, k) => "#" + new THREE.Color(hex).lerp(new THREE.Color(toward), k).getHexString();
const shade = (hex, k) => tint(hex, "#000000", 1 - k);
const wheelGeo = (r, t, seg = 14) => new THREE.CylinderGeometry(r, r, t, seg).rotateX(Math.PI / 2);
const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

function headlight(p, x, y, z, r = 0.017) {
  p.add(new THREE.SphereGeometry(r, 10, 8), "#fff4c2", { x, y, z });
}
// ---- the body's cross-section: straight sides, a small radius at the bottom and soft
// rounded shoulders up to the roof. Bodies, noses and gangways all follow it, so they meet.
const SHOULDER = { vintage: [0.1, 0.08], rounded: [0.36, 0.22], equipment: [0.27, 0.15], flat: [0.2, 0.11], clerestory: [0.1, 0.08] };
// how much a nose narrows towards its tip, seen from above (0 = not at all)
const TAPER = { bonnet: 0.45, pointed: 0.42, wedge: 0.46, bullet: 0.4, round: 0.34, pcc: 0.36, slope: 0.2, flat: 0.2, loco: 0.16, vintage: 0.1 };
function bodyForm(S, inset = 0) {
  const f = S.floor + inset, h = S.height - 2 * inset, top = f + h, wd = S.wd - 2 * inset;
  const [kz, ky] = SHOULDER[S.nose === "vintage" ? "vintage" : S.roof] ?? SHOULDER.equipment;
  const rz = wd * kz, ry = Math.min(h * ky, 0.09), rb = Math.min(0.016, h * 0.06);
  const hw = (y) => {
    if (y <= f) return wd / 2 - rb;
    if (y < f + rb) { const d = f + rb - y; return wd / 2 - rb + Math.sqrt(Math.max(0, rb * rb - d * d)); }
    if (y <= top - ry) return wd / 2;
    if (y >= top) return wd / 2 - rz;
    const t = (y - (top - ry)) / ry;
    return wd / 2 - rz + rz * Math.sqrt(Math.max(0, 1 - t * t));
  };
  return { f, h, top, wd, rz, ry, rb, hw };
}
/** The cross-section as a closed outline, with extra corners at the given heights (so paint lines are crisp). */
function crossShape(B, cuts = []) {
  const ys = new Set([B.f, B.top]);
  for (let i = 1; i <= 3; i++) ys.add(B.f + B.rb * (1 - Math.cos((i / 3) * (Math.PI / 2))));
  for (let i = 0; i < 8; i++) ys.add(B.top - B.ry + B.ry * Math.sin((i / 8) * (Math.PI / 2)));
  for (const y of cuts) if (y > B.f + 0.002 && y < B.top - 0.002) ys.add(y);
  const sorted = [...ys].sort((a, b) => a - b);
  const pts = [...sorted.map((y) => new THREE.Vector2(B.hw(y), y)), ...sorted.reverse().map((y) => new THREE.Vector2(-B.hw(y), y))];
  return new THREE.Shape(pts);
}
/** Give each triangle one colour, picked from its centre height, distance from the middle and position along. */
function paintFaces(geo, pick) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position, arr = new Float32Array(pos.count * 3), cc = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, z = Math.abs(pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
    cc.set(pick(y, z, (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, Math.min(...ys), Math.max(...ys)));
    for (let k = 0; k < 3; k++) { arr[(i + k) * 3] = cc.r; arr[(i + k) * 3 + 1] = cc.g; arr[(i + k) * 3 + 2] = cc.b; }
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  for (const a of ["uv", "uv1"]) if (g.attributes[a]) g.deleteAttribute(a);
  return g;
}
/**
 * Cut every triangle along the given heights. Afterwards no triangle crosses a paint line,
 * so colouring each one by its centre gives clean, straight edges.
 */
function sliceAtY(geo, ys) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const P = g.attributes.position, N = g.attributes.normal;
  const cuts = [...new Set(ys)].sort((a, b) => a - b);
  const pos = [], nor = [];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const clip = (poly, c, below) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length];
      const ina = below ? A.p[1] <= c : A.p[1] >= c, inb = below ? B.p[1] <= c : B.p[1] >= c;
      if (ina) out.push(A);
      if (ina !== inb) { const t = (c - A.p[1]) / (B.p[1] - A.p[1]); out.push({ p: mix(A.p, B.p, t), n: mix(A.n, B.n, t) }); }
    }
    return out;
  };
  for (let i = 0; i < P.count; i += 3) {
    let polys = [[0, 1, 2].map((k) => ({ p: [P.getX(i + k), P.getY(i + k), P.getZ(i + k)], n: N ? [N.getX(i + k), N.getY(i + k), N.getZ(i + k)] : [0, 1, 0] }))];
    for (const c of cuts) {
      const next = [];
      for (const poly of polys) {
        let lo = Infinity, hi = -Infinity;
        for (const v of poly) { lo = Math.min(lo, v.p[1]); hi = Math.max(hi, v.p[1]); }
        if (hi <= c + 1e-6 || lo >= c - 1e-6) { next.push(poly); continue; }
        const a = clip(poly, c, true), b = clip(poly, c, false);
        if (a.length >= 3) next.push(a);
        if (b.length >= 3) next.push(b);
      }
      polys = next;
    }
    for (const poly of polys) for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) { pos.push(...v.p); nor.push(...v.n); }
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  r.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return r;
}
/** A length of body along x, centred, with softly rounded ends. */
function bodyGeo(S, len, cuts, pick, scale = 1) {
  const bs = 0.008;
  const B = bodyForm(S, bs);
  const g = new THREE.ExtrudeGeometry(crossShape(B, cuts), { depth: Math.max(0.01, len - 2 * bs), bevelEnabled: true, bevelThickness: bs, bevelSize: bs, bevelSegments: 2 });
  g.translate(0, 0, -Math.max(0.01, len - 2 * bs) / 2);
  g.rotateY(Math.PI / 2);
  if (scale !== 1) { const cy = S.floor + S.height / 2; g.translate(0, -cy, 0); g.scale(1, scale, scale); g.translate(0, cy, 0); }
  return paintFaces(cuts.length ? sliceAtY(g, cuts) : g, pick);
}
/**
 * Extrude a nose outline across the body and point it out of the end `e` (+1 / -1). Its
 * width follows the body's rounded cross-section and narrows towards the tip.
 */
function noseGeo(profile, S, pick, e, len, cuts = [], zcuts = []) {
  const B = bodyForm(S), n = S.noseLen, T = TAPER[S.nose] ?? 0.2;
  // extra corners in the outline where the paint changes (windscreen edges), so they come out crisp
  const pts = [];
  for (let i = 0; i < profile.length; i++) {
    pts.push(profile[i]);
    const [u0, y0] = profile[i], [u1, y1] = profile[i + 1] ?? profile[i];
    const mids = cuts.filter((y) => (y - y0) * (y - y1) < 0).sort((a, b) => (y1 > y0 ? a - b : b - a));
    for (const y of mids) pts.push([u0 + ((u1 - u0) * (y - y0)) / (y1 - y0), y]);
  }
  const shape = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u, y)));
  const bt = 0.012, depth = S.wd * 0.9;
  const N = 30;
  const g = new THREE.ExtrudeGeometry(shape, { depth, steps: N, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.012, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  // slide the nearest row of vertices across the width onto each side edge of the paint
  // (windscreen, LED strips, sign), so those edges come out straight instead of stepped
  const rowAt = (k) => (-depth / 2 + (k * depth) / N) / (depth / 2 + bt);
  const ctrl = [[0, 0]];
  let last = N / 2;
  for (const b of [...new Set(zcuts)].map((c) => c / 0.985).filter((c) => c > 0 && c < rowAt(N) - 0.02).sort((a, b) => a - b)) {
    let k = Math.max(last + 1, Math.round(((b * (depth / 2 + bt) + depth / 2) * N) / depth));
    if (k >= N) break;
    ctrl.push([rowAt(k), b]);
    last = k;
  }
  ctrl.push([rowAt(N), rowAt(N)], [1.0001, 1.0001]);
  const remap = (a) => { for (let i = 1; i < ctrl.length; i++) if (a <= ctrl[i][0]) { const [x0, y0] = ctrl[i - 1], [x1, y1] = ctrl[i]; return y0 + ((a - x0) * (y1 - y0)) / (x1 - x0); } return a; };
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = Math.max(0, pos.getX(i)), y = pos.getY(i);
    const k = Math.min(1, u / Math.max(0.01, n));
    const zn = pos.getZ(i) / (depth / 2 + bt);
    pos.setZ(i, Math.sign(zn) * remap(Math.abs(zn)) * B.hw(y) * (1 - T * k * k) * 0.985);
  }
  g.computeVertexNormals();
  const out = paintFaces(sliceAtY(g, cuts), pick);
  if (e < 0) out.rotateY(Math.PI);
  out.translate(e * (len / 2 - 0.01), 0, 0);
  return out;
}
/** Half-width of the nose at height y, u out from the body end. */
const noseHalf = (S, y, u) => { const k = Math.min(1, Math.max(0, u) / Math.max(0.01, S.noseLen)); return bodyForm(S).hw(y) * (1 - (TAPER[S.nose] ?? 0.2) * k * k); };
/** A thin bar from (ax, ay) to (bx, by) along the side of the vehicle, at depth z. */
function rod(p, ax, ay, bx, by, z, t, color) {
  p.add(Box(Math.hypot(bx - ax, by - ay), t, t), color, { x: (ax + bx) / 2, y: (ay + by) / 2, z, rz: Math.atan2(by - ay, bx - ax) });
}
/** Single-arm pantograph on four insulators, raised to the wire or folded down. */
function pantograph(p, x0, roofY, wd, raised = true) {
  for (const dx of [-0.05, 0.05]) for (const dz of [-0.04, 0.04]) p.add(new THREE.CylinderGeometry(0.008, 0.011, 0.024, 6), "#d9d2c3", { x: x0 + dx, y: roofY + 0.012, z: dz });
  p.add(Box(0.13, 0.01, 0.1), STEEL, { x: x0, y: roofY + 0.029 });
  const y0 = roofY + 0.036;
  const knee = raised ? [x0 + 0.1, y0 + 0.075] : [x0 + 0.12, y0 + 0.02];
  const head = raised ? [x0 + 0.005, y0 + 0.165] : [x0 - 0.015, y0 + 0.03];
  for (const z of [-0.022, 0.022]) rod(p, x0 - 0.045, y0, knee[0], knee[1], z, 0.009, STEEL);
  for (const z of [-0.012, 0.012]) rod(p, knee[0], knee[1], head[0], head[1], z, 0.007, STEEL);
  rod(p, x0 - 0.02, y0 + 0.004, knee[0] - 0.03, knee[1] - 0.016, 0.034, 0.005, "#6d7378"); // lifting spring
  p.add(Box(0.028, 0.01, wd * 0.7), "#4a5157", { x: head[0], y: head[1] + 0.004 });
  p.add(Box(0.012, 0.006, wd * 0.66), "#b9824a", { x: head[0], y: head[1] + 0.011 }); // contact strip
  for (const sg of [-1, 1]) p.add(Box(0.01, 0.008, 0.055), "#4a5157", { x: head[0], y: head[1] - 0.008, z: sg * (wd * 0.35 + 0.022), rx: sg * 0.7 }); // horns
}

/**
 * Geometry for one section of a vehicle, shaped after the real one, in its own livery.
 * tail: this is the back end of the whole vehicle (rear lights, and a bus's rear window).
 */
export function sectionGeo(model, sec, lineColor, tail = false) {
  const key = `${model.id}|${sec.len}|${sec.cab ?? 0}|${sec.panto ? 1 : 0}|${sec.short ? 1 : 0}|${sec.role ?? ""}|${tail ? 1 : 0}|${lineColor}`;
  if (sectionCache.has(key)) return sectionCache.get(key);
  const S = { ...model.shape, ...(sec.shape ?? {}) }, c = { ...model.colors, ...(sec.colors ?? {}) }, len = sec.len;
  const f = S.floor, h = S.height, top = f + h, wd = S.wd;
  const beltY = f + h * (S.belt ?? 1);
  const bus = model.kind === "bus", loco = sec.role === "loco", vintage = S.nose === "vintage";
  const p = parts();
  const glass = parts(); // window glass, in a layer that lights up at night
  const list = [];
  const lamps = [], tails = [];
  const prof = noseProfile(S);
  // x of the nose surface at height y on end e, pushed out a little
  const endX = (e, y, out = 0) => e * (len / 2 - 0.01 + noseReach(prof, y) + out);

  // ---- running gear
  const railBogie = (x, span = 0.1) => {
    const rubber = S.bogies === "rubber";
    const wr = rubber ? 0.04 : 0.033;
    for (const dx of [-span / 2, span / 2]) {
      for (const sg of [-1, 1]) {
        p.add(wheelGeo(wr, rubber ? 0.03 : 0.014), rubber ? RUBBER : "#3f4448", { x: x + dx, y: wr, z: sg * wd * 0.31 });
        if (rubber) p.add(wheelGeo(0.03, 0.01), "#8b9196", { x: x + dx, y: 0.032, z: sg * wd * 0.2 }); // steel safety wheel
        else p.add(wheelGeo(wr * 0.45, 0.004), "#8b9196", { x: x + dx, y: wr, z: sg * (wd * 0.31 + 0.008) });
      }
      p.add(new THREE.CylinderGeometry(0.007, 0.007, wd * 0.62, 6).rotateX(Math.PI / 2), DARK, { x: x + dx, y: wr });
    }
    for (const sg of [-1, 1]) {
      const z = sg * wd * 0.39;
      p.add(Box(span + 0.08, 0.024, 0.014), DARK, { x, y: wr + 0.012, z }); // side frame
      p.add(Box(span * 0.55, 0.014, 0.014), DARK, { x, y: wr - 0.012, z });
      for (const dx of [-span / 2, span / 2]) {
        p.add(Box(0.03, 0.03, 0.02), "#33383c", { x: x + dx, y: wr, z }); // axle box
        p.add(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8), "#7a8086", { x: x + dx, y: wr + 0.033, z }); // spring
      }
      if (rubber) p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 10), RUBBER, { x, y: 0.03, z: sg * wd * 0.47 }); // guide wheel
    }
    p.add(Box(0.05, 0.03, wd * 0.8), DARK, { x, y: wr + 0.02 }); // bolster
  };
  if (bus) {
    const tr = 0.045;
    const axles = sec.cab ? [len * (S.nose === "round" || S.nose === "bonnet" ? 0.34 : 0.3), -len * 0.27] : [-len * 0.25];
    for (const ax of axles) {
      // dark wheel arch, then the tyre and a shiny hub in front of it
      p.add(new THREE.CylinderGeometry(tr + 0.013, tr + 0.013, wd + 0.004, 16, 1, false, -Math.PI / 2, Math.PI), "#1b1e21", { x: ax, y: tr, rx: -Math.PI / 2 });
      for (const sg of [-1, 1]) {
        p.add(wheelGeo(tr, 0.03, 16), RUBBER, { x: ax, y: tr, z: sg * (wd / 2 - 0.011) });
        p.add(wheelGeo(tr * 0.58, 0.006), CHROME, { x: ax, y: tr, z: sg * (wd / 2 + 0.005) });
        p.add(wheelGeo(tr * 0.22, 0.01, 8), "#5d646a", { x: ax, y: tr, z: sg * (wd / 2 + 0.007) });
      }
    }
  } else if (S.bogies === "single") railBogie(0, 0.17);
  else if (S.bogies === "visible" || S.bogies === "rubber") {
    if (!sec.short) for (const fx of len > 0.5 ? [-0.32, 0.32] : [0]) railBogie(fx * len, len > 0.7 ? 0.12 : 0.1);
  } else {
    // low floor: a skirt hides the wheels, with just a glimpse of them through it
    p.add(Box(len * 0.97, f + 0.022, wd * 0.95), "#2e3338", { y: (f + 0.022) / 2 + 0.003 });
    if (!sec.short) for (const fx of len > 0.5 ? [-0.3, 0.3] : [0]) for (const dx of [-0.045, 0.045]) for (const sg of [-1, 1]) p.add(wheelGeo(0.026, 0.01), "#1a1d20", { x: fx * len + dx, y: 0.026, z: sg * wd * 0.476 });
  }
  if (!bus && f > 0.04) {
    p.add(Box(len * 0.92, 0.03, wd * 0.8), DARK, { y: f - 0.012 });
    // equipment boxes slung under the floor between the bogies
    if (len > 0.5) for (const fx of [-0.09, 0.09]) p.add(Box(len * 0.12, 0.03, wd * 0.66), "#3a3f44", { x: fx * len, y: f - 0.035 });
  }

  // ---- body: the rounded cross-section, painted in the livery (roof, stripes, upper, lower, sill)
  const B = bodyForm(S);
  const stripes = (S.stripes ?? []).map((sp) => ({ lo: f + h * sp.y, hi: f + h * (sp.y + sp.h), col: colorOf({ colors: c }, sp.color) }));
  if (S.roofBand) stripes.push({ lo: top - 0.035, hi: top, col: S.roofBand });
  const roofLine = top - B.ry * 0.45, sill = f + 0.012;
  const cuts = [beltY, roofLine, sill, ...stripes.flatMap((sp) => [sp.lo, sp.hi])];
  list.push(bodyGeo(S, len, cuts, (y) => {
    if (y > roofLine) return c.roof;
    for (let i = stripes.length - 1; i >= 0; i--) if (y > stripes[i].lo && y < stripes[i].hi) return stripes[i].col;
    if (!bus && y < sill) return shade(c.body, 0.72);
    return y > beltY ? c.upper : c.body;
  }));
  if (sec.dropCentre) {
    // Melbourne W-class: a lower middle section with wide doors
    p.add(Box(len * 0.28, f + 0.02, wd * 0.96), c.door, { y: (f + 0.02) / 2 + 0.02 });
  }

  // ---- windows: a dark surround, the glass, and pillars
  const fm = S.frame ?? 0.012;
  const frameCol = c.frame ?? c.window;
  const pillarCol = fm > 0.02 ? frameCol : c.upper;
  const panes = []; // passenger windows: [x, y, w, h], for the people sitting at them
  const pane = (x, y, w, hh, seat = !loco) => {
    p.add(Box(w + fm, hh + fm, wd + 0.003), frameCol, { x, y });
    glass.add(Box(w, hh, wd + 0.006), "#ffffff", { x, y });
    if (seat) panes.push([x, y, w, hh]);
  };
  const band = (y, hh) => {
    const w = len * 0.94;
    const nm = Math.max(2, Math.round(w / 0.115));
    pane(0, y, w, hh, false);
    for (let k = 0; k < nm; k++) panes.push([-w / 2 + ((k + 0.5) * w) / nm, y, w / nm, hh]);
    for (let k = 1; k < nm; k++) p.add(Box(0.012, hh, wd + 0.008), pillarCol, { x: -w / 2 + (k * w) / nm, y });
  };
  let glassTop = f + h * 0.87, glassBottom = null;
  if (loco) {
    // locomotive or power car: cab windows and doors at the ends, cooling grilles in between
    for (const e of ends(sec.cab)) pane(e * (len / 2 - 0.05), f + h * 0.72, 0.05, h * 0.26);
    const span = len - 0.3, n = Math.max(2, Math.round(span / 0.08));
    for (let k = 0; k < n; k++) {
      const x = -span / 2 + ((k + 0.5) * span) / n, gw = (span / n) * 0.78;
      p.add(Box(gw, h * 0.34, wd + 0.005), shade(c.body, 0.6), { x, y: f + h * 0.66 });
      for (let j = 0; j < 4; j++) p.add(Box(gw, 0.004, wd + 0.008), tint(c.body, "#9aa0a6", 0.45), { x, y: f + h * (0.53 + j * 0.087) });
    }
  } else if (S.windows === "separate") {
    const rows = h > 0.45 ? [0.42, 0.8] : [0.72];
    const wh = h * (rows.length > 1 ? 0.18 : 0.3);
    const n = Math.max(2, Math.round(len / 0.085));
    for (const ry of rows) for (let k = 0; k < n; k++) {
      const x = -len / 2 + ((k + 0.5) * len) / n, ww = (len / n) * 0.7;
      pane(x, f + h * ry, ww, wh);
      if (S.roof === "clerestory") pane(x, f + h * 0.935, ww, h * 0.06); // little top lights
    }
  } else if (S.windows === "double") {
    glassTop = f + h * 0.46; glassBottom = f + h * 0.26;
    band(f + h * 0.36, h * 0.2);
    band(f + h * 0.74, h * 0.2);
  } else if (S.windows === "tall") {
    glassTop = f + h * 0.83; glassBottom = f + h * 0.37;
    band(f + h * 0.6, h * 0.46);
  } else {
    glassTop = f + h * 0.82; glassBottom = f + h * 0.44;
    band(f + h * 0.66, h * 0.32);
  }
  // ---- the SL roundel
  if (S.logo && !sec.short) for (const sg of [-1, 1]) {
    p.add(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 20).rotateX(Math.PI / 2), "#ffffff", { x: -len * 0.15, y: f + h * 0.22, z: sg * (wd / 2 + 0.008) });
    p.add(new THREE.CylinderGeometry(0.025, 0.025, 0.004, 20).rotateX(Math.PI / 2), c.body, { x: -len * 0.15, y: f + h * 0.22, z: sg * (wd / 2 + 0.01) });
  }
  // ---- doors: a frame, two leaves with a seam and windows, and a step on high floors
  const doorH = Math.min(h * 0.82, 0.26);
  const doorW = loco ? 0.04 : bus ? 0.09 : 0.085;
  const doorXs = loco ? ends(sec.cab).map((e) => e * (len / 2 - 0.105)) : (sec.short ? [0.5] : S.doors ?? []).map((fx) => -len / 2 + fx * len);
  const dc = c.door ?? c.stripe;
  // the leaves that slide apart at a stop, over a dark doorway (shown only while open)
  // (the doorway itself is drawn like the window glass, so it's lit inside at night just as they are)
  const opening = parts(), hole = parts(), leafL = parts(), leafR = parts();
  for (const x of loco ? [] : doorXs) {
    const dy = f + doorH / 2 + 0.005;
    hole.add(Box(doorW, doorH, wd + 0.019), "#262c31", { x, y: dy });
    opening.add(Box(doorW * 0.9, 0.006, wd + 0.02), "#ffe7a8", { x, y: f + doorH - 0.004 }); // the light over the door
    const gLo = glassBottom ? Math.max(f + doorH * 0.3, Math.min(glassBottom, f + doorH * 0.6)) : f + doorH * 0.4, gHi = Math.min(glassTop, f + doorH * 0.94);
    for (const [leaf, sg] of [[leafL, -1], [leafR, 1]]) {
      leaf.add(Box(doorW / 2 - 0.002, doorH, wd + 0.022), dc, { x: x + sg * doorW / 4, y: dy });
      leaf.add(Box(doorW * 0.34, gHi - gLo, wd + 0.026), "#3b5566", { x: x + sg * doorW / 4, y: (gLo + gHi) / 2 });
    }
  }
  for (const x of doorXs) {
    const dy = f + doorH / 2 + 0.005;
    p.add(Box(doorW + 0.014, doorH + 0.01, wd + 0.009), shade(dc, 0.55), { x, y: dy + 0.003 });
    p.add(Box(doorW, doorH, wd + 0.012), dc, { x, y: dy });
    if (!loco) p.add(Box(0.004, doorH, wd + 0.014), shade(dc, 0.5), { x, y: dy });
    const gLo = !loco && glassBottom ? Math.max(f + doorH * 0.3, Math.min(glassBottom, f + doorH * 0.6)) : f + doorH * 0.4, gHi = loco ? f + doorH * 0.88 : Math.min(glassTop, f + doorH * 0.94);
    for (const dx of loco ? [0] : [-doorW * 0.25, doorW * 0.25]) glass.add(Box(loco ? doorW * 0.6 : doorW * 0.36, gHi - gLo, wd + 0.016), "#ffffff", { x: x + dx, y: (gLo + gHi) / 2 });
    if (!bus && f > 0.05) p.add(Box(doorW, 0.01, wd + 0.03), DARK, { x, y: f - 0.004 });
  }

  // ---- roof
  let roofTop;
  if (S.roof === "clerestory") {
    p.add(new RoundedBoxGeometry(sec.cab === 2 ? len + 2 * S.noseLen + 0.01 : len * 1.03, 0.04, wd * 1.08, 2, 0.018), c.roof, { y: top + 0.01 });
    p.add(Box(len * 0.72, 0.035, wd * 0.46), c.roof, { y: top + 0.045 });
    p.add(Box(len * 0.7, 0.016, wd * 0.47), c.window, { y: top + 0.04 });
    roofTop = top + 0.063;
  } else {
    // the body's own rounded top is the roof; equipment sits on its flat middle
    roofTop = top;
    const flatW = Math.max(wd * 0.3, wd - 2 * B.rz);
    if (S.roof === "rounded" && !bus && !sec.short && !loco && len > 0.5) for (const fx of [-0.25, 0.25]) p.add(new RoundedBoxGeometry(0.07, 0.016, Math.min(wd * 0.3, flatW), 2, 0.006), shade(c.roof, 0.85), { x: fx * len, y: roofTop + 0.005 });
    if (S.roof === "equipment" && !sec.short) {
      // air conditioning units (and batteries on an electric bus)
      const units = bus ? [-0.22] : sec.panto ? (len > 0.5 ? [-0.3, 0.3] : []) : len > 0.5 ? [-0.22, 0.22] : len >= 0.3 ? [0] : [];
      const uw = Math.min(0.16, len * 0.3);
      for (const fx of units) {
        p.add(new RoundedBoxGeometry(uw, 0.04, Math.min(wd * 0.6, flatW), 2, 0.016), "#c9cfd4", { x: fx * len, y: roofTop + 0.016 });
        p.add(Box(uw * 0.6, 0.004, Math.min(wd * 0.38, flatW * 0.7)), "#6d757c", { x: fx * len, y: roofTop + 0.037 });
      }
      if (S.battery) p.add(new RoundedBoxGeometry(len * 0.42, 0.034, Math.min(wd * 0.7, flatW), 2, 0.014), "#dfe3e6", { x: len * 0.12, y: roofTop + 0.014 });
      if (S.chargeRail && sec.cab) for (const z of [-0.035, 0.035]) p.add(Box(0.14, 0.008, 0.008), STEEL, { x: len * 0.28, y: roofTop + 0.04, z }); // rails for the charger
    }
  }

  // ---- current collector (and where it touches the wire, for the odd spark)
  let spark = null;
  if (sec.panto && S.collector === "panto") spark = [loco ? -len * 0.28 + 0.005 : 0.005, roofTop + 0.036 + 0.175, 0];
  else if (sec.panto && S.collector === "bow") spark = [0, roofTop + 0.135, 0];
  else if (sec.panto && S.collector === "pole") spark = [-0.36, roofTop + 0.25, 0];
  if (sec.panto && S.collector === "panto") {
    if (loco) { pantograph(p, len * 0.24, roofTop, wd, false); pantograph(p, -len * 0.28, roofTop, wd, true); }
    else pantograph(p, 0, roofTop, wd, true);
  } else if (sec.panto && S.collector === "bow") {
    p.add(Box(0.14, 0.012, wd * 0.5), STEEL, { y: roofTop + 0.006 });
    for (const z of [-wd * 0.22, wd * 0.22]) { rod(p, -0.06, roofTop + 0.01, 0, roofTop + 0.12, z, 0.009, STEEL); rod(p, 0.06, roofTop + 0.01, 0, roofTop + 0.12, z, 0.009, STEEL); }
    p.add(Box(0.03, 0.014, wd * 0.85), STEEL, { y: roofTop + 0.125 });
  } else if (sec.panto && S.collector === "pole") {
    p.add(new THREE.CylinderGeometry(0.03, 0.034, 0.02, 10), STEEL, { y: roofTop + 0.01 });
    p.add(Box(0.08, 0.022, 0.03), "#4a5157", { x: -0.03, y: roofTop + 0.028 }); // spring base
    rod(p, 0, roofTop + 0.03, -0.36, roofTop + 0.23, 0, 0.008, STEEL);
    p.add(wheelGeo(0.014, 0.012, 10), STEEL, { x: -0.36, y: roofTop + 0.235 }); // trolley wheel
  }

  // ---- cab ends
  for (const e of ends(sec.cab)) {
    // windscreen: painted onto the nose from S.ws up to just under the roof
    const from = f + h * (S.ws ?? 0.5), to = top - 0.025;
    const maskCol = vintage ? c.window : c.mask ?? "#1b2730", frac = vintage ? 0.7 : S.ledStrips ? 0.92 : 0.86;
    // LED strips beside the windscreen: white at the front of the train, red at the back
    const leading = sec.cab === 1 || (sec.cab === 2 && e > 0);
    const ledCol = leading ? "#f6f8ff" : TAIL, ledLo = from - 0.025;
    // triangles are cut at every paint line, so a plain test on the centre is exact
    const inside = (y, a, b) => y > a && y < b;
    const decks = bus && h > 0.45, deckLo = f + h * 0.52, deckHi = f + h * 0.6;
    const blunt = ["flat", "vintage", "loco", "slope"].includes(S.nose);
    const signLo = top - 0.055, signHi = top - 0.032; // curved noses get the sign painted on
    const cuts = [from, to, roofLine, ...(S.belt ? [beltY] : []), ...(S.ledStrips ? [ledLo] : []), ...(decks ? [deckLo, deckHi] : []), ...(blunt ? [] : [signLo, signHi])];
    list.push(noseGeo(prof, S, (y, z, u) => {
      const hz = noseHalf(S, y, u);
      if (S.nose === "bonnet" && u > S.noseLen * 0.2) return c.front; // the whole hood in the front colour
      if (S.ledStrips && u > 0.004 && inside(y, ledLo, to) && z > hz * 0.76 && z < hz * 0.9) return ledCol;
      if (!blunt && u > 0.004 && inside(y, signLo, signHi) && z < hz * 0.45) return "#ffb347";
      const screen = u > 0.004 && inside(y, S.ledStrips ? ledLo : from, to) && z < hz * frac;
      const between = decks && inside(y, deckLo, deckHi);
      const pillar = decks && S.windows === "separate" && y > deckHi && z < hz * 0.06;
      if (screen && !between && !pillar) return maskCol;
      if (y > roofLine && (blunt || u < S.noseLen * 0.25)) return c.roof;
      if (S.belt && y > beltY) return c.frontUpper ?? c.upper;
      return c.front;
    }, e, len, cuts, [frac, ...(S.ledStrips ? [0.76, 0.9] : []), ...(blunt ? [] : [0.45]), ...(decks && S.windows === "separate" ? [0.06] : [])]));
    if (S.ledStrips && !leading) for (const sg of [-1, 1]) tails.push([endX(e, (ledLo + to) / 2, 0.02), (ledLo + to) / 2, sg * noseHalf(S, (ledLo + to) / 2, noseReach(prof, (ledLo + to) / 2)) * 0.835]);
    if (S.ledStrips && leading) for (const sg of [-1, 1]) lamps.push([endX(e, (ledLo + to) / 2, 0.02), (ledLo + to) / 2, sg * noseHalf(S, (ledLo + to) / 2, noseReach(prof, (ledLo + to) / 2)) * 0.835]);
    if (vintage) {
      // three-pane front with frames, and a step below the platform
      for (const z of [-wd * 0.24, wd * 0.24]) p.add(Box(0.014, h * 0.28, 0.012), c.upper, { x: e * (len / 2 + S.noseLen + 0.004), y: f + h * 0.7, z });
      p.add(Box(0.06, 0.012, wd * 0.8), DARK, { x: e * (len / 2 + S.noseLen * 0.5), y: f - 0.03 });
    } else {
      // wipers
      const wy = from + 0.03;
      for (const z of [-wd * 0.17, wd * 0.17]) p.add(Box(0.006, 0.05, 0.005), "#15191c", { x: endX(e, wy, 0.016), y: wy, z, rx: z > 0 ? 0.5 : -0.5 });
    }
    // destination display in a dark housing (blunt faces; curved noses have it painted on)
    if (blunt) {
      const dy = top - 0.03;
      const dhw = noseHalf(S, dy, noseReach(prof, dy));
      const lean = Math.max(-0.45, Math.min(0.45, -e * Math.atan((noseReach(prof, dy + 0.018) - noseReach(prof, dy - 0.018)) / 0.036)));
      const out = 0.006 + 0.018 * Math.sin(Math.abs(lean));
      p.add(Box(0.012, 0.036, dhw * 1.05), "#15191c", { x: endX(e, dy, out - 0.003), y: dy, rz: lean });
      p.add(Box(0.012, 0.024, dhw * 0.92), "#ffb347", { x: endX(e, dy, out + 0.001), y: dy, rz: lean });
    }
    // headlights (also remembered for the night-time glow) and red tail lights
    const ly = f + h * (S.lights === "eyes" ? 0.32 : S.nose === "pcc" ? 0.3 : bus && h > 0.45 ? 0.1 : 0.16);
    const lampCol = leading ? "#fff4c2" : "#6b5a3a";
    const lu = endX(e, ly, 0.012);
    const lk = noseHalf(S, ly, noseReach(prof, ly)) / (wd / 2); // the nose is narrower out at the lamps
    if (S.lights === "single") { p.add(new THREE.SphereGeometry(0.02, 10, 8), lampCol, { x: lu, y: f + h * 0.22, z: 0 }); if (leading) lamps.push([lu + e * 0.02, f + h * 0.22, 0]); }
    else {
      const zs = (S.lights === "eyes" ? [-wd * 0.3, wd * 0.3] : [-wd * 0.3, wd * 0.3]).map((z) => z * lk);
      for (const z of zs) {
        p.add(Box(0.012, 0.03, 0.07), "#1d2226", { x: endX(e, ly, 0.004), y: ly, z }); // housing
        if (S.lights === "slit") p.add(Box(0.012, 0.014, 0.06), lampCol, { x: lu, y: ly, z });
        else p.add(new THREE.SphereGeometry(S.lights === "eyes" ? 0.028 : 0.017, 10, 8), lampCol, { x: lu, y: ly, z });
        if (leading) lamps.push([lu + e * 0.02, ly, z]);
      }
      for (const z of [-wd * 0.41 * lk, wd * 0.41 * lk]) {
        p.add(leading ? Box(0.01, 0.014, 0.02) : Box(0.012, 0.022, 0.03), TAIL, { x: endX(e, ly, 0.01), y: ly, z });
        if (!leading) tails.push([endX(e, ly, 0.02), ly, z]);
      }
    }
    // mirrors for street vehicles
    if ((bus || model.kind === "tram") && !vintage) for (const sg of [-1, 1]) {
      const my = top - 0.07, mu = bus ? noseReach(prof, my) * 0.5 : 0, hz = bus ? noseHalf(S, my, mu) : wd / 2;
      const mx = e * (len / 2 - 0.01 + mu), reachOut = wd / 2 + 0.03;
      p.add(Box(0.008, 0.007, reachOut - hz + 0.004), DARK, { x: mx, y: my + 0.026, z: sg * (hz + reachOut) / 2 });
      p.add(new RoundedBoxGeometry(0.012, 0.042, 0.016, 1, 0.004), DARK, { x: mx + e * 0.007, y: my, z: sg * (wd / 2 + 0.034) });
    }
    // couplers on metros and trains with a blunt face
    if (!bus && model.kind !== "tram" && !loco && !["pointed", "wedge", "bullet"].includes(S.nose)) p.add(Box(0.04, 0.026, 0.04), DARK, { x: endX(e, f + 0.01, 0.018), y: f + 0.006 });
    // locomotives: red buffer beam, buffers and a snow plough
    if (S.nose === "loco") {
      const bx = e * (len / 2 - 0.01 + S.noseLen);
      p.add(Box(0.018, 0.04, wd * 0.98), c.beam ?? "#a3262a", { x: bx + e * 0.009, y: f - 0.012 });
      for (const z of [-wd * 0.32, wd * 0.32]) {
        p.add(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 8), DARK, { x: bx + e * 0.03, y: f - 0.012, z, rz: Math.PI / 2 });
        p.add(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 10), STEEL, { x: bx + e * 0.047, y: f - 0.012, z, rz: Math.PI / 2 });
      }
      p.add(Box(0.03, 0.025, wd * 0.8), DARK, { x: bx + e * 0.01, y: 0.016 });
    }
    // buses: bumper, number plate, and a chrome grille on the old ones
    if (bus) {
      p.add(new RoundedBoxGeometry(0.024, 0.03, 2 * noseHalf(S, f + 0.014, noseReach(prof, f + 0.014)) * 0.98, 2, 0.01), DARK, { x: endX(e, f + 0.014, 0.004), y: f + 0.014 });
      p.add(Box(0.006, 0.016, 0.06), "#f4f4f4", { x: endX(e, f + 0.014, 0.02), y: f + 0.016 });
      if (S.grille) p.add(Box(0.008, h * 0.26, wd * 0.36), CHROME, { x: endX(e, f + h * 0.22, 0.004), y: f + h * 0.22 });
    }
  }
  // ---- the back of the whole vehicle
  if (tail) {
    const x = -(len / 2 + 0.004);
    for (const sg of [-1, 1]) { p.add(Box(0.008, 0.03, 0.03), TAIL, { x, y: f + h * (bus ? 0.25 : 0.2), z: sg * wd * 0.38 }); tails.push([x - 0.01, f + h * (bus ? 0.25 : 0.2), sg * wd * 0.38]); }
    if (bus) {
      glass.add(Box(0.008, h * 0.24, wd * 0.78), "#ffffff", { x, y: f + h * (h > 0.45 ? 0.8 : 0.72) });
      p.add(Box(0.02, 0.028, wd), DARK, { x: x - 0.006, y: f + 0.014 });
      p.add(Box(0.006, h * 0.14, wd * 0.6), shade(c.body, 0.55), { x, y: f + h * 0.4 }); // engine grille
    }
  }

  // line colour along the roof, so you can tell lines apart from above
  p.add(new RoundedBoxGeometry(len * 0.6, 0.008, 0.04, 1, 0.003), lineColor, { y: roofTop + 0.003 });
  const body = mergeGeometries([p.merge(), ...list].map((g) => (g.attributes.uv ? (g.deleteAttribute("uv"), g) : g)));
  const out = { body, glass: glass.merge(), lamps, tails, spark };
  // where people sit: a window seat on each side of every pane that isn't a door, and what the
  // carriage looks like inside (for the passenger seat view)
  const seatPanes = loco ? [] : panes.filter(([x, , w]) => !doorXs.some((dx) => Math.abs(dx - x) < (doorW + w) / 2 - 0.01) && Math.abs(x) < len / 2 - 0.05);
  out.slots = [];
  for (const [x, y, w, hh] of seatPanes) for (const sg of [-1, 1]) out.slots.push({ x, y: y - hh / 2, h: hh, z: sg });
  out.inside = { len, f, h, top, wd, panes: seatPanes, doorXs: loco ? [] : doorXs, seat: c.seat ?? (vintage ? "#8a5a36" : bus ? "#2f4f7a" : "#2f5d8a"), wall: c.inside ?? (vintage ? "#d9c7a2" : "#ece6d8") };
  if (!loco && doorXs.length) out.doors = { opening: opening.merge(), hole: hole.merge(), leafL: leafL.merge(), leafR: leafR.merge(), slide: doorW * 0.46 };
  sectionCache.set(key, out);
  return out;
}

const interiorCache = new Map();
/**
 * Inside a carriage, for the passenger seat view: floor, seats facing forward at every window,
 * walls under and over the windows, pillars between them, a ceiling with lights, and poles by
 * the doors. The windows themselves are left open, so you look straight out.
 */
export function interiorGeo(model, sec, inside) {
  const key = `${model.id}|${sec.len}|${sec.cab ?? 0}|${sec.role ?? ""}`;
  if (interiorCache.has(key)) return interiorCache.get(key);
  const { len, f, h, top, wd, panes, doorXs, seat, wall } = inside;
  const p = parts();
  const lo = panes.length ? Math.min(...panes.map(([, y, , hh]) => y - hh / 2)) : f + h * 0.45;
  const hi = panes.length ? Math.max(...panes.map(([, y, , hh]) => y + hh / 2)) : f + h * 0.85;
  const L = len * 0.97, iw = wd * 0.94;
  p.add(Box(L, 0.006, iw), "#4a4d50", { y: f + 0.003 }); // floor
  p.add(Box(L, 0.0065, iw * 0.24), "#6b6f73", { y: f + 0.0035 }); // the aisle
  for (const sg of [-1, 1]) {
    const z = sg * (iw / 2 - 0.004);
    p.add(Box(L, lo - f, 0.008), wall, { y: (f + lo) / 2, z }); // under the windows
    p.add(Box(L, top - hi, 0.008), wall, { y: (hi + top) / 2, z }); // over them
    for (const [x, , w] of panes) for (const e of [-1, 1]) p.add(Box(0.01, hi - lo, 0.01), "#b9b2a2", { x: x + (e * w) / 2, y: (lo + hi) / 2, z }); // pillars
  }
  for (const e of [-1, 1]) {
    p.add(Box(0.008, lo - f, iw), wall, { x: e * (L / 2), y: (f + lo) / 2 }); // end walls, open at window height
    p.add(Box(0.008, top - hi, iw), wall, { x: e * (L / 2), y: (hi + top) / 2 });
  }
  p.add(Box(L, 0.006, iw), "#f6f1e6", { y: top - 0.003 }); // ceiling
  p.add(Box(L * 0.9, 0.004, 0.02), "#fff6d8", { y: top - 0.008 }); // a strip of lights
  // seats: a cushion and a back, facing forward, at every window, both sides of the aisle
  for (const [x] of panes) for (const sg of [-1, 1]) {
    const z = sg * iw * 0.27;
    p.add(Box(0.045, 0.012, iw * 0.38), seat, { x, y: f + 0.06, z });
    p.add(Box(0.01, 0.065, iw * 0.38), seat, { x: x - 0.024, y: f + 0.095, z });
    p.add(Box(0.012, 0.05, 0.012), "#3b4248", { x, y: f + 0.03, z }); // the seat's leg
  }
  for (const x of doorXs) for (const sg of [-1, 1]) p.add(new THREE.CylinderGeometry(0.004, 0.004, top - f, 6), "#f2c23a", { x: x + sg * 0.03, y: (f + top) / 2 });
  const g = p.merge();
  interiorCache.set(key, g);
  return g;
}

/**
 * A ferry, toy-sized: a hull with a pointed bow, a deck with railings, a cabin with a band of
 * windows, and a funnel (steam and motor boats) or a sleek glass wheelhouse (modern ones).
 */
export function boatGeo(model, lineColor) {
  const key = `boat|${model.id}|${lineColor}`;
  if (sectionCache.has(key)) return sectionCache.get(key);
  const S = model.shape, c = model.colors, len = model.sections[0].len, wd = S.wd;
  const p = parts(), glass = parts();
  // the deck outline: square-ish stern, pointed bow (shape x along the boat, shape y across)
  const outline = (k) => {
    const L = len * k, B = wd * k;
    const sh = new THREE.Shape();
    sh.moveTo(-L / 2, -B * 0.42);
    sh.lineTo(L * 0.18, -B / 2);
    sh.quadraticCurveTo(L * 0.42, -B * 0.42, L / 2, 0);
    sh.quadraticCurveTo(L * 0.42, B * 0.42, L * 0.18, B / 2);
    sh.lineTo(-L / 2, B * 0.42);
    sh.quadraticCurveTo(-L / 2 - 0.035, 0, -L / 2, -B * 0.42);
    return sh;
  };
  const slab = (k, h) => new THREE.ExtrudeGeometry(outline(k), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
  p.add(slab(1, 0.1), c.hull, { y: -0.05 }); // the hull, half under water
  p.add(slab(1.02, 0.014), c.stripe, { y: 0.04 }); // rubbing strake
  p.add(slab(0.95, 0.01), c.deck, { y: 0.05 }); // planked deck
  // railings round the deck
  for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(len * 0.62, 0.006, 0.006), "#f4f4f4", { x: -len * 0.12, y: 0.1, z: sg * wd * 0.44 });
  for (let k = 0; k < 7; k++) for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(0.005, 0.045, 0.005), "#f4f4f4", { x: -len * 0.43 + k * len * 0.1, y: 0.078, z: sg * wd * 0.44 });
  const cabLen = S.boat === "modern" ? len * 0.6 : len * 0.46, cabX = S.boat === "modern" ? -len * 0.04 : -len * 0.1;
  // the cabin, with a band of windows that glow at night, and its roof
  p.add(new RoundedBoxGeometry(cabLen, 0.1, wd * 0.7, 2, 0.02), c.body, { x: cabX, y: 0.105 });
  glass.add(new THREE.BoxGeometry(cabLen * 0.94, 0.038, wd * 0.71), "#ffffff", { x: cabX, y: 0.118 });
  p.add(new RoundedBoxGeometry(cabLen * 1.1, 0.018, wd * 0.8, 2, 0.008), c.roof, { x: cabX, y: 0.162 });
  p.add(new RoundedBoxGeometry(cabLen * 0.6, 0.006, 0.035, 1, 0.003), lineColor, { x: cabX, y: 0.173 }); // line colour on the roof
  let funnel = null;
  if (S.boat === "modern") {
    // a glass wheelhouse up top
    p.add(new RoundedBoxGeometry(0.14, 0.05, wd * 0.5, 2, 0.015), c.body, { x: cabX + cabLen * 0.22, y: 0.195 });
    glass.add(new THREE.BoxGeometry(0.142, 0.026, wd * 0.51), "#ffffff", { x: cabX + cabLen * 0.22, y: 0.2 });
    p.add(new THREE.BoxGeometry(0.005, 0.07, 0.005), "#d9dde0", { x: cabX - cabLen * 0.2, y: 0.205 }); // radar mast
    p.add(new THREE.BoxGeometry(0.05, 0.006, 0.01), "#d9dde0", { x: cabX - cabLen * 0.2, y: 0.24 });
  } else {
    // wheelhouse forward of the cabin, then the funnel
    p.add(new RoundedBoxGeometry(0.09, 0.06, wd * 0.46, 2, 0.012), c.body, { x: cabX + cabLen * 0.36, y: 0.195 });
    glass.add(new THREE.BoxGeometry(0.092, 0.024, wd * 0.47), "#ffffff", { x: cabX + cabLen * 0.36, y: 0.205 });
    const tall = S.boat === "steam", fr = tall ? 0.03 : 0.04, fh = tall ? 0.16 : 0.08;
    const fx = cabX - cabLen * 0.05, fy = 0.17;
    p.add(new THREE.CylinderGeometry(fr, fr * 1.08, fh, 12), c.funnel, { x: fx, y: fy + fh / 2 });
    p.add(new THREE.CylinderGeometry(fr * 1.01, fr * 1.01, 0.018, 12), c.band, { x: fx, y: fy + fh * 0.72 });
    if (tall) p.add(new THREE.CylinderGeometry(fr * 1.1, fr, 0.012, 12), "#15191c", { x: fx, y: fy + fh });
    funnel = [fx, fy + fh + 0.01, 0];
  }
  // lifebuoys on the cabin sides, a flag at the stern, a mast light up front
  for (const sg of [-1, 1]) p.add(new THREE.TorusGeometry(0.016, 0.006, 6, 12), "#f26b1d", { x: cabX - cabLen * 0.3, y: 0.11, z: sg * (wd * 0.35 + 0.004) });
  p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.09, 4), "#f4f4f4", { x: -len / 2 + 0.02, y: 0.1 });
  p.add(new THREE.BoxGeometry(0.05, 0.032, 0.004), "#005bac", { x: -len / 2 - 0.006, y: 0.13 });
  p.add(new THREE.BoxGeometry(0.05, 0.007, 0.005), "#ffcd00", { x: -len / 2 - 0.006, y: 0.13 });
  p.add(new THREE.BoxGeometry(0.008, 0.032, 0.005), "#ffcd00", { x: -len / 2 + 0.002, y: 0.13 });
  p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4), "#f4f4f4", { x: len * 0.3, y: 0.11 });
  const out = {
    body: p.merge(), glass: glass.merge(),
    lamps: [[len * 0.3, 0.155, 0], [len / 2 + 0.01, 0.06, 0]], tails: [[-len / 2 - 0.01, 0.08, 0]],
    spark: null, funnel,
  };
  sectionCache.set(key, out);
  return out;
}
const jointCache = new Map();
export function jointGeo(model, kind = model.shape.joints) {
  const ck = model.id + "|" + kind;
  if (jointCache.has(ck)) return jointCache.get(ck);
  const S = { ...model.shape, joints: kind };
  const p = parts();
  if (S.joints === "coupler") {
    p.add(Box(0.07, 0.022, 0.035), DARK, { y: S.floor + 0.03 });
    p.add(Box(0.06, S.height * 0.7, S.wd * 0.34), "#3a4045", { y: S.floor + S.height * 0.45 });
    for (const z of [-0.035, 0.035]) p.add(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 5), "#15191c", { y: S.floor + 0.055, z, rz: Math.PI / 2 }); // jumper cables
  } else if (S.joints === "gangway") {
    p.add(bodyGeo(S, 0.06, [], () => model.colors.body, 0.96), model.colors.body, {});
    for (const x of [-0.014, 0.014]) p.add(bodyGeo(S, 0.018, [], () => "#2b3035", 0.975), "#2b3035", { x });
  } else {
    // concertina bellows, following the body's rounded shape
    for (let k = 0; k < 5; k++) p.add(bodyGeo(S, 0.018, [], () => "#000", k % 2 ? 0.86 : 0.82), k % 2 ? "#2b3035" : "#3d444a", { x: -0.024 + k * 0.012 });
    p.add(Box(0.06, 0.02, S.wd * 0.7), DARK, { y: S.floor + 0.01 });
  }
  const g = p.merge();
  jointCache.set(ck, g);
  return g;
}
