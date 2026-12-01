// The town hall's business: the bank's loans, elections every four years, a rival bus company,
// and the megaprojects. Split out of world.js; world.js re-exports all of it.
import { CITY, DISTRICTS } from "./map.js";
import { ERAS, carTrips, emit, linked, monthOf, yearOf } from "./world.js";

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
// The big ones: years in the planning, weeks in the building. Pay for one and it opens some weeks
// later, with a lasting effect: more people choose your network in the centre.
export const MEGAPROJECTS = {
  stockholm: [{ id: "citybanan", name: "Citybanan", text: "A commuter rail tunnel under the city centre.", cost: 300000, weeks: 4, era: 4 }, { id: "slussen", name: "New Slussen", text: "Slussen rebuilt: new bridges, a bus terminal in the rock and wide quays.", cost: 180000, weeks: 3, era: 3 }],
  goteborg: [{ id: "vastlanken", name: "Västlänken", text: "A rail tunnel under the centre, with stations at Centralen, Haga and Korsvägen.", cost: 280000, weeks: 4, era: 4 }, { id: "hisingsbron", name: "Hisingsbron", text: "A new low bridge over the älv, for trams, bikes and people.", cost: 160000, weeks: 3, era: 3 }],
  malmo: [{ id: "citytunneln", name: "Citytunneln", text: "A rail tunnel from Malmö C under the city to Hyllie and the bridge.", cost: 280000, weeks: 4, era: 4 }, { id: "malmolive", name: "Malmö Live", text: "A concert hall and a new quarter by the canal.", cost: 150000, weeks: 3, era: 3 }],
};
export const megaList = (st) => MEGAPROJECTS[CITY.id] ?? [];
export function startMegaproject(st, id) {
  const p = megaList(st).find((q) => q.id === id);
  if (!p) return { ok: false };
  st.megaprojects ??= {};
  if (st.megaprojects[id]) return { ok: false, reason: "It's already under way." };
  if (st.mode === "career" && (st.era ?? 1) < p.era) return { ok: false, reason: `Not before ${ERAS[p.era - 1].year}.` };
  if (st.money < p.cost) return { ok: false, reason: "Not enough money: the bank can lend you some (City tab)." };
  st.money -= p.cost; st.spent += p.cost;
  st.megaprojects[id] = { left: p.weeks, done: false };
  emit(st, { type: "news", text: `Work starts on ${p.name}! ${p.text} It opens in ${p.weeks} weeks.` });
  return { ok: true };
}
/** Each finished megaproject: a tenth more trips in the city's centre districts go by your network. */
export const megaBoost = (st) => 1 + 0.1 * Object.values(st.megaprojects ?? {}).filter((q) => q.done).length;
export function runMegaprojects(st, verdict) {
  for (const [id, q] of Object.entries(st.megaprojects ?? {})) {
    if (q.done) continue;
    q.left--;
    if (q.left <= 0) {
      q.done = true;
      const p = megaList(st).find((x) => x.id === id);
      verdict.push({ kind: "mega", text: `${p?.name ?? id} opens! Ribbons, a brass band, and from today more people in the centre choose your network.` });
      st.trust = Math.min(100, (st.trust ?? 50) + 5);
    }
  }
}
