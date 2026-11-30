// achievements (kept across all your games)
import { DISTRICTS } from "./map.js";
import * as Modes from "./modes.js";
import { play } from "./audio.js";
import { icon } from "./icons.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createAchievements(ctx) {
// ---------------------------------------------------------------- achievements (kept across all your games)
const ACH_KEY = "lilla.achievements";
const ACHIEVEMENTS = [
  { id: "firstLine", icon: "tram", title: "Första linjen", text: "Run your first line.", check: (s) => s.lines.some((l) => !l.heritage && s.vehicles.some((v) => v.line === l.id)) },
  { id: "gradeA", icon: "star", title: "Lagom perfect", text: "Get an A in a weekly report.", check: (s) => (s.weeks ?? []).some((w) => w.grade === "A") },
  { id: "dagenH", icon: "sign", title: "Håll höger", text: "Live through Dagen H.", check: (s) => !!s.history?.dagenH },
  { id: "keptTrams", icon: "heart", title: "Kept the trams", text: "Keep your trams in the tram vote, and see them proven right in 2002.", check: (s) => s.history?.tramVote === "kept" && !!s.history?.tramsBack },
  { id: "carfreeOld", icon: "tree", title: "Car-free old town", text: "Make 6 tiles of an old town car-free.", check: (s) => { if (!s.streetRule) return false; let n = 0; for (let i = 0; i < s.streetRule.length; i++) if (s.streetRule[i] === 2 && DISTRICTS[s.grid[i]]?.kind === "old") n++; return n >= 6; } },
  { id: "cityForPeople", icon: "walk", title: "A city for people", text: "Make 80% of all trips possible without a car.", check: (s) => (s.tripStats?.carFree ?? 0) >= 0.8 && (s.tripStats?.trips ?? 0) > 1500 },
  { id: "bikeCity", icon: "bike", title: "Cykelstaden", text: "Get 10% of trips cycled.", check: (s) => (s.tripStats?.bike ?? 0) >= 0.1 },
  { id: "everyone", icon: "smile", title: "Everyone gets there", text: "Every resident of a city gets there without a car (at least 15 of them).", check: (s) => (s.residents ?? []).length >= 15 && s.residents.every((p) => ["walk", "ride", "bike"].includes(p.mode)) },
  { id: "era4", icon: "calendar", title: "Spårväg City", text: "Reach 2002 in a career.", check: (s) => s.mode === "career" && (s.era ?? 1) >= 4 },
  { id: "tycoon", icon: "trophy", title: "Spårvägskung", text: "Have 3 000 000 kr in the bank in a career.", check: (s) => s.mode === "career" && s.money >= 3e6 },
  { id: "connected", icon: "route", title: "Sverige runt", text: "Open two links to other cities.", check: (s) => (s.links ?? []).length >= 2 },
  { id: "stars", icon: "target", title: "Challenge champion", text: "Earn 30 challenge stars.", check: () => { const sc = ctx.scores(); return Modes.CHALLENGES.reduce((a, c) => a + (sc.challenges?.[c.id] ?? 0), 0) >= 30; } },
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
  ctx.showCard(`<h2>Achievements <span class="muted">${n} of ${ACHIEVEMENTS.length}</span></h2><div class="achGrid">${ACHIEVEMENTS.map((a) => `<div class="ach${got[a.id] ? "" : " locked"}"><span class="medal" aria-hidden="true">${icon(a.icon, 20)}</span><div><b>${ctx.esc(a.title)}</b><small>${ctx.esc(a.text)}</small>${got[a.id] ? `<span class="when">${icon("check", 12)} ${new Date(got[a.id]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>` : `<span class="when todo">Not yet</span>`}</div></div>`).join("")}</div>`, [{ label: "Done", cls: "dark", do: back }], back);
}

  return {
    ACHIEVEMENTS,
    achieved,
    checkAchievements,
    achievementsCard,
    get achAt() { return achAt; }, set achAt(v) { achAt = v; },
  };
}
