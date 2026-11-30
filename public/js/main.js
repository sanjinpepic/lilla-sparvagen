// Lilla Spårvägen: tools, panels, controls and the game loop.
import * as G from "./world.js";
import { createRenderer } from "./render.js";
import { play, unlock, isMuted, getVolume, setVolume, getMusicVolume, setMusicVolume, setMusicMood, setMusicScene, setTraffic, setTrafficVolume, setMusicEra, announce, setAnnouncements, setSoundscape, setCityVolume } from "./audio.js";
import { DISTRICTS, W, H } from "./map.js";
import { MODELS, MODEL, KIND_LABEL, isLocal } from "./fleet.js";
import { tr, setLang, getLang, TUTORIAL_SV } from "./i18n.js";
import { vehicleSvg } from "./vehicleArt.js";
import * as Modes from "./modes.js";
import { icon, hydrateIcons } from "./icons.js";
import { TUTORIAL } from "./tutorial.js";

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
  const e = st?.mode === "career" ? st.era ?? 1 : 4;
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
    showCard(`<h2>${m.emoji} ${esc(m.title)}</h2><p>${esc(m.text)}</p>`, [{ label: "Lovely", cls: "dark", do: () => {} }], () => {});
  } else if (id === "dagenH") {
    play("goal");
    news("Dagen H! At 04:50 this morning all of Sweden switched to driving on the right.");
    showCard(`<h2>🚦 Dagen H</h2><p>On 3 September 1967, at ten to five in the morning, all of Sweden switched from driving on the left to driving on the right. In ${esc(city)} that morning is today: every tram, bus and car now keeps right.</p><p class="muted">Traffic crawls today while everyone gets used to it: street vehicles go slower until tomorrow.</p>`, [{ label: "Håll höger!", cls: "dark", do: () => {} }], () => {});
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
    showCard(`<h2>🗳️ ${year}: scrap the trams?</h2><p>Cars are everywhere and buses are cheap. The council of ${esc(city)} wants to replace the trams with buses, like many cities did. What do you say?</p>
      <div class="voteChoices"><div><b>Scrap the trams</b><small>Your ${trams} tram${trams === 1 ? "" : "s"} are sold, the council pays ${kr(trams * G.SCRAP_GRANT)} extra and trusts you more (+10). No new trams until 2002. Metros, trains and buses carry on.</small></div>
      <div><b>Keep the trams</b><small>The council is annoyed (trust −20), but history may thank you when the trams come back in 2002.</small></div></div>`,
      [{ label: "Scrap the trams", cls: "ghost", do: () => decide(false) }, { label: "Keep the trams", cls: "dark", do: () => decide(true) }], null);
  } else if (id === "goteborgKeeps") {
    play("goal");
    news("Göteborg votes to keep its trams. Göteborgarna cheer along the Avenyn.");
    showCard(`<h2>💙 Göteborg keeps its trams</h2><p>While Stockholm and Malmö scrapped theirs, Göteborg voted to keep its trams. The council is proud of its network (trust +5).</p>`, [{ label: "Heja Göteborg!", cls: "dark", do: () => {} }], () => {});
  } else if (id === "oil") {
    play("ding");
    news("Oil crisis! Petrol is rationed: half the cars stay at home and the trams are packed.");
    toast("⛽", "The oil crisis", "For three days, half the cars stay home and more people ride. Have room on board.");
  } else if (id === "oilOver") {
    news("The petrol queues are gone. The cars are back, but some new riders stayed.");
  } else if (id === "tramsBack") {
    play("goal");
    news("Spårväg City! Trams are back in the inner city after 35 years.");
    showCard(`<h2>🚋 The trams are back</h2><p>Spårväg City: modern low-floor trams return to ${esc(city)}. You can buy trams again.</p>`, [{ label: "Välkomna tillbaka!", cls: "dark", do: () => {} }], () => {});
  } else if (id === "tramsKept") {
    play("goal");
    news(`${city} celebrates: the trams it kept in ${year} are the envy of Europe.`);
    showCard(`<h2>🎉 The city that kept its trams</h2><p>Back in ${year}, you kept the trams when the council wanted buses. Now everyone wants trams again, and ${esc(city)} already has them. The council admits you were right: +50 000 kr and trust +20.</p>`, [{ label: "Told you so", cls: "dark", do: () => {} }], () => {});
  }
  renderPanel();
}
function startGame(state, fresh, quiet = false) {
  G.useCity(state.city ?? "stockholm");
  const tag = document.querySelector(".ticker .tag");
  if (tag) tag.lastChild.textContent = G.CITY.paper ?? `${G.CITY.name}s Kuriren`;
  if (fresh && !quiet) news(`Welcome to ${G.CITY.name}. The trams are ready. Are you?`);
  st = state;
  if (!quiet && !state.backdrop) setTimeout(() => whatsNew(false), 1500);
  setEraLook();
  if (!quiet) lastHud = 0;
  R.setState(st);
  selected = null;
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
  if (st.tutorial != null) setTimeout(showTutorial, 100); else { $("coach").hidden = true; R.setGuide(null); document.querySelectorAll(".tutHi").forEach((el) => el.classList.remove("tutHi")); }
}

let slot = 1; // career save slot (1-3)
try { slot = Math.min(3, Math.max(1, Number(localStorage.getItem("lilla.slot")) || 1)); } catch {}
const slotKey = (n) => (n === 1 ? SAVE_KEY : `${SAVE_KEY}.slot${n}`);
const keyFor = (mode) => (!mode || mode === "career" ? slotKey(slot) : `${SAVE_KEY}.${mode}`);
function setSlot(n) { slot = n; try { localStorage.setItem("lilla.slot", String(n)); } catch {} }
function peekSlot(n) { try { const raw = localStorage.getItem(slotKey(n)); return raw ? G.deserialize(raw) : null; } catch { return null; } }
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
function save() {
  if (!st) return;
  if (st.over || st.backdrop) return; // a finished run, or the city behind the start menu, isn't kept
  try { localStorage.setItem(keyFor(st.mode), G.serialize(st)); } catch {}
  lastSave = performance.now();
}
window.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
window.addEventListener("beforeunload", save);

