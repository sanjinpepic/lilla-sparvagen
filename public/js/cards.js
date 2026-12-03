// cards
import { unlock, play } from "./audio.js";
import * as G from "./world.js";
import * as Modes from "./modes.js";
import { icon, pic } from "./icons.js";
import { getLang } from "./i18n.js";
import { DISTRICTS } from "./map.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createCards(ctx) {
// ---------------------------------------------------------------- cards
let cardEscape = null;
/**
 * A card with a row of actions. Actions may carry an icon name, and a group: grouped ones go in
 * labelled grids of equal buttons under the ungrouped ones (the pause menu).
 */
function showCard(html, actions, onEscape = null) {
  ctx.$("card").className = "card";
  const btn = (a, i) => `<button class="btn ${a.cls ?? ""}" data-i="${i}" type="button">${a.icon ? icon(a.icon, 18) : ""}<span>${ctx.esc(a.label)}</span></button>`;
  const indexed = actions.map((a, i) => [a, i]);
  const groups = [...new Set(actions.filter((a) => a.group).map((a) => a.group))];
  ctx.$("card").innerHTML = html + `<div class="actions">${indexed.filter(([a]) => !a.group).map(([a, i]) => btn(a, i)).join("")}</div>`
    + groups.map((g) => `<div class="menuGroup"><h4>${ctx.esc(g)}</h4><div class="menuGrid">${indexed.filter(([a]) => a.group === g).map(([a, i]) => btn(a, i)).join("")}</div></div>`).join("");
  ctx.$("overlay").hidden = false;
  cardEscape = onEscape;
  ctx.$("card").querySelectorAll(".btn[data-i]").forEach((b) => b.addEventListener("click", () => { unlock(); play("click"); const a = actions[Number(b.dataset.i)]; if (!a.keep) ctx.$("overlay").hidden = true; a.do(); }));
  ctx.$("card").querySelector(".btn")?.focus();
}

const HOW = () => `<ol>
  <li><b>Track</b> (2): draw it tile by tile. Streets are cheapest, water becomes a bridge, and all track is double so trams pass each other.</li>
  <li><b>Tunnel</b> (3): dig under houses, water and landmarks.</li>
  <li><b>Station</b> (4): click track. Right beside an existing station it becomes another platform, so lines don't queue.</li>
  <li><b>Line</b> (5): click stations in order, then Enter. Change it any time with <i>Edit</i>.</li>
  <li><b>Buy vehicles</b> in the Lines panel. Watch the rush hours, upgrade busy stations, and let people change lines at shared stations.</li>
  <li><b>Grow the city:</b> you start with ${G.CITY.start.map((d) => ctx.esc(G.CITY.districts[d].name)).join(", ")}. Cover enough of a district with stations and the clouds lift off its neighbours.</li>
</ol>`;

function helpCard() {
  const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join("");
  const row = (keys, what) => `<dt>${keys}</dt><dd>${what}</dd>`;
  showCard(`<h2>Controls</h2>
    <div class="keys">
      <div><h4>Camera</h4><dl>
        ${row("Drag", "Move the map")}
        ${row("Right-drag", "Turn and tilt")}
        ${row("Scroll", "Zoom to the cursor")}
        ${row(k("W", "A", "S", "D"), "Move (arrows too)")}
        ${row(k("Q", "E"), "Turn")}
        ${row(k("Z", "X"), "Zoom (+ and − too)")}
        ${row("Double-click", "Fly there")}
        ${row(k("Home"), "Back to the centre")}
        ${row("Minimap", "Click or drag to jump")}
      </dl></div>
      <div><h4>Building</h4><dl>
        ${row(k("1") + "–" + k("6"), "Tools")}
        ${row(k("Shift") + " drag", "Straight track")}
        ${row("Drag back", "Shorten what you draw")}
        ${row("Right-click", "Cancel")}
        ${row(k("Ctrl", "Z"), "Undo")}
        ${row(k("Ctrl", "Y"), "Redo")}
        ${row(k("Enter"), "Finish a line or edit")}
        ${row(k("Esc"), "Cancel, or the menu")}
      </dl></div>
      <div><h4>Riding and views</h4><dl>
        ${row("Click a vehicle", "Follow it")}
        ${row(k("C"), "The driver's cab")}
        ${row(k("V"), "A window seat")}
        ${row(k("Esc"), "Stop following")}
        ${row(k("P"), "Problems")}
        ${row(k("N"), "Next problem")}
        ${row(k("T"), "Traffic")}
        ${row(k("B"), "Underground")}
        ${row(k("G"), "Signals")}
        ${row(k("R"), "Metro under a full line")}
        ${row(k("U"), "Homes and shops")}
        ${row(k("K"), "Photo mode")}
      </dl></div>
      <div><h4>Game</h4><dl>
        ${row(k("Space"), "Pause and resume")}
        ${row(k(",", "."), "Slower, faster")}
        ${row(k("Tab"), "Next panel")}
        ${row(k("F"), "Fly to the station")}
        ${row(k("M"), "Mute")}
        ${row(k("?"), "This sheet")}
      </dl></div>
    </div>`, [{ label: "Got it", cls: "dark", do: () => {} }], () => {});
  ctx.$("card").classList.add("wide");
}

