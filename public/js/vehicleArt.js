// Side-view drawings of vehicles for the shop, from the same shapes as the 3D models.
import { consistLength, noseProfile, noseReach, colorOf } from "./fleet.js";

/** Side-view drawing of a vehicle, built from its catalog entry. */
export function vehicleSvg(m) {
  if (m.kind === "ferry") return boatSvg(m);
  const W = 240, RAIL = 60;
  const S0 = m.shape;
  const prof0 = noseProfile(S0);
  const cabs = m.sections.filter((s) => s.cab).length ? 2 : 0;
  const total = consistLength(m) + S0.noseLen * cabs;
  const k = Math.min(150, (W - 14) / total);
  const Y = (y) => (RAIL - y * k).toFixed(1);
  const out = [];
  // draw tail first so the leading cab (cab +1) ends up on the right, nose pointing right
  const order = [...m.sections].reverse();
  let x = (W - total * k) / 2 + (order[0].cab ? S0.noseLen * k : 0);
  const nosePath = (prof, x0, e) => prof.map(([u, y], i) => `${i ? "L" : "M"}${(x0 + e * u * k).toFixed(1)} ${Y(y)}`).join(" ") + "Z";
  order.forEach((sec, i) => {
    const S = { ...S0, ...(sec.shape ?? {}) }, c = { ...m.colors, ...(sec.colors ?? {}) };
    const prof = sec.shape ? noseProfile(S) : prof0;
    const f = S.floor, h = S.height, top = f + h;
    const loco = sec.role === "loco";
    const w = sec.len * k;
    // running gear
    const bogie = (bx) => {
      out.push(`<rect x="${bx - 8}" y="${Y(f) }" width="16" height="${(f * k).toFixed(1)}" fill="#2a2f33"/>`);
      for (const dx of [-5, 5]) out.push(`<circle cx="${bx + dx}" cy="${RAIL - 3}" r="${S.bogies === "rubber" ? 4 : 3.2}" fill="${S.bogies === "rubber" ? "#111315" : "#4a4f54"}"/>`);
    };
    if (S.bogies === "single") bogie(x + w / 2);
    else if (S.bogies === "hidden") out.push(`<rect x="${x}" y="${Y(f + 0.02)}" width="${w}" height="${((f + 0.02) * k).toFixed(1)}" fill="#2e3338"/>`);
    else if (!sec.short) for (const fx of sec.len > 0.5 ? [0.18, 0.82] : [0.5]) bogie(x + fx * w);
    // body, two-tone
    const belt = f + h * (S.belt ?? 1);
    out.push(`<rect x="${x}" y="${Y(top)}" width="${w}" height="${(h * k).toFixed(1)}" rx="2.5" fill="${c.body}"/>`);
    if (belt < top - 0.01) out.push(`<rect x="${x}" y="${Y(top)}" width="${w}" height="${((top - belt) * k).toFixed(1)}" rx="2.5" fill="${c.upper}"/>`);
    // windows
    const band = (y0, y1) => {
      out.push(`<rect x="${x + 2}" y="${Y(y1)}" width="${w - 4}" height="${((y1 - y0) * k).toFixed(1)}" fill="${c.window}"/>`);
      const n = Math.max(2, Math.round(sec.len / 0.12));
      for (let j = 1; j < n; j++) out.push(`<rect x="${(x + 2 + (j * (w - 4)) / n - 0.6).toFixed(1)}" y="${Y(y1)}" width="1.2" height="${((y1 - y0) * k).toFixed(1)}" fill="${c.upper}"/>`);
    };
    if (loco) {
      for (const fx of [0.08, 0.92]) out.push(`<rect x="${(x + fx * w - 3).toFixed(1)}" y="${Y(f + h * 0.86)}" width="6" height="${(h * 0.28 * k).toFixed(1)}" rx="1" fill="${c.window}"/>`);
      for (let j = 0; j < 4; j++) out.push(`<rect x="${(x + w * (0.25 + j * 0.13)).toFixed(1)}" y="${Y(f + h * 0.82)}" width="${(w * 0.1).toFixed(1)}" height="${(h * 0.32 * k).toFixed(1)}" fill="#000" opacity="0.35"/>`);
    } else if (S.windows === "separate") {
      const n = Math.max(2, Math.round(sec.len / 0.085));
      for (let j = 0; j < n; j++) {
        const wx = x + (j + 0.15) * (w / n);
        out.push(`<rect x="${wx.toFixed(1)}" y="${Y(f + h * 0.87)}" width="${((w / n) * 0.7).toFixed(1)}" height="${(h * 0.3 * k).toFixed(1)}" rx="1" fill="${c.window}"/>`);
      }
    } else if (S.windows === "double") { band(f + h * 0.26, f + h * 0.46); band(f + h * 0.64, f + h * 0.84); }
    else if (S.windows === "tall") band(f + h * 0.38, f + h * 0.86);
    else band(f + h * 0.5, f + h * 0.82);
    for (const s of S.stripes ?? []) out.push(`<rect x="${x}" y="${Y(f + h * (s.y + s.h))}" width="${w}" height="${(h * s.h * k).toFixed(1)}" fill="${colorOf(m, s.color)}"/>`);
    if (S.roofBand) out.push(`<rect x="${x}" y="${Y(top)}" width="${w}" height="${(0.035 * k).toFixed(1)}" fill="${S.roofBand}"/>`);
    // doors
    for (const fx of loco ? [] : sec.short ? [0.5] : S.doors ?? []) {
      const dh = Math.min(h * 0.82, 0.26);
      out.push(`<rect x="${(x + fx * w - 0.042 * k).toFixed(1)}" y="${Y(f + dh)}" width="${(0.085 * k).toFixed(1)}" height="${(dh * k).toFixed(1)}" fill="${c.door ?? c.stripe}"/>`);
      out.push(`<rect x="${(x + fx * w - 0.035 * k).toFixed(1)}" y="${Y(f + dh * 0.87)}" width="${(0.07 * k).toFixed(1)}" height="${(dh * 0.5 * k).toFixed(1)}" fill="${c.window}" opacity="0.85"/>`);
    }
    // roof and collector
    if (S.roof === "clerestory") out.push(`<rect x="${x + w * 0.14}" y="${Y(top + 0.05)}" width="${w * 0.72}" height="${(0.05 * k).toFixed(1)}" fill="${c.roof}"/>`);
    out.push(`<rect x="${x + 1}" y="${Y(top + 0.02)}" width="${w - 2}" height="${(0.02 * k).toFixed(1)}" rx="1" fill="${c.roof}"/>`);
    const cx = x + w / 2, ry = +Y(top + 0.02);
    if (sec.panto && S.collector === "panto") out.push(`<path d="M${cx - 6} ${ry} L${cx + 3} ${ry - 8} L${cx - 2} ${ry - 15}" stroke="#3b4248" stroke-width="1.6" fill="none"/><line x1="${cx - 8}" y1="${ry - 15}" x2="${cx + 4}" y2="${ry - 15}" stroke="#3b4248" stroke-width="1.8"/>`);
    if (sec.panto && S.collector === "bow") out.push(`<path d="M${cx - 6} ${ry} L${cx} ${ry - 13} L${cx + 6} ${ry}" stroke="#3b4248" stroke-width="1.6" fill="none"/><line x1="${cx - 3}" y1="${ry - 13}" x2="${cx + 3}" y2="${ry - 13}" stroke="#3b4248" stroke-width="2.4"/>`);
    if (sec.panto && S.collector === "pole") out.push(`<line x1="${cx}" y1="${ry}" x2="${cx - 0.38 * k}" y2="${ry - 0.2 * k}" stroke="#3b4248" stroke-width="1.5"/><circle cx="${cx - 0.38 * k}" cy="${ry - 0.2 * k}" r="1.8" fill="#3b4248"/>`);
    // cab noses, drawn from the same outline as the 3D model
    for (const e of sec.cab === 2 ? [1, -1] : sec.cab ? [sec.cab] : []) {
      const x0 = e > 0 ? x + w : x;
      out.push(`<path d="${nosePath(prof, x0, e)}" fill="${c.front}"/>`);
      const from = f + h * (S.ws ?? 0.5), to = top - 0.025;
      const pts = prof.filter(([, y]) => y >= from - 0.01 && y <= to + 0.01);
      if (pts.length >= 2) out.push(`<polyline points="${pts.map(([u, y]) => `${(x0 + e * (u + 0.006) * k).toFixed(1)},${Y(y)}`).join(" ")}" stroke="${S.nose === "vintage" ? c.window : c.mask ?? "#1b2730"}" stroke-width="${S.nose === "vintage" ? 3 : 4.5}" fill="none" stroke-linejoin="round"/>`);
      const ly = f + h * (S.lights === "eyes" ? 0.32 : 0.16);
      out.push(`<circle cx="${(x0 + e * (noseReach(prof, ly) + 0.004) * k).toFixed(1)}" cy="${Y(ly)}" r="${S.lights === "eyes" ? 2.6 : 1.7}" fill="#fff4c2"/>`);
    }
    x += w;
    if (i < m.sections.length - 1) {
      const g = m.gap * k;
      const full = S.joints === "gangway";
      out.push(`<rect x="${x}" y="${Y(f + h * (full ? 0.96 : 0.86))}" width="${g}" height="${(h * (full ? 0.94 : 0.76) * k).toFixed(1)}" fill="${full ? c.body : "#3a4045"}"/>`);
      x += g;
    }
  });
  return `<svg viewBox="0 0 ${W} 66" width="100%" height="66" aria-hidden="true"><rect x="0" y="${RAIL}" width="${W}" height="2.5" fill="#b9b2a5"/>${out.join("")}</svg>`;
}

