// Interface helpers: a right-click menu on the map, a search box (find a station, line, district or
// sight), and keys you can rebind. main.js wires them to the game.
import * as G from "./world.js";
import { DISTRICTS, LANDMARKS, ZONE } from "./map.js";
import { tr } from "./i18n.js";
import { icon } from "./icons.js";

// ---------------------------------------------------------------- keys you can rebind
// Each action has its usual key. A rebound key stands in for the usual one, and the usual one then
// does nothing (unless another action was moved onto it).
export const KEY_ACTIONS = [
  ["w", "Pan forward"], ["s", "Pan back"], ["a", "Pan left"], ["d", "Pan right"],
  ["q", "Turn left"], ["e", "Turn right"], ["z", "Zoom in"], ["x", "Zoom out"],
  [" ", "Pause / play"], ["p", "Problems"], ["n", "Next problem"], ["t", "Traffic view"], ["u", "Land use"], ["b", "Underground"],
  ["g", "Signals (underground)"], ["r", "Metro under a full line"],
  ["k", "Photo mode"], ["m", "Mute"], ["/", "Find"], ["h", "Controls"], ["i", "Show / hide the panel"], ["[", "Level down (building)"], ["]", "Level up (building)"],
];
export const keyLabel = (k) => (k === " " ? "Space" : k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));
/** A key → the usual key it stands for ("" for one that's been moved away). */
export function keyRemap(bound = {}) {
  const map = new Map();
  for (const [usual] of KEY_ACTIONS) if (bound[usual] && bound[usual] !== usual) map.set(bound[usual], usual);
  for (const [usual] of KEY_ACTIONS) if (bound[usual] && bound[usual] !== usual && !map.has(usual)) map.set(usual, "");
  return map;
}

