// The town hall's business: the bank's loans, elections every four years, a rival bus company,
// the megaprojects, the city's ambitions and your legacy. Split out of world.js; world.js re-exports all of it.
import { CITY, DISTRICTS, LANDMARKS, W, H, ZONE } from "./map.js";
import { DISTRICT_CENTERS, ERAS, HAS, carTrips, clearLot, coverage, emit, linked, monthOf, stationAt, yearOf } from "./world.js";

// ---------------------------------------------------------------- the bank: loans
// Borrow for a big build and pay it back over ten weeks, with interest (cheaper than going into
// the red, which costs 2% a day). Up to 300 000 kr owed at once.
export const LOANS = [50000, 100000, 200000];
const LOAN_WEEKS = 10, LOAN_RATE = 0.12, LOAN_MAX = 300000;
export const owed = (st) => (st.loans ?? []).reduce((a, l) => a + l.left, 0);
export function takeLoan(st, amount) {
  if (!LOANS.includes(amount)) return { ok: false };
  if (owed(st) + amount * (1 + LOAN_RATE) > LOAN_MAX * (1 + LOAN_RATE)) return { ok: false, reason: `The bank lends up to ${LOAN_MAX.toLocaleString("sv-SE")} kr at once.` };
  const total = Math.round(amount * (1 + LOAN_RATE));
  st.loans = [...(st.loans ?? []), { amount, left: total, weekly: Math.ceil(total / LOAN_WEEKS / 100) * 100 }];
  st.money += amount;
  emit(st, { type: "news", text: `The bank lends you ${amount.toLocaleString("sv-SE")} kr: ${Math.ceil(total / LOAN_WEEKS / 100) * 100} kr a week for ${LOAN_WEEKS} weeks.` });
  return { ok: true };
}
export function repayLoans(st) {
  const left = owed(st);
  if (!left) return { ok: false, reason: "You owe the bank nothing." };
  if (st.money < left) return { ok: false, reason: "Not enough money to pay it all back." };
  st.money -= left;
  st.loans = [];
  return { ok: true, paid: left };
}
export function payLoans(st) {
  let paid = 0;
  for (const l of st.loans ?? []) { const p = Math.min(l.left, l.weekly); l.left -= p; paid += p; }
  st.loans = (st.loans ?? []).filter((l) => l.left > 0);
  st.money -= paid;
  st.spent += paid;
  return paid;
}

// ---------------------------------------------------------------- elections
// Every four years in September the city votes. If most trips go without a car and riders are
// happy, a transit-friendly majority wins: a fifth more in grants for four years. Otherwise the
// car party takes the council: a tenth less, and they'll ask for roads.
const ELECTION_EVERY = 4;
export const majorityMult = (st) => (st.majority?.party === "transit" ? 1.2 : st.majority?.party === "car" ? 0.9 : 1);
export function runElection(st, happy, verdict) {
  if (st.mode !== "career") return;
  const y = yearOf(st), m = monthOf(st);
  if (m !== 8 || y % ELECTION_EVERY !== 2 || st.majority?.year === y) return; // 1950, 1954…
  const carFree = st.tripStats?.carFree ?? 0;
  const score = carFree * 0.6 + happy * 0.4 + ((st.trust ?? 50) - 50) / 250;
  const party = score >= 0.55 ? "transit" : "car";
  st.majority = { party, year: y };
  verdict.push({ kind: "election", text: party === "transit"
    ? `Election ${y}: a transit-friendly majority wins (${Math.round(carFree * 100)}% of trips without a car). Grants up a fifth for four years.`
    : `Election ${y}: the car party takes the council (only ${Math.round(carFree * 100)}% of trips without a car). Grants down a tenth, and they'll want roads.` });
  emit(st, { type: "news", text: verdict[verdict.length - 1].text });
}

