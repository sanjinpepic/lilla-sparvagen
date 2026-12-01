// Lilla Spårvägen: ways to play. Grow Stockholm (the long game), short challenges with stars,
// a city of the day you play for one week, and free building. No graphics in here.
import { DISTRICTS, CITY } from "./map.js";
import {
  newGame, buildTrack, lPath, placeStation, createLine, buyVehicle, timeAt, GAME_HOUR, DAY, WEEK,
  coverage, rating, lineById, stationById, VEHICLES, EVENT_TYPES, placeDepot, useCity,
  updateTraffic, carsInto, carFreeInto, carFreeIn, oldFerryRoute, CREATIVE_MONEY,
} from "./world.js";

export const MODES = {
  career: { title: "Grow a city", emoji: "🏙️", text: "The long game. Pick Stockholm, Göteborg or Malmö, start with three districts in 1904 and grow the network across the whole city. The council judges you every week." },
  challenge: { title: "Challenges", emoji: "🎯", text: "Short puzzles of 4–12 minutes. Earn up to three stars." },
  week: { title: "City of the day", emoji: "📅", text: "One week on a city that changes every day. Same city for everyone: beat your best score." },
  free: { title: "Free build", emoji: "🧪", text: "Creative mode: the whole city open, every vehicle and feature, money without end, no council. Just build." },
};

// ---------------------------------------------------------------- helpers to lay out a ready-made network
function lay(st, pts, mode = "surface") {
  for (let k = 1; k < pts.length; k++) {
    const r = buildTrack(st, lPath(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]), mode);
    if (!r.ok) throw new Error(`challenge track: ${r.reason}`);
  }
}
function stop(st, x, y) {
  const r = placeStation(st, x, y);
  if (!r.ok) throw new Error(`challenge station at ${x},${y}: ${r.reason}`);
  return r.station.id;
}
function line(st, ids, vehicles = 0, type = "tram") {
  const r = createLine(st, ids);
  if (!r.ok) throw new Error(`challenge line: ${r.reason}`);
  for (let k = 0; k < vehicles; k++) buyVehicle(st, r.line.id, type);
  return r.line;
}
/** The three-line Slussen network: everything squeezes over one bridge station into Gamla stan. */
function slussenNetwork(st, perLine, depot = true) {
  st.money = 1e6;
  lay(st, [[24, 44], [64, 44]]);
  lay(st, [[52, 44], [52, 40], [50, 40], [50, 34]]);
  const horn = stop(st, 24, 44), maria = stop(st, 36, 44), ost = stop(st, 64, 44);
  const slussen = stop(st, 50, 39), gamla = stop(st, 50, 34);
  line(st, [horn, slussen, gamla], perLine);
  line(st, [ost, slussen, gamla], perLine);
  line(st, [maria, slussen, gamla], perLine);
  lay(st, [[24, 44], [22, 44]]);
  if (depot) placeDepot(st, 22, 44);
  return { horn, maria, ost, slussen, gamla };
}
const until = (day, hour = 6) => timeAt(day, hour);
/** A district event booked at a fixed time, for challenges. */
function bookEvent(st, id, day, hour) {
  const type = EVENT_TYPES.find((t) => t.id === id);
  const start = timeAt(day, hour);
  st.happenings = [...(st.happenings ?? []), { uid: (st.happenings?.length ?? 0) + 1, type: id, title: type.title, emoji: type.emoji, district: type.district, start, end: start + type.hours * GAME_HOUR, mult: type.mult, target: type.target, reward: 0, served: 0, started: false, done: false, success: null }];
}
const fansOf = (st, id) => st.happenings?.find((q) => q.type === id)?.served ?? 0;
const ridersSince = (st) => st.delivered - (st.startDelivered ?? 0);
function lineTouching(st, districts) {
  return st.lines.some((l) => {
    if (l.broken || !st.vehicles.some((v) => v.line === l.id)) return false;
    const ds = new Set(l.stations.map((id) => stationById(st, id)?.d));
    return districts.every((d) => ds.has(d));
  });
}
const happyNow = (st) => {
  const w = st.weekStart ?? { delivered: 0, gaveUp: 0 };
  const riders = st.delivered - w.delivered, lost = st.gaveUp - w.gaveUp;
  return riders + lost ? riders / (riders + lost) : 1;
};
const starsFor = (value, steps) => steps.filter((s) => value >= s).length;

