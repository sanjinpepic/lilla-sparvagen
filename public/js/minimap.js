// minimap
import { W, H, DISTRICTS } from "./map.js";
import * as G from "./world.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createMinimap(ctx) {
// ---------------------------------------------------------------- minimap
const mini = ctx.$("minimap");
const mctx = mini.getContext("2d");
const MS = mini.width / W; // pixels per tile
let miniBase = null;
function buildMinimapBase() {
  if (!ctx.st) return;
  miniBase = document.createElement("canvas");
  miniBase.width = mini.width;
  miniBase.height = mini.height;
  const c = miniBase.getContext("2d");
  c.fillStyle = "#6cc3e6";
  c.fillRect(0, 0, mini.width, mini.height);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = G.idx(x, y);
    const d = DISTRICTS[ctx.st.grid[i]];
    if (!d) { if (ctx.st.zone[i] === 1) { c.fillStyle = "#9aa0a3"; c.fillRect(x * MS, y * MS, MS, MS); } continue; }
    c.fillStyle = !G.isOpenDistrict(ctx.st, ctx.st.grid[i]) ? ((x + y) % 2 ? "#e4e9ec" : "#dbe1e5") : ctx.st.zone[i] === 1 ? "#b9bcbc" : d.kind === "park" || ctx.st.zone[i] === 3 ? "#8cc46f" : d.kind === "city" || d.kind === "old" || d.kind === "modern" ? "#e2cfa9" : "#b5d79b";
    c.fillRect(x * MS, y * MS, MS, MS);
  }
  // track
  c.strokeStyle = "#47515a";
  c.lineWidth = 1.2;
  c.beginPath();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = ctx.st.track[G.idx(x, y)];
    if (!(t & G.HAS)) continue;
    const cx = (x + 0.5) * MS, cy = (y + 0.5) * MS;
    if (t & G.E) { c.moveTo(cx, cy); c.lineTo(cx + MS, cy); }
    if (t & G.S) { c.moveTo(cx, cy); c.lineTo(cx, cy + MS); }
  }
  c.stroke();
}
function drawMinimap() {
  if (!ctx.st || !miniBase) return;
  mctx.drawImage(miniBase, 0, 0);
  // lines
  mctx.lineWidth = 2.4;
  mctx.lineJoin = mctx.lineCap = "round";
  for (const l of ctx.st.lines) {
    if (!l.path) continue;
    mctx.strokeStyle = l.color;
    mctx.beginPath();
    l.path.forEach(([x, y], k) => (k ? mctx.lineTo((x + 0.5) * MS, (y + 0.5) * MS) : mctx.moveTo((x + 0.5) * MS, (y + 0.5) * MS)));
    mctx.stroke();
  }
  // stations
  for (const s of ctx.st.stations) {
    mctx.fillStyle = "#fff";
    mctx.strokeStyle = "#1f2c39";
    mctx.lineWidth = 1;
    mctx.beginPath();
    mctx.arc((s.x + 0.5) * MS, (s.y + 0.5) * MS, (s.tier ?? 0) > 0 ? 3 : 2.2, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
  // vehicles
  for (const v of ctx.st.vehicles) {
    if (v.depot) continue;
    const p = G.vehiclePosition(ctx.st, v);
    if (!p) continue;
    mctx.fillStyle = G.lineById(ctx.st, v.line)?.color ?? "#000";
    mctx.fillRect((p.x + 0.5) * MS - 1.6, (p.y + 0.5) * MS - 1.6, 3.2, 3.2);
  }
  // what the camera sees
  const fp = ctx.R.footprint();
  mctx.strokeStyle = "#ffffff";
  mctx.lineWidth = 1.6;
  mctx.beginPath();
  fp.forEach(([x, y], k) => (k ? mctx.lineTo(x * MS, y * MS) : mctx.moveTo(x * MS, y * MS)));
  mctx.closePath();
  mctx.stroke();
  ctx.$("miniCompass").style.transform = `rotate(${-ctx.R.heading()}rad)`;
}
function miniJump(e, smooth) {
  const r = mini.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W - 0.5, y = ((e.clientY - r.top) / r.height) * H - 0.5;
  ctx.R.flyTo(x, y, null, smooth ? 450 : 1);
}
mini.addEventListener("pointerdown", (e) => { mini.setPointerCapture(e.pointerId); mini._drag = true; miniJump(e, true); });
mini.addEventListener("pointermove", (e) => { if (mini._drag) miniJump(e, false); });
mini.addEventListener("pointerup", () => (mini._drag = false));

  return {
    buildMinimapBase,
    drawMinimap,
  };
}