/** Built once by main.js; `ctx` reads the game's live state. */
export function createInterface(ctx) {
  const $ = (id) => document.getElementById(id);
  const esc = ctx.esc;

  // ---------------------------------------------------------------- right-click menu
  let menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  document.addEventListener("pointerdown", (e) => { if (menu && !menu.contains(e.target)) closeMenu(); }, true);
  window.addEventListener("keydown", (e) => { if (menu && e.key === "Escape") { closeMenu(); e.stopPropagation(); } }, true);
  /** What you can do here: the vehicle, stop or street under the pointer, and the tile itself. */
  function contextMenu(e, tile) {
    closeMenu();
    const st = ctx.st;
    if (!st || !tile) return;
    const items = [];
    const i = G.idx(tile.x, tile.y), d = DISTRICTS[st.grid[i]];
    const vid = ctx.R.pickVehicle(e.clientX, e.clientY);
    if (vid != null) {
      const v = st.vehicles.find((q) => q.id === vid), l = v && G.lineById(st, v.line);
      items.push(["Follow", "look", () => ctx.startFollow(vid)]);
      items.push(["Ride in the cab", "tram", () => { ctx.startFollow(vid); ctx.toggleCab("cab"); }]);
      if (l) items.push([`Open line ${l.number}`, "line", () => { ctx.setTab("lines"); ctx.openLinePage(l.id); }]);
    }
    const s = G.topStationAt(st, tile.x, tile.y);
    if (s) {
      items.push([`${s.name}: info`, "people", () => ctx.selectStation(s)]);
      const lines = st.lines.filter((l) => l.stations.includes(s.id));
      for (const l of lines.slice(0, 3)) {
        items.push([`Open line ${l.number}`, "line", () => { ctx.setTab("lines"); ctx.openLinePage(l.id); }]);
        // this line at this stop: take the stop out, or split the line here
        if (l.stations.length > 2) items.push([`Remove from line ${l.number}`, "close", () => ctx.stopActions.dropFromLine(l.id, s.id)]);
        const k = l.stations.findIndex((q) => G.groupOf(st, q) === G.groupOf(st, s.id));
        if (ctx.stopActions.canSplitAt(l, k)) items.push([`Split line ${l.number} here`, "route", () => ctx.stopActions.splitAt(l.id, s.id)]);
      }
      items.push(["New line from here", "line", () => ctx.lineFrom(s)]);
      items.push(["Plan a trip from here", "route", () => ctx.planFrom(s)]);
    } else if (st.zone[i] === ZONE.STREET && !G.isWater(st, i)) {
      items.push(["Street info", "route", () => ctx.roadInfo(tile)]);
      if (G.canPlaceBusStop(st, tile.x, tile.y).ok) items.push(["Bus stop here", "bus", () => ctx.placeBusStop(tile)]);
      if (G.canPlaceStation(st, tile.x, tile.y).ok) items.push(["Stop here", "tram", () => ctx.placeStation(tile)]);
    }
    items.push(["Centre here", "target", () => ctx.R.flyTo(tile.x, tile.y)]);
    if (!st.backdrop) items.push(["Bulldoze…", "bulldoze", () => ctx.setTool("bulldoze")]);
    menu = document.createElement("div");
    menu.className = "ctxMenu board";
    menu.setAttribute("role", "menu");
    menu.innerHTML = `${d ? `<div class="ctxHead">${esc(tr(d.name))}</div>` : ""}${items.map(([label, ic], k) => `<button type="button" role="menuitem" data-k="${k}">${icon(ic, 15)} ${esc(tr(label))}</button>`).join("")}`;
    document.body.appendChild(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(e.clientX, innerWidth - r.width - 8)}px`;
    menu.style.top = `${Math.min(e.clientY, innerHeight - r.height - 8)}px`;
    menu.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      const fn = items[Number(b.dataset.k)]?.[2];
      closeMenu();
      ctx.play("click");
      fn?.();
    });
    menu.querySelector("button")?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- the search box
  let box = null;
  function results(q) {
    const st = ctx.st;
    const n = q.trim().toLowerCase();
    if (!st || !n) return [];
    const hit = (s) => tr(s).toLowerCase().includes(n) || s.toLowerCase().includes(n);
    const out = [];
    const seen = new Set();
    for (const s of st.stations) {
      const h = G.headOf(st, s.id) ?? s;
      if (seen.has(h.id) || !hit(h.name)) continue;
      seen.add(h.id);
      out.push({ kind: s.pier ? "Pier" : s.bus ? "Bus stop" : "Station", name: h.name, go: () => { ctx.R.flyTo(h.x, h.y, 9); ctx.selectStation(h); } });
    }
    for (const l of st.lines) {
      const name = l.name ?? `${l.ferry ? "Ferry" : l.bus ? "Bus" : "Line"} ${l.number}`;
      if (!hit(name) && String(l.number) !== n) continue;
      const first = G.stationById(st, l.stations[0]);
      out.push({ kind: "Line", name, color: l.color, go: () => { if (first) ctx.R.flyTo(first.x, first.y); ctx.setTab("lines"); ctx.openLinePage(l.id); } });
    }
    const where = new Map();
    for (let i = 0; i < st.grid.length; i++) { const c = st.grid[i]; if (!DISTRICTS[c]) continue; const w = where.get(c) ?? [0, 0, 0]; w[0] += i % 96; w[1] += Math.floor(i / 96); w[2]++; where.set(c, w); }
    for (const [c, d] of Object.entries(DISTRICTS)) {
      if (!hit(d.name) || !where.has(c)) continue;
      const [sx, sy, k] = where.get(c);
      out.push({ kind: "District", name: d.name, go: () => ctx.R.flyTo(Math.round(sx / k), Math.round(sy / k), 18) });
    }
    for (const l of LANDMARKS) if (hit(l.name)) out.push({ kind: "Sight", name: l.name, go: () => ctx.R.flyTo(l.x, l.y, 9) });
    return out.slice(0, 8);
  }
  function openSearch() {
    if (!ctx.st) return;
    if (box) { box.querySelector("input").focus(); return; }
    box = document.createElement("div");
    box.className = "searchBox board";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", tr("Find"));
    box.innerHTML = `<input type="search" placeholder="${esc(tr("Find a station, line, district or sight"))}" aria-label="${esc(tr("Find"))}"><div class="searchList" role="listbox"></div>`;
    document.body.appendChild(box);
    const input = box.querySelector("input"), list = box.querySelector(".searchList");
    let found = [], at = 0;
    const draw = () => {
      list.innerHTML = found.length ? found.map((r, k) => `<button type="button" role="option" class="${k === at ? "on" : ""}" data-k="${k}">${r.color ? `<span class="chip" style="background:${r.color}"></span>` : ""}<b>${esc(tr(r.name))}</b><small>${esc(tr(r.kind))}</small></button>`).join("")
        : input.value.trim() ? `<p class="muted">${esc(tr("Nothing by that name."))}</p>` : "";
    };
    const pick = (k) => { const r = found[k]; closeSearch(); if (r) { ctx.play("click"); r.go(); } };
    input.addEventListener("input", () => { found = results(input.value); at = 0; draw(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSearch(); }
      else if (e.key === "Enter") { e.preventDefault(); pick(at); }
      else if (e.key === "ArrowDown") { e.preventDefault(); at = Math.min(found.length - 1, at + 1); draw(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); at = Math.max(0, at - 1); draw(); }
    });
    list.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pick(Number(b.dataset.k)); });
    input.addEventListener("blur", () => setTimeout(() => { if (box && !box.contains(document.activeElement)) closeSearch(); }, 150));
    input.focus();
  }
  function closeSearch() { if (box) { box.remove(); box = null; } }

  // ---------------------------------------------------------------- the keys card (in Settings)
  function keysHtml(bound = {}) {
    return KEY_ACTIONS.map(([usual, label]) => `<div class="setRow keyRow"><span><b>${esc(tr(label))}</b></span><button type="button" class="keyBtn" data-key="${esc(usual)}">${esc(keyLabel(bound[usual] ?? usual))}</button></div>`).join("")
      + `<div class="setRow"><span><small>${esc(tr("Click a key, then press the new one. Esc keeps it as it was."))}</small></span><button type="button" class="btn ghost small" data-keys="reset">${esc(tr("Reset keys"))}</button></div>`;
  }
  /** Wire the keys rows in the open settings card; `save(bound)` stores the new bindings. */
  function wireKeys(root, bound, save) {
    root.querySelectorAll(".keyBtn").forEach((b) => b.addEventListener("click", () => {
      const usual = b.dataset.key;
      b.textContent = tr("Press a key…");
      b.classList.add("listening");
      const grab = (e) => {
        e.preventDefault(); e.stopPropagation();
        window.removeEventListener("keydown", grab, true);
        b.classList.remove("listening");
        const k = e.key.toLowerCase();
        if (k !== "escape" && !["shift", "control", "alt", "meta", "tab"].includes(k)) {
          // a key already in use by another action: they swap
          const other = KEY_ACTIONS.find(([u]) => u !== usual && (bound[u] ?? u) === k)?.[0];
          if (other) bound[other] = bound[usual] ?? usual;
          bound[usual] = k;
          for (const [u] of KEY_ACTIONS) if (bound[u] === u) delete bound[u];
          save(bound);
        }
        root.querySelectorAll(".keyBtn").forEach((q) => { q.textContent = keyLabel(bound[q.dataset.key] ?? q.dataset.key); });
      };
      window.addEventListener("keydown", grab, true);
    }));
    root.querySelector('[data-keys="reset"]')?.addEventListener("click", () => {
      for (const k of Object.keys(bound)) delete bound[k];
      save(bound);
      root.querySelectorAll(".keyBtn").forEach((q) => { q.textContent = keyLabel(q.dataset.key); });
    });
  }

  return { contextMenu, closeMenu, openSearch, closeSearch, keysHtml, wireKeys, get searching() { return !!box; } };
}
