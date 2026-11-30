// The network map: your lines drawn as a clean transit diagram, the way SL and Västtrafik draw
// theirs. Stations sit where they are in the city, the routes between them are straightened to
// 90° and 45°, lines that share a stretch run side by side, interchanges get a white capsule, and
// the water is shaded so the city is recognisable. It opens in a card and downloads as an SVG.
import * as G from "./world.js";
import { W, H } from "./map.js";
import { icon } from "./icons.js";

const S = 12; // pixels per tile
const GAP = 4.2; // between lines sharing a stretch

/** Built once in main; `ctx` reads the game's live state. */
export function createNetMap(ctx) {
  const esc = (s) => ctx.esc(s);

  /** The diagram as an SVG string. */
  function svgOf(st, night = false) {
    // the night network: the lines that run after 01:00 (all night, or night only), and nothing out of town
    const lines = st.lines.filter((l) => !l.broken && l.stations.length > 1 && (!night || (l.hours !== "day" && !l.intercity)));
    const head = (id) => G.stationById(st, G.groupOf(st, id));
    const stops = new Map(); // group id -> { x, y, name, lines:Set }
    for (const l of lines) for (const id of l.stations) {
      const s = head(id);
      if (!s) continue;
      if (!stops.has(s.id)) stops.set(s.id, { x: s.x, y: s.y, name: s.name, portal: !!s.portal, lines: new Set() });
      stops.get(s.id).lines.add(l.id);
    }
    if (!stops.size) return null;
    // the frame: everything with a margin
    const xs = [...stops.values()].map((q) => q.x), ys = [...stops.values()].map((q) => q.y);
    const x0 = Math.max(0, Math.min(...xs) - 4), x1 = Math.min(W - 1, Math.max(...xs) + 4), y0 = Math.max(0, Math.min(...ys) - 3), y1 = Math.min(H - 1, Math.max(...ys) + 3);
    const px = (x) => (x - x0 + 0.5) * S, py = (y) => (y - y0 + 0.5) * S + 44;
    const width = (x1 - x0 + 1) * S + 140, height = (y1 - y0 + 1) * S + 70;
    // water, in row runs
    let water = "";
    for (let y = y0; y <= y1; y++) {
      let a = -1;
      for (let x = x0; x <= x1 + 1; x++) {
        const wet = x <= x1 && G.isWater(st, y * W + x);
        if (wet && a < 0) a = x;
        if (!wet && a >= 0) { water += `<rect x="${px(a) - S / 2}" y="${py(y) - S / 2}" width="${(x - a) * S}" height="${S + 0.5}"/>`; a = -1; }
      }
    }
    // each stretch between two stops: an elbow, diagonal first, then straight
    const elbow = (a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.min(Math.abs(dx), Math.abs(dy));
      const m = { x: a.x + Math.sign(dx) * d, y: a.y + Math.sign(dy) * d };
      return d && (m.x !== b.x || m.y !== b.y) ? [a, m, b] : [a, b];
    };
    const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const share = new Map();
    for (const l of lines) {
      const ids = l.stations.map((id) => head(id)?.id).filter((v) => v != null);
      for (let k = 1; k < ids.length; k++) { const kk = key(ids[k - 1], ids[k]); if (!share.has(kk)) share.set(kk, []); if (!share.get(kk).includes(l.id)) share.get(kk).push(l.id); }
      if (l.loop && ids.length > 2) { const kk = key(ids[ids.length - 1], ids[0]); if (!share.has(kk)) share.set(kk, []); if (!share.get(kk).includes(l.id)) share.get(kk).push(l.id); }
    }
    const paths = lines.map((l) => {
      const ids = l.stations.map((id) => head(id)?.id).filter((v) => v != null);
      if (l.loop && ids.length > 2) ids.push(ids[0]);
      const intercity = !!l.intercity;
      let d = "";
      for (let k = 1; k < ids.length; k++) {
        const a = stops.get(ids[k - 1]), b = stops.get(ids[k]);
        const users = share.get(key(ids[k - 1], ids[k])) ?? [l.id];
        // the same side for everyone sharing it, whichever way they run
        const flip = ids[k - 1] > ids[k] ? -1 : 1;
        const off = (users.indexOf(l.id) - (users.length - 1) / 2) * GAP * flip;
        const pts = elbow(a, b);
        for (let j = 1; j < pts.length; j++) {
          const p = pts[j - 1], q = pts[j], len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
          const nx = -(q.y - p.y) / len, ny = (q.x - p.x) / len;
          const ax = px(p.x) + nx * off, ay = py(p.y) + ny * off, bx = px(q.x) + nx * off, by = py(q.y) + ny * off;
          d += `${d ? "L" : "M"}${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`;
        }
      }
      const w = l.bus ? 3 : l.ferry ? 3 : 5;
      const dash = intercity ? ' stroke-dasharray="10 5"' : l.ferry ? ' stroke-dasharray="2 6"' : "";
      return `<path d="${d}" stroke="${intercity ? "#6b7480" : l.color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
    }).join("");
    // stations: a white dot ringed in black, a capsule where lines meet; names beside them
    // names: interchanges first, each at the first of right, left, above, below that's clear
    const boxes = [...stops.values()].map((s) => ({ x0: px(s.x) - 7, y0: py(s.y) - 7, x1: px(s.x) + 7, y1: py(s.y) + 7 }));
    // a numbered badge at each end of a line
    const badges = lines.filter((l) => !l.intercity).map((l) => {
      const ids = l.stations.map((id) => head(id)?.id).filter((v) => v != null);
      return [...new Set([ids[0], ids[ids.length - 1]])].map((id, k) => {
        const s = stops.get(id);
        const dx = k ? 12 : -12;
        boxes.push({ x0: px(s.x) + dx - 9, y0: py(s.y) - 22, x1: px(s.x) + dx + 9, y1: py(s.y) - 8 });
        return `<g transform="translate(${px(s.x) + dx - 9} ${py(s.y) - 22})"><rect width="18" height="14" rx="3" fill="${l.color}"/><text x="9" y="10.5" text-anchor="middle" class="badge">${esc(String(l.number))}</text></g>`;
      }).join("");
    }).join("");
    const hits = (b) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    const order = [...stops.values()].sort((a, b) => b.lines.size - a.lines.size);
    const labels = order.map((s) => {
      const big = s.lines.size > 1, w = s.name.length * (big ? 6.6 : 5.7), h = big ? 12 : 11, x = px(s.x), y = py(s.y);
      const spots = [
        { tx: x + 9, ty: y + 4, anchor: "start", b: { x0: x + 8, y0: y - 6, x1: x + 9 + w, y1: y + 6 } },
        { tx: x - 9, ty: y + 4, anchor: "end", b: { x0: x - 9 - w, y0: y - 6, x1: x - 8, y1: y + 6 } },
        { tx: x, ty: y - 10, anchor: "middle", b: { x0: x - w / 2, y0: y - 10 - h, x1: x + w / 2, y1: y - 8 } },
        { tx: x, ty: y + 18, anchor: "middle", b: { x0: x - w / 2, y0: y + 8, x1: x + w / 2, y1: y + 8 + h } },
        { tx: x + 9, ty: y - 8, anchor: "start", b: { x0: x + 8, y0: y - 18, x1: x + 9 + w, y1: y - 6 } },
        { tx: x + 9, ty: y + 16, anchor: "start", b: { x0: x + 8, y0: y + 6, x1: x + 9 + w, y1: y + 18 } },
        { tx: x - 9, ty: y - 8, anchor: "end", b: { x0: x - 9 - w, y0: y - 18, x1: x - 8, y1: y - 6 } },
        { tx: x - 9, ty: y + 16, anchor: "end", b: { x0: x - 9 - w, y0: y + 6, x1: x - 8, y1: y + 18 } },
      ];
      // the first clear spot, or else the one that overlaps least
      const overlap = (b) => boxes.reduce((a, o) => a + Math.max(0, Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)) * Math.max(0, Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0)), 0);
      const spot = spots.find((q) => !hits(q.b)) ?? spots.reduce((best, q) => (overlap(q.b) < overlap(best.b) ? q : best));
      boxes.push(spot.b);
      return `<text x="${spot.tx.toFixed(1)}" y="${spot.ty.toFixed(1)}" text-anchor="${spot.anchor}" class="${big ? "name big" : "name"}${s.portal ? " portal" : ""}">${esc(s.name)}</text>`;
    }).join("");
    const dots = [...stops.values()].map((s) => {
      const big = s.lines.size > 1;
      return `<circle cx="${px(s.x)}" cy="${py(s.y)}" r="${big ? 6.5 : 4.2}" fill="#fff" stroke="#1d2329" stroke-width="${big ? 2.4 : 1.8}"/>`;
    }).join("") + labels;
    const legend = lines.filter((l) => !l.intercity).sort((a, b) => String(a.number).localeCompare(String(b.number), "sv", { numeric: true })).map((l, k) => {
      const y = 60 + k * 18;
      const kind = l.ferry ? "Ferry" : l.bus ? "Bus" : st.vehicles.find((v) => v.line === l.id) ? G.VEHICLES[st.vehicles.find((v) => v.line === l.id).type]?.kind ?? "" : "";
      return `<g transform="translate(${width - 128} ${y})"><rect width="18" height="12" rx="3" fill="${l.color}"/><text x="9" y="9.5" text-anchor="middle" class="badge">${esc(String(l.number))}</text><text x="24" y="10" class="legend">${esc(kind ? kind[0].toUpperCase() + kind.slice(1) : "")}</text></g>`;
    }).join("");
    const title = `${G.CITY.name}${night ? " · Nattrafik" : ""} · ${ctx.st.mode === "career" ? G.yearOf(st) : ""}`.replace(/ · $/, "");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="Nunito, Helvetica, Arial, sans-serif">
  <style>
    .name { font-size: 10px; font-weight: 700; fill: #1d2329; paint-order: stroke; stroke: #fbf8f1; stroke-width: 3px; stroke-linejoin: round; }
    .name.big { font-size: 11.5px; font-weight: 800; }
    .name.portal { fill: #6b7480; font-style: italic; }
    .badge { font-size: 9.5px; font-weight: 800; fill: #fff; }
    .legend { font-size: 10px; font-weight: 700; fill: #1d2329; }
    .title { font-size: 20px; font-weight: 800; fill: #1d2329; }
    .sub { font-size: 10px; font-weight: 700; fill: #6b7480; letter-spacing: 0.08em; }
  </style>
  <rect width="${width}" height="${height}" fill="${night ? "#16202b" : "#fbf8f1"}"/>
  <g fill="${night ? "#22344a" : "#d6e8f0"}">${water}</g>${night ? "<style>.name{fill:#f4f1ea;stroke:#16202b}.title,.legend{fill:#f4f1ea}</style>" : ""}
  <text x="14" y="26" class="title">${esc(title)}</text><text x="14" y="38" class="sub">SPÅRKARTA · LILLA SPÅRVÄGEN</text>
  ${paths}${dots}${badges}
  <text x="${width - 128}" y="48" class="sub">LINES</text>${legend}
</svg>`;
  }

  /** Show the map in a card, with a download button. */
  function show(night = false) {
    const svg = svgOf(ctx.st, night);
    if (!svg) { if (night) { ctx.flashHint("No lines run at night yet: set a line to run all night, or night only, on its page."); return; } ctx.flashHint("No lines to draw yet: build a line first."); return; }
    ctx.showCard(`<h2 class="withIcon">${icon(night ? "moon" : "map", 24)} ${night ? "Night network" : "Network map"}</h2>
      <div class="netMap">${svg}</div>`, [
      { label: night ? "Day network" : "Night network", cls: "ghost", icon: night ? "map" : "moon", keep: true, do: () => show(!night) },
      { label: "Download SVG", cls: "ghost", icon: "save", keep: true, do: () => download(svg) },
      { label: "Close", cls: "dark", do: () => {} },
    ], () => {});
    ctx.$("card").classList.add("wide");
  }
  function download(svg) {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `lilla-sparvagen-${G.CITY.id}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { show, svgOf };
}