/** The start screen: four ways to play. */
function homeCard() {
  if (!ctx.st) { ctx.startGame(Modes.startMode("free", { seed: 7 }), true, true); ctx.st.backdrop = true; } // a city to look at behind the menu
  const career = ctx.loadSave("career");
  const sc = ctx.scores();
  const stars = Modes.CHALLENGES.reduce((a, c) => a + (sc.challenges?.[c.id] ?? 0), 0);
  const today = Modes.dayKey();
  const plan = Modes.dailyPlan(today);
  const best = sc.daily?.[today];
  const weekRun = ctx.loadSave("week");
  const free = ctx.loadSave("free");
  // a slot: its map in miniature, its city, when it was last played, and Play / New
  const when = (at) => { try { return new Date(at).toLocaleString(getLang() === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } };
  const slotRow = (mode, n, c, cur) => {
    const meta = c ? ctx.slotMeta(n, mode) : null;
    const pre = mode === "free" ? "free" : "slot";
    const what = c ? `${ctx.esc(G.CITIES[c.city ?? "stockholm"]?.name ?? "")}${mode === "career" ? ` · ${G.eraOf(c).year} · ${ctx.kr(c.money)}` : ` · ${c.lines.length} ${c.lines.length === 1 ? "line" : "lines"}`}${meta?.at ? `<small>${ctx.esc(when(meta.at))}</small>` : ""}` : "Empty";
    return `<div class="slot${cur ? " cur" : ""}">${meta?.thumb ? `<img class="slotThumb" src="${meta.thumb}" alt="">` : `<span class="slotThumb"></span>`}<b>Slot ${n}</b><span>${what}</span>${c ? btn(`${pre}-play-${n}`, "Play", cur ? "dark" : "") + btn(`${pre}-over-${n}`, "New", "ghost") : btn(`${pre}-new-${n}`, "New", "ghost")}</div>`;
  };
  const tile = (mode, sub, buttons) => `<div class="modeTile" data-mode="${mode}"><div class="mtHead"><span class="mtEmoji">${icon({ career: "city", challenge: "star", week: "calendar", free: "track" }[mode], 26)}</span><b>${Modes.MODES[mode].title}</b></div><p>${Modes.MODES[mode].text}</p>${sub ? `<div class="mtSub">${sub}</div>` : ""}<div class="mtBtns">${buttons}</div></div>`;
  const btn = (act, label, cls = "") => `<button class="btn ${cls}" data-act="${act}" type="button">${label}</button>`;
  ctx.$("card").className = "card wide home";
  ctx.$("card").innerHTML = `<div class="homeHead"><h1>Lilla Spårvägen</h1><p class="muted">A tiny Swedish tram tycoon. How long have you got?</p></div>
    <div class="modeGrid">
      ${tile("career", `<div class="slots">${[1, 2, 3].map((n) => slotRow("career", n, n === ctx.slot ? career : ctx.peekSlot(n), n === ctx.slot)).join("")}</div>`, "")}
      ${tile("challenge", `<span class="withIcon">${icon("star", 15)} ${stars} of ${Modes.CHALLENGES.length * 3} stars</span>`, btn("challenges", "Choose a challenge", "dark"))}
      ${tile("week", `Today: start in ${plan.start.map((d) => DISTRICTS[d].name).join(", ")} with ${ctx.kr(plan.money)}${plan.event ? `, ${G.EVENT_TYPES.find((t) => t.id === plan.event).title} on day ${plan.eventDay}` : ""}${plan.snow ? `, ❄️ on day ${plan.snowDay}` : ""}${best ? ` · your best: <b>${best.toLocaleString("sv-SE")}</b>` : ""}`, (weekRun?.daily === today ? btn("week-continue", "Continue", "dark") : "") + btn("week-new", weekRun?.daily === today ? "Restart" : "Play today's city", weekRun?.daily === today ? "ghost" : "dark"))}
      ${tile("free", `<div class="slots">${[1, 2, 3].map((n) => slotRow("free", n, n === ctx.freeSlot ? free : ctx.peekSlot(n, "free"), n === ctx.freeSlot)).join("")}</div>`, "")}
    </div>
    <div class="homeFoot">${btn("news", "What's new", "ghost")}${btn("import", "Load a city from a file", "ghost")}${btn("achievements", `${icon("trophy", 16)} Achievements ${ctx.ACHIEVEMENTS.filter((a) => ctx.achieved()[a.id]).length} / ${ctx.ACHIEVEMENTS.length}`, "ghost")}</div>`;
  ctx.$("overlay").hidden = false;
  cardEscape = ctx.st && !ctx.st.backdrop ? () => {} : null;
  ctx.$("card").querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
    unlock(); play("click");
    const act = b.dataset.act;
    ctx.$("overlay").hidden = true;
    if (act.startsWith("slot-play-")) { ctx.setSlot(Number(act.slice(-1))); const c = ctx.loadSave("career"); if (c) ctx.startGame(c, false); else newCareer(); }
    else if (act.startsWith("slot-new-")) { ctx.setSlot(Number(act.slice(-1))); newCareer(); }
    else if (act.startsWith("slot-over-")) {
      const n = Number(act.slice(-1)), c = ctx.peekSlot(n);
      showCard(`<h2>New city in slot ${n}?</h2><p>This replaces ${ctx.esc(G.CITIES[c?.city ?? "stockholm"]?.name ?? "the city")} (${c ? G.eraOf(c).year : ""}, ${ctx.kr(c?.money ?? 0)}) in slot ${n}. Its track, lines and grumpy passengers will be gone for good. Tip: save it to a file first (menu, Esc) if you might want it back.</p>`, [
        { label: "Keep it", cls: "dark", do: () => homeCard() },
        { label: `Replace slot ${n}`, cls: "danger", do: () => { ctx.setSlot(n); try { localStorage.removeItem(ctx.slotKey(n)); localStorage.removeItem(ctx.slotKey(n) + ".meta"); } catch {} newCareer(); } },
      ], () => homeCard());
    }
    else if (act === "career-continue") ctx.startGame(career, false);
    else if (act === "career-new") { if (career) confirmNewCareer(); else newCareer(); }
    else if (act === "challenges") challengesCard();
    else if (act === "week-continue") ctx.startGame(weekRun, false);
    else if (act === "week-new") { ctx.startGame(Modes.startMode("week", { key: today }), true); setTimeout(weekIntroCard, 50); }
    else if (act.startsWith("free-play-")) { ctx.setFreeSlot(Number(act.slice(-1))); const c = ctx.loadSave("free"); if (c) ctx.startGame(c, false); else newFree(); }
    else if (act.startsWith("free-new-")) { ctx.setFreeSlot(Number(act.slice(-1))); newFree(); }
    else if (act.startsWith("free-over-")) {
      const n = Number(act.slice(-1)), c = ctx.peekSlot(n, "free");
      showCard(`<h2>New city in slot ${n}?</h2><p>This replaces ${ctx.esc(G.CITIES[c?.city ?? "stockholm"]?.name ?? "the city")} (${c?.lines.length ?? 0} lines) in free-build slot ${n}. Tip: save it to a file first (menu, Esc) if you might want it back.</p>`, [
        { label: "Keep it", cls: "dark", do: () => homeCard() },
        { label: `Replace slot ${n}`, cls: "danger", do: () => { ctx.setFreeSlot(n); try { localStorage.removeItem(ctx.slotKeyFor("free", n)); localStorage.removeItem(ctx.slotKeyFor("free", n) + ".meta"); } catch {} newFree(); } },
      ], () => homeCard());
    }
    else if (act === "import") ctx.importCity();
    else if (act === "news") ctx.whatsNew(true, () => homeCard());
    else if (act === "achievements") ctx.achievementsCard(() => homeCard());

  }));
}
const welcomeCard = homeCard;
function newFree() {
  cityCard((city) => { ctx.startGame(Modes.startMode("free", { city }), true); ctx.flashHint(`Free build: all of ${G.CITY.name}, every vehicle, and money without end. Have fun!`); });
}