// ---------------------------------------------------------------- challenges
// Each challenge: setup(st) prepares the city; status(st) says how it's going.
// status -> { value, label, target, stars (0-3 so far), done: bool, failed: bool }
export const CHALLENGES = [
  {
    id: "rush", emoji: "🌅", title: "Morning rush",
    text: "Monday on Södermalm. Build a line and get people to work: carry 500 passengers before Tuesday morning.",
    stars: ["500 riders", "850 riders", "1 200 riders"],
    money: 30000, ends: until(2),
    setup(st) { st.money = this.money; },
    status(st) {
      const v = st.delivered;
      return { value: v, label: `${v} / 500 riders`, progress: Math.min(1, v / 500), stars: starsFor(v, [500, 850, 1200]), ended: st.t >= this.ends };
    },
  },
  {
    id: "slussen", emoji: "🚧", title: "Bottleneck at Slussen",
    text: "Three lines squeeze over one bridge station into Gamla stan. Keep people happy through Monday: add platforms, vehicles or upgrades.",
    stars: ["91.2% happy", "92% happy", "93% happy"],
    money: 15000, ends: until(2),
    setup(st) { slussenNetwork(st, 2); st.money = this.money; st.spent = 0; },
    status(st) {
      const h = happyNow(st);
      return { value: h, label: `${(h * 100).toFixed(1)}% happy (need 91.2%)`, progress: Math.min(1, h / 0.912), stars: starsFor(h, [0.912, 0.92, 0.93]), ended: st.t >= this.ends, judgeAtEnd: true };
    },
  },
  {
    id: "midsummer", emoji: "🌼", title: "Midsummer at Skansen", month: 5,
    text: "All of Stockholm wants to dance round the maypole on Djurgården today. Bring the fans by tram.",
    stars: ["300 fans", "600 fans", "900 fans"],
    money: 50000, ends: until(2, 2),
    setup(st) {
      st.money = this.money;
      for (const d of ["D", "Q", "O"]) if (!st.open.includes(d)) st.open.push(d);
      const type = EVENT_TYPES.find((t) => t.id === "midsummer");
      st.happenings = [{ uid: 1, type: "midsummer", title: type.title, emoji: type.emoji, district: "D", start: timeAt(1, 10), end: timeAt(1, 20), mult: type.mult, target: 300, reward: 0, served: 0, started: false, done: false, success: null }];
    },
    status(st) {
      const e = st.happenings?.find((q) => q.type === "midsummer");
      const v = e?.served ?? 0;
      return { value: v, label: `${v} / 300 fans`, progress: Math.min(1, v / 300), stars: starsFor(v, [300, 600, 900]), ended: st.t >= this.ends };
    },
  },
  {
    id: "snow", emoji: "❄️", title: "Snowstorm Monday", month: 0,
    text: "Snow all day, trams crawl, and everybody leaves the car at home. Keep Södermalm moving.",
    stars: ["84% happy", "86% happy", "88% happy"],
    money: 20000, ends: until(2),
    setup(st) {
      slussenNetwork(st, 2);
      st.money = this.money; st.spent = 0;
      const type = EVENT_TYPES.find((t) => t.id === "snow");
      st.happenings = [{ uid: 1, type: "snow", title: type.title, emoji: type.emoji, district: null, start: 1, end: until(2), slow: type.slow, demand: type.demand, mult: 0, target: 0, reward: 0, served: 0, started: false, done: false, success: null }];
    },
    status(st) {
      const h = happyNow(st);
      return { value: h, label: `${Math.round(h * 100)}% happy (need 84%)`, progress: Math.min(1, h / 0.84), stars: starsFor(h, [0.84, 0.86, 0.88]), ended: st.t >= this.ends, judgeAtEnd: true };
    },
  },
  {
    id: "kista", emoji: "🚆", title: "Kista on a budget",
    text: "Run a train or the metro from Gamla stan to Kista within three days. They need railway: off the street, in a tunnel or up on a viaduct, crossing streets at level crossings. The less you spend, the more stars.",
    stars: ["Get there", "18 000 kr left", "25 000 kr left"],
    money: 60000, ends: until(4),
    setup(st) {
      st.money = this.money;
      st.unlocked.train = true;
      for (const d of ["V", "A", "T", "K"]) if (!st.open.includes(d)) st.open.push(d);
    },
    status(st) {
      const ok = st.lines.some((l) => {
        const ds = new Set(l.stations.map((id) => stationById(st, id)?.d));
        return ds.has("G") && ds.has("T") && !l.broken && st.vehicles.some((v) => v.line === l.id && ["metro", "train"].includes(VEHICLES[v.type]?.kind));
      });
      if (ok && !st.reachedAt) { st.reachedAt = st.t; st.moneyAtGoal = st.money; }
      const left = st.moneyAtGoal ?? st.money;
      const stars = st.reachedAt != null ? 1 + starsFor(left, [22000, 32000]) : 0;
      return { value: left, label: st.reachedAt != null ? `In Kista! ${Math.round(left).toLocaleString("sv-SE")} kr left` : "No train to Kista yet", progress: st.reachedAt != null ? 1 : 0, stars, ended: st.t >= this.ends || st.reachedAt != null, winNow: st.reachedAt != null };
    },
  },
  {
    id: "grow", emoji: "🗺️", title: "Spread the map",
    text: "Open six new districts by covering ground: 30% of a district opens its neighbours. Spend as little as you can.",
    stars: ["Open six", "18 000 kr left", "23 000 kr left"],
    money: 40000, ends: until(3),
    setup(st) { st.money = this.money; },
    status(st) {
      const opened = st.open.length - 3;
      if (opened >= 6 && st.grewAt == null) { st.grewAt = st.t; st.moneyAtGoal = st.money; }
      const left = st.moneyAtGoal ?? st.money;
      const stars = st.grewAt != null ? 1 + starsFor(left, [18000, 23000]) : 0;
      return { value: opened, label: st.grewAt != null ? `Six opened, ${Math.round(left).toLocaleString("sv-SE")} kr left` : `${Math.min(6, opened)} / 6 districts opened`, progress: Math.min(1, opened / 6), stars, ended: st.t >= this.ends || st.grewAt != null, winNow: st.grewAt != null };
    },
  },
  {
    id: "bunched", emoji: "⏱️", title: "Too many trams",
    text: "Line 1 runs 16 trams and the running costs are eating you alive. Give it a timetable and Match fleet (or sell some) to end Monday as rich as you can, with at least 90% of riders happy.",
    stars: ["78 000 kr", "84 000 kr", "88 000 kr"],
    money: 2000, ends: until(2),
    setup(st) {
      st.money = 1e6;
      lay(st, [[24, 44], [66, 44]]);
      const ids = [24, 34, 45, 55, 66].map((x) => stop(st, x, 44));
      line(st, ids, 16);
      lay(st, [[24, 44], [22, 44]]);
      placeDepot(st, 22, 44);
      st.money = this.money; st.spent = 0;
    },
    status(st) {
      const h = happyNow(st), money = Math.round(st.money);
      const stars = h >= 0.9 ? starsFor(money, [78000, 84000, 88000]) : 0;
      return { value: money, label: `${money.toLocaleString("sv-SE")} kr · ${Math.round(h * 100)}% happy (keep 90%)`, progress: Math.min(1, money / 78000), stars, ended: st.t >= this.ends, judgeAtEnd: true };
    },
  },
  {
    id: "worn", emoji: "🏭", title: "Worn out",
    text: "Every vehicle in the Slussen network is worn out and there's no depot. Keep breakdowns down for three days.",
    stars: ["At most 12 breakdowns", "At most 6", "At most 2"],
    money: 9000, ends: until(4),
    setup(st) {
      slussenNetwork(st, 2, false);
      for (const v of st.vehicles) v.cond = 0.3;
      st.money = this.money; st.spent = 0; st.breakdowns = 0;
    },
    status(st) {
      const n = st.breakdowns ?? 0;
      const stars = st.t < this.ends ? 3 - Math.min(3, [2, 6, 12].filter((lim) => n > lim).length) : 3 - [2, 6, 12].filter((lim) => n > lim).length;
      return { value: n, label: `${n} breakdown${n === 1 ? "" : "s"} (at most 12)`, progress: Math.min(1, st.t / this.ends), stars, ended: st.t >= this.ends || n > 12, judgeAtEnd: true };
    },
  },
  {
    id: "lidingo", emoji: "🌉", title: "Bridge to Lidingö",
    text: "Run a line from Norrmalm across Lilla Värtan to Lidingö. Water is dear: find the cheap crossing.",
    stars: ["Get there", "34 000 kr left", "36 000 kr left"],
    money: 50000, ends: until(4),
    setup(st) { st.money = this.money; for (const d of ["O", "V", "L"]) if (!st.open.includes(d)) st.open.push(d); },
    status(st) {
      const ok = lineTouching(st, ["N", "L"]);
      if (ok && st.reachedAt == null) { st.reachedAt = st.t; st.moneyAtGoal = st.money; }
      const left = st.moneyAtGoal ?? st.money;
      const stars = st.reachedAt != null ? 1 + starsFor(left, [34000, 36000]) : 0;
      return { value: left, label: st.reachedAt != null ? `On Lidingö! ${Math.round(left).toLocaleString("sv-SE")} kr left` : "No line from Norrmalm to Lidingö yet", progress: st.reachedAt != null ? 1 : 0, stars, ended: st.t >= this.ends || st.reachedAt != null, winNow: st.reachedAt != null };
    },
  },
  {
    id: "islands", emoji: "🏝️", title: "Island hopper",
    text: "One line that calls at Södermalm, Gamla stan, Skeppsholmen and Djurgården. Bridges are dear: spend wisely.",
    stars: ["All four islands", "30 500 kr left", "32 500 kr left"],
    money: 45000, ends: until(4),
    setup(st) { st.money = this.money; for (const d of ["Q", "D"]) if (!st.open.includes(d)) st.open.push(d); },
    status(st) {
      const ok = lineTouching(st, ["S", "G", "Q", "D"]);
      if (ok && st.reachedAt == null) { st.reachedAt = st.t; st.moneyAtGoal = st.money; }
      const left = st.moneyAtGoal ?? st.money;
      const stars = st.reachedAt != null ? 1 + starsFor(left, [30500, 32500]) : 0;
      return { value: left, label: st.reachedAt != null ? `All four! ${Math.round(left).toLocaleString("sv-SE")} kr left` : "No line calls at all four islands yet", progress: st.reachedAt != null ? 1 : 0, stars, ended: st.t >= this.ends || st.reachedAt != null, winNow: st.reachedAt != null };
    },
  },
  {
    id: "derby", emoji: "⚽", title: "Derby day",
    text: "The big derby at Stadion kicks off at 15:00. Get the fans from all over town to Östermalm, and home again.",
    stars: ["120 fans", "240 fans", "380 fans"],
    money: 40000, ends: until(2, 1), month: 8,
    setup(st) {
      st.money = this.money;
      for (const d of ["O", "V"]) if (!st.open.includes(d)) st.open.push(d);
      bookEvent(st, "derby", 1, 15);
    },
    status(st) {
      const v = fansOf(st, "derby");
      return { value: v, label: `${v} / 120 fans`, progress: Math.min(1, v / 120), stars: starsFor(v, [120, 240, 380]), ended: st.t >= this.ends };
    },
  },
  {
    id: "nobel", emoji: "🏅", title: "Nobel night",
    text: "December, and the Nobel banquet at City Hall starts at 18:00. Kungsholmen is yours: get the guests there in style.",
    stars: ["150 guests", "300 guests", "450 guests"],
    money: 40000, ends: until(2, 2), month: 11,
    setup(st) {
      st.money = this.money;
      if (!st.open.includes("K")) st.open.push("K");
      bookEvent(st, "nobel", 1, 18);
    },
    status(st) {
      const v = fansOf(st, "nobel");
      return { value: v, label: `${v} / 150 guests`, progress: Math.min(1, v / 150), stars: starsFor(v, [150, 300, 450]), ended: st.t >= this.ends };
    },
  },
  {
    id: "night", emoji: "🦉", title: "Night owls",
    text: "Friday, 18:00. Stockholm goes out tonight. Carry the night owls between Södermalm, Gamla stan and Norrmalm until 06:00. Cheap night tickets might help.",
    stars: ["250 riders", "350 riders", "450 riders"],
    money: 30000, ends: timeAt(6, 6),
    setup(st) { st.money = this.money; st.t = timeAt(5, 18); st.startDelivered = 0; },
    status(st) {
      const v = ridersSince(st);
      return { value: v, label: `${v} / 250 riders`, progress: Math.min(1, v / 250), stars: starsFor(v, [250, 350, 450]), ended: st.t >= this.ends };
    },
  },
  // ---- traffic, history and cycling
  {
    id: "dagenh", emoji: "🚦", title: "Dagen H",
    text: "Monday 3 September 1967. At 07:00 all of Sweden switches from driving on the left to the right, and the streets crawl all day. Keep Stockholm moving: carry riders until Tuesday morning. Bus and tram lanes (Streets tool, 0) help.",
    stars: ["1 200 riders", "1 350 riders", "1 450 riders"],
    money: 30000, ends: until(2),
    setup(st) { slussenNetwork(st, 2); st.money = this.money; st.spent = 0; st.history = { dagenAt: timeAt(1, 7) }; },
    status(st) {
      const v = st.delivered;
      return { value: v, label: `${v} / 1 200 riders`, progress: Math.min(1, v / 1200), stars: starsFor(v, [1200, 1350, 1450]), ended: st.t >= this.ends };
    },
  },
  {
    id: "carfreeg", emoji: "🌳", title: "Car-free Gamla stan",
    text: "Make at least 6 tiles of Gamla stan's streets car-free, and make sure people can still get there without a car: more stops, better connections, bike lanes. Judged on Tuesday morning.",
    stars: ["68% without a car", "74% without a car", "79% without a car"],
    money: 25000, ends: until(2),
    setup(st) { slussenNetwork(st, 2); st.money = this.money; st.spent = 0; },
    status(st) {
      const tiles = carFreeIn(st, "G"), share = carFreeInto(st, "G"), ok = tiles >= 6;
      return {
        value: share,
        label: ok ? `${Math.round(share * 100)}% of trips into Gamla stan without a car (need 68%)` : `${tiles} / 6 car-free tiles in Gamla stan`,
        progress: ok ? 0.5 + Math.min(0.5, share / 0.79 / 2) : Math.min(0.5, tiles / 12),
        stars: ok ? starsFor(share, [0.68, 0.74, 0.79]) : 0, ended: st.t >= this.ends, judgeAtEnd: true,
      };
    },
  },
  {
    id: "oil", emoji: "⛽", title: "Oil crisis, 1973",
    text: "Petrol is rationed: half the cars stay at home and everyone else wants a seat on your trams. Carry as many as you can before Tuesday morning.",
    stars: ["900 riders", "1 200 riders", "1 400 riders"],
    money: 30000, ends: until(2),
    setup(st) { slussenNetwork(st, 1); st.money = this.money; st.spent = 0; st.history = { oilUntil: timeAt(3, 6) }; },
    status(st) {
      const v = st.delivered;
      return { value: v, label: `${v} / 900 riders`, progress: Math.min(1, v / 900), stars: starsFor(v, [900, 1200, 1400]), ended: st.t >= this.ends };
    },
  },
  {
    id: "kistacars", emoji: "🚗", title: "Fewer cars into Kista",
    text: "Every morning Kista's offices fill the roads. Cut the car trips into Kista: connect it by train, metro, tram or bus to where people live. Judged after three days.",
    stars: ["15% fewer cars", "22% fewer cars", "28% fewer cars"],
    money: 120000, ends: until(4),
    setup(st) {
      st.money = this.money;
      st.unlocked.train = true;
      for (const d of ["V", "A", "T", "K"]) if (!st.open.includes(d)) st.open.push(d);
      updateTraffic(st);
      st.carsBase = carsInto(st, "T");
    },
    status(st) {
      const now = carsInto(st, "T"), cut = st.carsBase ? 1 - now / st.carsBase : 0;
      return { value: cut, label: `${Math.round(now)} car trips a day into Kista (${Math.round(Math.max(0, cut) * 100)}% fewer, need 15%)`, progress: Math.max(0, Math.min(1, cut / 0.28)), stars: starsFor(cut, [0.15, 0.22, 0.28]), ended: st.t >= this.ends, judgeAtEnd: true };
    },
  },
  {
    id: "bikecity", emoji: "🚲", title: "Bike city",
    text: "Make Stockholm a cycling city. Paint bike lanes (Streets tool, 0) where they help most: you only have 3 000 kr. Judged on Tuesday morning: the share of trips cycled.",
    stars: ["7% cycled", "9% cycled", "10.5% cycled"],
    money: 3000, ends: until(2),
    setup(st) { st.money = this.money; for (const d of ["V", "K", "O"]) if (!st.open.includes(d)) st.open.push(d); },
    status(st) {
      const b = st.tripStats?.bike ?? 0;
      return { value: b, label: `${(b * 100).toFixed(1)}% of trips cycled (need 7%)`, progress: Math.min(1, b / 0.105), stars: starsFor(b, [0.07, 0.09, 0.105]), ended: st.t >= this.ends, judgeAtEnd: true };
    },
  },
  // ---------------------------------------------------------------- Göteborg
  {
    id: "gbg_rain", city: "goteborg", emoji: "🌧️", title: "A wet day in Göteborg", month: 9,
    text: "It's raining in Göteborg (experts call this \"Thursday\"). Nobody cycles, everybody rides. Build in the old town and carry 600 people by tomorrow morning. Whoever doesn't fit under a stop's roof gives up sooner.",
    stars: ["600 riders", "900 riders", "1 200 riders"],
    money: 35000, ends: until(2),
    setup(st) {
      st.money = this.money;
      const rain = EVENT_TYPES.find((t) => t.id === "rain");
      st.happenings = [{ uid: 1, type: "rain", weather: "rain", title: rain.title, emoji: rain.emoji, district: null, start: 1, end: until(2), slow: rain.slow, demand: rain.demand, mult: 0, target: 0, reward: 0, served: 0, started: false, done: false, success: null }];
    },
    status(st) {
      const v = st.delivered;
      return { value: v, label: `${v} / 600 riders`, progress: Math.min(1, v / 600), stars: starsFor(v, [600, 900, 1200]), ended: st.t >= this.ends };
    },
  },
  {
    id: "gbg_ferry", city: "goteborg", emoji: "⛴️", title: "Over the älv", month: 5,
    text: "Lindholmen's shipyards are across the Göta älv, and there's no bridge. Put a ferry pier on each bank (Transport ▸ Ferry) and carry 300 people across by Tuesday morning.",
    stars: ["300 across", "450 across", "600 across"],
    money: 20000, ends: until(2),
    setup(st) { st.money = this.money; for (const d of ["L", "E"]) if (!st.open.includes(d)) st.open.push(d); },
    status(st) {
      const v = st.lines.filter((l) => l.ferry).reduce((a, l) => a + (l.alighted ?? 0), 0);
      return { value: v, label: `${v} / 300 carried across`, progress: Math.min(1, v / 300), stars: starsFor(v, [300, 450, 600]), ended: st.t >= this.ends };
    },
  },
  {
    id: "gbg_wow", city: "goteborg", emoji: "🎸", title: "Way Out West", month: 7,
    text: "The festival is on in Slottsskogen, out in Linné. Get the fans there by tram from the old town this afternoon and evening.",
    stars: ["150 fans", "260 fans", "360 fans"],
    money: 50000, ends: until(2, 3),
    setup(st) {
      st.money = this.money;
      for (const d of ["M", "Z"]) if (!st.open.includes(d)) st.open.push(d);
      const type = EVENT_TYPES.find((t) => t.id === "concert");
      st.happenings = [{ uid: 1, type: "concert", title: type.title, emoji: type.emoji, district: "Z", start: timeAt(1, 15), end: timeAt(1, 23), mult: type.mult, target: 150, reward: 0, served: 0, started: false, done: false, success: null }];
    },
    status(st) {
      const v = fansOf(st, "concert");
      return { value: v, label: `${v} / 150 fans`, progress: Math.min(1, v / 150), stars: starsFor(v, [150, 260, 360]), ended: st.t >= this.ends };
    },
  },
  // ---------------------------------------------------------------- Malmö
  {
    id: "mal_fest", city: "malmo", emoji: "🎪", title: "Malmöfestivalen", month: 7,
    text: "A week of free concerts and food stalls round Gustav Adolfs torg, right in the old town. Bring the crowds in from Centrum and Davidshall.",
    stars: ["350 fans", "550 fans", "750 fans"],
    money: 40000, ends: until(2, 3),
    setup(st) {
      st.money = this.money;
      const type = EVENT_TYPES.find((t) => t.id === "concert");
      st.happenings = [{ uid: 1, type: "concert", title: type.title, emoji: type.emoji, district: "G", start: timeAt(1, 14), end: timeAt(1, 23), mult: type.mult, target: 350, reward: 0, served: 0, started: false, done: false, success: null }];
    },
    status(st) {
      const v = fansOf(st, "concert");
      return { value: v, label: `${v} / 350 fans`, progress: Math.min(1, v / 350), stars: starsFor(v, [350, 550, 750]), ended: st.t >= this.ends };
    },
  },
  {
    id: "mal_torso", city: "malmo", emoji: "🏙️", title: "Out to Turning Torso",
    text: "Västra hamnen is the new Malmö: shipyards turned homes, with Turning Torso on top. Connect it to Centrum within three days, by tram or bus. The less you spend, the more stars.",
    stars: ["Get there", "20 000 kr left", "30 000 kr left"],
    money: 40000, ends: until(4),
    setup(st) { st.money = this.money; if (!st.open.includes("V")) st.open.push("V"); },
    status(st) {
      const ok = lineTouching(st, ["C", "V"]);
      if (ok && st.reachedAt == null) { st.reachedAt = st.t; st.moneyAtGoal = st.money; }
      const left = st.moneyAtGoal ?? st.money;
      const stars = st.reachedAt != null ? 1 + starsFor(left, [20000, 30000]) : 0;
      return { value: left, label: st.reachedAt != null ? `Connected! ${Math.round(left).toLocaleString("sv-SE")} kr left` : "Nothing runs to Västra hamnen yet", progress: st.reachedAt != null ? 1 : 0, stars, ended: st.t >= this.ends || st.reachedAt != null, winNow: st.reachedAt != null };
    },
  },
];
export const challengeById = (id) => CHALLENGES.find((c) => c.id === id);