// ---------------------------------------------------------------- a rival operator
// Where many people want to go between two districts and no line of yours links them, a private
// bus company starts a route. Its buses take a share of your riders in both districts until you
// link them yourself (they give up) or buy the company out.
export const rivalBuyout = (st) => (st.rival ? 40000 + (st.rival.weeks ?? 0) * 5000 : 0);
export function runRival(st, verdict) {
  if (st.mode !== "career" || (st.era ?? 1) < 2) return;
  if (st.rival) {
    if (linked(st, st.rival.a, st.rival.b)) {
      verdict.push({ kind: "rival", text: `${st.rival.name} gives up: your line between ${DISTRICTS[st.rival.a].name} and ${DISTRICTS[st.rival.b].name} is better.` });
      st.rival = null;
    } else st.rival.weeks = (st.rival.weeks ?? 0) + 1;
    return;
  }
  if ((st.rand ?? Math.random)() > 0.25) return;
  const top = carTrips(st, 3).find((p) => !linked(st, p.a, p.b) && p.need > 300);
  if (!top) return;
  const name = ["Blå Bussarna AB", "Snabbuss AB", "Gula Linjen AB"][Math.floor((st.rand ?? Math.random)() * 3)];
  st.rival = { a: top.a, b: top.b, name, weeks: 0 };
  verdict.push({ kind: "rival", text: `${name} starts buses between ${top.from} and ${top.to}, where you have no line. They'll take some of your riders there until you link the two, or buy them out (City tab).` });
}
/** The share of fares a rival takes at a station (in one of its two districts). */
export const rivalCut = (st, s) => (st.rival && (s?.d === st.rival.a || s?.d === st.rival.b) ? 0.85 : 1);
export function buyRival(st) {
  if (!st.rival) return { ok: false, reason: "No rival to buy." };
  const cost = rivalBuyout(st);
  if (st.money < cost) return { ok: false, reason: "Not enough money." };
  st.money -= cost; st.spent += cost;
  emit(st, { type: "news", text: `You buy out ${st.rival.name}: its drivers join your company.` });
  st.rival = null;
  return { ok: true };
}