function confirmNewCareer() {
  showCard(`<h2>Start a new city?</h2><p>Your current city, its track and its grumpy passengers will be gone for good.</p>`, [
    { label: "Keep my city", cls: "dark", do: () => homeCard() },
    { label: "Yes, new city", cls: "danger", do: () => { try { localStorage.removeItem(ctx.SAVE_KEY); } catch {} newCareer(); } },
  ], () => homeCard());
}
const START_NAMES = () => G.CITY.start.map((d) => ctx.esc(G.CITY.districts[d].name)).join(", ").replace(/, ([^,]*)$/, " and $1");
/** Pick a city to start in. */
function cityCard(then) {
  ctx.$("card").className = "card wide home";
  ctx.$("card").innerHTML = `<div class="homeHead"><h2>Choose your city</h2><p class="muted">Each city has its own map, districts, goals and events. Later you can connect cities with trains and planes.</p></div>
    <div class="cityGrid">${G.CITY_LIST.map((c) => `<button class="cityTile" data-city="${c.id}" type="button">
      <span class="cityName">${ctx.esc(c.name)}</span>
      <span class="cityStart">Start in ${c.start.map((d) => ctx.esc(c.districts[d].name)).join(", ")}</span>
      <span class="cityBlurb">${ctx.esc(c.blurb)}</span>
    </button>`).join("")}</div>
    <div class="actions"><button class="btn ghost" data-back type="button">◂ Back</button></div>`;
  ctx.$("overlay").hidden = false;
  cardEscape = () => homeCard();
  ctx.$("card").querySelector("[data-back]").addEventListener("click", () => { play("click"); homeCard(); });
  ctx.$("card").querySelectorAll("[data-city]").forEach((b) => b.addEventListener("click", () => { unlock(); play("click"); ctx.$("overlay").hidden = true; then(b.dataset.city); }));
}
function newCareer(city = null) {
  if (!city) { cityCard((c) => newCareer(c)); return; }
  ctx.startGame(Modes.startMode("career", { city }), true);
  let seen = false;
  try { seen = localStorage.getItem(ctx.TUT_KEY) === "1"; } catch {}
  setTimeout(() => showCard(`<h2>Hej, transport chief!</h2><p>It's 1904, a Monday at 06:00. The first electric trams are ready, and ${ctx.esc(G.CITY.name)} wakes up in an hour. You have <b>${ctx.kr(ctx.st.money)}</b> and three districts: ${START_NAMES()}.</p><p>${seen ? "Want the quick tour again, or straight to work?" : "New here? A short guided tour shows you the ropes in a few minutes."}</p>`, [
    { label: seen ? "Show me again" : "Show me how", cls: seen ? "ghost" : "dark", do: () => ctx.startTutorial() },
    { label: "I know how to play", cls: seen ? "dark" : "ghost", do: () => { ctx.setTool("track"); ctx.pausedHint(); } },
  ]), 50);
}

