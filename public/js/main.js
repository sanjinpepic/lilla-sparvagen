// Lilla Spårvägen: tools, panels, controls and the game loop.
import * as G from "./world.js";
import { createRenderer } from "./render.js";
import { play, unlock, isMuted, getVolume, setVolume, getMusicVolume, setMusicVolume, setMusicMood, setMusicScene, setTraffic, setTrafficVolume, setMusicEra, announce, setAnnouncements, setSoundscape, setCityVolume } from "./audio.js";
import { DISTRICTS, W, H, ZONE } from "./map.js";
import { MODELS, MODEL, KIND_LABEL, isLocal } from "./fleet.js";
import { tr, setLang, getLang, TUTORIAL_SV } from "./i18n.js";
import { vehicleSvg } from "./vehicleArt.js";
import * as Modes from "./modes.js";
import { icon, hydrateIcons, pic } from "./icons.js";
import { TUTORIAL } from "./tutorial.js";
import { createCityFiles } from "./cityFiles.js";
import { createAchievements } from "./achievements.js";
import { createPanels } from "./panels.js";
import { createFinale } from "./finale.js";
import { createMinimap } from "./minimap.js";
import { createCards } from "./cards.js";
import { createShop } from "./shop.js";
import { createAirlines } from "./airlines.js";
import { createNetMap } from "./netmap.js";
import { createExtras } from "./extras.js";
import { createBuildMenus } from "./buildMenus.js";
import { createInterface, keyRemap } from "./interface.js";
import { createTips } from "./tips.js";
import { createStationCard } from "./stationcard.js";
import { createTelemetry } from "./telemetry.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kr = (n) => `${Math.round(n).toLocaleString("sv-SE")} kr`;
/** Short money for tight spots: 99,4 mn kr, 354 tkr. */
const krShort = (n) => { const a = Math.abs(n), s = n < 0 ? "−" : ""; return a >= 1e6 ? `${s}${(a / 1e6).toLocaleString("sv-SE", { maximumFractionDigits: a >= 1e7 ? 1 : 2 })} mn kr` : a >= 1e5 ? `${s}${Math.round(a / 1000)} tkr` : kr(n); };
const signedKr = (n) => `${n >= 0 ? "+" : "−"}${Math.abs(Math.round(n)).toLocaleString("sv-SE")}`;
// ?sandbox in the address uses a separate save slot, for trying things without touching your city
const params = new URLSearchParams(location.search);
const SAVE_KEY = params.get("slot") ? `lilla.${params.get("slot").replace(/[^a-z0-9_-]/gi, "")}.v2` : params.has("sandbox") ? "lilla.sandbox.v2" : "lilla.save.v2";
const GAME_HOUR = G.DAY / 24; // real seconds per game hour

const NEWS = [
  "Seagull steals entire kanelbulle at Slussen. Police have no leads.",
  "Weather: grey, then slightly less grey, then grey again.",
  "Djurgården squirrels demand their own stop. Talks continue.",
  "Commuter says 'hej' to tram. Tram says 'ding ding'. Friendship blooms.",
  "Södermalm resident rode the tram before it was cool.",
  "Breaking: someone stood on the left side of the escalator.",
  "Lidingö asks if the bridge comes in a nicer colour.",
  "Moose spotted near Bromma. Moose declines to comment.",
  "Tram driver wins award for most enthusiastic bell use.",
  "Queue forms outside workshop on queueing. Attendees praise the queue.",
  "Kista startup launches app that tells you the tram is coming. It is.",
  "Local man finds the lagom amount of track. Experts stunned.",
  "Fika break causes zero delays, because everyone was on fika.",
  "Gamla stan cobblestones rated 'extremely bumpy' by passing tram.",
  "Boat captain waves at tram. Tram, legally, cannot wave back.",
  "Tunnel workers find a 1970s lunchbox. Contents: still a mystery.",
  "Södermalm courtyard voted 'cosiest place to wait for nothing'.",
];
const SAY = ["Hej!", "Fika later?", "Is it coming?", "Lagom crowded", "Ding ding?", "I love trams", "Ooh, a seagull", "Nice weather, for once."];
const SAY_RUSH = ["Late for work!", "Squeeze in!", "Next one please", "Rush hour, ugh"];
const SAY_NIGHT = ["Last tram home?", "So quiet tonight", "Look, stars!"];
const SAY_RAIN = ["Forgot my umbrella!", "Typical Swedish summer", "Splash!", "At least the tram is dry", "Move up, I'm getting wet"];
const SAY_SNOW = ["Brr!", "Snow on the rails…", "My toes!", "Is it even running?"];
const SAY_ANGRY = ["Late AGAIN", "I'll walk. In the rain.", "Typical!", "Grrr", "Where IS it?", "I'm writing a letter!"];
const SAY_HAPPY = ["Tack!", "Smooth ride!", "Right on time", "Lovely tram", "Fika time!"];

let st = null;
let R = null;
let tool = "look";
let speed = 1, lastSpeed = 1;
let tab = "goals";
let selected = null; // station id (head platform)
let lineDraft = [];
let editing = null; // line id being edited
let drag = null;
let buildingsDirty = false, lastBuildingRebuild = 0;
const pendingPops = [];
let acc = 0, lastTs = 0, lastSave = 0, lastNews = 0, lastChatter = 0, lastPanel = 0, lastMini = 0, lastCurve = -1;
const held = new Set();
const moneyTrail = []; // [gameTime, money] samples for the trend arrow
const prevPos = new Map(); // vehicle id -> position one game step ago

// ---------------------------------------------------------------- setup
hydrateIcons();
R = createRenderer($("scene"));
setTimeout(applySettings, 0);
window.addEventListener("resize", () => R.resize());

/** Early eras look like old photos. */
function setEraLook() {
  const e = st?.mode === "career" ? st.era ?? 1 : st?.look ?? 4;
  document.body.dataset.era = e;
  setMusicEra(e);
}
const parkName = () => Object.values(G.CITY.districts).find((d) => d.kind === "park")?.name ?? "The park";
/** The city's history, told as cards and newspaper headlines. */
function historyCard(id, extra = null) {
  const city = G.CITY.name, year = G.TRAM_VOTE_YEAR[G.CITY.id] ?? 1967;
  const h = st.history ?? {};
  const told = { dagenH: ["🚦", "Dagen H: all of Sweden switches to driving on the right."], goteborgKeeps: ["💙", "Göteborg votes to keep its trams."], oil: ["⛽", "The oil crisis: petrol is rationed and the trams are packed."], tramsBack: ["🚋", "Spårväg City: trams are back in the inner city."], tramsKept: ["🎉", `${city} celebrates the trams it kept in ${year}.`] }[id];
  if (told) chron(...told);
  if (id === "moment" && extra) chron(extra.emoji, `${extra.title}. ${extra.text}`);
  if (id === "finale") return finaleCard();
  if (id === "moment") {
    const m = extra;
    play("goal");
    news(`${m.title}! ${m.text}`);
    showCard(`<h2 class="withIcon">${pic(m.emoji, 24)} ${esc(m.title)}</h2><p>${esc(m.text)}</p>`, [{ label: "Lovely", cls: "dark", do: () => {} }], () => {});
  } else if (id === "dagenH") {
    play("goal");
    news("Dagen H! At 04:50 this morning all of Sweden switched to driving on the right.");
    showCard(`<h2 class="withIcon">${pic("🚦", 24)} Dagen H</h2><p>On 3 September 1967, at ten to five in the morning, all of Sweden switched from driving on the left to driving on the right. In ${esc(city)} that morning is today: every tram, bus and car now keeps right.</p><p class="muted">Traffic crawls today while everyone gets used to it: street vehicles go slower until tomorrow.</p>`, [{ label: "Håll höger!", cls: "dark", do: () => {} }], () => {});
    R.rebuildTrack();
  } else if (id === "tramVote") {
    play("ding");
    const trams = st.vehicles.filter((v) => G.VEHICLES[v.type]?.kind === "tram").length;
    news(`${year}: the council votes on scrapping ${city}'s trams for buses.`);
    const decide = (keep) => {
      const r = G.decideTramVote(st, keep);
      if (!r.ok) return;
      play(keep ? "goal" : "coin");
      news(keep ? `${city} keeps its trams! The council grumbles about the cost.` : `The last tram runs in ${city}. The council pays ${kr(r.grant)} towards buses.`);
      chron(keep ? "💙" : "🚌", keep ? `${year}: ${city} keeps its trams.` : `${year}: the last tram runs in ${city}.`);
      R.rebuildTrack();
      renderPanel();
    };
    showCard(`<h2 class="withIcon">${pic("🗳️", 24)} ${year}: scrap the trams?</h2><p>Cars are everywhere and buses are cheap. The council of ${esc(city)} wants to replace the trams with buses, like many cities did. What do you say?</p>
      <div class="voteChoices"><div><b>Scrap the trams</b><small>Your ${trams} tram${trams === 1 ? "" : "s"} are sold, the council pays ${kr(trams * G.SCRAP_GRANT)} extra and trusts you more (+10). No new trams until 2002. Metros, trains and buses carry on.</small></div>
      <div><b>Keep the trams</b><small>The council is annoyed (trust −20), but history may thank you when the trams come back in 2002.</small></div></div>`,
      [{ label: "Scrap the trams", cls: "ghost", do: () => decide(false) }, { label: "Keep the trams", cls: "dark", do: () => decide(true) }], null);
  } else if (id === "goteborgKeeps") {
    play("goal");
    news("Göteborg votes to keep its trams. Göteborgarna cheer along the Avenyn.");
    showCard(`<h2 class="withIcon">${pic("💙", 24)} Göteborg keeps its trams</h2><p>While Stockholm and Malmö scrapped theirs, Göteborg voted to keep its trams. The council is proud of its network (trust +5).</p>`, [{ label: "Heja Göteborg!", cls: "dark", do: () => {} }], () => {});
  } else if (id === "oil") {
    play("ding");
    news("Oil crisis! Petrol is rationed: half the cars stay at home and the trams are packed.");
    toast("⛽", "The oil crisis", "For three days, half the cars stay home and more people ride. Have room on board.");
  } else if (id === "oilOver") {
    news("The petrol queues are gone. The cars are back, but some new riders stayed.");
  } else if (id === "tramsBack") {
    play("goal");
    news("Spårväg City! Trams are back in the inner city after 35 years.");
    showCard(`<h2 class="withIcon">${pic("🚋", 24)} The trams are back</h2><p>Spårväg City: modern low-floor trams return to ${esc(city)}. You can buy trams again.</p>`, [{ label: "Välkomna tillbaka!", cls: "dark", do: () => {} }], () => {});
  } else if (id === "tramsKept") {
    play("goal");
    news(`${city} celebrates: the trams it kept in ${year} are the envy of Europe.`);
    showCard(`<h2 class="withIcon">${pic("🎉", 24)} The city that kept its trams</h2><p>Back in ${year}, you kept the trams when the council wanted buses. Now everyone wants trams again, and ${esc(city)} already has them. The council admits you were right: +50 000 kr and trust +20.</p>`, [{ label: "Told you so", cls: "dark", do: () => {} }], () => {});
  }
  renderPanel();
}
// the card beside a clicked station: see stationcard.js
const stationCard = createStationCard({
  get $() { return $; }, get st() { return st; }, get R() { return R; }, get esc() { return esc; }, get kr() { return kr; },
  get runAct() { return runAct; }, get setTab() { return setTab; }, get openLinePage() { return openLinePage; },
  get syncLabels() { return syncLabels; }, get checkpoint() { return checkpoint; }, get history() { return history; },
  get updateUndoButtons() { return updateUndoButtons; }, get flashHint() { return flashHint; },
  deselect: () => { selected = null; syncLabels(true); renderPanel(); },
  get renderPanel() { return renderPanel; },
  get startFollow() { return startFollow; }, get toggleCab() { return toggleCab; }, get roadInfo() { return roadInfo; }, get shopCard() { return shopCard; },
  get lineSummary() { return lineSummary; }, get startEdit() { return startEdit; }, get setCollapsed() { return setCollapsed; }, get platformStepper() { return platformStepper; }, get nextStopOf() { return nextStopOf; }, get krShort() { return krShort; }, get MODEL() { return MODEL; },
  lineFocus: (id) => { R.setLineView(id != null || tool === "line" || tool === "edit"); R.setLineFocus(id); },
  // the line you're working on: being edited, or open in the Lines tab
  focusLine: () => G.lineById(st, editing) ?? (tab === "lines" && panelLine() != null ? G.lineById(st, panelLine()) : null),
});

// anonymous play stats (no cookies, nothing kept on the device; off in Settings): see telemetry.js
const telemetry = createTelemetry({
  allowed: () => settings.stats !== false,
  lang: () => settings.lang,
  ach: () => { try { return Object.keys(JSON.parse(localStorage.getItem("lilla.achievements")) ?? {}).length; } catch { return 0; } },
});

function startGame(state, fresh, quiet = false) {
  G.useCity(state.city ?? "stockholm");
  G.fitLandmarks(state);
  const tag = document.querySelector(".ticker .tag");
  if (tag) tag.lastChild.textContent = G.CITY.paper ?? `${G.CITY.name}s Kuriren`;
  if (fresh && !quiet) news(`Welcome to ${G.CITY.name}. The trams are ready. Are you?`);
  st = state;
  if (!quiet && !state.backdrop) setTimeout(() => whatsNew(false), 1500);
  setEraLook();
  if (!quiet) lastHud = 0;
  R.setState(st);
  selected = null;
  stationCard.hide();
  lineDraft = [];
  editing = null;
  history.length = 0;
  future.length = 0;
  moneyTrail.length = 0;
  prevPos.clear();
  lastCurve = -1;
  syncLabels(true);
  setTool("look");
  setTab("goals");
  if (fresh) R.flyTo(...G.CITY.home, 10);
  buildMinimapBase();
  renderPanel();
  if (st.history?.tramVote === "pending") setTimeout(() => historyCard("tramVote"), 800);
  updateHud(true);
  updateUndoButtons();
  syncModeBar(true);
  tutShown = -1;
  if (!quiet) telemetry.start(st, fresh);
  // a city opens paused: look around, read the cards, build; the clock starts when you press play
  if (!quiet && !state.backdrop) setSpeed(0);
  if (st.tutorial != null) setTimeout(showTutorial, 100); else { $("coach").hidden = true; R.setGuide(null); document.querySelectorAll(".tutHi").forEach((el) => el.classList.remove("tutHi")); }
}

let slot = 1; // career save slot (1-3)
try { slot = Math.min(3, Math.max(1, Number(localStorage.getItem("lilla.slot")) || 1)); } catch {}
const slotKey = (n) => (n === 1 ? SAVE_KEY : `${SAVE_KEY}.slot${n}`);
// free build has three slots too (slot 1 is where the one free save always was)
let freeSlot = 1;
try { freeSlot = Math.min(3, Math.max(1, Number(localStorage.getItem("lilla.slot.free")) || 1)); } catch {}
const freeKey = (n) => (n === 1 ? `${SAVE_KEY}.free` : `${SAVE_KEY}.free.slot${n}`);
const slotKeyFor = (mode, n) => (mode === "free" ? freeKey(n) : slotKey(n));
const keyFor = (mode) => (!mode || mode === "career" ? slotKey(slot) : mode === "free" ? freeKey(freeSlot) : `${SAVE_KEY}.${mode}`);
function setSlot(n) { slot = n; try { localStorage.setItem("lilla.slot", String(n)); } catch {} }
function setFreeSlot(n) { freeSlot = n; try { localStorage.setItem("lilla.slot.free", String(n)); } catch {} }
function peekSlot(n, mode = "career") { try { const raw = localStorage.getItem(slotKeyFor(mode, n)); return raw ? G.deserialize(raw) : null; } catch { return null; } }
/** When a slot was last saved, and a little picture of its map. */
function slotMeta(n, mode = "career") { try { return JSON.parse(localStorage.getItem(slotKeyFor(mode, n) + ".meta")) ?? null; } catch { return null; } }
function thumbOf() {
  try {
    const src = $("minimap"), c = document.createElement("canvas");
    c.width = 96; c.height = 60;
    c.getContext("2d").drawImage(src, 0, 0, 96, 60);
    return c.toDataURL("image/jpeg", 0.7);
  } catch { return null; }
}
function loadSave(mode = "career") {
  try {
    const raw = localStorage.getItem(keyFor(mode));
    if (!raw) return null;
    try { return G.deserialize(raw); } catch {
      // a city from an older version of the map: keep it safe, start fresh
      if (mode === "career" && !localStorage.getItem(SAVE_KEY + ".old")) localStorage.setItem(SAVE_KEY + ".old", raw);
      return null;
    }
  } catch { return null; }
}
let saveFull = false;
function save() {
  if (!st) return;
  if (st.over || st.backdrop) return; // a finished run, or the city behind the start menu, isn't kept
  const key = keyFor(st.mode);
  try {
    localStorage.setItem(key, G.serialize(st));
    if (st.mode === "career" || st.mode === "free") localStorage.setItem(key + ".meta", JSON.stringify({ at: Date.now(), thumb: thumbOf() }));
    saveFull = false;
  } catch {
    // the browser's storage is full: say so (once), rather than lose the city quietly
    if (!saveFull) { saveFull = true; toast("alert", tr("Couldn't save"), tr("The browser's storage is full. Save the city to a file (menu, Esc), or start a new city over an old slot."), 12000); }
  }
  lastSave = performance.now();
}
window.addEventListener("visibilitychange", () => { if (document.hidden) { save(); telemetry.flush(st); } });
window.addEventListener("beforeunload", save);

// cities on file: save one to share or back up, load it anywhere: see cityFiles.js
const { exportCity, importCity, shareCity, openSharedLink } = createCityFiles({
  get esc() { return esc; }, get flashHint() { return flashHint; }, get homeCard() { return homeCard; },
  get keyFor() { return keyFor; }, get peekSlot() { return peekSlot; }, get save() { return save; },
  get setSlot() { return setSlot; }, get showCard() { return showCard; }, get slot() { return slot; }, get setFreeSlot() { return setFreeSlot; },
  get st() { return st; }, get startGame() { return startGame; }
});
// achievements (kept across all your games): see achievements.js
const achievementsKit = createAchievements({
  get chron() { return chron; }, get esc() { return esc; }, get news() { return news; },
  get scores() { return scores; }, get showCard() { return showCard; }, get st() { return st; },
  get toast() { return toast; }, get $() { return $; }
});
const { ACHIEVEMENTS, achieved, checkAchievements, achievementsCard } = achievementsKit;
// ---------------------------------------------------------------- scores (stars per challenge, best week per day)
const SCORE_KEY = "lilla.scores";
function scores() { try { return JSON.parse(localStorage.getItem(SCORE_KEY)) ?? {}; } catch { return {}; } }
function saveScores(sc) { try { localStorage.setItem(SCORE_KEY, JSON.stringify(sc)); } catch {} }

// ---------------------------------------------------------------- undo / redo
const history = [];
const future = [];
/** Remember the city before a change, so it can be undone. */
function checkpoint(label) {
  if (!st) return;
  history.push({ json: G.serialize(st), label });
  if (history.length > 40) history.shift();
  future.length = 0;
  updateUndoButtons();
}
function restore(json) {
  st = G.deserialize(json);
  prevPos.clear();
  R.setState(st);
  if (selected && !G.stationById(st, selected)) selected = null;
  lineDraft = [];
  syncLabels(true);
  buildMinimapBase();
  renderPanel();
  updateHud(true);
}
function undo() {
  const prev = history.pop();
  if (!prev) { play("error"); return; }
  future.push({ json: G.serialize(st), label: prev.label });
  restore(prev.json);
  play("click");
  flashHint(`Undone: ${prev.label}`);
  updateUndoButtons();
}
function redo() {
  const next = future.pop();
  if (!next) { play("error"); return; }
  history.push({ json: G.serialize(st), label: next.label });
  restore(next.json);
  play("click");
  flashHint(`Redone: ${next.label}`);
  updateUndoButtons();
}
function updateUndoButtons() {
  $("undoBtn").disabled = !history.length;
  $("redoBtn").disabled = !future.length;
  $("undoBtn").title = history.length ? `Undo ${history[history.length - 1].label} (Ctrl+Z)` : "Nothing to undo";
  $("redoBtn").title = future.length ? `Redo ${future[future.length - 1].label} (Ctrl+Y)` : "Nothing to redo";
}
$("undoBtn").addEventListener("click", undo);
$("redoBtn").addEventListener("click", redo);