// ---------------------------------------------------------------- cities on file: save one to share or back up, load it anywhere
function exportCity() {
  if (!st || st.backdrop) return;
  const blob = new Blob([G.serialize(st)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `lilla-sparvagen-${G.CITY.id}-${st.mode ?? "career"}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  flashHint("Your city is saved to a file. Load it from the main menu, on any computer.");
}
function importCity() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", async () => {
    const f = input.files?.[0];
    if (!f) return homeCard();
    let state;
    try { state = G.deserialize(await f.text()); } catch {
      play("error");
      return showCard(`<h2>Couldn't load that file</h2><p>It isn't a Lilla Spårvägen city, or it was saved by an older version of the game.</p>`, [{ label: "OK", cls: "dark", do: () => homeCard() }], () => homeCard());
    }
    adoptCity(state, f.name);
  });
  input.click();
}
/** Start a city that came from a file or a link, asking before it replaces one of your saves. */
function adoptCity(state, from) {
  state.mode ??= "career";
  const go = () => { startGame(state, false); save(); play("goal"); flashHint(`Loaded ${G.CITY.name} from ${from}.`); };
  if (state.mode !== "career") {
    let had = false;
    try { had = !!localStorage.getItem(keyFor(state.mode)); } catch {}
    if (!had) return go();
    return showCard(`<h2>Replace your ${esc(MODE_NAMES[state.mode] ?? state.mode)} city?</h2><p>You already have a city in this mode. Opening this one replaces it.</p>`, [
      { label: "Keep my city", cls: "dark", do: () => homeCard() },
      { label: "Replace it", cls: "danger", do: go },
    ], () => homeCard());
  }
  // a career goes into an empty slot, or asks before replacing the current one
  const empty = [1, 2, 3].find((n) => !peekSlot(n));
  if (empty) { setSlot(empty); return go(); }
  showCard(`<h2>Replace slot ${slot}?</h2><p>All three career slots are in use. Loading this city replaces the one in slot ${slot}.</p>`, [
    { label: "Keep my city", cls: "dark", do: () => homeCard() },
    { label: `Replace slot ${slot}`, cls: "danger", do: go },
  ], () => homeCard());
}
const MODE_NAMES = { career: "career", challenge: "challenge", week: "City of the day", free: "Free build", sandbox: "sandbox" };

// ---------------------------------------------------------------- share a city as a link
// The whole city, squeezed into the link after the #: nothing is uploaded anywhere. Waiting crowds
// and riders on board are left out (they're only a moment), which keeps links short.
const toB64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const fromB64 = (code) => { const s = atob(code.replace(/-/g, "+").replace(/_/g, "/")); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function packCity() {
  const o = JSON.parse(G.serialize(st));
  for (const s of o.stations) s.waiting = [];
  for (const v of o.vehicles) v.load = [];
  o.chronicle = (o.chronicle ?? []).slice(-60);
  const cs = new CompressionStream("deflate-raw");
  const w = cs.writable.getWriter();
  w.write(new TextEncoder().encode(JSON.stringify(o)));
  w.close();
  return toB64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
}
async function unpackCity(code) {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(fromB64(code));
  w.close();
  return G.deserialize(await new Response(ds.readable).text());
}
async function shareCity() {
  if (!st || st.backdrop) return;
  if (!("CompressionStream" in window)) return flashHint("This browser can't make share links. Use Save to a file instead.");
  let url;
  try { url = `${location.origin}${location.pathname}#city=${await packCity()}`; } catch { return flashHint("Couldn't make a link this time. Use Save to a file instead."); }
  let copied = false;
  try { await navigator.clipboard.writeText(url); copied = true; } catch {}
  const kb = Math.round(url.length / 1024);
  showCard(`<h2>Share your city</h2><p>${copied ? "The link is copied. " : ""}Anyone who opens it gets a copy of ${esc(G.CITY.name)} as it is now, to look around or keep playing. Nothing is uploaded: the whole city is in the link.</p>
    <input class="shareLink" type="text" readonly value="${esc(url)}" aria-label="Share link">
    <p class="muted">${kb} KB${kb > 60 ? ". That's long for some chat apps: if it gets cut off, use Save to a file instead." : "."}</p>`, [
    { label: copied ? "Copy again" : "Copy link", cls: "dark", keep: true, do: async () => { try { await navigator.clipboard.writeText(url); flashHint("Link copied."); } catch { document.querySelector(".shareLink")?.select(); flashHint("Press Ctrl+C to copy."); } } },
    { label: "Done", cls: "ghost", do: () => {} },
  ], () => {});
  setTimeout(() => { const el = document.querySelector(".shareLink"); el?.addEventListener("focus", () => el.select()); }, 0);
}
/** Opened with a #city= link: offer to open the shared city. */
async function openSharedLink() {
  const m = location.hash.match(/^#city=([A-Za-z0-9_-]+)$/);
  if (!m) return false;
  window.history.replaceState(null, "", location.pathname + location.search); // a reload shouldn't ask again
  let state;
  try { state = await unpackCity(m[1]); } catch {
    showCard(`<h2>Couldn't open that link</h2><p>It may have been cut off on the way, or made by an older version of the game.</p>`, [{ label: "OK", cls: "dark", do: () => homeCard() }], () => homeCard());
    return true;
  }
  const lines = state.lines?.length ?? 0, riders = state.delivered ?? 0;
  const where = { stockholm: "Stockholm", goteborg: "Göteborg", malmo: "Malmö" }[state.city] ?? "a city";
  showCard(`<h2>A city for you</h2><p>Someone shared their ${esc(where)}: ${lines} line${lines === 1 ? "" : "s"} and ${riders.toLocaleString("sv-SE")} riders so far.</p>`, [
    { label: "Open it", cls: "dark", do: () => adoptCity(state, "a shared link") },
    { label: "Not now", cls: "ghost", do: () => homeCard() },
  ], () => homeCard());
  return true;
}

// ---------------------------------------------------------------- achievements (kept across all your games)
const ACH_KEY = "lilla.achievements";
const ACHIEVEMENTS = [
  { id: "firstLine", icon: "🚋", title: "Första linjen", text: "Run your first line.", check: (s) => s.lines.some((l) => !l.heritage && s.vehicles.some((v) => v.line === l.id)) },
  { id: "gradeA", icon: "🅰️", title: "Lagom perfect", text: "Get an A in a weekly report.", check: (s) => (s.weeks ?? []).some((w) => w.grade === "A") },
  { id: "dagenH", icon: "🚦", title: "Håll höger", text: "Live through Dagen H.", check: (s) => !!s.history?.dagenH },
  { id: "keptTrams", icon: "💙", title: "Kept the trams", text: "Keep your trams in the tram vote, and see them proven right in 2002.", check: (s) => s.history?.tramVote === "kept" && !!s.history?.tramsBack },
  { id: "carfreeOld", icon: "🌳", title: "Car-free old town", text: "Make 6 tiles of an old town car-free.", check: (s) => { if (!s.streetRule) return false; let n = 0; for (let i = 0; i < s.streetRule.length; i++) if (s.streetRule[i] === 2 && DISTRICTS[s.grid[i]]?.kind === "old") n++; return n >= 6; } },
  { id: "cityForPeople", icon: "🚶", title: "A city for people", text: "Make 80% of all trips possible without a car.", check: (s) => (s.tripStats?.carFree ?? 0) >= 0.8 && (s.tripStats?.trips ?? 0) > 1500 },
  { id: "bikeCity", icon: "🚲", title: "Cykelstaden", text: "Get 10% of trips cycled.", check: (s) => (s.tripStats?.bike ?? 0) >= 0.1 },
  { id: "everyone", icon: "🙂", title: "Everyone gets there", text: "Every resident of a city gets there without a car (at least 15 of them).", check: (s) => (s.residents ?? []).length >= 15 && s.residents.every((p) => ["walk", "ride", "bike"].includes(p.mode)) },
  { id: "era4", icon: "🗓️", title: "Spårväg City", text: "Reach 2002 in a career.", check: (s) => s.mode === "career" && (s.era ?? 1) >= 4 },
  { id: "tycoon", icon: "👑", title: "Spårvägskung", text: "Have 3 000 000 kr in the bank in a career.", check: (s) => s.mode === "career" && s.money >= 3e6 },
  { id: "connected", icon: "✈️", title: "Sverige runt", text: "Open two links to other cities.", check: (s) => (s.links ?? []).length >= 2 },
  { id: "stars", icon: "⭐", title: "Challenge champion", text: "Earn 30 challenge stars.", check: () => { const sc = scores(); return Modes.CHALLENGES.reduce((a, c) => a + (sc.challenges?.[c.id] ?? 0), 0) >= 30; } },
];
function achieved() { try { return JSON.parse(localStorage.getItem(ACH_KEY)) ?? {}; } catch { return {}; } }
let achAt = 0;
function checkAchievements() {
  if (!st || st.backdrop) return;
  const got = achieved();
  let changed = false;
  for (const a of ACHIEVEMENTS) {
    if (got[a.id]) continue;
    let ok = false;
    try { ok = a.check(st); } catch {}
    if (!ok) continue;
    got[a.id] = new Date().toISOString().slice(0, 10);
    changed = true;
    toast(a.icon, `Achievement: ${a.title}`, a.text);
    chron(a.icon, `Achievement: ${a.title}.`);
    news(`Achievement unlocked: ${a.title}.`);
    play("goal");
  }
  if (changed) try { localStorage.setItem(ACH_KEY, JSON.stringify(got)); } catch {}
}
function achievementsCard(back = () => {}) {
  const got = achieved();
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  showCard(`<h2>Achievements <span class="muted">${n} of ${ACHIEVEMENTS.length}</span></h2><div class="achGrid">${ACHIEVEMENTS.map((a) => `<div class="ach${got[a.id] ? "" : " locked"}"><span class="aIcon" aria-hidden="true">${a.icon}</span><div><b>${esc(a.title)}</b><small>${esc(a.text)}${got[a.id] ? `<span class="when">Unlocked ${got[a.id]}</span>` : ""}</small></div></div>`).join("")}</div>`, [{ label: "Done", cls: "dark", do: back }], back);
}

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
let catOpen = null; // the build menu that's open (transport, roads), if any
let trafficMode = "lights"; // what the Traffic tool does: lights, priority, roundabout, zone30, nothrough, nosign
const SIGN_MODES = new Set(["zone30", "nothrough", "nosign"]);
const TRAFFIC_COLORS = { zone30: "#f2a516", nothrough: "#d0021b", nosign: "#8a9aab" };
const SUB_OF = { traffic: ["roads", "traffic"], track: ["transport", "tram"], station: ["transport", "tram"], depot: ["transport", "tram"], tunnel: ["transport", "metro"], road: ["roads", "roads"], streets: ["roads", "rules"] };
const STREET_COLORS = { lane: "#c2372b", carfree: "#d2a447", bike: "#3fa66b", normal: "#7d8790" };
const TOOL_HINTS = {
  look: "Drag to move · right-drag to turn · scroll to zoom · click a tram to ride along. Press <kbd>?</kbd> for all controls.",
  track: "Draw track: it follows your mouse tile by tile. Hold <kbd>Shift</kbd> for a straight line, drag back to undo, right-click to cancel.",
  tunnel: "Draw a tunnel. The city above stays put. Leave one straight land tile before the mouth for the ramp.",
  station: "Click track, a bend, a bridge or a tunnel. Right beside an existing station, across the track, it becomes another platform.",
  line: "Click stations in the order trams should visit them, then <kbd>Enter</kbd>.",
  edit: "Click stations to add them (they slot in where they fit best) or to remove them.",
  bulldoze: "Click or drag over track and stations to remove them. You get half your money back.",
  road: "Draw a road: it follows your mouse like track. On a lot it buys out the house, over water it becomes a road bridge. Buses use roads and bridges.",
  streets: "Drag along streets.",
  busstop: "Click a street to put a bus stop there. Then use the Line tool on bus stops to make a bus line: no track needed.",
  depot: "Click straight track (or the end of a siding) for a depot. Lines connected to it get night service: up to 8 vehicles a night.",
};

function setTool(t) {
  tool = t;
  if (t !== "look" && R.following) stopFollow();
  if (t !== "line") lineDraft = [];
  if (t !== "edit") editing = null;
  drag = null;
  if (!homeOf(t)) closeCat(); // Look, Line or Bulldoze: put the build menu away
  syncToolButtons();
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

function showHint() {
  const h = $("hint");
  if (!st) { h.hidden = true; return; }
  if (tool === "line" && lineDraft.length) {
    const names = lineDraft.map((id) => G.stationById(st, id)?.name).join(" → ");
    h.innerHTML = `${esc(names)}<br><small>Add more stations, then <kbd>Enter</kbd>. Click the first station again for a loop.</small><div class="hintBtns"><button type="button" data-hint="finish" ${lineDraft.length < 2 ? "disabled" : ""}>Finish line</button><button type="button" data-hint="cancel">Cancel</button></div>`;
    h.querySelector('[data-hint="finish"]').addEventListener("click", () => finishLine(false));
    h.querySelector('[data-hint="cancel"]').addEventListener("click", () => cancelAction());
  } else if (tool === "edit" && editing) {
    const l = G.lineById(st, editing);
    h.innerHTML = `Editing line ${l?.number ?? ""}<br><small>${TOOL_HINTS.edit} <kbd>Enter</kbd> when done.</small><div class="hintBtns"><button type="button" data-hint="done">Done</button></div>`;
    h.querySelector('[data-hint="done"]').addEventListener("click", () => setTool("look"));
  } else if (tool === "busstop") {
    const opt = (id, label) => `<button class="smode${stopMode === id ? " on" : ""}" data-stopmode="${id}" type="button">${label}</button>`;
    h.innerHTML = `<div class="smodes">${opt("bus", `Bus stop · ${kr(G.PRICES.busStop)}`)}${opt("pier", `Ferry pier · ${kr(G.PRICES.pier)}`)}</div><small>${
      stopMode === "bus" ? "Click a street to put a bus stop there. Then use the Line tool on bus stops to make a bus line: no track needed." : "Click the shore next to open water for a pier. Link two piers with the Line tool for a ferry: no bridge needed."
    } Press <kbd>8</kbd> to switch.</small>`;
    h.querySelectorAll("[data-stopmode]").forEach((b) => b.addEventListener("click", () => { stopMode = b.dataset.stopmode; play("click"); showHint(); syncToolButtons(); }));
  } else if (tool === "traffic") {
    h.innerHTML = `${esc(G.TRAFFIC_CONTROLS[trafficMode].name)}<br><small>${SIGN_MODES.has(trafficMode) ? "Drag along streets. Shift for a straight line." : "Click a junction where three or four streets meet. Click it again to take it away."} Pick another kind in the Roads menu, Traffic tab.</small>`;
  } else if (tool === "streets") {
    const opt = (id, label) => `<button class="smode${streetMode === id ? " on" : ""}" data-smode="${id}" type="button">${label}</button>`;
    h.innerHTML = `<div class="smodes">${opt("lane", "Bus &amp; tram lane · 150 kr")}${opt("carfree", "Car-free · 300 kr")}${opt("bike", "Bike lane · 120 kr")}${opt("normal", "Back to normal")}</div><small>${
      streetMode === "lane" ? "Drag along a street: buses and street trams there ignore the traffic." : streetMode === "carfree" ? "Drag along a street: cars go round it, buses and trams still run, and people come for a stroll." : streetMode === "bike" ? "Drag along a street: green bike lanes make cycling to and from the district more popular." : "Drag along a street to make it an ordinary street again."
    } Press <kbd>0</kbd> to switch.</small>`;
    h.querySelectorAll("[data-smode]").forEach((b) => b.addEventListener("click", () => { streetMode = b.dataset.smode; play("click"); showHint(); syncToolButtons(); }));
  } else {
    h.innerHTML = tr(TOOL_HINTS[tool]);
  }
  h.hidden = false;
  clearTimeout(showHint.t);
  if (tool === "look") showHint.t = setTimeout(() => (h.hidden = true), 6000);
}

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
  if (b.dataset.mode && b.dataset.tool === "traffic") trafficMode = b.dataset.mode;
  const g = b.closest(".catGroup");
  if (g) lastPick[g.dataset.cat] = b;
  setTool(b.dataset.tool);
}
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
  if (plan.bridges) bits.push(`${plan.bridges} bridge${plan.bridges > 1 ? "s" : ""}`);
  if (plan.demolish) bits.push(`${plan.demolish} house${plan.demolish > 1 ? "s" : ""} bought out`);
  return bits.join(" · ");
}

function drawnTiles(e) {
  if (!drag?.tiles?.length) return [];
  if (e?.shiftKey && drag.start && drag.last) return G.lPath(drag.start.x, drag.start.y, drag.last.x, drag.last.y);
  return drag.tiles;
}

function previewFor(e, tile) {
  if (!tile || !st) { R.setPreview([], true); tipAt(e, null); return; }
  const { x, y } = tile;
  if (tool === "traffic" && SIGN_MODES.has(trafficMode)) {
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    const plan = G.planSign(st, tiles, trafficMode);
    R.setPreview(tiles, plan.ok, false, TRAFFIC_COLORS[trafficMode]);
    tipAt(e, plan.ok ? `${G.TRAFFIC_CONTROLS[trafficMode].name} · ${plan.n} tile${plan.n > 1 ? "s" : ""} · ${kr(plan.cost)}` : plan.reason, !plan.ok);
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
    const plan = G.planRoad(st, tiles);
    R.setPreview(tiles, plan.ok, false, "#7d8790");
    tipAt(e, !plan.ok ? `${plan.reason} (${kr(plan.cost)})` : !plan.cost ? "Already a street" : [kr(plan.cost), plan.bridges ? `${plan.bridges} road bridge${plan.bridges > 1 ? "s" : ""}` : "", plan.demolish ? `${plan.demolish} house${plan.demolish > 1 ? "s" : ""} bought out` : ""].filter(Boolean).join(" · "), !plan.ok);
  } else if (tool === "track" || tool === "tunnel") {
    const tiles = drag?.tiles?.length ? drawnTiles(e) : [[x, y]];
    const plan = G.planTrack(st, tiles, tool === "tunnel" ? "tunnel" : "surface");
    R.setPreview(tiles, plan.ok, false, tool === "tunnel" ? "#8a63d2" : null);
    tipAt(e, trackTip(plan, tool), !plan.ok);
  } else if (tool === "station") {
    const c = G.canPlaceStation(st, x, y);
    R.setPreview([[x, y]], c.ok, true);
    const d = DISTRICTS[st.grid[G.idx(x, y)]];
    const next = c.ok ? G.stationNextTo(st, x, y) : null;
    const kind = next ? `Platform ${G.platformsOf(st, G.groupOf(st, next.id)).length + 1} of ${next.name}` : c.under ? "Underground station" : c.bridge ? "Bridge station" : c.dir === "c" ? "Station on the bend" : "Station";
    tipAt(e, c.ok ? `${kind}${d && !next ? ` in ${d.name}` : ""} · ${kr(c.cost)}${c.demolish ? " (buys out a house)" : ""}` : c.reason, !c.ok);
  } else if (tool === "line" || tool === "edit") {
    const s = G.stationAt(st, x, y);
    R.setPreview([[x, y]], !!s);
    let text = "Click a station";
    const pl = s && G.platformsOf(st, G.groupOf(st, s.id)).length > 1 ? ` (platform ${s.platform})` : "";
    if (s && tool === "line") text = lineDraft[0] === s.id && lineDraft.length >= 3 ? `Close the loop at ${s.name}` : `Add ${s.name}${pl}`;
    if (s && tool === "edit") text = G.lineById(st, editing)?.stations.includes(s.id) ? `Remove ${s.name}${pl} from the line` : `Add ${s.name}${pl} to the line`;
    tipAt(e, text, !s);
  } else if (tool === "busstop") {
    const pier = stopMode === "pier";
    const c = pier ? G.canPlacePier(st, x, y) : G.canPlaceBusStop(st, x, y);
    R.setPreview([[x, y]], c.ok, true);
    tipAt(e, c.ok ? `${pier ? "Ferry pier" : "Bus stop"} · ${kr(c.cost)}` : c.reason, !c.ok);
  } else if (tool === "depot") {
    const c = G.canPlaceDepot(st, x, y);
    R.setPreview([[x, y]], c.ok, true);
    tipAt(e, c.ok ? `Depot · ${kr(c.cost)} · services up to ${G.DEPOT_CAP} vehicles a night` : c.reason, !c.ok);
  } else if (tool === "bulldoze") {
    const s = G.stationAt(st, x, y);
    const has = st.track[G.idx(x, y)] & G.HAS;
    const refund = G.bulldozeRefund(st, x, y);
    R.setPreview([[x, y]], false);
    const dep = G.depotAt(st, x, y);
    if (dep) { tipAt(e, `Remove the depot (+${kr(refund)})`, false); return; }
    tipAt(e, s ? `Remove ${s.name}${s.platform > 1 ? ` platform ${s.platform}` : ""} (+${kr(refund)})` : has ? `Remove ${G.isTunnel(st, G.idx(x, y)) ? "tunnel" : "track"} (+${kr(refund)})` : "Nothing here", !s && !has);
  } else {
    const s = G.stationAt(st, x, y);
    R.setPreview([], true);
    const vid = drag ? null : R.pickVehicle(e.clientX, e.clientY);
    const v = vid != null && st.vehicles.find((q) => q.id === vid);
    if (v) { canvas.style.cursor = "pointer"; tipAt(e, `${(MODEL[v.type] ?? MODEL.tram).name} · line ${G.lineById(st, v.line)?.number} · click to ride along`); return; }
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
  drag = { start: tile, last: tile, moved: false, x: e.clientX, y: e.clientY, tiles: tile ? [[tile.x, tile.y]] : [], stroke: false };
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

canvas.addEventListener("pointerleave", () => { R.setPreview([], true); $("tip").hidden = true; });

const liftTouch = (e) => { if (e.pointerType === "touch") touches.delete(e.pointerId); };
canvas.addEventListener("pointercancel", (e) => { liftTouch(e); drag = null; R.setPreview([], true); });
canvas.addEventListener("pointerup", (e) => {
  liftTouch(e);
  if (e.pointerType === "touch" && multiTouch) { drag = null; if (!touches.size) multiTouch = false; R.setPreview([], true); return; }
  if (e.button === 2) {
    // a right click (not a drag) cancels whatever you were doing
    const r = canvas._rightDown;
    canvas._rightDown = null;
    if (r && Math.hypot(e.clientX - r.x, e.clientY - r.y) < 5) cancelAction();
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
    const plan = G.planRoad(st, tiles);
    if (plan.ok && plan.cost) checkpoint("road");
    const res = G.buildRoad(st, tiles);
    if (res.ok) { if (res.cost) play("build"); R.rebuildTrack(); markBuildings(true); R.rebuildStations(); buildMinimapBase(); renderPanel(); }
    else { if (plan.ok && plan.cost) history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
  } else if ((tool === "track" || tool === "tunnel") && d.start) {
    extendDrawing(d.tiles, tile);
    d.last = tile;
    const tiles = e.shiftKey ? G.lPath(d.start.x, d.start.y, tile.x, tile.y) : d.tiles;
    if (tiles.length < 2) { previewFor(e, tile); return; }
    const plan = G.planTrack(st, tiles, tool === "tunnel" ? "tunnel" : "surface");
    if (plan.ok && plan.cost) checkpoint(tool === "tunnel" ? "tunnel" : "track");
    const res = G.buildTrack(st, tiles, tool === "tunnel" ? "tunnel" : "surface");
    if (res.ok) { play("build"); R.rebuildTrack(); markBuildings(true); R.rebuildStations(); buildMinimapBase(); renderPanel(); }
    else { if (plan.ok && plan.cost) history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
  } else if (tool === "station") {
    if (G.canPlaceStation(st, tile.x, tile.y).ok) checkpoint("station");
    const res = G.placeStation(st, tile.x, tile.y);
    if (res.ok) {
      play("station");
      R.rebuildStations();
      markBuildings(true);
      syncLabels(true);
      if (res.joined) flashHint(`Platform ${res.station.platform} added to ${res.station.name}. Route lines through it with Edit in the Lines panel.`);
      renderPanel();
    } else { play("error"); flashHint(res.reason); }
  } else if (tool === "busstop") {
    const pier = stopMode === "pier";
    if ((pier ? G.canPlacePier : G.canPlaceBusStop)(st, tile.x, tile.y).ok) checkpoint(pier ? "ferry pier" : "bus stop");
    const res = (pier ? G.placePier : G.placeBusStop)(st, tile.x, tile.y);
    if (res.ok) { play("station"); R.rebuildStations(); markBuildings(true); syncLabels(true); renderPanel(); if (pier) flashHint(`${res.station.name} is open. Add a second pier, then link them with the Line tool (5).`); }
    else { play("error"); flashHint(res.reason); }
  } else if (tool === "depot") {
    if (G.canPlaceDepot(st, tile.x, tile.y).ok) checkpoint("depot");
    const res = G.placeDepot(st, tile.x, tile.y);
    if (res.ok) { play("station"); R.rebuildStations(); markBuildings(true); flashHint("Depot built. Lines connected to it by track now get night service."); renderPanel(); }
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
  } else if (tool === "edit") {
    const s = G.stationAt(st, tile.x, tile.y);
    if (s) toggleInLine(s.id);
  } else if (tool === "look" && !d.moved) {
    if (R.following?.cab) return;
    const vid = R.pickVehicle(e.clientX, e.clientY);
    if (vid != null) { closeUnit(); startFollow(vid); return; }
    const u = R.pickUnit(e.clientX, e.clientY);
    if (u) { showUnit(u); return; }
    closeUnit();
    const s = G.stationAt(st, tile.x, tile.y);
    selected = s ? G.groupOf(st, s.id) : null;
    if (s) { setTab("info"); play("click"); }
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

function doBulldoze(tile, stroke) {
  const s = G.stationAt(st, tile.x, tile.y);
  if (!s && !(st.track[G.idx(tile.x, tile.y)] & G.HAS) && !st.road?.[G.idx(tile.x, tile.y)]) return;
  if (stroke && !stroke.stroke) { checkpoint("bulldoze"); stroke.stroke = true; } // one undo step per drag
  const res = G.bulldoze(st, tile.x, tile.y);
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
  setTool("look");
  setTab("lines");
  flashHint(`Line ${res.line.number} is ready. Buy a vehicle for it in the Lines panel!`);
}

// ---------------------------------------------------------------- editing lines
function startEdit(lineId) {
  setTool("edit");
  editing = lineId;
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

function toggleInLine(sid) {
  const l = G.lineById(st, editing);
  if (!l) return;
  if (l.stations.includes(sid)) {
    if (l.stations.length <= 2) { play("error"); flashHint("A line needs at least two stations. Delete the line instead?"); return; }
    applyEdit(l.stations.filter((x) => x !== sid), l.loop);
  } else {
    const at = G.bestInsertIndex(st, l, sid);
    const next = [...l.stations];
    next.splice(at, 0, sid);
    applyEdit(next, l.loop);
  }
}

// ---------------------------------------------------------------- keyboard
const CAMERA_KEYS = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "q", "e", "z", "x", "+", "=", "-", "_", "pageup", "pagedown"]);
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (e.target.tagName === "INPUT") return;
  if (!$("overlay").hidden) {
    if (k === "escape") { if ($("card").classList.contains("wide")) closeShop(); else if (cardEscape) { $("overlay").hidden = true; cardEscape(); } }
    return;
  }
  if (!st) return;
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); redo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (R.following && (k === "c" || k === "v")) { toggleCab(); return; }
  if (photo && k === "escape") { photoMode(false); return; }
  if (k === "escape" && catOpen && tool === "look") { openCat(null); return; }
  if (R.following && k === "escape") { if (R.following.cab) toggleCab(); else stopFollow(); return; }
  if (R.following?.cab && CAMERA_KEYS.has(k)) return;
  if (CAMERA_KEYS.has(k)) { held.add(k); e.preventDefault(); return; }
  if (k === "8" && tool === "busstop") { stopMode = stopMode === "bus" ? "pier" : "bus"; showHint(); syncToolButtons(); play("click"); }
  else if (/^[1-9]$/.test(k)) setTool(TOOLS[Number(k) - 1]);
  if (k === "0") {
    if (tool === "streets") { streetMode = { lane: "carfree", carfree: "bike", bike: "normal", normal: "lane" }[streetMode]; showHint(); syncToolButtons(); play("click"); }
    else setTool("streets");
  }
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
  else if (k === "k") photoMode(!photo);
  else if (k === "f" && selected) { const s = G.stationById(st, selected); if (s) R.flyTo(s.x, s.y, 9); }
  else if (k === "tab") { e.preventDefault(); const tabs = ["goals", "lines", "info", "stats", "city"]; setTab(tabs[(tabs.indexOf(tab) + (e.shiftKey ? 4 : 1)) % 5]); }
  else if (k === "escape" && $("unitCard") && !$("unitCard").hidden) closeUnit();
  else if (k === "escape") { if (drag || (tool === "line" && lineDraft.length) || tool !== "look") cancelAction(); else menuCard(); }
});
window.addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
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

// ---------------------------------------------------------------- panels
function setTab(t) {
  tab = t;
  document.querySelectorAll(".tab[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  $("panel").classList.remove("collapsed");
  renderPanel();
}
document.querySelectorAll(".tab[data-tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
$("collapseBtn").addEventListener("click", () => {
  const p = $("panel");
  p.classList.toggle("collapsed");
  $("collapseBtn").textContent = p.classList.contains("collapsed") ? "▴" : "▾";
});

function renderPanel() {
  if (!st) return;
  lastPanel = performance.now();
  const body = $("tabBody");
  const scroll = body.scrollTop;
  if (tab === "goals") body.innerHTML = goalsHtml();
  else if (tab === "lines") body.innerHTML = linesHtml();
  else if (tab === "stats") body.innerHTML = statsHtml();
  else if (tab === "city") body.innerHTML = cityHtml();
  else body.innerHTML = infoHtml();
  body.scrollTop = scroll;
}

/** The council's open requests and how much it trusts you. */
function eraHtml() {
  if (st.mode !== "career") return "";
  const e = G.eraOf(st);
  const n = G.nextEra(st);
  return `<div class="growCard"><div class="chartTitle">${icon("calendar", 16)} ${e.year} · ${esc(e.title)} <span>era ${e.n} of 4</span></div>
    ${n ? `<div class="evBar"><i style="width:${n.progress * 100}%"></i><span>${n.era.year}: ${esc(n.era.title)} · ${Math.min(n.open, n.era.need.open)}/${n.era.need.open} districts, ${Math.min(n.riders, n.era.need.riders).toLocaleString("sv-SE")}/${n.era.need.riders.toLocaleString("sv-SE")} riders</span></div>` : '<p class="tip-note">Modern times: every vehicle is yours to buy.</p>'}</div>`;
}

function requestsHtml() {
  if (st.mode !== "career") return "";
  const trust = st.trust ?? 50;
  const open = (st.requests ?? []).filter((q) => q.state === "open");
  const recent = (st.requests ?? []).filter((q) => q.state !== "open").slice(-2);
  const rows = open.map((q) => {
    const left = q.deadline - st.t;
    const pr = G.requestProgress(st, q);
    return `<div class="reqRow"><span class="evEmoji">${q.emoji}</span><div><b>${esc(q.title)}</b><small>${hoursText(left)} left · +${kr(q.reward)}</small>${pr ? `<div class="evBar req"><i style="width:${Math.round(pr.frac * 100)}%"></i><span>${esc(pr.text)}</span></div>` : ""}</div><button class="btn ghost" data-act="focusReq" data-req="${q.id}" title="Show on the map" aria-label="Show on the map">${icon("search", 16)}</button></div>`;
  }).join("") + recent.map((q) => `<div class="reqRow past"><span class="evEmoji ${q.state}">${q.state === "done" ? icon("check", 18) : icon("close", 18)}</span><div><b>${esc(q.title)}</b><small>${q.state === "done" ? `+${kr(q.reward)}` : "missed"}</small></div></div>`).join("");
  return `<div class="growCard"><div class="chartTitle">${icon("bank", 16)} The council <span>trust ${Math.round(trust)}%</span></div>
    <div class="evBar trust"><i style="width:${trust}%"></i><span>Weekly grant ×${(0.5 + trust / 100).toFixed(2)}</span></div>
    ${rows || '<p class="tip-note">No requests right now. Once you have a line running, the council will start asking for things.</p>'}</div>`;
}

/** How the city grows: open districts and what opens next. */
function growthHtml() {
  const g = G.growthStatus(st);
  const rows = g.next.slice(0, 4).map((n) => {
    const f = Math.min(1, n.have / G.OPEN_AT);
    return `<div class="growRow"><div class="growHead"><b>${esc(DISTRICTS[n.d].name)}</b><span>cover ${Math.round(G.OPEN_AT * 100)}% of ${esc(DISTRICTS[n.via].name)}</span></div>
      <div class="evBar"><i style="width:${f * 100}%"></i><span>${Math.round(n.have * 100)}% / ${Math.round(G.OPEN_AT * 100)}%</span></div></div>`;
  }).join("");
  return `<div class="growCard"><div class="chartTitle">Your ${esc(G.CITY.name)} <span>${g.open} of ${g.total} districts</span></div>
    ${rows || '<p class="tip-note">The whole city is on the map. Lagom!</p>'}
    ${rows ? '<div class="tip-note">Stations on a line cover the area around them. Cover enough of a district and its neighbours join the map, across the water too.</div>' : ""}</div>`;
}

function goalsHtml() {
  if (st.mode === "challenge") {
    const s = Modes.challengeStatus(st);
    return `<div class="growCard"><div class="chartTitle">${s.challenge.emoji} ${esc(s.challenge.title)} <span>challenge</span></div><p class="tip-note">${esc(s.challenge.text)}</p>
      <ol class="starReq big">${s.challenge.stars.map((t, k) => `<li class="${k < s.stars ? "got" : ""}">${"★".repeat(k + 1)} ${esc(t)}</li>`).join("")}</ol>
      <div class="evBar"><i style="width:${s.progress * 100}%"></i><span>${esc(s.label)}</span></div></div>`;
  }
  if (st.mode === "free") return `<div class="growCard"><div class="chartTitle">${icon("track", 16)} Free build <span>no goals, no council</span></div><p class="tip-note">All of ${esc(G.CITY.name)} is open. Build whatever you like. The Stats tab and the problems view (P) still help you tune it.</p></div>`;
  if (st.mode === "week") return growthHtml() + `<div class="tip-note">City of the day: no goals, just the score at the end of Sunday. Happy riders count most.</div>`;
  let nextShown = false;
  return longGoalsHtml() + eraHtml() + requestsHtml() + growthHtml() + G.GOALS.map((g) => {
    const done = st.goals.find((q) => q.id === g.id)?.done;
    const next = !done && !nextShown;
    if (next) nextShown = true;
    const reward = g.win ? "You win the game!" : `+${kr(g.reward)}${g.unlock === "train" && st.mode !== "career" ? " · unlocks metros and trains" : ""}`;
    return `<div class="goal${done ? " done" : ""}${next ? " next" : ""}"><span class="check">${done ? "✓" : ""}</span><strong>${esc(g.title)}</strong><p>${esc(g.text)}</p><span class="reward">${reward}</span></div>`;
  }).join("");
}

/** Rough service numbers for a line: how often a vehicle comes and how full they are. */
function lineStats(l) {
  const vs = st.vehicles.filter((v) => v.line === l.id && !v.depot);
  if (!vs.length || !l.length) return null;
  const spec = G.VEHICLES[vs[0].type];
  const run = (l.loop ? l.length : l.length * 2) / (spec.speed * 0.8) + (l.loop ? l.stops.length : l.stops.length * 2) * 2;
  const every = (run / vs.length) * (60 / GAME_HOUR); // game minutes between vehicles
  const load = vs.reduce((a, v) => a + v.load.length, 0) / vs.reduce((a, v) => a + G.VEHICLES[v.type].cap, 0);
  return { every, load };
}

function linesHtml() {
  const parts = [];
  if (tool === "line") {
    const names = lineDraft.map((id) => esc(G.stationById(st, id)?.name)).join(" → ");
    parts.push(`<div class="pending"><b>New line</b><span>${names || "Click stations on the map, in order."}</span>
      <div class="row"><button class="btn dark" data-act="create" ${lineDraft.length < 2 ? "disabled" : ""}>Create line</button>${lineDraft.length >= 3 ? `<button class="btn ghost" data-act="loop">Make it a loop</button>` : ""}<button class="btn ghost" data-act="cancel">Cancel</button></div></div>`);
  }
  if (!st.lines.length && tool !== "line") {
    parts.push(`<div class="empty">No lines yet. Build track, add two stations, then use the <b>Line</b> tool (5).</div>`);
  }
  for (const l of st.lines) {
    const vs = st.vehicles.filter((v) => v.line === l.id);
    const isEditing = tool === "edit" && editing === l.id;
    const stops = l.stations.map((id) => G.stationById(st, id));
    const name = (s) => `${esc(s?.name ?? "?")}${s && G.platformsOf(st, G.groupOf(st, s.id)).length > 1 ? ` <small>(${s.platform})</small>` : ""}`;
    const stopsHtml = isEditing
      ? `<div class="stopList">${stops.map((s, k) => `<span class="stopChip">${name(s)}<button data-act="dropStop" data-station="${s?.id}" title="Remove from line">✕</button></span>${k < stops.length - 1 ? '<span class="arrow">→</span>' : ""}`).join("")}</div>`
      : `<div class="lineStops">${stops.map(name).join(l.loop ? " ↻ " : " ⇄ ")}</div>`;
    const ls = lineStats(l);
    const need = G.fleetNeeded(st, l);
    const nat = G.natural(st, l);
    const timetable = l.path ? `<div class="ttRow"><label>${icon("clock", 16)} <select data-headway="${l.id}" aria-label="Timetable for line ${l.number}">
        <option value="0"${!l.headway ? " selected" : ""}>${nat ? `As they come (~${Math.max(1, Math.round(nat))} min)` : "As they come"}</option>
        ${G.HEADWAYS.map((h) => `<option value="${h}"${l.headway === h ? " selected" : ""}>Every ${h} min</option>`).join("")}
      </select></label>
      ${need != null ? `<span class="${need !== vs.length ? "warn" : "ok"}">needs ${need} · has ${vs.length}</span>${need !== vs.length ? `<button class="btn" data-act="matchFleet" data-line="${l.id}">Match fleet</button>` : ""}` : ""}</div>` : "";
    const meta = ls ? `<div class="lineMeta"><span>${icon("clock", 14)} every ~${Math.max(1, Math.round(ls.every))} min</span><span class="${ls.load > 0.85 ? "warn" : ""}">${icon("people", 14)} ${Math.round(ls.load * 100)}% full${ls.load > 0.85 ? " · add a vehicle?" : ""}</span></div>` : "";
    parts.push(`<div class="lineCard${isEditing ? " editing" : ""}">
      <div class="lineHead"><span class="chip" style="background:${l.color}">${l.number}</span><strong class="rename" data-act="renameLine" data-line="${l.id}" title="Click to rename">${l.name ? esc(l.name) : `${l.hours === "night" ? "Night " : ""}${l.ferry ? "Ferry" : l.bus ? "Bus" : l.loop ? "Loop" : "Line"} ${l.number}`}</strong>
        ${isEditing ? `<button class="btn dark" data-act="doneEdit">Done</button>` : `<button class="btn ghost" data-act="edit" data-line="${l.id}">Edit</button>`}
        <button class="btn danger" data-act="del" data-line="${l.id}" title="Delete line (half of the vehicles' price back)">✕</button></div>
      ${stopsHtml}
      ${isEditing ? `<div class="row"><button class="btn ghost" data-act="toggleLoop" ${l.stations.length < 3 ? "disabled" : ""}>${l.loop ? "Make it end-to-end" : "Make it a loop"}</button><button class="btn ghost" data-act="reverse">Reverse order</button></div><div class="lineStops">Click stations on the map to add or remove them.</div>` : ""}
      ${l.broken ? `<div class="broken">${icon("alert", 15)} Track is missing between these stations</div>` : ""}
      ${meta}
      ${timetable}
      <div class="vehicles">${vs.map((v) => {
        const m = MODEL[v.type] ?? MODEL.tram;
        const cond = Math.round((v.cond ?? 1) * 100);
        const state = v.broken > 0 ? "broken" : cond < 50 ? "worn" : cond < 75 ? "used" : "";
        return `<button class="veh ${state}" data-act="sell" data-veh="${v.id}" title="${esc(m.name)} (${esc(m.city)}): ${v.broken > 0 ? "BROKEN DOWN" : v.depot ? "waiting in the depot" : `${v.load.length}/${m.cap} aboard`} · condition ${cond}%. Click to sell for ${kr(m.cost / 2)}."><span class="sw" style="background:${m.colors.body};border-color:${m.colors.stripe}"></span>${esc(m.short ?? m.name.split(" ")[0])}<small>${v.broken > 0 ? "💥" : v.depot ? "depot" : `${v.load.length}/${m.cap}`}</small><i class="cond" style="width:${cond}%"></i></button>`;
      }).join("") || `<span class="lineStops">No vehicles yet</span>`}</div>
      <div class="row">
        <button class="btn" data-act="shop" data-line="${l.id}" ${l.broken ? "disabled" : ""}>${icon("cart", 16)} Buy vehicle</button>
        ${vs.length ? (() => { const last = MODEL[vs[vs.length - 1].type] ?? MODEL.tram; return `<button class="btn ghost" data-act="buy" data-type="${last.id}" data-line="${l.id}" ${l.broken || st.money < last.cost ? "disabled" : ""}>+1 ${esc(last.short ?? last.name.split(" ")[0])}<small>${kr(last.cost)}</small></button>`; })() : ""}
        ${(() => { const noDepot = st.depots && !G.depotsFor(st, l).length; return `<button class="btn ghost svc${l.service === false || noDepot ? " off" : ""}" data-act="service" data-line="${l.id}" title="Night service: worn vehicles are fixed at 02:00 in a depot connected to the line, for ${Math.round(G.SERVICE_COST * 100)}% of their price. Off saves money, but worn vehicles break down.">${icon("wrench", 16)} ${noDepot ? "No depot" : l.service === false ? "Off" : "On"}</button>`; })()}
        <button class="btn ghost hrs ${l.hours ?? "all"}" data-act="hours" data-line="${l.id}" title="Service hours: all day, day only (vehicles rest 01:00–05:00 and cost nothing to run), or night only (a night bus, 23:00–05:00)">${icon(l.hours === "night" ? "moon" : "clock", 16)} ${l.hours === "night" ? "Night only" : l.hours === "day" ? "Day only" : "All day"}</button>
        <button class="btn ghost prio${l.priority ? " on" : ""}" data-act="priority" data-line="${l.id}" title="Priority at junctions: other lines give way to this one" aria-label="Priority at junctions">${icon("star", 16)}${l.priority ? " Priority" : ""}</button>
        <button class="btn ghost" data-act="focusLine" data-line="${l.id}" title="Show on the map" aria-label="Show on the map">${icon("search", 16)}</button>
      </div></div>`);
  }
  return parts.join("");
}

function infoHtml() {
  const s = selected && G.headOf(st, selected);
  if (!s) return `<div class="empty">Pick the <b>Look</b> tool and click a station to see who's waiting and to upgrade it.</div>`;
  const lvl = G.stationLevel(s);
  const tier = s.tier ?? 0;
  const next = G.STATION_LEVELS[tier + 1];
  const platforms = G.platformsOf(st, s.id);
  const angry = s.waiting.filter((p) => st.t - p.t0 > lvl.patience * 0.65).length;
  const purposes = { work: 0, home: 0, fun: 0 };
  for (const p of s.waiting) purposes[p.purpose ?? "fun"]++;
  const lineChips = (pid) => st.lines.filter((l) => l.stations.includes(pid)).map((l) => `<span class="chip" style="background:${l.color}">${l.number}</span>`).join("") || `<span class="lineStops">no lines</span>`;
  return `<h3 class="sectionTitle"><span class="rename" data-act="renameStation" data-station="${s.id}" title="Click to rename">${esc(s.name)}</span>${s.under ? ` <span class="tBadge" title="Underground">T</span>` : ""} <span class="tierBadge t${tier}">${lvl.name}</span></h3>
    <div class="kv">
      <span>District</span><b>${esc(DISTRICTS[s.d]?.name ?? "")}</b>
      <span>Waiting now</span><b>${s.waiting.length} / ${lvl.cap}${angry ? ` · ${angry} grumpy` : ""}</b>
      <span>Heading to</span><b class="purposes"><span title="To work">${icon("briefcase", 15)} ${purposes.work}</span><span title="Home">${icon("home", 15)} ${purposes.home}</span><span title="Days out">${icon("ferris", 15)} ${purposes.fun}</span></b>
      <span>People nearby</span><b>${s.res}</b>
      <span>Jobs and sights nearby</span><b>${s.jobs}</b>
      <span>Passengers dropped off</span><b>${s.served}</b>
    </div>
    ${next ? `<div class="upgrade"><b>Upgrade to ${next.name}</b><ul>${next.perks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <button class="btn dark" data-act="upgrade" data-station="${s.id}" ${st.money < next.cost ? "disabled" : ""}>Upgrade · ${kr(next.cost)}</button></div>`
      : `<div class="tip-note">${icon("star", 14)} ${esc(s.name)} is a fully upgraded hub.</div>`}
    ${s.airport ? `<div class="tip-note">${icon("bolt", 14)} ${esc(s.name)}: flights land and take off here. Connect it with a line so travellers can reach town.</div>`
      : st.central === s.id ? `<div class="centralBadge">${icon("star", 15)} Centralen: intercity trains arrive here</div>`
      : (st.mode === "career" || st.mode === "free") ? `<div class="upgrade"><b>Make this your Centralen</b><ul><li>Intercity trains to other cities arrive and leave here</li><li>Pick a well-connected station: travellers ride your lines into town</li></ul><button class="btn" data-act="central" data-station="${s.id}" ${st.money < G.CENTRAL_COST ? "disabled" : ""}>${st.central ? "Move Centralen here" : "Make it Centralen"} · ${kr(G.CENTRAL_COST)}</button></div>` : ""}
    <div class="chartTitle">Platforms <span>${platforms.length}</span></div>
    <div class="platforms">${platforms.map((p) => `<div class="platform"><b>Platform ${p.platform ?? 1}</b>${lineChips(p.id)}</div>`).join("")}</div>
    <div class="tip-note">Busy station? Build a second track alongside and put a station on it right beside this one. It becomes another platform, so lines stop queueing behind each other.</div>
    <div class="row"><button class="btn ghost" data-act="focusStation" data-station="${s.id}">${icon("search", 16)} Show</button><button class="btn danger" data-act="demolish" data-station="${s.id}">Bulldoze station</button></div>`;
}

function statsHtml() {
  const hours = (st.hourly ?? []).slice(-24);
  const maxR = Math.max(1, ...hours.map((h) => h.riders));
  const maxE = Math.max(1, ...hours.map((h) => h.earned));
  const now = G.clock(st);
  const bar = (h, v, max) => {
    const weekend = (h.day - 1) % 7 >= 5;
    const rush = G.phaseOf(h.hour + 0.5, weekend).rush;
    return `<i class="${rush ? "rush" : ""}${h === hours[hours.length - 1] ? " now" : ""}" style="height:${Math.max(3, (v / max) * 100)}%" title="${G.WEEKDAYS[(h.day - 1) % 7].slice(0, 3)} ${String(h.hour).padStart(2, "0")}:00 · ${v.toLocaleString("sv-SE")}"></i>`;
  };
  const today = hours.filter((h) => h.day === now.day);
  const sum = (arr, k) => arr.reduce((a, h) => a + h[k], 0);
  const running = st.vehicles.reduce((a, v) => a + G.VEHICLES[v.type].run, 0) * GAME_HOUR;
  const lastHour = hours.length > 1 ? hours[hours.length - 2] : null;
  return `<div class="kv">
      <span>Riders today</span><b>${sum(today, "riders").toLocaleString("sv-SE")}</b>
      <span>Fares today</span><b>${kr(sum(today, "earned"))}</b>
      <span>Fares last hour</span><b>${lastHour ? kr(lastHour.earned) : "—"}</b>
      <span>Running costs</span><b>${kr(running)}/hour</b>
      <span>Changes between lines</span><b>${(st.transfers ?? 0).toLocaleString("sv-SE")}</b>
      <span>Gave up waiting</span><b>${st.gaveUp.toLocaleString("sv-SE")}</b>
      <span>Network</span><b>${st.lines.length} lines · ${st.vehicles.length} vehicles · ${new Set(st.stations.map((s) => s.group ?? s.id)).size} stations</b>
    </div>
    <div class="chartTitle">Riders per hour <span>last 24 h</span></div>
    <div class="bars">${hours.map((h) => bar(h, h.riders, maxR)).join("") || '<span class="lineStops">Run a line for a while to see the pattern.</span>'}</div>
    <div class="chartTitle">Fares per hour <span>last 24 h</span></div>
    <div class="bars">${hours.map((h) => bar(h, h.earned, maxE)).join("")}</div>
    <div class="tip-note">Weekdays peak around 08:00 and 17:00. Weekends are calmer mornings and busy afternoons to the parks, the old town and the sights. Running costs keep ticking at night, so don't over-buy.</div>`;
}

// ---------------------------------------------------------------- city: ticket prices and events
const pct = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v * 100))}%`;
const whenOf = (t) => { const c = G.timeOf({ t }); return `${G.WEEKDAYS[c.weekday].slice(0, 3)} ${String(Math.floor(c.hour)).padStart(2, "0")}:00`; };
const hoursText = (s) => { const h = s / GAME_HOUR; return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h >= 36 ? `${Math.round(h / 24)} days` : `${Math.round(h)} h`; };
/** Is any running line stopping in this district? */
const servedDistrict = (d) => st.lines.some((l) => !l.broken && st.vehicles.some((v) => v.line === l.id) && l.stations.some((id) => G.stationById(st, id)?.d === d));

/** What the current prices do over a whole day, compared with standard fares. */
function priceForecast(p) {
  const c = G.clock(st);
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
  const going = live && st.t < e.end;
  let status, body = "";
  if (e.done) status = e.success ? (e.reward ? `<span class="ok">✓ Bonus ${kr(e.reward)}</span>` : `<span class="ok">✓ Over</span>`) : `<span class="bad">✗ ${e.served}/${e.target} fans made it</span>`;
  else if (going) status = `<span class="liveTag">LIVE</span> ends in ${hoursText(e.end - st.t)}`;
  else if (live) status = `Fans heading home`;
  else status = `${whenOf(e.start)} · in ${hoursText(e.start - st.t)}`;
  if (e.slow) body = `<p>Vehicles run ${Math.round((1 - e.slow) * 100)}% slower. More people leave the car at home (+${Math.round((e.demand - 1) * 100)}% riders).</p>`;
  else {
    const f = Math.min(1, e.served / e.target);
    body = `<p>Bring <b>${e.target}</b> fans to ${esc(dname)} stations${e.reward ? ` for a <b>${kr(e.reward)}</b> city bonus` : ""}. Everyone takes the tram home afterwards too.</p>
      ${e.started || e.done ? `<div class="evBar"><i style="width:${f * 100}%"></i><span>${e.served} / ${e.target} fans</span></div>` : ""}
      ${!e.done && !servedDistrict(e.district) ? `<div class="broken">${icon("alert", 15)} No running line reaches ${esc(dname)} yet</div>` : ""}`;
  }
  return `<div class="evCard${going ? " live" : ""}${e.done ? " past" : ""}">
    <div class="evHead"><span class="evEmoji">${e.emoji}</span><strong>${esc(e.title)}</strong>${type?.venue && !e.done ? `<button class="btn ghost" data-act="focusEvent" data-event="${e.uid}" title="Show on the map" aria-label="Show on the map">${icon("search", 16)}</button>` : ""}</div>
    <div class="evWhen">${status}</div>${e.done ? "" : body}</div>`;
}

// ---------------------------------------------------------------- your Sweden: links to other cities
const cityKey = (id) => `${keyFor("career")}.city.${id}`;
const hasOffice = (id) => id === st.city || (() => { try { return !!localStorage.getItem(cityKey(id)); } catch { return false; } })();
/** A tiny map of Sweden with the three cities and your links. */
function swedenSvg() {
  const here = G.CITY;
  const dots = G.CITY_LIST.map((c) => `<g class="rc${c.id === here.id ? " here" : hasOffice(c.id) ? " office" : ""}"><circle cx="${c.region.x}" cy="${c.region.y}" r="${c.id === here.id ? 3.4 : 2.6}"/><text x="${c.region.x + (c.region.x > 50 ? -4 : 4)}" y="${c.region.y + 1.2}" text-anchor="${c.region.x > 50 ? "end" : "start"}">${esc(c.name)}</text></g>`).join("");
  const lines = (st.links ?? []).map((l) => { const b = G.CITIES[l.to].region; return `<line class="rl ${l.mode}" x1="${here.region.x}" y1="${here.region.y}" x2="${b.x}" y2="${b.y}"/>`; }).join("");
  return `<svg class="sweden" viewBox="0 0 100 100" aria-label="Map of your cities"><path class="land" d="M62 2 L74 4 L80 14 L76 26 L82 34 L80 44 L74 52 L66 56 L58 64 L50 72 L44 82 L42 92 L36 98 L30 96 L28 88 L22 78 L20 68 L26 60 L34 52 L40 40 L46 28 L52 16 Z"/>${lines}${dots}</svg>`;
}
function regionHtml() {
  if (st.mode !== "career" && st.mode !== "free") return "";
  const central = G.terminalOf(st, "rail"), airport = G.terminalOf(st, "air");
  const apCheck = G.canBuildAirport(st);
  const rows = G.CITY_LIST.filter((c) => c.id !== G.CITY.id).map((c) => {
    const km = G.CITY_KM[G.CITY.id]?.[c.id] ?? 0;
    const modeRow = (mode) => {
      const m = G.LINK_MODES[mode];
      const l = (st.links ?? []).find((q) => q.to === c.id && q.mode === mode);
      if (l) return `<div class="linkRow"><span>${icon(mode === "air" ? "bolt" : "tram", 15)} ${m.name}</span><span class="svc"><button class="knob small" data-act="svc" data-link="${l.id}" data-d="-1" aria-label="One fewer">−</button><b>${l.services} ${m.unit}${l.services === 1 ? "" : "s"}</b><button class="knob small" data-act="svc" data-link="${l.id}" data-d="1" aria-label="One more">+</button></span><small>${(l.carried ?? 0).toLocaleString("sv-SE")} travellers</small></div>`;
      const chk = G.canOpenLink(st, c.id, mode);
      return `<div class="linkRow"><span>${icon(mode === "air" ? "bolt" : "tram", 15)} ${m.name}</span><button class="btn ${chk.ok ? "" : "ghost"}" data-act="openLink" data-to="${c.id}" data-mode="${mode}" ${chk.ok ? "" : "disabled"} title="${esc(chk.reason ?? "")}">Open · ${kr(G.linkCost(st, c.id, mode) + m.service)}</button>${chk.ok ? "" : `<small>${esc(chk.reason)}</small>`}</div>`;
    };
    const linked = (st.links ?? []).some((q) => q.to === c.id);
    const office = st.mode === "career" && linked ? `<button class="btn dark" data-act="visit" data-city="${c.id}">${hasOffice(c.id) ? `Go to ${esc(c.name)}` : `Open operations in ${esc(c.name)}`}</button>` : "";
    return `<div class="cityRow"><div class="cityRowHead"><b>${esc(c.name)}</b><small>${km} km</small>${office}</div>${modeRow("rail")}${modeRow("air")}</div>`;
  }).join("");
  return `<div class="chartTitle">Your Sweden <span>intercity</span></div>
    <div class="regionBox">${swedenSvg()}
      <div class="terminals">
        <div>${icon("star", 15)} Centralen: <b>${central ? esc(central.name) : "not chosen"}</b>${central ? "" : " <small>(pick a station in the Station tab)</small>"}</div>
        <div>${icon("bolt", 15)} Airport: ${airport ? `<b>${esc(airport.name)}</b>` : `<button class="btn ${apCheck.ok ? "" : "ghost"}" data-act="airport" ${apCheck.ok ? "" : "disabled"} title="${esc(apCheck.reason ?? "")}">Build ${esc(G.CITY.airport?.name ?? "airport")} · ${kr(G.AIRPORT_COST)}</button>${apCheck.ok ? "" : ` <small>${esc(apCheck.reason)}</small>`}`}</div>
        ${st.intercityEarned ? `<div>${icon("coin", 15)} Intercity fares so far: <b>${kr(st.intercityEarned)}</b></div>` : ""}
      </div>
    </div>
    ${rows}`;
}
/** Switch to (or open) another city in this career. The bank moves with you. */
function visitCity(id) {
  if (st.mode !== "career" || id === st.city) return;
  const bank = st.money, from = st.city, era = st.era, trust = st.trust;
  const mirror = (st.links ?? []).filter((l) => l.to === id).map((l, k) => ({ id: k + 1, to: from, mode: l.mode, services: l.services, carried: 0, opened: 0 }));
  try { localStorage.setItem(cityKey(from), G.serialize(st)); } catch {}
  let next = null, fresh = false;
  try { const raw = localStorage.getItem(cityKey(id)); if (raw) { next = G.deserialize(raw); localStorage.removeItem(cityKey(id)); } } catch {}
  if (!next) {
    next = Modes.startMode("career", { city: id });
    next.era = era; next.trust = trust; next.links = mirror; next.nextLink = mirror.length;
    fresh = true;
  }
  next.money = bank;
  startGame(next, true);
  save();
  toast("🧳", fresh ? `Welcome to ${G.CITY.name}!` : `Back in ${G.CITY.name}`, fresh ? `A new office, three districts to start. Your bank came with you: ${kr(bank)}.` : `Bank: ${kr(bank)}`);
  if (fresh) news(`The company opens an office in ${G.CITY.name}. Locals wonder what all the fuss is about.`);
}

/** How people get around: the share of trips possible without a car, and the trips that still need one. */
let trafficView = false;
function toggleTrafficView(on = !trafficView) {
  trafficView = on;
  R.setTrafficView(on);
  play("click");
  flashHint(on ? "Traffic on the map: amber streets are busy, red ones jammed. Press T again to hide it." : "Traffic view off.");
  renderPanel();
}
function tripsHtml() {
  const t = st.tripStats;
  if (!t) return "";
  const seg = (k, cls, label) => (t[k] > 0.005 ? `<span class="${cls}" style="flex:${t[k]}" title="${label}: ${Math.round(t[k] * 100)}%"></span>` : "");
  const served = (d) => st.stations.some((q) => q.d === d);
  const why = (q) => q.changes == null ? (!served(q.a) ? `no stop in ${esc(q.from)}` : !served(q.b) ? `no stop in ${esc(q.to)}` : "not connected")
    : q.changes > 0 ? `${q.changes} change${q.changes > 1 ? "s" : ""}, few stops nearby` : "too few stops nearby";
  const list = G.carTrips(st, 5);
  const era = st.mode === "career" ? st.era ?? 1 : 4;
  const drive = era === 1 ? "go by horse and cart" : "drive";
  return `<div class="tripsBox">
      <div class="chartTitle">Getting around <span>${t.trips.toLocaleString("sv-SE")} trips a day</span></div>
      <button class="btn ${trafficView ? "dark" : "ghost"} trafficBtn" data-act="trafficView" type="button">${trafficView ? "Hide traffic" : "Show traffic on the map"} <kbd>T</kbd></button>
      <div class="carFree"><b>${Math.round(t.carFree * 100)}%</b><span>of trips possible without a car<small>walking, cycling, or on your network (short walks between stops count)</small></span></div>
      <div class="tripBar">${seg("walk", "walk", "Walk")}${seg("bike", "bike", "Bike")}${seg("transit", "ride", "Your network")}${seg("car", "car", era === 1 ? "Horse and cart" : "Car")}${seg("stranded", "stuck", "Can't make the trip")}</div>
      <div class="exhaust">${t.horses ? "No exhaust yet: the wagons are pulled by horses." : `Exhaust from cars and lorries: <b>${(t.co2 ?? 0).toFixed(1)} t CO₂</b> a day`}</div>
      <div class="modeKey"><span class="walk">Walk</span><span class="bike">Bike</span><span class="ride">Your network</span><span class="car">${era === 1 ? "Horse and cart" : "Car"}</span><span class="stuck">Can't go</span></div>
      ${list.length ? `<div class="chartTitle">Trips that still need a car <span>connect these next</span></div>
      ${list.map((q) => `<div class="tripRow"><div><b>${esc(q.from)} → ${esc(q.to)}</b><small>${q.need.toLocaleString("sv-SE")} a day ${drive} or stay home · ${why(q)}</small></div><button class="btn ghost" data-act="showTrip" data-a="${q.a}" data-b="${q.b}" type="button">Show</button></div>`).join("")}` : `<div class="empty">Every trip in the city can be made without a car. Lagom perfect.</div>`}
    </div>`;
}
/** The city's people: who can make their trip without a car, and who can't yet. */
const MODE_ICON = { walk: "🚶", bike: "🚲", ride: "🚋", car: "🚗", stuck: "🏠" };
function peopleHtml() {
  const list = st.residents ?? [];
  if (!list.length) return "";
  const order = { stuck: 0, car: 1, bike: 2, ride: 3, walk: 4 };
  const era = st.mode === "career" ? st.era ?? 1 : 4;
  const free = list.filter((p) => ["walk", "ride", "bike"].includes(p.mode)).length;
  const helpable = (p) => (p.mode === "car" || p.mode === "stuck" ? 2 - (p.near ?? 0) : 3);
  const rows = [...list].sort((a, b) => helpable(a) - helpable(b) || (order[a.mode] ?? 5) - (order[b.mode] ?? 5) || (b.switched ?? 0) - (a.switched ?? 0)).slice(0, peopleOpen ? list.length : 6).map((p) => {
    const icon = p.mode === "car" && era === 1 ? "🐴" : MODE_ICON[p.mode] ?? "🙂";
    const mins = p.minutes ? ` · ${p.minutes} min` : "";
    return `<div class="personRow ${p.mode}"><span class="pIcon" aria-hidden="true">${icon}</span><div><b>${esc(p.name)} <small>from ${esc(DISTRICTS[p.a]?.name ?? "")}</small></b><small>${esc(p.text)}${mins}${p.why && (p.mode === "car" || p.mode === "stuck") ? ` · ${esc(p.why)}` : ""}</small></div><button class="btn ghost" data-act="showPerson" data-person="${p.id}" type="button" aria-label="Show ${esc(p.name)}'s trip">Show</button></div>`;
  }).join("");
  return `<div class="tripsBox">
      <div class="chartTitle">The people <span>${free} of ${list.length} get there without a car</span></div>
      ${rows}
      ${list.length > 6 ? `<button class="linkBtn" data-act="morePeople" type="button">${peopleOpen ? "Show fewer" : `Show all ${list.length}`}</button>` : ""}
    </div>`;
}
let peopleOpen = false;
function cityHtml() {
  const p = { ...G.DEFAULT_PRICING, ...(st.pricing ?? {}) };
  const fc = priceForecast(p);
  const ticket = Math.round(36 * fc.now.fareMult);
  const evs = st.happenings ?? [];
  const active = evs.filter((e) => e.started && !e.done);
  const coming = evs.filter((e) => !e.started).sort((a, b) => a.start - b.start);
  const past = evs.filter((e) => e.done).reverse();
  return `${tripsHtml()}${peopleHtml()}${regionHtml()}<div class="priceBox">
      <div class="chartTitle">Ticket prices <span>typical ride now ${kr(ticket)}</span></div>
      <label class="slider"><span>Base fare</span><input type="range" min="50" max="200" step="5" value="${Math.round(p.fare * 100)}" data-price="fare"><b>${Math.round(p.fare * 100)}%</b></label>
      <label class="slider"><span>Rush-hour extra</span><input type="range" min="0" max="60" step="5" value="${Math.round(p.peak * 100)}" data-price="peak"><b>+${Math.round(p.peak * 100)}%</b></label>
      <label class="toggle"><input type="checkbox" data-price="night" ${p.night ? "checked" : ""}><span>Cheap night tickets <small>−40% after 22:00, more night owls</small></span></label>
      <div class="forecast"><div><small>Riders per day</small><b class="${fc.riders < -0.02 ? "down" : fc.riders > 0.02 ? "up" : ""}">${pct(fc.riders)}</b></div><div><small>Fare income per day</small><b class="${fc.income < -0.02 ? "down" : fc.income > 0.02 ? "up" : ""}">${pct(fc.income)}</b></div></div>
      <div class="tip-note">Compared with standard fares, on an uncrowded network. Raise prices when trams are packed and people give up. Lower them to fill empty seats and reach goals faster.${p.fare !== 1 || p.peak || p.night ? ` <button class="linkBtn" data-act="resetPrices">Back to standard</button>` : ""}</div>
    </div>
    <div class="chartTitle">City events <span>the paper announces them each morning</span></div>
    ${active.map(eventCard).join("")}${coming.map(eventCard).join("")}
    ${!active.length && !coming.length ? `<div class="empty">Nothing on yet. Concerts, derbies, markets and festivals get booked in districts your lines reach. Watch the morning paper.</div>` : ""}
    ${past.length ? `<div class="chartTitle">Earlier <span></span></div>${past.map(eventCard).join("")}` : ""}`;
}

$("tabBody").addEventListener("input", (e) => {
  const el = e.target.closest("[data-price]");
  if (!el || !st) return;
  const k = el.dataset.price;
  G.setPricing(st, { [k]: k === "night" ? el.checked : Number(el.value) / 100 });
  // update the readouts in place so the slider keeps its grip
  const p = st.pricing, fc = priceForecast(p);
  const row = el.closest(".slider");
  if (row) row.querySelector("b").textContent = k === "fare" ? `${Math.round(p.fare * 100)}%` : `+${Math.round(p.peak * 100)}%`;
  const box = $("tabBody").querySelector(".forecast");
  if (box) {
    const [r, i] = box.querySelectorAll("b");
    r.textContent = pct(fc.riders); r.className = fc.riders < -0.02 ? "down" : fc.riders > 0.02 ? "up" : "";
    i.textContent = pct(fc.income); i.className = fc.income < -0.02 ? "down" : fc.income > 0.02 ? "up" : "";
  }
  const t = $("tabBody").querySelector(".priceBox .chartTitle span");
  if (t) t.textContent = `typical ride now ${kr(Math.round(36 * fc.now.fareMult))}`;
});
$("tabBody").addEventListener("change", (e) => {
  if (e.target.closest("[data-price]")) { play("click"); save(); }
  const tt = e.target.closest("[data-headway]");
  if (tt) {
    checkpoint("timetable");
    const r = G.setHeadway(st, Number(tt.dataset.headway), Number(tt.value));
    play("click");
    flashHint(Number(tt.value) ? `Line timetable: every ${tt.value} min. That needs ${r.needed} vehicle${r.needed === 1 ? "" : "s"}. Vehicles wait at the ends to keep even gaps.` : "Timetable off: vehicles leave as soon as they're ready.");
    renderPanel();
  }
});

/** Emoji pins over event venues: what's coming, what's on. */
const eventMarks = new Map();
function syncEventMarkers() {
  const venues = new Map(R.festVenues().map((v) => [v.uid, v]));
  const show = (st.happenings ?? []).filter((e) => e.district && !e.done && e.start - st.t < 24 * GAME_HOUR);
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
      $("labels").appendChild(el);
      eventMarks.set(e.uid, el);
    }
    const p = R.project(v.x, v.y, 2.2);
    if (!p.visible) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    const going = e.started && st.t < e.end;
    const text = going ? `${e.served}/${e.target}` : e.started ? "going home" : `in ${hoursText(e.start - st.t)}`;
    const html = `<span class="em">${e.emoji}</span><span>${text}</span>`;
    el.classList.toggle("live", going);
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }
  for (const q of (st.requests ?? []).filter((r) => r.state === "open" && r.kind === "place")) {
    const uid = "r" + q.id;
    keep.add(uid);
    let el = eventMarks.get(uid);
    if (!el) {
      el = document.createElement("button");
      el.className = "evMark req";
      el.type = "button";
      el.addEventListener("click", () => setTab("goals"));
      $("labels").appendChild(el);
      eventMarks.set(uid, el);
    }
    const p = R.project(q.x, q.y, 1.6);
    if (!p.visible) { el.style.display = "none"; continue; }
    el.style.display = "";
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    const html = `<span class="em">${q.emoji}</span><span>${hoursText(q.deadline - st.t)}</span>`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }
  for (const [uid, el] of eventMarks) if (!keep.has(uid)) { el.remove(); eventMarks.delete(uid); }
  $("cityDot").hidden = !(st.happenings ?? []).some((e) => e.started && !e.done && st.t < e.end);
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
    if (keep && v && v !== current) { checkpoint("rename"); apply(v); play("click"); syncLabels(true); }
    renderPanel();
  };
  input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); });
  input.addEventListener("blur", () => finish(true));
}
$("tabBody").addEventListener("click", (e) => {
  const rn = e.target.closest(".rename[data-act]");
  if (rn && st) {
    if (rn.dataset.act === "renameLine") { const l = G.lineById(st, Number(rn.dataset.line)); if (l) renameInPlace(rn, l.name ?? `Line ${l.number}`, (v) => (l.name = v)); }
    else { const s = G.headOf(st, Number(rn.dataset.station)); if (s) renameInPlace(rn, s.name, (v) => { for (const q of G.platformsOf(st, s.id)) q.name = v; }); }
    return;
  }
}, true);
$("tabBody").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]");
  if (!b || !st) return;
  const act = b.dataset.act;
  if (act === "create") finishLine(false);
  else if (act === "loop") finishLine(true);
  else if (act === "cancel") { lineDraft = []; setTool("look"); }
  else if (act === "edit") startEdit(Number(b.dataset.line));
  else if (act === "doneEdit") setTool("look");
  else if (act === "dropStop") toggleInLine(Number(b.dataset.station));
  else if (act === "toggleLoop") { const l = G.lineById(st, editing); if (l) applyEdit(l.stations, !l.loop, "loop change"); }
  else if (act === "reverse") { const l = G.lineById(st, editing); if (l) applyEdit([...l.stations].reverse(), l.loop, "reverse line"); }
  else if (act === "buy") {
    checkpoint("buy vehicle");
    const res = G.buyVehicle(st, Number(b.dataset.line), b.dataset.type);
    if (res.ok) play("buy"); else { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
  } else if (act === "shop") shopCard(Number(b.dataset.line));
  else if (act === "sell") { checkpoint("sell vehicle"); G.sellVehicle(st, Number(b.dataset.veh)); play("bulldoze"); }
  else if (act === "del") { checkpoint("delete line"); G.deleteLine(st, Number(b.dataset.line)); if (editing === Number(b.dataset.line)) setTool("look"); play("bulldoze"); R.rebuildStations(); }
  else if (act === "upgrade") {
    checkpoint("station upgrade");
    const res = G.upgradeStation(st, Number(b.dataset.station));
    if (res.ok) { play("goal"); R.rebuildStations(); R.popStation(G.groupOf(st, Number(b.dataset.station))); toast(res.level.name === "Hub" ? "⭐" : "🏛️", `${G.headOf(st, Number(b.dataset.station)).name} is now a ${res.level.name}`, res.level.perks[0]); }
    else { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); }
  } else if (act === "focusStation") { const s = G.stationById(st, Number(b.dataset.station)); if (s) R.flyTo(s.x, s.y, 9); }
  else if (act === "focusLine") {
    const l = G.lineById(st, Number(b.dataset.line));
    if (l?.path) {
      const xs = l.path.map((p) => p[0]), ys = l.path.map((p) => p[1]);
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      R.flyTo((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, Math.max(10, span * 1.4));
    }
  } else if (act === "central") {
    checkpoint("centralen");
    const r = G.setCentral(st, Number(b.dataset.station));
    if (r.ok) { play("goal"); R.rebuildStations(); toast("🚉", `${r.station.name} is your Centralen`, "Open intercity rail in the City tab"); } else { history.pop(); updateUndoButtons(); play("error"); flashHint(r.reason); }
  } else if (act === "airport") {
    checkpoint("airport");
    const r = G.buildAirport(st);
    if (r.ok) { play("goal"); R.rebuildTrack(); R.rebuildStations(); markBuildings(true); syncLabels(true); R.flyTo(G.CITY.airport.x + 3, G.CITY.airport.y, 14); toast("✈️", `${r.station.name} is open`, "Connect it with a line, then open flights"); } else { history.pop(); updateUndoButtons(); play("error"); flashHint(r.reason); }
  } else if (act === "openLink") {
    checkpoint("intercity");
    const r = G.openLink(st, b.dataset.to, b.dataset.mode);
    if (r.ok) { play("goal"); toast(b.dataset.mode === "air" ? "✈️" : "🚄", `${G.LINK_MODES[b.dataset.mode].name} to ${G.CITIES[b.dataset.to].name}`, "Travellers will start arriving at your terminal"); news(`New ${b.dataset.mode === "air" ? "flights" : "trains"} to ${G.CITIES[b.dataset.to].name}! The whole city wants a ticket.`); } else { history.pop(); updateUndoButtons(); play("error"); flashHint(r.reason); }
  } else if (act === "svc") {
    const r = G.setServices(st, Number(b.dataset.link), Number(b.dataset.d));
    if (r.ok) play(Number(b.dataset.d) > 0 ? "buy" : "click"); else { play("error"); flashHint(r.reason); }
  } else if (act === "visit") {
    visitCity(b.dataset.city);
    return;
  } else if (act === "priority") {
    const l = G.lineById(st, Number(b.dataset.line));
    if (l) { l.priority = !l.priority; play("click"); flashHint(l.priority ? `Line ${l.number} has priority: other lines give way to it at junctions.` : `Line ${l.number} queues like everyone else at junctions.`); }
  } else if (act === "matchFleet") {
    checkpoint("match fleet");
    const r = G.matchFleet(st, Number(b.dataset.line));
    if (r.bought || r.sold) play(r.bought ? "buy" : "bulldoze");
    flashHint(r.reason ? `Bought ${r.bought}, then: ${r.reason}` : r.bought ? `Bought ${r.bought} vehicle${r.bought === 1 ? "" : "s"} for the timetable.` : `Sold ${r.sold} spare vehicle${r.sold === 1 ? "" : "s"}.`);
  } else if (act === "hours") {
    const l = G.lineById(st, Number(b.dataset.line));
    if (l) {
      const next = { all: "day", day: "night", night: "all" }[l.hours ?? "all"];
      G.setLineHours(st, l.id, next);
      play("click");
      flashHint(next === "day" ? `Line ${l.number} rests from 01:00 to 05:00: no running costs, but night owls can't use it.` : next === "night" ? `Line ${l.number} is now a night line: it runs from 23:00 to 05:00 only.` : `Line ${l.number} runs all day and all night.`);
    }
  } else if (act === "service") {
    const l = G.lineById(st, Number(b.dataset.line));
    if (l) { l.service = l.service === false; play("click"); flashHint(l.service ? `Night service on for line ${l.number}: worn vehicles get fixed at 02:00.` : `Night service off for line ${l.number}: cheaper, but worn vehicles will break down.`); }
  } else if (act === "focusReq") {
    const q = st.requests?.find((r) => r.id === Number(b.dataset.req));
    if (q?.kind === "place") R.flyTo(q.x, q.y, 10);
    else if (q?.kind === "traffic" || q?.kind === "carfree") { const c = G.DISTRICT_CENTERS[q.d]; if (c) R.flyTo(c.x, c.y, 16); if (q.kind === "carfree") setTool("streets"); }
    else if (q) { const a = G.DISTRICT_CENTERS[q.a], c = G.DISTRICT_CENTERS[q.b]; R.flyTo((a.x + c.x) / 2, (a.y + c.y) / 2, 40); }
  } else if (act === "showTrip") {
    const a = G.DISTRICT_CENTERS[b.dataset.a], c = G.DISTRICT_CENTERS[b.dataset.b];
    if (a && c) { R.flyTo((a.x + c.x) / 2, (a.y + c.y) / 2, Math.max(14, (Math.abs(a.x - c.x) + Math.abs(a.y - c.y)) * 0.9)); R.showTrip(a.x, a.y, c.x, c.y); }
    play("click");
  } else if (act === "showPerson") {
    const p = st.residents?.find((q) => q.id === Number(b.dataset.person));
    if (p) { R.flyTo((p.hx + p.dx) / 2, (p.hy + p.dy) / 2, Math.max(12, (Math.abs(p.hx - p.dx) + Math.abs(p.hy - p.dy)) * 0.9)); R.showTrip(p.hx, p.hy, p.dx, p.dy); }
    play("click");
  } else if (act === "morePeople") {
    peopleOpen = !peopleOpen;
    play("click");
  } else if (act === "trafficView") {
    toggleTrafficView();
  } else if (act === "resetPrices") { G.setPricing(st, { ...G.DEFAULT_PRICING }); play("click"); }
  else if (act === "focusEvent") {
    const ev = st.happenings?.find((q) => q.uid === Number(b.dataset.event));
    const v = R.festVenues().find((q) => q.uid === ev?.uid) ?? (() => { const t = G.EVENT_TYPES.find((q) => q.id === ev?.type); return t?.venue ? { x: t.venue[0], y: t.venue[1] } : null; })();
    if (v) R.flyTo(v.x, v.y, 9);
  } else if (act === "demolish") {
    const s = G.stationById(st, Number(b.dataset.station));
    if (s) for (const p of G.platformsOf(st, s.id)) doBulldoze({ x: p.x, y: p.y }, null);
  }
  renderPanel();
  updateHud(true);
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
  document.body.classList.remove("in-cab");
}
function toggleCab() {
  const f = R.following;
  if (!f) return;
  R.setCab(!f.cab);
  play(f.cab ? "click" : "ding");
  document.body.classList.toggle("in-cab", !f.cab);
  $("cabHud").hidden = f.cab;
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
  const nextText = next ? `${atStop ? "At" : "Next"}: ${esc(next.name)}` : "";
  const html = `<span class="chip" style="background:${l?.color}">${l?.number ?? "?"}</span>
    <div class="fbMain"><b>${esc(m.name)}</b><small>${esc(m.city)} · ${v.load.length}/${m.cap} aboard · ${kmh} km/h</small></div>
    <div class="fbNext">${nextText}</div>
    <button class="btn ${f.cab ? "" : "dark"}" data-fact="cab" type="button">${f.cab ? icon("map", 17) + " Map view" : icon("camera", 17) + " Cab view"} <kbd>C</kbd></button>
    <button class="btn ghost" data-fact="stop" type="button" title="Stop following (Esc)">✕</button>`;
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
  if (b.dataset.fact === "cab") toggleCab(); else stopFollow();
});

// ---------------------------------------------------------------- problems: see what's wrong, fly to it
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
      toast("⛴️", `Water between ${DISTRICTS[wet.from].name} and ${DISTRICTS[wet.to].name}?`, "A ferry needs no bridge: press 8 twice for a pier on each shore, then link them with the Line tool.");
    }
  }
  const serious = problems.list.filter((q) => q.sev >= 1.5).length;
  const badge = $("problemCount");
  badge.textContent = serious;
  badge.hidden = !serious;
  R.setOverlay(showProblems ? problems : null);
  if (!showProblems) return;
  const items = problems.list.slice(0, 6).map((q, k) => {
    const ico = icon({ station: "people", line: "tram", unserved: "home", breakdown: "alert", worn: "wrench", depot: "depot", junction: "route", desire: "line" }[q.kind] ?? "alert", 18);
    const row = `<button class="probRow sev${q.sev >= 2 ? 2 : q.sev >= 1.2 ? 1 : 0}" data-k="${k}" type="button"><span class="pi">${ico}</span><span><b>${esc(q.text)}</b><small>${esc(q.fix)}</small></span></button>`;
    if (!q.buy) return row;
    const m = MODEL[q.buy.type];
    return `<div class="probItem">${row}<button class="probBuy" data-buy="${k}" type="button" title="Buy ${q.buy.n} × ${esc(m?.name ?? q.buy.type)} for line ${G.lineById(st, q.buy.line)?.number ?? ""}">Buy ${q.buy.n} · ${krShort(q.buy.cost)}</button></div>`;
  }).join("");
  $("problemList").innerHTML = items || '<p class="probNone">All good! Nobody is stuck, full or forgotten. 🎉</p>';
}
$("problemList").addEventListener("click", (e) => {
  const fix = e.target.closest(".probBuy");
  const fq = fix && problems?.list[Number(fix.dataset.buy)];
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
  R.flyTo(q.x, q.y, q.kind === "desire" ? 34 : 12);
  if (q.kind === "station") { selected = q.id; setTab("info"); }
  if (q.kind === "line") setTab("lines");
});
$("problemClose").addEventListener("click", () => toggleProblems(false));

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
    html = `<span class="mbEmoji">${s.challenge.emoji}</span><div class="mbMain"><b>${esc(s.challenge.title)}</b><div class="evBar"><i style="width:${s.progress * 100}%"></i><span>${esc(s.label)}</span></div></div>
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
    const html = `${s.under ? '<span class="t">T</span>' : ""}${esc(s.name)}${platforms.length > 1 ? `<span class="p">${platforms.length} pl</span>` : ""}<span class="w${n > cap * 0.55 ? " hot" : ""}">${n}</span>`;
    if (el._html !== html) { el.innerHTML = html; el._html = html; }
  }
}

function floatAt(stationId, cls, text) {
  const s = G.headOf(st, stationId);
  if (!s) return;
  const p = R.project(s.x, s.y, 1.25);
  if (!p.visible) return;
  const el = document.createElement("div");
  el.className = cls;
  el.textContent = text;
  el.style.left = p.x + "px";
  el.style.top = p.y + "px";
  $("labels").appendChild(el);
  setTimeout(() => el.remove(), cls.startsWith("coin") ? 1500 : 2700);
}

// ---------------------------------------------------------------- HUD
let lastMoney = null, shownSeason = null;
function updateHud(force = false) {
  if (!st) return;
  const m = Math.round(st.money);
  if (force || m !== lastMoney) {
    $("money").textContent = krShort(m);
    $("moneyStat").title = `Bank balance: ${kr(m)}. Below it, the change over the last game hour.`;
    $("moneyStat").classList.toggle("debt", m < 0);
    if (lastMoney !== null && m > lastMoney + 50) {
      $("moneyStat").classList.remove("bump");
      void $("moneyStat").offsetWidth;
      $("moneyStat").classList.add("bump");
    }
    lastMoney = m;
  }
  // trend: change over the last game hour
  moneyTrail.push([st.t, st.money]);
  while (moneyTrail.length > 2 && moneyTrail[0][0] < st.t - GAME_HOUR) moneyTrail.shift();
  const delta = moneyTrail.length > 1 ? st.money - moneyTrail[0][1] : 0;
  const tr = $("trend");
  tr.textContent = moneyTrail.length > 1 ? (Math.abs(delta) >= 1e5 ? `${delta >= 0 ? "+" : ""}${krShort(delta)}/h` : `${signedKr(delta)}/h`) : "";
  tr.className = delta >= 0 ? "up" : "down";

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
  $("riders").textContent = st.delivered.toLocaleString("sv-SE");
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
function chron(icon, text) {
  if (!st || st.backdrop) return;
  const c = G.timeOf(st);
  const date = st.mode === "career" ? `${G.MONTHS[G.monthOf(st)]} ${G.yearOf(st)}` : `Day ${c.day}`;
  st.chronicle = [...(st.chronicle ?? []), { t: st.t, date, icon, text }].slice(-300);
}
function chronicleCard(back = () => {}) {
  const list = [...(st.chronicle ?? [])].reverse();
  const paper = G.CITY.paper ?? `${G.CITY.name}s Kuriren`;
  const rows = list.length ? list.map((e) => `<div class="chronRow"><span class="cIcon" aria-hidden="true">${e.icon}</span><div><small>${esc(e.date)}</small><p>${esc(e.text)}</p></div></div>`).join("") : `<p class="muted">Nothing in the archive yet. Build your first line and make the news!</p>`;
  showCard(`<div class="chronHead"><h2>${esc(paper)}</h2><span>The archive · ${list.length} headline${list.length === 1 ? "" : "s"}</span></div><div class="chronList">${rows}</div>`, [{ label: "Close", cls: "dark", do: back }], back);
}

// ---------------------------------------------------------------- the finale and the city portrait
function careerStats() {
  const free = (st.residents ?? []).filter((p) => ["walk", "ride", "bike"].includes(p.mode)).length;
  const best = (st.weeks ?? []).reduce((a, w) => (!a || w.grade < a ? w.grade : a), null);
  return [
    ["Riders, all told", st.delivered.toLocaleString("sv-SE")],
    ["Lines", String(st.lines.length)],
    ["Stations", String(st.stations.filter(G.isHead).length)],
    ["Vehicles", String(st.vehicles.length)],
    ["Districts", `${st.open?.length ?? 0} of ${Object.keys(DISTRICTS).length}`],
    ["Trips without a car", `${Math.round((st.tripStats?.carFree ?? 0) * 100)}%`],
    ["People who don't need a car", `${free} of ${(st.residents ?? []).length}`],
    ["Best week", best ?? "—"],
  ];
}
function finaleCard() {
  play("goal");
  const city = G.CITY.name;
  chron("🏁", `A century of transit: ${city} from the first electric trams of 1904 to Spårväg City.`);
  const stats = careerStats().map(([k, v]) => `<div class="wk"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("");
  showCard(`<h2>🏁 ${esc(city)}, 1904 to today</h2><p>From the first electric trams through the T-bana, Dagen H and the car boom to Spårväg City: you built ${esc(city)}'s network for a century. The council has run out of eras to give you.</p>
    <div class="wkGrid">${stats}</div>
    <p class="muted">Keep building as long as you like. New long goals are in the Goals tab.</p>`, [
    { label: "City portrait", cls: "ghost", do: () => { cityPortrait(); setTimeout(finaleCard, 400); } },
    { label: "The chronicle", cls: "ghost", do: () => chronicleCard(() => finaleCard()) },
    { label: "Keep building", cls: "dark", do: () => {} },
  ], () => {});
}
/** A picture of the city with its stats, saved as a PNG. */
function cityPortrait() {
  let shot;
  try { shot = R.snapshot(); } catch { return flashHint("Couldn't take a picture this time."); }
  const img = new Image();
  img.onload = () => {
    const W2 = 1600, H2 = 1000, band = 230;
    const c = document.createElement("canvas");
    c.width = W2; c.height = H2;
    const g = c.getContext("2d");
    const scale = Math.max(W2 / img.width, (H2 - band) / img.height);
    g.drawImage(img, (W2 - img.width * scale) / 2, (H2 - band - img.height * scale) / 2, img.width * scale, img.height * scale);
    g.fillStyle = "#16324f"; g.fillRect(0, H2 - band, W2, band);
    g.fillStyle = "#d2a447"; g.fillRect(0, H2 - band, W2, 6);
    g.fillStyle = "#f4eddc";
    g.font = "64px 'Lilita One', sans-serif";
    g.fillText(`${G.CITY.name}`, 56, H2 - band + 86);
    g.font = "700 26px Nunito, sans-serif";
    g.fillStyle = "#d2a447";
    g.fillText(st.mode === "career" ? `1904 – ${G.yearOf(st)} · Lilla Spårvägen` : "Lilla Spårvägen", 60, H2 - band + 128);
    g.fillStyle = "#f4eddc";
    g.font = "700 24px Nunito, sans-serif";
    careerStats().slice(0, 6).forEach(([k, v], i) => {
      const x = 640 + (i % 3) * 320, y = H2 - band + 70 + Math.floor(i / 3) * 80;
      g.globalAlpha = 0.7; g.font = "700 18px Nunito, sans-serif"; g.fillText(k.toUpperCase(), x, y);
      g.globalAlpha = 1; g.font = "36px 'Lilita One', sans-serif"; g.fillText(v, x, y + 40);
    });
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `lilla-sparvagen-${G.CITY.id}-portrait.png`;
    document.body.appendChild(a); a.click(); a.remove();
    flashHint("Your city portrait is saved as a picture.");
  };
  img.src = shot;
}
/** Long goals after the finale: no more eras, just a better city. */
function longGoalsHtml() {
  if (!st.history?.finale) return "";
  const res = st.residents ?? [];
  const goals = [
    ["Nine trips in ten without a car", (st.tripStats?.carFree ?? 0) / 0.9],
    ["Every resident without a car", res.length ? res.filter((p) => ["walk", "ride", "bike"].includes(p.mode)).length / res.length : 0],
    ["A million riders", st.delivered / 1e6],
    ["Every district on the map", (st.open?.length ?? 0) / Object.keys(DISTRICTS).length],
    ["Linked to both other cities", (st.links?.length ?? 0) / 2],
  ];
  return `<div class="growCard"><div class="chartTitle">🏁 Long goals <span>after the finale</span></div>${goals.map(([t, f]) => `<div class="growRow"><div class="growHead"><b>${t}</b><span>${f >= 1 ? "Done!" : Math.round(Math.min(1, f) * 100) + "%"}</span></div><div class="evBar"><i style="width:${Math.min(100, f * 100)}%"></i></div></div>`).join("")}</div>`;
}