/** Side view of a ferry, from the same proportions as the 3D boat: bow to the right, sitting in the water. */
function boatSvg(m) {
  const W = 240, WL = 47, S = m.shape, c = m.colors, len = m.sections[0].len;
  const k = Math.min(130, (W - 30) / len);
  const X = (u) => (W / 2 + u * k).toFixed(1), Y = (y) => (WL - y * k).toFixed(1), D = (d) => (d * k).toFixed(1);
  const rect = (x0, y0, x1, y1, fill, rx = 0) => `<rect x="${X(x0)}" y="${Y(y1)}" width="${D(x1 - x0)}" height="${D(y1 - y0)}"${rx ? ` rx="${rx}"` : ""} fill="${fill}"/>`;
  const out = [];
  const L = len / 2;
  // hull: square stern on the left, a raked bow on the right, half under water
  out.push(`<path d="M${X(-L)} ${Y(0.05)} L${X(L * 0.62)} ${Y(0.05)} Q${X(L * 0.92)} ${Y(0.05)} ${X(L + 0.02)} ${Y(0.06)} L${X(L * 0.86)} ${Y(-0.04)} L${X(-L + 0.02)} ${Y(-0.04)} Z" fill="${c.hull}"/>`);
  out.push(rect(-L, 0.036, L * 0.9, 0.05, c.stripe));
  // railing along the deck
  out.push(`<line x1="${X(-L * 0.86)}" y1="${Y(0.1)}" x2="${X(L * 0.5)}" y2="${Y(0.1)}" stroke="#f4f4f4" stroke-width="1"/>`);
  for (let i = 0; i < 7; i++) out.push(`<line x1="${X(-L * 0.86 + i * len * 0.1)}" y1="${Y(0.1)}" x2="${X(-L * 0.86 + i * len * 0.1)}" y2="${Y(0.05)}" stroke="#f4f4f4" stroke-width="0.8"/>`);
  const modern = S.boat === "modern";
  const cabLen = modern ? len * 0.6 : len * 0.46, cabX = modern ? -len * 0.04 : -len * 0.1;
  const c0 = cabX - cabLen / 2, c1 = cabX + cabLen / 2;
  // cabin with its band of windows, and the roof
  out.push(rect(c0, 0.055, c1, 0.155, c.body, 3));
  out.push(rect(c0 + 0.01, 0.099, c1 - 0.01, 0.137, c.window));
  const n = Math.max(3, Math.round(cabLen / 0.07));
  for (let j = 1; j < n; j++) out.push(rect(c0 + 0.01 + (j * (cabLen - 0.02)) / n - 0.002, 0.099, c0 + 0.01 + (j * (cabLen - 0.02)) / n + 0.002, 0.137, c.body));
  out.push(rect(cabX - cabLen * 0.55, 0.153, cabX + cabLen * 0.55, 0.171, c.roof, 2));
  // lifebuoy on the cabin side
  out.push(`<circle cx="${X(cabX - cabLen * 0.3)}" cy="${Y(0.08)}" r="${D(0.016)}" fill="none" stroke="#f26b1d" stroke-width="${D(0.009)}"/>`);
  if (modern) {
    const wx = cabX + cabLen * 0.22;
    out.push(rect(wx - 0.07, 0.17, wx + 0.07, 0.22, c.body, 2));
    out.push(rect(wx - 0.065, 0.187, wx + 0.065, 0.213, c.window));
    out.push(`<line x1="${X(cabX - cabLen * 0.2)}" y1="${Y(0.17)}" x2="${X(cabX - cabLen * 0.2)}" y2="${Y(0.24)}" stroke="#d9dde0" stroke-width="1.2"/>`);
  } else {
    const wx = cabX + cabLen * 0.36;
    out.push(rect(wx - 0.045, 0.165, wx + 0.045, 0.225, c.body, 2));
    out.push(rect(wx - 0.04, 0.193, wx + 0.04, 0.217, c.window));
    const tall = S.boat === "steam", fr = tall ? 0.03 : 0.04, fh = tall ? 0.16 : 0.08, fx = cabX - cabLen * 0.05, fy = 0.17;
    out.push(rect(fx - fr, fy, fx + fr, fy + fh, c.funnel));
    out.push(rect(fx - fr, fy + fh * 0.72 - 0.009, fx + fr, fy + fh * 0.72 + 0.009, c.band));
    if (tall) out.push(rect(fx - fr * 1.15, fy + fh - 0.006, fx + fr * 1.15, fy + fh + 0.006, "#15191c"));
  }
  // flag at the stern, mast light at the bow
  out.push(`<line x1="${X(-L + 0.02)}" y1="${Y(0.05)}" x2="${X(-L + 0.02)}" y2="${Y(0.15)}" stroke="#f4f4f4" stroke-width="1"/>`);
  out.push(rect(-L - 0.03, 0.115, -L + 0.02, 0.147, "#005bac"));
  out.push(rect(-L - 0.03, 0.127, -L + 0.02, 0.135, "#ffcd00"));
  out.push(rect(-L - 0.012, 0.115, -L - 0.004, 0.147, "#ffcd00"));
  out.push(`<line x1="${X(len * 0.3)}" y1="${Y(0.07)}" x2="${X(len * 0.3)}" y2="${Y(0.15)}" stroke="#f4f4f4" stroke-width="1"/>`);
  out.push(`<circle cx="${X(len * 0.3)}" cy="${Y(0.152)}" r="1.6" fill="#fff4c2"/>`);
  // water in front of the hull, with a little wave line
  const water = `<rect x="0" y="${WL + 3}" width="${W}" height="${66 - WL - 3}" fill="#7fb6d8" opacity="0.85"/><path d="M0 ${WL + 3} ${Array.from({ length: 13 }, (_, i) => `Q${i * 20 + 5} ${WL + 1} ${i * 20 + 10} ${WL + 3} T${i * 20 + 20} ${WL + 3}`).join(" ")}" fill="none" stroke="#e8f4fb" stroke-width="1.2"/>`;
  return `<svg viewBox="0 0 ${W} 66" width="100%" height="66" aria-hidden="true">${out.join("")}${water}</svg>`;
}
