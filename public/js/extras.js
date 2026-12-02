// photo mode
import * as G from "./world.js";
import { play } from "./audio.js";
import { DISTRICTS, LANDMARKS } from "./map.js";
import { tr } from "./i18n.js";
import { icon } from "./icons.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createExtras(ctx) {
// ---------------------------------------------------------------- photo mode
// The interface steps aside. Frame the shot, pick the light (any hour), blur the edges for a
// miniature look, and save it as a picture.
let photo = null; // { tilt, focus, hour, wasSpeed }
function photoMode(on) {
  if (on && !ctx.st) return;
  if (on && !photo) {
    ctx.$("overlay").hidden = true;
    photo = { tilt: 1, focus: 0.5, hour: null, wasSpeed: ctx.speed };
    document.body.classList.add("photo");
    let bar = ctx.$("photoBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "photoBar";
      bar.className = "photoBar";
      document.body.appendChild(bar);
    }
    const hourNow = G.timeOf(ctx.st).hour;
    bar.innerHTML = `<b>Photo mode</b>
      <label>Miniature <input type="range" min="0" max="2" step="0.1" value="1" data-ph="tilt"></label>
      <label>Focus <input type="range" min="0.2" max="0.8" step="0.02" value="0.5" data-ph="focus"></label>
      <label>Light <input type="range" min="0" max="24" step="0.25" value="${hourNow.toFixed(2)}" data-ph="hour"></label>
      <button type="button" data-ph="postcard" data-tip="A postcard view of the city's sights, one after another">Postcard</button>
      <button type="button" data-ph="golden" data-tip="The warm light just before sunset">Golden hour</button>
      <button type="button" data-ph="freeze">${ctx.speed ? "Freeze" : "Unfreeze"}</button>
      <button type="button" class="primary" data-ph="save">Save picture</button>
      <button type="button" data-ph="exit">Done</button>`;
    bar.hidden = false;
    bar.querySelectorAll("input").forEach((el) => el.addEventListener("input", () => {
      const k = el.dataset.ph, v = Number(el.value);
      if (k === "hour") photo.hour = v; else photo[k] = v;
      ctx.R.setTiltShift(photo.tilt, photo.focus);
    }));
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.ph === "exit") photoMode(false);
      else if (b.dataset.ph === "freeze") { ctx.setSpeed(ctx.speed ? 0 : photo.wasSpeed || 1); b.textContent = ctx.speed ? "Freeze" : "Unfreeze"; }
      else if (b.dataset.ph === "save") savePhoto();
      else if (b.dataset.ph === "postcard") nextPostcard();
      else if (b.dataset.ph === "golden") {
        const [, set] = ctx.R.daylightNow();
        photo.hour = Math.max(0, set - 0.6);
        bar.querySelector('[data-ph="hour"]').value = photo.hour.toFixed(2);
      }
    });
    ctx.R.setTiltShift(photo.tilt, photo.focus);
    ctx.flashHint("Photo mode: frame your shot. Esc or Done to go back.");
  } else if (!on && photo) {
    document.body.classList.remove("photo");
    const bar = ctx.$("photoBar");
    if (bar) bar.hidden = true;
    ctx.R.setTiltShift(0);
    photo = null;
  }
}
// postcards: each of the city's sights in turn, from a low angle with the city behind it
let postcardAt = -1;
function nextPostcard() {
  const open = LANDMARKS.filter((l) => !ctx.st.open || ctx.st.open.includes(ctx.st.grid[G.idx(l.x, l.y)]));
  const list = open.length ? open : LANDMARKS;
  if (!list.length) return;
  postcardAt = (postcardAt + 1) % list.length;
  const l = list[postcardAt];
  const yaw = [0.6, 2.2, 3.8, 5.2][postcardAt % 4];
  ctx.R.postcard(l.x, l.y, 7 + (postcardAt % 3) * 2, yaw, 0.28 + (postcardAt % 2) * 0.12);
  ctx.flashHint(l.name);
}
function savePhoto() {
  let shot;
  try { shot = ctx.R.snapshot(); } catch { return ctx.flashHint("Couldn't take a picture this time."); }
  const a = document.createElement("a");
  a.href = shot;
  const t = G.timeOf(ctx.st);
  a.download = `lilla-sparvagen-${G.CITY.id}-day${t.day}-${String(Math.floor(photo?.hour ?? t.hour)).padStart(2, "0")}h.png`;
  document.body.appendChild(a); a.click(); a.remove();
  play("coin");
  const flash = document.createElement("div");
  flash.className = "photoFlash";
  document.body.appendChild(flash);
  setTimeout(() => flash.remove(), 450);
}

