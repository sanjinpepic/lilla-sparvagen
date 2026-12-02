// build menus
import * as G from "./world.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createBuildMenus(ctx) {
// ---------------------------------------------------------------- build menus
// The hotbar has categories (Transport, Roads): each opens a panel of tools grouped in tabs, a
// little like a city builder's menus. Number keys still pick tools directly, and open their menu.
function openCat(cat, sub = null) {
  ctx.catOpen = cat;
  const panel = ctx.$("catPanel");
  panel.hidden = !cat;
  document.querySelectorAll(".catGroup").forEach((g) => (g.hidden = g.dataset.cat !== cat));
  document.querySelectorAll(".tool.cat").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.cat === cat)));
  if (cat) showSub(cat, sub ?? panel.querySelector(`.catGroup[data-cat="${cat}"]`).dataset.last ?? panel.querySelector(`.catGroup[data-cat="${cat}"] .catTab`).dataset.sub);
  syncToolButtons();
}
function closeCat() { if (ctx.catOpen) openCat(null); }
function showSub(cat, sub) {
  const g = document.querySelector(`.catGroup[data-cat="${cat}"]`);
  if (!g) return;
  g.dataset.last = sub;
  g.querySelectorAll(".catTab").forEach((b) => { b.classList.toggle("on", b.dataset.sub === sub); b.setAttribute("aria-selected", String(b.dataset.sub === sub)); });
  g.querySelectorAll(".catTiles").forEach((t) => (t.hidden = t.dataset.sub !== sub));
  fillPrices();
}
/** Which category and tab hold the current tool (and flavour). */
function homeOf(t) {
  if (t === "busstop") return ["transport", ctx.stopMode === "pier" ? "ferry" : "bus"];
  if (t === "station") return ["transport", ctx.stationLevel === "under" ? "metro" : "tram"];
  if (t === "track") return ["transport", ctx.trackLevel === "street" ? "tram" : "train"];
  if (t === "road") return ctx.roadMode === "tram" ? ["transport", "tram"] : ["roads", "roads"];
  return ctx.SUB_OF[t] ?? null;
}
/** Light up the tool (and its flavour, and its category) that's in use. */
function syncToolButtons() {
  const mode = ctx.tool === "streets" ? ctx.streetMode : ctx.tool === "busstop" ? ctx.stopMode : ctx.tool === "traffic" ? ctx.trafficMode : ctx.tool === "tunnel" ? ctx.tunnelMode : ctx.tool === "station" ? ctx.stationLevel : ctx.tool === "track" ? ctx.trackLevel : ctx.tool === "road" ? ctx.roadMode : null;
  document.querySelectorAll(".tool[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === ctx.tool && (!b.dataset.mode || b.dataset.mode === mode)));
  const home = homeOf(ctx.tool);
  document.querySelectorAll(".tool.cat").forEach((b) => b.classList.toggle("active", ctx.catOpen ? ctx.catOpen === b.dataset.cat : home?.[0] === b.dataset.cat));
  // a tool picked by key opens its menu, at the tab you're on if that tab has it (Station is in
  // both Tram and Metro), else at the tool's own tab
  // (and if the menu that's open has the tool, it stays: Road is in both Transport and Roads)
  const groupOf = (c) => document.querySelector(`.catGroup[data-cat="${c}"]`);
  const openG = ctx.catOpen && groupOf(ctx.catOpen);
  let cat = home?.[0], sub = home?.[1];
  if (openG?.querySelector(".tool.active")) {
    cat = ctx.catOpen;
    const shown = openG.dataset.last;
    sub = openG.querySelector(`.catTiles[data-sub="${shown}"] .tool.active`) ? shown : openG.querySelector(".tool.active").closest(".catTiles").dataset.sub;
  } else if (home) {
    const shown = groupOf(cat)?.dataset.last;
    if (shown && groupOf(cat).querySelector(`.catTiles[data-sub="${shown}"] .tool.active`)) sub = shown;
  }
  // a menu opened to show the tutorial what it's pointing at stays open until the step is done
  if (openG?.querySelector(".tutHi") && cat !== ctx.catOpen) return;
  if (cat && home && !ctx.menuLock) {
    if (ctx.catOpen !== cat) { ctx.catOpen = cat; openCat(cat, sub); }
    else if (groupOf(cat).dataset.last !== sub) showSub(cat, sub);
  }
}
/** Prices on the tiles. */
function fillPrices() {
  if (!ctx.st) return;
  const P = G.PRICES;
  const price = { sink: "the difference", viaduct: `${ctx.kr(P.viaduct)}/tile`, track: `${ctx.kr(P.track)}/tile`, station: ctx.kr(P.station), depot: ctx.kr(P.depot), tunnel: `${ctx.kr(P.tunnel)}/tile`, bus: ctx.kr(P.busStop), pier: ctx.kr(P.pier), road: `${ctx.kr(P.road)}/tile`, streettrack: `${ctx.kr(P.street)}/tile`, fast: `${ctx.kr(P.highspeed)}/tile`, tramstreet: `${ctx.kr(P.road + P.street)}/tile`, oneway: `${ctx.kr(G.ROAD_TYPES[1].cost)}/tile`, boulevard: `${ctx.kr(G.ROAD_TYPES[2].cost)}/tile`, highway: `${ctx.kr(G.ROAD_TYPES[3].cost)}/tile`, promenade: `${ctx.kr(G.ROAD_TYPES[4].cost)}/tile`, lane: "150 kr/tile", carfree: "300 kr/tile", bike: "120 kr/tile", cycle: "400 kr/tile", normal: "free", lights: ctx.kr(G.TRAFFIC_CONTROLS.lights.cost), priority: ctx.kr(G.TRAFFIC_CONTROLS.priority.cost), roundabout: ctx.kr(G.TRAFFIC_CONTROLS.roundabout.cost), zone30: `${ctx.kr(G.TRAFFIC_CONTROLS.zone30.cost)}/tile`, nothrough: `${ctx.kr(G.TRAFFIC_CONTROLS.nothrough.cost)}/tile`, nosign: "free" };
  document.querySelectorAll(".catPanel .price").forEach((el) => (el.textContent = price[el.dataset.price] ?? ""));
  markAfford();
}
/** What one of each tile costs (one tile of a way), for greying out what you can't afford. */
function unitCost(key) {
  const P = G.PRICES, T = G.TRAFFIC_CONTROLS, R = G.ROAD_TYPES;
  return { viaduct: P.viaduct, track: P.track, station: P.station, depot: P.depot, tunnel: P.tunnel, bus: P.busStop, pier: P.pier, road: P.road, streettrack: P.street, fast: P.highspeed, tramstreet: P.road + P.street,
    oneway: R[1].cost, boulevard: R[2].cost, highway: R[3].cost, promenade: R[4].cost, lane: 150, carfree: 300, bike: 120, cycle: 400,
    lights: T.lights.cost, priority: T.priority.cost, roundabout: T.roundabout.cost, zone30: T.zone30.cost, nothrough: T.nothrough.cost }[key] ?? 0;
}
let affordMoney = null;
/** Grey out the tiles you can't afford one of right now (called as the money changes). */
function markAfford() {
  if (!ctx.st) return;
  const m = Math.floor(ctx.st.money / 100);
  if (m === affordMoney) return false;
  affordMoney = m;
  document.querySelectorAll(".catPanel .tool.tile").forEach((b) => {
    const cost = unitCost(b.querySelector(".price")?.dataset.price);
    b.classList.toggle("dear", cost > 0 && ctx.st.money < cost);
  });
  return true;
}
/** A tutorial step pointing at a tool inside a build menu: open the menu there, and light up its button. */
function revealTutTarget() {
  const el = document.querySelector(".catPanel .tutHi");
  if (!el) return;
  const cat = el.closest(".catGroup")?.dataset.cat, sub = el.closest(".catTiles")?.dataset.sub;
  if (!cat) return;
  if (ctx.catOpen !== cat) openCat(cat, sub); else showSub(cat, sub);
  document.querySelector(`.tool.cat[data-cat="${cat}"]`)?.classList.add("tutHi");
}

  return {
    openCat,
    closeCat,
    showSub,
    homeOf,
    syncToolButtons,
    revealTutTarget,
    markAfford,
    unitCost,
  };
}
