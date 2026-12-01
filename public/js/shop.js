// vehicle shop
import * as G from "./world.js";
import { MODEL, isLocal, KIND_LABEL, MODELS } from "./fleet.js";
import { vehicleSvg } from "./vehicleArt.js";
import { icon } from "./icons.js";
import { play } from "./audio.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createShop(ctx) {
// ---------------------------------------------------------------- vehicle shop
let shopKind = "tram";
function shopCard(lineId) {
  const l = G.lineById(ctx.st, lineId);
  if (!l) return;
  // open on the kind this line already runs; bus lines only take buses and track lines never do
  shopKind = MODEL[G.mainType(ctx.st, l)]?.kind ?? (l.ferry ? "ferry" : l.bus ? "bus" : "tram");
  const order = (m) => [G.vehicleLock(ctx.st, m.id) ? 1 : 0, isLocal(m, G.CITY.name) ? 0 : 1, G.ERA_OF[m.id] ?? 1, m.cost];
  const byOrder = (a, b) => { const x = order(a), y = order(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const render = () => {
    const tabs = Object.entries(KIND_LABEL).filter(([k]) => (l.ferry ? k === "ferry" : l.bus ? k === "bus" : k !== "bus" && k !== "ferry")).map(([k, label]) => `<button class="seg${k === shopKind ? " active" : ""}" data-kind="${k}" type="button">${label}</button>`).join("");
    const trainsOk = G.railOk(ctx.st, l);
    const items = MODELS.filter((m) => m.kind === shopKind).sort(byOrder).map((m) => {
      // what this line would need for it: railway, and platforms long enough
      const needRail = G.NEEDS_RAIL.has(m.kind) && !trainsOk;
      const need = G.platformNeed(m.id), short = !needRail && G.platformLock(ctx.st, l, m.id);
      const plan = short ? G.lengthenPlan(ctx.st, l, m.id) : null;
      const lock = G.vehicleLock(ctx.st, m.id) ?? (needRail ? "Needs railway: this line runs in the street" : plan?.blocked.length ? `No room for ${need}-tile platforms at ${plan.blocked[0]}` : null);
      const tags = [
        isLocal(m, G.CITY.name) ? `<span class="tag local">Local</span>` : "",
        ctx.st.mode === "career" && G.ERA_OF[m.id] === ctx.st.era && !lock ? `<span class="tag new">New</span>` : "",
        m.accel >= 1.4 ? `<span class="tag">Quick off the mark</span>` : m.accel && m.accel <= 0.65 ? `<span class="tag">Slow to start</span>` : "",
        m.curve ? `<span class="tag">Tilts in bends</span>` : "",
        G.NEEDS_RAIL.has(m.kind) ? `<span class="tag">Railway only</span>` : "",
        need > 1 ? `<span class="tag${short ? " warn" : ""}">${need}-tile platforms</span>` : "",
      ].join("");
      const locked = !!lock;
      const extra = plan && !plan.blocked.length ? plan.cost : 0;
      const poor = ctx.st.money < m.cost + extra;
      return `<div class="shopItem${locked ? " locked" : ""}">
        ${vehicleSvg(m)}
        <div class="shopHead"><strong>${ctx.esc(m.name)}</strong><span>${m.flag} ${ctx.esc(m.city)}</span></div>
        ${tags ? `<div class="shopTags">${tags}</div>` : ""}
        <p>${ctx.esc(m.blurb)}</p>
        <div class="shopStats">
          <span title="Passengers">${icon("people", 14)} ${m.cap}</span>
          <span title="Top speed">${icon("bolt", 14)} ${Math.round(m.speed * 22)} km/h</span>
          <span title="Running cost per game hour">${icon("wrench", 14)} ${ctx.kr(G.VEHICLES[m.id].run * G.wageOf(ctx.st) * ctx.GAME_HOUR)}/h</span>
          <span title="Price per seat">${icon("coin", 14)} ${ctx.kr(Math.round(m.cost / m.cap))}/seat</span>
        </div>
        <button class="btn${poor || locked ? "" : " dark"}" data-buy="${m.id}" type="button" ${poor || locked ? "disabled" : ""}>${locked ? `${icon("lock", 15)} ${ctx.esc(lock.replace(/\.$/, ""))}` : extra ? `Lengthen ${plan.stops.length} platform${plan.stops.length === 1 ? "" : "s"} + buy · ${ctx.kr(m.cost + extra)}` : `Buy · ${ctx.kr(m.cost)}`}</button>
      </div>`;
    }).join("");
    ctx.$("card").className = "card wide";
    ctx.$("card").innerHTML = `<div class="shopTop"><div><h2>Buy a vehicle</h2><p class="muted">For <span class="chip" style="background:${l.color}">${l.number}</span> ${ctx.esc(l.stations.map((id) => G.stationById(ctx.st, id)?.name).join(" – "))} · you have ${ctx.kr(ctx.st.money)}</p></div><button class="btn ghost" data-close type="button">Close</button></div>
      <div class="shopTabs" role="tablist">${tabs}</div>
      <div class="shopGrid">${items}</div>`;
    ctx.$("card").querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => { shopKind = b.dataset.kind; play("click"); render(); }));
    ctx.$("card").querySelector("[data-close]").addEventListener("click", closeShop);
    ctx.$("card").querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => {
      const m = MODEL[b.dataset.buy];
      ctx.checkpoint("buy vehicle");
      // platforms too short for it: lengthen them first (one click, one undo)
      if (G.platformLock(ctx.st, l, m.id)) {
        const r = G.lengthenFor(ctx.st, lineId, m.id);
        if (!r.ok) { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(r.reason); return; }
        ctx.rebuildStations();
      }
      const res = G.buyVehicle(ctx.st, lineId, m.id);
      if (!res.ok) { ctx.history.pop(); ctx.updateUndoButtons(); play("error"); ctx.flashHint(res.reason); return; }
      play("buy");
      closeShop();
      ctx.flashHint(`${m.flag} ${m.name} is rolling out of the depot onto line ${l.number}.`);
      ctx.renderPanel();
      ctx.updateHud(true);
    }));
  };
  render();
  ctx.$("overlay").hidden = false;
}
function closeShop() {
  ctx.$("overlay").hidden = true;
  ctx.$("card").className = "card";
}

  return {
    shopCard,
    closeShop,
  };
}