function toast(icon, title, sub) {
  const box = $("toasts");
  const t = document.createElement("div");
  t.className = "toast";
  t.innerHTML = `<div class="big">${icon}</div><div><h3>${esc(title)}</h3><p>${esc(sub ?? "")}</p></div>`;
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, 3400);
}

function markBuildings(now = false) {
  buildingsDirty = true;
  if (now) lastBuildingRebuild = 0;
}

function drainEvents() {
  for (const ev of st.events.splice(0)) {
    if (ev.type === "coin") {
      floatAt(ev.station, "coin", `+${kr(ev.amount)}`);
      play("coin", 140);
      if (Math.random() < 0.08) floatAt(ev.station, "bubble", SAY_HAPPY[Math.floor(Math.random() * SAY_HAPPY.length)]);
    } else if (ev.type === "transfer") {
      floatAt(ev.station, "coin change", `🔁 ${ev.n} changing`);
    } else if (ev.type === "arrive") {
      const v = st.vehicles.find((q) => q.id === ev.vehicle);
      const kind = v ? (MODEL[v.type] ?? MODEL.tram).kind : "tram";
      const s = G.stationById(st, ev.station);
      const f = R.following;
      if (f && v && f.id === v.id) {
        // riding along: the bell, and in the cab a chime and the next stop
        play({ tram: "bell", metro: "chime", train: "train", bus: "horn", ferry: "ship" }[kind] ?? "ding", 600);
        if (f.cab && settings.announce) { const next = nextStopOf(v, G.lineById(st, v.line)); if (next && next.id !== G.headOf(st, ev.station)?.id) setTimeout(() => announce(`Nästa: ${next.name}`), 1200); }
      } else if (s && (ev.on || ev.off)) {
        // only stops near the view are heard, and less when zoomed far out
        const d = R.viewDistance(s.x, s.y);
        if (d.tiles < 12 && d.cam < 40) play({ tram: "bell", metro: "chime", train: "train", bus: "horn", ferry: "ship" }[kind] ?? "ding", 900);
      }
    } else if (ev.type === "grumpy") {
      floatAt(ev.station, "bubble angry", SAY_ANGRY[Math.floor(Math.random() * SAY_ANGRY.length)]);
      play("grumpy", 1500);
      if (Math.random() < 0.15) news(`${G.headOf(st, ev.station)?.name ?? "A station"} passengers getting grumpy. "Where are the trams?"`);
    } else if (ev.type === "grow") {
      markBuildings();
      pendingPops.push(ev.i);
    } else if (ev.type === "news") {
      news(ev.text);
    } else if (ev.type === "hour") {
      const wk = G.timeOf(st).weekend;
      if (!wk && ev.hour === 7) news("Morning rush starting: commuters pour out of the homes and the suburbs.");
      if (!wk && ev.hour === 16) news("Evening rush: everyone heads home at once. Again.");
      if (ev.hour === 0) news(`${G.WEEKDAYS[G.timeOf(st).weekday]} begins. ${wk ? `Weekend! ${parkName()} is expecting crowds.` : "Another day, another million fikas."}`);
      if (ev.hour === 21) news("Street lamps on, windows glowing. Late trams carry the night owls home.");
    } else if (ev.type === "goal") {
      play("goal");
      toast("🏆", ev.title, ev.unlock === "train" ? `+${kr(ev.reward)} · metros and trains unlocked 🚆` : ev.reward ? `+${kr(ev.reward)}` : "");
      news(`Goal reached: ${ev.title}! The city council applauds, politely.`);
      chron("🏆", `Goal reached: ${ev.title}.`);
      renderPanel();
    } else if (ev.type === "district-open") {
      R.openDistrict(ev.d, ev.via);
      play("goal");
      toast("🏙️", `${ev.name} joins your city!`, `Your stations now cover ${Math.round(G.OPEN_AT * 100)}% of ${DISTRICTS[ev.via]?.name}. The clouds lift.`);
      news(`The city grows: ${ev.name} is now on the map. Its people want trams too.`);
      chron("🏙️", `${ev.name} joins the city.`);
      buildMinimapBase();
      syncLabels(true);
      renderPanel();
    } else if (ev.type === "month") {
      const se = G.SEASONS[ev.season];
      const lines = { 11: "December: snow on the rooftops, glögg in every café.", 0: "January: dark, cold and quiet. Trams are the warmest place in town.", 2: "March: the ice on the water starts to creak.", 4: "May: the city wakes up, everyone outdoors.", 5: "June: midsummer is coming, the nights are white.", 6: `July: half of ${G.CITY.name} is in the archipelago.`, 8: "September: back to work, back to the trams.", 9: "October: autumn leaves on every track." };
      news(lines[ev.month] ?? `${G.MONTHS[ev.month]} in ${G.CITY.name}. ${se.emoji}`);
    } else if (ev.type === "breakdown") {
      const l = G.lineById(st, ev.line);
      play("grumpy", 2000);
      news(`Breakdown on line ${l?.number ?? "?"}! A worn-out vehicle blocks the track. Passengers sigh in unison.`);
      const v = st.vehicles.find((q) => q.id === ev.vehicle);
      const p = v && G.vehiclePosition(st, v);
      if (p) floatAt(G.stationAt(st, Math.round(p.x), Math.round(p.y))?.id ?? null, "bubble angry", "💥");
    } else if (ev.type === "service") {
      if (ev.missed) news(`${ev.missed} worn vehicle${ev.missed === 1 ? "" : "s"} couldn't be serviced tonight: no depot in reach, or the depots are full.`);
      else if (Math.random() < 0.4) news(`The night crew serviced ${ev.n} vehicle${ev.n === 1 ? "" : "s"} for ${kr(ev.cost)}. Fresh oil, shiny bells.`);
    } else if (ev.type === "traffic-ctl") {
      R.rebuildTrafficControls();
      if (!st.backdrop && !st.tips?.lights) { st.tips = { ...(st.tips ?? {}), lights: true }; news("The city has put up traffic lights at its busiest junctions. Cars take turns there: give your trams and buses priority with the Traffic tools in the Roads menu."); }
    } else if (ev.type === "era") {
      const e = ev.era;
      play("goal");
      setEraLook();
      R.rebuildTrack(); // new street surfaces for the new era
      showCard(`<h2>🗓️ ${e.year}: ${esc(e.title)}</h2><p>${esc(e.text)}</p><p class="muted">New in the shop: ${Object.entries(KIND_LABEL).map(([k, label]) => { const list = MODELS.filter((q) => G.ERA_OF[q.id] === e.n && q.kind === k).sort((a, b) => (isLocal(a, G.CITY.name) ? 0 : 1) - (isLocal(b, G.CITY.name) ? 0 : 1)); return list.length ? `${label}: ${list.map((q) => `<b>${esc(q.short ?? q.name)}</b>`).join(", ")}` : ""; }).filter(Boolean).join(" · ")}. The city grows busier too.</p>`, [{ label: "Onwards!", cls: "dark", do: () => {} }], () => {});
      news(`${e.year}: ${e.title}. ${e.text}`);
      chron("🗓️", `${e.year}: ${e.title}. ${e.text}`);
      renderPanel();
    } else if (ev.type === "resident") {
      news(ev.text);
      chron("🙂", ev.text);
      toast("🙂", "A new rider", ev.text);
      renderPanel();
    } else if (ev.type === "history") {
      historyCard(ev.id, ev.moment);
    } else if (ev.type === "request-new") {
      const q = ev.request;
      if (q.kind === "place") R.addPlace();
      play("ding");
      toast(q.emoji, `Council request: ${q.title}`, `+${kr(q.reward)} if done by ${whenOf(q.deadline)}`);
      news(`The council asks: ${q.title.toLowerCase()}. ${q.text}`);
      renderPanel();
    } else if (ev.type === "request-done") {
      const q = ev.request;
      play("coin");
      toast("✅", `Done: ${q.title}`, `+${kr(q.reward)} · the council trusts you more`);
      news(`Promise kept: ${q.title.toLowerCase()}. The council is pleased.`);
      chron("✅", `Promise kept: ${q.title}.`);
      renderPanel();
    } else if (ev.type === "request-failed") {
      const q = ev.request;
      play("grumpy");
      toast("😕", `Missed: ${q.title}`, "The council trusts you less, so your weekly grant shrinks");
      news(`Deadline missed: ${q.title.toLowerCase()}. Letters to the editor pour in.`);
      chron("😕", `Promise broken: ${q.title}.`);
      renderPanel();
    } else if (ev.type === "event-announced") {
      const e = ev.event;
      play("ding");
      toast(e.emoji, e.title, e.slow ? `${whenOf(e.start)} · trams will run slower` : `${whenOf(e.start)} · bring ${e.target} fans → +${kr(e.reward)}`);
      news(e.slow ? `Weather warning: ${e.title.toLowerCase()} expected ${whenOf(e.start)}. Leave the car at home.` : `Morning paper: ${e.title}, ${whenOf(e.start)}. The city wants good tram service there.`);
      if (tab === "city") renderPanel();
    } else if (ev.type === "event-start") {
      const e = ev.event;
      play("goal");
      toast(e.emoji, `${e.title} has begun`, e.slow ? "Snow on the tracks: everything runs slower" : `Crowds are heading to ${DISTRICTS[e.district]?.name}`);
      news(e.slow ? "Snowstorm! Trams crawl, buses give up, everybody takes the tram." : `${e.title} is on! Fans pour onto the platforms.`);
      renderPanel();
    } else if (ev.type === "event-end") {
      const e = ev.event;
      if (e.slow) { news("The snowstorm has passed. The city digs itself out."); }
      else if (e.success) { chron(e.emoji, `${e.title}: a success, ${e.served} fans came by tram.`); play("coin"); toast("🎉", `${e.title}: a success`, `${e.served} fans by tram · +${kr(e.reward)} bonus`); news(`${e.title} was a hit, and the trams got everyone there. The council pays a bonus.`); }
      else { play("grumpy"); toast("😕", `${e.title}: crowds stranded`, `Only ${e.served} of ${e.target} fans got there by tram`); news(`${e.title}: fans complain about the trams. "We walked the whole way!"`); }
      renderPanel();
    } else if (ev.type === "week" && st.mode === "week") {
      finishWeek(ev.report);
    } else if (ev.type === "week") {
      const r = ev.report;
      for (const v of r.verdict) if (v.kind === "closed" || v.kind === "sold") { R.rebuildStations(); syncLabels(true); }
      news(`Week ${r.week}: ${r.riders.toLocaleString("sv-SE")} riders, grade ${r.grade}. ${r.grant ? `The council pays ${kr(r.grant)}.` : "No grant from the council this week."}`);
      chron({ A: "🌟", B: "👍", C: "📋", D: "😬", E: "🌧️" }[r.grade] ?? "📋", `Week ${r.week}: grade ${r.grade}, ${r.riders.toLocaleString("sv-SE")} riders.${r.verdict.some((v) => v.kind === "closed") ? " The council closed a line." : ""}`);
      setTimeout(() => weekCard(r), 300);
    } else if (ev.type === "interest") {
      if (Math.random() < 0.5) news(`The bank takes ${kr(ev.amount)} in interest. Debt is expensive, even in a toy city.`);
    } else if (ev.type === "win") {
      setTimeout(winCard, 1500);
    }
  }
}