// ---------------------------------------------------------------- tools
const TOOLS = ["look", "track", "tunnel", "station", "line", "bulldoze", "depot", "busstop", "road", "streets"];
let streetMode = "lane"; // what the Streets tool paints: lane, carfree or normal
let stopMode = "bus"; // what the Bus stop tool places: a bus stop, or a ferry pier
let tunnelMode = "new"; // the Tunnel tool: dig a new tunnel, or sink existing street track
let underground = false; // the Underground view: build tools work down in the tunnels
let stationLevel = "street"; // the Station tool, where a tile has track on several levels: which one first
const stationPref = () => (underground || stationLevel === "under" ? G.UNDER : stationLevel === "high" ? G.ABOVE : G.SURFACE);
let trackLevel = "street"; // the Track tool: street track (where everyone starts), railway (ground), high-speed (fast), or up on a viaduct (high)
let roadMode = "street"; // the Road tool: street, oneway, boulevard, highway, or tram (a street with track)
let roadLevel = 0; // the Road tool's level: 0 on the ground, 1 up on a viaduct, -1 down in a tunnel ([ and ] while building)
let groundTrack = "street"; // the Track tool's last mode on the ground (where ] brings it back down from a viaduct)
const ROAD_KINDS = [["street", "Street"], ["oneway", "One-way"], ["boulevard", "Boulevard"], ["promenade", "Promenade"], ["highway", "Highway"], ["tram", "Tram street"]];
/** What the Track or Tunnel tool builds: "surface", "elevated" or "tunnel". */
const trackMode = () => (tool === "tunnel" ? "tunnel" : trackLevel === "high" ? "elevated" : trackLevel === "street" ? "street" : trackLevel === "fast" ? "fast" : "surface");
let catOpen = null; // the build menu that's open (transport, roads), if any
let trafficMode = "lights"; // what the Traffic tool does: lights, priority, roundabout, zone30, nothrough, nosign
const SIGN_MODES = new Set(["zone30", "nothrough", "nosign"]);
const TRAFFIC_COLORS = { zone30: "#f2a516", nothrough: "#d0021b", nosign: "#8a9aab" };
const SUB_OF = { traffic: ["roads", "traffic"], track: ["transport", "train"], station: ["transport", "tram"], depot: ["transport", "tram"], tunnel: ["transport", "metro"], road: ["roads", "roads"], streets: ["roads", "rules"] };
const STREET_COLORS = { lane: "#c2372b", carfree: "#d2a447", bike: "#3fa66b", cycle: "#2f7fd0", normal: "#7d8790" };
const TOUCH = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
const TOUCH_HINTS = { look: "Drag to move · two fingers to zoom and turn · tap a tram or a line for its card." };
const TOOL_HINTS = {
  look: "Drag to move · right-drag to turn · scroll to zoom · click a tram, a stop or a line for its card. Press <kbd>?</kbd> for all controls.",
  track: "Draw track: it follows your mouse tile by tile. Hold <kbd>Shift</kbd> for a straight line, drag back to undo, right-click to cancel.",
  tunnel: "Draw a tunnel. The city above stays put, street track too: the tunnel passes under it. Start or end on street track to join it (leave one straight tile before the mouth for the ramp).",
  station: "Click track, a bend, a bridge or a tunnel. Right beside an existing station, across the track, it becomes another platform. Drag a station to move it.",
  line: "Click stations in the order trams should visit them, then <kbd>Enter</kbd>.",
  edit: "Click stations to add them (they slot in where they fit best) or to remove them. <kbd>Shift</kbd>+click adds one at the end. Drag the line onto other track to send it that way.",
  bulldoze: "Click or drag over track and stations to remove them. You get half your money back.",
  road: "Draw a road: it follows your mouse like track. On a lot it buys out the house, over water it becomes a road bridge. Buses use roads and bridges.",
  streets: "Drag along streets.",
  busstop: "Click a street to put a bus stop there. Then use the Line tool on bus stops to make a bus line: no track needed.",
  depot: "Click straight track (or the end of a siding) for a depot. Lines connected to it get night service: up to 8 vehicles a night. Drag a depot to move it.",
};

/** The Underground view on or off: the city above is put away and the tunnels are what you see;
 * Track draws tunnel, Station builds underground, and Traffic sets the signals where tunnels meet. */
function setUnderground(on) {
  underground = on;
  if (tool === "road") roadLevel = on ? -1 : Math.max(0, roadLevel); // the Road tool goes down with you (and comes back up)
  document.body.classList.toggle("underground", on);
  $("undergroundBtn")?.classList.toggle("active", on);
  $("undergroundBtn")?.setAttribute("aria-pressed", String(on));
  R.setUnderground(on);
  setTool(on && tool === "track" ? "tunnel" : !on && tool === "tunnel" && tunnelMode === "new" ? "track" : tool);
  flashHint(on ? "Underground: track goes in tunnels, stations go below the street, and the Traffic tool sets signals where tunnels meet. Press B to come up again." : "Back up in the streets.");
}

