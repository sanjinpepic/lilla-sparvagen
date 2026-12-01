// First-time tips: the first time one of the deeper systems could help, a short toast says where
// to find it. Each shows once per city (kept in st.tips), at most one every half minute, never in
// a challenge, a backdrop city or during the tutorial.
import * as G from "./world.js";
import { tr } from "./i18n.js";

const GAP = 30000; // ms between two tips
const tunnelJunction = (st) => { for (let i = 0; i < st.track.length; i++) { const x = i % 96, y = (i / 96) | 0; if ((st.track[i] || st.deep?.[i]) && G.isTunnelJunction(st, x, y) && G.linesThroughJunction(st, x, y).length >= 2) return true; } return false; };
const TIPS = [
  { id: "relief", icon: "tram", title: "No room for more trams?",
    text: "A line that queues nose to tail can get a metro underneath: its problem (P) has Metro under it. You see the tunnel on the map first, with its price; platforms go right under its stops, so people change on the spot.",
    when: (st, pr) => pr.list.some((q) => q.relief) },
  { id: "underground", icon: "tunnel", title: "Down in the tunnels",
    text: "Press B (or the purple button) for the Underground view: the city above is put away, Track draws tunnel, stations go below the street, and depots can go on a tunnel siding.",
    when: (st) => st.track.some((t) => t & G.TUNNEL) || st.deep?.some((t) => t) },
  { id: "signals", icon: "light", title: "Signals where tunnels meet",
    text: "Where metro lines share a junction, one can have right of way: in the Underground view (B), pick Roads ▸ Traffic and click the junction. Each click gives the next line through it priority.",
    when: (st) => tunnelJunction(st) },
  { id: "busdepot", icon: "bus", title: "Where buses start",
    text: "A bus line needs a depot its buses can drive to: a bus garage on a lot by a street, or a tram depot on (or beside) a street they use.",
    when: (st) => st.depotRule && st.lines.some((l) => l.bus) },
  { id: "addend", icon: "line", title: "Lines that come round again",
    text: "Editing a line, Add stops at the end (or Shift+click) adds stations in order, like drawing it: a line can call at a stop twice, A → B → C → B → A, and the numbers on the map show the order.",
    when: (st) => st.lines.filter((l) => !l.freight).length >= 3 },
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
  /** Keep quiet for a while (another message is on screen). */
  function hold(ms) { last = Math.max(last, performance.now() + ms - GAP); }
  return { check, hold, TIPS };
}
