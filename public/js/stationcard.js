// The map cards: a small card beside what you click on the map, the way city builders do it.
//   a station: the numbers that matter as icons, the lines that call there, the platform each line
//     uses, and the few things you do often (upgrade, plan a trip); "More" opens the Station page
//   a tram, bus or boat: its line, how full, where it's going, its condition; ride along, sell
//   a line (click its track): how it's doing, its money, one more vehicle, open or edit it
import * as G from "./world.js";
import { icon } from "./icons.js";
import { play } from "./audio.js";

/** `ctx`: $, st, R, esc, kr, runAct (the panels' button actions), setTab, openLinePage, renderPanel, syncLabels,
 * focusLine (the line you're working on, or null), checkpoint, history, updateUndoButtons, flashHint, deselect. */
export function createStationCard(ctx) {
  let id = null, lastHtml = "", lastFill = 0;
  let mode = "station", vid = null, lid = null, at = null; // what the card is about (and where, for a line)
  const card = document.createElement("div");
  card.className = "stCard board";
  card.hidden = true;
  card.setAttribute("role", "dialog");
  document.body.appendChild(card);

  function stationHtml(s) {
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
      ${ctx.platformStepper(s)}
      ${focusHtml(s)}
      ${joinHtml(s)}
      <div class="scBtns">
        ${next ? `<button class="btn dark small" type="button" data-act="upgrade" data-station="${s.id}" ${lock || st.money < next.cost ? "disabled" : ""} title="${ctx.esc(lock ?? next.perks[0] ?? "")}">${icon("star", 14)} ${ctx.esc(next.name)} · ${ctx.kr(next.cost)}</button>` : ""}
        <button class="btn ghost small" type="button" data-act="planFrom" data-station="${s.id}" title="Click another stop: the way a rider would go">${icon("route", 14)} Trip</button>
        <button class="btn ghost small" type="button" data-sc="more">More</button>
      </div>`;
  }
  /** The line you're working on (being edited, or open in the Lines tab), if it calls here: its actions at this stop. */
  function focusHtml(s) {
    const l = ctx.focusLine();
    if (!l) return "";
    const g = G.groupOf(ctx.st, s.id);
    const k = l.stations.findIndex((q) => G.groupOf(ctx.st, q) === g);
    if (k < 0) return `<div class="scFocus"><span class="chip" style="background:${l.color}">${l.number}</span><button class="btn ghost small" type="button" data-sc="add" data-line="${l.id}">${icon("line", 14)} Add to line ${l.number}</button></div>`;
    const split = canSplitAt(l, k);
    return `<div class="scFocus"><span class="chip" style="background:${l.color}">${l.number}</span><button class="btn ghost small" type="button" data-sc="drop" data-line="${l.id}" ${l.stations.length <= 2 ? "disabled" : ""}>${icon("close", 14)} Remove stop</button>${split ? `<button class="btn ghost small" type="button" data-sc="split" data-line="${l.id}" title="A new line runs on from this stop">✂ Split here</button>` : ""}</div>`;
  }
  /** Stations standing right by this one but apart from it: offer to make them one (one name, changes on the spot). */
  function joinHtml(s) {
    const near = ctx.st.stations.filter((q) => G.isHead(q) && q.id !== s.id && G.canJoinStations(ctx.st, s.id, q.id).ok);
    if (!near.length) return "";
    return `<div class="scJoin">${near.slice(0, 3).map((q) => `<button class="btn ghost small" type="button" data-sc="join" data-with="${q.id}" title="One station, called ${ctx.esc(s.name)}: people change between them on the spot">${icon("route", 14)} Join ${ctx.esc(q.name)} as one station</button>`).join("")}</div>`;
  }
  const canSplitAt = (l, k) => !l.loop && !l.intercity && !l.freight && k > 0 && k < l.stations.length - 1;
  /** Take station sid out of line lid (everywhere it calls). */
  function dropFromLine(lid, sid) {
    const l = G.lineById(ctx.st, lid);
    if (!l) return;
    const g = G.groupOf(ctx.st, sid);
    const rest = l.stations.filter((q) => G.groupOf(ctx.st, q) !== g);
    if (rest.length < 2) { play("error"); ctx.flashHint("A line needs at least two stations. Delete the line instead?"); return; }
    ctx.checkpoint("remove a stop");
    const r = G.updateLine(ctx.st, lid, rest, l.loop);
    done(r, `Line ${l.number} doesn't stop at ${G.headOf(ctx.st, sid)?.name ?? "it"} any more.`);
  }
  /** Add station sid to the end of line lid (or before its loop closes). */
  function addToLine(lid, sid) {
    const l = G.lineById(ctx.st, lid);
    if (!l) return;
    ctx.checkpoint("add a stop");
    const r = G.updateLine(ctx.st, lid, [...l.stations, sid], l.loop);
    done(r, `Line ${l.number} runs on to ${G.headOf(ctx.st, sid)?.name ?? "it"} now.`);
  }
  /** Split line lid at station sid: a new line runs on from there. */
  function splitAt(lid, sid) {
    const l = G.lineById(ctx.st, lid);
    if (!l) return;
    const g = G.groupOf(ctx.st, sid);
    const k = l.stations.findIndex((q) => G.groupOf(ctx.st, q) === g);
    if (!canSplitAt(l, k)) { play("error"); ctx.flashHint("Split at a stop between the two ends."); return; }
    ctx.checkpoint("split a line");
    const r = G.splitLine(ctx.st, lid, k);
    done(r, r.ok ? `Line ${r.line.number} runs on from there.` : "");
  }
  function done(r, msg) {
    if (r.ok) { play("build"); ctx.R.rebuildStations(); ctx.R.rebuildTrack(); ctx.syncLabels(true); ctx.renderPanel(); if (msg) ctx.flashHint(msg); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
    if (!card.hidden) fill(true);
  }
  const meter = (f) => `<span class="meter${f > 0.9 ? " hot" : f > 0.7 ? " warm" : ""}"><i style="width:${Math.round(Math.min(1, f) * 100)}%"></i></span>`;
  function vehicleHtml(v) {
    const st = ctx.st, l = G.lineById(st, v.line), m = ctx.MODEL[v.type] ?? ctx.MODEL.tram;
    const cap = G.VEHICLES[v.type]?.cap ?? m.cap, full = v.load.length / Math.max(1, cap), cond = Math.round((v.cond ?? 1) * 100);
    const next = l && !v.depot ? ctx.nextStopOf(v, l) : null;
    const state = v.broken > 0 ? `<span class="scStat bad">${icon("alert", 15)}<b>Broken down</b></span>` : v.depot ? `<span class="scStat">${icon("depot", 15)}<b>${v.trip ? "Leaving the depot" : "In the depot"}</b></span>` : "";
    return `<button class="scX" type="button" data-sc="close" aria-label="Close">${icon("close", 15)}</button>
      <div class="scHead">${l ? `<button type="button" class="chip" style="background:${l.color}" data-scline="${l.id}" title="Open line ${l.number}">${l.number}</button>` : ""}<b class="scName">${ctx.esc(m.short ?? m.name)}</b></div>
      <small class="scSub">${ctx.esc(m.city ?? "")}${l ? ` · ${ctx.esc(ctx.lineSummary(l).name)}` : ""}</small>
      <div class="scStats">
        <span class="scStat wide" title="Aboard / room">${icon("people", 15)}<b>${v.load.length}<small>/${cap}</small></b>${meter(full)}</span>
        <span class="scStat${cond < 50 ? " bad" : cond < 75 ? " warn" : ""}" title="Condition: worn vehicles break down more">${icon("wrench", 15)}<b>${cond}%</b></span>
        ${state}
      </div>
      ${next ? `<div class="scNext"><small>Next stop</small><b>${ctx.esc(G.headOf(st, next.id)?.name ?? next.name)}</b></div>` : ""}
      <div class="scBtns">
        <button class="btn dark small" type="button" data-sc="follow">${icon("camera", 14)} Ride along</button>
        <button class="btn ghost small" type="button" data-sc="cab" title="The driver's seat">${icon("tram", 14)} Cab</button>
        <button class="btn danger small" type="button" data-sc="sell" title="Sell for ${ctx.kr((G.VEHICLES[v.type]?.cost ?? 0) / 2)}">Sell</button>
      </div>`;
  }
  function lineHtml(l) {
    const st = ctx.st, sum = ctx.lineSummary(l), b = sum.books, net = b.fares - b.run;
    const ends = [l.stations[0], l.stations[l.stations.length - 1]].map((q) => ctx.esc(G.headOf(st, q)?.name ?? "?"));
    const others = at ? G.linesThrough(st, at.x, at.y).filter((q) => q.id !== l.id) : [];
    const every = sum.ls ? Math.max(1, Math.round(sum.ls.every)) : null;
    const street = at && st.zone[G.idx(at.x, at.y)] === 1;
    return `<button class="scX" type="button" data-sc="close" aria-label="Close">${icon("close", 15)}</button>
      <div class="scHead"><span class="chip" style="background:${l.color}">${l.number}</span><b class="scName">${sum.name}</b><span class="lrStatus ${sum.status.cls}">${ctx.esc(sum.status.text)}</span></div>
      <small class="scSub">${ends[0]} ${l.loop ? "↻" : "⇄"} ${ends[1]} · ${l.stations.length} stops</small>
      <div class="scStats">
        <span class="scStat" title="Vehicles">${icon(l.ferry ? "boat" : l.bus ? "bus" : "tram", 15)}<b>${sum.vs.length}</b></span>
        ${every ? `<span class="scStat" title="A vehicle every … minutes">${icon("clock", 15)}<b>${every}<small> min</small></b></span>` : ""}
        ${sum.ls ? `<span class="scStat wide" title="How full">${icon("people", 15)}<b>${Math.round(sum.ls.load * 100)}%</b>${meter(sum.ls.load)}</span>` : ""}
        <span class="scStat${net < 0 ? " bad" : ""}" title="${b.week ? "Last week" : "This week so far"}: fares ${ctx.kr(b.fares)}, running ${ctx.kr(b.run)}">${icon("coin", 15)}<b>${net >= 0 ? "+" : "−"}${ctx.krShort(Math.abs(net))}</b></span>
        <span class="scStat" title="Riders a week">${icon("ticket", 15)}<b>${sum.riders >= 10000 ? `${Math.round(sum.riders / 1000)}k` : sum.riders.toLocaleString("sv-SE")}</b></span>
      </div>
      ${others.length ? `<div class="scLine wrap"><small class="muted">Also here:</small>${others.map((q) => `<button type="button" class="chip" style="background:${q.color}" data-scswap="${q.id}" title="Line ${q.number}">${q.number}</button>`).join("")}</div>` : ""}
      <div class="scBtns">
        ${l.intercity || l.freight ? "" : `<button class="btn dark small" type="button" data-act="shop" data-line="${l.id}">${icon("cart", 14)} Add a vehicle</button>`}
        <button class="btn ghost small" type="button" data-scline="${l.id}">Open</button>
        ${l.intercity || l.freight ? "" : `<button class="btn ghost small" type="button" data-sc="edit">${icon("line", 14)} Edit</button>`}
        ${street ? `<button class="btn ghost small" type="button" data-sc="street" title="What kind of street, how busy">${icon("road", 14)} Street</button>` : ""}
      </div>`;
  }
  function fill(force = false) {
    let h;
    if (mode === "vehicle") {
      const v = ctx.st.vehicles.find((q) => q.id === vid);
      if (!v) { hide(); return; }
      h = vehicleHtml(v);
    } else if (mode === "line") {
      const l = G.lineById(ctx.st, lid);
      if (!l) { hide(); return; }
      h = lineHtml(l);
    } else {
      const s = id != null && G.headOf(ctx.st, id);
      if (!s) { hide(); return; }
      h = stationHtml(s);
    }
    if (force || h !== lastHtml) { card.innerHTML = h; lastHtml = h; }
    lastFill = performance.now();
  }
  function show(sid) {
    open("station");
    id = G.groupOf(ctx.st, sid);
    reveal();
  }
  function showVehicle(v) { open("vehicle"); vid = v; reveal(); }
  function showLine(l, tile) { open("line"); lid = l; at = tile ?? null; ctx.lineFocus(l); reveal(); }
  function open(m) {
    if (mode === "line" && lid != null) ctx.lineFocus(null);
    mode = m; id = vid = lid = null;
  }
  // on a phone the card docks as a sheet above the tools, and the board folds away while it's open
  const narrow = () => innerWidth <= 720;
  let foldedForCard = false;
  function reveal() {
    if (narrow() && !ctx.$("panel").classList.contains("collapsed")) { ctx.setCollapsed(true); foldedForCard = true; }
    card.classList.toggle("docked", narrow());
    card.hidden = false;
    card.dataset.mode = mode;
    card.classList.remove("in");
    fill(true);
    place();
    void card.offsetWidth; // (restart the pop-in)
    card.classList.add("in");
  }
  function hide() {
    if (card.hidden) return;
    card.hidden = true;
    open("station");
    if (foldedForCard) { ctx.setCollapsed(false); foldedForCard = false; }
  }
  /** Beside the station on screen, kept inside the window; hidden while the station is off screen. */
  function place() {
    if (card.hidden) return;
    let cx, cy, hgt = 0.4;
    if (mode === "vehicle") {
      const v = ctx.st.vehicles.find((q) => q.id === vid), pos = v && G.vehiclePosition(ctx.st, v);
      if (!pos) { hide(); return; }
      [cx, cy, hgt] = [pos.x, pos.y, 0.6];
    } else if (mode === "line") {
      if (!at) { card.style.visibility = ""; return; }
      [cx, cy] = [at.x, at.y];
    } else {
      const ps = id != null ? G.platformsOf(ctx.st, id) : [];
      if (!ps.length) { hide(); return; }
      cx = ps.reduce((a, p) => a + p.x, 0) / ps.length; cy = ps.reduce((a, p) => a + p.y, 0) / ps.length;
    }
    if (card.classList.contains("docked")) return; // (docked: it stays put)
    const p = ctx.R.project(cx, cy, hgt);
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
    if (!b || card.hidden) return;
    if (b.dataset.sc === "close") { play("click"); const was = mode; hide(); if (was === "station") ctx.deselect(); return; }
    // a vehicle's buttons
    if (b.dataset.sc === "follow" || b.dataset.sc === "cab") { const v = vid; hide(); ctx.startFollow(v); if (b.dataset.sc === "cab") ctx.toggleCab("cab"); return; }
    if (b.dataset.sc === "sell") {
      ctx.checkpoint("sell vehicle");
      const r = G.sellVehicle(ctx.st, vid);
      if (r?.ok === false) { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); return; }
      play("bulldoze"); hide(); ctx.renderPanel(); return;
    }
    // a line's
    if (b.dataset.sc === "edit") { const l = lid; hide(); ctx.setTab("lines"); ctx.openLinePage(l); ctx.startEdit(l); return; }
    if (b.dataset.sc === "street") { const t = at; hide(); ctx.roadInfo(t); return; }
    if (b.dataset.scswap) { play("click"); showLine(Number(b.dataset.scswap), at); return; }
    if (b.dataset.sc === "more") { play("click"); foldedForCard = false; ctx.setTab("info"); hide(); return; }
    if (b.dataset.sc === "drop") { dropFromLine(Number(b.dataset.line), id); return; }
    if (b.dataset.sc === "split") { splitAt(Number(b.dataset.line), id); return; }
    if (b.dataset.sc === "join") {
      ctx.checkpoint("join stations");
      const r = G.joinStations(ctx.st, id, Number(b.dataset.with));
      if (r.ok) { play("build"); ctx.R.rebuildStations(); ctx.syncLabels(true); ctx.renderPanel(); ctx.flashHint(`One station now: ${r.station.name}.`); }
      else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
      fill(true);
      return;
    }
    if (b.dataset.sc === "add") { addToLine(Number(b.dataset.line), id); return; }
    if (b.dataset.scline) { play("click"); if (narrow()) { foldedForCard = false; hide(); } ctx.setTab("lines"); ctx.openLinePage(Number(b.dataset.scline)); return; }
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

  return { show, showVehicle, showLine, hide, update, dropFromLine, splitAt, canSplitAt, get id() { return id; }, get open() { return !card.hidden; } };
}