// ---- the journey planner: from a stop, click another; the way a rider would go, drawn on the map
let journey = null; // { from, plan } : from is the stop it starts at, plan the last one worked out
function planFrom(id) {
  if (tool !== "look") setTool("look");
  journey = { from: id, plan: null };
  R.setPreview([], true);
  play("click");
  showHint();
}
function planTo(id) {
  const plan = G.planJourney(st, journey.from, id);
  journey.plan = plan;
  if (!plan.ok) { play("error"); R.setPreview([], true); showHint(); return; }
  // the stretches of line it rides, on the map
  const tiles = [];
  for (const leg of plan.legs) {
    if (leg.walk) continue;
    const l = leg.line, ks = l.stations.map((sid, k) => [G.groupOf(st, sid), k]);
    const ka = ks.find(([g]) => g === leg.from)?.[1], kb = ks.find(([g]) => g === leg.to)?.[1];
    if (ka == null || kb == null || !l.path) continue;
    const a = l.stops[ka], b = l.stops[kb];
    const part = a <= b ? l.path.slice(a, b + 1) : l.loop ? [...l.path.slice(a), ...l.path.slice(0, b + 1)] : l.path.slice(b, a + 1);
    for (const p of part) tiles.push([p[0], p[1]]);
  }
  R.setPreview(tiles, true, false, "#ff4fd8");
  play("click");
  showHint();
}
function journeyHint(h) {
  const from = G.stationById(st, journey.from);
  const btns = `<div class="hintBtns"><button type="button" data-hint="jdone">${esc(tr("Done"))}</button></div>`;
  if (!journey.plan) {
    h.innerHTML = `${esc(tr("A trip from"))} ${esc(from?.name ?? "")}<br><small>${esc(tr("Click the stop to go to. Esc when you're done."))}</small>${btns}`;
  } else if (!journey.plan.ok) {
    h.innerHTML = `${esc(tr("A trip from"))} ${esc(from?.name ?? "")}<br><small>${esc(tr(journey.plan.reason))} ${esc(tr("Click another stop, or Esc."))}</small>${btns}`;
  } else {
    const p = journey.plan, name = (g) => esc(G.headOf(st, g)?.name ?? G.stationById(st, g)?.name ?? "");
    const legs = p.walk ? [esc(tr("A short walk"))] : p.legs.map((q) => q.walk ? `${esc(tr("walk to"))} ${name(q.to)}` : `<span class="chip" style="background:${q.line.color}">${q.line.number}</span> ${esc(tr("to"))} ${name(q.to)} <span class="muted">(${q.stops} ${tr(q.stops === 1 ? "stop" : "stops")}, ~${q.wait} + ${q.ride} min)</span>`);
    const hm = (m) => (m >= 90 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
    h.innerHTML = `${esc(p.from.name)} → ${esc(p.to.name)} · ~${hm(p.minutes)}${p.changes ? ` · ${p.changes} ${tr(p.changes === 1 ? "change" : "changes")}` : ""}<br><small class="jLegs">${legs.join(" → ")}</small>${btns}`;
  }
  h.querySelector('[data-hint="jdone"]').addEventListener("click", () => endJourney());
}
function endJourney() { journey = null; R.setPreview([], true); showHint(); }

/** Fly to the next problem on the map (or the one before), with what's wrong in the hint bar. */
let probIdx = -1;
function nextProblem(step = 1) {
  const list = G.problemReport(st).list.filter((q) => q.x != null);
  if (!list.length) { flashHint("All good! Nobody is stuck, full or forgotten."); return; }
  probIdx = (probIdx + step + list.length) % list.length;
  const q = list[probIdx];
  R.flyTo(q.x, q.y, q.kind === "desire" ? 34 : 12);
  if (q.kind === "station") { selected = q.id; setTab("info"); }
  play("click");
  flashHint(`${probIdx + 1} / ${list.length} · ${tr(q.text)}. ${tr(q.fix)}`);
}

/** The T-bana arrives: down to the tunnels, the Underground button lit for a while, and how to start. */
function showUnderground() {
  if (!underground) setUnderground(true);
  tipsKit.hold(16000); // no tips over this for a while
  $("toasts").replaceChildren(); // (and none left on screen from the era's arrival)
  const btn = $("undergroundBtn");
  btn?.classList.add("tutHi");
  setTimeout(() => btn?.classList.remove("tutHi"), 9000);
  const h = $("hint");
  h.innerHTML = `${tr("Building the T-bana")}<br><small>${tr("Down here, Track draws tunnel (it passes under the city and its streets), stations go below the street, and a depot can go on a tunnel siding. Draw a tunnel, put a station at each end, make a line. Press B to come back up.")}</small>`;
  h.hidden = false;
  clearTimeout(showHint.t);
  showHint.t = setTimeout(() => showHint(), 14000);
}

/** Something picked to move from its card (or grabbed by dragging): where it stands now. */
let moveFrom = null;
const MOVE_TOOLS = new Set(["station", "busstop", "depot"]);
const movableAt = (x, y) => { const s = G.stationAt(st, x, y); return s && !s.airport ? s : G.depotAt(st, x, y) ?? null; };
// ---- the level you build on: [ down, ] up (or Shift + the mouse wheel), for track, stations and roads
const LEVEL_NAMES = { "-1": "Underground", 0: "Ground level", 1: "Up on a viaduct" };
const LEVEL_TOOLS = new Set(["track", "tunnel", "station", "road"]);
/** The level the tool in hand builds on: -1, 0 or 1 (null for a tool without levels). */
function toolLevel() {
  if (tool === "road") return roadLevel;
  if (tool === "tunnel") return -1;
  if (tool === "track") return trackLevel === "high" ? 1 : 0;
  if (tool === "station") return stationPref() === G.UNDER ? -1 : stationPref() === G.ABOVE ? 1 : 0;
  return null;
}
function shiftLevel(d) {
  const cur = toolLevel();
  if (cur == null) return;
  const to = Math.max(-1, Math.min(1, cur + d));
  if (to === cur) { play("error"); flashHint(to > 0 ? "That's as high as it goes." : "That's as deep as it goes."); return; }
  if (to >= 0 && underground) setUnderground(false); // coming up: the city above comes back
  if (tool === "road") roadLevel = to;
  else if (tool === "station") stationLevel = to < 0 ? "under" : to > 0 ? "high" : "street";
  else if (to < 0) { tunnelMode = "new"; setTool("tunnel"); }
  else { trackLevel = to > 0 ? "high" : groundTrack; setTool("track"); }
  play("click");
  syncToolButtons();
  showHint();
  flashHint(`${tr(LEVEL_NAMES[to])}${tool === "road" && to ? ` · ${tr("start and end it on a straight street: that's the ramp")}` : ""}`);
}
let wheelAcc = 0, wheelAt = 0;
window.addEventListener("wheel", (e) => {
  if (!e.shiftKey || e.target !== canvas || !LEVEL_TOOLS.has(tool)) return;
  e.preventDefault();
  e.stopImmediatePropagation(); // (not a zoom)
  const now = performance.now();
  if (now - wheelAt > 400) wheelAcc = 0;
  wheelAt = now;
  wheelAcc += e.deltaY || e.deltaX;
  if (Math.abs(wheelAcc) >= 60) { shiftLevel(wheelAcc < 0 ? 1 : -1); wheelAcc = 0; wheelAt = now + 250; }
}, { capture: true, passive: false });
let tuckedForBuild = false; // the board was folded away for a building tool (and opens again after)
function setTool(t) {
  if (reliefDraft) endReliefDraft(false); // picking up a tool puts a drafted metro away
  if (journey && t !== "look") { journey = null; R.setPreview([], true); }
  // underground, track is tunnel
  if (underground && t === "track") { t = "tunnel"; tunnelMode = "new"; }
  const prevTool = tool;
  tool = t;
  moveFrom = null;
  if (t !== "look") stationCard.hide();
  if (t !== "road") roadLevel = 0; // (a road tool picked up again starts on the ground; underground, in a tunnel)
  else if (underground && prevTool !== "road") roadLevel = -1;
  // map first: the board folds away while you build (not for lines: their draft is on it), and comes back after
  const building = !["look", "line", "edit"].includes(t);
  if (settings.tuckPanel && building && !tuckedForBuild && !$("panel").classList.contains("collapsed")) { setCollapsed(true); tuckedForBuild = true; }
  else if (!building && tuckedForBuild) { setCollapsed(false); tuckedForBuild = false; }
  if (t !== "look" && R.following) stopFollow();
  if (t !== "line") lineDraft = [];
  if (t !== "edit") editing = null;
  drag = null;
  if (!homeOf(t)) closeCat(); // Look, Line or Bulldoze: put the build menu away
  syncToolButtons();
  // with a building tool in hand, show the whole network (tunnels too) so you can see where to join on
  R.setTrackView(underground || ["track", "tunnel", "station", "depot"].includes(t));
  R.setLineView(t === "line" || t === "edit"); // and with the Line tool, every line's route in its colour
  if (t !== "edit") R.setLineFocus(null);
  const look = t === "look";
  R.controls.mouseButtons.LEFT = look ? 2 /* PAN */ : null;
  R.controls.touches.ONE = look ? 1 /* PAN */ : null;
  R.controls.touches.TWO = look ? 3 /* DOLLY_ROTATE */ : 2 /* DOLLY_PAN */;
  $("scene").classList.toggle("drawing", !look);
  R.setPreview([], true);
  showHint();
  if (t === "line" || t === "edit") setTab("lines");
  renderPanel();
}

// ---- the hint bar for build tools: one design for every tab. Its chips are the tiles of the menu
// tab the tool is in, the one in use lit up, prices and all; under them, what the tile does
// (its tooltip) and how to use it. Picking a chip is picking that tile; the tool's key steps on
// to the next tile of the same tool.
const BUILD_TOOLS = new Set(["track", "tunnel", "station", "depot", "busstop", "road", "streets", "traffic"]);
/** How to use each tile, beyond its tooltip (English; translated when shown). */
function tileHelp(t, mode) {
  if (t === "track") return {
    street: "Drag along a street; it stops where the street does.",
    ground: "Trains and metros need it.",
    fast: "Go over streets on a viaduct, or under them in a tunnel. Drag over railway to upgrade it.",
    high: "Start or end on street track and that tile becomes the ramp up (it has to be straight).",
  }[mode] + " Hold <kbd>Shift</kbd> for a straight line.";
  if (t === "tunnel") return mode === "sink" ? "Drag along street track; the lines keep running." : "Start or end on street track to join it (leave one straight tile before the mouth for the ramp).";
  if (t === "station") return `${TOOL_HINTS.station} On a tile with track on more than one level, click again for a platform on the other level.`;
  if (t === "depot") return TOOL_HINTS.depot ?? "";
  if (t === "busstop") return mode === "pier" ? "Link two piers with the Line tool for a ferry. Drag a pier to move it." : "Link stops with the Line tool for a bus line. Drag a stop to move it.";
  if (t === "road" && mode === "highway") return "No stops, cyclists or track: trams and trains cross over or under it. Draw it like track.";
  if (t === "road") return mode === "tram" ? "Draw it like track; on a lot it buys out the house." : "Draw it like track. Over a street of another kind it rebuilds it; on a lot it buys out the house.";
  if (t === "streets") return "Drag along streets. Shift for a straight line.";
  if (t === "traffic" && underground) return "Underground: click where tunnels meet. Each click gives the next line through it right of way (the others wait for it, never for long), then nobody.";
  if (t === "traffic") return SIGN_MODES.has(trafficMode) ? "Drag along streets. Shift for a straight line." : "Click a junction where three or four streets meet. Click it again to take it away.";
  return "";
}
const KEY_OF = { track: "2", tunnel: "3", station: "4", depot: "7", busstop: "8", road: "9", streets: "0" };
/** The menu tab showing the tool in use, and its lit tile. */
function activeTile() {
  const open = document.querySelector(".catPanel .catTiles:not([hidden]) .tool.active");
  if (open) return open;
  const home = homeOf(tool);
  return (home && document.querySelector(`.catGroup[data-cat="${home[0]}"] .catTiles[data-sub="${home[1]}"] .tool.active`)) ?? document.querySelector(".catPanel .catTiles .tool.active");
}
/** Step on to the next tile of the same tool: in its tab first, else across the whole menu. */
function nextTile(t) {
  const cur = activeTile();
  const pool = (root) => [...root.querySelectorAll(`.tool.tile[data-tool="${t}"]`)];
  let list = cur ? pool(cur.closest(".catTiles")) : [];
  // else the tool's own menu: roads step through the Roads menu, the rest through their menu
  if (list.length < 2) list = t === "road" ? pool(document.querySelector('.catTiles[data-sub="roads"]')) : cur ? pool(cur.closest(".catGroup")) : pool(document);
  if (list.length < 2) return false;
  // the same tile can sit in two tabs (Station): step past copies of the current one
  const same = (b) => b.dataset.mode === cur?.dataset.mode;
  let k = list.indexOf(cur);
  for (let n = 0; n < list.length; n++) { k = (k + 1) % list.length; if (!same(list[k]) || list[k] === cur) break; }
  pickTile(list[k]);
  return true;
}
function tabHint(h) {
  // the menu below already shows every tile, lit and priced: up here just the one in use and how to use it
  const cur = activeTile();
  if (!cur) return false;
  const name = cur.querySelector(".lbl")?.textContent ?? "", price = cur.querySelector(".price")?.textContent ?? "";
  const tip = (cur.dataset.tip ?? "").replace(/^[^:]+:\s*/, ""); // the tooltip without its leading name
  const key = KEY_OF[tool], more = document.querySelectorAll(`.catPanel .tool.tile[data-tool="${tool}"]`).length > 1;
  const help = tileHelp(tool, cur.dataset.mode);
  // on a touch screen there are no keys to press: no Shift, no number keys
  const helpText = TOUCH ? tr(help).replace(/\s*(Hold|Håll) <kbd>Shift<\/kbd>[^.]*\./, "") : tr(help);
  // how far the bank goes with it (when that's worth saying)
  const unit = unitCost(cur.querySelector(".price")?.dataset.price), perTile = /\/tile/.test(price);
  const n = unit > 0 && !st.creative ? Math.floor(st.money / unit) : null;
  const afford = n == null || n >= 100 ? "" : n === 0 ? `<span class="hintAfford none">${tr("Not enough money")}</span>` : `<span class="hintAfford">${tr(perTile ? `Enough for ${n} tile${n === 1 ? "" : "s"}` : `Enough for ${n}`)}</span>`;
  const lvl = toolLevel(), lvlTag = lvl != null ? `<span class="hintLevel l${lvl}" title="${tr(TOUCH ? "" : "[ and ] (or Shift + the wheel) change the level")}">${icon(lvl < 0 ? "tunnel" : lvl > 0 ? "bolt" : "road", 13)} ${tr(LEVEL_NAMES[lvl])}${TOUCH ? "" : " <kbd>[</kbd><kbd>]</kbd>"}</span>` : "";
  h.innerHTML = `<span class="hintTool">${cur.dataset.icon ? icon(cur.dataset.icon, 18) : ""}<b>${esc(name)}</b>${price ? ` · ${esc(price)}` : ""}${afford}${lvlTag}</span><br><small>${esc(tip.charAt(0).toUpperCase() + tip.slice(1))}.${help ? ` ${helpText}` : ""}${key && more && !TOUCH ? ` ${tr(`Press <kbd>${key}</kbd> to switch.`)}` : ""}</small><div class="hintBtns"><button type="button" data-hint="done">${tr("Done")}${TOUCH ? "" : " <kbd>Esc</kbd>"}</button></div>`;
  h.querySelector('[data-hint="done"]').addEventListener("click", () => setTool("look"));
  return true;
}

function showHint() {
  const h = $("hint");
  if (!st) { h.hidden = true; return; }
  if (journey) {
    journeyHint(h);
  } else if (reliefDraft) {
    reliefHint(h);
  } else if (moveFrom) {
    const what = G.stationAt(st, moveFrom.x, moveFrom.y)?.name ?? "the depot";
    h.innerHTML = `${tr(`Moving ${what}`)}<br><small>${tr("Click where it should go. It keeps its name, its waiting crowd and its lines. Right-click or Esc to cancel.")}</small>`;
  } else if (tool === "line" && lineDraft.length) {
    const names = lineDraft.map((id) => G.stationById(st, id)?.name).join(" → ");
    h.innerHTML = `${esc(names)}<br><small>${tr("Add more stations, then <kbd>Enter</kbd>. Click the first station again for a loop.")}</small><div class="hintBtns"><button type="button" data-hint="finish" ${lineDraft.length < 2 ? "disabled" : ""}>Finish line</button><button type="button" data-hint="cancel">Cancel</button></div>`;
    h.querySelector('[data-hint="finish"]').addEventListener("click", () => finishLine(false));
    h.querySelector('[data-hint="cancel"]').addEventListener("click", () => cancelAction());
  } else if (tool === "edit" && editing) {
    const l = G.lineById(st, editing);
    h.innerHTML = `Editing line ${l?.number ?? ""}<br><small>${tr(`${TOOL_HINTS.edit} <kbd>Enter</kbd> when done.`)}</small><div class="hintBtns"><button type="button" data-hint="done">Done</button></div>`;
    h.querySelector('[data-hint="done"]').addEventListener("click", () => setTool("look"));
  } else if (underground && tool === "traffic") {
    h.innerHTML = `${tr("Signals")}<br><small>${tr(tileHelp("traffic"))}</small>`;
  } else if (BUILD_TOOLS.has(tool) && tabHint(h)) {
    // a build tool: the hint mirrors the menu tab it's in (see tabHint)
  } else {
    // on a touch screen, say it in fingers
    h.innerHTML = tr(TOUCH && TOUCH_HINTS[tool] ? TOUCH_HINTS[tool] : TOOL_HINTS[tool]);
  }
  h.hidden = false;
  clearTimeout(showHint.t);
  if (tool === "look" && !reliefDraft && !journey) showHint.t = setTimeout(() => (h.hidden = true), 6000);
}

/** The Road tool's plan: a road of the kind picked, or for a tram street the street and its track. */
function planRoadMode(tiles) {
  if (roadLevel) return roadMode === "tram" ? { ok: false, cost: 0, reason: "A tram street stays on the ground: for trams up or down, use Track ▸ Viaduct or a Tunnel." } : G.planRoadLevel(st, tiles, roadMode, roadLevel);
  if (roadMode !== "tram") return G.planRoad(st, tiles, roadMode);
  const road = G.planRoad(st, tiles, "street");
  if (!road.ok) return road;
  // the track's part: every tile that hasn't got track yet gets street track
  const fresh = tiles.filter(([x, y]) => !(st.track[G.idx(x, y)] & G.HAS)).length;
  const cost = road.cost + fresh * G.PRICES.street;
  if (tiles.length < 2) return { ...road, ok: false, cost, reason: "Drag a tram street along at least two tiles." };
  if (cost > st.money) return { ...road, ok: false, cost, reason: "Not enough money." };
  return { ...road, cost };
}
function buildRoadMode(tiles) {
  if (roadLevel) { const p = planRoadMode(tiles); return p.ok ? G.buildRoadLevel(st, tiles, roadMode, roadLevel) : p; }
  if (roadMode !== "tram") return G.buildRoad(st, tiles, roadMode);
  const plan = planRoadMode(tiles);
  if (!plan.ok) return plan;
  const road = G.buildRoad(st, tiles, "street");
  if (!road.ok) return road;
  const track = G.buildTrack(st, tiles, "street");
  if (!track.ok) return { ...track, ok: true, cost: road.cost, reason: null, trackFailed: track.reason }; // the street stays; say why the track didn't
  return { ...road, cost: road.cost + track.cost };
}

/** A street's facts in the hint bar: its kind, the traffic on it, and what it does to its neighbours. */
function roadInfo(tile) {
  const i = G.idx(tile.x, tile.y), T = G.roadTypeAt(st, i), tl = G.trafficLevels(st);
  const cars = Math.round(tl.flow[i] ?? 0), busy = Math.round(tl.level(i) * 100);
  const ARROW = { [G.N]: "↑", [G.S]: "↓", [G.E]: "→", [G.WEST]: "←" };
  const rule = G.streetRuleAt(st, tile.x, tile.y);
  const effect = { highway: "Houses beside it hardly grow (the noise), and more people drive.", boulevard: "Houses along it grow faster.", promenade: "Houses and shops along it grow faster, and people come for a stroll.", oneway: "Cars only go the way it runs; cyclists both ways.", street: "" }[T.id];
  const h = $("hint");
  h.innerHTML = `<b>${esc(tr(T.name))}${T.id === "oneway" ? ` ${ARROW[st.roadDir?.[i]] ?? ""}` : ""}${rule && rule.id !== "normal" ? ` · ${esc(tr(rule.name))}` : ""}</b><br><small>${esc(tr(`${cars.toLocaleString("sv-SE")} car trips a day · ${busy}% busy right now`))}${effect ? ` · ${esc(tr(effect))}` : ""} ${esc(tr("Rebuild it from the Roads menu."))}</small>`;
  h.hidden = false;
  clearTimeout(showHint.t);
  showHint.t = setTimeout(() => showHint(), 6000);
  play("click");
}

/** After the opening card: the city waits for you. */
function pausedHint() { if (!speed) toast("pause", tr("Paused"), tr("Look around and build while time stands still. Press ▶ (or Space) when you're ready to start the clock."), 9000); }
function flashHint(text) {
  const h = $("hint");
  h.textContent = text;
  h.hidden = false;
  clearTimeout(showHint.t);
  showHint.t = setTimeout(() => showHint(), 3200);
}

/** Pick a tool from a button (a hotbar tool or a tile in a build menu), flavour and all. */
const lastPick = {}; // build menu -> the tile last used in it
let menuLock = false; // a build menu is opening: leave the panel where it is
function pickTile(b) {
  if (b.dataset.mode && b.dataset.tool === "streets") streetMode = b.dataset.mode;
  if (b.dataset.mode && b.dataset.tool === "busstop") stopMode = b.dataset.mode;
  if (b.dataset.tool === "tunnel") tunnelMode = b.dataset.mode ?? "new";
  if (b.dataset.tool === "station") stationLevel = b.dataset.mode ?? "street";
  if (b.dataset.tool === "track") { trackLevel = b.dataset.mode ?? "ground"; if (trackLevel !== "high") groundTrack = trackLevel; }
  if (b.dataset.tool === "road") roadMode = b.dataset.mode ?? "street";
  if (b.dataset.mode && b.dataset.tool === "traffic") trafficMode = b.dataset.mode;
  const g = b.closest(".catGroup");
  if (g) lastPick[g.dataset.cat] = b;
  setTool(b.dataset.tool);
}
$("undergroundBtn")?.addEventListener("click", () => { unlock(); play("click"); setUnderground(!underground); });
document.querySelectorAll(".tool[data-tool]").forEach((b) => b.addEventListener("click", () => {
  unlock(); play("click");
  pickTile(b);
  if (!b.closest(".catPanel")) closeCat();
}));
// opening a build menu picks a tool from it straight away (the one you used last there, or the
// first), so whatever you held before is put down; closing it goes back to Look
document.querySelectorAll(".tool.cat").forEach((b) => b.addEventListener("click", () => {
  unlock(); play("click");
  const cat = b.dataset.cat;
  if (catOpen === cat) { openCat(null); setTool("look"); return; }
  const g = document.querySelector(`.catGroup[data-cat="${cat}"]`);
  // the tool you used last here, else the first tool of the first tab
  const sub = lastPick[cat]?.closest(".catTiles")?.dataset.sub ?? g.querySelector(".catTab").dataset.sub;
  const tile = lastPick[cat] ?? g.querySelector(`.catTiles[data-sub="${sub}"] .tool`);
  menuLock = true; // while this menu opens, don't let the tool you held drag another one open
  openCat(cat, sub);
  pickTile(tile);
  menuLock = false;
  showSub(cat, sub);
  syncToolButtons();
}));
// a tab shows its tools, and picks the first unless you already hold one of them
document.querySelectorAll(".catTab").forEach((b) => b.addEventListener("click", () => {
  play("click");
  const cat = b.closest(".catGroup").dataset.cat;
  showSub(cat, b.dataset.sub);
  const tiles = b.closest(".catGroup").querySelector(`.catTiles[data-sub="${b.dataset.sub}"]`);
  if (!tiles.querySelector(".tool.active")) { const first = tiles.querySelector(".tool"); if (first) pickTile(first); }
}));

// ---------------------------------------------------------------- pointer input
const canvas = $("scene");

function tipAt(e, text, bad = false) {
  const t = $("tip");
  if (!text) { t.hidden = true; return; }
  t.textContent = text;
  t.className = "cursor-tip" + (bad ? " bad" : "");
  t.style.left = e.clientX + "px";
  t.style.top = e.clientY + "px";
  t.hidden = false;
}

function trackTip(plan, mode) {
  if (!plan.ok) return `${plan.reason} (${kr(plan.cost)})`;
  if (!plan.cost) return "Already built";
  const bits = [kr(plan.cost)];
  if (mode === "tunnel") bits.push(`${plan.fresh} tiles underground`);
  if (mode === "elevated") bits.push(`${plan.fresh} tiles up on the viaduct`);
  if (plan.rail) bits.push(`${plan.rail} tile${plan.rail > 1 ? "s" : ""} of railway`);
  if (plan.streets - plan.crossings > 0) bits.push(`${plan.streets - plan.crossings} in the street (trams only)`);
  if (plan.crossings) bits.push(`${plan.crossings} level crossing${plan.crossings > 1 ? "s" : ""}`);
  if (plan.over) bits.push(`over ${plan.over} tile${plan.over > 1 ? "s" : ""} of street track`);
  if (plan.through) bits.push(`${plan.through} house${plan.through > 1 ? "s" : ""} rebuilt round it`);
  if (plan.under) bits.push(`under ${plan.under} tile${plan.under > 1 ? "s" : ""} of street track`);
  if (plan.bridges) bits.push(`${plan.bridges} bridge${plan.bridges > 1 ? "s" : ""}`);
  if (plan.demolish) bits.push(`${plan.demolish} house${plan.demolish > 1 ? "s" : ""} bought out${lostText(plan)}`);
  return bits.join(" · ");
}

function drawnTiles(e) {
  if (!drag?.tiles?.length) return [];
  if (e?.shiftKey && drag.start && drag.last) return G.lPath(drag.start.x, drag.start.y, drag.last.x, drag.last.y);
  return drag.tiles;
}

function previewFor(e, tile) {
  if (reliefDraft || journey?.plan?.ok) return; // the drafted metro, or the trip, stays drawn
  if (!tile || !st) { R.setPreview([], true); tipAt(e, null); return; }
  const { x, y } = tile;
  if (tool === "traffic" && SIGN_MODES.has(trafficMode)) {
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    const plan = G.planSign(st, tiles, trafficMode);
    R.setPreview(tiles, plan.ok, false, TRAFFIC_COLORS[trafficMode]);
    tipAt(e, plan.ok ? `${G.TRAFFIC_CONTROLS[trafficMode].name} · ${plan.n} tile${plan.n > 1 ? "s" : ""} · ${kr(plan.cost)}` : plan.reason, !plan.ok);
  } else if (tool === "traffic" && underground) {
    // down in the tunnels: signals where tunnels meet, giving one line right of way
    const plan = G.planJunctionPrio(st, x, y), now = G.junctionPrioAt(st, x, y);
    R.setPreview([[x, y]], plan.ok, false, "#8a63d2");
    tipAt(e, plan.ok ? `${now ? `Line ${now.number} has right of way here · ` : ""}${plan.line ? `Give line ${plan.line.number} right of way` : "Take the signals' favour away"}${plan.cost ? ` · ${kr(plan.cost)}` : ""}` : plan.reason, !plan.ok);
  } else if (tool === "traffic") {
    const plan = G.planJunction(st, x, y, trafficMode);
    R.setPreview([[x, y]], plan.ok, true);
    const name = G.TRAFFIC_CONTROLS[trafficMode].name;
    tipAt(e, plan.ok ? (plan.remove ? `Remove the ${name.toLowerCase()} · ${kr(plan.refund)} back` : `${name} · ${kr(plan.cost)}`) : plan.reason, !plan.ok);
  } else if (tool === "streets") {
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    const plan = G.planStreetRule(st, tiles, streetMode);
    R.setPreview(tiles, plan.ok, false, STREET_COLORS[streetMode]);
    const name = G.STREET_RULES.find((q) => q.id === streetMode).name;
    const here = tiles.length === 1 ? G.streetRuleAt(st, x, y) : null;
    tipAt(e, plan.ok ? `${name} · ${plan.n} tile${plan.n > 1 ? "s" : ""} · ${kr(plan.cost)}` : here && here.id !== "normal" ? `${here.name} · ${plan.reason}` : plan.reason, !plan.ok);
  } else if (tool === "road") {
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    const plan = planRoadMode(tiles);
    R.setPreview(tiles, plan.ok, false, roadMode === "highway" ? "#5d6a78" : roadMode === "boulevard" ? "#6fae5a" : roadMode === "promenade" ? "#d8c9a6" : roadMode === "tram" ? "#ffd24a" : "#7d8790");
    if (roadLevel) { tipAt(e, plan.ok ? `${ROAD_KINDS.find((q) => q[0] === roadMode)?.[1]} ${tr(roadLevel > 0 ? "on a viaduct" : "in a tunnel")} · ${plan.n} tile${plan.n > 1 ? "s" : ""} · ${kr(plan.cost)}${plan.demolish ? ` · ${plan.demolish} house${plan.demolish > 1 ? "s" : ""} bought out` : ""}` : `${plan.reason}${plan.cost ? ` (${kr(plan.cost)})` : ""}`, !plan.ok); return; }
    tipAt(e, !plan.ok ? `${plan.reason} (${kr(plan.cost)})` : !plan.cost ? `Already a ${(ROAD_KINDS.find((q) => q[0] === roadMode)?.[1] ?? "street").toLowerCase()}` : [ROAD_KINDS.find((q) => q[0] === roadMode)?.[1], plan.converted ? `${plan.converted} rebuilt` : ""].filter(Boolean).join(" · ") + " · " + [kr(plan.cost), plan.bridges ? `${plan.bridges} road bridge${plan.bridges > 1 ? "s" : ""}` : "", plan.demolish ? `${plan.demolish} house${plan.demolish > 1 ? "s" : ""} bought out${lostText(plan)}` : ""].filter(Boolean).join(" · "), !plan.ok);
  } else if (MOVE_TOOLS.has(tool) && (moveFrom || (drag?.grab && (drag.last?.x !== drag.start?.x || drag.last?.y !== drag.start?.y)) || (!drag && movableAt(x, y) && !(tool === "station" && G.canPlaceStation(st, x, y, stationPref()).ok)))) {
    // moving a station, stop, pier or depot: where it would go, and what it costs
    const from = moveFrom ?? (drag?.grab ? drag.start : null);
    if (!from) { const m = movableAt(x, y); R.setPreview([[x, y]], true, true); tipAt(e, `Drag ${m.name ?? "the depot"} to move it`); return; }
    const p = G.planMove(st, from, { x, y });
    R.setPreview([p.at ?? [x, y]], p.ok, true);
    tipAt(e, p.ok ? `Move ${p.name} here · ${kr(p.cost)}${p.kind === "underground" && !G.stationAt(st, from.x, from.y)?.under ? " · underground" : ""}` : p.same ? "Drag it to where it should go" : p.reason, !p.ok && !p.same);
  } else if (tool === "tunnel" && tunnelMode === "sink") {
    // dragging the tunnel tool along street track: sink it underground
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    if (tiles.length < 2) { const on = G.hasSurfaceTrack(st, G.idx(x, y)); R.setPreview(tiles, on, false, "#8a63d2"); tipAt(e, on ? "Drag along the street track to sink it underground" : "Sink track: drag along street track", !on); return; }
    const p = G.planTunnelUpgrade(st, tiles);
    R.setPreview(tiles, p.ok, false, "#8a63d2");
    tipAt(e, p.ok ? `Sink ${p.n} tile${p.n === 1 ? "" : "s"} underground · ${kr(p.cost)}${p.stations ? ` · ${p.stations === 1 ? "a station goes" : `${p.stations} stations go`} with it` : ""}` : `${p.reason}${p.cost ? ` (${kr(p.cost)})` : ""}`, !p.ok);
  } else if (tool === "track" || tool === "tunnel") {
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    const plan = G.planTrack(st, tiles, trackMode());
    R.setPreview(tiles, plan.ok, false, tool === "tunnel" ? "#8a63d2" : trackMode() === "elevated" ? "#3fb7d9" : null);
    tipAt(e, trackTip(plan, trackMode()), !plan.ok);
  } else if (tool === "station") {
    const c = G.canPlaceStation(st, x, y, stationPref());
    const [px, py] = c.at ?? [x, y]; // beside a street junction
    R.setPreview([[px, py]], c.ok, true);
    const d = DISTRICTS[st.grid[G.idx(x, y)]];
    const next = c.ok ? c.other ?? G.stationNextTo(st, px, py) : null;
    const kind = c.ok && c.other ? `${c.under ? "Underground" : c.high ? "Viaduct" : "Street-level"} platform of ${G.headOf(st, c.other.id)?.name ?? c.other.name} · change between levels` : next ? `Platform ${G.platformsOf(st, G.groupOf(st, next.id)).length + 1} of ${next.name}` : c.under ? "Underground station" : c.bridge ? "Bridge station" : c.dir === "c" ? "Station on the bend" : "Station";
    // a stop on a track junction or right beside it: a tram standing there blocks the junction
    const blocks = c.ok && stationPref() === G.SURFACE && !c.under && !c.high && G.junctionBeside(st, px, py) != null;
    if (c.ok && c.share) { tipAt(e, `${tr("Make it one stop for trams and buses")}: ${c.share} · ${kr(c.cost)}`); return; }
    tipAt(e, c.ok ? `${kind}${d && !next ? ` in ${d.name}` : ""} · ${kr(c.cost)}${c.demolish ? " (buys out a house)" : ""}${c.moved ? " · goes beside the junction" : c.dir === "x" ? (c.under ? " · in the junction hall: every branch stops" : " · on the crossing: every branch stops") : ""}${blocks ? ` · ${tr("⚠ trams standing here block the junction: a tile or two away is better")}` : ""}` : c.reason, !c.ok);
  } else if (tool === "edit" && drag?.moved && routeGrab(drag.start) != null) {
    R.setPreview([[x, y]], true, false, "#ff4fd8");
    tipAt(e, `Send line ${G.lineById(st, editing)?.number ?? ""} through here`);
  } else if (tool === "line" || tool === "edit") {
    const s = G.stationAt(st, x, y);
    R.setPreview([[x, y]], !!s);
    let text = "Click a station";
    const pl = s && G.platformsOf(st, G.groupOf(st, s.id)).length > 1 ? ` (platform ${s.platform})` : "";
    if (s && tool === "line") text = lineDraft[0] === s.id && lineDraft.length >= 3 ? `Close the loop at ${s.name}` : `Add ${s.name}${pl}`;
    if (s && tool === "edit") {
      const l = G.lineById(st, editing);
      text = editAppend || e.shiftKey ? (l && !l.loop && l.stations.length >= 3 && l.stations[0] === s.id ? `Close the loop at ${s.name}` : `Add ${s.name}${pl} at the end`)
        : l?.stations.includes(s.id) ? `Remove ${s.name}${pl} from the line` : `Add ${s.name}${pl} to the line`;
    }
    tipAt(e, text, !s);
  } else if (tool === "busstop") {
    const pier = stopMode === "pier";
    const c = pier ? G.canPlacePier(st, x, y) : G.canPlaceBusStop(st, x, y);
    R.setPreview([[x, y]], c.ok, true);
    tipAt(e, c.ok ? `${pier ? "Ferry pier" : "Bus stop"} · ${kr(c.cost)}${c.join ? ` · ${tr(`part of ${c.join}`)}` : ""}` : c.reason, !c.ok);
  } else if (tool === "depot") {
    const c = G.canPlaceDepot(st, x, y);
    R.setPreview([[x, y]], c.ok, true);
    tipAt(e, c.ok ? (c.garage ? `${tr("Bus garage")} · ${kr(c.cost)}${c.demolish ? ` · ${tr("buys out a house")}` : ""} · ${tr("buses roll out of it onto the street")}` : `${c.under ? tr("Underground depot") : "Depot"} · ${kr(c.cost)} · services up to ${G.DEPOT_CAP} vehicles a night`) : c.reason, !c.ok);
  } else if (tool === "bulldoze") {
    const s = G.topStationAt(st, x, y);
    const has = G.hasAnyTrack(st, G.idx(x, y));
    const refund = G.bulldozeRefund(st, x, y);
    R.setPreview([[x, y]], false);
    const dep = G.depotAt(st, x, y);
    if (dep) { tipAt(e, `Remove the depot (+${kr(refund)})`, false); return; }
    tipAt(e, s ? `Remove ${s.name}${s.platform > 1 ? ` platform ${s.platform}` : ""} (+${kr(refund)})` : has ? `Remove ${G.bitsAt(st, G.idx(x, y), G.ABOVE) & G.HAS ? "viaduct" : G.isTunnel(st, G.idx(x, y)) ? "tunnel" : "track"} (+${kr(refund)})` : "Nothing here", !s && !has);
  } else {
    const s = G.stationAt(st, x, y);
    R.setPreview([], true);
    const vid = drag ? null : R.pickVehicle(e.clientX, e.clientY);
    const v = vid != null && st.vehicles.find((q) => q.id === vid);
    if (v) { canvas.style.cursor = "pointer"; tipAt(e, `${(MODEL[v.type] ?? MODEL.tram).name} · line ${G.lineById(st, v.line)?.number} · click for its card`); return; }
    const u = drag ? null : R.pickUnit(e.clientX, e.clientY, 12);
    if (u) { canvas.style.cursor = "pointer"; tipAt(e, { car: "A car: click to see where it's going", goods: "A delivery: click to see where it's going", bike: "A cyclist: click to see where they're going", rider: "Waiting to ride: click to see where they're going" }[u.kind]); return; }
    canvas.style.cursor = "";
    const head = s && G.headOf(st, s.id);
    tipAt(e, head ? `${head.name} · ${head.waiting.length} waiting` : null);
  }
}

canvas.addEventListener("contextmenu", (e) => e.preventDefault());
const touches = new Set();
let multiTouch = false; // a two-finger gesture is under way (or just was): don't build anything
canvas.addEventListener("pointerdown", (e) => {
  unlock();
  if (!st) return;
  if (e.pointerType === "touch") {
    touches.add(e.pointerId);
    if (touches.size > 1) {
      multiTouch = true;
      drag = null;
      R.setPreview([], true);
      $("tip").hidden = true;
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
      return;
    }
    multiTouch = false;
  }
  if (e.button === 2) { canvas._rightDown = { x: e.clientX, y: e.clientY }; return; }
  if (e.button !== 0) return;
  const tile = R.pick(e.clientX, e.clientY);
  drag = { start: tile, last: tile, moved: false, x: e.clientX, y: e.clientY, tiles: tile ? [[tile.x, tile.y]] : [], stroke: false, grab: !moveFrom && MOVE_TOOLS.has(tool) && tile ? !!movableAt(tile.x, tile.y) : false };
  if (tool !== "look") canvas.setPointerCapture(e.pointerId);
  if (tool === "bulldoze" && tile) doBulldoze(tile, drag);
});

canvas.addEventListener("pointermove", (e) => {
  if (!st) return;
  const tile = R.pick(e.clientX, e.clientY);
  if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
  if (R.following?.cab) { if (drag || canvas._rightDown) R.cabLook(e.movementX, e.movementY); return; }
  if (drag?.moved && tool === "look" && R.following) stopFollow();
  if (drag && tool === "bulldoze" && tile && (tile.x !== drag.last?.x || tile.y !== drag.last?.y)) doBulldoze(tile, drag);
  if (drag && tile && (tool === "track" || tool === "tunnel" || tool === "road" || tool === "streets" || (tool === "traffic" && SIGN_MODES.has(trafficMode)))) extendDrawing(drag.tiles, tile);
  if (drag && tile) drag.last = tile;
  previewFor(e, tile);
});

canvas.addEventListener("pointerleave", () => { if (!reliefDraft && !journey?.plan?.ok) R.setPreview([], true); $("tip").hidden = true; });

const liftTouch = (e) => { if (e.pointerType === "touch") touches.delete(e.pointerId); };
canvas.addEventListener("pointercancel", (e) => { liftTouch(e); drag = null; R.setPreview([], true); });
canvas.addEventListener("pointerup", (e) => {
  liftTouch(e);
  if (BUILD_TOOLS.has(tool) || tool === "bulldoze") { const t = R.pick(e.clientX, e.clientY); if (t) lastBuildAt = { x: t.x, y: t.y, t: performance.now() }; } // (for the cost rising off it)
  if (e.pointerType === "touch" && multiTouch) { drag = null; if (!touches.size) multiTouch = false; R.setPreview([], true); return; }
  if (e.button === 2) {
    // a right click (not a drag) cancels whatever you were doing
    const r = canvas._rightDown;
    canvas._rightDown = null;
    if (r && Math.hypot(e.clientX - r.x, e.clientY - r.y) < 5) {
      // nothing to cancel: what can you do here?
      if (tool === "look" && !(tool === "line" && lineDraft.length) && !R.following?.cab) uiKit.contextMenu(e, R.pick(e.clientX, e.clientY));
      else cancelAction();
    }
    return;
  }
  if (!drag || e.button !== 0) { drag = null; return; }
  const d = drag;
  drag = null;
  const tile = R.pick(e.clientX, e.clientY);
  if (!tile || !st) return;
  if (tool === "traffic" && SIGN_MODES.has(trafficMode) && d.start) {
    extendDrawing(d.tiles, tile);
    const tiles = e.shiftKey ? G.lPath(d.start.x, d.start.y, tile.x, tile.y) : d.tiles;
    if (G.planSign(st, tiles, trafficMode).ok) checkpoint(G.TRAFFIC_CONTROLS[trafficMode].name.toLowerCase());
    const res = G.setSign(st, tiles, trafficMode);
    if (res.ok) { play("build"); R.rebuildTrack(); renderPanel(); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "traffic" && underground && !d.moved) {
    const plan = G.planJunctionPrio(st, tile.x, tile.y);
    if (plan.ok) checkpoint("signals");
    const res = G.setJunctionPrio(st, tile.x, tile.y);
    if (res.ok) { play("build"); R.rebuildTrack(); renderPanel(); flashHint(res.line ? `Line ${res.line.number} has right of way here: the other lines wait for it (never for long).` : "Nobody has right of way here now: the lines take turns."); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "traffic" && !d.moved) {
    const plan = G.planJunction(st, tile.x, tile.y, trafficMode);
    if (plan.ok) checkpoint(plan.remove ? "remove " + G.TRAFFIC_CONTROLS[trafficMode].name.toLowerCase() : G.TRAFFIC_CONTROLS[trafficMode].name.toLowerCase());
    const res = G.setJunction(st, tile.x, tile.y, trafficMode);
    if (res.ok) { play(res.remove ? "bulldoze" : "build"); R.rebuildTrack(); renderPanel(); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "streets" && d.start) {
    extendDrawing(d.tiles, tile);
    const tiles = e.shiftKey ? G.lPath(d.start.x, d.start.y, tile.x, tile.y) : d.tiles;
    const plan = G.planStreetRule(st, tiles, streetMode);
    if (plan.ok) checkpoint({ normal: "normal street", lane: "bus lane", carfree: "car-free street", bike: "bike lane" }[streetMode]);
    const res = G.setStreetRule(st, tiles, streetMode);
    if (res.ok) { play("build"); R.rebuildTrack(); renderPanel(); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "road" && d.start) {
    extendDrawing(d.tiles, tile);
    const tiles = e.shiftKey ? G.lPath(d.start.x, d.start.y, tile.x, tile.y) : d.tiles;
    const plan = planRoadMode(tiles);
    const kindName = roadMode === "tram" ? "tram street" : (ROAD_KINDS.find((q) => q[0] === roadMode)?.[1] ?? "road").toLowerCase();
    if (plan.ok && plan.cost) checkpoint(plan.converted && !plan.fresh ? `rebuild as ${kindName}` : kindName);
    const res = buildRoadMode(tiles);
    if (res.ok) { if (res.cost) play("build"); R.rebuildTrack(); markBuildings(true); R.rebuildStations(); buildMinimapBase(); renderPanel(); if (res.trackFailed) flashHint(`The street is built, but not its track: ${res.trackFailed}`); }
    else { if (plan.ok && plan.cost) history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
  } else if (MOVE_TOOLS.has(tool) && (moveFrom || d.grab)) {
    const from = moveFrom ?? d.start;
    if (from.x === tile.x && from.y === tile.y) {
      if (!moveFrom && tool === "station" && G.canPlaceStation(st, tile.x, tile.y, stationPref()).ok) buildStation(tile);
      else if (!moveFrom) flashHint("Drag it to where it should go.");
      previewFor(e, tile);
      return;
    }
    moveTo(from, tile);
  } else if (tool === "tunnel" && tunnelMode === "sink" && d.start) {
    extendDrawing(d.tiles, tile);
    const tiles = e.shiftKey ? G.lPath(d.start.x, d.start.y, tile.x, tile.y) : d.tiles;
    if (tiles.length < 2) { previewFor(e, tile); return; }
    const plan = G.planTunnelUpgrade(st, tiles);
    if (plan.ok) checkpoint("sink track");
    const res = G.upgradeToTunnel(st, tiles);
    if (res.ok) { play("build"); R.rebuildTrack(); markBuildings(true); R.rebuildStations(); syncLabels(true); buildMinimapBase(); renderPanel(); flashHint(`${res.n} tile${res.n === 1 ? "" : "s"} of track sunk underground for ${kr(res.cost)}.`); }
    else { play("error"); flashHint(res.reason); }
  } else if ((tool === "track" || tool === "tunnel") && d.start) {
    extendDrawing(d.tiles, tile);
    d.last = tile;
    const tiles = e.shiftKey ? G.lPath(d.start.x, d.start.y, tile.x, tile.y) : d.tiles;
    if (tiles.length < 2) { previewFor(e, tile); return; }
    const plan = G.planTrack(st, tiles, trackMode());
    if (plan.ok && plan.cost) checkpoint({ tunnel: "tunnel", elevated: "viaduct", surface: "track" }[trackMode()]);
    const res = G.buildTrack(st, tiles, trackMode());
    if (res.ok) { play("build"); R.rebuildTrack(); markBuildings(true); R.rebuildStations(); buildMinimapBase(); renderPanel(); }
    else { if (plan.ok && plan.cost) history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
  } else if (tool === "station") {
    buildStation(tile);
  } else if (tool === "busstop") {
    const pier = stopMode === "pier";
    if ((pier ? G.canPlacePier : G.canPlaceBusStop)(st, tile.x, tile.y).ok) checkpoint(pier ? "ferry pier" : "bus stop");
    const res = (pier ? G.placePier : G.placeBusStop)(st, tile.x, tile.y);
    if (res.ok) { play("station"); R.rebuildStations(); markBuildings(true); syncLabels(true); renderPanel(); if (pier) flashHint(`${res.station.name} is open. Add a second pier, then link them with the Line tool (5).`); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "depot") {
    if (G.canPlaceDepot(st, tile.x, tile.y).ok) checkpoint("depot");
    const res = G.placeDepot(st, tile.x, tile.y);
    if (res.ok) { play("station"); R.rebuildStations(); markBuildings(true); flashHint(res.depot.bus ? "Bus garage built. Buses for lines it can reach by street roll out of it." : res.depot.under ? "Underground depot built: metros on lines joined to it by tunnel roll out of it, and get fixed there every night." : st.depotRule ? "Depot built. Vehicles for lines joined to it by track roll out of it, and get fixed there every night." : "Depot built. Lines connected to it by track now get night service."); renderPanel(); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "line") {
    const s = G.stationAt(st, tile.x, tile.y);
    if (!s) { play("error"); return; }
    if (lineDraft.length >= 3 && s.id === lineDraft[0]) { finishLine(true); return; }
    if (lineDraft[lineDraft.length - 1] === s.id) return;
    lineDraft.push(s.id);
    play("click");
    showHint();
    renderPanel();
  } else if (tool === "edit" && d.moved && routeGrab(d.start) != null) {
    // dragged the line between two stops onto other track: it goes that way now
    const l = G.lineById(st, editing), k = routeGrab(d.start);
    if (tile.x !== d.start.x || tile.y !== d.start.y) {
      checkpoint("reroute a line");
      const r = G.rerouteLine(st, editing, k, tile.x, tile.y, l.path[k][2] ?? 0);
      if (r.ok) { play("build"); renderPanel(); flashHint(`Line ${l.number} goes that way now.`); }
      else { history.pop(); updateUndoButtons(); play("error"); flashHint(r.reason); }
    }
  } else if (tool === "edit") {
    const s = G.stationAt(st, tile.x, tile.y);
    if (s) { if (editAppend || e.shiftKey) appendToLine(s.id); else toggleInLine(s.id); }
  } else if (tool === "look" && !d.moved && journey && G.stationAt(st, tile.x, tile.y)) {
    planTo(G.stationAt(st, tile.x, tile.y).id); // planning a trip: this is where to
  } else if (tool === "look" && !d.moved) {
    if (R.following?.cab) return;
    const vid = R.pickVehicle(e.clientX, e.clientY);
    if (vid != null) { closeUnit(); stationCard.showVehicle(vid); play("click"); return; }
    const s = G.stationAt(st, tile.x, tile.y);
    // on a stop, the stop (its waiting riders only when you're zoomed right in on them)
    const close = R.camera.position.distanceTo(R.controls.target) < 5;
    const u = !s || close ? R.pickUnit(e.clientX, e.clientY) : null;
    if (u) { showUnit(u); stationCard.hide(); return; }
    closeUnit();
    selected = s ? G.groupOf(st, s.id) : null;
    const onTrack = s ? [] : G.linesThrough(st, tile.x, tile.y);
    if (s) { stationCard.show(s.id); play("click"); }
    else if (onTrack.length) { stationCard.showLine(onTrack[0].id, tile); play("click"); } // a line's track: the line's card
    else { stationCard.hide(); if (st.zone[G.idx(tile.x, tile.y)] === ZONE.STREET) roadInfo(tile); } // a street: what kind, how busy, what it does
    syncLabels(true);
    renderPanel();
  }
  previewFor(e, tile);
});

canvas.addEventListener("dblclick", (e) => {
  const tile = R.pick(e.clientX, e.clientY);
  if (tile && tool === "look") R.flyTo(tile.x, tile.y, Math.max(7, Math.min(16, R.camera.position.distanceTo(R.controls.target) * 0.6)));
});

function cancelAction() {
  if (moveFrom) { moveFrom = null; drag = null; R.setPreview([], true); showHint(); flashHint("Cancelled"); return; }
  if (drag) { drag = null; R.setPreview([], true); flashHint("Cancelled"); return; }
  if (tool === "line" && lineDraft.length) { lineDraft = []; showHint(); renderPanel(); return; }
  if (tool !== "look") setTool("look");
}

/**
 * Freehand drawing: the path follows the pointer tile by tile.
 * Moving back over the path rolls it back to that tile.
 */
function extendDrawing(tiles, tile) {
  if (!tiles.length) { tiles.push([tile.x, tile.y]); return; }
  const last = tiles[tiles.length - 1];
  if (last[0] === tile.x && last[1] === tile.y) return;
  const back = tiles.findIndex(([x, y]) => x === tile.x && y === tile.y);
  if (back >= 0) { tiles.length = back + 1; return; }
  for (const step of G.lPath(last[0], last[1], tile.x, tile.y).slice(1)) {
    const again = tiles.findIndex(([x, y]) => x === step[0] && y === step[1]);
    if (again >= 0) tiles.length = again + 1;
    else tiles.push(step);
  }
}

/** The Station tool's click: a new station, a platform beside one, or one on the other level of its tile. */
function buildStation(tile) {
  if (G.canPlaceStation(st, tile.x, tile.y, stationPref()).ok) checkpoint("station");
  const res = G.placeStation(st, tile.x, tile.y, stationPref());
  if (res.ok) {
    play("station");
    R.rebuildStations();
    markBuildings(true);
    syncLabels(true);
    const blocks = !res.station.under && !res.station.high && G.junctionBeside(st, res.station.x, res.station.y) != null;
    if (res.shared) flashHint(`${res.station.name} is one stop now: trams stop here, and its buses still call. Passengers change on the same platform.`);
    else if (blocks) flashHint(`${res.station.name} stands at a junction: a tram standing there blocks it for every line through it. A tile or two away keeps the junction clear (drag the stop to move it).`);
    else if (res.stacked) flashHint(`${res.station.name} now has a platform on each level. Passengers change between the street and the tunnel here.`);
    else if (res.joined) flashHint(`Platform ${res.station.platform} added to ${res.station.name}. Route lines through it with Edit in the Lines panel.`);
    renderPanel();
  } else { play("error"); flashHint(res.reason); }
}
/** Move a station, stop, pier or depot; lines follow it over the track. */
function moveTo(from, tile) {
  const plan = G.planMove(st, from, tile);
  if (plan.ok) checkpoint("move");
  const res = G.moveThing(st, from, tile);
  moveFrom = null;
  if (res.ok) {
    play("station");
    R.rebuildStations();
    R.rebuildTrack();
    markBuildings(true);
    syncLabels(true);
    buildMinimapBase();
    flashHint(`${res.name} moved for ${kr(res.cost)}.`);
  } else { play("error"); flashHint(res.reason); }
  showHint();
  renderPanel();
}
/** From a station's card: pick it up, then click where it should go. */
function startMove(id) {
  const s = G.stationById(st, id);
  if (!s) return;
  setTool(s.bus || s.ferry ? "busstop" : "station");
  if (s.ferry) stopMode = "pier"; else if (s.bus) stopMode = "bus";
  moveFrom = { x: s.x, y: s.y };
  syncToolButtons();
  showHint();
  play("click");
}

function doBulldoze(tile, stroke) {
  const s = G.topStationAt(st, tile.x, tile.y);
  if (!s && !G.hasAnyTrack(st, G.idx(tile.x, tile.y)) && !st.road?.[G.idx(tile.x, tile.y)] && !G.anyRoadLv(st, G.idx(tile.x, tile.y))) return;
  if (stroke && !stroke.stroke) { checkpoint("bulldoze"); stroke.stroke = true; } // one undo step per drag
  const res = G.bulldoze(st, tile.x, tile.y, underground);
  if (!res.ok) return;
  play("bulldoze");
  R.rebuildTrack();
  R.rebuildStations();
  markBuildings(true);
  syncLabels(true);
  buildMinimapBase();
  if (selected && !G.stationById(st, selected)) selected = null;
  renderPanel();
}

function finishLine(loop = false) {
  if (lineDraft.length < 2) { flashHint("Pick at least two stations."); play("error"); return; }
  checkpoint("new line");
  const res = G.createLine(st, lineDraft, loop);
  if (!res.ok) { history.pop(); updateUndoButtons(); flashHint(res.reason); play("error"); return; }
  play("goal");
  lineDraft = [];
  R.rebuildStations();
  // every stop on it pops, one after another along the line
  [...new Set(res.line.stations.map((id) => G.groupOf(st, id)))].forEach((g, k) => setTimeout(() => { R.popStation(g); floatAt(g, "coin change", "★"); }, 90 * k));
  setTool("look");
  setTab("lines");
  openLinePage(res.line.id); // straight to its page, to buy a vehicle
  flashHint(`Line ${res.line.number} is ready. Buy a vehicle for it in the Lines panel!`);
}

// ---------------------------------------------------------------- editing lines
function startEdit(lineId) {
  editAppend = false;
  setTool("edit");
  editing = lineId;
  R.setLineFocus(lineId); // arrows along it, the way it goes
  showHint();
  renderPanel();
}

function applyEdit(stations, loop, label = "line edit") {
  const l = G.lineById(st, editing);
  if (!l) return false;
  checkpoint(label);
  const res = G.updateLine(st, editing, stations, loop);
  if (!res.ok) { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); return false; }
  play("click");
  R.rebuildStations();
  renderPanel();
  return true;
}

/** Where on the edited line's route a drag started: its index there (between two stops), or null. */
function routeGrab(tile) {
  const l = editing != null ? G.lineById(st, editing) : null;
  if (!tile || !l?.path || G.stationAt(st, tile.x, tile.y)) return null;
  const k = l.path.findIndex(([x, y]) => x === tile.x && y === tile.y);
  return k > 0 && G.stretchAt(l, k) ? k : null;
}
/** Adding at the end, in order (like drawing the line): stations can come round again, and the
 * first one again closes the loop. Shift+click, or the "Add stops at the end" button. */
let editAppend = false;
function appendToLine(sid) {
  const l = G.lineById(st, editing);
  if (!l) return;
  if (!l.loop && l.stations.length >= 3 && sid === l.stations[0]) { applyEdit(l.stations, true, "loop change"); return; }
  if (l.stations[l.stations.length - 1] === sid) return;
  applyEdit([...l.stations, sid], l.loop);
}
/** Take one visit off the line (the k-th stop), leaving any other visit to that station. */
function dropStopAt(k) {
  const l = G.lineById(st, editing);
  if (!l) return;
  if (l.stations.length <= 2) { play("error"); flashHint("A line needs at least two stations. Delete the line instead?"); return; }
  applyEdit(l.stations.filter((_, j) => j !== k), l.loop);
}
function toggleInLine(sid) {
  const l = G.lineById(st, editing);
  if (!l) return;
  const twin = G.siblingsOf(st, sid).find((q) => l.stations.includes(q.id));
  if (twin && !l.stations.includes(sid)) sid = twin.id;
  if (l.stations.includes(sid)) {
    if (l.stations.length <= 2) { play("error"); flashHint("A line needs at least two stations. Delete the line instead?"); return; }
    const k = l.stations.lastIndexOf(sid); // a station the line comes round to twice: just its last visit
    applyEdit(l.stations.filter((_, j) => j !== k), l.loop);
  } else {
    const at = G.bestInsertIndex(st, l, sid);
    const next = [...l.stations];
    next.splice(at, 0, sid);
    applyEdit(next, l.loop);
  }
}

// ---------------------------------------------------------------- keyboard
const CAMERA_KEYS = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "q", "e", "z", "x", "+", "=", "-", "_", "pageup", "pagedown"]);
let remap = null; // made on the first key press (the settings load further down)
/** The key pressed, as the game knows it (after your own key bindings). */
const gameKey = (e) => { const k = e.key.toLowerCase(); remap ??= keyRemap(settings.keys); return remap.has(k) ? remap.get(k) : k; };
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") return;
  const k = gameKey(e);
  if (!k) return;
  if (!$("overlay").hidden) {
    if (k === "escape") { if ($("card").classList.contains("wide")) closeShop(); else if (cardsKit.cardEscape) { $("overlay").hidden = true; cardsKit.cardEscape(); } }
    return;
  }
  if (!st) return;
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); redo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (R.following && k === "c") { toggleCab("cab"); return; }
  if (R.following && k === "v") { toggleCab("seat"); return; }
  if (reliefDraft && k === "escape") { endReliefDraft(false); return; }
  if (journey && k === "escape") { endJourney(); return; }
  if (extrasKit.photo && k === "escape") { photoMode(false); return; }
  if (k === "escape" && catOpen && tool === "look") { openCat(null); return; }
  if (R.following && k === "escape") { if (R.following.cab) toggleCab(R.following.mode ?? "cab"); else stopFollow(); return; }
  if (R.following?.cab && CAMERA_KEYS.has(k)) return;
  if (CAMERA_KEYS.has(k)) { held.add(k); e.preventDefault(); return; }
  // a build tool's key again: on to its next tile (Railway, High-speed, Viaduct…)
  if (KEY_OF[tool] === k && nextTile(tool)) play("click");
  else if (k === "3") { tunnelMode = "new"; setTool("tunnel"); }
  else if (/^[1-9]$/.test(k)) setTool(TOOLS[Number(k) - 1]);
  if (k === "0" && tool !== "streets") setTool("streets");
  else if (k === " ") { e.preventDefault(); setSpeed(speed ? 0 : lastSpeed || 1); }
  else if (k === "," || k === "<") stepSpeed(-1);
  else if (k === "." || k === ">") stepSpeed(1);
  else if (k === "enter" && tool === "line") finishLine(false);
  else if (k === "enter" && tool === "edit") setTool("look");
  else if (k === "?" || k === "h" || k === "f1") { e.preventDefault(); helpCard(); }
  else if (k === "home") R.flyTo(...G.CITY.home);
  else if (k === "m") toggleMute();
  else if (k === "p") toggleProblems();
  else if (k === "t") toggleTrafficView();
  else if (k === "u") toggleLandUse();
  else if (k === "b") setUnderground(!underground);
  else if (k === "n") nextProblem(e.shiftKey ? -1 : 1);
  else if (k === "g") { if (!underground) setUnderground(true); menuLock = true; setTool("traffic"); closeCat(); menuLock = false; showHint(); }
  else if (k === "r") {
    // a metro under the fullest line that could have one
    const q = G.problemReport(st).list.find((p) => p.relief);
    if (q) startReliefDraft(q.line); else { play("error"); flashHint("No line is full enough to need a metro under it."); }
  }
  else if (k === "k") photoMode(!extrasKit.photo);
  else if (k === "f3") { e.preventDefault(); settings.perf = !settings.perf; try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {} }
  else if (k === "/") { e.preventDefault(); uiKit.openSearch(); }
  else if (k === "i") { tuckedForBuild = false; setCollapsed(); play("click"); }
  else if ((k === "[" || k === "]") && LEVEL_TOOLS.has(tool)) shiftLevel(k === "]" ? 1 : -1);
  else if (k === "f" && selected) { const s = G.stationById(st, selected); if (s) R.flyTo(s.x, s.y, 9); }
  else if (k === "tab") { e.preventDefault(); const tabs = ["goals", "lines", "info", "stats", "city"]; setTab(tabs[(tabs.indexOf(tab) + (e.shiftKey ? 4 : 1)) % 5]); }
  else if (k === "escape" && $("unitCard") && !$("unitCard").hidden) closeUnit();
  else if (k === "escape" && stationCard.open) { stationCard.hide(); selected = null; syncLabels(true); renderPanel(); }
  else if (k === "escape") { if (drag || (tool === "line" && lineDraft.length) || tool !== "look") cancelAction(); else menuCard(); }
});
window.addEventListener("keyup", (e) => held.delete(gameKey(e)));
window.addEventListener("blur", () => held.clear());

function keyboardCamera(dt) {
  if (!held.size || R.following?.cab) return;
  const pan = 0.9 * dt;
  let dx = 0, dz = 0;
  if (held.has("a") || held.has("arrowleft")) dx -= pan;
  if (held.has("d") || held.has("arrowright")) dx += pan;
  if (held.has("w") || held.has("arrowup")) dz += pan;
  if (held.has("s") || held.has("arrowdown")) dz -= pan;
  if (dx || dz) R.panBy(dx, dz);
  if (held.has("q")) R.rotateBy(1.6 * dt);
  if (held.has("e")) R.rotateBy(-1.6 * dt);
  if (held.has("z") || held.has("+") || held.has("=") || held.has("pageup")) R.zoomBy(1 - 1.6 * dt);
  if (held.has("x") || held.has("-") || held.has("_") || held.has("pagedown")) R.zoomBy(1 + 1.6 * dt);
}

// ---------------------------------------------------------------- speed, sound, menu
const SPEEDS = [0, 1, 2, 4];
function setSpeed(s) {
  if (speed) lastSpeed = speed;
  speed = s;
  document.body.classList.toggle("paused", !s); // the play button glows while paused (style.css)
  document.querySelectorAll(".lever[data-speed]").forEach((b) => b.classList.toggle("active", Number(b.dataset.speed) === s));
}
function stepSpeed(d) {
  const i = Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + d));
  setSpeed(SPEEDS[i]);
}
document.querySelectorAll(".lever[data-speed]").forEach((b) => b.addEventListener("click", () => { unlock(); setSpeed(Number(b.dataset.speed)); }));
// sound: the speaker button opens a volume slider; M mutes and unmutes
const speakerIcon = (v) => {
  const waves = v <= 0.001 ? '<path d="M15 9l5 6M20 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    : [v > 0 ? '<path d="M15 9.5a3.5 3.5 0 010 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : "",
       v > 0.4 ? '<path d="M17.5 7a7 7 0 010 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : "",
       v > 0.75 ? '<path d="M20 4.5a10.5 10.5 0 010 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : ""].join("");
  return `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/>${waves}</svg>`;
};
let volumeBeforeMute = 0.7;
function syncMute() {
  const v = getVolume();
  $("muteBtn").innerHTML = speakerIcon(v);
  $("volume").value = Math.round(v * 100);
  $("volVal").textContent = `${Math.round(v * 100)}%`;
  $("musicVol").value = Math.round(getMusicVolume() * 100);
  $("musVal").textContent = `${Math.round(getMusicVolume() * 100)}%`;
}
function toggleMute() {
  unlock();
  if (isMuted()) setVolume(volumeBeforeMute || 0.7);
  else { volumeBeforeMute = getVolume(); setVolume(0); }
  syncMute();
}
$("muteBtn").addEventListener("click", (e) => {
  unlock();
  const pop = $("volPop");
  pop.hidden = !pop.hidden;
  $("muteBtn").setAttribute("aria-expanded", String(!pop.hidden));
  e.stopPropagation();
});
$("muteBtn").addEventListener("wheel", (e) => { e.preventDefault(); unlock(); setVolume(getVolume() + (e.deltaY < 0 ? 0.05 : -0.05)); syncMute(); }, { passive: false });
$("volume").addEventListener("input", (e) => { unlock(); setVolume(Number(e.target.value) / 100); syncMute(); });
$("volume").addEventListener("change", () => play("ding"));
$("musicVol").addEventListener("input", (e) => { unlock(); setMusicVolume(Number(e.target.value) / 100); syncMute(); });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".vol")) $("volPop").hidden = true; });
$("menuBtn").addEventListener("click", () => menuCard());
$("helpBtn").addEventListener("click", () => helpCard());
$("problemBtn").addEventListener("click", () => toggleProblems());
syncMute();