// ---------------------------------------------------------------- minimap
const mini = $("minimap");
const mctx = mini.getContext("2d");
const MS = mini.width / W; // pixels per tile
let miniBase = null;
function buildMinimapBase() {
  if (!st) return;
  miniBase = document.createElement("canvas");
  miniBase.width = mini.width;
  miniBase.height = mini.height;
  const c = miniBase.getContext("2d");
  c.fillStyle = "#6cc3e6";
  c.fillRect(0, 0, mini.width, mini.height);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = G.idx(x, y);
    const d = DISTRICTS[st.grid[i]];
    if (!d) { if (st.zone[i] === 1) { c.fillStyle = "#9aa0a3"; c.fillRect(x * MS, y * MS, MS, MS); } continue; }
    c.fillStyle = !G.isOpenDistrict(st, st.grid[i]) ? ((x + y) % 2 ? "#e4e9ec" : "#dbe1e5") : st.zone[i] === 1 ? "#b9bcbc" : d.kind === "park" || st.zone[i] === 3 ? "#8cc46f" : d.kind === "city" || d.kind === "old" || d.kind === "modern" ? "#e2cfa9" : "#b5d79b";
    c.fillRect(x * MS, y * MS, MS, MS);
  }
  // track
  c.strokeStyle = "#47515a";
  c.lineWidth = 1.2;
  c.beginPath();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = st.track[G.idx(x, y)];
    if (!(t & G.HAS)) continue;
    const cx = (x + 0.5) * MS, cy = (y + 0.5) * MS;
    if (t & G.E) { c.moveTo(cx, cy); c.lineTo(cx + MS, cy); }
    if (t & G.S) { c.moveTo(cx, cy); c.lineTo(cx, cy + MS); }
  }
  c.stroke();
}
function drawMinimap() {
  if (!st || !miniBase) return;
  mctx.drawImage(miniBase, 0, 0);
  // lines
  mctx.lineWidth = 2.4;
  mctx.lineJoin = mctx.lineCap = "round";
  for (const l of st.lines) {
    if (!l.path) continue;
    mctx.strokeStyle = l.color;
    mctx.beginPath();
    l.path.forEach(([x, y], k) => (k ? mctx.lineTo((x + 0.5) * MS, (y + 0.5) * MS) : mctx.moveTo((x + 0.5) * MS, (y + 0.5) * MS)));
    mctx.stroke();
  }
  // stations
  for (const s of st.stations) {
    mctx.fillStyle = "#fff";
    mctx.strokeStyle = "#1f2c39";
    mctx.lineWidth = 1;
    mctx.beginPath();
    mctx.arc((s.x + 0.5) * MS, (s.y + 0.5) * MS, (s.tier ?? 0) > 0 ? 3 : 2.2, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
  // vehicles
  for (const v of st.vehicles) {
    if (v.depot) continue;
    const p = G.vehiclePosition(st, v);
    if (!p) continue;
    mctx.fillStyle = G.lineById(st, v.line)?.color ?? "#000";
    mctx.fillRect((p.x + 0.5) * MS - 1.6, (p.y + 0.5) * MS - 1.6, 3.2, 3.2);
  }
  // what the camera sees
  const fp = R.footprint();
  mctx.strokeStyle = "#ffffff";
  mctx.lineWidth = 1.6;
  mctx.beginPath();
  fp.forEach(([x, y], k) => (k ? mctx.lineTo(x * MS, y * MS) : mctx.moveTo(x * MS, y * MS)));
  mctx.closePath();
  mctx.stroke();
  $("miniCompass").style.transform = `rotate(${-R.heading()}rad)`;
}
function miniJump(e, smooth) {
  const r = mini.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W - 0.5, y = ((e.clientY - r.top) / r.height) * H - 0.5;
  R.flyTo(x, y, null, smooth ? 450 : 1);
}
mini.addEventListener("pointerdown", (e) => { mini.setPointerCapture(e.pointerId); mini._drag = true; miniJump(e, true); });
mini.addEventListener("pointermove", (e) => { if (mini._drag) miniJump(e, false); });
mini.addEventListener("pointerup", () => (mini._drag = false));

// ---------------------------------------------------------------- cards
let cardEscape = null;
function showCard(html, actions, onEscape = null) {
  $("card").className = "card";
  $("card").innerHTML = html + `<div class="actions">${actions.map((a, i) => `<button class="btn ${a.cls ?? ""}" data-i="${i}" type="button">${esc(a.label)}</button>`).join("")}</div>`;
  $("overlay").hidden = false;
  cardEscape = onEscape;
  $("card").querySelectorAll(".btn[data-i]").forEach((b) => b.addEventListener("click", () => { unlock(); play("click"); const a = actions[Number(b.dataset.i)]; if (!a.keep) $("overlay").hidden = true; a.do(); }));
  $("card").querySelector(".btn")?.focus();
}

const HOW = () => `<ol>
  <li><b>Track</b> (2): draw it tile by tile. Streets are cheapest, water becomes a bridge, and all track is double so trams pass each other.</li>
  <li><b>Tunnel</b> (3): dig under houses, water and landmarks.</li>
  <li><b>Station</b> (4): click track. Right beside an existing station it becomes another platform, so lines don't queue.</li>
  <li><b>Line</b> (5): click stations in order, then Enter. Change it any time with <i>Edit</i>.</li>
  <li><b>Buy vehicles</b> in the Lines panel. Watch the rush hours, upgrade busy stations, and let people change lines at shared stations.</li>
  <li><b>Grow the city:</b> you start with ${G.CITY.start.map((d) => esc(G.CITY.districts[d].name)).join(", ")}. Cover enough of a district with stations and the clouds lift off its neighbours.</li>
</ol>`;

function helpCard() {
  showCard(`<h2>Controls</h2>
    <div class="keys">
      <div><h4>Camera</h4><dl>
        <dt>Drag / middle-drag</dt><dd>Move</dd>
        <dt>Right-drag</dt><dd>Turn and tilt</dd>
        <dt>Scroll</dt><dd>Zoom towards the cursor</dd>
        <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows</dt><dd>Move</dd>
        <dt><kbd>Q</kbd> <kbd>E</kbd></dt><dd>Turn</dd>
        <dt><kbd>Z</kbd> <kbd>X</kbd> / <kbd>+</kbd> <kbd>−</kbd></dt><dd>Zoom</dd>
        <dt>Double-click</dt><dd>Fly there</dd>
        <dt>Click a vehicle</dt><dd>Follow it · <kbd>C</kbd> cab view · <kbd>Esc</kbd> stop</dd>
        <dt><kbd>Home</kbd></dt><dd>Back to the city centre</dd>
        <dt>Minimap</dt><dd>Click or drag to jump</dd>
      </dl></div>
      <div><h4>Building</h4><dl>
        <dt><kbd>1</kbd>–<kbd>6</kbd></dt><dd>Tools</dd>
        <dt><kbd>Shift</kbd> + drag</dt><dd>Straight track</dd>
        <dt>Drag back</dt><dd>Shorten what you're drawing</dd>
        <dt>Right-click</dt><dd>Cancel</dd>
        <dt><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd></dt><dd>Undo / redo</dd>
        <dt><kbd>Enter</kbd></dt><dd>Finish a line or an edit</dd>
        <dt><kbd>Esc</kbd></dt><dd>Cancel, or open the menu</dd>
      </dl></div>
      <div><h4>Game</h4><dl>
        <dt><kbd>Space</kbd></dt><dd>Pause / resume</dd>
        <dt><kbd>,</kbd> <kbd>.</kbd></dt><dd>Slower / faster</dd>
        <dt><kbd>Tab</kbd></dt><dd>Next panel</dd>
        <dt><kbd>F</kbd></dt><dd>Fly to the selected station</dd>
        <dt><kbd>M</kbd></dt><dd>Mute / unmute (speaker button: volume)</dd>
        <dt><kbd>?</kbd></dt><dd>This sheet</dd>
      </dl></div>
    </div>`, [{ label: "Got it", cls: "dark", do: () => {} }], () => {});
}

/** The start screen: four ways to play. */
function homeCard() {
  if (!st) { startGame(Modes.startMode("free", { seed: 7 }), true, true); st.backdrop = true; } // a city to look at behind the menu
  const career = loadSave("career");
  const sc = scores();
  const stars = Modes.CHALLENGES.reduce((a, c) => a + (sc.challenges?.[c.id] ?? 0), 0);
  const today = Modes.dayKey();
  const plan = Modes.dailyPlan(today);
  const best = sc.daily?.[today];
  const weekRun = loadSave("week");
  const free = loadSave("free");
  const tile = (mode, sub, buttons) => `<div class="modeTile" data-mode="${mode}"><div class="mtHead"><span class="mtEmoji">${icon({ career: "city", challenge: "star", week: "calendar", free: "track" }[mode], 26)}</span><b>${Modes.MODES[mode].title}</b></div><p>${Modes.MODES[mode].text}</p>${sub ? `<div class="mtSub">${sub}</div>` : ""}<div class="mtBtns">${buttons}</div></div>`;
  const btn = (act, label, cls = "") => `<button class="btn ${cls}" data-act="${act}" type="button">${label}</button>`;
  $("card").className = "card wide home";
  $("card").innerHTML = `<div class="homeHead"><h1>Lilla Spårvägen</h1><p class="muted">A tiny Swedish tram tycoon. How long have you got?</p></div>
    <div class="modeGrid">
      ${tile("career", `<div class="slots">${[1, 2, 3].map((n) => { const c = n === slot ? career : peekSlot(n); return `<div class="slot${n === slot ? " cur" : ""}"><b>Slot ${n}</b><span>${c ? `${esc(G.CITIES[c.city ?? "stockholm"]?.name ?? "")} · ${G.eraOf(c).year} · ${kr(c.money)}` : "Empty"}</span>${c ? btn(`slot-play-${n}`, "Play", n === slot ? "dark" : "") + btn(`slot-over-${n}`, "New", "ghost") : btn(`slot-new-${n}`, "New", "ghost")}</div>`; }).join("")}</div>`, "")}
      ${tile("challenge", `⭐ ${stars} of ${Modes.CHALLENGES.length * 3} stars`, btn("challenges", "Choose a challenge", "dark"))}
      ${tile("week", `Today: start in ${plan.start.map((d) => DISTRICTS[d].name).join(", ")} with ${kr(plan.money)}${plan.event ? `, ${G.EVENT_TYPES.find((t) => t.id === plan.event).emoji} on day ${plan.eventDay}` : ""}${plan.snow ? `, ❄️ on day ${plan.snowDay}` : ""}${best ? ` · your best: <b>${best.toLocaleString("sv-SE")}</b>` : ""}`, (weekRun?.daily === today ? btn("week-continue", "Continue", "dark") : "") + btn("week-new", weekRun?.daily === today ? "Restart" : "Play today's city", weekRun?.daily === today ? "ghost" : "dark"))}
      ${tile("free", "", (free ? btn("free-continue", "Continue", "dark") : "") + btn("free-new", free ? "New" : "Build", free ? "ghost" : "dark"))}
    </div>
    <div class="homeFoot">${btn("news", "What's new", "ghost")}${btn("import", "Load a city from a file", "ghost")}${btn("achievements", `🏆 Achievements ${ACHIEVEMENTS.filter((a) => achieved()[a.id]).length} / ${ACHIEVEMENTS.length}`, "ghost")}</div>`;
  $("overlay").hidden = false;
  cardEscape = st && !st.backdrop ? () => {} : null;
  $("card").querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
    unlock(); play("click");
    const act = b.dataset.act;
    $("overlay").hidden = true;
    if (act.startsWith("slot-play-")) { setSlot(Number(act.slice(-1))); const c = loadSave("career"); if (c) startGame(c, false); else newCareer(); }
    else if (act.startsWith("slot-new-")) { setSlot(Number(act.slice(-1))); newCareer(); }
    else if (act.startsWith("slot-over-")) {
      const n = Number(act.slice(-1)), c = peekSlot(n);
      showCard(`<h2>New city in slot ${n}?</h2><p>This replaces ${esc(G.CITIES[c?.city ?? "stockholm"]?.name ?? "the city")} (${c ? G.eraOf(c).year : ""}, ${kr(c?.money ?? 0)}) in slot ${n}. Its track, lines and grumpy passengers will be gone for good. Tip: save it to a file first (menu, Esc) if you might want it back.</p>`, [
        { label: "Keep it", cls: "dark", do: () => homeCard() },
        { label: `Replace slot ${n}`, cls: "danger", do: () => { setSlot(n); try { localStorage.removeItem(slotKey(n)); } catch {} newCareer(); } },
      ], () => homeCard());
    }
    else if (act === "career-continue") startGame(career, false);
    else if (act === "career-new") { if (career) confirmNewCareer(); else newCareer(); }
    else if (act === "challenges") challengesCard();
    else if (act === "week-continue") startGame(weekRun, false);
    else if (act === "week-new") { startGame(Modes.startMode("week", { key: today }), true); setTimeout(weekIntroCard, 50); }
    else if (act === "free-continue") startGame(free, false);
    else if (act === "import") importCity();
    else if (act === "news") whatsNew(true, () => homeCard());
    else if (act === "achievements") achievementsCard(() => homeCard());
    else if (act === "free-new") cityCard((city) => { startGame(Modes.startMode("free", { city }), true); flashHint(`Free build: all of ${G.CITY.name} and five million kronor. Have fun!`); });
  }));
}
const welcomeCard = homeCard;

