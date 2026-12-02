// panels
import * as G from "./world.js";
import { icon, pic } from "./icons.js";
import { DISTRICTS } from "./map.js";
import * as Modes from "./modes.js";
import { MODEL } from "./fleet.js";
import { play } from "./audio.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createPanels(ctx) {
// ---------------------------------------------------------------- panels
/** A page change in the panel slides in (the once-a-second refresh doesn't). dir: 1 deeper, -1 back, 0 another tab. */
function animateBody(dir = 0) {
  const body = ctx.$("tabBody");
  const all = ["pageIn", "pageFwd", "pageBack", "pageTab"];
  body.classList.remove(...all);
  void body.offsetWidth;
  body.classList.add("pageIn", dir > 0 ? "pageFwd" : dir < 0 ? "pageBack" : "pageTab");
  clearTimeout(animateBody.t);
  animateBody.t = setTimeout(() => body.classList.remove(...all), 400); // (or the refresh would replay it)
}
function setTab(t) {
  if (ctx.tab !== t) animateBody(0);
  ctx.tab = t;
  document.querySelectorAll(".tab[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  setCollapsed(false);
  renderPanel();
}
document.querySelectorAll(".tab[data-tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
// the panel's tips (the longer explanations): hidden unless asked for, and remembered
const TIPS_KEY = "lilla.panelTips";
const setTips = (on) => { ctx.$("panel").classList.toggle("tips", on); ctx.$("tipsBtn").setAttribute("aria-pressed", String(on)); try { localStorage.setItem(TIPS_KEY, on ? "1" : "0"); } catch {} };
try { setTips(localStorage.getItem(TIPS_KEY) === "1"); } catch { setTips(false); }
ctx.$("tipsBtn").addEventListener("click", () => { setTips(!ctx.$("panel").classList.contains("tips")); play("click"); });
/** Fold the board down to its tabs (true), open it (false), or flip it (no argument). */
function setCollapsed(on = !ctx.$("panel").classList.contains("collapsed")) {
  const p = ctx.$("panel");
  const was = p.classList.contains("collapsed");
  p.classList.toggle("collapsed", on);
  ctx.$("collapseBtn").textContent = on ? "▴" : "▾";
  ctx.$("collapseBtn").setAttribute("aria-label", on ? "Show panel" : "Hide panel");
  if (was && !on) animateBody(0);
  return on;
}
ctx.$("collapseBtn").addEventListener("click", () => { setCollapsed(); play("click"); });

function renderPanel() {
  if (!ctx.st) return;
  ctx.lastPanel = performance.now();
  const body = ctx.$("tabBody");
  const scroll = body.scrollTop;
  if (ctx.tab === "goals") body.innerHTML = goalsHtml();
  else if (ctx.tab === "lines") body.innerHTML = linesHtml();
  else if (ctx.tab === "stats") body.innerHTML = statsHtml();
  else if (ctx.tab === "city") body.innerHTML = cityHtml();
  else body.innerHTML = infoHtml();
  body.scrollTop = scroll;
}

/** The council's open requests and how much it trusts you. */
function eraHtml() {
  if (ctx.st.mode !== "career") return "";
  const e = G.eraOf(ctx.st);
  const n = G.nextEra(ctx.st);
  return `<div class="growCard"><div class="chartTitle">${icon("calendar", 16)} ${e.year} · ${ctx.esc(e.title)} <span>era ${e.n} of 4</span></div>
    ${n ? `<div class="barLabel"><span>Next: <b>${n.era.year} · ${ctx.esc(n.era.title)}</b></span></div>
      <span class="meter wide"><i style="width:${Math.round(n.progress * 100)}%"></i></span>
      <div class="barLabel small"><span>${Math.min(n.open, n.era.need.open)} / ${n.era.need.open} districts</span><span>${Math.min(n.riders, n.era.need.riders).toLocaleString("sv-SE")} / ${n.era.need.riders.toLocaleString("sv-SE")} riders</span></div>` : '<p class="tip-note">Modern times: every vehicle is yours to buy.</p>'}</div>`;
}

function requestsHtml() {
  if (ctx.st.mode !== "career") return "";
  const trust = ctx.st.trust ?? 50;
  const open = (ctx.st.requests ?? []).filter((q) => q.state === "open");
  const recent = (ctx.st.requests ?? []).filter((q) => q.state !== "open").slice(-2);
  const rows = open.map((q) => {
    const left = q.deadline - ctx.st.t;
    const pr = G.requestProgress(ctx.st, q);
    return `<div class="reqRow"><span class="evEmoji">${pic(q.emoji, 18)}</span><div><b>${ctx.esc(q.title)}</b><small>${hoursText(left)} left · +${ctx.kr(q.reward)}</small>${pr ? `<div class="evBar req"><i style="width:${Math.round(pr.frac * 100)}%"></i><span>${ctx.esc(pr.text)}</span></div>` : ""}</div><button class="btn ghost" data-act="focusReq" data-req="${q.id}" title="Show on the map" aria-label="Show on the map">${icon("search", 16)}</button></div>`;
  }).join("") + recent.map((q) => `<div class="reqRow past"><span class="evEmoji ${q.state}">${q.state === "done" ? icon("check", 18) : icon("close", 18)}</span><div><b>${ctx.esc(q.title)}</b><small>${q.state === "done" ? `+${ctx.kr(q.reward)}` : "missed"}</small></div></div>`).join("");
  return `<div class="growCard"><div class="chartTitle">${icon("bank", 16)} The council <span>trust ${Math.round(trust)}%</span></div>
    <span class="meter wide trust"><i style="width:${trust}%"></i></span>
    <div class="barLabel small"><span>Weekly grant ×${(0.5 + trust / 100).toFixed(2)}</span><span>${trust >= 60 ? "they like you" : trust >= 40 ? "they're watching" : "they're grumbling"}</span></div>
    ${rows || '<p class="tip-note">No requests right now. Once you have a line running, the council will start asking for things.</p>'}</div>`;
}

/** How the city grows: open districts and what opens next. */
function growthHtml() {
  const g = G.growthStatus(ctx.st);
  const rows = g.next.slice(0, 4).map((n) => {
    const f = Math.min(1, n.have / G.OPEN_AT);
    return `<div class="growRow"><div class="growHead"><b>${ctx.esc(DISTRICTS[n.d].name)}</b><span>cover ${Math.round(G.OPEN_AT * 100)}% of ${ctx.esc(DISTRICTS[n.via].name)}</span></div>
      <span class="meter wide${f >= 1 ? " good" : ""}"><i style="width:${f * 100}%"></i></span>
      <div class="barLabel small"><span>${f >= 1 ? `${icon("check", 12)} ` : ""}${Math.round(n.have * 100)}% covered</span><span>needs ${Math.round(G.OPEN_AT * 100)}%</span></div></div>`;
  }).join("");
  return `<div class="growCard"><div class="chartTitle">Your ${ctx.esc(G.CITY.name)} <span>${g.open} of ${g.total} districts</span></div>
    ${rows || '<p class="tip-note">The whole city is on the map. Lagom!</p>'}
    ${rows ? '<div class="tip-note">Stations on a line cover the area around them. Cover enough of a district and its neighbours join the map, across the water too.</div>' : ""}</div>`;
}

function goalsHtml() {
  if (ctx.st.mode === "challenge") {
    const s = Modes.challengeStatus(ctx.st);
    return `<div class="growCard"><div class="chartTitle">${pic(s.challenge.emoji, 16)} ${ctx.esc(s.challenge.title)} <span>challenge</span></div><p class="tip-note">${ctx.esc(s.challenge.text)}</p>
      <ol class="starReq big">${s.challenge.stars.map((t, k) => `<li class="${k < s.stars ? "got" : ""}">${"★".repeat(k + 1)} ${ctx.esc(t)}</li>`).join("")}</ol>
      <div class="evBar"><i style="width:${s.progress * 100}%"></i><span>${ctx.esc(s.label)}</span></div></div>`;
  }
  if (ctx.st.mode === "free") return `<div class="growCard"><div class="chartTitle">${icon("track", 16)} Free build <span>no goals, no council</span></div><p class="tip-note">All of ${ctx.esc(G.CITY.name)} is open. Build whatever you like. The Stats tab and the problems view (P) still help you tune it.</p></div>${ctx.st.creative ? creativeHtml() : ""}`;
  if (ctx.st.mode === "week") return growthHtml() + `<div class="tip-note">City of the day: no goals, just the score at the end of Sunday. Happy riders count most.</div>`;
  let nextShown = false;
  return ctx.longGoalsHtml() + eraHtml() + requestsHtml() + growthHtml() + G.GOALS.map((g) => {
    const done = ctx.st.goals.find((q) => q.id === g.id)?.done;
    const next = !done && !nextShown;
    if (next) nextShown = true;
    const reward = g.win ? "You win the game!" : `+${ctx.kr(g.reward)}${g.unlock === "train" && ctx.st.mode !== "career" ? " · unlocks metros and trains" : ""}`;
    return `<div class="goal${done ? " done" : ""}${next ? " next" : ""}"><span class="check">${done ? "✓" : ""}</span><strong>${ctx.esc(g.title)}</strong><p>${ctx.esc(g.text)}</p><span class="reward">${reward}</span></div>`;
  }).join("");
}

/** Rough service numbers for a line: how often a vehicle comes and how full they are. */
function lineStats(l) {
  const vs = ctx.st.vehicles.filter((v) => v.line === l.id && !v.depot);
  if (!vs.length || !l.length) return null;
  const spec = G.VEHICLES[vs[0].type];
  const run = (l.loop ? l.length : l.length * 2) / (spec.speed * 0.8) + (l.loop ? l.stops.length : l.stops.length * 2) * 2;
  const every = (run / vs.length) * (60 / ctx.GAME_HOUR); // game minutes between vehicles
  const load = vs.reduce((a, v) => a + v.load.length, 0) / vs.reduce((a, v) => a + G.VEHICLES[v.type].cap, 0);
  return { every, load };
}

/** Free build's tools: the era the city looks like, how fast it grows, a district at a stroke, events. */
let shapeD = null; // the district picked for fill / clear
function creativeHtml() {
  const st = ctx.st, look = G.lookOf(st), growth = G.growthSpeed(st);
  const ds = Object.entries(DISTRICTS).filter(([, d]) => d.kind !== "park");
  shapeD = ds.some(([k]) => k === shapeD) ? shapeD : ds[0]?.[0] ?? null;
  const seg = (act, list, now) => `<div class="segRow">${list.map(([v, label]) => `<button class="btn small${v === now ? " on" : ""}" data-act="${act}" data-v="${v}" type="button" aria-pressed="${v === now}">${ctx.esc(label)}</button>`).join("")}</div>`;
  return `<div class="growCard creative"><div class="chartTitle">${icon("city", 16)} Creative tools</div>
    <div class="crRow"><small>The city looks like</small>${seg("look", G.LOOKS, look)}</div>
    <div class="crRow"><small>Growth round your stops</small>${seg("growth", G.GROWTH_SPEEDS, growth)}</div>
    <div class="crRow"><small>A district at a stroke</small><div class="segRow"><select data-shape aria-label="District">${ds.map(([k, d]) => `<option value="${k}"${k === shapeD ? " selected" : ""}>${ctx.esc(d.name)}</option>`).join("")}</select><button class="btn small" data-act="fillDistrict" type="button">Build up</button><button class="btn small" data-act="clearDistrict" type="button">Clear</button></div></div>
    <label class="toggle"><input type="checkbox" data-events ${st.noEvents ? "" : "checked"}><span>City events <small>festivals, matches and the like</small></span></label>
  </div>`;
}

// ---- the Lines tab: an overview of every line, and a page for each with its vehicles
const openSecs = new Set(); // the line page's folding sections that are open
// (noted on the click itself: the toggle event comes later, maybe after a refresh has replaced the section)
ctx.$("tabBody").addEventListener("click", (e) => {
  const d = e.target.closest("details[data-sec] > summary")?.parentElement;
  if (!d) return;
  if (d.open) openSecs.delete(d.dataset.sec); else openSecs.add(d.dataset.sec);
  play("click");
}, true);
let openLine = null; // the line whose page is open (null: the overview)
const lineName = (l) => (l.name ? ctx.esc(l.name) : `${l.hours === "night" ? "Night " : ""}${l.ferry ? "Ferry" : l.bus ? "Bus" : l.loop ? "Loop" : "Line"} ${l.number}`);
const kindIcon = (l) => (l.ferry ? "boat" : l.bus ? "bus" : "tram");
/** A line's books for the last full week (or this week so far, before the first one closes). */
function booksOf(l) {
  const f = l.weeklyFares, r = l.weeklyRun;
  if (f?.length) return { fares: f[f.length - 1], run: r?.[r.length - 1] ?? 0, week: true };
  return { fares: Math.round(l.fareNow ?? 0), run: Math.round(l.runNow ?? 0), week: false };
}
const riders = (l) => l.weekly?.[l.weekly.length - 1] ?? Math.round((l.alighted ?? 0) - (l.alightedWeek ?? 0));
let lineSort = "number"; // the overview's order: number, riders, full, or result
/** How a line is doing, in one word and a colour: for the overview row. */
function lineStatus(l, vs, ls) {
  if (l.broken) return { cls: "bad", text: l.bus ? "No road" : "Track missing" };
  if (!vs.length) return { cls: "bad", text: "No vehicles" };
  const queued = vs.reduce((a, v) => a + (v.qSm ?? 0), 0) / vs.length;
  if (vs.length >= 3 && queued > G.QUEUE_FULL) return { cls: "bad", text: "Queueing" };
  if (vs.some((v) => v.broken > 0)) return { cls: "warn", text: "Breakdown" };
  if (ls && ls.load > 0.85) return { cls: "warn", text: "Packed" };
  if (ctx.st.depots && !G.depotsFor(ctx.st, l).length) return { cls: "warn", text: "No depot" };
  return { cls: "ok", text: "Running" };
}
function lineRowHtml(l) {
  const vs = ctx.st.vehicles.filter((v) => v.line === l.id);
  const ls = lineStats(l);
  const st = lineStatus(l, vs, ls);
  const ends = [l.stations[0], l.stations[l.stations.length - 1]].map((id) => ctx.esc(G.stationById(ctx.st, id)?.name ?? "?"));
  const load = ls ? Math.round(ls.load * 100) : 0;
  const b = booksOf(l), net = b.fares - b.run;
  return `<button class="lineRow" data-act="openLine" data-line="${l.id}" type="button" aria-label="${lineName(l)}: ${vs.length} vehicles, ${load}% full, ${st.text}, ${net >= 0 ? "+" : ""}${net} kr ${b.week ? "last week" : "this week so far"}">
    <span class="chip" style="background:${l.color}">${l.number}</span>
    <span class="lrBody">
      <span class="lrTop"><b>${lineName(l)}</b>${vs.length ? `<span class="lrNet ${net >= 0 ? "up" : "down"}" title="${b.week ? "Last week" : "This week so far"}: fares ${ctx.kr(b.fares)}, running ${ctx.kr(b.run)}">${net >= 0 ? "+" : "−"}${ctx.krShort(Math.abs(net))}</span>` : ""}<span class="lrStatus ${st.cls}">${st.text}</span></span>
      <span class="lrSub"><small>${ends[0]} ${l.loop ? "↻" : "–"} ${ends[1]}</small><span class="lrVeh" title="Vehicles">${icon(kindIcon(l), 14)}${vs.length}</span><span class="lrLoad" title="${load}% full"><span class="meter ${load > 85 ? "hot" : load > 65 ? "warm" : ""}"><i style="width:${Math.min(100, load)}%"></i></span><small>${load}%</small></span></span>
    </span>
    <span class="lrGo" aria-hidden="true">›</span>
  </button>`;
}
function vehicleRowHtml(v, l) {
  const m = MODEL[v.type] ?? MODEL.tram;
  const cond = Math.round((v.cond ?? 1) * 100);
  const state = v.broken > 0 ? `<span class="bad">${icon("alert", 13)} Broken down</span>` : v.depot ? (v.trip ? "On its way from the depot" : "In the depot") : `${v.load.length} / ${m.cap} aboard`;
  const others = ctx.st.lines.filter((q) => q.id !== l.id && G.canTransfer(ctx.st, v.id, q.id).ok);
  return `<div class="vehRow">
    <span class="sw" style="background:${m.colors.body};border-color:${m.colors.stripe}" aria-hidden="true"></span>
    <span class="vrName"><b>${ctx.esc(m.short ?? m.name)}</b><small>${state}</small></span>
    <span class="vrCond" title="Condition ${cond}%"><span class="meter ${cond < 50 ? "hot" : cond < 75 ? "warm" : "good"}"><i style="width:${cond}%"></i></span></span>
    <button class="btn ghost iconBtn" data-act="followVeh" data-veh="${v.id}" type="button" title="Ride along" aria-label="Ride along with this ${ctx.esc(m.short ?? m.name)}">${icon("camera", 15)}</button>
    ${others.length ? `<select class="vrMove" data-move="${v.id}" aria-label="Move to another line"><option value="">Move to…</option>${others.map((q) => `<option value="${q.id}">${q.ferry ? "Ferry" : q.bus ? "Bus" : "Line"} ${q.number}${q.name ? ` · ${ctx.esc(q.name)}` : ""}</option>`).join("")}</select>` : ""}
    <button class="btn danger small" data-act="sell" data-veh="${v.id}" type="button" title="Sell for ${ctx.kr(m.cost / 2)}">Sell</button>
  </div>`;
}
function linePageHtml(l) {
  const vs = ctx.st.vehicles.filter((v) => v.line === l.id);
  const isEditing = ctx.tool === "edit" && ctx.editing === l.id;
  const stops = l.stations.map((id) => G.stationById(ctx.st, id));
  const name = (s) => `${ctx.esc(s?.name ?? "?")}${s && G.platformsOf(ctx.st, G.groupOf(ctx.st, s.id)).length > 1 ? ` <small>(${s.platform})</small>` : ""}`;
  const stopsHtml = isEditing
    ? `<div class="stopList">${stops.map((s, k) => `<span class="stopChip">${name(s)}${levelSelect(l, k, s)}${!l.loop && k > 0 && k < stops.length - 1 ? `<button data-act="splitAt" data-k="${k}" title="Split the line here: a new line runs on from this stop" aria-label="Split the line at ${ctx.esc(s?.name ?? "")}">✂</button>` : ""}<button data-act="dropStop" data-k="${k}" title="Remove this stop from the line" aria-label="Remove ${ctx.esc(s?.name ?? "")} from the line">✕</button></span>${k < stops.length - 1 ? '<span class="arrow">→</span>' : ""}`).join("")}</div>`
    : `<div class="lineStops">${stops.map(name).join(l.loop ? " ↻ " : " ⇄ ")}</div>`;
  const ls = lineStats(l);
  const need = G.fleetNeeded(ctx.st, l);
  const nat = G.natural(ctx.st, l);
  const timetable = l.path ? `<div class="ttRow"><label>${icon("clock", 16)} <select data-headway="${l.id}" aria-label="Timetable for line ${l.number}">
      <option value="0"${!l.headway ? " selected" : ""}>${nat ? `As they come (~${Math.max(1, Math.round(nat))} min)` : "As they come"}</option>
      ${G.HEADWAYS.map((h) => `<option value="${h}"${l.headway === h ? " selected" : ""}>Every ${h} min</option>`).join("")}
    </select></label>
    ${l.headway ? `<label title="Weekday rush hours, 07–09 and 16–18:30">Rush <select data-rushheadway="${l.id}" aria-label="Rush-hour timetable for line ${l.number}">
      <option value="0"${!l.rushHeadway ? " selected" : ""}>same</option>
      ${G.RUSH_HEADWAYS.filter((h) => h < l.headway).map((h) => `<option value="${h}"${l.rushHeadway === h ? " selected" : ""}>every ${h} min</option>`).join("")}
    </select></label>` : ""}
    ${need != null ? `<span class="${need !== vs.length ? "warn" : "ok"}">needs ${need} · has ${vs.length}</span>${need !== vs.length ? `<button class="btn" data-act="matchFleet" data-line="${l.id}">Match fleet</button>` : ""}` : ""}</div>` : "";
  const st = lineStatus(l, vs, ls);
  const noDepot = ctx.st.depots && !G.depotsFor(ctx.st, l).length;
  const last = vs.length ? MODEL[vs[vs.length - 1].type] ?? MODEL.tram : null;
  const b = booksOf(l), net = b.fares - b.run;
  const tools = !l.intercity && !l.freight;
  // the less-used parts fold away (and stay as you left them)
  const sec = (key, title, summary, body) => body ? `<details class="lpSec" data-sec="${key}"${openSecs.has(key) ? " open" : ""}><summary><span>${title}</span><small>${summary}</small></summary><div class="lpSecBody">${body}</div></details>` : "";
  // (each bit its own text, so it can be translated)
  const bits = (xs) => xs.filter(Boolean).map((x) => `<span>${x}</span>`).join(" · ");
  const ttSummary = bits(l.headway ? [`every ${l.headway} min`, l.rushHeadway ? `rush every ${l.rushHeadway} min` : ""] : ["as they come"]);
  const runSummary = bits([noDepot ? "no depot" : l.service === false ? "service off" : "", l.hours === "night" ? "night only" : l.hours === "day" ? "day only" : "", l.priority ? "priority" : "", l.driverless ? "driverless" : "", l.museum ? "museum line" : ""]) || "all day";
  return `<div class="linePage${isEditing ? " editing" : ""}">
    <button class="btn ghost small backBtn" data-act="backLines" type="button">‹ All lines</button>
    <div class="lineHead"><label class="chip lineColour" style="background:${l.color}" title="Pick the line's colour">${l.number}<input type="color" data-colour="${l.id}" value="${/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : "#2f7de1"}" aria-label="Line colour"></label><strong class="rename" data-act="renameLine" data-line="${l.id}" title="Click to rename">${lineName(l)}</strong>
      ${isEditing ? `<button class="btn dark" data-act="doneEdit">Done</button>` : `<button class="btn ghost" data-act="edit" data-line="${l.id}">Edit</button>`}</div>
    ${isEditing ? "" : `<div class="lpActions">
      <button class="btn ghost iconBtn" data-act="focusLine" data-line="${l.id}" title="Show on the map" aria-label="Show on the map">${icon("search", 16)}</button>
      ${tools ? `<button class="btn ghost small" data-act="copyLine" data-line="${l.id}" type="button" title="A new line calling at the same stops, to change into a variant">Copy</button>${G.joinCandidates(ctx.st, l).map((q) => `<button class="btn ghost small" data-act="joinLine" data-line="${l.id}" data-with="${q.id}" type="button" title="Run line ${q.number} on from this line's end as one line (its vehicles join this one)">Join ${q.number}</button>`).join("")}` : ""}
      <button class="btn danger iconBtn" data-act="del" data-line="${l.id}" title="Delete line (half of the vehicles' price back)" aria-label="Delete line">${icon("close", 15)}</button>
    </div>`}
    ${stopsHtml}
    ${isEditing ? `<div class="row"><button class="btn ghost" data-act="toggleLoop" ${l.stations.length < 3 ? "disabled" : ""}>${l.loop ? "Make it end-to-end" : "Make it a loop"}</button><button class="btn ghost" data-act="reverse">Reverse order</button>${l.via && Object.keys(l.via).length ? `<button class="btn ghost" data-act="clearVia" type="button" title="Forget the stretches you dragged: the shortest way between every two stops">Shortest way again</button>` : ""}<button class="btn ghost${ctx.editAppend ? " on" : ""}" data-act="appendMode" aria-pressed="${!!ctx.editAppend}" title="Click stations in order to add them at the end, as when drawing a line: a station can come round again, and the first one again closes the loop (or Shift+click)">${ctx.editAppend ? "Adding at the end" : "Add stops at the end"}</button></div><div class="lineStops">${ctx.editAppend ? "Click stations in the order the line should go on to them. The first station again makes it a loop." : "Click stations on the map to add or remove them. Shift+click adds one at the end, even one the line visits already. Drag the line between two stops onto other track to send it that way."}</div>` : ""}
    ${l.broken ? `<div class="broken">${icon("alert", 15)} ${l.bus ? "No street joins these stops: buses keep to streets and bridges (not tram track through the blocks, tunnels or viaducts)" : "Track is missing between these stations"}</div>` : ""}
    ${(() => {
      // vehicles roll out of a depot: say so if it's a long way off, or if one's on its way now
      if (!G.depotRuleOn(ctx.st, l) || l.broken) return "";
      const r = G.depotRoute(ctx.st, l), coming = vs.filter((v) => v.trip).length;
      if (!r) return "";
      const far = r.path.length > 24;
      if (!far && !coming) return "";
      return `<div class="lpNote">${icon("depot", 15)} ${coming ? `${coming} on ${coming === 1 ? "its" : "their"} way from the depot. ` : ""}${far ? `The depot is ${r.path.length - 1} tiles from the line: new vehicles take a while to get there. A depot nearer the line saves the trip.` : ""}</div>`;
    })()}
    <div class="lpStats four">
      <div><small>Status</small><b class="${st.cls}">${st.text}</b></div>
      <div><small>Every</small><b>${ls ? `${Math.max(1, Math.round(ls.every))} min` : "–"}</b></div>
      <div><small>Full</small><b class="${ls && ls.load > 0.85 ? "warn" : ""}">${ls ? Math.round(ls.load * 100) : 0}%</b></div>
      <div title="${b.week ? "Last week" : "This week so far"}: fares ${ctx.kr(b.fares)}, running ${ctx.kr(b.run)}"><small>${b.week ? "Week" : "So far"}</small><b class="${net >= 0 ? "good" : "bad"}">${net >= 0 ? "+" : "−"}${ctx.krShort(Math.abs(net))}</b></div>
    </div>
    ${st.text === "Queueing" && ls && ls.load > 0.7 ? swapHtml(l) : ""}
    <div class="lpVehHead"><h4>Vehicles <span>${vs.length}</span></h4>
      <button class="btn" data-act="shop" data-line="${l.id}" ${l.broken ? "disabled" : ""}>${icon("cart", 16)} Buy vehicle</button>
      ${last ? `<button class="btn ghost" data-act="buy" data-type="${last.id}" data-line="${l.id}" ${l.broken || ctx.st.money < last.cost ? "disabled" : ""}>+1 ${ctx.esc(last.short ?? last.name.split(" ")[0])}<small>${ctx.kr(last.cost)}</small></button>` : ""}
    </div>
    ${coupleHtml(l, vs)}
    <div class="vehTable">${vs.map((v) => vehicleRowHtml(v, l)).join("") || `<div class="empty small">No vehicles yet. Buy one to get the line running.</div>`}</div>
    ${sec("tt", "Timetable", ttSummary, timetable)}
    ${sec("run", "Running", runSummary, `<div class="row lpSettings">
      <button class="btn ghost svc${l.service === false || noDepot ? " off" : ""}" data-act="service" data-line="${l.id}" title="Night service: worn vehicles are fixed at 02:00 in a depot connected to the line, for ${Math.round(G.SERVICE_COST * 100)}% of their price. Off saves money, but worn vehicles break down.">${icon("wrench", 16)} ${noDepot ? "No depot" : l.service === false ? "Service off" : "Service on"}</button>
      <button class="btn ghost hrs ${l.hours ?? "all"}" data-act="hours" data-line="${l.id}" title="Service hours: all day, day only (vehicles rest 01:00–05:00 and cost nothing to run), or night only (a night bus, 23:00–05:00)">${icon(l.hours === "night" ? "moon" : "clock", 16)} ${l.hours === "night" ? "Night only" : l.hours === "day" ? "Day only" : "All day"}</button>
      <button class="btn ghost prio${l.priority ? " on" : ""}" data-act="priority" data-line="${l.id}" title="Priority at junctions: other lines give way to this one">${icon("star", 16)} ${l.priority ? "Priority" : "No priority"}</button>
    </div>
    ${l.driverless ? `<div class="lpNote">${icon("bolt", 15)} Runs without drivers: its trains cost ${Math.round((1 - G.DRIVERLESS_RUN) * 100)}% less to run.</div>` : (() => { const c = G.canDriverless(ctx.st, l); return c.ok || c.cost ? `<div class="row"><button class="btn ghost" data-act="driverless" data-line="${l.id}" type="button" ${c.ok ? "" : "disabled"} title="Platform doors at every station and a control room: its trains cost ${Math.round((1 - G.DRIVERLESS_RUN) * 100)}% less to run, for good">${icon("bolt", 16)} Run it without drivers · ${ctx.kr(c.cost)}</button></div>` : ""; })()}
    ${(() => { const c = G.canMuseum(ctx.st, l); return l.museum || c.ok ? `<label class="toggle"><input type="checkbox" data-museum="${l.id}" ${l.museum ? "checked" : ""}><span>Museum line <small>vintage cars only: day-trippers come at the weekend</small></span></label>` : ""; })()}`)}
    ${sec("riders", "Riders and money", bits([`${riders(l).toLocaleString("sv-SE")} riders`, `${net >= 0 ? "+" : "−"}${ctx.krShort(Math.abs(net))}`]), `${weeklyHtml(l)}${vs.length || b.fares ? `<div class="lineBooks"><span>${b.week ? "Last week" : "This week so far"}</span><span>fares <b>${ctx.kr(b.fares)}</b></span><span>running <b>${ctx.kr(b.run)}</b></span><b class="${net >= 0 ? "good" : "bad"}">${net >= 0 ? "+" : "−"}${ctx.kr(Math.abs(net))}</b></div>` : ""}`)}
  </div>`;
}
/** Lengthen a line's platforms for a vehicle (or say why there's no room). */
function lengthenBtn(l, type) {
  const lp = G.lengthenPlan(ctx.st, l, type);
  if (lp.blocked.length) return `<small class="bad">No room at ${ctx.esc(lp.blocked[0])}</small>`;
  return `<button class="btn" data-act="lengthenLine" data-line="${l.id}" data-type="${type}" type="button" ${ctx.st.money < lp.cost ? "disabled" : ""}>Lengthen ${lp.stops.length} · ${ctx.kr(lp.cost)}</button>`;
}
/** Couple a line's vehicles in pairs (or split the sets again). */
function coupleHtml(l, vs) {
  const plan = G.couplePlan(ctx.st, l), sets = vs.filter((v) => (G.VEHICLES[v.type]?.units ?? 1) > 1).length;
  if (!plan && !sets) return "";
  const m = plan && MODEL[plan.type];
  const offer = plan
    ? `<span>Couple ${plan.pairs * 2} ${ctx.esc(MODEL[plan.base]?.short ?? MODEL[plan.base]?.name ?? "")} in pairs: ${plan.pairs} set${plan.pairs === 1 ? "" : "s"} of ${m?.cap ?? ""}, one driver each, one slot on the track.${plan.lock ? `<small class="bad">${ctx.esc(plan.lock)}</small>` : ""}</span>
      ${plan.lock ? lengthenBtn(l, plan.type) : `<button class="btn" data-act="couple" data-line="${l.id}" type="button" ${ctx.st.money < plan.fee ? "disabled" : ""}>Couple · ${ctx.kr(plan.fee)}</button>`}`
    : `<span>${sets} coupled set${sets === 1 ? "" : "s"} on this line.</span>`;
  return `<div class="lpCouple">${icon("tram", 15)}${offer}${sets ? `<button class="btn ghost small" data-act="uncouple" data-line="${l.id}" type="button">Uncouple</button>` : ""}</div>`;
}
/** A full-up line: more vehicles won't fit, bigger ones will. */
function swapHtml(l) {
  const sw = G.biggerVehicles(ctx.st, l);
  if (!sw) return `<div class="lpAdvice">${icon("alert", 15)}<span>Full up: the vehicles queue nose to tail and none bigger are on sale yet. ${G.couplePlan(ctx.st, l) ? "Couple them in pairs (below), or give" : "Give"} part of the route its own track as a second line.</span></div>`;
  const m = MODEL[sw.type];
  return `<div class="lpAdvice">${icon("alert", 15)}<span>Full up: more vehicles won't fit. Swap ${sw.n} for <b>${ctx.esc(m?.name ?? sw.type)}</b> (${m?.cap ?? ""} each), the old ones back at half price.</span>
    <button class="btn" data-act="swap" data-line="${l.id}" data-type="${sw.type}" ${ctx.st.money < sw.cost ? "disabled" : ""}>Swap · ${ctx.kr(sw.cost)}</button></div>`;
}
function linesHtml() {
  const parts = [];
  if (ctx.tool === "line") {
    const names = ctx.lineDraft.map((id) => ctx.esc(G.stationById(ctx.st, id)?.name)).join(" → ");
    parts.push(`<div class="pending"><b>New line</b><span>${names || "Click stations on the map, in order."}</span>
      <div class="row"><button class="btn dark" data-act="create" ${ctx.lineDraft.length < 2 ? "disabled" : ""}>Create line</button>${ctx.lineDraft.length >= 3 ? `<button class="btn ghost" data-act="loop">Make it a loop</button>` : ""}<button class="btn ghost" data-act="cancel">Cancel</button></div></div>`);
  }
  // editing a line, or one picked from the overview: its page
  const pageId = ctx.tool === "edit" && ctx.editing ? ctx.editing : openLine;
  const pageLine = pageId != null ? G.lineById(ctx.st, pageId) : null;
  if (pageId != null && !pageLine) openLine = null;
  if (pageLine) { parts.push(linePageHtml(pageLine)); return parts.join(""); }
  if (!ctx.st.lines.length) {
    if (ctx.tool !== "line") parts.push(`<div class="empty">No lines yet. Build track, add two stations, then use the <b>Line</b> tool (5).</div>`);
    return parts.join("");
  }
  // intercity lines live with their routes in the City tab
  const own = ctx.st.lines.filter((l) => !l.heritage && !l.intercity), old = ctx.st.lines.filter((l) => l.heritage);
  const veh = ctx.st.vehicles.filter((v) => own.some((l) => l.id === v.line)).length;
  parts.push(`<div class="linesHead"><h4>Your lines <span>${own.length} · ${veh} vehicles</span></h4><span class="lhBtns"><button class="btn ghost small" data-act="netMap" type="button" title="Your lines as a transit map, to look at or download">${icon("map", 14)} Map</button>${ctx.tool !== "line" ? `<button class="btn ghost small" data-act="newLine" type="button">+ New line <kbd>5</kbd></button>` : ""}</span></div>`);
  const key = { number: (l) => l.number, riders: (l) => -riders(l), full: (l) => -(lineStats(l)?.load ?? 0), result: (l) => { const b = booksOf(l); return b.fares - b.run; } }[lineSort] ?? ((l) => l.number);
  const sorted = [...own].sort((a, b) => key(a) - key(b) || a.number - b.number);
  if (own.length > 2) parts.push(`<div class="lineSort"><small>Sort by</small>${[["number", "Number"], ["riders", "Riders"], ["full", "How full"], ["result", "Money"]].map(([k, t]) => `<button class="btn small${lineSort === k ? " on" : ""}" data-act="lineSort" data-sort="${k}" type="button" aria-pressed="${lineSort === k}">${t}</button>`).join("")}</div>`);
  parts.push(`<div class="lineList">${sorted.map(lineRowHtml).join("") || `<div class="empty small">None yet: use the Line tool (5).</div>`}</div>`);
  if (old.length) parts.push(`<div class="linesHead"><h4>Heritage <span>run by the city</span></h4></div><div class="lineList">${old.map(lineRowHtml).join("")}</div>`);
  return parts.join("");
}
/** Open a line's page in the Lines tab (or the overview, with null). */
function openLinePage(id) { if (openLine !== id) animateBody(1); openLine = id; renderPanel(); }

/** Which platform a stop uses (street, tunnel or viaduct), when it has a choice: Auto, or one of them. */
function levelSelect(l, k, s, attr = `data-stoplevel="${k}"`) {
  const opts = G.stopLevelOptions(ctx.st, l, k);
  if (!opts.length || !s) return "";
  const pinned = l.pinLevel?.[G.groupOf(ctx.st, s.id)];
  const now = G.levelOfStation(s);
  const label = (o) => `${o.name}${o.exists ? "" : ` · new ${ctx.kr(o.cost)}`}`;
  return `<select class="lvlSel" ${attr} title="Which platform the line uses at ${ctx.esc(s.name)}" aria-label="Platform at ${ctx.esc(s.name)}"><option value="auto"${pinned == null ? " selected" : ""}>Auto (${ctx.esc(opts.find((o) => o.level === now)?.name ?? "")})</option>${opts.map((o) => `<option value="${o.level}"${pinned === o.level ? " selected" : ""}>${ctx.esc(label(o))}</option>`).join("")}</select>`;
}
/** How many platforms: − and + (the + builds the next one beside the outermost, with its passing track). */
function platformStepper(s) {
  if (s.bus || s.ferry || s.airport) return "";
  const lv = G.levelOfStation(s), n = G.platformsOf(ctx.st, s.id).filter((q) => !q.bus && !q.ferry && G.levelOfStation(q) === lv).length;
  const p = G.planPlatform(ctx.st, s.id);
  return `<div class="platStep"><span>Platforms${lv ? ` <small>${lv === G.UNDER ? "underground" : "on the viaduct"}</small>` : ""}</span>
    <button class="btn ghost iconBtn" data-act="removePlatform" data-station="${s.id}" type="button" ${n < 2 ? "disabled" : ""} title="Take the newest platform away (its track stays)" aria-label="One platform fewer">−</button>
    <b>${n}</b>
    <button class="btn ${p.ok ? "dark" : "ghost"} small" data-act="addPlatform" data-station="${s.id}" type="button" ${p.ok ? "" : "disabled"} title="${ctx.esc(p.ok ? `A passing track beside the platforms, joined to the line at both ends, with a platform on it${p.demolish ? ` (buys out ${p.demolish} house${p.demolish > 1 ? "s" : ""})` : ""}` : p.reason)}">+ ${p.ok ? ctx.kr(p.cost) : ""}</button></div>`;
}
/** Which platform each line stops at, where the station has more than one on its level. */
function platformPickHtml(s) {
  const lv = G.levelOfStation(s);
  const row = G.platformsOf(ctx.st, s.id).filter((q) => !q.bus && !q.ferry && G.levelOfStation(q) === lv);
  if (row.length < 2) return "";
  const ids = new Set(row.map((q) => q.id));
  const here = ctx.st.lines.filter((l) => !l.bus && !l.ferry && l.stations.some((q) => ids.has(q)));
  if (!here.length) return "";
  const seg = (l, k, v, label, on) => `<button type="button" class="seg${on ? " on" : ""}" data-act="stopPlat" data-line="${l.id}" data-k="${k}" data-plat="${v}">${label}</button>`;
  const rows = here.map((l) => {
    const k = l.stations.findIndex((q) => ids.has(q)), at = G.stationById(ctx.st, l.stations[k]), pinned = l.pinPlat?.[G.groupOf(ctx.st, s.id)];
    return `<div class="lvlRow"><span class="chip" style="background:${l.color}">${l.number}</span><span class="lineStops">${ctx.esc(l.name ?? `Line ${l.number}`)} <small>· now ${at?.platform ?? 1}</small></span><span class="segs">${seg(l, k, "auto", "Auto", pinned == null)}${row.map((q) => seg(l, k, q.id, q.platform ?? 1, pinned === q.id)).join("")}</span></div>`;
  }).join("");
  return `<div class="chartTitle">Which platform lines stop at <span><button class="btn ghost small" data-act="spreadLines" data-station="${s.id}" type="button" title="One line to each platform, in turn">Spread them out</button></span></div><div class="lvlRows">${rows}</div>`;
}
/** The station page's platform choice: every line here, and all of them at once (segmented buttons). */
function stationLevelsHtml(s) {
  const here = G.linesAtStation(ctx.st, s.id).filter(({ l, k }) => G.stopLevelOptions(ctx.st, l, k).length);
  if (!here.length) return "";
  const seg = (target, v, label, on, tip) => `<button type="button" class="seg${on ? " on" : ""}" data-act="stLevel" data-target="${target}" data-v="${v}" title="${ctx.esc(tip)}">${ctx.esc(label)}</button>`;
  const tipOf = (o) => (o.exists ? `The ${o.name.toLowerCase()} platform` : `Builds a ${o.name.toLowerCase()} platform: ${ctx.kr(o.cost)}`);
  const rows = here.map(({ l, k }) => {
    const pinned = l.pinLevel?.[G.groupOf(ctx.st, s.id)];
    const opts = G.stopLevelOptions(ctx.st, l, k);
    return `<div class="lvlRow"><span class="chip" style="background:${l.color}">${l.number}</span><span class="lineStops">${ctx.esc(l.name ?? `Line ${l.number}`)}</span><span class="segs">${seg(`${l.id}:${k}`, "auto", "Auto", pinned == null, "The line picks the shortest way")}${opts.map((o) => seg(`${l.id}:${k}`, o.level, `${o.name}${o.exists ? "" : " +"}`, pinned === o.level, tipOf(o))).join("")}</span></div>`;
  }).join("");
  const all = G.stationLevelOptions(ctx.st, s.id);
  return `<div class="chartTitle">Which platform lines use <span>street, tunnel or viaduct</span></div>
    <div class="lvlRows">${rows}${here.length > 1 ? `<div class="lvlRow"><b>All lines</b><span class="segs">${seg(`all:${s.id}`, "auto", "Auto", false, "Every line picks the shortest way")}${all.map((o) => seg(`all:${s.id}`, o.level, `${o.name}${o.exists ? "" : " +"}`, false, tipOf(o))).join("")}</span></div>` : ""}</div>`;
}
/** A line's riders week by week: thin bars in its colour, each with its number on hover. */
function weeklyHtml(l) {
  const w = l.weekly ?? [], now = Math.max(0, Math.round((l.alighted ?? 0) - (l.alightedWeek ?? 0)));
  if (!w.length) return `<div class="chartTitle">Riders a week <span>${now.toLocaleString("sv-SE")} so far this week</span></div>`;
  const max = Math.max(1, ...w), H = 44, BW = 14, GAP = 2;
  const first = Math.max(1, (ctx.st.weekNo ?? w.length) - w.length + 1);
  const bars = w.map((n, k) => {
    const h = Math.max(n ? 2 : 0, Math.round((n / max) * (H - 2))), x = k * (BW + GAP);
    // the bar, rounded at its top and sitting on the baseline; a whole column catches the hover
    return `<g><title>Week ${first + k}: ${n.toLocaleString("sv-SE")} riders</title><rect x="${x}" y="0" width="${BW}" height="${H}" fill="transparent"/>${h ? `<path d="M${x},${H} V${H - h + 2} q0,-2 2,-2 h${BW - 4} q2,0 2,2 V${H} Z" fill="${l.color}"/>` : ""}</g>`;
  }).join("");
  const width = w.length * (BW + GAP) - GAP;
  return `<div class="chartTitle">Riders a week <span>${now.toLocaleString("sv-SE")} so far this week</span></div>
    <svg class="weekBars" viewBox="0 0 ${width} ${H + 1}" width="${width}" height="${H + 1}" role="img" aria-label="Riders a week on line ${l.number}: ${w.join(", ")}">${bars}<line x1="0" x2="${width}" y1="${H + 0.5}" y2="${H + 0.5}" class="axis"/></svg>
    <div class="weekBarsNote">${w.length > 1 ? `Last week ${w[w.length - 1].toLocaleString("sv-SE")}, best ${max.toLocaleString("sv-SE")}` : `Last week ${w[0].toLocaleString("sv-SE")}`}</div>`;
}
/** Where a station's riders go, or where they come from: its five biggest, as shares. */
function flowsHtml(title, flow) {
  const all = Object.entries(flow ?? {}).map(([id, n]) => [G.stationById(ctx.st, Number(id)), n]).filter(([q]) => q);
  const total = all.reduce((a, [, n]) => a + n, 0);
  if (!total) return "";
  const top = all.sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<div class="chartTitle">${title}</div><div class="flows">${top.map(([q, n]) => { const pc = Math.round((n / total) * 100); return `<button class="flowRow" type="button" data-act="flowTo" data-station="${q.id}" title="${ctx.esc(q.name)}: ${pc}% of the last few days' trips"><span class="flowName">${ctx.esc(q.name)}</span><span class="flowBar"><i style="width:${Math.max(2, pc)}%"></i></span><b>${pc}%</b></button>`; }).join("")}</div>`;
}
function infoHtml() {
  const s = ctx.selected && G.headOf(ctx.st, ctx.selected);
  if (!s) return `<div class="empty">Pick the <b>Look</b> tool and click a station to see who's waiting and to upgrade it.</div>`;
  const lvl = G.stationLevel(s);
  const tier = s.tier ?? 0;
  const next = G.STATION_LEVELS[tier + 1];
  const platforms = G.platformsOf(ctx.st, s.id);
  const twoLevels = new Set(platforms.map((p) => (p.under ? -1 : p.high ? 1 : 0))).size > 1;
  const angry = s.waiting.filter((p) => ctx.st.t - p.t0 > lvl.patience * 0.65).length;
  const purposes = { work: 0, home: 0, fun: 0 };
  for (const p of s.waiting) purposes[p.purpose ?? "fun"]++;
  const lineChips = (pid) => ctx.st.lines.filter((l) => l.stations.includes(pid)).map((l) => `<span class="chip" style="background:${l.color}">${l.number}</span>`).join("") || `<span class="lineStops">no lines</span>`;
  return `<h3 class="sectionTitle"><span class="rename" data-act="renameStation" data-station="${s.id}" title="Click to rename">${ctx.esc(s.name)}</span>${s.under ? ` <span class="tBadge" title="Underground">T</span>` : ""} <span class="tierBadge t${tier}">${lvl.name}</span></h3>
    <div class="kv">
      <span>District</span><b>${ctx.esc(DISTRICTS[s.d]?.name ?? "")}</b>
      <span>Waiting now</span><b>${s.waiting.length} / ${lvl.cap}${angry ? ` · ${angry} grumpy` : ""}</b>
      <span>Heading to</span><b class="purposes"><span title="To work">${icon("briefcase", 15)} ${purposes.work}</span><span title="Home">${icon("home", 15)} ${purposes.home}</span><span title="Days out">${icon("ferris", 15)} ${purposes.fun}</span></b>
      <span>People nearby</span><b>${s.res}</b>
      <span>Jobs and sights nearby</span><b>${s.jobs}</b>
      <span>Passengers dropped off</span><b>${s.served}</b>
      ${s.grown?.storeys ? `<span>Grown round it</span><b>+${s.grown.homes} homes · +${s.grown.jobs} jobs<small class="muted"> (${s.grown.storeys} new storeys${s.grown.shops ? `, ${s.grown.shops} new shop${s.grown.shops > 1 ? "s" : ""}` : ""})</small></b>` : `<span>Grown round it</span><b class="muted" title="Busy stations grow the town round them">Nothing yet</b>`}
    </div>
    ${flowsHtml("Its riders go to", s.flowOut)}
    ${flowsHtml("Riders here come from", s.flowIn)}
    ${(s.modes?.length ?? 0) >= 2 ? `<div class="tip-note interNote">${icon("route", 14)} Interchange: ${s.modes.map((k) => ({ tram: "trams", metro: "the metro", train: "trains", bus: "buses", ferry: "ferries" })[k] ?? k).join(", ")} meet here. People wait longer, and more of them come.</div>` : ""}
    ${next ? (() => { const lock = next.grand ? G.grandLock(ctx.st, s) : null; return `<div class="upgrade${next.grand ? " grand" : ""}"><b>Upgrade to ${next.name}</b><ul>${next.perks.map((p) => `<li>${ctx.esc(p)}</li>`).join("")}</ul>${lock ? `<small class="bad">${ctx.esc(lock)}</small>` : ""}
      <button class="btn dark" data-act="upgrade" data-station="${s.id}" ${lock || ctx.st.money < next.cost ? "disabled" : ""}>Upgrade · ${ctx.kr(next.cost)}</button></div>`; })()
      : `<div class="tip-note">${icon("star", 14)} ${ctx.esc(s.name)} is the city's Grand Central.</div>`}
    ${s.airport ? `<div class="tip-note">${icon("bolt", 14)} ${ctx.esc(s.name)}: flights land and take off here. Connect it with a line so travellers can reach town.</div>`
      : ctx.st.yard === s.id ? `<div class="centralBadge">${icon("cart", 15)} Freight yard: goods trains leave from here</div>`
      : ctx.st.central === s.id ? `<div class="centralBadge">${icon("star", 15)} Centralen: intercity trains arrive here</div>${(ctx.st.mode === "career" || ctx.st.mode === "free") ? yardOffer(s) : ""}`
      : (ctx.st.mode === "career" || ctx.st.mode === "free") ? `<div class="upgrade"><b>Make this your Centralen</b><ul><li>Intercity trains to other cities arrive and leave here</li><li>Pick a well-connected station: travellers ride your lines into town</li></ul><button class="btn" data-act="central" data-station="${s.id}" ${ctx.st.money < G.CENTRAL_COST ? "disabled" : ""}>${ctx.st.central ? "Move Centralen here" : "Make it Centralen"} · ${ctx.kr(G.CENTRAL_COST)}</button></div>${yardOffer(s)}` : ""}
    ${perksHtml(s)}
    <div class="chartTitle">Platforms <span>${platforms.length}</span></div>
    ${platformStepper(s)}
    <div class="platforms">${platforms.map((p) => { const len = G.platformLen(ctx.st, p), more = len < G.MAX_PLATFORM && G.platformTiles(ctx.st, p, len + 1).length > len; return `<div class="platform"><b>Platform ${p.platform ?? 1}</b>${twoLevels ? `<small class="lvl">${p.under ? "Underground" : p.high ? "Viaduct" : "Street level"}</small>` : ""}${lineChips(p.id)}<small class="plen" title="Vehicles up to ${(len + G.PLATFORM_SLACK).toFixed(1)} tiles long fit">${len} tile${len === 1 ? "" : "s"} long</small>${more ? `<button class="btn ghost small" data-act="lengthen" data-station="${p.id}" type="button" title="Room for longer trams and trains" ${ctx.st.money < G.PRICES.platform ? "disabled" : ""}>+1 tile · ${ctx.kr(G.PRICES.platform)}</button>` : ""}</div>`; }).join("")}</div>
    ${platformPickHtml(s)}
    ${stationLevelsHtml(s)}
    ${twoLevels ? `<div class="tip-note">${icon("route", 14)} On several levels: passengers change between them here, without going outside.</div>` : ""}
    <div class="tip-note">Busy station? Build a second track alongside and put a station on it right beside this one. It becomes another platform, so lines stop queueing behind each other.</div>
    <div class="row"><button class="btn ghost" data-act="focusStation" data-station="${s.id}">${icon("search", 16)} Show</button><button class="btn ghost" data-act="planFrom" data-station="${s.id}" type="button" title="Click another stop on the map: the way a rider would go, and how long it takes">${icon("route", 16)} Plan a trip</button>${s.airport ? "" : `<button class="btn ghost" data-act="moveStation" data-station="${s.id}" title="Pick it up and click where it should go. Lines follow it over the track.">${icon("route", 16)} Move</button>`}<button class="btn danger" data-act="demolish" data-station="${s.id}">Bulldoze station</button></div>`;
}

function statsHtml() {
  const hours = (ctx.st.hourly ?? []).slice(-24);
  const maxR = Math.max(1, ...hours.map((h) => h.riders));
  const maxE = Math.max(1, ...hours.map((h) => h.earned));
  const now = G.clock(ctx.st);
  const bar = (h, v, max) => {
    const weekend = (h.day - 1) % 7 >= 5;
    const rush = G.phaseOf(h.hour + 0.5, weekend).rush;
    return `<i class="${rush ? "rush" : ""}${h === hours[hours.length - 1] ? " now" : ""}" style="height:${Math.max(3, (v / max) * 100)}%" title="${G.WEEKDAYS[(h.day - 1) % 7].slice(0, 3)} ${String(h.hour).padStart(2, "0")}:00 · ${v.toLocaleString("sv-SE")}"></i>`;
  };
  const today = hours.filter((h) => h.day === now.day);
  const sum = (arr, k) => arr.reduce((a, h) => a + h[k], 0);
  const running = ctx.st.vehicles.reduce((a, v) => a + G.VEHICLES[v.type].run * (G.lineById(ctx.st, v.line)?.driverless ? G.DRIVERLESS_RUN : 1), 0) * G.wageOf(ctx.st) * ctx.GAME_HOUR;
  const lastHour = hours.length > 1 ? hours[hours.length - 2] : null;
  const tile = (k, v, cls = "") => `<div><small>${k}</small><b class="${cls}">${v}</b></div>`;
  // hour marks under the charts: the first bar, the middle one and now
  const hh = (h) => `${String(h.hour).padStart(2, "0")}:00`;
  const axis = hours.length > 2 ? `<div class="barAxis"><span>${hh(hours[0])}</span><span>${hh(hours[Math.floor(hours.length / 2)])}</span><span>now</span></div>` : "";
  return `<div class="statTiles">
      ${tile("Riders today", sum(today, "riders").toLocaleString("sv-SE"))}
      ${tile("Fares today", ctx.kr(sum(today, "earned")))}
      ${tile("Fares last hour", lastHour ? ctx.kr(lastHour.earned) : "–")}
      ${tile("Running costs", `${ctx.kr(running)}/h`, "bad")}
      ${tile("Changes of line", (ctx.st.transfers ?? 0).toLocaleString("sv-SE"))}
      ${tile("Gave up waiting", ctx.st.gaveUp.toLocaleString("sv-SE"), ctx.st.gaveUp ? "bad" : "")}
    </div>
    <p class="statNet">${ctx.st.lines.length} lines · ${ctx.st.vehicles.length} vehicles · ${new Set(ctx.st.stations.map((s) => s.group ?? s.id)).size} stations</p>
    <div class="chartTitle">Riders per hour <span>last 24 h</span></div>
    <div class="bars">${hours.map((h) => bar(h, h.riders, maxR)).join("") || '<span class="lineStops">Run a line for a while to see the pattern.</span>'}</div>${axis}
    <div class="chartTitle">Fares per hour <span>last 24 h</span></div>
    <div class="bars">${hours.map((h) => bar(h, h.earned, maxE)).join("")}</div>${axis}
    <div class="tip-note">Weekdays peak around 08:00 and 17:00. Weekends are calmer mornings and busy afternoons to the parks, the old town and the sights. Running costs keep ticking at night, so don't over-buy.</div>`;
}

// ---------------------------------------------------------------- city: ticket prices and events
const pct = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v * 100))}%`;
const whenOf = (t) => { const c = G.timeOf({ t }); return `${G.WEEKDAYS[c.weekday].slice(0, 3)} ${String(Math.floor(c.hour)).padStart(2, "0")}:00`; };
const hoursText = (s) => { const h = s / ctx.GAME_HOUR; return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h >= 36 ? `${Math.round(h / 24)} days` : `${Math.round(h)} h`; };
/** Is any running line stopping in this district? */
const servedDistrict = (d) => ctx.st.lines.some((l) => !l.broken && ctx.st.vehicles.some((v) => v.line === l.id) && l.stations.some((id) => G.stationById(ctx.st, id)?.d === d));

/** What the current prices do over a whole day, compared with standard fares. */
function priceForecast(p) {
  const c = G.clock(ctx.st);
  let ride = 0, rev = 0, base = 0;
  for (let h = 0; h < 24; h += 0.5) {
    const d = G.demandAt(h, c.weekend).total;
    const e = G.priceEffect(p, h, c.weekend);
    ride += d * e.demandMult;
    rev += d * e.demandMult * e.fareMult;
    base += d;
  }
  return { riders: ride / base - 1, income: rev / base - 1, now: G.priceEffect(p, c.hour, c.weekend) };
}

function eventCard(e) {
  const type = G.EVENT_TYPES.find((t) => t.id === e.type);
  const dname = e.district ? DISTRICTS[e.district]?.name : null;
  const live = e.started && !e.done;
  const going = live && ctx.st.t < e.end;
  let status, body = "";
  if (e.done) status = e.success ? (e.reward ? `<span class="ok">✓ Bonus ${ctx.kr(e.reward)}</span>` : `<span class="ok">✓ Over</span>`) : `<span class="bad">✗ ${e.served}/${e.target} fans made it</span>`;
  else if (going) status = `<span class="liveTag">LIVE</span> ends in ${hoursText(e.end - ctx.st.t)}`;
  else if (live) status = `Fans heading home`;
  else status = `${whenOf(e.start)} · in ${hoursText(e.start - ctx.st.t)}`;
  if (G.weatherOf(e) === "rain") body = `<p>Wet rails: vehicles run ${Math.round((1 - e.slow) * 100)}% slower. Most cyclists and some walkers take the tram instead (+${Math.round((e.demand - 1) * 100)}% riders), and whoever doesn't fit under a stop's roof gives up sooner. A station's long canopy keeps everyone dry.</p>`;
  else if (e.slow) body = `<p>Vehicles run ${Math.round((1 - e.slow) * 100)}% slower. More people leave the car at home (+${Math.round((e.demand - 1) * 100)}% riders).</p>`;
  else {
    const f = Math.min(1, e.served / e.target);
    body = `<p>Bring <b>${e.target}</b> fans to ${ctx.esc(dname)} stations${e.reward ? ` for a <b>${ctx.kr(e.reward)}</b> city bonus` : ""}. Everyone takes the tram home afterwards too.</p>
      ${e.started || e.done ? `<div class="evBar"><i style="width:${f * 100}%"></i><span>${e.served} / ${e.target} fans</span></div>` : ""}
      ${!e.done && !servedDistrict(e.district) ? `<div class="broken">${icon("alert", 15)} No running line reaches ${ctx.esc(dname)} yet</div>` : ""}`;
  }
  return `<div class="evCard${going ? " live" : ""}${e.done ? " past" : ""}">
    <div class="evHead"><span class="evEmoji">${pic(e.emoji, 18)}</span><strong>${ctx.esc(e.title)}</strong>${type?.venue && !e.done ? `<button class="btn ghost" data-act="focusEvent" data-event="${e.uid}" title="Show on the map" aria-label="Show on the map">${icon("search", 16)}</button>` : ""}</div>
    <div class="evWhen">${status}</div>${e.done ? "" : body}</div>`;
}