// panels: see panels.js
const { setTab, renderPanel, runAct, platformStepper, setCollapsed, panelLine, lineSummary, whenOf, toggleTrafficView, syncEventMarkers, openLinePage } = createPanels({
  get $() { return $; }, get GAME_HOUR() { return GAME_HOUR; }, get R() { return R; }, get toggleLandUse() { return toggleLandUse; }, get startFollow() { return startFollow; },
  get applyEdit() { return applyEdit; }, get checkpoint() { return checkpoint; },
  get doBulldoze() { return doBulldoze; }, get editing() { return editing; }, get editAppend() { return editAppend; }, set editAppend(v) { editAppend = v; showHint(); renderPanel(); }, get dropStopAt() { return dropStopAt; }, get esc() { return esc; },
  get finishLine() { return finishLine; }, get flashHint() { return flashHint; },
  get history() { return history; }, get keyFor() { return keyFor; }, get kr() { return kr; },
  get lastPanel() { return lastPanel; }, set lastPanel(v) { lastPanel = v; },
  get lineDraft() { return lineDraft; }, set lineDraft(v) { lineDraft = v; },
  get longGoalsHtml() { return longGoalsHtml; }, get markBuildings() { return markBuildings; },
  get news() { return news; }, get save() { return save; }, get selected() { return selected; },
  get setTool() { return setTool; }, get shopCard() { return shopCard; }, get st() { return st; }, get krShort() { return krShort; }, get planFrom() { return planFrom; }, selectStation: (id) => { selected = G.groupOf(st, id); syncLabels(true); renderPanel(); }, get airRoutesCard() { return airRoutesCard; }, get aircraftCard() { return aircraftCard; }, get trainCard() { return trainCard; }, get netMap() { return netMap; },
  get startEdit() { return startEdit; }, get startGame() { return startGame; }, get startMove() { return startMove; },
  get syncLabels() { return syncLabels; }, get tab() { return tab; }, set tab(v) { tab = v; },
  get toast() { return toast; }, get toggleInLine() { return toggleInLine; }, get tool() { return tool; },
  get updateHud() { return updateHud; }, get updateUndoButtons() { return updateUndoButtons; }, get rebuildStations() { return R.rebuildStations; }
});
// ---------------------------------------------------------------- riding along: follow a vehicle, or sit in the cab
let lastFollowHud = 0;
function startFollow(id) {
  R.followVehicle(id);
  play("click");
  $("followBar").hidden = false;
  document.body.classList.add("following");
  updateFollowHud();
}
function stopFollow() {
  if (!R.following) return;
  R.followVehicle(null);
  $("followBar").hidden = true;
  document.body.classList.remove("following");
  $("cabHud").hidden = true;
  document.body.classList.remove("in-cab", "in-seat");
}
/** The driver's cab ("cab") or a passenger's window seat ("seat"); the same again goes back to the map. */
function toggleCab(mode = "cab") {
  const f = R.following;
  if (!f) return;
  const on = !(f.cab && f.mode === mode);
  R.setCab(on, mode);
  play(on ? "ding" : "click");
  document.body.classList.toggle("in-cab", on);
  document.body.classList.toggle("in-seat", on && R.following?.mode === "seat");
  $("cabHud").hidden = !on;
  updateFollowHud();
}
/** The next station this vehicle will stop at. */
function nextStopOf(v, l) {
  if (!l?.stops?.length) return null;
  const order = l.stops.map((p, k) => ({ p, s: l.stations[k] }));
  const ahead = order.filter((o) => (v.dir > 0 ? o.p > v.pos + 0.05 : o.p < v.pos - 0.05)).sort((a, b) => (a.p - b.p) * v.dir);
  const pick = ahead[0] ?? (v.dir > 0 ? order.reduce((a, b) => (b.p > a.p ? b : a)) : order.reduce((a, b) => (b.p < a.p ? b : a)));
  return G.stationById(st, pick.s);
}
function updateFollowHud() {
  const f = R.following;
  const v = f && st.vehicles.find((q) => q.id === f.id);
  if (!v) { stopFollow(); return; }
  const l = G.lineById(st, v.line);
  const m = MODEL[v.type] ?? MODEL.tram;
  const next = nextStopOf(v, l);
  const kmh = Math.round((v.speed ?? 0) * 38);
  const atStop = (v.dwell ?? 0) > 0 && kmh < 2;
  const full = Math.min(1, v.load.length / m.cap);
  const view = f.cab ? f.mode : "map";
  const seg = (id, ic, label, key) => `<button class="${view === id ? "on" : ""}" data-fact="${id}" type="button" aria-pressed="${view === id}">${icon(ic, 15)} ${label}${key ? `<kbd>${key}</kbd>` : ""}</button>`;
  const html = `<span class="chip" style="background:${l?.color}">${l?.number ?? "?"}</span>
    <div class="fbMain"><b>${esc(m.name)}</b><small>${esc(m.city)} · ${kmh} km/h</small></div>
    <div class="fbLoad"><small>Aboard</small><b>${v.load.length}/${m.cap}</b><span class="meter${full > 0.9 ? " hot" : full > 0.7 ? " warm" : ""}"><i style="width:${Math.round(full * 100)}%"></i></span></div>
    ${next ? `<div class="fbNext"><small>${atStop ? "At the stop" : "Next stop"}</small><b>${esc(next.name)}</b></div>` : ""}
    <div class="fbView" role="group" aria-label="View">${seg("map", "map", "Map")}${seg("cab", "camera", "Cab", "C")}${seg("seat", "people", "Seat", "V")}</div>
    <button class="btn ghost iconBtn" data-fact="stop" type="button" title="Stop following (Esc)" aria-label="Stop following">${icon("close", 16)}</button>`;
  const bar = $("followBar");
  if (bar._html !== html) { bar.innerHTML = html; bar._html = html; }
  if (f.cab) {
    $("cabSpeed").textContent = kmh;
    $("cabNext").textContent = next ? next.name : "—";
    $("cabLine").textContent = l?.number ?? "";
    $("cabLine").style.background = l?.color ?? "#888";
    $("cabLoad").textContent = `${v.load.length}/${m.cap}`;
    $("cabStop").textContent = atStop ? "Doors open" : kmh < 2 ? "Waiting" : "";
    $("cabHud").classList.toggle("tunnel", f.deep > 0.5);
    $("cabHud").classList.toggle("night", (R.time.glow ?? 0) > 0.5);
  }
}
$("followBar").addEventListener("click", (e) => {
  const b = e.target.closest("[data-fact]");
  if (!b) return;
  const f = R.following, fact = b.dataset.fact;
  if (fact === "map") { if (f?.cab) toggleCab(f.mode); }
  else if (fact === "cab" || fact === "seat") { if (!(f?.cab && f.mode === fact)) toggleCab(fact); }
  else stopFollow();
});