/**
 * How the current challenge is going. state: "playing", "won" (with 1-3 stars) or "lost".
 * Challenges judged at the end keep playing until time runs out; others finish as soon as the goal is met.
 */
export function challengeStatus(st) {
  const c = challengeById(st.challenge);
  if (!c) return null;
  const s = c.status(st);
  let state = "playing";
  if (s.winNow) state = "won";
  else if (s.ended) state = s.stars > 0 ? "won" : "lost";
  return { ...s, state, challenge: c, timeLeft: Math.max(0, c.ends - st.t) };
}

// ---------------------------------------------------------------- city of the day
const STARTS = [["S", "G", "N"], ["K", "N", "V"], ["N", "O", "V"], ["S", "H", "J"], ["O", "D", "Q"], ["A", "V", "K"], ["G", "Q", "S"]];
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function seedOf(key) {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % 1000000;
}
/** What today's city looks like (the same for everyone on the same day). */
export function dailyPlan(key = dayKey()) {
  const seed = seedOf(key);
  const start = STARTS[seed % STARTS.length];
  const money = 30000 + ((seed >> 3) % 4) * 10000;
  const trains = (seed >> 5) % 3 === 0;
  const events = EVENT_TYPES.filter((t) => t.district && start.includes(t.district) && (!t.months || t.months.includes(Number(key.slice(5, 7)) - 1)));
  const event = events.length ? events[(seed >> 7) % events.length] : null;
  const month = Number(key.slice(5, 7)) - 1;
  const winter = month === 11 || month <= 2;
  const snow = winter && (seed >> 9) % 3 === 0;
  return { key, seed, month, start, money, trains, event: event?.id ?? null, eventDay: 2 + ((seed >> 11) % 4), snow, snowDay: 1 + ((seed >> 13) % 5) };
}
/** The week's score: happy riders count most, profit helps. */
export const weekScore = (report) => Math.round(report.riders * report.happy * report.happy + Math.max(0, report.profit) / 40);