// ---------------------------------------------------------------- your Sweden: links to other cities
const cityKey = (id) => `${ctx.keyFor("career")}.city.${id}`;
const hasOffice = (id) => id === ctx.st.city || (() => { try { return !!localStorage.getItem(cityKey(id)); } catch { return false; } })();
/** A tiny map of Sweden with the three cities and your links. */
function swedenSvg() {
  const here = G.CITY;
  const dots = G.CITY_LIST.map((c) => `<g class="rc${c.id === here.id ? " here" : hasOffice(c.id) ? " office" : ""}"><circle cx="${c.region.x}" cy="${c.region.y}" r="${c.id === here.id ? 3.4 : 2.6}"/><text x="${c.region.x + (c.region.x > 50 ? -4 : 4)}" y="${c.region.y + 1.2}" text-anchor="${c.region.x > 50 ? "end" : "start"}">${ctx.esc(c.name)}</text></g>`).join("");
  const lines = (ctx.st.links ?? []).filter((l) => G.CITIES[l.to]).map((l) => { const b = G.CITIES[l.to].region; return `<line class="rl ${l.mode}" x1="${here.region.x}" y1="${here.region.y}" x2="${b.x}" y2="${b.y}"/>`; }).join("");
  return `<svg class="sweden" viewBox="0 0 100 100" aria-label="Map of your cities"><path class="land" d="M62 2 L74 4 L80 14 L76 26 L82 34 L80 44 L74 52 L66 56 L58 64 L50 72 L44 82 L42 92 L36 98 L30 96 L28 88 L22 78 L20 68 L26 60 L34 52 L40 40 L46 28 L52 16 Z"/>${lines}${dots}</svg>`;
}
function regionHtml() {
  if (ctx.st.mode !== "career" && ctx.st.mode !== "free") return "";
  const central = G.terminalOf(ctx.st, "rail"), airport = G.terminalOf(ctx.st, "air");
  const apCheck = G.canBuildAirport(ctx.st);
  const rows = G.CITY_LIST.filter((c) => c.id !== G.CITY.id).map((c) => {
    const km = G.CITY_KM[G.CITY.id]?.[c.id] ?? 0;
    const modeRow = (mode) => {
      const m = G.LINK_MODES[mode];
      const l = (ctx.st.links ?? []).find((q) => q.to === c.id && q.mode === mode);
      if (l) return `<div class="linkRow"><span>${icon(mode === "air" ? "bolt" : "tram", 15)} ${m.name}</span><span class="svc"><button class="knob small" data-act="svc" data-link="${l.id}" data-d="-1" aria-label="One fewer">−</button><b>${l.services} ${m.unit}${l.services === 1 ? "" : "s"}</b><button class="knob small" data-act="svc" data-link="${l.id}" data-d="1" aria-label="One more">+</button></span><small>${(l.carried ?? 0).toLocaleString("sv-SE")} travellers</small></div>`;
      const chk = G.canOpenLink(ctx.st, c.id, mode);
      return `<div class="linkRow"><span>${icon(mode === "air" ? "bolt" : "tram", 15)} ${m.name}</span><button class="btn ${chk.ok ? "" : "ghost"}" data-act="openLink" data-to="${c.id}" data-mode="${mode}" ${chk.ok ? "" : "disabled"} title="${ctx.esc(chk.reason ?? "")}">Open · ${ctx.kr(G.linkCost(ctx.st, c.id, mode) + m.service)}</button>${chk.ok ? "" : `<small>${ctx.esc(chk.reason)}</small>`}</div>`;
    };
    const linked = (ctx.st.links ?? []).some((q) => q.to === c.id);
    const office = ctx.st.mode === "career" && linked ? `<button class="btn dark" data-act="visit" data-city="${c.id}">${hasOffice(c.id) ? `Go to ${ctx.esc(c.name)}` : `Open operations in ${ctx.esc(c.name)}`}</button>` : "";
    // old-style services (from before real trains) still show here; new routes are below
    const legacy = (ctx.st.links ?? []).some((q) => q.to === c.id && q.mode === "rail" && q.line == null);
    return office || legacy ? `<div class="cityRow"><div class="cityRowHead"><b>${ctx.esc(c.name)}</b><small>${km} km</small>${office}</div>${legacy ? modeRow("rail") : ""}</div>` : "";
  }).join("");
  return `<div class="chartTitle">Your Sweden <span>intercity</span></div>
    <div class="regionBox">${swedenSvg()}
      <div class="terminals">
        <div>${icon("star", 15)} Centralen: <b>${central ? ctx.esc(central.name) : "not chosen"}</b>${central ? "" : " <small>(pick a station in the Station tab)</small>"}</div>
        <div>${icon("bolt", 15)} Airport: ${airport ? `<b>${ctx.esc(airport.name)}</b>` : `<button class="btn ${apCheck.ok ? "" : "ghost"}" data-act="airport" ${apCheck.ok ? "" : "disabled"} title="${ctx.esc(apCheck.reason ?? "")}">Build ${ctx.esc(G.CITY.airport?.name ?? "airport")} · ${ctx.kr(G.AIRPORT_COST)}</button>${apCheck.ok ? "" : ` <small>${ctx.esc(apCheck.reason)}</small>`}`}</div>
        ${ctx.st.intercityEarned ? `<div>${icon("coin", 15)} Intercity fares so far: <b>${ctx.kr(ctx.st.intercityEarned)}</b></div>` : ""}
      </div>
    </div>
    ${rows}
    ${railHtml(central)}
    ${freightHtml()}
    ${airHtml(airport)}`;
}
/** Park and ride and a bike-share dock: what a station has, or the offer. */
function perksHtml(s) {
  if (s.portal || s.ferry || s.airport) return "";
  return Object.entries(G.PERKS).map(([k, p]) => s[k]
    ? `<div class="tip-note">${icon(k === "bikes" ? "bike" : "car", 14)} ${ctx.esc(p.name)}: ${ctx.esc(p.text)}</div>`
    : `<div class="perkRow"><span>${icon(k === "bikes" ? "bike" : "car", 15)} <b>${ctx.esc(p.name)}</b><small>${ctx.esc(p.text)}</small></span><button class="btn small" data-act="perk" data-perk="${k}" data-station="${s.id}" type="button" ${ctx.st.money < p.cost ? "disabled" : ""}>Add · ${ctx.kr(p.cost)}</button></div>`).join("");
}
/** The offer to make a station the freight yard. */
function yardOffer(s) {
  return `<div class="upgrade"><b>Make this your freight yard</b><ul><li>Goods trains leave here for the edge of the map: they pay by the tonne</li><li>Pick one among the jobs: every tonne by train is a lorry fewer in ${ctx.esc(DISTRICTS[s.d]?.name ?? "the district")}</li></ul><button class="btn" data-act="yard" data-station="${s.id}" ${ctx.st.money < G.YARD_COST ? "disabled" : ""}>${ctx.st.yard ? "Move the yard here" : "Make it the freight yard"} · ${ctx.kr(G.YARD_COST)}</button></div>`;
}
/** Goods trains: every destination, and your freight routes. */
function freightHtml() {
  const dests = Object.entries(G.RAIL_DEST[G.CITY.id] ?? {}).filter(([, d]) => !d.regional || d.km > 50);
  const yard = ctx.st.yard != null ? G.stationById(ctx.st, ctx.st.yard) : null;
  const ARROW = { N: "↑", S: "↓", E: "→", W: "←" };
  const rows = dests.map(([id, d]) => {
    const l = (ctx.st.links ?? []).find((q) => q.to === id && q.mode === "freight");
    const head = `<div class="routeHead"><b>${ctx.esc(d.name)}</b><small>${ARROW[d.side]} ${d.km} km</small>${l ? `<button class="btn ghost iconBtn" data-act="closeRail" data-link="${l.id}" type="button" title="Close the route (trains sold at half price)" aria-label="Close the route">${icon("close", 14)}</button>` : ""}</div>`;
    if (!l) {
      const c = G.canOpenFreight(ctx.st, id);
      return `<div class="routeRow">${head}<div class="fleetChips"><button class="btn${c.ok ? "" : " ghost"}" data-act="openFreight" data-to="${id}" type="button" ${c.ok ? "" : "disabled"}>Open${c.ok ? ` · ${ctx.kr(c.cost)}` : ""}</button>${c.ok ? "" : `<small>${ctx.esc(c.reason)}</small>`}</div></div>`;
    }
    const f = G.freightLoad(ctx.st, l), trains = ctx.st.vehicles.filter((v) => v.line === l.line);
    const chips = trains.map((v) => `<button class="planeChip" data-act="sellTrain" data-vehicle="${v.id}" type="button">${ctx.esc(MODEL[G.VEHICLES[v.type]?.base ?? v.type]?.short ?? "")}${icon("close", 11)}</button>`).join("");
    const share = f.demand ? Math.min(1, f.carried / f.demand) : 0;
    return `<div class="routeRow">${head}<div class="fleetChips">${chips || '<small class="muted">No trains yet</small>'}<button class="btn small" data-act="buyTrain" data-link="${l.id}" type="button">+ Train</button></div>
      <span class="meter wide"><i style="width:${Math.round(share * 100)}%"></i></span>
      <div class="barLabel small"><span>${f.carried.toLocaleString("sv-SE")} of ${f.demand.toLocaleString("sv-SE")} t a day</span><span>${f.cut ? "The line to the edge is cut" : `${ctx.kr(f.carried * G.FREIGHT_RATE)} a day`}</span></div></div>`;
  }).join("");
  return `<div class="chartTitle">Freight <span>${yard ? `from ${ctx.esc(yard.name)}` : "no yard yet"}</span></div>
    <p class="tip-note">${yard ? `Goods from ${ctx.esc(DISTRICTS[yard.d]?.name ?? "")} go by train instead of lorry: fewer delivery vans on its streets.` : "Make a station among the jobs your freight yard (Station tab, on your Centralen or any station), lay railway to an edge, and open a goods route."}${ctx.st.freightEarned ? ` So far: ${ctx.kr(ctx.st.freightEarned)}.` : ""}</p>${rows}`;
}
/** Regional and intercity trains: every destination from here, and your routes with their trains. */
function railHtml(central) {
  const dests = Object.entries(G.RAIL_DEST[G.CITY.id] ?? {});
  if (!dests.length) return "";
  const ARROW = { N: "↑", S: "↓", E: "→", W: "←" };
  const row = ([id, d]) => {
    const l = (ctx.st.links ?? []).find((q) => q.to === id && q.mode === "rail" && q.line != null);
    const head = `<div class="routeHead"><b>${ctx.esc(d.name)}</b><small>${ARROW[d.side]} ${d.km} km · ${ctx.kr(G.railFare(id))}</small>${l ? `<button class="btn ghost iconBtn" data-act="closeRail" data-link="${l.id}" type="button" title="Close the route (trains sold at half price)" aria-label="Close the route">${icon("close", 14)}</button>` : ""}</div>`;
    if (!l) {
      const c = G.canOpenRail(ctx.st, id);
      return `<div class="routeRow">${head}<div class="fleetChips"><button class="btn${c.ok ? "" : " ghost"}" data-act="openRail" data-to="${id}" type="button" ${c.ok ? "" : "disabled"}>Open · ${ctx.kr(G.railRouteFee(id))}</button>${c.ok ? "" : `<small>${ctx.esc(c.reason)}</small>`}</div></div>`;
    }
    const load = G.railLoad(ctx.st, l), served = load.demand ? Math.min(1, load.carried / load.demand) : 0;
    const trains = ctx.st.vehicles.filter((v) => v.line === l.line);
    // away beyond the edge: when it's back
    const back = (v) => { const c = G.timeOf({ ...ctx.st, t: ctx.st.t + (v.dwell ?? 0) }); return `${String(Math.floor(c.hour)).padStart(2, "0")}:${String(Math.floor((c.hour % 1) * 60)).padStart(2, "0")}`; };
    const chips = trains.map((v) => `<button class="planeChip" data-act="sellTrain" data-vehicle="${v.id}" type="button" title="Sell this train for ${ctx.kr((G.VEHICLES[v.type]?.cost ?? 0) / 2)}">${ctx.esc(MODEL[G.VEHICLES[v.type]?.base ?? v.type]?.short ?? G.VEHICLES[v.type]?.name ?? "")}<small>${v.away ? ` · back ${back(v)}` : ""}</small>${icon("close", 11)}</button>`).join("");
    const note = load.cut ? "The line to the edge is cut: mend the track (or the station) between Centralen and the edge" : !load.seats ? "Buy a train to start running" : load.seats > load.demand * 1.6 ? "Half empty: too many seats" : load.seats < load.demand * 0.9 ? `${(load.demand - load.seats).toLocaleString("sv-SE")} a day can't get a seat` : "Well matched";
    return `<div class="routeRow">${head}
      <div class="fleetChips">${chips || '<small class="muted">No trains yet</small>'}<button class="btn small" data-act="buyTrain" data-link="${l.id}" type="button">+ Train</button></div>
      <span class="meter wide${!load.seats || load.seats < load.demand * 0.9 ? " warm" : ""}"><i style="width:${Math.round(served * 100)}%"></i></span>
      <div class="barLabel small"><span>${load.carried.toLocaleString("sv-SE")} of ${load.demand.toLocaleString("sv-SE")} a day</span><span>${note}</span></div></div>`;
  };
  const group = (title, list) => (list.length ? `<h4 class="subTitle">${title}</h4>${list.map(row).join("")}` : "");
  const pull = G.cityPull(ctx.st);
  const pullNote = central ? `<p class="muted small">Travellers: ×${(pull.size * pull.conn * pull.link).toFixed(2)} · city size ×${pull.size.toFixed(2)} · lines at ${ctx.esc(central.name)} ×${pull.conn.toFixed(2)}${pull.airLink ? " · airport link ×1.15" : ctx.st.airport != null ? " · link the airport to Centralen with a line for ×1.15" : ""}</p>` : "";
  return `<div class="chartTitle">Trains out of town <span>${central ? `from ${ctx.esc(central.name)}` : "from your Centralen"}</span></div>
    ${pullNote}<p class="tip-note">Lay railway from your Centralen to the edge of the map on the side a town lies, then open the route and buy trains for it. They run on your track and leave the map at the edge.</p>
    ${group("Regional", dests.filter(([, d]) => d.regional))}${group("Intercity", dests.filter(([, d]) => !d.regional))}`;
}
/** Your air routes: each with its planes, and how well their seats match the people who want to fly. */
function airHtml(airport) {
  if (!airport) return "";
  const routes = (ctx.st.links ?? []).filter((l) => l.mode === "air");
  const rows = routes.map((l) => {
    const load = G.routeLoad(ctx.st, l);
    const chips = (l.planes ?? []).map((p) => { const a = G.AIRCRAFT[p.type]; return `<button class="planeChip" data-act="sellPlane" data-link="${l.id}" data-plane="${p.id}" type="button" title="Sell this ${ctx.esc(a.name)} for ${ctx.kr(a.cost / 2)}" aria-label="Sell this ${ctx.esc(a.name)}">${ctx.esc(a.short)}${icon("close", 11)}</button>`; }).join("");
    const served = load.demand ? Math.min(1, load.carried / load.demand) : 0;
    const note = !load.seats ? "Buy a plane to start flying" : load.seats > load.demand * 1.4 ? "Half empty: too many seats" : load.seats < load.demand * 0.9 ? `${(load.demand - load.seats).toLocaleString("sv-SE")} a day can't get a seat` : "Well matched";
    return `<div class="routeRow">
      <div class="routeHead"><b>${ctx.esc(G.destName(l.to))}</b><small>${G.airKm(l.to).toLocaleString("sv-SE")} km · ${ctx.kr(G.routeFare(l.to))}</small>
        <button class="btn ghost iconBtn" data-act="closeRoute" data-link="${l.id}" type="button" title="Close the route (planes sold at half price)" aria-label="Close the route">${icon("close", 14)}</button></div>
      <div class="fleetChips">${chips || '<small class="muted">No planes yet</small>'}<button class="btn small" data-act="buyPlane" data-link="${l.id}" type="button">+ Plane</button></div>
      <span class="meter wide${!load.seats || load.seats < load.demand * 0.9 ? " warm" : ""}"><i style="width:${Math.round(served * 100)}%"></i></span>
      <div class="barLabel small"><span>${load.carried.toLocaleString("sv-SE")} of ${load.demand.toLocaleString("sv-SE")} a day</span><span>${note}</span></div>
    </div>`;
  }).join("");
  return `<div class="chartTitle">Air routes <span>${routes.length ? `${routes.length} from ${ctx.esc(airport.name)}` : "from the airport"}</span></div>
    ${rows || '<p class="tip-note">No routes yet. Open one, then buy a plane for it: a small propeller plane for a short hop, a jumbo for New York.</p>'}
    <button class="btn" data-act="openRoutes" type="button">${icon("bolt", 16)} Open a route</button>`;
}
/** Switch to (or open) another city in this career. The bank moves with you. */
function visitCity(id) {
  if (ctx.st.mode !== "career" || id === ctx.st.city) return;
  const bank = ctx.st.money, from = ctx.st.city, era = ctx.st.era, trust = ctx.st.trust;
  const mirror = (ctx.st.links ?? []).filter((l) => l.to === id).map((l, k) => ({ id: k + 1, to: from, mode: l.mode, services: l.services, ...(l.planes ? { planes: l.planes.map((p) => ({ ...p })) } : {}), carried: 0, opened: 0 }));
  try { localStorage.setItem(cityKey(from), G.serialize(ctx.st)); } catch {}
  let next = null, fresh = false;
  try { const raw = localStorage.getItem(cityKey(id)); if (raw) { next = G.deserialize(raw); localStorage.removeItem(cityKey(id)); } } catch {}
  if (!next) {
    next = Modes.startMode("career", { city: id });
    next.era = era; next.trust = trust; next.links = mirror; next.nextLink = mirror.length;
    fresh = true;
  }
  next.money = bank;
  ctx.startGame(next, true);
  ctx.save();
  ctx.toast("briefcase", fresh ? `Welcome to ${G.CITY.name}!` : `Back in ${G.CITY.name}`, fresh ? `A new office, three districts to start. Your bank came with you: ${ctx.kr(bank)}.` : `Bank: ${ctx.kr(bank)}`);
  if (fresh) ctx.news(`The company opens an office in ${G.CITY.name}. Locals wonder what all the fuss is about.`);
}