// ---------------------------------------------------------------- problems: see what's wrong, fly to it
let problemsByLine = false;
let showProblems = false, lastProblems = 0, problems = null;
function toggleProblems(on = !showProblems) {
  showProblems = on;
  $("problemBtn").classList.toggle("on", on);
  $("problemBox").hidden = !on;
  refreshProblems(true);
  play("click");
}
function refreshProblems(force = false) {
  if (!st) return;
  const now = performance.now();
  if (!force && now - lastProblems < 1000) return;
  lastProblems = now;
  problems = G.problemReport(st);
  // the first time water splits a busy trip, suggest a ferry (once per city)
  if (!st.backdrop && !st.tips?.ferry && st.mode !== "challenge" && st.t > G.DAY) {
    const wet = problems.desire.find((d) => d.water);
    if (wet) {
      st.tips = { ...(st.tips ?? {}), ferry: true };
      toast("boat", `Water between ${DISTRICTS[wet.from].name} and ${DISTRICTS[wet.to].name}?`, "A ferry needs no bridge: put a pier on each shore (Transport ▸ Ferry), then link them with the Line tool.");
    }
  }
  tipsKit.check(problems); // the first time a deeper system could help, say where it is
  const serious = problems.list.filter((q) => q.sev >= 1.5).length;
  const badge = $("problemCount");
  badge.textContent = serious;
  badge.hidden = !serious;
  R.setOverlay(showProblems ? problems : null);
  if (!showProblems) return;
  const rowHtml = (q, k) => {
    const ico = icon({ station: "people", line: "tram", unserved: "home", breakdown: "alert", worn: "wrench", depot: "depot", junction: "route", desire: "line", works: "sign", strike: "people", snow: "snow" }[q.kind] ?? "alert", 18);
    const row = `<button class="probRow sev${q.sev >= 2 ? 2 : q.sev >= 1.2 ? 1 : 0}" data-k="${k}" type="button"><span class="pi">${ico}</span><span><b>${esc(q.text)}</b><small>${esc(q.fix)}</small></span></button>`;
    if (q.settle) return `<div class="probItem">${row}${q.buses ? `<button class="probBuy" data-buses="1" type="button" title="Replacement buses: only a quarter stay in">Buses · ${krShort(q.buses.cost)}</button>` : ""}<button class="probBuy" data-settle="1" type="button" title="Pay the crews: the strike ends now, and the council likes it">Settle · ${krShort(q.settle.cost)}</button></div>`;
    if (q.kind === "junction" && (q.beside != null || q.under)) return `<div class="probItem">${row}${q.beside != null ? `<button class="probBuy" data-movestop="${k}" type="button" title="Pick the stop up and put it a tile or two away from the junction">Move stop</button>` : `<button class="probBuy" data-signals="${k}" type="button" title="Go down to the tunnels with the Traffic tool to set the signals here">Signals</button>`}</div>`;
    const reliefBtn = q.relief ? `<button class="probBuy" data-relief="${k}" type="button" title="Draft a metro under this line: a tunnel along its route, platforms under its stops, a depot and two trains">Metro under it</button>` : "";
    if (q.relief && !q.swap) return `<div class="probItem">${row}<button class="probBuy" data-relief="${k}" type="button" title="Draft a metro under this line: a tunnel along its route, platforms under its stops, a depot and two trains">Metro under it</button></div>`;
    if (q.plough) return `<div class="probItem">${row}<button class="probBuy" data-plough="1" type="button" title="The ploughs clear tracks and streets until the storm is over">Ploughs · ${krShort(q.plough.cost)}</button></div>`;
    if (q.hurry) return `<div class="probItem">${row}<button class="probBuy" data-hurry="${k}" type="button" title="Pay the crew to finish within the hour">Hurry · ${krShort(q.hurry.cost)}</button></div>`;
    if (q.upgrade) return `<div class="probItem">${row}<button class="probBuy" data-upgrade="${k}" type="button" title="Make ${esc(G.stationById(st, q.upgrade.id)?.name ?? "it")} a ${esc(q.upgrade.name.toLowerCase())}: faster boarding, room for more">Upgrade · ${krShort(q.upgrade.cost)}</button></div>`;
    if (q.swap) {
      const m = MODEL[q.swap.type];
      return `<div class="probItem">${row}<button class="probBuy" data-swap="${k}" type="button" title="Swap ${q.swap.n} for ${esc(m?.name ?? q.swap.type)} on line ${G.lineById(st, q.swap.line)?.number ?? ""}; the old ones go back at half price">Swap ${q.swap.n} · ${krShort(q.swap.cost)}</button>${reliefBtn}</div>`;
    }
    if (!q.buy) return row;
    const m = MODEL[q.buy.type];
    return `<div class="probItem">${row}<button class="probBuy" data-buy="${k}" type="button" title="Buy ${q.buy.n} × ${esc(m?.name ?? q.buy.type)} for line ${G.lineById(st, q.buy.line)?.number ?? ""}">Buy ${q.buy.n} · ${krShort(q.buy.cost)}</button></div>`;
  };
  // the worst six, or everything sorted under the line it's about (with each line's own fixes)
  let items;
  if (problemsByLine) {
    const lineOf = (q) => q.line ?? q.buy?.line ?? q.swap?.line ?? (q.kind === "station" ? st.lines.find((l) => l.stations.includes(q.id))?.id : null) ?? (q.works != null ? st.lines.find((l) => { const w = st.works?.find((x) => x.id === q.works); return w && l.path?.some(([px, py, pl]) => !pl && w.tiles.includes(G.idx(px, py))); })?.id : null) ?? null;
    const groups = new Map();
    problems.list.forEach((q, k) => { const id = lineOf(q); if (!groups.has(id)) groups.set(id, []); groups.get(id).push([q, k]); });
    const order = [...groups.keys()].sort((a, b) => (a == null) - (b == null) || (G.lineById(st, a)?.number ?? 0) - (G.lineById(st, b)?.number ?? 0));
    items = order.map((id) => {
      const l = id != null ? G.lineById(st, id) : null;
      const head = l ? `<div class="probGroup"><span class="chip" style="background:${l.color}">${l.number}</span> ${esc(l.name ?? `${l.ferry ? "Ferry" : l.bus ? "Bus" : "Line"} ${l.number}`)}</div>` : `<div class="probGroup">${esc(tr("Elsewhere"))}</div>`;
      return head + groups.get(id).map(([q, k]) => rowHtml(q, k)).join("");
    }).join("");
  } else items = problems.list.slice(0, 6).map(rowHtml).join("");
  $("problemList").innerHTML = items || '<p class="probNone">All good! Nobody is stuck, full or forgotten. 🎉</p>';
}
$("problemMode").addEventListener("click", () => {
  problemsByLine = !problemsByLine;
  $("problemMode").classList.toggle("on", problemsByLine);
  $("problemMode").setAttribute("aria-pressed", String(problemsByLine));
  refreshProblems(true);
  play("click");
});
$("problemList").addEventListener("click", (e) => {
  const fix = e.target.closest(".probBuy");
  for (const [key, fn, label, ok] of [["settle", G.settleStrike, "settle the strike", "The crews are back at work."], ["buses", G.hireBuses, "replacement buses", "Replacement buses are on their way."], ["plough", G.sendPloughs, "ploughs", "The ploughs are out."]]) {
    if (fix?.dataset[key] == null) continue;
    checkpoint(label);
    const res = fn(st);
    if (res.ok) { play("buy"); flashHint(ok); } else { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
    refreshProblems(true);
    return;
  }
  const jq = fix?.dataset.movestop != null ? problems?.list[Number(fix.dataset.movestop)] : fix?.dataset.signals != null ? problems?.list[Number(fix.dataset.signals)] : null;
  if (jq?.kind === "junction") {
    R.flyTo(jq.x, jq.y, 12);
    if (fix.dataset.movestop != null && G.stationById(st, jq.beside)) { if (underground) setUnderground(false); startMove(jq.beside); }
    else { if (!underground) setUnderground(true); menuLock = true; setTool("traffic"); closeCat(); menuLock = false; } // the street tiles mean nothing down there
    if (innerWidth <= 700) toggleProblems(false); // on a phone the box would cover the place
    return;
  }
  const rq = fix?.dataset.relief != null ? problems?.list[Number(fix.dataset.relief)] : null;
  if (rq?.relief) { startReliefDraft(rq.line); return; }
  const hq = fix?.dataset.hurry != null ? problems?.list[Number(fix.dataset.hurry)] : null;
  if (hq?.hurry) {
    checkpoint("hurry roadworks");
    const res = G.hurryWorks(st, hq.hurry.id);
    if (res.ok) { play("buy"); flashHint("The crew speeds up: the street opens within the hour."); }
    else { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
    refreshProblems(true);
    return;
  }
  const uq = fix?.dataset.upgrade != null ? problems?.list[Number(fix.dataset.upgrade)] : null;
  if (uq?.upgrade) {
    checkpoint("station upgrade");
    const res = G.upgradeStation(st, uq.upgrade.id);
    if (res.ok) { play("goal"); R.rebuildStations(); R.popStation(G.groupOf(st, uq.upgrade.id)); flashHint(`${G.headOf(st, uq.upgrade.id)?.name} is now a ${res.level.name.toLowerCase()}.`); }
    else { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
    refreshProblems(true);
    return;
  }
  const sq = fix?.dataset.swap != null ? problems?.list[Number(fix.dataset.swap)] : null;
  if (sq?.swap) {
    checkpoint("swap vehicles");
    const res = G.swapVehicles(st, sq.swap.line, sq.swap.type);
    if (res.ok) { play("buy"); flashHint(`Swapped ${res.n} on line ${G.lineById(st, sq.swap.line)?.number ?? ""} for bigger ones.${res.reason ? " " + res.reason : ""}`); }
    else { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
    refreshProblems(true);
    return;
  }
  const fq = fix?.dataset.buy != null ? problems?.list[Number(fix.dataset.buy)] : null;
  if (fq?.buy) {
    // the one-click fix: buy the vehicles the problem asks for, as many as the bank allows
    checkpoint("buy vehicles");
    let n = 0, reason = null;
    for (let k = 0; k < fq.buy.n; k++) { const res = G.buyVehicle(st, fq.buy.line, fq.buy.type); if (res.ok) n++; else { reason = res.reason; break; } }
    if (n) { play("buy"); flashHint(`Bought ${n} for line ${G.lineById(st, fq.buy.line)?.number ?? ""}.${reason ? " " + reason : ""}`); }
    else { history.pop(); updateUndoButtons(); play("error"); flashHint(reason ?? "Couldn't buy that."); }
    refreshProblems(true);
    return;
  }
  const b = e.target.closest(".probRow");
  const q = b && problems?.list[Number(b.dataset.k)];
  if (!q) return;
  if (q.x != null) { R.flyTo(q.x, q.y, q.kind === "desire" ? 34 : 12); if (innerWidth <= 700) toggleProblems(false); } // a strike or a storm is everywhere
  if (q.kind === "station") { selected = q.id; setTab("info"); }
  if (q.kind === "line") setTab("lines");
});
$("problemClose").addEventListener("click", () => toggleProblems(false));

/** A metro under a full line: drawn on the map in the Underground view first, with its price and a
 * Build button in the hint bar; built in one go if you say so. */
let reliefDraft = null; // { lineId, plan, wasUnder }
function startReliefDraft(lineId, express = false) {
  const p = G.planRelief(st, lineId, { express });
  if (!p.ok) { play("error"); flashHint(p.reason); return; }
  if (reliefDraft) endReliefDraft(false);
  setTool("look");
  closeCat();
  const wasUnder = underground;
  if (!underground) setUnderground(true); // (before the draft: changing view puts a draft away)
  reliefDraft = { lineId, plan: p, wasUnder, express };
  R.setPreview(p.route, p.cost <= st.money, false, "#ff4fd8"); // bright, to stand out from the network
  const mid = p.route[Math.floor(p.route.length / 2)];
  R.flyTo(mid[0], mid[1], Math.max(14, Math.min(40, p.route.length * 0.9)));
  if (innerWidth <= 700) toggleProblems(false); // on a phone the box would cover it
  play("click");
  showHint();
}
function reliefHint(h) {
  const { plan: p, lineId } = reliefDraft;
  const l = G.lineById(st, lineId), m = MODEL[p.type];
  const short = p.cost > st.money;
  const parts = [`${tr("tunnel")} ${p.route.length} ${tr("tiles")} ${kr(p.parts.tunnel)}`, `${p.stops.length} ${tr("platforms under its stops")} ${kr(p.parts.stations)}`, p.parts.depot ? `${tr("underground depot")} ${kr(p.parts.depot)}` : "", `${G.RELIEF_TRAINS} × ${esc(m?.name ?? p.type)} ${kr(p.parts.trains)}`].filter(Boolean);
  h.innerHTML = `${esc(tr(reliefDraft.express ? "An express metro under line" : "A metro under line"))} ${l?.number ?? ""} · ${kr(p.cost)}${short ? ` · <span class="bad">${esc(tr("not enough money"))}</span>` : ""}<br><small>${parts.join(" · ")}</small><div class="hintBtns"><button type="button" data-hint="build" ${short ? "disabled" : ""}>${esc(tr("Build it"))}</button><button type="button" data-hint="express" aria-pressed="${!!reliefDraft.express}" title="${esc(tr("Express: both ends and every other stop between, faster for the long trips"))}">${esc(tr(reliefDraft.express ? "All stops" : "Express"))}</button><button type="button" data-hint="cancel">${esc(tr("Cancel"))}</button></div>`;
  h.querySelector('[data-hint="build"]').addEventListener("click", () => endReliefDraft(true));
  h.querySelector('[data-hint="express"]').addEventListener("click", () => {
    // the same draft, stopping everywhere or only at every other stop
    const express = !reliefDraft.express, p2 = G.planRelief(st, lineId, { express });
    if (!p2.ok) { play("error"); flashHint(p2.reason); return; }
    reliefDraft = { ...reliefDraft, plan: p2, express };
    R.setPreview(p2.route, p2.cost <= st.money, false, "#ff4fd8");
    play("click");
    showHint();
  });
  h.querySelector('[data-hint="cancel"]').addEventListener("click", () => endReliefDraft(false));
}
function endReliefDraft(build) {
  const d = reliefDraft;
  if (!d) return;
  reliefDraft = null;
  R.setPreview([], true);
  if (build) {
    checkpoint("metro under a line");
    const res = G.buildRelief(st, d.lineId, { express: d.express });
    if (!res.ok) { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); return; }
    play("goal"); R.rebuildTrack(); R.rebuildStations(); markBuildings(true); syncLabels(true); buildMinimapBase(); refreshProblems(true); renderPanel();
    setTab("lines"); openLinePage(res.line.id);
    flashHint(`Line ${res.line.number} runs under line ${d.plan.line}: ${kr(res.cost)}.`);
    return; // stay underground to see it
  }
  if (!d.wasUnder) setUnderground(false);
  showHint();
}

// ---------------------------------------------------------------- challenge and week progress
let lastHud = 0, lastModeHtml = "";
function syncModeBar(force = false) {
  const bar = $("modeBar");
  if (!st || (st.mode !== "challenge" && st.mode !== "week")) { bar.hidden = true; return; }
  const now = performance.now();
  if (!force && now - lastHud < 250) return;
  lastHud = now;
  let html;
  if (st.mode === "challenge") {
    const s = Modes.challengeStatus(st);
    const h = s.timeLeft / GAME_HOUR;
    html = `<span class="mbEmoji">${pic(s.challenge.emoji, 22)}</span><div class="mbMain"><b>${esc(s.challenge.title)}</b><div class="evBar"><i style="width:${s.progress * 100}%"></i><span>${esc(s.label)}</span></div></div>
      <span class="starRow">${[0, 1, 2].map((k) => `<span class="${k < s.stars ? "on" : ""}">★</span>`).join("")}</span><span class="mbTime">${h >= 1 ? Math.ceil(h) + " h" : Math.ceil(h * 60) + " min"} left</span>`;
    if (s.state !== "playing" && !st.over) finishChallenge(s);
  } else {
    const t = G.timeOf(st);
    const w = st.weekStart ?? {};
    const riders = st.delivered - (w.delivered ?? 0), lost = st.gaveUp - (w.gaveUp ?? 0);
    const happy = riders + lost ? riders / (riders + lost) : 1;
    const est = Modes.weekScore({ riders, happy, profit: st.money - (w.money ?? st.money) });
    html = `<span class="mbEmoji">${icon("calendar", 22)}</span><div class="mbMain"><b>City of the day · ${G.WEEKDAYS[t.weekday]}</b><div class="evBar"><i style="width:${Math.min(1, st.t / Modes.WEEK) * 100}%"></i><span>Day ${Math.min(7, t.day)} of 7</span></div></div><span class="mbScore">Score <b>${est.toLocaleString("sv-SE")}</b></span>`;
  }
  if (html !== lastModeHtml) { bar.innerHTML = html; lastModeHtml = html; }
  bar.hidden = false;
}
function finishChallenge(s) {
  st.over = true;
  setSpeed(0);
  const sc = scores();
  sc.challenges ??= {};
  const prev = sc.challenges[s.challenge.id] ?? 0;
  if (s.state === "won" && s.stars > prev) { sc.challenges[s.challenge.id] = s.stars; saveScores(sc); }
  telemetry.mile("challenge", `${s.challenge.id}:${s.state === "won" ? s.stars : 0}`);
  try { localStorage.removeItem(keyFor("challenge")); } catch {}
  const idx = Modes.CHALLENGES.findIndex((c) => c.id === s.challenge.id);
  const next = Modes.CHALLENGES[idx + 1];
  play(s.state === "won" ? "goal" : "grumpy");
  showCard(`<h2>${s.state === "won" ? "🎉 Challenge done!" : "😕 Not this time"}</h2>
    <div class="bigStars">${[0, 1, 2].map((k) => `<span class="${k < s.stars ? "on" : ""}">★</span>`).join("")}</div>
    <p class="center"><b>${esc(s.challenge.title)}</b>: ${esc(s.label)}${s.state === "won" && s.stars > prev && prev ? " · a new best!" : ""}</p>
    <ol class="starReq">${s.challenge.stars.map((t, k) => `<li class="${k < s.stars ? "got" : ""}">${"★".repeat(k + 1)} ${esc(t)}</li>`).join("")}</ol>`, [
    { label: "Try again", cls: s.stars < 3 ? "dark" : "ghost", do: () => startChallenge(s.challenge.id) },
    ...(next ? [{ label: `Next: ${next.title}`, cls: s.stars >= 1 ? "dark" : "ghost", do: () => startChallenge(next.id) }] : []),
    { label: "Menu", cls: "ghost", do: () => homeCard() },
  ], () => {});
}
function finishWeek(r) {
  st.over = true;
  setSpeed(0);
  const score = Modes.weekScore(r);
  const sc = scores();
  sc.daily ??= {};
  const prev = sc.daily[st.daily] ?? 0;
  if (score > prev) { sc.daily[st.daily] = score; saveScores(sc); }
  sc.weekBest = Math.max(sc.weekBest ?? 0, score);
  saveScores(sc);
  try { localStorage.removeItem(keyFor("week")); } catch {}
  play("goal");
  showCard(`<h2>The week is over</h2>
    <div class="scoreBig">${score.toLocaleString("sv-SE")}</div>
    <p class="center">${r.riders.toLocaleString("sv-SE")} riders × ${Math.round(r.happy * 100)}% happy${r.profit > 0 ? ` + ${kr(r.profit)} profit` : ""} · grade <b>${r.grade}</b></p>
    <p class="center muted">${score > prev ? (prev ? `A new best for today (was ${prev.toLocaleString("sv-SE")})!` : "Your first score for today's city.") : `Your best today: ${prev.toLocaleString("sv-SE")}`} · All-time best: ${(sc.weekBest ?? score).toLocaleString("sv-SE")}</p>`, [
    { label: "Play it again", cls: "dark", do: () => { startGame(Modes.startMode("week", { key: st.daily }), true); setTimeout(weekIntroCard, 50); } },
    { label: "Menu", cls: "ghost", do: () => homeCard() },
  ], () => {});
}

// ---------------------------------------------------------------- floating labels
const labelEls = new Map();
/** " (−12 homes, −4 jobs)" for a plan that knocks buildings down. */
function lostText(p) {
  const bits = [p.homes ? `−${p.homes} homes` : "", p.jobs ? `−${p.jobs} jobs` : ""].filter(Boolean);
  return bits.length ? ` (${bits.join(", ")})` : "";
}
function syncLabels(force = false) {
  const box = $("labels");
  if (force) {
    for (const [id, el] of labelEls) {
      const s = st && G.stationById(st, id);
      if (!s || !G.isHead(s)) { el.remove(); labelEls.delete(id); }
    }
  }
  if (!st) return;
  const editLine = editing ? G.lineById(st, editing) : null;
  for (const s of st.stations) {
    if (!G.isHead(s)) continue;
    let el = labelEls.get(s.id);
    if (!el) {
      el = document.createElement("div");
      el.className = "st-label";
      box.appendChild(el);
      labelEls.set(s.id, el);
    }
    const platforms = G.platformsOf(st, s.id);
    const cx = platforms.reduce((a, p) => a + p.x, 0) / platforms.length, cy = platforms.reduce((a, p) => a + p.y, 0) / platforms.length;
    const p = R.project(cx, cy, 1.0);
    if (!p.visible) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    const inEdit = !!editLine?.stations.some((id) => G.groupOf(st, id) === s.id);
    el.classList.toggle("sel", s.id === selected || inEdit);
    el.classList.toggle("tier1", (s.tier ?? 0) === 1);
    el.classList.toggle("tier2", (s.tier ?? 0) === 2);
    const n = s.waiting.length, cap = G.stationLevel(s).cap;
    const html = `${s.under ? '<span class="t">T</span>' : ""}${esc(s.name)}${platforms.length > 1 ? `<span class="p">${platforms.length} pl</span>` : ""}<span class="w${n >= cap ? " hot full" : n > cap * 0.55 ? " hot" : ""}">${n}</span>`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }
}

// speech bubbles and coins stay pinned to their station in the world: placed again every frame,
// so they move with the map when you pan, zoom or turn instead of hanging still on the screen
const floaters = new Set();
/** A bubble or coin over a station, or (with at = [x, y]) over any tile. */
function floatAt(stationId, cls, text, at = null) {
  const s = at ? { x: at[0], y: at[1] } : G.headOf(st, stationId);
  if (!s) return;
  const p = R.project(s.x, s.y, 1.25);
  if (!p.visible) return;
  const el = document.createElement("div");
  el.className = cls;
  el.textContent = text;
  el.style.left = p.x + "px";
  el.style.top = p.y + "px";
  $("labels").appendChild(el);
  const f = { el, x: s.x, y: s.y };
  floaters.add(f);
  setTimeout(() => { el.remove(); floaters.delete(f); }, cls.startsWith("coin") ? 1500 : 2700);
}
// what you spend while building rises off the spot, the way fares do
let lastSpent = null, lastBuildAt = null;
function spendFloat() {
  if (!st) return;
  const spent = st.spent ?? 0;
  if (lastSpent == null || spent < lastSpent) { lastSpent = spent; return; }
  const d = spent - lastSpent;
  lastSpent = spent;
  if (d < 1 || !lastBuildAt || performance.now() - lastBuildAt.t > 1500) return;
  floatAt(null, "coin spend", `−${kr(d)}`, [lastBuildAt.x, lastBuildAt.y]);
}
function syncFloaters() {
  for (const f of floaters) {
    const p = R.project(f.x, f.y, 1.25);
    f.el.style.display = p.visible ? "" : "none";
    if (!p.visible) continue;
    f.el.style.left = p.x + "px";
    f.el.style.top = p.y + "px";
  }
}

// ---------------------------------------------------------------- HUD
let lastMoney = null, shownSeason = null;
// the bank and riders count up and down to their new values, rather than jumping
let moneyShown = null, ridersShown = null, lastHudFrame = 0;
const ease = (shown, to, k) => (shown == null || Math.abs(to - shown) < 1 ? to : shown + (to - shown) * k);
function updateHud(force = false) {
  if (!st) return;
  const now = performance.now(), k = force ? 1 : Math.min(1, ((now - lastHudFrame) / 1000) * 9);
  lastHudFrame = now;
  moneyShown = force ? st.money : ease(moneyShown, st.money, k);
  ridersShown = force ? st.delivered : ease(ridersShown, st.delivered, k);
  const m = Math.round(moneyShown);
  if (st.creative) {
    // creative mode: money without end
    if (force || lastMoney !== "creative") { $("money").textContent = "∞"; $("moneyStat").title = tr("Creative mode: money without end."); $("moneyStat").classList.remove("debt"); $("trend").textContent = tr("creative"); $("trend").className = "up"; lastMoney = "creative"; }
  } else if (force || m !== lastMoney) {
    $("money").textContent = krShort(m);
    $("moneyStat").title = `Bank balance: ${kr(st.money)}. Below it, the change over the last game hour.`;
    $("moneyStat").classList.toggle("debt", m < 0);
    if (lastMoney !== null && m > lastMoney + 50) {
      $("moneyStat").classList.remove("bump");
      void $("moneyStat").offsetWidth;
      $("moneyStat").classList.add("bump");
    }
    lastMoney = m;
  }
  // trend: change over the last game hour
  if (markAfford() && BUILD_TOOLS.has(tool) && !drag && !moveFrom) showHint(); // (the hint says how far the bank goes)
  if (!st.creative) {
  moneyTrail.push([st.t, st.money]);
  while (moneyTrail.length > 2 && moneyTrail[0][0] < st.t - GAME_HOUR) moneyTrail.shift();
  const delta = moneyTrail.length > 1 ? st.money - moneyTrail[0][1] : 0;
  const trendEl = $("trend");
  trendEl.textContent = moneyTrail.length > 1 ? (Math.abs(delta) >= 1e5 ? `${delta >= 0 ? "+" : ""}${krShort(delta)}/h` : `${signedKr(delta)}/h`) : "";
  trendEl.className = delta >= 0 ? "up" : "down";
  }

  const c = G.clock(st);
  const mon = G.MONTHS[G.monthOf(st)].slice(0, 3);
  $("dayLabel").textContent = st.mode === "career" ? `${G.WEEKDAYS[c.weekday].slice(0, 3)} · ${mon} ${G.yearOf(st)}` : `${G.WEEKDAYS[c.weekday].slice(0, 3)} · ${mon} · day ${c.day}`;
  const se = G.seasonOf(st);
  if (se !== shownSeason) { shownSeason = se; R.setSeason(se); }
  $("clock").textContent = `${String(c.hh).padStart(2, "0")}:${String(c.mm).padStart(2, "0")}`;
  const ph = G.phaseOf(c.hour, c.weekend);
  const phase = $("phase");
  phase.textContent = ph.label;
  phase.className = "phase" + (ph.rush ? " rush" : c.hour < 5 || c.hour >= 22 ? " night" : "");
  const rs = Math.round(ridersShown).toLocaleString("sv-SE");
  if ($("riders").textContent !== rs) $("riders").textContent = rs;
  const r = G.rating(st);
  const face = r >= 0.75 ? "smile" : r >= 0.5 ? "meh" : "frown";
  if ($("moodIcon")._f !== face) { $("moodIcon").innerHTML = icon(face, 20); $("moodIcon")._f = face; $("moodStat").dataset.mood = face; }
  $("mood").textContent = `${Math.round(r * 100)}%`;
  updateSky(c.hour);
  if (Math.floor(c.hour * 4) !== lastCurve) { lastCurve = Math.floor(c.hour * 4); drawDemandCurve(c); }
}

/** The little sky tile: gradient by time of day, sun or moon travelling across. */
function updateSky(hour) {
  const t = R.time;
  const sky = $("sky");
  const day = t.day ?? 1, night = t.night ?? 0;
  const top = night > 0.5 ? "#0e1a38" : day > 0.6 ? "#7fc2ef" : "#f2a27a";
  const bottom = night > 0.5 ? "#2a3d6b" : day > 0.6 ? "#dff2ff" : "#ffd9a8";
  sky.style.background = `linear-gradient(${top}, ${bottom})`;
  const isDay = hour >= 6 && hour <= 20;
  const f = isDay ? (hour - 6) / 14 : ((hour + 4) % 24) / 10;
  sky.style.setProperty("--sx", `${10 + f * 80}%`);
  sky.style.setProperty("--sy", `${78 - Math.sin(f * Math.PI) * 55}%`);
  sky.style.setProperty("--body", isDay ? "#ffd23f" : "#e9eefc");
  document.body.classList.toggle("night", night > 0.5);
}

/** Today's expected passengers through the day, with a marker at now. */
function drawDemandCurve(c) {
  const pts = [];
  let max = 0;
  const vals = [];
  for (let i = 0; i <= 48; i++) { const v = G.demandAt(i / 2, c.weekend).total; vals.push(v); max = Math.max(max, v); }
  vals.forEach((v, i) => pts.push(`${(i / 48) * 120},${32 - (v / max) * 28}`));
  const nx = (c.hour / 24) * 120;
  const now = G.demandAt(c.hour, c.weekend).total;
  $("demandCurve").innerHTML = `
    <defs><linearGradient id="dg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d2a447" stop-opacity="0.45"/><stop offset="1" stop-color="#d2a447" stop-opacity="0.02"/></linearGradient></defs>
    <polygon points="0,33 ${pts.join(" ")} 120,33" fill="url(#dg)"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="#e3bd62" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    <line x1="${nx}" y1="0" x2="${nx}" y2="34" stroke="#f4eddc" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    <circle cx="${nx}" cy="${32 - (now / max) * 28}" r="2.6" fill="#f4eddc"/>`;
}

function news(text) {
  const el = $("news");
  el.textContent = text;
  el.classList.remove("fresh");
  void el.offsetWidth;
  el.classList.add("fresh");
  lastNews = performance.now();
}

// ---------------------------------------------------------------- the chronicle: your city's newspaper archive
/** Keep a headline in the city's chronicle, dated in game time. */
function chron(glyph, text) {
  if (!st || st.backdrop) return;
  const c = G.timeOf(st);
  const date = st.mode === "career" ? `${G.MONTHS[G.monthOf(st)]} ${G.yearOf(st)}` : `Day ${c.day}`;
  st.chronicle = [...(st.chronicle ?? []), { t: st.t, date, icon: glyph, text }].slice(-300);
}
function chronicleCard(back = () => {}) {
  const list = [...(st.chronicle ?? [])].reverse();
  const paper = G.CITY.paper ?? `${G.CITY.name}s Kuriren`;
  const rows = list.length ? list.map((e) => `<div class="chronRow"><span class="cIcon" aria-hidden="true">${pic(e.icon, 18)}</span><div><small>${esc(e.date)}</small><p>${esc(e.text)}</p></div></div>`).join("") : `<p class="muted">Nothing in the archive yet. Build your first line and make the news!</p>`;
  showCard(`<div class="chronHead"><h2>${esc(paper)}</h2><span>The archive · ${list.length} headline${list.length === 1 ? "" : "s"}</span></div><div class="chronList">${rows}</div>`, [{ label: "Close", cls: "dark", do: back }], back);
}

// the finale and the city portrait: see finale.js
const { finaleCard, cityPortrait, longGoalsHtml, toast, markBuildings, drainEvents } = createFinale({
  get $() { return $; }, get R() { return R; }, get SAY_ANGRY() { return SAY_ANGRY; },
  get SAY_HAPPY() { return SAY_HAPPY; }, get buildMinimapBase() { return buildMinimapBase; },
  get buildingsDirty() { return buildingsDirty; }, set buildingsDirty(v) { buildingsDirty = v; },
  get chron() { return chron; }, get chronicleCard() { return chronicleCard; }, get esc() { return esc; },
  get finishWeek() { return finishWeek; }, get flashHint() { return flashHint; }, get showUnderground() { return showUnderground; },
  get floatAt() { return floatAt; }, get historyCard() { return historyCard; }, get kr() { return kr; },
  get lastBuildingRebuild() { return lastBuildingRebuild; }, set lastBuildingRebuild(v) { lastBuildingRebuild = v; },
  get news() { return news; }, get nextStopOf() { return nextStopOf; }, get parkName() { return parkName; },
  get pendingPops() { return pendingPops; }, get renderPanel() { return renderPanel; },
  get setEraLook() { return setEraLook; }, get settings() { return settings; },
  get showCard() { return showCard; }, get st() { return st; }, get syncLabels() { return syncLabels; },
  get tab() { return tab; }, get weekCard() { return weekCard; }, get whenOf() { return whenOf; },
  get winCard() { return winCard; }
});
// minimap: see minimap.js
const { buildMinimapBase, drawMinimap } = createMinimap({
  get $() { return $; }, get R() { return R; }, get st() { return st; }
});
// cards: see cards.js
const cardsKit = createCards({
  get $() { return $; }, get ACHIEVEMENTS() { return ACHIEVEMENTS; }, get SAVE_KEY() { return SAVE_KEY; },
  get TUT_KEY() { return TUT_KEY; }, get achieved() { return achieved; }, get pausedHint() { return pausedHint; },
  get achievementsCard() { return achievementsCard; }, get esc() { return esc; },
  get flashHint() { return flashHint; }, get importCity() { return importCity; }, get kr() { return kr; },
  get loadSave() { return loadSave; }, get peekSlot() { return peekSlot; }, get scores() { return scores; },
  get setSlot() { return setSlot; }, get setSpeed() { return setSpeed; }, get setTool() { return setTool; },
  get slot() { return slot; }, get slotKey() { return slotKey; }, get freeSlot() { return freeSlot; }, get setFreeSlot() { return setFreeSlot; }, get slotKeyFor() { return slotKeyFor; }, get slotMeta() { return slotMeta; }, get st() { return st; },
  get startGame() { return startGame; }, get startTutorial() { return startTutorial; },
  get whatsNew() { return whatsNew; }
});
const { showCard, HOW, helpCard, homeCard, welcomeCard, startChallenge, weekIntroCard, introCard } = cardsKit;
// ---------------------------------------------------------------- settings
const SETTINGS_KEY = "lilla.settings";
const DEFAULT_SETTINGS = { shadows: true, scale: 1, labels: true, lineTags: true, tuckPanel: true, ui: "auto", streetLife: 1, trafficSound: 1, citySound: 1, announce: true, lang: "en", palette: "classic", nature: 1, wires: true, stats: true };
let settings = { ...DEFAULT_SETTINGS };
try { settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {}) }; } catch {}
// the interface size was Normal for everyone before it could fit the screen: Normal becomes Auto once
if (settings.ui === 1 && !settings.uiAuto) { settings.ui = "auto"; settings.uiAuto = true; }
/** The interface's zoom: what you picked, or on Auto what fits the screen (bigger on wide ones). */
const uiZoom = () => (settings.ui === "auto" ? (innerWidth >= 3200 ? 1.5 : innerWidth >= 2200 ? 1.2 : 1) : Number(settings.ui) || 1);
window.addEventListener("resize", () => { const z = uiZoom(); if (String(z) !== document.body.dataset.ui) applyZoom(); });
function applyZoom() {
  const z = uiZoom();
  document.documentElement.style.setProperty("--ui", z);
  document.documentElement.style.setProperty("--uiz", z);
  document.body.dataset.ui = String(z);
}
function applySettings() {
  R.setGraphics({ shadows: settings.shadows, scale: settings.scale });
  R.setStreetLife(settings.streetLife);
  R.setNature(settings.nature ?? 1);
  R.setWires(settings.wires ?? true);
  setTrafficVolume(settings.trafficSound);
  setAnnouncements(settings.announce);
  setCityVolume(settings.citySound ?? 1);
  G.setLinePalette(settings.palette);
  setLang(settings.lang);
  if (st && !$("hint").hidden) showHint();
  document.body.classList.toggle("noLabels", !settings.labels);
  document.documentElement.style.setProperty("--hint", settings.hintSize ?? 1);
  document.body.classList.toggle("calm", !!settings.calm);
  applyZoom();
}
function settingsCard() {
  const row = (label, help, control) => `<label class="setRow"><span><b>${label}</b><small>${help}</small></span>${control}</label>`;
  const sel = (key, opts) => `<select data-set="${key}">${opts.map(([v, t]) => `<option value="${v}"${String(settings[key]) === String(v) ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  const chk = (key) => `<span class="switch"><input type="checkbox" role="switch" data-set="${key}"${settings[key] ? " checked" : ""}><i aria-hidden="true"></i></span>`;
  const group = (title, rows) => `<section class="setGroup"><h4>${title}</h4>${rows.join("")}</section>`;
  showCard(`<h2>Settings</h2><div class="settings">
    ${group("Picture", [
      row("Shadows", "Soft sun shadows. Turn off on slower computers.", chk("shadows")),
      row("Sharpness", "Lower is faster.", sel("scale", [[1, "Sharp"], [0.75, "Balanced"], [0.5, "Fast"]])),
      row("Street life", "Cars, wagons, cyclists and people out walking. Fewer is faster.", sel("streetLife", [[1, "Full"], [0.5, "Light"], [0, "Off"]])),
      row("Nature", "Grass, flowers, falling leaves, fireflies and morning mist. Less is faster.", sel("nature", [[1, "Full"], [0.5, "Light"], [0, "Off"]])),
      row("Overhead wires", "The wires and poles over street track and railway.", chk("wires")),
      row("Station signs", "Names and waiting counts over the map.", chk("labels")),
      row("Line numbers", "Each line's number along its route, in its colour.", chk("lineTags")),
      row("Map first while building", "The panel folds down to its tabs while you build, and opens again when you're done. I shows or hides it any time.", chk("tuckPanel")),
      row("Interface size", "Bigger or smaller buttons and text.", sel("ui", [["auto", "Auto (fits the screen)"], [0.9, "Small"], [1, "Normal"], [1.12, "Large"], [1.3, "Larger"], [1.6, "Huge"]])),
      row("Hint text", "The tips at the bottom of the screen and over buttons.", sel("hintSize", [[1, "Normal"], [1.2, "Large"], [1.45, "Larger"]])),
      row("Calmer motion", "Fewer bounces and wobbles in the interface.", chk("calm")),
      row("Performance readout", "Frames a second and what's drawn, in a corner (also F3). Handy to report how the game runs on your computer.", chk("perf")),
    ])}
    ${group("Sound", [
      row("Traffic", "The engine rumble (or hooves) of busy streets.", sel("trafficSound", [[1, "Normal"], [0.4, "Quiet"], [0, "Off"]])),
      row("City", "Motors, doors, building sites, gulls by the water, birds in the parks.", sel("citySound", [[1, "Normal"], [0.4, "Quiet"], [0, "Off"]])),
      row("Station announcements", "In the cab: a chime and the next stop, spoken.", chk("announce")),
    ])}
    <p class="setNote">Music and the main volume are on the speaker button in the top bar.</p>
    ${group("Keys", [uiKit.keysHtml(settings.keys ?? {})])}
    ${group("Game", [
      row("Line colours", "Colour-blind safe colours keep lines apart for everyone. Recolours this city's lines too.", `<select data-set="palette"><option value="classic"${settings.palette !== "safe" ? " selected" : ""}>Classic</option><option value="safe"${settings.palette === "safe" ? " selected" : ""}>Colour-blind safe</option></select>`),
      row("Language", "English, or Svenska.", `<select data-set="lang"><option value="en"${settings.lang !== "sv" ? " selected" : ""}>English</option><option value="sv"${settings.lang === "sv" ? " selected" : ""}>Svenska</option></select>`),
      row("Anonymous play stats", "Minutes played, the city and how far you get, so the game can get better. No cookies, nothing kept on your device, nothing that says who you are.", telemetry.refused ? `<small>Off: your browser asks not to be tracked</small>` : chk("stats")),
    ])}
  </div>`, [{ label: "Done", cls: "dark", do: () => {} }], () => {});
  uiKit.wireKeys($("card"), { ...(settings.keys ?? {}) }, (bound) => {
    settings.keys = { ...bound };
    remap = keyRemap(settings.keys);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
    play("click");
  });
  $("card").querySelectorAll("[data-set]").forEach((el) => el.addEventListener("change", () => {
    const k = el.dataset.set;
    const was = settings.lang;
    settings[k] = el.type === "checkbox" ? el.checked : k === "lang" || k === "palette" || (k === "ui" && el.value === "auto") ? el.value : Number(el.value);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
    if (k === "lang" && was === "sv" && settings.lang !== "sv") { save(); location.reload(); return; } // back to English: start fresh
    applySettings();
    if (k === "palette" && st && !st.backdrop) { G.recolourLines(st); R.rebuildStations(); R.rebuildTrack(); syncLabels(true); renderPanel(); }
    play("click");
  }));
}

function menuCard() {
  const c = G.clock(st);
  const stat = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
  showCard(`<h2>Paused</h2><p class="muted">${G.WEEKDAYS[c.weekday]}, day ${c.day}. Your city saves by itself.</p>
    <div class="pauseStats">${stat("Bank", kr(st.money))}${stat("Riders", st.delivered.toLocaleString("sv-SE"))}${stat("Lines", st.lines.length)}${stat("Vehicles", st.vehicles.length)}</div>`, [
    { label: "Back to the city", cls: "dark wide", do: () => {} },
    { label: "Controls", cls: "ghost", icon: "help", group: "Play", do: () => helpCard() },
    { label: "Settings", cls: "ghost", icon: "wrench", group: "Play", do: () => settingsCard() },
    { label: "Photo mode", cls: "ghost", icon: "camera", group: "Play", do: () => photoMode(true) },
    { label: "Find…", cls: "ghost", icon: "search", group: "Play", do: () => setTimeout(() => uiKit.openSearch(), 50) },
    ...(st.mode === "career" ? [{ label: "Tutorial", cls: "ghost", icon: "flag", group: "Play", do: () => startTutorial() }] : []),
    { label: "Chronicle", cls: "ghost", icon: "newspaper", group: "Your city", do: () => chronicleCard() },
    { label: "Achievements", cls: "ghost", icon: "trophy", group: "Your city", do: () => achievementsCard() },
    ...(st.history?.finale ? [{ label: "Portrait", cls: "ghost", icon: "city", group: "Your city", do: () => cityPortrait() }] : []),
    { label: "Share a link", cls: "ghost", icon: "route", group: "Keep and share", do: () => shareCity() },
    { label: "Save a file", cls: "ghost", icon: "save", group: "Keep and share", do: () => exportCity() },
    { label: "Main menu", cls: "ghost", icon: "home", group: "Keep and share", do: () => { save(); homeCard(); } },
  ], () => {});
}

function confirmNew() {
  showCard(`<h2>Start over?</h2><p>This city, its track and its grumpy passengers will be gone for good.</p>`, [
    { label: "Keep my city", cls: "dark", do: () => {} },
    { label: "Yes, new city", cls: "danger", do: () => { try { localStorage.removeItem(SAVE_KEY); } catch {} startGame(G.newGame(Math.floor(Math.random() * 1e6)), true); setTimeout(introCard, 50); } },
  ], () => {});
}

/** Sunday night: how the week went, what the council says, and what to fix next. */
function weekCard(r) {
  if (!$("overlay").hidden) { setTimeout(() => weekCard(r), 1500); return; } // wait for any open card
  play(r.grade <= "B" ? "goal" : "ding");
  const stat = (label, value, cls = "") => `<div class="wk${cls ? " " + cls : ""}"><small>${label}</small><b>${value}</b></div>`;
  // money in and out, one line each, then the week's total under a rule
  // whatever else moved the bank (rewards, event bonuses, refunds), so the lines add up to the total
  const other = Math.round(r.profit - (r.fares + (r.grant ?? 0) - r.running - (r.built ?? 0) - (r.upkeep ?? 0)));
  const entry = (label, n, sign) => `<dt>${label}</dt><dd class="${n ? (sign > 0 ? "in" : "out") : "none"}">${n ? `${sign > 0 ? "+" : "−"}${kr(n)}` : "–"}</dd>`;
  const verdicts = r.verdict.map((v) => `<div class="verdict ${v.kind}">${icon(v.kind === "closed" || v.kind === "sold" ? "bank" : v.kind === "warning" ? "alert" : "coin", 18)} <span>${esc(v.text)}</span></div>`).join("");
  const history = (st.weeks ?? []).map((w) => `<span class="g${w.grade}" title="Week ${w.week}: ${Math.round(w.happy * 100)}% happy">${w.grade}</span>`).join("");
  showCard(`<div class="weekHead"><h2>Week ${r.week} report</h2><span class="gradeBig g${r.grade}">${r.grade}</span></div>
    <p class="muted">${r.grade === "A" ? `${G.CITY.name} loves its trams. Lagom perfect.` : r.grade === "B" ? "A good week. A few grumbles at the platforms." : r.grade === "C" ? "It worked, mostly. People noticed the waits." : r.grade === "D" ? "Long queues and short tempers." : "A rough week. The council is not amused."}</p>
    <div class="wkCols">
      <section><h4>Passengers</h4>
        <div class="wkGrid">
          ${stat("Riders", r.riders.toLocaleString("sv-SE"))}
          ${stat("Happy", Math.round(r.happy * 100) + "%", r.happy >= 0.78 ? "up" : r.happy < G.BAD_WEEK ? "down" : "")}
          ${stat("Gave up", r.lost.toLocaleString("sv-SE"), r.lost ? "down" : "")}
          ${r.carFree != null ? stat("Without a car", Math.round(r.carFree * 100) + "%", r.carFreeWas != null ? (r.carFree > r.carFreeWas + 0.005 ? "up" : r.carFree < r.carFreeWas - 0.005 ? "down" : "") : "") : stat("Breakdowns", String(r.breakdowns ?? 0), r.breakdowns ? "down" : "")}
        </div>
        <div class="wkLines">
          ${r.best ? `<div>${icon("star", 16)} Best line <span class="chip" style="background:${r.best.color}">${r.best.number}</span> ${r.best.trips.toLocaleString("sv-SE")} trips</div>` : ""}
          ${r.worst ? `<div>${icon("frown", 16)} Most give-ups at <b>${esc(r.worst.name)}</b> (${r.worst.lost})</div>` : ""}
          ${r.carFree != null && r.breakdowns ? `<div>${icon("wrench", 16)} ${r.breakdowns} ${r.breakdowns === 1 ? "breakdown" : "breakdowns"}</div>` : ""}
        </div>
      </section>
      <section><h4>Money</h4>
        <dl class="ledger">
          ${entry("Fares", r.fares, 1)}
          ${entry("Council grant", r.grant, 1)}
          ${entry("Running costs", r.running, -1)}
          ${entry("Built", r.built, -1)}
          ${entry("Upkeep", r.upkeep, -1)}
          ${other ? entry(other > 0 ? "Rewards and refunds" : "Other costs", Math.abs(other), other > 0 ? 1 : -1) : ""}
          <dt class="total">This week</dt><dd class="total ${r.profit >= 0 ? "up" : "down"}">${signedKr(r.profit)} kr</dd>
        </dl>
      </section>
    </div>
    ${verdicts}
    ${r.tip ? `<div class="tip-note">Next week: <b>${esc(r.tip.text)}</b>. ${esc(r.tip.fix)}.</div>` : ""}
    ${(st.weeks?.length ?? 0) > 1 ? `<div class="wkHistory"><small>Your weeks</small>${history}</div>` : ""}`, [
    ...(r.tip ? [{ label: "Show me", do: () => { R.flyTo(r.tip.x, r.tip.y, 14); toggleProblems(true); } }] : []),
    { label: "Next week ▸", cls: "dark", do: () => {} },
  ], () => {});
}

function winCard() {
  play("goal");
  const tile = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
  showCard(`<h2 class="withIcon">${icon("trophy", 24)} Spårvägskung!</h2><p>You turned a quiet archipelago into a ding-dinging transit empire.</p>
    <div class="statTiles four">${tile("Riders", st.delivered.toLocaleString("sv-SE"))}${tile("Lines", st.lines.length)}${tile("Vehicles", st.vehicles.length)}${tile("Weeks", st.weeks?.length ?? 0)}</div>
    <p class="muted">The city has commissioned a statue of you. It is, unfortunately, of a seagull.</p>`, [
    { label: "Keep playing", cls: "dark", do: () => {} },
  ], () => {});
}

// vehicle shop: see shop.js
const { shopCard, closeShop } = createShop({
  get $() { return $; }, get GAME_HOUR() { return GAME_HOUR; }, get checkpoint() { return checkpoint; },
  get esc() { return esc; }, get flashHint() { return flashHint; }, get history() { return history; },
  get kr() { return kr; }, get renderPanel() { return renderPanel; }, get st() { return st; },
  get updateHud() { return updateHud; }, get updateUndoButtons() { return updateUndoButtons; }, get rebuildStations() { return R.rebuildStations; }
});
// air routes and their aircraft: see airlines.js
const netMap = createNetMap({ get st() { return st; }, esc: (s) => esc(s), get showCard() { return showCard; }, get flashHint() { return flashHint; }, $: (id) => $(id) });
const { routesCard: airRoutesCard, aircraftCard, trainCard } = createAirlines({
  get $() { return $; }, get checkpoint() { return checkpoint; }, get esc() { return esc; }, get flashHint() { return flashHint; },
  get history() { return history; }, get kr() { return kr; }, get news() { return news; }, get renderPanel() { return renderPanel; },
  get showCard() { return showCard; }, get st() { return st; }, get updateUndoButtons() { return updateUndoButtons; }
});
// ---------------------------------------------------------------- the tutorial coach
const TUT_KEY = "lilla.tutorialDone";
let tutShown = -1;
function startTutorial() {
  st.tutorial = 0;
  tutShown = -1;
  showTutorial();
}
function endTutorial(done = true) {
  st.tutorial = null;
  tutShown = -1;
  $("coach").hidden = true;
  document.querySelectorAll(".tutHi").forEach((el) => el.classList.remove("tutHi"));
  R.setGuide(null);
  if (done) try { localStorage.setItem(TUT_KEY, "1"); } catch {}
}
function showTutorial() {
  if (st?.tutorial == null) { $("coach").hidden = true; return; }
  const k = st.tutorial, step = TUTORIAL[k];
  if (!step) { endTutorial(); return; }
  if (tutShown === k) return;
  tutShown = k;
  const val = (v) => (typeof v === "function" ? v(st) : v);
  const sv = getLang() === "sv" ? TUTORIAL_SV[k] : null;
  $("coach").innerHTML = `<div class="coachHead"><span class="coachStep">${k + 1} / ${TUTORIAL.length}</span><b>${sv ? sv[0].replace("{city}", G.CITY.name) : val(step.title)}</b><button class="knob small" data-coach="skip" type="button" aria-label="Skip the tutorial" title="Skip the tutorial">${icon("close", 14)}</button></div>
    <p>${sv ? sv[1] : val(step.text)}</p>
    ${step.next ? `<div class="row"><button class="btn ${step.last ? "dark" : ""}" data-coach="next" type="button">${step.last ? "Let's play!" : "Next ▸"}</button></div>` : `<div class="coachWait">${icon("clock", 14)} Waiting for you to do it…</div>`}`;
  $("coach").hidden = false;
  document.querySelectorAll(".tutHi").forEach((el) => el.classList.remove("tutHi"));
  if (step.target) { document.querySelectorAll(step.target).forEach((el) => el.classList.add("tutHi")); revealTutTarget(); }
  R.setGuide(step.guide ? step.guide(st) : null);
  // a step that lights tiles on the map closes the problems list, so the tiles can be seen
  if (step.guide && showProblems) toggleProblems(false);
  const flyTo = step.fly && val(step.fly);
  if (flyTo) R.flyTo(...flyTo);
  if (step.tab && tab !== step.tab) setTab(step.tab);
  play("ding");
}
function tickTutorial() {
  if (st?.tutorial == null || $("overlay").hidden === false) return;
  const step = TUTORIAL[st.tutorial];
  if (!step) { endTutorial(); return; }
  // targets inside the panel get re-rendered: keep them lit
  if (step.target) { document.querySelectorAll(step.target).forEach((el) => el.classList.add("tutHi")); revealTutTarget(); }
  if (step.guide && tutShown === st.tutorial && st.tutorial === 8) R.setGuide(step.guide(st)); // the siding moves with the line
  if (step.done && step.done({ st, G, tool, tab, problems: showProblems })) { st.tutorial++; showTutorial(); }
}
$("coach").addEventListener("click", (e) => {
  const b = e.target.closest("[data-coach]");
  if (!b) return;
  play("click");
  if (b.dataset.coach === "skip") { telemetry.mile("tutorial", `skipped-at-${st.tutorial}`); endTutorial(true); flashHint("Tutorial skipped. You can replay it from the menu (Esc)."); return; }
  if (TUTORIAL[st.tutorial]?.last) { telemetry.mile("tutorial", "done"); endTutorial(true); toast("star", "Tutorial done", "The city is yours. Lycka till!"); return; }
  st.tutorial++;
  showTutorial();
});

function pickNews() {
  const pool = [...NEWS.filter((n) => !/Slussen|Djurgården|Södermalm|Lidingö|Bromma|Kista/.test(n) || G.CITY.id === "stockholm"), ...(G.CITY.news ?? [])];
  return pool[Math.floor(Math.random() * pool.length)];
}

// ---------------------------------------------------------------- music: which loop fits this moment
function pickMusic(t) {
  const card = !$("overlay").hidden ? $("card") : null;
  if (card?.classList.contains("home") || (card && st?.backdrop)) return setMusicScene("menu");
  if (card?.classList.contains("wide") && card.querySelector(".shopGrid")) return setMusicScene("shop");
  if (st.mode === "challenge" && !st.over) {
    const s = Modes.challengeStatus(st);
    if (s && s.timeLeft < 2.5 * GAME_HOUR) return setMusicScene("finale");
  }
  const live = (st.happenings ?? []).filter((e) => e.started && !e.done && st.t < e.end);
  if (live.some((e) => G.weatherOf(e) === "snow")) return setMusicScene("storm");
  if (live.some((e) => e.district)) return setMusicScene("event");
  if (R.following?.cab) return setMusicScene("cab");
  const h = t.hour;
  if (h < 5 || h >= 21.5) return setMusicScene("night", t.day);
  if (h >= 18.5) return setMusicScene("evening");
  if (G.phaseOf(h, t.weekend).rush) return setMusicScene("rush");
  setMusicScene("day", t.day);
}

// ---------------------------------------------------------------- loop
let humAt = 0, scapeAt = 0;
// the performance readout (F3, or Settings): frames a second, how long a frame takes, and what's drawn
const perfMeter = { frames: 0, since: 0, work: 0, worst: 0, el: null };
function showPerf(ts, workMs) {
  const m = perfMeter;
  m.frames++; m.work += workMs; m.worst = Math.max(m.worst, workMs);
  if (ts - m.since < 1000) return;
  if (!m.el) { m.el = document.createElement("div"); m.el.id = "perf"; m.el.className = "perfBox"; document.body.appendChild(m.el); }
  const p = R.perf, fps = (m.frames * 1000) / (ts - m.since);
  m.el.innerHTML = `<b>${fps.toFixed(0)} fps</b> · ${(m.work / m.frames).toFixed(1)} ms a frame (worst ${m.worst.toFixed(0)})<br>${p.calls} draw calls · ${(p.tris / 1000).toFixed(0)}k triangles<br>${p.geometries} geometries · ${p.textures} textures · ×${p.pixelRatio.toFixed(2)} pixels · shadows ${p.shadows ? "on" : "off"}`;
  m.el.hidden = false;
  m.frames = 0; m.work = 0; m.worst = 0; m.since = ts;
}
// ---- the order of the stops while drawing or editing a line: a numbered badge on each (a station
// the line comes round to twice gets both numbers)
let badgeKey = "";
function updateOrderBadges() {
  const box = $("orderBadges");
  const ids = reliefDraft ? reliefDraft.plan.stops.map(([x, y]) => G.stationAt(st, x, y)?.id).filter((id) => id != null)
    : tool === "line" ? lineDraft : tool === "edit" && editing != null ? G.lineById(st, editing)?.stations ?? [] : [];
  const key = (reliefDraft ? "r" : "") + ids.join(",");
  if (key !== badgeKey) {
    badgeKey = key;
    const at = new Map();
    ids.forEach((id, k) => { if (!at.has(id)) at.set(id, []); at.get(id).push(k + 1); });
    box.innerHTML = [...at].map(([id, ns]) => `<span class="orderBadge" data-id="${id}">${ns.join("·")}</span>`).join("");
  }
  for (const el of box.children) {
    const s = G.stationById(st, Number(el.dataset.id));
    const p = s && R.project(s.x, s.y, 0.75);
    el.style.display = p?.visible ? "" : "none";
    if (p?.visible) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
  }
}

// ---- line numbers along their routes: a small tag in each line's colour, every 16 tiles or so
let tagKey = "", tagAnchors = [];
function updateLineTags() {
  const box = $("lineTags");
  const on = settings.lineTags !== false && !st.backdrop && !extrasKit.photo && !R.following?.cab;
  box.hidden = !on;
  if (!on) return;
  const key = st.lines.map((l) => `${l.id}:${l.number}:${l.color}:${l.path?.length ?? 0}`).join("|");
  if (key !== tagKey) {
    tagKey = key;
    tagAnchors = [];
    for (const l of st.lines) {
      if (!l.path?.length || l.heritage || l.intercity) continue;
      const n = Math.max(1, Math.round(l.path.length / 16));
      for (let k = 0; k < n; k++) {
        const p = l.path[Math.floor(((k + 0.5) / n) * (l.path.length - 1))];
        tagAnchors.push({ x: p[0], y: p[1], h: p[2] === 1 ? 0.75 : 0.15 });
      }
    }
    box.innerHTML = st.lines.filter((l) => l.path?.length && !l.heritage && !l.intercity).flatMap((l) => Array.from({ length: Math.max(1, Math.round(l.path.length / 16)) }, () => `<span class="lineTag" style="background:${l.color}">${l.number}</span>`)).join("");
  }
  const els = box.children;
  for (let k = 0; k < els.length; k++) {
    const a = tagAnchors[k], p = a && R.project(a.x, a.y, a.h);
    els[k].style.display = p?.visible ? "" : "none";
    if (p?.visible) els[k].style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`;
  }
}

function frame(ts) {
  const t0 = performance.now();
  if (st) { updateOrderBadges(); updateLineTags(); }
  const dt = Math.min(0.1, (ts - (lastTs || ts)) / 1000);
  lastTs = ts;
  if (st && ts - achievementsKit.achAt > 3000) { achievementsKit.achAt = ts; checkAchievements(); }
  if (st && ts - humAt > 300) { humAt = ts; setTraffic($("overlay").hidden && speed > 0 ? R.trafficHum() : 0, st.mode === "career" ? st.era ?? 1 : st.look ?? 4); }
  if (st && ts - scapeAt > 150) {
    // the city around the view: motors, doors and curves while it runs; water and birds even paused
    scapeAt = ts;
    const sc = R.soundscape();
    if (!(speed > 0)) { sc.whine = sc.diesel = sc.squeal = 0; sc.doors = []; }
    setSoundscape($("overlay").hidden ? sc : null, st.mode === "career" ? st.era ?? 1 : st.look ?? 4);
  }
  if (st && $("overlay").hidden && speed > 0 && !st.over) {
    acc += dt * speed;
    let n = 0;
    while (acc >= 0.05 && n < 24) {
      // remember where everyone was, so the renderer can glide between steps
      for (const v of st.vehicles) prevPos.set(v.id, { pos: v.pos, dir: v.dir });
      G.step(st, 0.05);
      acc -= 0.05;
      n++;
    }
    if (n === 24) acc = 0; // fell far behind (tab was hidden): don't try to catch up
  }
  if (st) {
    R.setInterp(prevPos, speed > 0 && $("overlay").hidden ? acc / 0.05 : 1);
    const nowT = G.timeOf(st);
    R.setTime(extrasKit.photo?.hour ?? nowT.hour);
    setMusicMood({ night: nowT.hour < 6 || nowT.hour >= 21, rush: G.phaseOf(nowT.hour, nowT.weekend).rush });
    pickMusic(nowT);
    keyboardCamera(dt);
    telemetry.watch(st.events);
    telemetry.tick(st, $("overlay").hidden);
    drainEvents();
    // redrawing every building costs ~35 ms in a big city: batch the changes (the building sites show them meanwhile)
    if (buildingsDirty && ts - lastBuildingRebuild > 4000) {
      R.rebuildBuildings();
      buildingsDirty = false;
      lastBuildingRebuild = ts;
      for (const i of pendingPops.splice(0)) R.pop(i, ts);
    }
    updateHud();
    syncLabels();
    spendFloat();
    stationCard.update();
    syncEventMarkers();
    refreshProblems();
    syncModeBar();
    tickTutorial();
    if (R.following && ts - lastFollowHud > 150) { lastFollowHud = ts; updateFollowHud(); }
    if (ts - lastMini > 100) { drawMinimap(); lastMini = ts; }
    if (ts - lastPanel > 1000) { renderPanelSoft(); refreshGrowthLegend(); }
    if (ts - lastNews > 22000) news(pickNews());
    if (ts - lastChatter > 3500 && speed > 0) {
      lastChatter = ts;
      const busy = st.stations.filter((s) => G.isHead(s) && s.waiting.length > 4);
      const c = G.clock(st);
      const pool = st.weather === "rain" ? SAY_RAIN : st.weather === "snow" ? SAY_SNOW : G.phaseOf(c.hour, c.weekend).rush ? SAY_RUSH : c.hour < 5 || c.hour >= 22 ? SAY_NIGHT : SAY;
      if (busy.length) floatAt(busy[Math.floor(Math.random() * busy.length)].id, "bubble", pool[Math.floor(Math.random() * pool.length)]);
    }
    if (ts - lastSave > 15000) save();
  }
  R.update(dt, ts);
  syncFloaters();
  if (settings.perf) showPerf(ts, performance.now() - t0);
  else if (perfMeter.el && !perfMeter.el.hidden) perfMeter.el.hidden = true;
  requestAnimationFrame(frame);
}

// re-render the panel once a second, but not while the pointer is over it (so buttons don't jump)
let overPanel = false;
$("panel").addEventListener("pointerenter", () => (overPanel = true));
$("panel").addEventListener("pointerleave", () => (overPanel = false));
function renderPanelSoft() {
  if (overPanel) { lastPanel = performance.now(); return; }
  renderPanel();
}


// photo mode: see extras.js
const extrasKit = createExtras({
  get $() { return $; }, get R() { return R; }, get esc() { return esc; }, get flashHint() { return flashHint; },
  get setSpeed() { return setSpeed; }, get showCard() { return showCard; }, get speed() { return speed; },
  get st() { return st; }
});
const { photoMode, whatsNew, showUnit, closeUnit } = extrasKit;
// build menus: see buildMenus.js
const { openCat, closeCat, showSub, homeOf, syncToolButtons, revealTutTarget, markAfford, unitCost } = createBuildMenus({
  get $() { return $; }, get SUB_OF() { return SUB_OF; },
  get catOpen() { return catOpen; }, set catOpen(v) { catOpen = v; }, get kr() { return kr; },
  get menuLock() { return menuLock; }, get st() { return st; }, get stopMode() { return stopMode; }, get tunnelMode() { return tunnelMode; }, get stationLevel() { return stationLevel; }, get trackLevel() { return trackLevel; }, get roadMode() { return roadMode; },
  get streetMode() { return streetMode; }, get tool() { return tool; }, get trafficMode() { return trafficMode; }
});

// first-time tips for the deeper systems: see tips.js
const tipsKit = createTips({ get st() { return st; }, toast: (...a) => toast(...a), news: (t) => news(t) });
// the right-click menu, the search box and your own keys: see interface.js
const uiKit = createInterface({
  get st() { return st; }, get R() { return R; }, esc, play,
  startFollow: (id) => startFollow(id), toggleCab: (m) => toggleCab(m), setTab: (t) => setTab(t), openLinePage: (id) => openLinePage(id),
  roadInfo: (tile) => roadInfo(tile), setTool: (t) => setTool(t),
  selectStation: (s) => { selected = G.groupOf(st, s.id); setTab("info"); syncLabels(true); renderPanel(); },
  lineFrom: (s) => { setTool("line"); lineDraft = [s.id]; showHint(); renderPanel(); },
  planFrom: (s) => planFrom(s.id),
  placeBusStop: (tile) => { if (G.canPlaceBusStop(st, tile.x, tile.y).ok) checkpoint("bus stop"); const res = G.placeBusStop(st, tile.x, tile.y); if (res.ok) { play("station"); R.rebuildStations(); markBuildings(true); syncLabels(true); renderPanel(); } else { play("error"); flashHint(res.reason); } },
  placeStation: (tile) => buildStation(tile),
  stopActions: stationCard,
});
/** The land-use view (U): homes orange, shops and offices blue, parks green, with a little legend. */
/** U: homes and shops → land value → noise and air → off. A button can ask for a view (true = homes and shops). */
function toggleLandUse(want) {
  const order = [false, "use", "value", "noise", "growth"];
  const now = R.landUseOn || false;
  const on = want === undefined ? order[(order.indexOf(now) + 1) % order.length] : want === true ? "use" : want;
  R.setLandUse(on);
  play("click");
  let leg = document.getElementById("landLegend");
  if (!leg) { leg = document.createElement("div"); leg.id = "landLegend"; leg.className = "landLegend board"; document.body.appendChild(leg); }
  const grad = (cs) => `<i class="ramp" style="background:linear-gradient(90deg,${cs.join(",")})"></i>`;
  leg.innerHTML = on === "value" ? `<b>${tr("Land value")}</b><span>${tr("cheap")} ${grad(["#3a6fb0", "#5aa7a0", "#9bc96a", "#f2c23a", "#e0453a"])} ${tr("dear")}</span><small>${tr("Up near your stops and along boulevards, down by busy roads. Dear blocks turn to offices.")}</small><kbd>U</kbd>`
    : on === "noise" ? `<b>${tr("Noise and air")}</b><span>${tr("quiet")} ${grad(["#7fc47a", "#d9d36a", "#f29a3a", "#d8452f", "#7a1f3a"])} ${tr("loud")}</span><small>${tr("From the cars, lorries and highways; a little from trains. Fewer cars, cleaner air.")}</small><kbd>U</kbd>`
    : on === "growth" ? growthLegend()
    : `<b>${tr("Homes and shops")}</b><span><i style="background:#f29a3a"></i>${tr("Homes")}</span><span><i style="background:#3d7fd1"></i>${tr("Shops and offices")}</span><span><i style="background:#59b36b"></i>${tr("Parks")}</span><kbd>U</kbd>`;
  leg.hidden = !on;
  leg.querySelector("[data-replay]")?.addEventListener("click", replayGrowth);
  renderPanel();
}
/** The growth view's legend: what the network built and lost, and the replay button. */
function growthLegend(day = null) {
  const g = G.growthTotals(st);
  const when = day == null ? "" : ` <span class="replayDay">${esc(tr("Day"))} ${day + 1}</span>`;
  return `<b>${tr("What your network grew")}${when}</b><span><i style="background:#3f9d3a"></i>${tr("Grew")}</span><span><i style="background:#d8452f"></i>${tr("Lost when service went")}</span><small>${g.built.toLocaleString("sv-SE")} ${tr("storeys built and standing")}, ${g.lost.toLocaleString("sv-SE")} ${tr("lost again")}.</small><button class="btn small" data-replay type="button">${icon("play", 14)} ${tr("Replay")}</button><kbd>U</kbd>`;
}
/** Keep the growth view's numbers current (not while the replay runs). */
function refreshGrowthLegend() {
  if (R.landUseOn !== "growth" || R.growthReplaying) return;
  const leg = document.getElementById("landLegend");
  const small = leg?.querySelector("small");
  if (!small) return;
  const g = G.growthTotals(st);
  small.textContent = `${g.built.toLocaleString("sv-SE")} ${tr("storeys built and standing")}, ${g.lost.toLocaleString("sv-SE")} ${tr("lost again")}.`;
}
function replayGrowth() {
  const leg = document.getElementById("landLegend");
  const ok = R.playGrowth((day) => {
    if (!leg) return;
    leg.innerHTML = growthLegend(day);
    leg.querySelector("[data-replay]")?.addEventListener("click", replayGrowth);
  });
  if (!ok) flashHint(tr("Nothing has grown yet: busy stations grow the town round them."));
  else play("click");
}

// ---------------------------------------------------------------- boot (last, once every piece above exists)
R.setWorksSound((name) => play(name, 120)); // boings, poofs and toots from the building sites
// read-only handle for poking at the game from the browser console
window.__lilla = { get st() { return st; }, G, get R() { return R; }, get selected() { return selected; }, select: (id) => { selected = G.groupOf(st, id); setTab("info"); syncLabels(true); renderPanel(); } };

setSpeed(1);
welcomeCard();
openSharedLink();
requestAnimationFrame(frame);
// the world is drawn: lift the loading screen
requestAnimationFrame(() => { $("loading")?.classList.add("done"); setTimeout(() => $("loading")?.remove(), 600); });