function confirmNewCareer() {
  showCard(`<h2>Start a new city?</h2><p>Your current city, its track and its grumpy passengers will be gone for good.</p>`, [
    { label: "Keep my city", cls: "dark", do: () => homeCard() },
    { label: "Yes, new city", cls: "danger", do: () => { try { localStorage.removeItem(SAVE_KEY); } catch {} newCareer(); } },
  ], () => homeCard());
}
const START_NAMES = () => G.CITY.start.map((d) => esc(G.CITY.districts[d].name)).join(", ").replace(/, ([^,]*)$/, " and $1");
/** Pick a city to start in. */
function cityCard(then) {
  $("card").className = "card wide home";
  $("card").innerHTML = `<div class="homeHead"><h2>Choose your city</h2><p class="muted">Each city has its own map, districts, goals and events. Later you can connect cities with trains and planes.</p></div>
    <div class="cityGrid">${G.CITY_LIST.map((c) => `<button class="cityTile" data-city="${c.id}" type="button">
      <span class="cityName">${esc(c.name)}</span>
      <span class="cityStart">Start in ${c.start.map((d) => esc(c.districts[d].name)).join(", ")}</span>
      <span class="cityBlurb">${esc(c.blurb)}</span>
    </button>`).join("")}</div>
    <div class="actions"><button class="btn ghost" data-back type="button">◂ Back</button></div>`;
  $("overlay").hidden = false;
  cardEscape = () => homeCard();
  $("card").querySelector("[data-back]").addEventListener("click", () => { play("click"); homeCard(); });
  $("card").querySelectorAll("[data-city]").forEach((b) => b.addEventListener("click", () => { unlock(); play("click"); $("overlay").hidden = true; then(b.dataset.city); }));
}
function newCareer(city = null) {
  if (!city) { cityCard((c) => newCareer(c)); return; }
  startGame(Modes.startMode("career", { city }), true);
  let seen = false;
  try { seen = localStorage.getItem(TUT_KEY) === "1"; } catch {}
  setTimeout(() => showCard(`<h2>Hej, transport chief!</h2><p>It's 1904, a Monday at 06:00. The first electric trams are ready, and ${esc(G.CITY.name)} wakes up in an hour. You have <b>${kr(st.money)}</b> and three districts: ${START_NAMES()}.</p><p>${seen ? "Want the quick tour again, or straight to work?" : "New here? A short guided tour shows you the ropes in a few minutes."}</p>`, [
    { label: seen ? "Show me again" : "Show me how", cls: seen ? "ghost" : "dark", do: () => startTutorial() },
    { label: "I know how to play", cls: seen ? "dark" : "ghost", do: () => { setTool("track"); setSpeed(1); } },
  ]), 50);
}

