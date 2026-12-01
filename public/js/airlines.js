// Air routes: open routes from the airport, and buy the aircraft that fly them.
import * as G from "./world.js";
import { icon } from "./icons.js";
import { play } from "./audio.js";

const REGION_TITLE = { Sweden: "In Sweden", Nordic: "Nordic capitals", Europe: "Europe", World: "Long-haul" };
const KIND_LABEL = { prop: "Propeller", jet: "Jet", tailjet: "Jet, engines at the tail", jumbo: "Jumbo jet" };

/** Built once in main; `ctx` reads the game's live state. */
export function createAirlines(ctx) {
  const kr = (n) => ctx.kr(n);
  const esc = (s) => ctx.esc(s);
  const km = (n) => `${Math.round(n).toLocaleString("sv-SE")} km`;

  /** Every destination, by region, with what a route there would cost. */
  function routesCard() {
    const flying = new Set((ctx.st.links ?? []).filter((l) => l.mode === "air").map((l) => l.to));
    const groups = Object.keys(REGION_TITLE).map((region) => {
      const rows = Object.entries(G.AIR_DEST).filter(([id, d]) => d.region === region && id !== G.CITY.id).map(([id, d]) => {
        const c = G.canOpenRoute(ctx.st, id);
        const action = flying.has(id)
          ? `<span class="tag">${icon("check", 12)} Flying</span>`
          : `<button class="btn${c.ok ? "" : " ghost"}" data-open="${id}" type="button" ${c.ok ? "" : "disabled"} title="${esc(c.reason ?? "")}">Open · ${kr(G.routeFee(id))}</button>`;
        return `<div class="destRow"><div><b>${esc(d.name)}</b><small>${km(G.airKm(id))} · ${kr(G.routeFare(id))} a ticket</small></div>
          <span class="meter" title="How many people want to fly there"><i style="width:${Math.round(d.pop * 100)}%"></i></span>${action}</div>`;
      }).join("");
      return rows ? `<section><h4>${REGION_TITLE[region]}</h4>${rows}</section>` : "";
    }).join("");
    ctx.showCard(`<h2 class="withIcon">${icon("bolt", 24)} Open an air route</h2>
      <p class="muted">Then buy aircraft for it. The bar is how many people want to fly there; longer flights sell dearer tickets.</p>
      <div class="destList">${groups}</div>`, [{ label: "Close", cls: "dark", do: () => {} }], () => {});
    ctx.$("card").classList.add("wide");
    ctx.$("card").querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
      ctx.checkpoint("air route");
      const r = G.openRoute(ctx.st, b.dataset.open);
      if (!r.ok) { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); return; }
      play("goal");
      ctx.news(`New route: ${G.destName(r.link.to)}! The travel agents are already printing posters.`);
      ctx.renderPanel();
      aircraftCard(r.link.id);
    }));
  }

  /** The aircraft for one route: what each would carry there, and what it costs. */
  function aircraftCard(linkId) {
    const l = ctx.st.links?.find((q) => q.id === linkId && q.mode === "air");
    if (!l) return;
    const dist = G.airKm(l.to), load = G.routeLoad(ctx.st, l), best = G.suggestAircraft(ctx.st, l.to);
    const rows = Object.entries(G.AIRCRAFT).map(([id, a]) => {
      const lock = G.aircraftLock(ctx.st, id, l.to);
      const trips = G.tripsPerDay(id, dist), perDay = Math.round(a.seats * trips);
      return `<div class="acRow${lock ? " locked" : ""}">
        <div class="acInfo"><b>${esc(a.name)}${id === best && !lock ? ` <span class="tag good">Best fit</span>` : ""}</b>
          <small>${KIND_LABEL[a.kind]} · ${a.seats} seats · range ${km(a.range)}</small>
          <small>${lock ? `<span class="bad">${esc(lock)}</span>` : `Here: ${trips.toFixed(1)} round trips a day, ${perDay.toLocaleString("sv-SE")} seats a day each way · ${kr(a.seats * G.PLANE_RUN)}/h to run`}</small></div>
        <button class="btn" data-buy="${id}" type="button" ${lock || ctx.st.money < a.cost ? "disabled" : ""}>Buy · ${kr(a.cost)}</button></div>`;
    }).join("");
    ctx.showCard(`<h2 class="withIcon">${icon("bolt", 24)} ${esc(G.destName(l.to))}</h2>
      <div class="statTiles four">
        <div><small>Distance</small><b>${km(dist)}</b></div>
        <div><small>Ticket</small><b>${kr(G.routeFare(l.to))}</b></div>
        <div><small>Want to fly</small><b>${load.demand.toLocaleString("sv-SE")}/day</b></div>
        <div><small>Your seats</small><b class="${load.seats && load.seats < load.demand ? "bad" : ""}">${load.seats.toLocaleString("sv-SE")}/day</b></div>
      </div>
      <div class="acList">${rows}</div>`, [{ label: "Done", cls: "dark", do: () => {} }], () => {});
    ctx.$("card").classList.add("wide");
    ctx.$("card").querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => {
      ctx.checkpoint("aircraft");
      const r = G.buyAircraft(ctx.st, l.id, b.dataset.buy);
      if (!r.ok) { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); return; }
      play("buy");
      ctx.renderPanel();
      aircraftCard(l.id);
    }));
  }

  /** The trains for one rail route: what each would carry there, and what it costs. */
  function trainCard(linkId) {
    const l = ctx.st.links?.find((q) => q.id === linkId && (q.mode === "rail" || q.mode === "freight"));
    if (!l?.line) return;
    const goods = l.mode === "freight";
    const d = G.RAIL_DEST[G.CITY.id]?.[l.to], fast = G.fastShare(ctx.st, l);
    const fl = goods ? G.freightLoad(ctx.st, l) : null;
    const load = goods ? { demand: fl.demand, seats: fl.capacity } : G.railLoad(ctx.st, l);
    const per = goods ? 3 : 1; // a goods train carries about three times its seats in tonnes
    // the trains you can buy, the ones that fit best first; the rest only counted
    const all = Object.entries(G.VEHICLES).filter(([id, v]) => v.kind === "train" && v.units === 1 && v.base === id);
    const types = all.filter(([id]) => !G.vehicleLock(ctx.st, id));
    const later = all.length - types.length;
    const perDay = (id) => G.VEHICLES[id].cap * per * G.railTripsPerDay(ctx.st, l, id);
    const short = Math.max(0, load.demand - load.seats);
    // best fit: the cheapest that covers the travellers still without a seat, or else the roomiest
    const covers = types.filter(([id]) => perDay(id) >= short).sort((a, b) => a[1].cost - b[1].cost);
    const best = short > 0 ? (covers[0]?.[0] ?? [...types].sort((a, b) => perDay(b[0]) - perDay(a[0]))[0]?.[0]) : null;
    types.sort((a, b) => (b[0] === best) - (a[0] === best) || perDay(b[0]) / b[1].cost - perDay(a[0]) / a[1].cost);
    const rows = types.map(([id, v]) => {
      const lock = G.vehicleLock(ctx.st, id);
      const trips = G.railTripsPerDay(ctx.st, l, id), held = v.hs && fast < 0.5;
      return `<div class="acRow${lock ? " locked" : ""}">
        <div class="acInfo"><b>${esc(v.name)}${id === best ? ` <span class="tag good">Best fit</span>` : ""}${v.hs ? ` <span class="tag${held ? "" : " good"}">High-speed</span>` : ""}</b>
          <small>${v.cap} seats · ${G.trainKmh(id)} km/h${held ? " · held to 160 km/h: the line out of town isn't high-speed" : ""}</small>
          <small>${lock ? `<span class="bad">${esc(lock)}</span>` : `Here: ${trips.toFixed(1)} round trips a day, ${Math.round(v.cap * per * trips).toLocaleString("sv-SE")} ${goods ? "tonnes" : "seats"} a day each way · ${kr(v.run * G.wageOf(ctx.st))}/h to run`}</small></div>
        <button class="btn" data-buy="${id}" type="button" ${lock || ctx.st.money < v.cost ? "disabled" : ""}>Buy · ${kr(v.cost)}</button></div>`;
    }).join("");
    ctx.showCard(`<h2 class="withIcon">${icon("route", 24)} ${esc(d?.name ?? l.to)}</h2>
      <div class="statTiles four">
        <div><small>Distance</small><b>${km(d?.km ?? 0)}</b></div>
        <div><small>${goods ? "Per tonne" : "Ticket"}</small><b>${kr(goods ? G.FREIGHT_RATE : G.railFare(l.to))}</b></div>
        <div><small>${goods ? "Goods to send" : "Want to travel"}</small><b>${load.demand.toLocaleString("sv-SE")}${goods ? " t" : ""}/day</b></div>
        <div><small>${goods ? "Your capacity" : "Your seats"}</small><b class="${load.seats && load.seats < load.demand ? "bad" : ""}">${load.seats.toLocaleString("sv-SE")}${goods ? " t" : ""}/day</b></div>
      </div>
      <p class="muted">${Math.round(fast * 100)}% of the way out of town is high-speed track, viaduct or tunnel.${fast < 0.5 ? " Make it more than half and high-speed trains run flat out." : ""}</p>
      <div class="acList">${rows}</div>${later ? `<p class="muted small">${later} more train${later === 1 ? "" : "s"} arrive in later years.</p>` : ""}`, [{ label: "Done", cls: "dark", do: () => {} }], () => {});
    ctx.$("card").classList.add("wide");
    ctx.$("card").querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => {
      ctx.checkpoint("train");
      const r = (goods ? G.buyFreightTrain : G.buyTrainFor)(ctx.st, l.id, b.dataset.buy);
      if (!r.ok) { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); return; }
      play("buy");
      ctx.renderPanel();
      trainCard(l.id);
    }));
  }

  return { routesCard, aircraftCard, trainCard };
}