// ---------------------------------------------------------------- what's new
// Shown once after an update, the first time you enter a city (and any time from the main menu).
const NEWS_ID = "2026-12-skylines";
function whatsNew(force, back = () => {}) {
  let seen = null;
  try { seen = localStorage.getItem("lilla.news"); } catch {}
  if (!force && (seen === NEWS_ID || !ctx.st || ctx.st.backdrop)) return;
  if (!force && !ctx.$("overlay").hidden) { setTimeout(() => whatsNew(false, back), 2000); return; } // wait for any open card (the tutorial, a report)
  if (!force && ctx.st?.tutorial != null) return; // a brand-new player gets the tutorial instead
  try { localStorage.setItem("lilla.news", NEWS_ID); } catch {}
  const item = (t, d) => `<li><b>${tr(t)}</b> ${tr(d)}</li>`; // whole sentences with markup: translated here, not on screen
  ctx.showCard(`<h2>What's new</h2><ul class="newsList">
    ${item("Every city's skyline.", "Stockholm gets Riddarholmen and Katarina churches, the Vasa museum, Kaknäs tower and Kista Science Tower. Göteborg gets Feskekôrka, Masthugget church, the Eriksberg crane, Poseidon, Gothia Towers and Älvsborgsbron. Malmö gets its town hall, the Kockums crane, Ribersborg cold bath house, Hyllie water tower and the Öresund bridge. Göteborg C and Malmö C each look like themselves as the Grand Central.")}
    ${item("Railway and street track.", "Track in a street is tram track; off the street, in tunnels and on viaducts it's railway. Metros and trains run on railway only, crossing streets at level crossings where booms come down and cars wait. Long trains take bends slowly, so straight railway pays.")}
    ${item("Platform length.", "A platform runs 1 to 6 tiles along the track. Trams fit on one tile, metros need two or three, long-distance trains four: lengthen platforms on a station's card, or with one click from the shop.")}
    ${item("Interchanges and the Grand Central.", "Where trams, buses, metro or trains meet at one station, it becomes an interchange. Bring trains, the metro and trams or buses together and a Hub can become the city's Grand Central, after Stockholm Central.")}
    ${item("30 new achievements.", "In sections, with a progress bar for the ones you count towards: 50 vehicles, a million riders, 12 models, 8 countries, a jumbo jet to Tokyo.")}
    ${item("Stations in any order.", "Build the street, the tunnel or the viaduct first, in any order: a drag across another level's track passes over or under it, and a stop on a street crossing leaves the cross street open.")}
    ${item("Trams, metros, trains, buses and ferries from round the world.", "The Tatra T3, K2 and KT8D5, Škoda 14T and 15T, Milan's Ventotto, the PCC streamliner, a Düwag GT6, Amsterdam's Werkspoor 3G, Zürich's Tram 2000, the London Tube, Moscow's 81-717, the Copenhagen Metro, the Shinkansen 0 and E5, the TGV and the ICE. Buses from the Renault TN6 and the Routemaster to the Ikarus bendy bus and the tram-like Exqui.City; ferries from the Vaporetto and the Star Ferry to the Staten Island Ferry and Stockholm's flying electric P-12.")}
    ${item("Couple them in pairs.", "A full-up line can run its trams, metros and trains as coupled sets: twice the room, one driver, one slot on the track. Every stop needs a longer platform first.")}
    ${item("A century, year by year.", "The clock now runs with your city, and the eras take longer to earn. New vehicles reach the shop through the years in between, like the 1910 motor car with trailer.")}
    ${item("Move stations.", "Drag a station, stop, pier or depot to another tile (or Move on its card): it keeps its name, crowd and lines.")}
    ${item("Air routes.", "Fly from the airport to Visby, London, New York and more, with a fleet from the Saab Scandia to the A350 and the 747. Match the plane to the route: seats a day against the people who want to fly.")}
    ${item("Viaducts.", "Track up on pillars, over streets, tram streets and water, with a ramp up from street track and stations on the viaduct. A station can have a platform on all three levels.")}
    ${item("Tunnels under everything.", "Tunnels are their own level now: dig under a tram street, across it or along it, and the street track and its lines stay as they are.")}
    ${item("Sink track.", "Tunnel ▸ Sink track puts street track underground for the difference in price, stations and all.")}
    ${item("Roadworks.", "Some mornings a street is dug up for the day: cones, stripy barriers and a little digger. Your trams and buses crawl past; pay the crew to hurry from the problems list.")}
    ${item("Full-up lines.", "When a line's vehicles already queue nose to tail, the game offers bigger ones (swapped in where they stand) or a station upgrade, not more of the same.")}
    ${item("A living city.", "Lots are homes or shops and grow round your stations: buildings boing up inside toy scaffolding with a crane, and a bulldozer toots along whatever you knock down. People walk to the stop, cafés put tables out, vans deliver, repair trucks fix breakdowns.")}
    ${item("See your network.", "Hold Track or Tunnel and the whole network shows over the map, tunnels in purple. Hold Line and every route floats in its colour, with its vehicles ringed. Press <kbd>U</kbd> for homes and shops.")}
    ${item("Lights after dark.", "Headlights, tail lights and a pool of light ahead of every tram, train and bus; cars light up too.")}
    ${item("Tidier menus.", "The pause menu in groups, settings with switches, clearer stats and goals, a proper controls sheet, and one icon set throughout.")}
    ${item("Stations at junctions.", "Underground, right in the junction hall; on a street crossing, right on it (painted on the road, so the cross street stays open); elsewhere on the street, just beside it.")}
    ${item("Rain.", "Grey skies, wet shiny streets and umbrellas. Cyclists take the tram instead, and whoever doesn't fit under a stop's roof gives up sooner: a good day for station upgrades.")}
    ${item("Ride as a passenger.", "Follow a tram and press <kbd>V</kbd> for a window seat, among the other riders. <kbd>C</kbd> is still the driver's cab.")}
    ${item("People at the windows.", "Zoom in: the riders sit at the windows, as many as are aboard, and show up against the lit windows at night.")}
    ${item("Göteborg and Malmö challenges.", "A ferry over the älv, Way Out West, Malmöfestivalen, a line out to Turning Torso, and a very wet day.")}
    ${item("Build menus.", "Transport and Roads open menus with tabs, like a city builder. Roads ▸ Traffic has lights, roundabouts and signs; the city paints its own crossings.")}
    ${item("Tunnels and nature.", "Lit tunnels from the cab, grass and trees that sway in the wind, a sky dome and morning mist.")}
    ${item("Ferries.", "Transport ▸ Ferry: a pier on each shore, link them with the Line tool, and boats sail over the water.")}
  </ul>`, [{ label: "Let's go", cls: "dark", do: back }], back);
}