/** How people get around: the share of trips possible without a car, and the trips that still need one. */
let trafficView = false;
function toggleTrafficView(on = !trafficView) {
  trafficView = on;
  ctx.R.setTrafficView(on);
  play("click");
  ctx.flashHint(on ? "Traffic on the map: amber streets are busy, red ones jammed. Press T again to hide it." : "Traffic view off.");
  renderPanel();
}
function tripsHtml() {
  const t = ctx.st.tripStats;
  if (!t) return "";
  const seg = (k, cls, label) => (t[k] > 0.005 ? `<span class="${cls}" style="flex:${t[k]}" title="${label}: ${Math.round(t[k] * 100)}%"></span>` : "");
  const served = (d) => ctx.st.stations.some((q) => q.d === d);
  const why = (q) => q.changes == null ? (!served(q.a) ? `no stop in ${ctx.esc(q.from)}` : !served(q.b) ? `no stop in ${ctx.esc(q.to)}` : "not connected")
    : q.changes > 0 ? `${q.changes} change${q.changes > 1 ? "s" : ""}, few stops nearby` : "too few stops nearby";
  const list = G.carTrips(ctx.st, 5);
  const era = ctx.st.mode === "career" ? ctx.st.era ?? 1 : ctx.st.look ?? 4;
  const drive = era === 1 ? "go by horse and cart" : "drive";
  return `<div class="tripsBox">
      <div class="chartTitle">Getting around <span>${t.trips.toLocaleString("sv-SE")} trips a day</span></div>
      <button class="btn ${trafficView ? "dark" : "ghost"} trafficBtn" data-act="trafficView" type="button">${trafficView ? "Hide traffic" : "Show traffic on the map"} <kbd>T</kbd></button>
      <button class="btn ${ctx.R.landUseOn ? "dark" : "ghost"} trafficBtn" data-act="landUse" type="button">${ctx.R.landUseOn ? "Hide homes and shops" : "Homes and shops"} <kbd>U</kbd></button>
      <div class="carFree"><b>${Math.round(t.carFree * 100)}%</b><span>of trips possible without a car<small>walking, cycling, or on your network (short walks between stops count)</small></span></div>
      <div class="tripBar">${seg("walk", "walk", "Walk")}${seg("bike", "bike", "Bike")}${seg("transit", "ride", "Your network")}${seg("car", "car", era === 1 ? "Horse and cart" : "Car")}${seg("stranded", "stuck", "Can't make the trip")}</div>
      <div class="exhaust">${t.horses ? "No exhaust yet: the wagons are pulled by horses." : `Exhaust from cars and lorries: <b>${(t.co2 ?? 0).toFixed(1)} t CO₂</b> a day`}</div>
      <div class="modeKey"><span class="walk">Walk</span><span class="bike">Bike</span><span class="ride">Your network</span><span class="car">${era === 1 ? "Horse and cart" : "Car"}</span><span class="stuck">Can't go</span></div>
      ${list.length ? `<div class="chartTitle">Trips that still need a car <span>connect these next</span></div>
      ${list.map((q) => `<div class="tripRow"><div><b>${ctx.esc(q.from)} → ${ctx.esc(q.to)}</b><small>${q.need.toLocaleString("sv-SE")} a day ${drive} or stay home · ${why(q)}</small></div><button class="btn ghost" data-act="showTrip" data-a="${q.a}" data-b="${q.b}" type="button">Show</button></div>`).join("")}` : `<div class="empty">Every trip in the city can be made without a car. Lagom perfect.</div>`}
    </div>`;
}
/** The city's people: who can make their trip without a car, and who can't yet. */
const MODE_ICON = { walk: "walk", bike: "bike", ride: "tram", car: "car", stuck: "home" };
function peopleHtml() {
  const list = ctx.st.residents ?? [];
  if (!list.length) return "";
  const order = { stuck: 0, car: 1, bike: 2, ride: 3, walk: 4 };
  const era = ctx.st.mode === "career" ? ctx.st.era ?? 1 : ctx.st.look ?? 4;
  const free = list.filter((p) => ["walk", "ride", "bike"].includes(p.mode)).length;
  const helpable = (p) => (p.mode === "car" || p.mode === "stuck" ? 2 - (p.near ?? 0) : 3);
  const rows = [...list].sort((a, b) => helpable(a) - helpable(b) || (order[a.mode] ?? 5) - (order[b.mode] ?? 5) || (b.switched ?? 0) - (a.switched ?? 0)).slice(0, peopleOpen ? list.length : 6).map((p) => {
    const glyph = icon(MODE_ICON[p.mode] ?? "people", 16);
    const mins = p.minutes ? ` · ${p.minutes} min` : "";
    return `<div class="personRow ${p.mode}"><span class="pIcon" aria-hidden="true">${glyph}</span><div><b>${ctx.esc(p.name)} <small>from ${ctx.esc(DISTRICTS[p.a]?.name ?? "")}</small></b><small>${ctx.esc(p.text)}${mins}${p.why && (p.mode === "car" || p.mode === "stuck") ? ` · ${ctx.esc(p.why)}` : ""}</small></div><button class="btn ghost" data-act="showPerson" data-person="${p.id}" type="button" aria-label="Show ${ctx.esc(p.name)}'s trip">Show</button></div>`;
  }).join("");
  return `<div class="tripsBox">
      <div class="chartTitle">The people <span>${free} of ${list.length} get there without a car</span></div>
      ${rows}
      ${list.length > 6 ? `<button class="linkBtn" data-act="morePeople" type="button">${peopleOpen ? "Show fewer" : `Show all ${list.length}`}</button>` : ""}
    </div>`;
}
let peopleOpen = false;
/** The town hall: who runs the council, the bank, a rival company, the big projects. */
function hallHtml() {
  if (ctx.st.mode !== "career" && ctx.st.mode !== "free") return "";
  const m = ctx.st.majority, owed = G.owed(ctx.st);
  const party = ctx.st.mode !== "career" ? "" : `<div class="tip-note">${icon("bank", 14)} ${m ? (m.party === "transit" ? `A transit-friendly council since ${m.year}: grants +20%.` : `The car party runs the council since ${m.year}: grants −10%, and they want roads.`) : "Elections are every four years in September (1950, 1954 and so on): most trips without a car, and happy riders, win you a transit-friendly council."}</div>`;
  const rival = ctx.st.rival ? `<div class="perkRow"><span>${icon("bus", 15)} <b>${ctx.esc(ctx.st.rival.name)}</b><small>Runs buses between ${ctx.esc(DISTRICTS[ctx.st.rival.a]?.name ?? "")} and ${ctx.esc(DISTRICTS[ctx.st.rival.b]?.name ?? "")}, taking 15% of your fares there. Link the two yourself, or buy them out.</small></span><button class="btn small" data-act="buyRival" type="button" ${ctx.st.money < G.rivalBuyout(ctx.st) ? "disabled" : ""}>Buy out · ${ctx.kr(G.rivalBuyout(ctx.st))}</button></div>` : "";
  const bank = `<div class="perkRow"><span>${icon("bank", 15)} <b>The bank</b><small>${owed ? `You owe ${ctx.kr(owed)}, paid back weekly.` : "Borrow for a big build: paid back over ten weeks at 12%."}</small></span><span class="row">${G.LOANS.map((a) => `<button class="btn small ghost" data-act="loan" data-amount="${a}" type="button">+${ctx.kr(a)}</button>`).join("")}${owed ? `<button class="btn small" data-act="repay" type="button" ${ctx.st.money < owed ? "disabled" : ""}>Repay</button>` : ""}</span></div>`;
  const mega = G.megaList(ctx.st).map((p) => {
    const q = ctx.st.megaprojects?.[p.id];
    const state = q?.done ? `<span class="tag good">Open</span>` : q ? `<span class="tag">${q.left} week${q.left === 1 ? "" : "s"} to go</span>` : `<button class="btn small" data-act="mega" data-id="${p.id}" type="button" ${ctx.st.money < p.cost || (ctx.st.mode === "career" && (ctx.st.era ?? 1) < p.era) ? "disabled" : ""}>Build · ${ctx.kr(p.cost)}</button>`;
    return `<div class="perkRow"><span>${icon("city", 15)} <b>${ctx.esc(p.name)}</b><small>${ctx.esc(p.text)} ${p.weeks} weeks; ${G.MEGA_KINDS[p.kind ?? "centre"]}.${ctx.st.mode === "career" && (ctx.st.era ?? 1) < p.era ? ` From ${G.ERAS[p.era - 1].year}.` : ""}</small></span>${state}</div>`;
  }).join("");
  // the city's ambitions (from 1968 in a career): targets for the whole network
  const amb = G.ambitionsOpen(ctx.st) ? `<div class="chartTitle">Ambitions <span>targets for the whole city</span></div>${G.AMBITIONS.map((a) => {
    const done = ctx.st.ambitions?.[a.id], f = Math.max(0, Math.min(1, a.progress(ctx.st) || 0));
    return `<div class="growRow"><div class="growHead"><b>${ctx.esc(a.name)}</b><span>${done ? `Met in ${done.year}` : `${Math.round(f * 100)}%`}</span></div><small class="muted">${ctx.esc(a.text)}</small><div class="evBar"><i style="width:${done ? 100 : f * 100}%"></i></div></div>`;
  }).join("")}` : "";
  const lg = G.legacy(ctx.st);
  const legacy = ctx.st.mode === "career" ? `<div class="chartTitle">Your legacy <span>${lg.total.toLocaleString("sv-SE")} points</span></div><div class="legacy">${lg.parts.map(([k, v]) => `<div><small>${ctx.esc(k)}</small><b>${v.toLocaleString("sv-SE")}</b></div>`).join("")}</div>` : "";
  return `<div class="chartTitle">Town hall <span>politics, money, big projects</span></div>${party}${rival}${bank}${mega}${amb}${legacy}`;
}
let citySub = "town"; // the City tab: the town itself, or out of town (trains and flights)
function cityHtml() {
  const out = (ctx.st.mode === "career" || ctx.st.mode === "free");
  const seg = (id, label) => `<button class="seg${citySub === id ? " active" : ""}" data-act="citySub" data-sub="${id}" type="button">${label}</button>`;
  const head = out ? `<div class="shopTabs">${seg("town", "Town")}${seg("out", "Out of town")}</div>` : "";
  if (out && citySub === "out") return head + regionHtml();
  return head + townHtml();
}
function townHtml() {
  const p = { ...G.DEFAULT_PRICING, ...(ctx.st.pricing ?? {}) };
  const fc = priceForecast(p);
  const ticket = Math.round(36 * fc.now.fareMult);
  const evs = ctx.st.happenings ?? [];
  const active = evs.filter((e) => e.started && !e.done);
  const coming = evs.filter((e) => !e.started).sort((a, b) => a.start - b.start);
  const past = evs.filter((e) => e.done).reverse();
  return `${tripsHtml()}${peopleHtml()}${hallHtml()}<div class="priceBox">
      <div class="chartTitle">Ticket prices <span>typical ride now ${ctx.kr(ticket)}</span></div>
      <label class="slider"><span>Base fare</span><input type="range" min="50" max="200" step="5" value="${Math.round(p.fare * 100)}" data-price="fare"><b>${Math.round(p.fare * 100)}%</b></label>
      <label class="slider"><span>Rush-hour extra</span><input type="range" min="0" max="60" step="5" value="${Math.round(p.peak * 100)}" data-price="peak"><b>+${Math.round(p.peak * 100)}%</b></label>
      <label class="toggle"><input type="checkbox" data-price="night" ${p.night ? "checked" : ""}><span>Cheap night tickets <small>−40% after 22:00, more night owls</small></span></label>
      <label class="toggle"><input type="checkbox" data-price="pass" ${p.pass ? "checked" : ""}><span>Monthly passes <small>−30% a ride for regulars, 18% more rides</small></span></label>
      <div class="smodes fareScheme">${G.FARE_SCHEMES.map((k) => `<button class="smode${(p.scheme ?? "distance") === k ? " on" : ""}" data-act="fareScheme" data-scheme="${k}" type="button">${{ distance: "By distance", flat: "Flat fare", zones: "Zones A·B·C" }[k]}</button>`).join("")}</div>
      <small class="muted">${{ distance: "Tickets cost more the further you ride.", flat: "One price anywhere: short hops cost more, long rides less. A few more ride.", zones: "Rings round the centre, the SL way: one zone is cheap, each zone you cross adds a step. A few more ride." }[p.scheme ?? "distance"]}</small>
      <div class="forecast"><div><small>Riders per day</small><b class="${fc.riders < -0.02 ? "down" : fc.riders > 0.02 ? "up" : ""}">${pct(fc.riders)}</b></div><div><small>Fare income per day</small><b class="${fc.income < -0.02 ? "down" : fc.income > 0.02 ? "up" : ""}">${pct(fc.income)}</b></div></div>
      <div class="tip-note">Compared with standard fares, on an uncrowded network. Raise prices when trams are packed and people give up. Lower them to fill empty seats and reach goals faster.${p.fare !== 1 || p.peak || p.night ? ` <button class="linkBtn" data-act="resetPrices">Back to standard</button>` : ""}</div>
    </div>
    <div class="chartTitle">City events <span>the paper announces them each morning</span></div>
    ${active.map(eventCard).join("")}${coming.map(eventCard).join("")}
    ${!active.length && !coming.length ? `<div class="empty">Nothing on yet. Concerts, derbies, markets and festivals get booked in districts your lines reach. Watch the morning paper.</div>` : ""}
    ${past.length ? `<div class="chartTitle">Earlier <span></span></div>${past.map(eventCard).join("")}` : ""}`;
}