/** Pick a challenge: what it asks, and the stars you've earned. */
function challengesCard() {
  const sc = scores();
  const starRow = (n) => [0, 1, 2].map((k) => `<span class="${k < n ? "on" : ""}">★</span>`).join("");
  $("card").className = "card wide home";
  $("card").innerHTML = `<div class="homeHead"><h2>🎯 Challenges</h2><p class="muted">Short puzzles. You can pause any time to build: time only runs when you let it.</p></div>
    <div class="chalGrid">${Modes.CHALLENGES.map((c) => `<div class="chal"><div class="chalHead"><span class="mtEmoji">${c.emoji}</span><b>${esc(c.title)}</b><span class="starRow">${starRow(sc.challenges?.[c.id] ?? 0)}</span></div>
      <p>${esc(c.text)}</p><ol class="starReq">${c.stars.map((s, k) => `<li>${"★".repeat(k + 1)} ${esc(s)}</li>`).join("")}</ol>
      <button class="btn dark" data-c="${c.id}" type="button">Play</button></div>`).join("")}</div>
    <div class="actions"><button class="btn ghost" data-back type="button">◂ Back</button></div>`;
  $("overlay").hidden = false;
  cardEscape = () => homeCard();
  $("card").querySelector("[data-back]").addEventListener("click", () => { play("click"); homeCard(); });
  $("card").querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => {
    unlock(); play("click");
    $("overlay").hidden = true;
    startChallenge(b.dataset.c);
  }));
}
function startChallenge(id) {
  const c = Modes.challengeById(id);
  startGame(Modes.startMode("challenge", { id }), true);
  setSpeed(0);
  showCard(`<h2>${c.emoji} ${esc(c.title)}</h2><p>${esc(c.text)}</p><ol class="starReq big">${c.stars.map((s, k) => `<li>${"★".repeat(k + 1)} ${esc(s)}</li>`).join("")}</ol><p class="muted">You have <b>${kr(c.money)}</b>. The game is paused: build first, then press <kbd>Space</kbd> to start the clock.</p>`, [
    { label: "Let's go", cls: "dark", do: () => {} },
  ], () => {});
}
function weekIntroCard() {
  const p = Modes.dailyPlan(st.daily);
  showCard(`<h2>📅 City of the day</h2><p>One week in ${p.start.map((d) => `<b>${DISTRICTS[d].name}</b>`).join(", ")}, with ${kr(p.money)}${p.trains ? " and metros and trains already unlocked" : ""}.${p.event ? ` Watch out for ${G.EVENT_TYPES.find((t) => t.id === p.event).title.toLowerCase()} on day ${p.eventDay}.` : ""}${p.snow ? ` Snow is forecast for day ${p.snowDay}.` : ""}</p>
    <p>At the end of Sunday you get a score: <b>happy riders count most</b>, profit helps. Everybody gets the same city today, so compare with friends.</p>`, [
    { label: "Start the week", cls: "dark", do: () => setSpeed(1) },
  ], () => {});
}