// ---------------------------------------------------------------- who's that? a card for a clicked car, cyclist or rider
const CAR_NAMES = { carriage: "a horse-drawn carriage", model_t: "a Model T", humpback: "a 1940s Volvo", beetle: "a Beetle", amazon: "a Volvo Amazon", vwbus: "a VW bus", hatch: "a hatchback", estate: "an estate car", suv: "an SUV" };
function showUnit(u) {
  let extra = {};
  if (u.kind === "rider") {
    const s = G.stationById(ctx.st, u.ref.sid), p = u.ref.p;
    const dest = G.stationById(ctx.st, p.dest);
    extra = { from: s?.id, to: dest?.id, purpose: p.purpose, at: G.headOf(ctx.st, s?.id)?.name ?? s?.name, waited: Math.round(((ctx.st.t - p.t0) / G.GAME_HOUR) * 60), angry: (ctx.st.t - p.t0) / G.PATIENCE > 0.65 };
  } else if (u.kind === "car") extra = { vehicle: CAR_NAMES[u.type] ?? "a car" };
  const t = G.travellerFor(ctx.st, u.kind, u.gx, u.gy, u.seed, extra);
  if (!t) return;
  ctx.R.selectUnit(u);
  ctx.R.showTrip(t.hx, t.hy, t.dx, t.dy);
  play("click");
  let card = ctx.$("unitCard");
  if (!card) {
    card = document.createElement("div");
    card.id = "unitCard";
    card.className = "unitCard";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Who's that");
    document.body.appendChild(card);
  }
  const glyph = icon({ car: "car", goods: "cart", bike: "bike", rider: "walk" }[u.kind] ?? "people", 20);
  const dName = (d) => ctx.esc(DISTRICTS[d]?.name ?? d);
  const fix = u.kind === "car" && t.why ? `<p class="unitFix">To win ${ctx.esc(t.name)} over: ${ctx.esc(t.why.startsWith("no stop near home") ? `a stop near home in ${DISTRICTS[t.a].name}` : t.why.startsWith("no stop near") ? `a stop near where they're going in ${DISTRICTS[t.b].name}` : `a line from ${DISTRICTS[t.a].name} to ${DISTRICTS[t.b].name}`)}.</p>` : "";
  card.innerHTML = `<button class="unitX" type="button" aria-label="Close">${icon("close", 16)}</button>
    <div class="unitHead"><span class="unitIcon">${glyph}</span><b>${ctx.esc(t.title)}</b></div>
    <div class="unitRoute"><span><small>${u.kind === "goods" ? "From" : "Lives in"}</small>${dName(t.a)}</span><i aria-hidden="true">→</i><span><small>${u.kind === "goods" ? "To" : "Going to"}</small>${dName(t.b)}</span></div>
    <p>${ctx.esc(t.text)}</p>${fix}
    <div class="unitBtns"><button class="btn dark" type="button" data-u="show">${icon("route", 15)} Show the trip</button><button class="btn ghost" type="button" data-u="close">Close</button></div>`;
  card.hidden = false;
  card.querySelector(".unitX").onclick = closeUnit;
  card.querySelector('[data-u="close"]').onclick = closeUnit;
  card.querySelector('[data-u="show"]').onclick = () => { ctx.R.flyTo((t.hx + t.dx) / 2, (t.hy + t.dy) / 2, Math.max(12, (Math.abs(t.hx - t.dx) + Math.abs(t.hy - t.dy)) * 0.9)); ctx.R.showTrip(t.hx, t.hy, t.dx, t.dy); };
}
function closeUnit() {
  const card = ctx.$("unitCard");
  if (card && !card.hidden) { card.hidden = true; ctx.R.selectUnit(null); ctx.R.showTrip(null); }
}

  return {
    photoMode,
    whatsNew,
    showUnit,
    closeUnit,
    get photo() { return photo; }, set photo(v) { photo = v; },
  };
}