// ---------------------------------------------------------------- starting a game in any mode
export function startMode(mode, opts = {}) {
  // a challenge is set in its own city (Stockholm unless it says), the city of the day in Stockholm;
  // careers and free builds anywhere
  useCity(mode === "challenge" ? challengeById(opts.id)?.city ?? "stockholm" : mode === "week" ? "stockholm" : opts.city ?? "stockholm");
  if (mode === "challenge") {
    const c = challengeById(opts.id);
    const st = newGame(7);
    st.mode = "challenge";
    st.challenge = c.id;
    st.startMonth = c.month ?? 4;
    c.setup(st);
    st.weekStart = { ...st.weekStart, money: st.money, delivered: st.delivered, gaveUp: st.gaveUp, earned: st.earned, spent: st.spent };
    return st;
  }
  if (mode === "week") {
    const plan = dailyPlan(opts.key);
    const st = newGame(plan.seed);
    st.mode = "week";
    st.depotRule = true; // every line needs a depot it can reach; vehicles roll out of it
    st.daily = plan.key;
    st.startMonth = plan.month;
    st.open = [...plan.start];
    st.money = plan.money;
    st.unlocked.train = plan.trains;
    const ev = EVENT_TYPES.find((t) => t.id === plan.event);
    st.happenings = [];
    if (ev) {
      const start = timeAt(plan.eventDay, ev.startH);
      st.happenings.push({ uid: 1, type: ev.id, title: ev.title, emoji: ev.emoji, district: ev.district, start, end: start + ev.hours * GAME_HOUR, mult: ev.mult, target: ev.target, reward: ev.reward, served: 0, started: false, done: false, success: null });
    }
    if (plan.snow) {
      const sn = EVENT_TYPES.find((t) => t.id === "snow");
      const start = timeAt(plan.snowDay, sn.startH);
      st.happenings.push({ uid: 2, type: "snow", title: sn.title, emoji: sn.emoji, district: null, start, end: start + sn.hours * GAME_HOUR, slow: sn.slow, demand: sn.demand, mult: 0, target: 0, reward: 0, served: 0, started: false, done: false, success: null });
    }
    st.nextEvent = 3;
    st.weekStart = { ...st.weekStart, money: st.money };
    return st;
  }
  if (mode === "free") {
    const st = newGame(opts.seed ?? Math.floor(Math.random() * 1e6));
    st.mode = "free";
    st.depotRule = true; // every line needs a depot it can reach; vehicles roll out of it
    st.startMonth = new Date().getMonth();
    st.open = Object.keys(DISTRICTS);
    st.creative = true; // money without end (topped up as it's spent: see step)
    st.money = CREATIVE_MONEY;
    st.unlocked.train = true;
    st.weekStart = { ...st.weekStart, money: st.money };
    return st;
  }
  const st = newGame(opts.seed ?? Math.floor(Math.random() * 1e6));
  st.mode = "career";
  st.depotRule = true; // every line needs a depot it can reach; vehicles roll out of it
  st.startMonth = 4; // May 1904
  st.era = 1;
  st.trust = 50;
  if (CITY.id === "stockholm") oldFerryRoute(st); // the old steam ferry across Strömmen
  return st;
}

export { WEEK, rating, lineById };
