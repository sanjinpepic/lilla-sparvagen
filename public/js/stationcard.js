// The station card: a small card beside a station you click on the map, the way city builders do
// it. The numbers that matter as icons, the lines that call there, the platform each line uses,
// and the few things you do often (upgrade, plan a trip). "More" opens the full Station page.
import * as G from "./world.js";
import { icon } from "./icons.js";
import { play } from "./audio.js";

/** `ctx`: $, st, R, esc, kr, runAct (the panels' button actions), setTab, openLinePage, renderPanel, syncLabels. */
export function createStationCard(ctx) {
  let id = null, lastHtml = "", lastFill = 0;
  const card = document.createElement("div");
  card.className = "stCard board";
  card.hidden = true;
  card.setAttribute("role", "dialog");
  document.body.appendChild(card);

  function html(s) {
    const st = ctx.st, lvl = G.stationLevel(s), tier = s.tier ?? 0, next = G.STATION_LEVELS[tier + 1];
    const n = s.waiting.length, full = n / Math.max(1, lvl.cap);
    const grumpy = s.waiting.filter((p) => st.t - p.t0 > lvl.patience * 0.65).length;
    const lines = G.linesAtStation(st, s.id);
    const stat = (ic, v, tip, cls = "") => `<span class="scStat ${cls}" title="${ctx.esc(tip)}">${icon(ic, 15)}<b>${v}</b></span>`;
    const lock = next?.grand ? G.grandLock(st, s) : null;
    const levelPick = ({ l, k }) => {
      const opts = G.stopLevelOptions(st, l, k);
      if (!opts.length) return "";
      const pinned = l.pinLevel?.[G.groupOf(st, s.id)];
      const seg = (v, label, on, tip) => `<button type="button" class="seg${on ? " on" : ""}" data-sclevel="${l.id}:${k}:${v}" title="${ctx.esc(tip)}">${ctx.esc(label)}</button>`;
      return `<span class="segs">${seg("auto", "Auto", pinned == null, "The line picks the shortest way")}${opts.map((o) => seg(o.level, o.name, pinned === o.level, o.exists ? `Line ${l.number} stops on the ${o.name.toLowerCase()} platform` : `Builds a ${o.name.toLowerCase()} platform: ${ctx.kr(o.cost)}`)).join("")}</span>`;
    };
    return `<button class="scX" type="button" data-sc="close" aria-label="Close">${icon("close", 15)}</button>
      <div class="scHead"><b class="scName">${ctx.esc(s.name)}</b>${s.under ? `<span class="tBadge" title="Underground">T</span>` : ""}<span class="tierBadge t${tier}">${ctx.esc(lvl.name)}</span></div>
      <div class="scStats">
        ${stat("people", `${n}<small>/${lvl.cap}</small>`, "Waiting now / room on the platforms", full > 0.85 ? "bad" : full > 0.55 ? "warn" : "")}
        ${grumpy ? stat("frown", grumpy, "Grumpy: waited too long", "bad") : ""}
        ${stat("home", s.res, "People living nearby")}
        ${stat("briefcase", s.jobs, "Jobs and sights nearby")}
        ${stat("check", s.served, "Passengers dropped off here")}
      </div>
      <div class="scLines">${lines.length ? (() => {
        // the lines with a choice of platform get a row each; the rest share one row of chips
        const chip = (l) => `<button type="button" class="chip" style="background:${l.color}" data-scline="${l.id}" title="Open line ${l.number}">${l.number}</button>`;
        const picks = lines.map((q) => [q, levelPick(q)]);
        const plain = picks.filter(([, p]) => !p).map(([q]) => chip(q.l)).join("");
        return picks.filter(([, p]) => p).map(([q, p]) => `<div class="scLine">${chip(q.l)}${p}</div>`).join("") + (plain ? `<div class="scLine wrap">${plain}</div>` : "");
      })() : `<span class="muted">No lines yet: draw one with the Line tool.</span>`}</div>
      <div class="scBtns">
        ${next ? `<button class="btn dark small" type="button" data-act="upgrade" data-station="${s.id}" ${lock || st.money < next.cost ? "disabled" : ""} title="${ctx.esc(lock ?? next.perks[0] ?? "")}">${icon("star", 14)} ${ctx.esc(next.name)} · ${ctx.kr(next.cost)}</button>` : ""}
        <button class="btn ghost small" type="button" data-act="planFrom" data-station="${s.id}" title="Click another stop: the way a rider would go">${icon("route", 14)} Trip</button>
        <button class="btn ghost small" type="button" data-sc="more">More</button>
      </div>`;
  }
  function fill(force = false) {
    const s = id != null && G.headOf(ctx.st, id);
    if (!s) { hide(); return; }
    const h = html(s);
    if (force || h !== lastHtml) { card.innerHTML = h; lastHtml = h; }
    lastFill = performance.now();
  }
  function show(sid) {
    id = G.groupOf(ctx.st, sid);
    card.hidden = false;
    card.classList.remove("in");
    fill(true);
    place();
    void card.offsetWidth; // (restart the pop-in)
    card.classList.add("in");
  }
  function hide() {
    if (card.hidden) return;
    card.hidden = true;
    id = null;
  }
  /** Beside the station on screen, kept inside the window; hidden while the station is off screen. */
  function place() {
    if (card.hidden || id == null) return;
    const ps = G.platformsOf(ctx.st, id);
    if (!ps.length) { hide(); return; }
    const cx = ps.reduce((a, p) => a + p.x, 0) / ps.length, cy = ps.reduce((a, p) => a + p.y, 0) / ps.length;
    const p = ctx.R.project(cx, cy, 0.4);
    card.style.visibility = p.visible ? "" : "hidden";
    const w = card.offsetWidth, h = card.offsetHeight, pad = 12;
    const panel = ctx.$("panel").getBoundingClientRect();
    const right = panel.width && !ctx.$("panel").classList.contains("collapsed") ? panel.left - pad : innerWidth - pad;
    let x = p.x + 28, y = p.y - h / 2;
    if (x + w > right) x = p.x - 28 - w; // the other side, clear of the panel
    x = Math.max(pad, Math.min(x, innerWidth - w - pad));
    y = Math.max(72, Math.min(y, innerHeight - h - 96));
    card.style.left = `${Math.round(x)}px`;
    card.style.top = `${Math.round(y)}px`;
  }
  /** Each frame: follow the station; refresh the numbers about once a second (not while you're on it). */
  function update() {
    if (card.hidden) return;
    if (performance.now() - lastFill > 1000 && !card.matches(":hover")) fill();
    place();
  }

  card.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || id == null) return;
    if (b.dataset.sc === "close") { play("click"); hide(); ctx.deselect(); return; }
    if (b.dataset.sc === "more") { play("click"); ctx.setTab("info"); hide(); return; }
    if (b.dataset.scline) { play("click"); ctx.setTab("lines"); ctx.openLinePage(Number(b.dataset.scline)); return; }
    if (b.dataset.sclevel) {
      const [lid, k, v] = b.dataset.sclevel.split(":");
      ctx.checkpoint("platform level");
      const r = G.setStopLevel(ctx.st, Number(lid), Number(k), v === "auto" ? null : Number(v));
      if (r.ok) { play("click"); ctx.R.rebuildStations(); ctx.R.rebuildTrack(); ctx.syncLabels(true); }
      else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
      fill(true);
      return;
    }
    if (b.dataset.act) { ctx.runAct(b); fill(true); }
  });

  return { show, hide, update, get id() { return id; } };
}