ctx.$("tabBody").addEventListener("input", (e) => {
  const el = e.target.closest("[data-price]");
  if (!el || !ctx.st) return;
  const k = el.dataset.price;
  G.setPricing(ctx.st, { [k]: k === "night" || k === "pass" ? el.checked : Number(el.value) / 100 });
  // update the readouts in place so the slider keeps its grip
  const p = ctx.st.pricing, fc = priceForecast(p);
  const row = el.closest(".slider");
  if (row) row.querySelector("b").textContent = k === "fare" ? `${Math.round(p.fare * 100)}%` : `+${Math.round(p.peak * 100)}%`;
  const box = ctx.$("tabBody").querySelector(".forecast");
  if (box) {
    const [r, i] = box.querySelectorAll("b");
    r.textContent = pct(fc.riders); r.className = fc.riders < -0.02 ? "down" : fc.riders > 0.02 ? "up" : "";
    i.textContent = pct(fc.income); i.className = fc.income < -0.02 ? "down" : fc.income > 0.02 ? "up" : "";
  }
  const t = ctx.$("tabBody").querySelector(".priceBox .chartTitle span");
  if (t) t.textContent = `typical ride now ${ctx.kr(Math.round(36 * fc.now.fareMult))}`;
});
ctx.$("tabBody").addEventListener("change", (e) => {
  if (e.target.matches("[data-stoplevel]")) {
    // which platform this stop uses: pinned to a level, or the line's own choice
    const k = Number(e.target.dataset.stoplevel), v = e.target.value;
    ctx.checkpoint("platform level");
    const r = G.setStopLevel(ctx.st, ctx.editing, k, v === "auto" ? null : Number(v));
    if (r.ok) { play("click"); ctx.R.rebuildStations(); ctx.R.rebuildTrack(); ctx.syncLabels(true); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
    renderPanel();
    return;
  }
  if (e.target.matches("[data-shape]")) { shapeD = e.target.value; return; }
  if (e.target.matches("[data-events]")) { G.setEvents(ctx.st, e.target.checked); play("click"); return; }
  if (e.target.closest("[data-price]")) { play("click"); ctx.save(); }
  const col = e.target.closest("[data-colour]");
  if (col) {
    const l = G.lineById(ctx.st, Number(col.dataset.colour));
    if (!l || l.color === col.value) return;
    ctx.checkpoint("line colour");
    l.color = col.value;
    play("click");
    ctx.R.rebuildStations(); ctx.R.rebuildTrack(); ctx.syncLabels?.(true);
    renderPanel();
    return;
  }
  const mv = e.target.closest("[data-move]");
  if (mv && mv.value) {
    ctx.checkpoint("move vehicle");
    const r = G.transferVehicle(ctx.st, Number(mv.dataset.move), Number(mv.value));
    if (r.ok) { play("buy"); ctx.flashHint(`Moved to line ${r.to}. Anyone aboard got off at the nearest stop; it rolls out of line ${r.to}'s depot.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
    renderPanel();
    return;
  }
  const mu = e.target.closest("[data-museum]");
  if (mu) {
    ctx.checkpoint("museum line");
    const r = G.setMuseum(ctx.st, Number(mu.dataset.museum), mu.checked);
    play(r.ok ? "click" : "error");
    if (!r.ok) ctx.flashHint(r.reason);
    renderPanel();
    return;
  }
  const rt = e.target.closest("[data-rushheadway]");
  if (rt) {
    ctx.checkpoint("rush timetable");
    const r = G.setRushHeadway(ctx.st, Number(rt.dataset.rushheadway), Number(rt.value));
    play(r.ok ? "click" : "error");
    ctx.flashHint(r.ok ? (Number(rt.value) ? `Rush hours: every ${rt.value} min. The line needs ${r.needed} vehicles; outside the rush the extra ones wait at the ends.` : "Same timetable all day.") : r.reason);
    renderPanel();
    return;
  }
  const tt = e.target.closest("[data-headway]");
  if (tt) {
    ctx.checkpoint("timetable");
    const r = G.setHeadway(ctx.st, Number(tt.dataset.headway), Number(tt.value));
    play("click");
    ctx.flashHint(Number(tt.value) ? `Line timetable: every ${tt.value} min. That needs ${r.needed} vehicle${r.needed === 1 ? "" : "s"}. Vehicles wait at the ends to keep even gaps.` : "Timetable off: vehicles leave as soon as they're ready.");
    renderPanel();
  }
});

/** Emoji pins over event venues: what's coming, what's on. */
const eventMarks = new Map();
function syncEventMarkers() {
  const venues = new Map(ctx.R.festVenues().map((v) => [v.uid, v]));
  const show = (ctx.st.happenings ?? []).filter((e) => e.district && !e.done && e.start - ctx.st.t < 24 * ctx.GAME_HOUR);
  const keep = new Set();
  for (const e of show) {
    const type = G.EVENT_TYPES.find((t) => t.id === e.type);
    const v = venues.get(e.uid) ?? (type?.venue ? { x: type.venue[0], y: type.venue[1] } : null);
    if (!v) continue;
    keep.add(e.uid);
    let el = eventMarks.get(e.uid);
    if (!el) {
      el = document.createElement("button");
      el.className = "evMark";
      el.type = "button";
      el.addEventListener("click", () => setTab("city"));
      ctx.$("labels").appendChild(el);
      eventMarks.set(e.uid, el);
    }
    const p = ctx.R.project(v.x, v.y, 2.2);
    if (!p.visible) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    const going = e.started && ctx.st.t < e.end;
    const text = going ? `${e.served}/${e.target}` : e.started ? "going home" : `in ${hoursText(e.start - ctx.st.t)}`;
    const html = `<span class="em">${pic(e.emoji, 16)}</span><span>${text}</span>`;
    el.classList.toggle("live", going);
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }
  for (const q of (ctx.st.requests ?? []).filter((r) => r.state === "open" && r.kind === "place")) {
    const uid = "r" + q.id;
    keep.add(uid);
    let el = eventMarks.get(uid);
    if (!el) {
      el = document.createElement("button");
      el.className = "evMark req";
      el.type = "button";
      el.addEventListener("click", () => setTab("goals"));
      ctx.$("labels").appendChild(el);
      eventMarks.set(uid, el);
    }
    const p = ctx.R.project(q.x, q.y, 1.6);
    if (!p.visible) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    const html = `<span class="em">${pic(q.emoji, 16)}</span><span>${hoursText(q.deadline - ctx.st.t)}</span>`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }
  for (const [uid, el] of eventMarks) if (!keep.has(uid)) { el.remove(); eventMarks.delete(uid); }
  ctx.$("cityDot").hidden = !(ctx.st.happenings ?? []).some((e) => e.started && !e.done && ctx.st.t < e.end);
}

/** Rename in place: the name becomes a text field; Enter keeps it, Esc cancels. */
function renameInPlace(el, current, apply) {
  const input = document.createElement("input");
  input.className = "renameInput";
  input.value = current;
  input.maxLength = 32;
  el.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (keep) => {
    if (done) return; done = true;
    const v = input.value.trim();
    if (keep && v && v !== current) { ctx.checkpoint("rename"); apply(v); play("click"); ctx.syncLabels(true); }
    renderPanel();
  };
  input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); });
  input.addEventListener("blur", () => finish(true));
}
ctx.$("tabBody").addEventListener("click", (e) => {
  const rn = e.target.closest(".rename[data-act]");
  if (rn && ctx.st) {
    if (rn.dataset.act === "renameLine") { const l = G.lineById(ctx.st, Number(rn.dataset.line)); if (l) renameInPlace(rn, l.name ?? `Line ${l.number}`, (v) => (l.name = v)); }
    else { const s = G.headOf(ctx.st, Number(rn.dataset.station)); if (s) renameInPlace(rn, s.name, (v) => { for (const q of G.platformsOf(ctx.st, s.id)) q.name = v; }); }
    return;
  }
}, true);
ctx.$("tabBody").addEventListener("click", (e) => runAct(e.target.closest("button[data-act]")));
/** A panel button's action (also used by the floating station card, with its own buttons). */
function runAct(b) {
  if (!b || !ctx.st) return;
  const act = b.dataset.act;
  if (act === "addPlatform" || act === "removePlatform" || act === "spreadLines" || act === "stopPlat") {
    // building the station out: more platforms (or fewer), and which line stops at which
    const sid = Number(b.dataset.station);
    ctx.checkpoint({ addPlatform: "add a platform", removePlatform: "remove a platform", spreadLines: "spread lines over platforms", stopPlat: "pick a platform" }[act]);
    const r = act === "addPlatform" ? G.addPlatform(ctx.st, sid) : act === "removePlatform" ? G.removePlatform(ctx.st, sid) : act === "spreadLines" ? G.spreadLines(ctx.st, sid)
      : G.setStopPlatform(ctx.st, Number(b.dataset.line), Number(b.dataset.k), b.dataset.plat === "auto" ? null : Number(b.dataset.plat));
    if (r.ok) {
      play(act === "addPlatform" ? "build" : act === "removePlatform" ? "bulldoze" : "click");
      ctx.R.rebuildTrack(); ctx.R.rebuildStations(); ctx.markBuildings?.(true); ctx.syncLabels(true);
      if (act === "addPlatform") ctx.flashHint(`Platform ${r.station.platform} is built. Spread the lines over the platforms, or pick one for each.`);
      if (act === "removePlatform") ctx.flashHint("One platform fewer. Its track stays: bulldoze it if you want it gone.");
    } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
    renderPanel();
    return;
  }
  if (act === "stLevel") {
    // which platform a line uses here (or every line here), from the station page
    const [k0, k1] = b.dataset.target.split(":"), lv = b.dataset.v === "auto" ? null : Number(b.dataset.v);
    ctx.checkpoint("platform level");
    const r = k0 === "all" ? G.setStationLevel(ctx.st, Number(k1), lv) : G.setStopLevel(ctx.st, Number(k0), Number(k1), lv);
    if (r.ok) { play("click"); ctx.R.rebuildStations(); ctx.R.rebuildTrack(); ctx.syncLabels(true); if (r.failed?.length) ctx.flashHint(`Line${r.failed.length > 1 ? "s" : ""} ${r.failed.join(", ")} can't reach that level here.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
    renderPanel();
    return;
  }
  if (act === "openLine") { openLine = Number(b.dataset.line); play("click"); animateBody(1); renderPanel(); return; }
  if (act === "backLines") { openLine = null; animateBody(-1); if (ctx.tool === "edit") ctx.setTool("look"); play("click"); renderPanel(); return; }
  if (act === "newLine") { ctx.setTool("line"); return; }
  if (act === "followVeh") { ctx.startFollow(Number(b.dataset.veh)); return; }
  if (act === "create") ctx.finishLine(false);
  else if (act === "loop") ctx.finishLine(true);
  else if (act === "cancel") { ctx.lineDraft = []; ctx.setTool("look"); }
  else if (act === "edit") ctx.startEdit(Number(b.dataset.line));
  else if (act === "doneEdit") ctx.setTool("look");
  else if (act === "dropStop") ctx.dropStopAt(Number(b.dataset.k));
  else if (act === "appendMode") ctx.editAppend = !ctx.editAppend;
  else if (act === "splitAt") {
    ctx.checkpoint("split a line");
    const r = G.splitLine(ctx.st, ctx.editing, Number(b.dataset.k));
    if (r.ok) { play("build"); ctx.R.rebuildStations(); ctx.setTool("look"); openLinePage(r.line.id); ctx.flashHint(`Line ${r.line.number} runs on from there.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "clearVia") {
    ctx.checkpoint("shortest way");
    if (G.clearReroutes(ctx.st, ctx.editing).ok) { play("click"); renderPanel(); } else { ctx.history.pop(); ctx.updateUndoButtons(); }
  }
  else if (act === "copyLine") {
    ctx.checkpoint("copy a line");
    const r = G.copyLine(ctx.st, Number(b.dataset.line));
    if (r.ok) { play("build"); openLinePage(r.line.id); ctx.flashHint(`Line ${r.line.number}: a copy, with no vehicles yet. Edit it into a variant.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "joinLine") {
    ctx.checkpoint("join lines");
    const r = G.joinLines(ctx.st, Number(b.dataset.line), Number(b.dataset.with));
    if (r.ok) { play("build"); ctx.R.rebuildStations(); openLinePage(r.line.id); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  }
  else if (act === "toggleLoop") { const l = G.lineById(ctx.st, ctx.editing); if (l) ctx.applyEdit(l.stations, !l.loop, "loop change"); }
  else if (act === "reverse") { const l = G.lineById(ctx.st, ctx.editing); if (l) ctx.applyEdit([...l.stations].reverse(), l.loop, "reverse line"); }
  else if (act === "swap") {
    ctx.checkpoint("swap vehicles");
    const res = G.swapVehicles(ctx.st, Number(b.dataset.line), b.dataset.type);
    if (res.ok) { play("buy"); ctx.flashHint(`Swapped ${res.n} for bigger ones.${res.reason ? " " + res.reason : ""}`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(res.reason); }
  }
  else if (act === "lengthen" || act === "lengthenLine") {
    ctx.checkpoint("lengthen platform");
    const res = act === "lengthen" ? G.lengthenPlatform(ctx.st, Number(b.dataset.station)) : G.lengthenFor(ctx.st, Number(b.dataset.line), b.dataset.type);
    if (res.ok) { play("build"); ctx.rebuildStations(); ctx.flashHint(act === "lengthen" ? `The platform is ${res.len} tiles long now.` : `${res.n} platform${res.n === 1 ? "" : "s"} lengthened to ${res.need} tiles.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(res.reason); }
  }
  else if (act === "couple" || act === "uncouple") {
    ctx.checkpoint(act === "couple" ? "couple vehicles" : "uncouple vehicles");
    const res = (act === "couple" ? G.coupleVehicles : G.uncoupleVehicles)(ctx.st, Number(b.dataset.line));
    if (res.ok) { play(act === "couple" ? "buy" : "click"); ctx.flashHint(act === "couple" ? `Coupled ${res.n} pair${res.n === 1 ? "" : "s"}.` : `Uncoupled ${res.n} set${res.n === 1 ? "" : "s"}.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(res.reason); }
  }
  else if (act === "buy") {
    ctx.checkpoint("buy vehicle");
    const res = G.buyVehicle(ctx.st, Number(b.dataset.line), b.dataset.type);
    if (res.ok) play("buy"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(res.reason); }
  } else if (act === "shop") ctx.shopCard(Number(b.dataset.line));
  else if (act === "sell") { ctx.checkpoint("sell vehicle"); G.sellVehicle(ctx.st, Number(b.dataset.veh)); play("bulldoze"); }
  else if (act === "del") { ctx.checkpoint("delete line"); G.deleteLine(ctx.st, Number(b.dataset.line)); if (ctx.editing === Number(b.dataset.line)) ctx.setTool("look"); openLine = null; play("bulldoze"); ctx.R.rebuildStations(); }
  else if (act === "upgrade") {
    ctx.checkpoint("station upgrade");
    const res = G.upgradeStation(ctx.st, Number(b.dataset.station));
    if (res.ok) { play("goal"); ctx.R.rebuildStations(); ctx.R.popStation(G.groupOf(ctx.st, Number(b.dataset.station))); ctx.toast(res.level.name === "Hub" ? "⭐" : "🏛️", `${G.headOf(ctx.st, Number(b.dataset.station)).name} is now a ${res.level.name}`, res.level.perks[0]); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(res.reason); }
  } else if (act === "focusStation") { const s = G.stationById(ctx.st, Number(b.dataset.station)); if (s) ctx.R.flyTo(s.x, s.y, 9); }
  else if (act === "focusLine") {
    const l = G.lineById(ctx.st, Number(b.dataset.line));
    if (l?.path) {
      const xs = l.path.map((p) => p[0]), ys = l.path.map((p) => p[1]);
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      ctx.R.flyTo((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, Math.max(10, span * 1.4));
    }
  } else if (act === "planFrom") {
    ctx.planFrom(Number(b.dataset.station));
  } else if (act === "lineSort") {
    lineSort = b.dataset.sort; play("click"); renderPanel();
  } else if (act === "flowTo") {
    const q = G.stationById(ctx.st, Number(b.dataset.station));
    if (q) { ctx.selectStation(q.id); ctx.R.flyTo(q.x, q.y, 12); }
  } else if (act === "driverless") {
    ctx.checkpoint("driverless metro");
    const r = G.setDriverless(ctx.st, Number(b.dataset.line));
    if (r.ok) { play("goal"); ctx.flashHint(`Line ${G.lineById(ctx.st, Number(b.dataset.line))?.number}: no drivers from now on.`); renderPanel(); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "look") {
    if (G.setLook(ctx.st, Number(b.dataset.v)).ok) { play("click"); ctx.R.setState(ctx.st); ctx.markBuildings(true); ctx.syncLabels(true); }
  } else if (act === "growth") {
    if (G.setGrowth(ctx.st, Number(b.dataset.v)).ok) play("click");
  } else if (act === "fillDistrict" || act === "clearDistrict") {
    ctx.checkpoint(act === "fillDistrict" ? "build up a district" : "clear a district");
    const r = G.shapeDistrict(ctx.st, shapeD, act === "fillDistrict");
    if (r.ok) { play(act === "fillDistrict" ? "build" : "bulldoze"); ctx.markBuildings(true); ctx.flashHint(`${DISTRICTS[shapeD]?.name ?? ""}: ${r.n} lots ${act === "fillDistrict" ? "built up" : "cleared"}.`); }
    else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "central") {
    ctx.checkpoint("centralen");
    const r = G.setCentral(ctx.st, Number(b.dataset.station));
    if (r.ok) { play("goal"); ctx.R.rebuildStations(); ctx.toast("station", `${r.station.name} is your Centralen`, r.stranded?.length ? `No railway from here to the edge for ${r.stranded.join(", ")}: lay some, then move Centralen again or close those routes` : "Trains out of town leave from here now"); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "airport") {
    ctx.checkpoint("airport");
    const r = G.buildAirport(ctx.st);
    if (r.ok) { play("goal"); ctx.R.rebuildTrack(); ctx.R.rebuildStations(); ctx.markBuildings(true); ctx.syncLabels(true); ctx.R.flyTo(G.CITY.airport.x + 3, G.CITY.airport.y, 14); ctx.toast("flag", `${r.station.name} is open`, "Connect it with a line, then open flights"); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "openLink") {
    ctx.checkpoint("intercity");
    const r = G.openLink(ctx.st, b.dataset.to, b.dataset.mode);
    if (r.ok) { play("goal"); ctx.toast(b.dataset.mode === "air" ? "✈️" : "🚄", `${G.LINK_MODES[b.dataset.mode].name} to ${G.CITIES[b.dataset.to].name}`, "Travellers will start arriving at your terminal"); ctx.news(`New ${b.dataset.mode === "air" ? "flights" : "trains"} to ${G.CITIES[b.dataset.to].name}! The whole city wants a ticket.`); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "openRail") {
    ctx.checkpoint("rail route");
    const r = G.openRail(ctx.st, b.dataset.to);
    if (r.ok) { play("goal"); ctx.R.rebuildStations(); ctx.syncLabels(true); ctx.news(`New trains to ${r.line.name}! The timetable is printed, the platform clock wound.`); ctx.trainCard(r.link.id); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "fareScheme") {
    ctx.checkpoint("fares");
    G.setPricing(ctx.st, { scheme: b.dataset.scheme });
    play("click");
  } else if (act === "citySub") {
    citySub = b.dataset.sub;
    play("click");
  } else if (act === "netMap") {
    ctx.netMap.show();
    return;
  } else if (act === "sellTrain") {
    ctx.checkpoint("sell train");
    const r = G.sellVehicle ? G.sellVehicle(ctx.st, Number(b.dataset.vehicle)) : { ok: false };
    if (r.ok) play("click"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); if (r.reason) ctx.flashHint(r.reason); }
  } else if (act === "loan") {
    ctx.checkpoint("loan");
    const r = G.takeLoan(ctx.st, Number(b.dataset.amount));
    if (r.ok) play("coin"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); if (r.reason) ctx.flashHint(r.reason); }
  } else if (act === "repay") {
    ctx.checkpoint("repay");
    const r = G.repayLoans(ctx.st);
    if (r.ok) play("buy"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "buyRival") {
    ctx.checkpoint("buy rival");
    const r = G.buyRival(ctx.st);
    if (r.ok) play("goal"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "mega") {
    ctx.checkpoint("megaproject");
    const r = G.startMegaproject(ctx.st, b.dataset.id);
    if (r.ok) play("goal"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); if (r.reason) ctx.flashHint(r.reason); }
  } else if (act === "perk") {
    ctx.checkpoint(G.PERKS[b.dataset.perk]?.name.toLowerCase() ?? "station extra");
    const r = G.addPerk(ctx.st, Number(b.dataset.station), b.dataset.perk);
    if (r.ok) { play("buy"); ctx.R.rebuildStations(); ctx.R.rebuildBuildings(); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "yard") {
    ctx.checkpoint("freight yard");
    const r = G.setYard(ctx.st, Number(b.dataset.station));
    if (r.ok) play("goal"); else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "openFreight") {
    ctx.checkpoint("freight route");
    const r = G.openFreight(ctx.st, b.dataset.to);
    if (r.ok) { play("goal"); ctx.R.rebuildStations(); ctx.syncLabels(true); ctx.trainCard(r.link.id); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "buyTrain") {
    ctx.trainCard(Number(b.dataset.link));
    return;
  } else if (act === "closeRail") {
    ctx.checkpoint("close rail route");
    if (G.closeRail(ctx.st, Number(b.dataset.link)).ok) { play("bulldoze"); ctx.R.rebuildStations(); ctx.syncLabels(true); }
  } else if (act === "openRoutes") {
    ctx.airRoutesCard();
    return;
  } else if (act === "buyPlane") {
    ctx.aircraftCard(Number(b.dataset.link));
    return;
  } else if (act === "sellPlane") {
    ctx.checkpoint("sell plane");
    const r = G.sellAircraft(ctx.st, Number(b.dataset.link), Number(b.dataset.plane));
    if (r.ok) { play("click"); ctx.flashHint(`Sold for ${ctx.kr(r.refund)}.`); } else { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); }
  } else if (act === "closeRoute") {
    ctx.checkpoint("close route");
    if (G.closeRoute(ctx.st, Number(b.dataset.link)).ok) play("bulldoze");
  } else if (act === "svc") {
    const r = G.setServices(ctx.st, Number(b.dataset.link), Number(b.dataset.d));
    if (r.ok) play(Number(b.dataset.d) > 0 ? "buy" : "click"); else { play("error"); ctx.flashHint(r.reason); }
  } else if (act === "visit") {
    visitCity(b.dataset.city);
    return;
  } else if (act === "priority") {
    const l = G.lineById(ctx.st, Number(b.dataset.line));
    if (l) { l.priority = !l.priority; play("click"); ctx.flashHint(l.priority ? `Line ${l.number} has priority: other lines give way to it at junctions.` : `Line ${l.number} queues like everyone else at junctions.`); }
  } else if (act === "matchFleet") {
    ctx.checkpoint("match fleet");
    const r = G.matchFleet(ctx.st, Number(b.dataset.line));
    if (r.bought || r.sold) play(r.bought ? "buy" : "bulldoze");
    ctx.flashHint(r.reason ? `Bought ${r.bought}, then: ${r.reason}` : r.bought ? `Bought ${r.bought} vehicle${r.bought === 1 ? "" : "s"} for the timetable.` : `Sold ${r.sold} spare vehicle${r.sold === 1 ? "" : "s"}.`);
  } else if (act === "hours") {
    const l = G.lineById(ctx.st, Number(b.dataset.line));
    if (l) {
      const next = { all: "day", day: "night", night: "all" }[l.hours ?? "all"];
      G.setLineHours(ctx.st, l.id, next);
      play("click");
      ctx.flashHint(next === "day" ? `Line ${l.number} rests from 01:00 to 05:00: no running costs, but night owls can't use it.` : next === "night" ? `Line ${l.number} is now a night line: it runs from 23:00 to 05:00 only.` : `Line ${l.number} runs all day and all night.`);
    }
  } else if (act === "service") {
    const l = G.lineById(ctx.st, Number(b.dataset.line));
    if (l) { l.service = l.service === false; play("click"); ctx.flashHint(l.service ? `Night service on for line ${l.number}: worn vehicles get fixed at 02:00.` : `Night service off for line ${l.number}: cheaper, but worn vehicles will break down.`); }
  } else if (act === "focusReq") {
    const q = ctx.st.requests?.find((r) => r.id === Number(b.dataset.req));
    if (q?.kind === "place") ctx.R.flyTo(q.x, q.y, 10);
    else if (q?.kind === "traffic" || q?.kind === "carfree") { const c = G.DISTRICT_CENTERS[q.d]; if (c) ctx.R.flyTo(c.x, c.y, 16); if (q.kind === "carfree") ctx.setTool("streets"); }
    else if (q) { const a = G.DISTRICT_CENTERS[q.a], c = G.DISTRICT_CENTERS[q.b]; ctx.R.flyTo((a.x + c.x) / 2, (a.y + c.y) / 2, 40); }
  } else if (act === "showTrip") {
    const a = G.DISTRICT_CENTERS[b.dataset.a], c = G.DISTRICT_CENTERS[b.dataset.b];
    if (a && c) { ctx.R.flyTo((a.x + c.x) / 2, (a.y + c.y) / 2, Math.max(14, (Math.abs(a.x - c.x) + Math.abs(a.y - c.y)) * 0.9)); ctx.R.showTrip(a.x, a.y, c.x, c.y); }
    play("click");
  } else if (act === "showPerson") {
    const p = ctx.st.residents?.find((q) => q.id === Number(b.dataset.person));
    if (p) { ctx.R.flyTo((p.hx + p.dx) / 2, (p.hy + p.dy) / 2, Math.max(12, (Math.abs(p.hx - p.dx) + Math.abs(p.hy - p.dy)) * 0.9)); ctx.R.showTrip(p.hx, p.hy, p.dx, p.dy); }
    play("click");
  } else if (act === "morePeople") {
    peopleOpen = !peopleOpen;
    play("click");
  } else if (act === "trafficView") {
    toggleTrafficView();
  } else if (act === "landUse") {
    ctx.toggleLandUse();
  } else if (act === "resetPrices") { G.setPricing(ctx.st, { ...G.DEFAULT_PRICING }); play("click"); }
  else if (act === "focusEvent") {
    const ev = ctx.st.happenings?.find((q) => q.uid === Number(b.dataset.event));
    const v = ctx.R.festVenues().find((q) => q.uid === ev?.uid) ?? (() => { const t = G.EVENT_TYPES.find((q) => q.id === ev?.type); return t?.venue ? { x: t.venue[0], y: t.venue[1] } : null; })();
    if (v) ctx.R.flyTo(v.x, v.y, 9);
  } else if (act === "moveStation") {
    ctx.startMove(Number(b.dataset.station));
  } else if (act === "demolish") {
    const s = G.stationById(ctx.st, Number(b.dataset.station));
    if (s) for (const p of G.platformsOf(ctx.st, s.id)) ctx.doBulldoze({ x: p.x, y: p.y }, null);
  }
  renderPanel();
  ctx.updateHud(true);
}

  return {
    setTab,
    renderPanel,
    runAct,
    platformStepper,
    lineSummary: (l) => { const vs = ctx.st.vehicles.filter((v) => v.line === l.id), ls = lineStats(l); return { vs, ls, status: lineStatus(l, vs, ls), books: booksOf(l), riders: riders(l), name: lineName(l) }; },
    setCollapsed,
    panelLine: () => openLine,
    whenOf,
    toggleTrafficView,
    openLinePage,
    syncEventMarkers,
  };
}
