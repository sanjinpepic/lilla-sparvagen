// First-time tips: the first time one of the deeper systems could help, a short toast says where
// to find it. Each shows once per city (kept in st.tips), at most one every half minute, never in
// a challenge, a backdrop city or during the tutorial.
import * as G from "./world.js";
import { tr } from "./i18n.js";

const GAP = 30000; // ms between two tips
const TIPS = [
  { id: "decline", icon: "alert", title: "The people who came with the line",
    text: "Where a line stops running, the shops shut first, then the storeys it brought come down and their people leave. Keep a line running where the town grew round it.",
    when: (st) => (st.growLog ?? []).some((v) => v < 0) },
  { id: "growthview", icon: "city", title: "Watch your city grow",
    text: "Press U until the growth view: green where your network built, red where it was lost again. Replay plays it back from the first storey.",
    when: (st) => G.growthTotals(st).built >= 40 },
  { id: "rush", icon: "clock", title: "Packed in the rush hour?",
    text: "On a line's page, give it a timetable, then pick a Rush hour interval: it runs more often 7–9 and 16–18:30, and spares its vehicles the rest of the day.",
    when: (st, pr) => G.inRush(st) && pr.list.some((q) => (q.kind === "line" && /packed/.test(q.text)) || (q.kind === "station" && q.sev >= 1.6)) },
  { id: "views", icon: "map", title: "Four views of the city",
    text: "Press U: homes and shops, then what land is worth, then noise and air, then what your network grew. Good lines lift land values; highways drag them down.",
    when: (st) => (st.open?.length ?? 0) >= 8 || st.roadType?.some((t) => t === 3) },
  { id: "netmap", icon: "map", title: "Your network as a map",
    text: "Lines tab ▸ Map draws your lines as a transit diagram, day or night service, ready to download.",
    when: (st) => st.lines.filter((l) => !l.freight).length >= 4 },
  { id: "find", icon: "search", title: "Find anything, do anything",
    text: "Press / to find a station, line, district or sight. Right-click the map (with the hand tool) for what you can do right there.",
    when: (st) => st.lines.length >= 3 },
  { id: "zones", icon: "ticket", title: "Out to the edges",
    text: "Your network reaches the outer ring. City tab ▸ Ticket prices: try zones A·B·C, and a monthly pass that keeps regulars riding.",
    when: (st) => st.stations.some((s) => !s.bus && !s.ferry && !s.portal && !s.airport && G.fareZone(s) >= 2) && st.lines.length >= 2 },
  { id: "perks", icon: "bike", title: "Extras for a big station",
    text: "An upgraded station can add park and ride (drivers leave the car at the edge) or bike share (riders come from further off). See its station page.",
    when: (st) => st.stations.some((s) => (s.tier ?? 0) >= 1) },
  { id: "loan", icon: "bank", title: "Short of money?",
    text: "City tab ▸ Town hall: the bank lends up to 300 000 kr over ten weeks. Cheaper than going into the red, which costs 2% a day.",
    when: (st) => st.t > G.WEEK && st.money < 15000 && !(st.loans ?? []).length },
  { id: "hall", icon: "flag", title: "Politics comes to town",
    text: "From now on the city votes every four years (more riders without a car, a friendlier council), and a private bus company may start up where you have no line. City tab ▸ Town hall.",
    when: (st) => st.mode === "career" && (st.era ?? 1) >= 2 },
  { id: "mega", icon: "city", title: "Think big",
    text: "A megaproject is possible now: years in the planning, weeks to build, and more people choose your network for good. City tab ▸ Town hall.",
    when: (st) => G.megaList(st).some((p) => !st.megaprojects?.[p.id] && (st.mode !== "career" || (st.era ?? 1) >= p.era) && st.money >= p.cost * 0.6) },
  { id: "freight", icon: "tram", title: "Goods by rail",
    text: "Your railway leaves the map now. Make a station among the jobs your freight yard (its station page): goods trains pay by the tonne, and take lorries off the streets.",
    when: (st) => !st.yard && (st.links ?? []).some((l) => l.mode === "rail") },
];

/** Built once by main.js; `ctx` reads the game's live state. */
export function createTips(ctx) {
  let last = -Infinity;
  /** Once a second or so, with the latest problems report. */
  function check(problems) {
    const st = ctx.st, now = performance.now();
    if (!st || st.backdrop || st.mode === "challenge" || st.tutorial != null || !problems) return;
    if (now - last < GAP) return;
    for (const t of TIPS) {
      if (st.tips?.[t.id]) continue;
      let hit = false;
      try { hit = !!t.when(st, problems); } catch { hit = false; }
      if (!hit) continue;
      st.tips = { ...(st.tips ?? {}), [t.id]: true };
      last = now;
      ctx.toast(t.icon, t.title, t.text, 9000); // long enough to read
      ctx.news(`${tr(t.title)} ${tr(t.text)}`); // each half translated on its own
      return;
    }
  }
  return { check, TIPS };
}
