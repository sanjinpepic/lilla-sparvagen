// achievements (kept across all your games)
import { DISTRICTS, ZONE } from "./map.js";
import * as Modes from "./modes.js";
import { play } from "./audio.js";
import { icon } from "./icons.js";
import * as G from "./world.js";
import { MODEL } from "./fleet.js";

// helpers for the checks: what a city runs, and how much of something it has
const countRoad = (s, t) => { let n = 0; if (s.roadType) for (let i = 0; i < s.roadType.length; i++) if (s.roadType[i] === t && s.zone[i] === ZONE.STREET) n++; return n; };
const running = (s) => s.vehicles.filter((v) => !s.lines.find((l) => l.id === v.line)?.heritage);
const baseIds = (s) => new Set(running(s).map((v) => G.VEHICLES[v.type]?.base ?? v.type));
const countries = (s) => new Set([...baseIds(s)].map((id) => MODEL[id]?.city === "Sweden" || ["Stockholm", "Göteborg", "Malmö"].includes(MODEL[id]?.city) ? "Sweden" : MODEL[id]?.flag ?? MODEL[id]?.city));
const linesWith = (s, f) => s.lines.filter((l) => !l.heritage && f(l) && s.vehicles.some((v) => v.line === l.id)).length;
const waterTrack = (s) => { let n = 0; for (let i = 0; i < s.track.length; i++) if (s.grid[i] === "~" && G.hasSurfaceTrack(s, i)) n++; return n; };
const threeLevels = (s) => { const at = {}; for (const q of s.stations) if (!q.bus && !q.ferry && !q.airport) (at[q.y * 1000 + q.x] ??= new Set()).add(q.under ? "u" : q.high ? "h" : "s"); return Object.values(at).some((v) => v.size === 3); };
const aStreak = (s) => { let run = 0, best = 0; for (const w of s.weeks ?? []) { run = w.grade === "A" ? run + 1 : 0; best = Math.max(best, run); } return best; };
const career = (s) => s.mode === "career";
const airTo = (s) => (s.links ?? []).filter((l) => l.mode === "air");

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createAchievements(ctx) {
// ---------------------------------------------------------------- achievements (kept across all your games)
const ACH_KEY = "lilla.achievements";
const ACHIEVEMENTS = [
  // ---- the first steps
  { id: "firstLine", group: "Getting going", icon: "tram", title: "Första linjen", text: "Run your first line.", check: (s) => s.lines.some((l) => !l.heritage && s.vehicles.some((v) => v.line === l.id)) },
  { id: "gradeA", icon: "star", title: "Lagom perfect", text: "Get an A in a weekly report.", check: (s) => (s.weeks ?? []).some((w) => w.grade === "A") },
  { id: "dagenH", icon: "sign", title: "Håll höger", text: "Live through Dagen H.", check: (s) => !!s.history?.dagenH },
  { id: "keptTrams", icon: "heart", title: "Kept the trams", text: "Keep your trams in the tram vote, and see them proven right in 2002.", check: (s) => s.history?.tramVote === "kept" && !!s.history?.tramsBack },
  { id: "carfreeOld", icon: "tree", title: "Car-free old town", text: "Make 6 tiles of an old town car-free.", check: (s) => { if (!s.streetRule) return false; let n = 0; for (let i = 0; i < s.streetRule.length; i++) if (s.streetRule[i] === 2 && DISTRICTS[s.grid[i]]?.kind === "old") n++; return n >= 6; } },
  { id: "cityForPeople", icon: "walk", title: "A city for people", text: "Make 80% of all trips possible without a car.", check: (s) => (s.tripStats?.carFree ?? 0) >= 0.8 && (s.tripStats?.trips ?? 0) > 1500 },
  { id: "avenyn", icon: "walk", title: "Avenyn", text: "Build 6 tiles of promenade.", check: (s) => countRoad(s, 4) >= 6 },
  { id: "motorvag", icon: "car", title: "Motorvägen", text: "Build 5 tiles of highway. The council cheers; the neighbours don't.", check: (s) => countRoad(s, 3) >= 5 },
  { id: "rivningen", icon: "bulldoze", title: "Rivningen", text: "Tear down 3 tiles of highway: rebuild them as streets, boulevards or promenades.", check: (s) => (s.history?.highwayGone ?? 0) >= 3 },
  { id: "bikeCity", icon: "bike", title: "Cykelstaden", text: "Get 10% of trips cycled.", check: (s) => (s.tripStats?.bike ?? 0) >= 0.1 },
  { id: "everyone", icon: "smile", title: "Everyone gets there", text: "Every resident of a city gets there without a car (at least 15 of them).", check: (s) => (s.residents ?? []).length >= 15 && s.residents.every((p) => ["walk", "ride", "bike"].includes(p.mode)) },
  { id: "era4", icon: "calendar", title: "Spårväg City", text: "Reach 2002 in a career.", check: (s) => s.mode === "career" && (s.era ?? 1) >= 4 },
  { id: "tycoon", icon: "trophy", title: "Spårvägskung", text: "Have 3 000 000 kr in the bank in a career.", check: (s) => s.mode === "career" && s.money >= 3e6 },
  { id: "connected", icon: "route", title: "Sverige runt", text: "Open two links to other cities.", check: (s) => (s.links ?? []).length >= 2 },
  { id: "stars", icon: "target", title: "Challenge champion", text: "Earn 30 challenge stars.", check: () => { const sc = ctx.scores(); return Modes.CHALLENGES.reduce((a, c) => a + (sc.challenges?.[c.id] ?? 0), 0) >= 30; } },
  // ---- building
  { id: "under", group: "Building", icon: "tunnel", title: "Under jord", text: "Open an underground station.", check: (s) => s.stations.some((q) => q.under) },
  { id: "high", icon: "bolt", title: "Över gatorna", text: "Open a station up on a viaduct.", check: (s) => s.stations.some((q) => q.high) },
  { id: "threeLevels", icon: "station", title: "Tre våningar", text: "Give one station a platform on all three levels: tunnel, street and viaduct.", check: threeLevels },
  { id: "hub", icon: "station", title: "Knutpunkt", text: "Upgrade a station to a Hub.", check: (s) => s.stations.some((q) => (q.tier ?? 0) >= 2) },
  { id: "interchange", icon: "route", title: "Bytespunkt", text: "Make a station where three kinds of transport meet.", check: (s) => s.stations.some((q) => (q.modes?.length ?? 0) >= 3) },
  { id: "grandCentral", icon: "trophy", title: "Centralstationen", text: "Build the city's Grand Central.", check: (s) => s.stations.some((q) => (q.tier ?? 0) >= 3) },
  { id: "levelCrossing", icon: "sign", title: "Bommarna går ner", text: "Run a line over a level crossing.", check: (s) => s.lines.some((l) => s.vehicles.some((v) => v.line === l.id) && (l.path ?? []).some((p) => !p[2] && G.isLevelCrossing(s, G.idx(p[0], p[1])))) },
  { id: "bridges", icon: "road", title: "Brobyggaren", text: "Lay 10 tiles of track over water.", check: (s) => waterTrack(s) >= 10, progress: (s) => [waterTrack(s), 10] },
  { id: "tenLines", icon: "route", title: "Linjenätet", text: "Run 10 lines at once.", check: (s) => linesWith(s, () => true) >= 10, progress: (s) => [linesWith(s, () => true), 10] },
  { id: "ferry", icon: "boat", title: "Skärgården", text: "Run a ferry line.", check: (s) => linesWith(s, (l) => l.ferry) >= 1 },
  { id: "buses", icon: "bus", title: "Busslinjer", text: "Run 3 bus lines.", check: (s) => linesWith(s, (l) => l.bus) >= 3, progress: (s) => [linesWith(s, (l) => l.bus), 3] },
  { id: "relief", icon: "tunnel", title: "Avlastningen", text: "Build a metro under a full tram line (its problem's Metro under it).", check: (s) => (s.reliefs ?? 0) >= 1 },
  { id: "signals", icon: "light", title: "Ställverket", text: "Give a line right of way where tunnels meet.", check: (s) => Object.keys(s.junctionPrio ?? {}).length >= 1 },
  { id: "comeRound", icon: "route", title: "Runt igen", text: "Run a line that calls at the same station twice.", check: (s) => linesWith(s, (l) => new Set(l.stations).size < l.stations.length) >= 1 },
  { id: "driverless", icon: "bolt", title: "Förarlöst", text: "Run a metro without drivers.", check: (s) => linesWith(s, (l) => l.driverless) >= 1 },
  { id: "sandbox", icon: "city", title: "Sandlådan", text: "Run 10 lines in a free-build city.", check: (s) => !!s.creative && linesWith(s, () => true) >= 10, progress: (s) => [s.creative ? linesWith(s, () => true) : 0, 10] },
  // ---- riders and the council
  { id: "riders100k", group: "Riders and the council", icon: "people", title: "Hundratusen", text: "Carry 100 000 riders in one city.", check: (s) => s.delivered >= 1e5, progress: (s) => [s.delivered, 1e5] },
  { id: "riders1m", icon: "people", title: "En miljon", text: "Carry a million riders in one city.", check: (s) => s.delivered >= 1e6, progress: (s) => [s.delivered, 1e6] },
  { id: "happy95", icon: "smile", title: "Nöjda resenärer", text: "Have 95% of riders happy in a weekly report (with at least 2 000 riders).", check: (s) => (s.weeks ?? []).some((w) => w.happy >= 0.95 && w.riders >= 2000) },
  { id: "streak", icon: "star", title: "Tre raka", text: "Get an A three weeks running.", check: (s) => aStreak(s) >= 3, progress: (s) => [aStreak(s), 3] },
  { id: "promises", icon: "check", title: "Ett löfte är ett löfte", text: "Keep 10 of the council's requests in one city.", check: (s) => (s.kept ?? 0) >= 10, progress: (s) => [s.kept ?? 0, 10] },
  { id: "trust", icon: "bank", title: "Rådets favorit", text: "Win the council's trust up to 90.", check: (s) => career(s) && (s.trust ?? 0) >= 90, progress: (s) => [Math.round(s.trust ?? 0), 90] },
  // ---- through the years
  { id: "era2", group: "Through the years", icon: "calendar", title: "Tunnelbanan", text: "Reach 1950 in a career.", check: (s) => career(s) && (s.era ?? 1) >= 2 },
  { id: "era3", icon: "calendar", title: "Pendeltåget", text: "Reach 1968 in a career.", check: (s) => career(s) && (s.era ?? 1) >= 3 },
  { id: "today", icon: "clock", title: "I dag", text: "Bring a career's clock all the way to 2026.", check: (s) => career(s) && G.yearOf(s) >= 2026 },
  { id: "vintage", icon: "heart", title: "Veteranen", text: "Still run a tram from before 1930 in 2002 or later.", check: (s) => career(s) && (s.era ?? 1) >= 4 && running(s).some((v) => G.VEHICLES[v.type]?.kind === "tram" && (G.YEAR_OF[G.VEHICLES[v.type].base] ?? 1904) < 1930) },
  { id: "goteborg", icon: "city", title: "Lilla London", text: "Reach 1950 in a Göteborg career.", check: (s) => career(s) && s.city === "goteborg" && (s.era ?? 1) >= 2 },
  { id: "malmo", icon: "city", title: "Över sundet", text: "Reach 1950 in a Malmö career.", check: (s) => career(s) && s.city === "malmo" && (s.era ?? 1) >= 2 },
  // ---- the fleet
  { id: "fleet50", group: "The fleet", icon: "tram", title: "Vagnparken", text: "Own 50 vehicles in one city.", check: (s) => running(s).length >= 50, progress: (s) => [running(s).length, 50] },
  { id: "coupled", icon: "tram", title: "Dubbelkopplat", text: "Run a coupled set: two vehicles as one.", check: (s) => running(s).some((v) => (G.VEHICLES[v.type]?.units ?? 1) > 1) },
  { id: "collector", icon: "star", title: "Samlaren", text: "Run 12 different models in one city.", check: (s) => baseIds(s).size >= 12, progress: (s) => [baseIds(s).size, 12] },
  { id: "worldTour", icon: "map", title: "Jorden runt", text: "Run vehicles from 8 different countries in one city.", check: (s) => countries(s).size >= 8, progress: (s) => [countries(s).size, 8] },
  { id: "tatra", icon: "tram", title: "Tatra!", text: "Run a Tatra tram.", check: (s) => ["cz_t3", "cz_k2", "cz_kt8"].some((id) => baseIds(s).has(id)) },
  { id: "bullet", icon: "bolt", title: "Kulan", text: "Run a Shinkansen.", check: (s) => ["jp_0", "jp_e5"].some((id) => baseIds(s).has(id)) },
  // ---- flying
  { id: "takeoff", group: "Flying", icon: "flag", title: "Lyftet", text: "Open an air route.", check: (s) => airTo(s).length >= 1 },
  { id: "jumbo", icon: "flag", title: "Jumbon", text: "Fly a Boeing 747.", check: (s) => airTo(s).some((l) => (l.planes ?? []).some((p) => p.type === "b747")) },
  { id: "longHaul", icon: "map", title: "Långt bort", text: "Fly to New York, Tokyo or Bangkok.", check: (s) => airTo(s).some((l) => ["newyork", "tokyo", "bangkok"].includes(l.to) && (l.planes ?? []).length) },
  { id: "airline", icon: "route", title: "Flygbolaget", text: "Fly 8 routes at once.", check: (s) => airTo(s).filter((l) => (l.planes ?? []).length).length >= 8, progress: (s) => [airTo(s).filter((l) => (l.planes ?? []).length).length, 8] },
];
function achieved() { try { return JSON.parse(localStorage.getItem(ACH_KEY)) ?? {}; } catch { return {}; } }
let achAt = 0;
function checkAchievements() {
  if (!ctx.st || ctx.st.backdrop) return;
  const got = achieved();
  let changed = false;
  for (const a of ACHIEVEMENTS) {
    if (got[a.id]) continue;
    let ok = false;
    try { ok = a.check(ctx.st); } catch {}
    if (!ok) continue;
    got[a.id] = new Date().toISOString().slice(0, 10);
    changed = true;
    ctx.toast(a.icon, `Achievement: ${a.title}`, a.text);
    ctx.chron(a.icon, `Achievement: ${a.title}.`);
    ctx.news(`Achievement unlocked: ${a.title}.`);
    play("goal");
  }
  if (changed) try { localStorage.setItem(ACH_KEY, JSON.stringify(got)); } catch {}
}
function achievementsCard(back = () => {}) {
  const got = achieved();
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  const s = ctx.st && !ctx.st.backdrop ? ctx.st : null;
  const bar = (a) => {
    if (!s || !a.progress) return `<span class="when todo">Not yet</span>`;
    let p = null;
    try { p = a.progress(s); } catch {}
    if (!p) return `<span class="when todo">Not yet</span>`;
    const [have, need] = p, k = Math.max(0, Math.min(1, have / need));
    return `<span class="achProgress"><span class="meter"><i style="width:${Math.round(k * 100)}%"></i></span><small>${Math.min(have, need).toLocaleString("sv-SE")} / ${need.toLocaleString("sv-SE")}</small></span>`;
  };
  const card = (a) => `<div class="ach${got[a.id] ? "" : " locked"}"><span class="medal" aria-hidden="true">${icon(a.icon, 20)}</span><div><b>${ctx.esc(a.title)}</b><small>${ctx.esc(a.text)}</small>${got[a.id] ? `<span class="when">${icon("check", 12)} ${new Date(got[a.id]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>` : bar(a)}</div></div>`;
  // sections in the order the list gives them
  const groups = [];
  for (const a of ACHIEVEMENTS) { if (a.group || !groups.length) groups.push({ title: a.group ?? "Getting going", list: [] }); groups[groups.length - 1].list.push(a); }
  ctx.showCard(`<h2>Achievements <span class="muted">${n} of ${ACHIEVEMENTS.length}</span></h2><div class="achList">${groups.map((g) => `<h4 class="achHead">${ctx.esc(g.title)} <span class="muted">${g.list.filter((a) => got[a.id]).length} / ${g.list.length}</span></h4><div class="achGrid">${g.list.map(card).join("")}</div>`).join("")}</div>`, [{ label: "Done", cls: "dark", do: back }], back);
  ctx.$("card").classList.add("wide");
}

  return {
    ACHIEVEMENTS,
    achieved,
    checkAchievements,
    achievementsCard,
    get achAt() { return achAt; }, set achAt(v) { achAt = v; },
  };
}