function introCard() {
  showCard(`<h2>Hej, transport chief!</h2><p>${st.mode === "career" ? `It's 1904, a Monday at 06:00. The first electric trams are ready, and ${G.CITY.name} wakes up in an hour.` : `It's Monday, 06:00. ${G.CITY.name} wakes up in an hour.`} Everybody needs to get somewhere. You have <b>${kr(st.money)}</b>. Connect the islands, keep people moving through the rush hours, and become the <b>Spårvägskung</b>.</p>${HOW()}<p class="muted">Press <kbd>?</kbd> any time for all controls.</p>`, [
    { label: "Let's build!", cls: "dark", do: () => { setTool("track"); setSpeed(1); } },
  ]);
}

// ---------------------------------------------------------------- settings
const SETTINGS_KEY = "lilla.settings";
const DEFAULT_SETTINGS = { shadows: true, scale: 1, labels: true, ui: 1, streetLife: 1, trafficSound: 1, citySound: 1, announce: true, lang: "en", palette: "classic", nature: 1 };
let settings = { ...DEFAULT_SETTINGS };
try { settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {}) }; } catch {}
function applySettings() {
  R.setGraphics({ shadows: settings.shadows, scale: settings.scale });
  R.setStreetLife(settings.streetLife);
  R.setNature(settings.nature ?? 1);
  setTrafficVolume(settings.trafficSound);
  setAnnouncements(settings.announce);
  setCityVolume(settings.citySound ?? 1);
  G.setLinePalette(settings.palette);
  setLang(settings.lang);
  document.body.classList.toggle("noLabels", !settings.labels);
  document.documentElement.style.setProperty("--ui", settings.ui);
  document.body.dataset.ui = settings.ui;
}
function settingsCard() {
  const row = (label, help, control) => `<label class="setRow"><span><b>${label}</b><small>${help}</small></span>${control}</label>`;
  const sel = (key, opts) => `<select data-set="${key}">${opts.map(([v, t]) => `<option value="${v}"${String(settings[key]) === String(v) ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  const chk = (key) => `<input type="checkbox" data-set="${key}"${settings[key] ? " checked" : ""}>`;
  showCard(`<h2>Settings</h2><div class="settings">
    ${row("Shadows", "Soft sun shadows. Turn off on slower computers.", chk("shadows"))}
    ${row("Picture", "Lower is faster.", sel("scale", [[1, "Sharp"], [0.75, "Balanced"], [0.5, "Fast"]]))}
    ${row("Station signs", "Names and waiting counts over the map.", chk("labels"))}
    ${row("Street life", "Cars, wagons, cyclists and people strolling. Fewer is faster.", sel("streetLife", [[1, "Full"], [0.5, "Light"], [0, "Off"]]))}
    ${row("Nature", "Grass in the parks, flowers, falling leaves, fireflies and morning mist. Less is faster.", sel("nature", [[1, "Full"], [0.5, "Light"], [0, "Off"]]))}
    ${row("Traffic sound", "The engine rumble (or hooves) of busy streets.", sel("trafficSound", [[1, "Normal"], [0.4, "Quiet"], [0, "Off"]]))}
    ${row("City sounds", "Motors, doors, wheels on curves, gulls by the water and birds in the parks.", sel("citySound", [[1, "Normal"], [0.4, "Quiet"], [0, "Off"]]))}
    ${row("Line colours", "Colour-blind safe colours keep lines apart for everyone. Recolours this city's lines too.", `<select data-set="palette"><option value="classic"${settings.palette !== "safe" ? " selected" : ""}>Classic</option><option value="safe"${settings.palette === "safe" ? " selected" : ""}>Colour-blind safe</option></select>`)}
    ${row("Language", "English, or Svenska.", `<select data-set="lang"><option value="en"${settings.lang !== "sv" ? " selected" : ""}>English</option><option value="sv"${settings.lang === "sv" ? " selected" : ""}>Svenska</option></select>`)}
    ${row("Station announcements", "In the cab view: a chime and the next stop, spoken.", chk("announce"))}
    ${row("Interface size", "Make buttons and text bigger or smaller.", sel("ui", [[0.9, "Small"], [1, "Normal"], [1.12, "Large"]]))}
    ${row("Sounds and music", "Use the speaker button in the top bar.", "")}
  </div>`, [{ label: "Done", cls: "dark", do: () => {} }], () => {});
  $("card").querySelectorAll("[data-set]").forEach((el) => el.addEventListener("change", () => {
    const k = el.dataset.set;
    const was = settings.lang;
    settings[k] = el.type === "checkbox" ? el.checked : k === "lang" || k === "palette" ? el.value : Number(el.value);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
    if (k === "lang" && was === "sv" && settings.lang !== "sv") { save(); location.reload(); return; } // back to English: start fresh
    applySettings();
    if (k === "palette" && st && !st.backdrop) { G.recolourLines(st); R.rebuildStations(); R.rebuildTrack(); syncLabels(true); renderPanel(); }
    play("click");
  }));
}

function menuCard() {
  const c = G.clock(st);
  showCard(`<h2>Paused</h2><p class="muted">${G.WEEKDAYS[c.weekday]}, day ${c.day} · ${kr(st.money)} in the bank · ${st.delivered.toLocaleString("sv-SE")} riders · ${st.lines.length} lines · ${st.vehicles.length} vehicles. Your city saves automatically.</p>${HOW()}`, [
    { label: "Back to the city", cls: "dark", do: () => {} },
    { label: "Controls", cls: "ghost", do: () => helpCard() },
    { label: "Settings", cls: "ghost", do: () => settingsCard() },
    { label: "Photo mode", cls: "ghost", do: () => photoMode(true) },
    { label: "The chronicle", cls: "ghost", do: () => chronicleCard() },
    { label: "Achievements", cls: "ghost", do: () => achievementsCard() },
    ...(st.history?.finale ? [{ label: "City portrait", cls: "ghost", do: () => cityPortrait() }] : []),
    { label: "Share as a link", cls: "ghost", do: () => shareCity() },
    { label: "Save to a file", cls: "ghost", do: () => exportCity() },
    ...(st.mode === "career" ? [{ label: "Replay the tutorial", cls: "ghost", do: () => startTutorial() }] : []),
    { label: "Main menu", cls: "ghost", do: () => { save(); homeCard(); } },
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
  const verdicts = r.verdict.map((v) => `<div class="verdict ${v.kind}">${icon(v.kind === "closed" || v.kind === "sold" ? "bank" : v.kind === "warning" ? "alert" : "coin", 18)} <span>${esc(v.text)}</span></div>`).join("");
  const history = (st.weeks ?? []).map((w) => `<span class="g${w.grade}" title="Week ${w.week}: ${Math.round(w.happy * 100)}% happy">${w.grade}</span>`).join("");
  showCard(`<div class="weekHead"><h2>Week ${r.week} report</h2><span class="gradeBig g${r.grade}">${r.grade}</span></div>
    <p class="muted">${r.grade === "A" ? `${G.CITY.name} loves its trams. Lagom perfect.` : r.grade === "B" ? "A good week. A few grumbles at the platforms." : r.grade === "C" ? "It worked, mostly. People noticed the waits." : r.grade === "D" ? "Long queues and short tempers." : "A rough week. The council is not amused."}</p>
    <div class="wkGrid">
      ${stat("Riders", r.riders.toLocaleString("sv-SE"))}
      ${stat("Happy", Math.round(r.happy * 100) + "%", r.happy >= 0.78 ? "up" : r.happy < G.BAD_WEEK ? "down" : "")}
      ${stat("Gave up", r.lost.toLocaleString("sv-SE"), r.lost ? "down" : "")}
      ${r.carFree != null ? stat("Without a car", Math.round(r.carFree * 100) + "%", r.carFreeWas != null ? (r.carFree > r.carFreeWas + 0.005 ? "up" : r.carFree < r.carFreeWas - 0.005 ? "down" : "") : "") : ""}
      ${stat("Fares", kr(r.fares))}
      ${stat("Running costs", "−" + kr(r.running))}
      ${stat("Built", r.built ? "−" + kr(r.built) : "—")}
      ${stat("Upkeep", r.upkeep ? "−" + kr(r.upkeep) : "—")}
      ${stat("Breakdowns", (r.breakdowns ?? 0).toString(), r.breakdowns ? "down" : "")}
      ${stat("Council grant", r.grant ? "+" + kr(r.grant) : "0 kr", r.grant ? "up" : "")}
      ${stat("This week", signedKr(r.profit) + " kr", r.profit >= 0 ? "up" : "down")}
    </div>
    <div class="wkLines">
      ${r.best ? `<div>${icon("star", 16)} Best line: <span class="chip" style="background:${r.best.color}">${r.best.number}</span> ${r.best.trips.toLocaleString("sv-SE")} trips</div>` : ""}
      ${r.worst ? `<div>${icon("frown", 16)} Most give-ups: <b>${esc(r.worst.name)}</b> (${r.worst.lost})</div>` : ""}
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
  showCard(`<h2>👑 Spårvägskung!</h2><p>You turned a quiet archipelago into a ding-dinging transit empire: ${st.delivered.toLocaleString("sv-SE")} riders, ${st.lines.length} lines, ${st.vehicles.length} vehicles.</p><p class="muted">The city has commissioned a statue of you. It is, unfortunately, of a seagull.</p>`, [
    { label: "Keep playing", cls: "dark", do: () => {} },
  ], () => {});
}

// ---------------------------------------------------------------- vehicle shop
let shopKind = "tram";
function shopCard(lineId) {
  const l = G.lineById(st, lineId);
  if (!l) return;
  // open on the kind this line already runs; bus lines only take buses and track lines never do
  shopKind = MODEL[G.mainType(st, l)]?.kind ?? (l.ferry ? "ferry" : l.bus ? "bus" : "tram");
  const order = (m) => [G.vehicleLock(st, m.id) ? 1 : 0, isLocal(m, G.CITY.name) ? 0 : 1, G.ERA_OF[m.id] ?? 1, m.cost];
  const byOrder = (a, b) => { const x = order(a), y = order(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const render = () => {
    const tabs = Object.entries(KIND_LABEL).filter(([k]) => (l.ferry ? k === "ferry" : l.bus ? k === "bus" : k !== "bus" && k !== "ferry")).map(([k, label]) => `<button class="seg${k === shopKind ? " active" : ""}" data-kind="${k}" type="button">${label}</button>`).join("");
    const items = MODELS.filter((m) => m.kind === shopKind).sort(byOrder).map((m) => {
      const lock = G.vehicleLock(st, m.id);
      const tags = [
        isLocal(m, G.CITY.name) ? `<span class="tag local">Local</span>` : "",
        st.mode === "career" && G.ERA_OF[m.id] === st.era && !lock ? `<span class="tag new">New</span>` : "",
        m.accel >= 1.4 ? `<span class="tag">Quick off the mark</span>` : m.accel && m.accel <= 0.65 ? `<span class="tag">Slow to start</span>` : "",
        m.curve ? `<span class="tag">Tilts in bends</span>` : "",
      ].join("");
      const locked = !!lock;
      const poor = st.money < m.cost;
      return `<div class="shopItem${locked ? " locked" : ""}">
        ${vehicleSvg(m)}
        <div class="shopHead"><strong>${esc(m.name)}</strong><span>${m.flag} ${esc(m.city)}</span></div>
        ${tags ? `<div class="shopTags">${tags}</div>` : ""}
        <p>${esc(m.blurb)}</p>
        <div class="shopStats">
          <span title="Passengers">${icon("people", 14)} ${m.cap}</span>
          <span title="Top speed">${icon("bolt", 14)} ${Math.round(m.speed * 22)} km/h</span>
          <span title="Running cost per game hour">${icon("wrench", 14)} ${kr(G.VEHICLES[m.id].run * GAME_HOUR)}/h</span>
          <span title="Price per seat">${icon("coin", 14)} ${kr(Math.round(m.cost / m.cap))}/seat</span>
        </div>
        <button class="btn${poor || locked ? "" : " dark"}" data-buy="${m.id}" type="button" ${poor || locked ? "disabled" : ""}>${locked ? `${icon("lock", 15)} ${esc(lock.replace(/\.$/, ""))}` : `Buy · ${kr(m.cost)}`}</button>
      </div>`;
    }).join("");
    $("card").className = "card wide";
    $("card").innerHTML = `<div class="shopTop"><div><h2>Buy a vehicle</h2><p class="muted">For <span class="chip" style="background:${l.color}">${l.number}</span> ${esc(l.stations.map((id) => G.stationById(st, id)?.name).join(" – "))} · you have ${kr(st.money)}</p></div><button class="btn ghost" data-close type="button">Close</button></div>
      <div class="shopTabs" role="tablist">${tabs}</div>
      <div class="shopGrid">${items}</div>`;
    $("card").querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => { shopKind = b.dataset.kind; play("click"); render(); }));
    $("card").querySelector("[data-close]").addEventListener("click", closeShop);
    $("card").querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => {
      const m = MODEL[b.dataset.buy];
      checkpoint("buy vehicle");
      const res = G.buyVehicle(st, lineId, m.id);
      if (!res.ok) { history.pop(); updateUndoButtons(); play("error"); flashHint(res.reason); return; }
      play("buy");
      closeShop();
      flashHint(`${m.flag} ${m.name} is rolling out of the depot onto line ${l.number}.`);
      renderPanel();
      updateHud(true);
    }));
  };
  render();
  $("overlay").hidden = false;
}
function closeShop() {
  $("overlay").hidden = true;
  $("card").className = "card";
}

// ---------------------------------------------------------------- the tutorial coach
const TUT_KEY = "lilla.tutorialDone";
let tutShown = -1;
function startTutorial() {
  st.tutorial = 0;
  tutShown = -1;
  setSpeed(1);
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
  if (step.fly) R.flyTo(...val(step.fly));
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
  if (b.dataset.coach === "skip") { endTutorial(true); flashHint("Tutorial skipped. You can replay it from the menu (Esc)."); return; }
  if (TUTORIAL[st.tutorial]?.last) { endTutorial(true); toast("🎓", "Tutorial done", "The city is yours. Lycka till!"); return; }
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
  if (live.some((e) => e.slow)) return setMusicScene("storm");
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
function frame(ts) {
  const dt = Math.min(0.1, (ts - (lastTs || ts)) / 1000);
  lastTs = ts;
  if (st && ts - achAt > 3000) { achAt = ts; checkAchievements(); }
  if (st && ts - humAt > 300) { humAt = ts; setTraffic($("overlay").hidden && speed > 0 ? R.trafficHum() : 0, st.mode === "career" ? st.era ?? 1 : 4); }
  if (st && ts - scapeAt > 150) {
    // the city around the view: motors, doors and curves while it runs; water and birds even paused
    scapeAt = ts;
    const sc = R.soundscape();
    if (!(speed > 0)) { sc.whine = sc.diesel = sc.squeal = 0; sc.doors = []; }
    setSoundscape($("overlay").hidden ? sc : null, st.mode === "career" ? st.era ?? 1 : 4);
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
    R.setTime(photo?.hour ?? nowT.hour);
    setMusicMood({ night: nowT.hour < 6 || nowT.hour >= 21, rush: G.phaseOf(nowT.hour, nowT.weekend).rush });
    pickMusic(nowT);
    keyboardCamera(dt);
    drainEvents();
    if (buildingsDirty && ts - lastBuildingRebuild > 1500) {
      R.rebuildBuildings();
      buildingsDirty = false;
      lastBuildingRebuild = ts;
      for (const i of pendingPops.splice(0)) R.pop(i, ts);
    }
    updateHud();
    syncLabels();
    syncEventMarkers();
    refreshProblems();
    syncModeBar();
    tickTutorial();
    if (R.following && ts - lastFollowHud > 150) { lastFollowHud = ts; updateFollowHud(); }
    if (ts - lastMini > 100) { drawMinimap(); lastMini = ts; }
    if (ts - lastPanel > 1000) renderPanelSoft();
    if (ts - lastNews > 22000) news(pickNews());
    if (ts - lastChatter > 3500 && speed > 0) {
      lastChatter = ts;
      const busy = st.stations.filter((s) => G.isHead(s) && s.waiting.length > 4);
      const c = G.clock(st);
      const pool = G.phaseOf(c.hour, c.weekend).rush ? SAY_RUSH : c.hour < 5 || c.hour >= 22 ? SAY_NIGHT : SAY;
      if (busy.length) floatAt(busy[Math.floor(Math.random() * busy.length)].id, "bubble", pool[Math.floor(Math.random() * pool.length)]);
    }
    if (ts - lastSave > 15000) save();
  }
  R.update(dt, ts);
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

// read-only handle for poking at the game from the browser console
window.__lilla = { get st() { return st; }, G, get R() { return R; } };

setSpeed(1);
welcomeCard();
openSharedLink();
requestAnimationFrame(frame);
// the world is drawn: lift the loading screen
requestAnimationFrame(() => { $("loading")?.classList.add("done"); setTimeout(() => $("loading")?.remove(), 600); });

// ---------------------------------------------------------------- photo mode
// The interface steps aside. Frame the shot, pick the light (any hour), blur the edges for a
// miniature look, and save it as a picture.
let photo = null; // { tilt, focus, hour, wasSpeed }
function photoMode(on) {
  if (on && !st) return;
  if (on && !photo) {
    $("overlay").hidden = true;
    photo = { tilt: 1, focus: 0.5, hour: null, wasSpeed: speed };
    document.body.classList.add("photo");
    let bar = $("photoBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "photoBar";
      bar.className = "photoBar";
      document.body.appendChild(bar);
    }
    const hourNow = G.timeOf(st).hour;
    bar.innerHTML = `<b>Photo mode</b>
      <label>Miniature <input type="range" min="0" max="2" step="0.1" value="1" data-ph="tilt"></label>
      <label>Focus <input type="range" min="0.2" max="0.8" step="0.02" value="0.5" data-ph="focus"></label>
      <label>Light <input type="range" min="0" max="24" step="0.25" value="${hourNow.toFixed(2)}" data-ph="hour"></label>
      <button type="button" data-ph="freeze">${speed ? "Freeze" : "Unfreeze"}</button>
      <button type="button" class="primary" data-ph="save">Save picture</button>
      <button type="button" data-ph="exit">Done</button>`;
    bar.hidden = false;
    bar.querySelectorAll("input").forEach((el) => el.addEventListener("input", () => {
      const k = el.dataset.ph, v = Number(el.value);
      if (k === "hour") photo.hour = v; else photo[k] = v;
      R.setTiltShift(photo.tilt, photo.focus);
    }));
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.ph === "exit") photoMode(false);
      else if (b.dataset.ph === "freeze") { setSpeed(speed ? 0 : photo.wasSpeed || 1); b.textContent = speed ? "Freeze" : "Unfreeze"; }
      else if (b.dataset.ph === "save") savePhoto();
    });
    R.setTiltShift(photo.tilt, photo.focus);
    flashHint("Photo mode: frame your shot. Esc or Done to go back.");
  } else if (!on && photo) {
    document.body.classList.remove("photo");
    const bar = $("photoBar");
    if (bar) bar.hidden = true;
    R.setTiltShift(0);
    photo = null;
  }
}
function savePhoto() {
  let shot;
  try { shot = R.snapshot(); } catch { return flashHint("Couldn't take a picture this time."); }
  const a = document.createElement("a");
  a.href = shot;
  const t = G.timeOf(st);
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
const NEWS_ID = "2026-11-water";
function whatsNew(force, back = () => {}) {
  let seen = null;
  try { seen = localStorage.getItem("lilla.news"); } catch {}
  if (!force && (seen === NEWS_ID || !st || st.backdrop)) return;
  if (!force && !$("overlay").hidden) { setTimeout(() => whatsNew(false, back), 2000); return; } // wait for any open card (the tutorial, a report)
  if (!force && st?.tutorial != null) return; // a brand-new player gets the tutorial instead
  try { localStorage.setItem("lilla.news", NEWS_ID); } catch {}
  const item = (t, d) => `<li><b>${t}</b> ${d}</li>`;
  showCard(`<h2>What's new</h2><ul class="newsList">
    ${item("Ferries.", "Press <kbd>8</kbd> twice for a pier on the shore, link two with the Line tool, and boats sail over the water: no bridge needed.")}
    ${item("Night lines.", "The clock button on a line: day only (rest overnight, cost nothing) or night only, a nattbuss.")}
    ${item("One-click fixes.", "The problems list (<kbd>P</kbd>) says how many vehicles a packed line needs, with a Buy button.")}
    ${item("Photo mode.", "Press <kbd>K</kbd>: hide the interface, pick the light, blur the edges for a miniature look, and save a picture.")}
    ${item("Share as a link.", "In the menu: the whole city in one link, nothing uploaded.")}
    ${item("Livelier streets.", "Doors open at stops, buses puff, trams lean in the bends, and cars take turns at junctions.")}
    ${item("A fairer council.", "Longer deadlines, fewer requests at once, and trust that recovers.")}
  </ul>`, [{ label: "Let's go", cls: "dark", do: back }], back);
}

// ---------------------------------------------------------------- who's that? a card for a clicked car, cyclist or rider
const CAR_NAMES = { carriage: "a horse-drawn carriage", model_t: "a Model T", humpback: "a 1940s Volvo", beetle: "a Beetle", amazon: "a Volvo Amazon", vwbus: "a VW bus", hatch: "a hatchback", estate: "an estate car", suv: "an SUV" };
function showUnit(u) {
  let extra = {};
  if (u.kind === "rider") {
    const s = G.stationById(st, u.ref.sid), p = u.ref.p;
    const dest = G.stationById(st, p.dest);
    extra = { from: s?.id, to: dest?.id, purpose: p.purpose, at: G.headOf(st, s?.id)?.name ?? s?.name, waited: Math.round(((st.t - p.t0) / G.GAME_HOUR) * 60), angry: (st.t - p.t0) / G.PATIENCE > 0.65 };
  } else if (u.kind === "car") extra = { vehicle: CAR_NAMES[u.type] ?? "a car" };
  const t = G.travellerFor(st, u.kind, u.gx, u.gy, u.seed, extra);
  if (!t) return;
  R.selectUnit(u);
  R.showTrip(t.hx, t.hy, t.dx, t.dy);
  play("click");
  let card = $("unitCard");
  if (!card) {
    card = document.createElement("div");
    card.id = "unitCard";
    card.className = "unitCard";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Who's that");
    document.body.appendChild(card);
  }
  const icon = { car: "🚗", goods: "📦", bike: "🚲", rider: "🧍" }[u.kind];
  const dName = (d) => esc(DISTRICTS[d]?.name ?? d);
  const fix = u.kind === "car" && t.why ? `<p class="unitFix">To win ${esc(t.name)} over: ${esc(t.why.startsWith("no stop near home") ? `a stop near home in ${DISTRICTS[t.a].name}` : t.why.startsWith("no stop near") ? `a stop near where they're going in ${DISTRICTS[t.b].name}` : `a line from ${DISTRICTS[t.a].name} to ${DISTRICTS[t.b].name}`)}.</p>` : "";
  card.innerHTML = `<button class="unitX" type="button" aria-label="Close">×</button>
    <div class="unitHead"><span class="unitIcon">${icon}</span><b>${esc(t.title)}</b></div>
    <div class="unitRoute"><span><small>Home</small>${dName(t.a)}</span><i aria-hidden="true">→</i><span><small>${u.kind === "goods" ? "To" : "Going to"}</small>${dName(t.b)}</span></div>
    <p>${esc(t.text)}</p>${fix}
    <div class="unitBtns"><button type="button" data-u="show">Show the trip</button><button type="button" data-u="close">Close</button></div>`;
  card.hidden = false;
  card.querySelector(".unitX").onclick = closeUnit;
  card.querySelector('[data-u="close"]').onclick = closeUnit;
  card.querySelector('[data-u="show"]').onclick = () => { R.flyTo((t.hx + t.dx) / 2, (t.hy + t.dy) / 2, Math.max(12, (Math.abs(t.hx - t.dx) + Math.abs(t.hy - t.dy)) * 0.9)); R.showTrip(t.hx, t.hy, t.dx, t.dy); };
}
function closeUnit() {
  const card = $("unitCard");
  if (card && !card.hidden) { card.hidden = true; R.selectUnit(null); R.showTrip(null); }
}

// ---------------------------------------------------------------- build menus
// The hotbar has categories (Transport, Roads): each opens a panel of tools grouped in tabs, a
// little like a city builder's menus. Number keys still pick tools directly, and open their menu.
function openCat(cat, sub = null) {
  catOpen = cat;
  const panel = $("catPanel");
  panel.hidden = !cat;
  document.querySelectorAll(".catGroup").forEach((g) => (g.hidden = g.dataset.cat !== cat));
  document.querySelectorAll(".tool.cat").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.cat === cat)));
  if (cat) showSub(cat, sub ?? panel.querySelector(`.catGroup[data-cat="${cat}"]`).dataset.last ?? panel.querySelector(`.catGroup[data-cat="${cat}"] .catTab`).dataset.sub);
  syncToolButtons();
}
function closeCat() { if (catOpen) openCat(null); }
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
  if (t === "busstop") return ["transport", stopMode === "pier" ? "ferry" : "bus"];
  return SUB_OF[t] ?? null;
}
/** Light up the tool (and its flavour, and its category) that's in use. */
function syncToolButtons() {
  const mode = tool === "streets" ? streetMode : tool === "busstop" ? stopMode : tool === "traffic" ? trafficMode : null;
  document.querySelectorAll(".tool[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === tool && (!b.dataset.mode || b.dataset.mode === mode)));
  const home = homeOf(tool);
  document.querySelectorAll(".tool.cat").forEach((b) => b.classList.toggle("active", catOpen ? catOpen === b.dataset.cat : home?.[0] === b.dataset.cat));
  // a tool picked by key opens its menu, at the tab you're on if that tab has it (Station is in
  // both Tram and Metro), else at the tool's own tab
  // (and if the menu that's open has the tool, it stays: Road is in both Transport and Roads)
  const groupOf = (c) => document.querySelector(`.catGroup[data-cat="${c}"]`);
  const openG = catOpen && groupOf(catOpen);
  let cat = home?.[0], sub = home?.[1];
  if (openG?.querySelector(".tool.active")) {
    cat = catOpen;
    const shown = openG.dataset.last;
    sub = openG.querySelector(`.catTiles[data-sub="${shown}"] .tool.active`) ? shown : openG.querySelector(".tool.active").closest(".catTiles").dataset.sub;
  } else if (home) {
    const shown = groupOf(cat)?.dataset.last;
    if (shown && groupOf(cat).querySelector(`.catTiles[data-sub="${shown}"] .tool.active`)) sub = shown;
  }
  if (cat && home && !menuLock) {
    if (catOpen !== cat) { catOpen = cat; openCat(cat, sub); }
    else if (groupOf(cat).dataset.last !== sub) showSub(cat, sub);
  }
}
/** Prices on the tiles. */
function fillPrices() {
  if (!st) return;
  const P = G.PRICES;
  const price = { track: `${kr(P.track)}/tile`, station: kr(P.station), depot: kr(P.depot), tunnel: `${kr(P.tunnel)}/tile`, bus: kr(P.busStop), pier: kr(P.pier), road: `${kr(P.road)}/tile`, lane: "150 kr/tile", carfree: "300 kr/tile", bike: "120 kr/tile", normal: "", lights: kr(G.TRAFFIC_CONTROLS.lights.cost), priority: kr(G.TRAFFIC_CONTROLS.priority.cost), roundabout: kr(G.TRAFFIC_CONTROLS.roundabout.cost), zone30: `${kr(G.TRAFFIC_CONTROLS.zone30.cost)}/tile`, nothrough: `${kr(G.TRAFFIC_CONTROLS.nothrough.cost)}/tile`, nosign: "" };
  document.querySelectorAll(".catPanel .price").forEach((el) => (el.textContent = price[el.dataset.price] ?? ""));
}
/** A tutorial step pointing at a tool inside a build menu: open the menu there, and light up its button. */
function revealTutTarget() {
  const el = document.querySelector(".catPanel .tutHi");
  if (!el) return;
  const cat = el.closest(".catGroup")?.dataset.cat, sub = el.closest(".catTiles")?.dataset.sub;
  if (!cat) return;
  if (catOpen !== cat) openCat(cat, sub); else showSub(cat, sub);
  document.querySelector(`.tool.cat[data-cat="${cat}"]`)?.classList.add("tutHi");
}