// ---------------------------------------------------------------- megaprojects
// The big ones: years in the planning, weeks in the building. Pay for one and a building site goes
// up on a lot in its district (the old houses come down); some weeks later it opens as a new
// landmark, with a lasting effect of its kind:
//   centre:  a tenth more trips into the old centre go by your network
//   suburbs: a tenth more trips out to the newer districts go by your network
//   carfree: fewer households keep a car (a twelfth fewer car owners)
// The late ones cost far more than the early ones: the thing to do with a big bank balance.
export const MEGA_KINDS = {
  centre: "then a tenth more trips in the centre go by your network",
  suburbs: "then a tenth more trips out to the newer districts go by your network",
  carfree: "then fewer people keep a car, all over town",
};
export const MEGAPROJECTS = {
  stockholm: [
    { id: "slussen", name: "New Slussen", text: "Slussen rebuilt: new bridges, a bus terminal in the rock and wide quays.", cost: 180000, weeks: 3, era: 3, kind: "centre", near: "S", model: "terminal" },
    { id: "citybanan", name: "Citybanan", text: "A commuter rail tunnel under the city centre.", cost: 300000, weeks: 4, era: 4, kind: "centre", near: "N", model: "pavilion" },
    { id: "nyatbana", name: "The new tunnelbana", text: "The blue line out to Nacka and up to Barkarby: new stations far out in the suburbs.", cost: 900000, weeks: 5, era: 4, kind: "suburbs", near: "H", model: "pavilion" },
    { id: "ndstaden", name: "Norra Djurgårdsstaden", text: "An eco quarter on the old gasworks: green roofs, few parking places, the tram at the door.", cost: 750000, weeks: 5, era: 4, kind: "carfree", near: "O", model: "eco" },
  ],
  goteborg: [
    { id: "hisingsbron", name: "Hisingsbron", text: "A new low bridge over the älv, for trams, bikes and people.", cost: 160000, weeks: 3, era: 3, kind: "centre", near: "N", model: "terminal" },
    { id: "vastlanken", name: "Västlänken", text: "A rail tunnel under the centre, with stations at Centralen, Haga and Korsvägen.", cost: 280000, weeks: 4, era: 4, kind: "centre", near: "A", model: "pavilion" },
    { id: "linbanan", name: "Linbanan", text: "A cable car across the älv from Järntorget to Lindholmen and up to Wieselgrensplatsen.", cost: 650000, weeks: 4, era: 4, kind: "suburbs", near: "L", model: "cable" },
    { id: "alvstaden", name: "Älvstaden", text: "A new city along both banks of the älv: homes, offices and parks where the docks were.", cost: 850000, weeks: 5, era: 4, kind: "carfree", near: "K", model: "eco" },
  ],
  malmo: [
    { id: "malmolive", name: "Malmö Live", text: "A concert hall and a new quarter by the canal.", cost: 150000, weeks: 3, era: 3, kind: "centre", near: "C", model: "concert" },
    { id: "citytunneln", name: "Citytunneln", text: "A rail tunnel from Malmö C under the city to Hyllie and the bridge.", cost: 280000, weeks: 4, era: 4, kind: "centre", near: "T", model: "pavilion" },
    { id: "sparvag", name: "Trams return to Malmö", text: "New tram lines out to Rosengård and Lindängen, fifty years after the last one stopped.", cost: 650000, weeks: 4, era: 4, kind: "suburbs", near: "R", model: "terminal" },
    { id: "hylliestad", name: "Hyllie", text: "A whole new town round the station at Hyllie: arena, homes, offices, and the train to Copenhagen.", cost: 800000, weeks: 5, era: 4, kind: "carfree", near: "H", model: "eco" },
  ],
};
export const megaList = (st) => MEGAPROJECTS[CITY.id] ?? [];
const MEGA_MARK = 100; // st.landmark value of a megaproject's lot: MEGA_MARK + its index in megaList
/** The lot a megaproject goes up on: the free one nearest its district's middle. */
function megaSite(st, p) {
  const centre = DISTRICT_CENTERS[p.near];
  if (!centre || !st.open?.includes(p.near)) return null;
  let best = null, bd = Infinity;
  for (let i = 0; i < W * H; i++) {
    if (st.grid[i] !== p.near || st.zone[i] !== ZONE.LOT || st.landmark[i] >= 0 || st.track[i] & HAS || stationAt(st, i % W, (i / W) | 0)) continue;
    const d = Math.hypot((i % W) - centre.x, ((i / W) | 0) - centre.y);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
/** What stands on tile i if it's a landmark or a megaproject (for "can't build through …" messages). */
export function landmarkName(st, i) {
  const k = st.landmark[i];
  if (k >= MEGA_MARK) return megaList(st)[k - MEGA_MARK]?.name ?? "a building site";
  return LANDMARKS[k]?.name ?? "a landmark";
}
export function startMegaproject(st, id) {
  const k = megaList(st).findIndex((q) => q.id === id), p = megaList(st)[k];
  if (!p) return { ok: false };
  st.megaprojects ??= {};
  if (st.megaprojects[id]) return { ok: false, reason: "It's already under way." };
  if (st.mode === "career" && (st.era ?? 1) < p.era) return { ok: false, reason: `Not before ${ERAS[p.era - 1].year}.` };
  if (st.money < p.cost) return { ok: false, reason: "Not enough money: the bank can lend you some (City tab)." };
  st.money -= p.cost; st.spent += p.cost;
  // the site: the old houses come down, and the hoardings go up
  const site = megaSite(st, p);
  if (site != null) { clearLot(st, site); st.landmark[site] = MEGA_MARK + k; st.levelVer = (st.levelVer ?? 0) + 1; }
  st.megaprojects[id] = { left: p.weeks, done: false, site, invested: p.cost };
  emit(st, { type: "mega-start", id, site });
  emit(st, { type: "news", text: `Work starts on ${p.name}! ${p.text} It opens in ${p.weeks} weeks.` });
  return { ok: true, site };
}
/** The lasting effect of the finished megaprojects of one kind: 1 + a tenth for each. */
export const megaBoost = (st, kind = "centre") => 1 + 0.1 * megaList(st).filter((p) => (p.kind ?? "centre") === kind && st.megaprojects?.[p.id]?.done).length;
/** Finished car-free projects: fewer households keep a car. */
export const megaCarMult = (st) => Math.pow(11 / 12, megaList(st).filter((p) => p.kind === "carfree" && st.megaprojects?.[p.id]?.done).length);
export function runMegaprojects(st, verdict) {
  for (const [id, q] of Object.entries(st.megaprojects ?? {})) {
    if (q.done) continue;
    q.left--;
    if (q.left <= 0) {
      q.done = true;
      const p = megaList(st).find((x) => x.id === id);
      verdict.push({ kind: "mega", text: `${p?.name ?? id} opens! Ribbons, a brass band, and from today ${MEGA_KINDS[p?.kind ?? "centre"].replace(/^then /, "")}.` });
      emit(st, { type: "mega-open", id, site: q.site });
      st.trust = Math.min(100, (st.trust ?? 50) + 5);
    }
  }
  runAmbitions(st, verdict);
}

// ---------------------------------------------------------------- ambitions
// From the 1968 era the city sets itself targets for the whole network. Meet one and it stays met:
// the council's trust, and points for your legacy.
export const AMBITIONS = [
  { id: "halfcarfree", name: "Half the trips without a car", text: "Half of all trips in the city on foot, by bike or on your network.", check: (st) => (st.tripStats?.carFree ?? 0) >= 0.5, progress: (st) => (st.tripStats?.carFree ?? 0) / 0.5 },
  { id: "carfree70", name: "A city you don't need a car in", text: "Seven trips in ten without a car.", check: (st) => (st.tripStats?.carFree ?? 0) >= 0.7, progress: (st) => (st.tripStats?.carFree ?? 0) / 0.7 },
  { id: "everyone", name: "A stop for everyone", text: "In every open district, most homes within reach of a stop.", check: (st) => openCover(st) >= 0.6, progress: (st) => openCover(st) / 0.6 },
  { id: "gradeA", name: "Four A's in a row", text: "Four weeks running with an A from the council.", check: (st) => (st.weeks ?? []).slice(-4).length === 4 && (st.weeks ?? []).slice(-4).every((w) => w.grade === "A"), progress: (st) => [...(st.weeks ?? [])].reverse().findIndex((w) => w.grade !== "A") / 4 },
  { id: "builder", name: "Build for the future", text: "Finish three megaprojects.", check: (st) => megaDone(st) >= 3, progress: (st) => megaDone(st) / 3 },
];
const megaDone = (st) => Object.values(st.megaprojects ?? {}).filter((q) => q.done).length;
function openCover(st) {
  const cov = coverage(st);
  const ds = (st.open ?? []).filter((d) => DISTRICTS[d] && DISTRICTS[d].kind !== "park");
  return ds.length ? Math.min(...ds.map((d) => cov[d] ?? 0)) : 0;
}
export const ambitionsOpen = (st) => st.mode !== "career" || (st.era ?? 1) >= 3;
function runAmbitions(st, verdict) {
  if (!ambitionsOpen(st)) return;
  st.ambitions ??= {};
  for (const a of AMBITIONS) {
    if (st.ambitions[a.id] || !a.check(st)) continue;
    st.ambitions[a.id] = { week: st.weekNo ?? 0, year: yearOf(st) };
    st.trust = Math.min(100, (st.trust ?? 50) + 4);
    verdict.push({ kind: "ambition", text: `Ambition met: ${a.name}! The whole city notices.` });
  }
}

// ---------------------------------------------------------------- your legacy
// What your career leaves behind, in points: the riders, the trips without a car, the good weeks,
// what you built for the city (megaprojects, station upgrades) and the ambitions met. Money in the
// bank counts a little: it's what you did with it that counts.
export function legacy(st) {
  const parts = [
    ["Riders carried", Math.round((st.delivered ?? 0) / 2000)],
    ["Trips without a car", Math.round((st.tripStats?.carFree ?? 0) * 400)],
    ["Good weeks (A or B)", (st.goodWeeks ?? 0) * 15],
    ["Built for the city", Math.round(Object.values(st.megaprojects ?? {}).filter((q) => q.done).reduce((a, q) => a + (q.invested ?? 0), 0) / 4000) + st.stations.reduce((a, s) => a + (s.tier ?? 0) * 25, 0)],
    ["Ambitions met", Object.keys(st.ambitions ?? {}).length * 150],
    ["Money in the bank", Math.max(0, Math.min(150, Math.round((st.money ?? 0) / 50000)))],
  ];
  return { total: parts.reduce((a, [, v]) => a + v, 0), parts };
}