const CHAL_CITIES = [["stockholm", "Stockholm"], ["goteborg", "Göteborg"], ["malmo", "Malmö"]];
/** Pick a challenge: what it asks, and the stars you've earned, city by city. */
function challengesCard() {
  const sc = ctx.scores();
  const starRow = (n) => [0, 1, 2].map((k) => `<span class="${k < n ? "on" : ""}">★</span>`).join("");
  ctx.$("card").className = "card wide home";
  ctx.$("card").innerHTML = `<div class="homeHead"><h2 class="withIcon">${icon("target", 24)} Challenges</h2><p class="muted">Short puzzles. You can pause any time to build: time only runs when you let it.</p></div>
    <div class="chalList">${CHAL_CITIES.map(([city, name]) => `<h3 class="chalCity">${name}</h3>
    <div class="chalGrid">${Modes.CHALLENGES.filter((c) => (c.city ?? "stockholm") === city).map((c) => `<div class="chal"><div class="chalHead"><span class="mtEmoji">${pic(c.emoji, 20)}</span><b>${ctx.esc(c.title)}</b><span class="starRow">${starRow(sc.challenges?.[c.id] ?? 0)}</span></div>
      <p>${ctx.esc(c.text)}</p><ol class="starReq">${c.stars.map((s, k) => `<li>${"★".repeat(k + 1)} ${ctx.esc(s)}</li>`).join("")}</ol>
      <button class="btn dark" data-c="${c.id}" type="button">Play</button></div>`).join("")}</div>`).join("")}</div>
    <div class="actions"><button class="btn ghost" data-back type="button">◂ Back</button></div>`;
  ctx.$("overlay").hidden = false;
  cardEscape = () => homeCard();
  ctx.$("card").querySelector("[data-back]").addEventListener("click", () => { play("click"); homeCard(); });
  ctx.$("card").querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => {
    unlock(); play("click");
    ctx.$("overlay").hidden = true;
    startChallenge(b.dataset.c);
  }));
}
function startChallenge(id) {
  const c = Modes.challengeById(id);
  ctx.startGame(Modes.startMode("challenge", { id }), true);
  ctx.setSpeed(0);
  showCard(`<h2 class="withIcon">${pic(c.emoji, 24)} ${ctx.esc(c.title)}</h2><p>${ctx.esc(c.text)}</p><ol class="starReq big">${c.stars.map((s, k) => `<li>${"★".repeat(k + 1)} ${ctx.esc(s)}</li>`).join("")}</ol><p class="muted">You have <b>${ctx.kr(c.money)}</b>. The game is paused: build first, then press <kbd>Space</kbd> to start the clock.</p>`, [
    { label: "Let's go", cls: "dark", do: () => {} },
  ], () => {});
}
function weekIntroCard() {
  const p = Modes.dailyPlan(ctx.st.daily);
  showCard(`<h2 class="withIcon">${icon("calendar", 24)} City of the day</h2><p>One week in ${p.start.map((d) => `<b>${DISTRICTS[d].name}</b>`).join(", ")}, with ${ctx.kr(p.money)}${p.trains ? " and metros and trains already unlocked" : ""}.${p.event ? ` Watch out for ${G.EVENT_TYPES.find((t) => t.id === p.event).title.toLowerCase()} on day ${p.eventDay}.` : ""}${p.snow ? ` Snow is forecast for day ${p.snowDay}.` : ""}</p>
    <p>At the end of Sunday you get a score: <b>happy riders count most</b>, profit helps. Everybody gets the same city today, so compare with friends.</p>`, [
    { label: "Start the week", cls: "dark", do: () => ctx.setSpeed(1) },
  ], () => {});
}

function introCard() {
  showCard(`<h2>Hej, transport chief!</h2><p>${ctx.st.mode === "career" ? `It's 1904, a Monday at 06:00. The first electric trams are ready, and ${G.CITY.name} wakes up in an hour.` : `It's Monday, 06:00. ${G.CITY.name} wakes up in an hour.`} Everybody needs to get somewhere. You have <b>${ctx.kr(ctx.st.money)}</b>. Connect the islands, keep people moving through the rush hours, and become the <b>Spårvägskung</b>.</p>${HOW()}<p class="muted">Press <kbd>?</kbd> any time for all controls.</p>`, [
    { label: "Let's build!", cls: "dark", do: () => { ctx.setTool("track"); ctx.pausedHint(); } },
  ]);
}

  return {
    showCard,
    HOW,
    helpCard,
    homeCard,
    welcomeCard,
    startChallenge,
    weekIntroCard,
    introCard,
    get cardEscape() { return cardEscape; }, set cardEscape(v) { cardEscape = v; },
  };
}
