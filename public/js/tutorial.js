// Lilla Spårvägen: the first-hour tutorial for Grow Stockholm.
// Each step says what to do, lights up the control to use (target), can show glowing tiles on
// the map (guide), and moves on by itself once done(ctx) is true. Steps with next: true wait
// for the player to press Next instead.
import { HAS, idx, CITY } from "./world.js";
import { W, H, ZONE, DISTRICTS } from "./map.js";

/** The longest straight street in the open districts (up to 21 tiles): the first track goes there. */
export function bestStreet(st) {
  if (st._street) return st._street;
  const ok = (x, y) => { const i = idx(x, y); return st.zone[i] === ZONE.STREET && st.open?.includes(st.grid[i]) && st.landmark[i] < 0; };
  let best = [];
  const scan = (len, at) => {
    for (let a = 0; a < len; a++) {
      let run = [];
      for (let b = 0; b < len; b++) {
        const [x, y] = at(b, a);
        if (ok(x, y)) { run.push([x, y]); if (run.length > best.length) best = run.slice(0, 21); } else run = [];
      }
    }
  };
  scan(W, (b, a) => [b, a < H ? a : 0]); // rows (a = y)
  scan(W, (b, a) => (a < W && b < H ? [a, b] : [0, 0])); // columns (a = x)
  st._street = best.length > 21 ? best.slice(0, 21) : best;
  Object.defineProperty(st, "_street", { enumerable: false, writable: true, value: st._street });
  return st._street;
}
const trackOn = (st, tiles) => tiles.filter(([x, y]) => st.track[idx(x, y)] & HAS).length;
const heads = (st) => st.stations.filter((s) => (s.group ?? s.id) === s.id && !s.ferry); // the old ferry piers don't count
/** Your own lines and vehicles: not the ferry a Stockholm career starts with. */
const own = (st) => { const lines = st.lines.filter((l) => !l.ferry); const ids = new Set(lines.map((l) => l.id)); return { lines, vehicles: st.vehicles.filter((v) => ids.has(v.line)) }; };

/** Two tiles of siding off the west end of the first line (where a depot fits nicely). */
function sidingGuide(st) {
  const l = own(st).lines[0];
  if (!l?.path?.length) return [];
  const [ax, ay] = l.path[0], [bx, by] = l.path[1] ?? l.path[0];
  const dx = Math.sign(ax - bx), dy = Math.sign(ay - by);
  return [[ax + dx, ay + dy], [ax + 2 * dx, ay + 2 * dy]];
}

export const TUTORIAL = [
  {
    title: () => `Välkommen to ${CITY.name}, 1904`,
    text: (st) => `You run the city's trams. Let's build your first line here in ${DISTRICTS[st.grid[idx(...bestStreet(st)[0])]]?.name ?? "the centre"}. Drag the map to move it, scroll to zoom, and right-drag to turn.`,
    // far enough out that the whole glowing street fits above the build menu
    fly: (st) => { const s = bestStreet(st), m = s[Math.floor(s.length / 2)]; return [m[0], m[1], Math.max(22, s.length * 1.6), 900, [-0.3, 0.02]]; }, next: true,
  },
  {
    title: "Lay some track",
    text: "Open <b>Transport</b>, pick <b>Street track</b> (key <kbd>2</kbd>) and draw along the glowing street. Streets are the cheapest place for track.",
    target: '.catTiles[data-sub="tram"] .tool[data-tool="track"]', guide: (st) => bestStreet(st),
    done: ({ st }) => trackOn(st, bestStreet(st)) >= Math.min(12, bestStreet(st).length - 2),
  },
  {
    title: "Two stations",
    text: "Pick <b>Station</b> (<kbd>4</kbd>) and click your new track near each end. Every station serves the homes and jobs within three tiles.",
    target: '.catTiles[data-sub="tram"] .tool[data-tool="station"]',
    done: ({ st }) => heads(st).length >= 2,
  },
  {
    title: "Make it a line",
    text: "Pick <b>Line</b> (<kbd>5</kbd>), click your stations in the order the trams should visit them, then press <kbd>Enter</kbd>.",
    target: '.tool[data-tool="line"]',
    done: ({ st }) => own(st).lines.length >= 1,
  },
  {
    title: "A depot to start from",
    text: "Every tram starts from a depot. Draw two tiles of track off the end of your line (the glowing tiles; off the street that's <b>Railway</b>, in the Train tab), then pick <b>Depot</b> (<kbd>7</kbd>) and click the end. New trams roll out of it to the line, and it fixes them every night.",
    target: '.catTiles[data-sub="tram"] .tool[data-tool="depot"]', guide: sidingGuide,
    fly: (st) => { const g = sidingGuide(st); return g.length ? [g[1][0], g[1][1], null, 800, [-0.3, 0.05]] : null; },
    done: ({ st, G }) => (st.depots ?? []).some(() => own(st).lines.some((l) => G.depotsFor(st, l).length)),
  },
  {
    title: "Buy a tram",
    text: "In the <b>Lines</b> tab, press <b>Buy vehicle</b>. In 1904 you have vintage trams: the Classic A25 is a fine first choice. Watch it roll out of the depot to your line.",
    target: '.tab[data-tab="lines"], [data-act="shop"]', tab: "lines",
    done: ({ st }) => own(st).vehicles.length >= 1,
  },
  {
    title: "Let it run",
    text: "The game has been paused while you built: press ▶ (or <kbd>Space</kbd>) to start the clock. Watch people board: every fare pops up as a coin. Click a tram to see how it's doing, then <b>Ride along</b>: <kbd>C</kbd> for the driver's seat.",
    target: '.lever[data-speed="1"]',
    done: ({ st }) => own(st).vehicles.reduce((a, v) => a + (v.trips ?? 0), 0) >= 3,
  },
  {
    title: "What's wrong?",
    text: "Press <kbd>P</kbd> (or the warning sign up top). Red rings are crowded stations, red tiles are homes no tram reaches, and arcs are trips people want but can't make.",
    target: "#problemBtn",
    done: ({ problems }) => problems,
  },
  {
    title: "Another tram",
    text: "Rush hours get busy. Add a second tram with the <b>+1</b> button on the line card, or the shop.",
    target: '[data-act="buy"], [data-act="shop"]', tab: "lines",
    done: ({ st }) => own(st).vehicles.length >= 2,
  },
  {
    title: "Getting around without a car",
    text: "Everyone wants to get somewhere: work, the park, into town. Open the <b>City</b> tab. <b>Getting around</b> shows how many trips people can make without a car, and the trips that still need one. Press <b>Show</b> on one to see it, and <kbd>T</kbd> for traffic on the map.",
    target: '.tab[data-tab="city"]', tab: "city", next: true,
  },
  {
    title: "Streets for people",
    text: "In <b>Roads</b> ▸ <b>Street rules</b> (<kbd>0</kbd>) you paint bus and tram lanes, where your vehicles ignore the traffic, and car-free streets, where people stroll. Later in the century the council will ask for both.",
    target: '.catTiles[data-sub="rules"] .tool[data-tool="streets"]', next: true,
  },
  {
    title: "The city grows",
    text: "Cover 30% of a district with stations on a line and its neighbours come out of the clouds, across the water too. The <b>Goals</b> tab shows what opens next and how close you are.",
    target: '.tab[data-tab="goals"]', tab: "goals", next: true,
  },
  {
    title: "Sunday nights",
    text: "Every Sunday you get a report card. Happy riders mean a bigger grant from the council, and it will ask you for things too. Grow the network, reach the T-bana in 1950, and become the Spårvägskung. Lycka till!",
    next: true, last: true,
  },
];
