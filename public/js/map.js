// Toy cities on a grid. Not to scale, but shaped like the real things. Every city uses the same
// 96×60 grid, so the game can switch between them. Inner-city districts get a street grid with
// closed blocks (kvarter); villa areas get winding roads; parks are trees and grass.

export const W = 96;
export const H = 60;

export const ZONE = { LOT: 0, STREET: 1, YARD: 2, PARK: 3 };

// District kinds and their look. res = people per building level, jobs = workplaces per level,
// grid = street spacing (0 = no grid), ox/oy shift the grid.
const D = (name, kind, res, jobs, extra = {}) => ({
  name, kind, res, jobs,
  ground: { city: "#d9d2c3", old: "#d6cbb2", modern: "#d6d4cb", tech: "#a9cf8f", suburb: "#a8d08a", villa: "#9ccb7d", park: "#8cc46f" }[kind],
  grid: { city: 4, old: 3, modern: 4, tech: 5, suburb: 5, villa: 0, park: 0 }[kind],
  ...extra,
});

// ---------------------------------------------------------------- Stockholm
const STOCKHOLM = {
  id: "stockholm", name: "Stockholm", country: "Sweden", paper: "Stockholms Kuriren",
  blurb: "Islands and bridges: Södermalm, Gamla stan and Norrmalm, out to Djurgården, Kista and Lidingö.",
  districts: {
    T: D("Kista", "tech", 3, 12), A: D("Solna", "suburb", 5, 4, { ox: 2, era3: "million" }), B: D("Bromma", "villa", 4, 1),
    K: D("Kungsholmen", "city", 9, 6, { ox: 1 }), V: D("Vasastan", "city", 11, 5, { ox: 2, oy: 1 }),
    N: D("Norrmalm", "city", 4, 15, { oy: 1, era3: "modern" }), O: D("Östermalm", "city", 10, 6, { oy: 1 }),
    U: D("Norra Djurgården", "park", 1, 6), G: D("Gamla stan", "old", 5, 9, { look: "gamlastan", square: [47, 35], squareKind: "well" }), Q: D("Skeppsholmen", "park", 1, 5, { ground: "#93c675" }),
    S: D("Södermalm", "city", 12, 5, { era4: "eco" }), D: D("Djurgården", "park", 1, 6), L: D("Lidingö", "villa", 4, 1, { ground: "#96c779" }),
    H: D("Hammarby", "modern", 9, 4, { ox: 2 }), J: D("Liljeholmen", "modern", 8, 3, { ox: 1 }),
  },
  start: ["S", "G", "N"],
  land: [
    ["T", [[12, 0], [40, 0], [40, 5], [30, 6], [12, 6]]],
    ["A", [[8, 6], [30, 6], [40, 5], [50, 5], [50, 13], [44, 13], [38, 14], [37, 18], [20, 18], [14, 14]]],
    ["B", [[0, 7], [8, 6], [14, 14], [18, 16], [18, 24], [16, 30], [12, 35], [4, 35], [0, 31]]],
    ["U", [[55, 0], [66, 0], [68, 7], [66, 13], [55, 13]]],
    ["V", [[38, 14], [44, 13], [50, 13], [55, 13], [56, 15], [56, 21], [37, 21], [37, 18]]],
    ["K", [[20, 19], [36, 19], [36, 29], [33, 31], [24, 31], [20, 29], [19, 24]]],
    ["N", [[37, 21], [56, 21], [57, 25], [56, 29], [53, 31], [46, 31], [40, 31], [37, 29]]],
    ["O", [[56, 13], [66, 13], [72, 14], [78, 14], [79, 20], [78, 27], [70, 28], [62, 29], [57, 29], [57, 25], [56, 21], [56, 15]]],
    ["L", [[82, 2], [92, 1], [96, 4], [96, 26], [90, 28], [83, 24], [81, 14]]],
    ["G", [[45, 33], [50, 32], [53, 34], [53, 37], [50, 39], [46, 38], [43, 36], [43, 34]]],
    ["Q", [[55, 32], [58, 32], [59, 35], [57, 37], [54, 35]]],
    ["D", [[62, 30], [72, 30], [80, 29], [86, 31], [88, 35], [84, 39], [76, 40], [70, 39], [64, 39], [61, 35]]],
    ["S", [[22, 40], [30, 38], [42, 38], [45, 40], [52, 40], [56, 41], [64, 41], [70, 42], [72, 46], [67, 49], [60, 51], [50, 52], [38, 52], [28, 51], [23, 49], [21, 45]]],
    ["S", [[15, 39], [20, 39], [20, 42], [15, 42]]], // Långholmen
    ["H", [[50, 55], [62, 54], [74, 53], [82, 55], [84, 60], [50, 60]]],
    ["J", [[12, 55], [24, 53], [38, 54], [46, 55], [46, 60], [12, 60]]],
  ],
  parks: [[52, 27, 53, 30], [58, 17, 60, 19], [42, 15, 44, 17], [47, 18, 48, 19], [24, 46, 27, 49], [60, 45, 61, 47], [21, 25, 23, 28], [44, 7, 48, 11], [15, 39, 19, 41], [70, 16, 75, 22], [55, 50, 57, 51]],
  landmarks: [
    { type: "tower", x: 33, y: 28, name: "City Hall tower" },
    { type: "wheel", x: 65, y: 37, name: "Ferris wheel" },
    { type: "globe", x: 62, y: 57, name: "The big white ball" },
    { type: "palace", x: 49, y: 34, name: "The palace" },
    { type: "kaknas", x: 64, y: 10, name: "Kaknäs tower" },
    { type: "riddarholmen", x: 44, y: 35, name: "Riddarholmen church" },
    { type: "vasa", x: 62, y: 33, name: "The Vasa museum" },
    { type: "kistatower", x: 28, y: 2, name: "Kista Science Tower" },
    { type: "katarina", x: 46, y: 51, name: "Katarina church" },
  ],
  names: {
    G: ["Gamla stan", "Riddarholmen", "Slottsbacken", "Järntorget", "Stortorget"],
    S: ["Slussen", "Medborgarplatsen", "Mariatorget", "Zinkensdamm", "Hornstull", "Skanstull", "Nytorget", "Götgatan", "Ringvägen", "Katarina", "Långholmen", "Danvikstull", "Fatbursparken"],
    N: ["T-Centralen", "Hötorget", "Kungsträdgården", "Sergels torg", "Norrmalmstorg", "Brunkebergstorg", "Klarabergsgatan"],
    V: ["Odenplan", "S:t Eriksplan", "Rådmansgatan", "Vasaparken", "Tegnérlunden", "Roslagstull", "Karlbergsvägen"],
    O: ["Östermalmstorg", "Karlaplan", "Stadion", "Gärdet", "Tekniska högskolan", "Strandvägen", "Ropsten", "Valhallavägen"],
    U: ["Universitetet", "Frescati", "Albano", "Bergianska"], Q: ["Skeppsholmen", "Kastellholmen"],
    K: ["Rådhuset", "Fridhemsplan", "Stadshagen", "Thorildsplan", "Kungsholmstorg", "Mariebergsgatan", "Stadshuset"],
    T: ["Kista", "Husby", "Akalla", "Kista centrum", "Hansta"],
    A: ["Solna centrum", "Västra skogen", "Huvudsta", "Solna station", "Frösunda", "Hagalund", "Haga norra"],
    B: ["Alvik", "Brommaplan", "Åkeshov", "Abrahamsberg", "Ålsten", "Stora mossen"],
    D: ["Djurgårdsbron", "Skansen", "Waldemarsudde", "Blockhusudden", "Gröna Lund"],
    L: ["Lidingö centrum", "Torsvik", "Larsberg", "Gåshaga", "Brevik"],
    H: ["Hammarby sjöstad", "Gullmarsplan", "Luma", "Globen", "Sickla", "Skärmarbrink"],
    J: ["Liljeholmen", "Hägerstensåsen", "Årstadal", "Midsommarkransen", "Aspudden", "Telefonplan"],
  },
  goals: [
    { id: "first", kind: "first", title: "Första linjen" },
    { id: "bridge", kind: "link", a: ["S"], b: ["G", "N"], title: "Över vattnet", text: "Run a line from Södermalm to Gamla stan or Norrmalm.", reward: 8000, unlock: "train" },
    { id: "underground", kind: "underground", title: "Under jord" },
    { id: "rush", kind: "rush", title: "Rusningstrafik" },
    { id: "djurgarden", kind: "reach", d: "D", title: "Söndagsutflykt", reward: 8000 },
    { id: "kista", kind: "train", d: "T", title: "Kista express", reward: 15000 },
    { id: "lidingo", kind: "reach", d: "L", title: "Bron till Lidingö", reward: 15000 },
    { id: "tycoon", kind: "tycoon", title: "Spårvägskung" },
  ],
  events: [
    { id: "concert", title: "Concert at the big white ball", emoji: "🎤", district: "H", venue: [60, 56], startH: 18, hours: 5, mult: 8, target: 140, reward: 6000, weight: 1 },
    { id: "derby", title: "Football derby at Stadion", emoji: "⚽", district: "O", venue: [61, 16], startH: 15, hours: 4, mult: 8, target: 130, reward: 6000, weight: 1 },
    { id: "midsummer", months: [5], title: "Midsummer at Skansen", emoji: "🌼", district: "D", venue: [70, 34], startH: 10, hours: 10, mult: 6, target: 200, reward: 9000, weight: 1, weekend: true },
    { id: "market", months: [11], title: "Christmas market in Gamla stan", emoji: "🎄", district: "G", venue: [47, 35], startH: 11, hours: 9, mult: 6, target: 170, reward: 7000, weight: 1 },
    { id: "fashion", title: "Fashion week on Norrmalm", emoji: "👗", district: "N", venue: [46, 25], startH: 9, hours: 9, mult: 5, target: 150, reward: 6000, weight: 0.8 },
    { id: "tech", title: "Tech fair in Kista", emoji: "💻", district: "T", venue: [26, 3], startH: 8, hours: 9, mult: 6, target: 130, reward: 7000, weight: 0.8, weekday: true },
    { id: "nobel", months: [11], title: "Nobel banquet at City Hall", emoji: "🏅", district: "K", venue: [31, 27], startH: 18, hours: 6, mult: 6, target: 120, reward: 7000, weight: 1.2 },
    { id: "pride", months: [7], title: "Stockholm Pride parade", emoji: "🏳️‍🌈", district: "S", venue: [47, 46], startH: 12, hours: 8, mult: 8, target: 180, reward: 8000, weight: 1.2 },
    { id: "hockey", months: [2, 3], title: "Ice hockey final at the Globe", emoji: "🏒", district: "H", venue: [59, 56], startH: 19, hours: 4, mult: 8, target: 140, reward: 6000, weight: 1 },
    { id: "culture", months: [3], title: "Culture night on Norrmalm", emoji: "🏮", district: "N", venue: [43, 27], startH: 18, hours: 6, mult: 6, target: 150, reward: 6000, weight: 1.2 },
    { id: "marathon", months: [5], title: "Stockholm Marathon", emoji: "🏃", district: "O", venue: [63, 17], startH: 9, hours: 6, mult: 7, target: 160, reward: 7000, weight: 1 },
  ],
  boats: [[66, 40.3, 4.5, 0.5, "#2f6fb3", 0.05], [8, 45, 5, 4, "#e4403a", 0.06], [32, 34.5, 5, 1.6, "#f2a516", 0.07], [56, 52.8, 4, 0.2, "#ffffff", 0.08], [80, 46, 6, 3, "#1f7a45", 0.04], [52, 7, 0.4, 4, "#ffffff", 0.07]],
  home: [47, 37, 26],
  airport: { x: 4, y: 19, name: "Bromma airport", district: "B" },
  region: { x: 74, y: 48 },
  news: [
    "Seagull steals entire kanelbulle at Slussen. Police have no leads.",
    "Djurgården squirrels demand their own stop. Talks continue.",
    "Södermalm resident rode the tram before it was cool.",
    "Lidingö asks if the bridge comes in a nicer colour.",
    "Moose spotted near Bromma. Moose declines to comment.",
    "Kista startup launches app that tells you the tram is coming. It is.",
  ],
};

// ---------------------------------------------------------------- Göteborg
const GOTEBORG = {
  id: "goteborg", name: "Göteborg", country: "Sweden", paper: "Göteborgs Kuriren",
  blurb: "A harbour city on the Göta älv: the old moat town, Haga and the Avenue, Liseberg, and Hisingen across the river.",
  districts: {
    T: D("Torslanda", "villa", 4, 2), E: D("Eriksberg", "modern", 8, 4, { ox: 1, era4: "eco" }), L: D("Lindholmen", "tech", 4, 11, { ox: 2 }),
    K: D("Kvillebäcken", "modern", 9, 4, { ox: 2 }), H: D("Backa", "suburb", 6, 3), R: D("Angered", "suburb", 7, 2, { ox: 1, era3: "million" }),
    N: D("Nordstaden", "city", 4, 15, { oy: 1, era3: "modern" }), I: D("Inom Vallgraven", "old", 5, 10), A: D("Haga", "old", 8, 6, { ox: 1, look: "haga" }),
    M: D("Majorna", "city", 11, 4, { ox: 2, look: "majorna" }), V: D("Vasastan", "city", 10, 6, { oy: 3 }), J: D("Lorensberg", "city", 6, 10, { ox: 3 }),
    G: D("Gamlestaden", "city", 9, 5, { ox: 2 }), B: D("Heden", "city", 8, 6, { oy: 2 }), D: D("Liseberg", "park", 1, 8),
    C: D("Johanneberg", "modern", 7, 8, { ox: 3 }), Z: D("Linné", "city", 11, 5, { oy: 3, look: "majorna" }), F: D("Frölunda", "suburb", 7, 3),
    O: D("Örgryte", "villa", 5, 2),
  },
  start: ["N", "I", "A"],
  land: [
    ["H", [[18, 2], [56, 0], [58, 8], [42, 10], [28, 12], [18, 12], [20, 10]]],
    ["T", [[0, 4], [18, 2], [20, 10], [18, 19], [8, 20], [0, 18]]],
    ["E", [[18, 12], [28, 12], [28, 20], [18, 20]]],
    ["L", [[28, 12], [42, 11], [42, 20], [28, 20]]],
    ["K", [[42, 10], [56, 8], [57, 17], [42, 20]]],
    ["R", [[58, 0], [92, 0], [90, 5], [72, 9], [59, 8]]],
    ["N", [[42, 23], [55, 23], [57, 27], [55, 30], [42, 30]]],
    ["I", [[43, 32], [56, 32], [57, 38], [44, 38]]],
    ["A", [[34, 31], [41, 31], [41, 39], [34, 39]]],
    ["M", [[8, 23], [40, 23], [40, 30], [33, 30], [33, 39], [16, 40], [8, 34]]],
    ["V", [[44, 40], [58, 40], [58, 44], [44, 44]]],
    ["J", [[59, 30], [66, 30], [66, 44], [59, 44]]],
    ["G", [[59, 22], [70, 17], [82, 13], [92, 9], [96, 9], [96, 22], [80, 27], [68, 29], [59, 29]]],
    ["B", [[67, 30], [80, 28], [85, 37], [67, 39]]],
    ["D", [[67, 40], [78, 38], [78, 48], [67, 48]]],
    ["C", [[48, 44], [66, 44], [66, 53], [50, 53]]],
    ["Z", [[34, 40], [43, 40], [43, 45], [47, 45], [49, 53], [34, 51]]],
    ["F", [[4, 41], [16, 41], [33, 40], [33, 52], [49, 54], [48, 60], [4, 60]]],
    ["O", [[79, 39], [86, 37], [96, 35], [96, 60], [67, 60], [67, 49], [79, 49]]],
  ],
  parks: [[37, 44, 42, 49], [59, 30, 61, 33], [30, 5, 33, 8], [70, 32, 71, 34], [22, 33, 24, 36], [86, 44, 90, 48]],
  landmarks: [
    { type: "wheel", x: 70, y: 44, name: "Liseberg's wheel" },
    { type: "lipstick", x: 52, y: 26, name: "The Lipstick tower" },
    { type: "eastindia", x: 50, y: 34, name: "The East India House" },
    { type: "scandinavium", x: 73, y: 34, name: "Scandinavium" },
    { type: "feskekorka", x: 36, y: 31, name: "Feskekôrka" },
    { type: "masthugg", x: 36, y: 25, name: "Masthugget church" },
    { type: "gantry", x: 21, y: 19, name: "The Eriksberg crane", color: "#c63a2b" },
    { type: "poseidon", x: 63, y: 41, name: "Poseidon at Götaplatsen" },
    { type: "gothia", x: 70, y: 37, name: "Gothia Towers" },
  ],
  // out past the edge of the map, on the skyline: Älvsborgsbron over the river mouth
  skyline: [{ type: "suspension", x: -3.5, y: 21, len: 12, along: "y", name: "Älvsborgsbron" }],
  names: {
    N: ["Centralstationen", "Nordstan", "Brunnsparken", "Lilla Bommen", "Drottningtorget", "Stenpiren"],
    I: ["Domkyrkan", "Kungsportsplatsen", "Grönsakstorget", "Stora Torget", "Domkyrkoplan"],
    A: ["Haga", "Järntorget", "Hagakyrkan", "Pustervik"],
    M: ["Stigbergstorget", "Masthugget", "Mariaplan", "Klippan", "Kungsladugård", "Jaegerdorffsplatsen"],
    V: ["Vasaplatsen", "Valand", "Viktoriagatan", "Vasagatan"],
    J: ["Götaplatsen", "Avenyn", "Berzeliigatan", "Lorensbergsgatan"],
    G: ["Gamlestadstorget", "Ejdergatan", "Kviberg", "Munkebäck", "Redbergsplatsen"],
    B: ["Ullevi", "Bagaregården", "Olskrokstorget", "Stampgatan", "Scandinavium"],
    D: ["Liseberg", "Korsvägen", "Svenska mässan", "Universeum"],
    C: ["Chalmers", "Kapellplatsen", "Johanneberg", "Wavrinskys plats"],
    Z: ["Linnéplatsen", "Olivedalsgatan", "Slottsskogen", "Botaniska trädgården"],
    F: ["Frölunda torg", "Opaltorget", "Tynnered", "Sandarna", "Askim"],
    O: ["Örgryte", "Härlanda", "Skår", "Delsjön"],
    L: ["Lindholmen", "Lindholmspiren", "Pumpgatan", "Svingeln"],
    E: ["Eriksberg", "Sannegården", "Lindholmsallén", "Ramberget"],
    K: ["Hjalmar Brantingsplatsen", "Kvillebäcken", "Frihamnen", "Wieselgrensplatsen"],
    H: ["Backa", "Selma Lagerlöfs torg", "Biskopsgården", "Tuve"],
    T: ["Torslanda", "Amhult", "Björlanda", "Arendal"],
    R: ["Angered centrum", "Hjällbo", "Hammarkullen", "Gårdsten"],
  },
  goals: [
    { id: "first", kind: "first", title: "Första linjen" },
    { id: "bridge", kind: "link", a: ["I", "N"], b: ["L", "K", "E"], title: "Över älven", text: "Run a line across the Göta älv to Hisingen.", reward: 8000, unlock: "train" },
    { id: "underground", kind: "underground", title: "Under jord" },
    { id: "rush", kind: "rush", title: "Rusningstrafik" },
    { id: "liseberg", kind: "reach", d: "D", title: "Till Liseberg", reward: 8000 },
    { id: "angered", kind: "train", d: "R", title: "Angered express", reward: 15000 },
    { id: "torslanda", kind: "reach", d: "T", title: "Ut till Torslanda", reward: 15000 },
    { id: "tycoon", kind: "tycoon", title: "Spårvägskung" },
  ],
  events: [
    { id: "concert", months: [7], title: "Way Out West in Slottsskogen", emoji: "🎸", district: "Z", venue: [40, 46], startH: 15, hours: 8, mult: 8, target: 160, reward: 8000, weight: 1.2 },
    { id: "derby", title: "IFK–GAIS derby at Ullevi", emoji: "⚽", district: "B", venue: [70, 31], startH: 15, hours: 4, mult: 8, target: 130, reward: 6000, weight: 1 },
    { id: "market", months: [11], title: "Christmas at Liseberg", emoji: "🎄", district: "D", venue: [72, 43], startH: 12, hours: 9, mult: 7, target: 170, reward: 7000, weight: 1.2 },
    { id: "marathon", months: [4], title: "Göteborgsvarvet", emoji: "🏃", district: "Z", venue: [38, 42], startH: 9, hours: 6, mult: 7, target: 160, reward: 7000, weight: 1 },
    { id: "tech", months: [8], title: "Book fair at Svenska mässan", emoji: "📚", district: "D", venue: [69, 41], startH: 9, hours: 9, mult: 6, target: 140, reward: 6000, weight: 1 },
    { id: "hockey", months: [2, 3], title: "Hockey final at Scandinavium", emoji: "🏒", district: "B", venue: [74, 36], startH: 19, hours: 4, mult: 8, target: 140, reward: 6000, weight: 1 },
    { id: "culture", months: [7], title: "Kulturkalaset", emoji: "🏮", district: "N", venue: [47, 27], startH: 16, hours: 7, mult: 6, target: 150, reward: 6000, weight: 1 },
    { id: "fashion", title: "Fashion night on the Avenue", emoji: "👗", district: "J", venue: [62, 36], startH: 17, hours: 6, mult: 5, target: 130, reward: 5000, weight: 0.8 },
  ],
  boats: [[30, 22.3, 9, 0.3, "#2f6fb3", 0.05], [76, 11.5, 5, 0.6, "#ffffff", 0.06], [2, 30, 0.6, 6, "#e4403a", 0.05], [50, 31, 3, 0.1, "#f2a516", 0.08]],
  home: [48, 32, 26],
  airport: { x: 7, y: 7, name: "Säve airport", district: "T" },
  region: { x: 26, y: 66 },
  news: [
    "Seagull at Feskekörka files complaint about the price of shrimp.",
    "It's raining in Göteborg. Experts call this 'Thursday'.",
    "Liseberg rabbit spotted on the Avenue, refuses to take the tram.",
    "Haga café bakes a cinnamon bun the size of a tram wheel.",
    "Hisingen asks why the bridge always seems to be open for boats.",
  ],
};

// ---------------------------------------------------------------- Malmö
const MALMO = {
  id: "malmo", name: "Malmö", country: "Sweden", paper: "Malmö Kuriren",
  fare: 0.75, // small and dense: lines carry many on few vehicles, so a ride pays a little less here
  blurb: "By the Öresund: the canal-ringed old town, Malmöhus castle, Turning Torso in Västra hamnen, and out to Limhamn and Hyllie.",
  districts: {
    V: D("Västra hamnen", "modern", 8, 6, { ox: 2 }), C: D("Centrum", "city", 4, 15, { era3: "modern" }), K: D("Kirseberg", "suburb", 7, 3),
    G: D("Gamla staden", "old", 6, 10), S: D("Slottsparken", "park", 1, 6), O: D("Slottsstaden", "city", 10, 4, { ox: 2 }),
    D: D("Davidshall", "city", 11, 6, { oy: 1 }), T: D("Triangeln", "city", 8, 9, { ox: 2 }), M: D("Möllevången", "city", 12, 4, { ox: 2, oy: 1, look: "mollan", square: [52, 36], squareKind: "market" }),
    R: D("Rosengård", "suburb", 9, 2, { ox: 1, era3: "million" }), L: D("Limhamn", "villa", 5, 2), H: D("Hyllie", "modern", 6, 8, { ox: 2 }),
    E: D("Husie", "villa", 5, 1),
  },
  start: ["G", "C", "D"],
  land: [
    ["V", [[14, 5], [33, 5], [34, 14], [14, 14]]],
    ["C", [[36, 4], [60, 4], [60, 14], [36, 14]]],
    ["K", [[63, 6], [80, 8], [82, 22], [63, 22]]],
    ["G", [[40, 15], [56, 15], [56, 23], [40, 23]]],
    ["S", [[27, 15], [38, 15], [38, 23], [27, 23]]],
    ["O", [[8, 16], [25, 16], [26, 35], [8, 35]]],
    ["D", [[27, 24], [62, 24], [62, 32], [27, 32]]],
    ["T", [[26, 32], [46, 32], [46, 44], [26, 44]]],
    ["M", [[47, 32], [62, 32], [62, 44], [47, 44]]],
    ["R", [[62, 22], [82, 22], [84, 42], [62, 42]]],
    ["L", [[4, 35], [26, 35], [26, 52], [8, 52]]],
    ["H", [[26, 44], [52, 44], [52, 60], [26, 60]]],
    ["E", [[53, 44], [62, 43], [84, 43], [96, 40], [96, 60], [53, 60]]],
  ],
  parks: [[32, 36, 36, 40], [52, 38, 54, 40], [10, 20, 12, 24], [70, 28, 72, 31]],
  landmarks: [
    { type: "torso", x: 22, y: 8, name: "Turning Torso" },
    { type: "malmohus", x: 31, y: 19, name: "Malmöhus castle" },
    { type: "stpetri", x: 47, y: 19, name: "S:t Petri church" },
    { type: "arena", x: 38, y: 52, name: "Malmö Arena" },
    { type: "radhus", x: 43, y: 17, name: "The town hall" },
    { type: "gantry", x: 32, y: 13, name: "The Kockums crane", color: "#d9d4c7", big: true },
    { type: "kallbad", x: 8, y: 25, name: "Ribersborg cold bath house" },
    { type: "watertower", x: 40, y: 58, name: "Hyllie water tower" },
  ],
  // out past the edge of the map, on the skyline: the Öresund bridge, off towards Copenhagen
  skyline: [{ type: "cablestay", x: 5.5, y: 44, len: 40, name: "Öresundsbron" }],
  names: {
    G: ["Stortorget", "Lilla torg", "Gustav Adolfs torg", "S:t Petri", "Södergatan"],
    C: ["Malmö C", "Centralplan", "Hamnen", "Universitetet", "Jörgen Kocksgatan"],
    V: ["Turning Torso", "Västra hamnen", "Dockan", "Bo01", "Kockums"],
    K: ["Kirseberg", "Östervärn", "Kirsebergs torg", "Annelund"],
    S: ["Malmöhus", "Slottsparken", "Kungsparken"],
    O: ["Ribersborg", "Slottsstaden", "Fridhem", "Västervång"],
    D: ["Davidshall", "Rådmansvången", "Bergsgatan", "Konserthuset"],
    T: ["Triangeln", "Södervärn", "Pildammsparken", "Värnhem"],
    M: ["Möllevångstorget", "Folkets park", "Möllan", "Sofielund"],
    R: ["Rosengård", "Amiralsgatan", "Persborg", "Rosengård centrum"],
    L: ["Limhamn", "Limhamns torg", "Sibbarp", "Bunkeflostrand"],
    H: ["Hyllie", "Malmö Arena", "Emporia", "Holma"],
    E: ["Husie", "Toftanäs", "Svågertorp", "Kulladal"],
  },
  goals: [
    { id: "first", kind: "first", title: "Första linjen" },
    { id: "bridge", kind: "link", a: ["G", "C"], b: ["V"], title: "Till Västra hamnen", text: "Run a line from the old town or Centrum to Västra hamnen.", reward: 8000, unlock: "train" },
    { id: "underground", kind: "underground", title: "Under jord" },
    { id: "rush", kind: "rush", title: "Rusningstrafik" },
    { id: "limhamn", kind: "reach", d: "L", title: "Ut till Limhamn", reward: 8000 },
    { id: "hyllie", kind: "train", d: "H", title: "Hyllie express", reward: 15000 },
    { id: "husie", kind: "reach", d: "E", title: "Hela vägen till Husie", reward: 15000 },
    { id: "tycoon", kind: "tycoon", title: "Spårvägskung" },
  ],
  events: [
    { id: "concert", months: [7], title: "Malmöfestivalen", emoji: "🎪", district: "G", venue: [48, 20], startH: 14, hours: 9, mult: 8, target: 170, reward: 8000, weight: 1.2 },
    { id: "derby", title: "Malmö FF at the stadium", emoji: "⚽", district: "H", venue: [34, 48], startH: 15, hours: 4, mult: 8, target: 130, reward: 6000, weight: 1 },
    { id: "market", months: [11], title: "Christmas market on Gustav Adolfs torg", emoji: "🎄", district: "G", venue: [46, 21], startH: 11, hours: 9, mult: 6, target: 150, reward: 7000, weight: 1.2 },
    { id: "pride", months: [6], title: "Malmö Pride", emoji: "🏳️‍🌈", district: "M", venue: [52, 36], startH: 12, hours: 8, mult: 8, target: 170, reward: 8000, weight: 1.2 },
    { id: "hockey", months: [2, 3], title: "Hockey final at Malmö Arena", emoji: "🏒", district: "H", venue: [40, 54], startH: 19, hours: 4, mult: 8, target: 140, reward: 6000, weight: 1 },
    { id: "culture", months: [8], title: "Culture night in Davidshall", emoji: "🏮", district: "D", venue: [46, 28], startH: 18, hours: 6, mult: 6, target: 140, reward: 6000, weight: 1 },
    { id: "tech", title: "Tech fair in Västra hamnen", emoji: "💻", district: "V", venue: [20, 10], startH: 9, hours: 9, mult: 6, target: 130, reward: 6000, weight: 0.8, weekday: true },
  ],
  boats: [[2, 44, 0.6, 8, "#2f6fb3", 0.05], [44, 1.5, 12, 0.6, "#ffffff", 0.04], [48, 14.5, 6, 0.2, "#f2a516", 0.07], [61.5, 14, 0.2, 5, "#e4403a", 0.06]],
  home: [46, 22, 26],
  airport: { x: 84, y: 50, name: "Bulltofta airport", district: "E" },
  region: { x: 34, y: 90 },
  news: [
    "Wind on the Öresund reaches 'normal Malmö'. Umbrellas surrender.",
    "Turning Torso still turning. Residents unsure which way is up.",
    "Möllan falafel stand opens a second falafel stand next to the first.",
    "Limhamn swimmers brave the sea. The sea is unimpressed.",
    "Copenhagen waves across the bridge. Malmö waves back.",
  ],
};

export const CITIES = { stockholm: STOCKHOLM, goteborg: GOTEBORG, malmo: MALMO };
export const CITY_LIST = [STOCKHOLM, GOTEBORG, MALMO];

// ---------------------------------------------------------------- the current city
// These are live bindings: setCity() swaps them, and every module that imported them sees the change.
export let CITY = STOCKHOLM;
export let DISTRICTS = STOCKHOLM.districts;
export let START_DISTRICTS = STOCKHOLM.start;
export let LANDMARKS = STOCKHOLM.landmarks;
export let STATION_NAMES = STOCKHOLM.names;
const listeners = [];
/** Run fn now and whenever the city changes. */
export function onCity(fn) { listeners.push(fn); fn(CITY); }
export function setCity(id) {
  const c = CITIES[id] ?? STOCKHOLM;
  if (c === CITY) return CITY;
  CITY = c;
  DISTRICTS = c.districts;
  START_DISTRICTS = c.start;
  LANDMARKS = c.landmarks;
  STATION_NAMES = c.names;
  for (const fn of listeners) fn(c);
  return c;
}

function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Grid of district letters ("~" water) plus a zone per tile (lot / street / courtyard / park). */
export function generateMap() {
  const grid = new Array(W * H).fill("~");
  for (const [d, poly] of CITY.land) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) {
        if (inPolygon(x + 0.5, y + 0.5, poly)) grid[y * W + x] = d;
      }
    }
  }
  const zone = new Uint8Array(W * H);
  const landmarkAt = new Set(LANDMARKS.map((l) => l.y * W + l.x));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const d = DISTRICTS[grid[i]];
      if (!d || !d.grid || landmarkAt.has(i)) continue;
      const g = d.grid, gx = (x + (d.ox ?? 0)) % g, gy = (y + (d.oy ?? 0)) % g;
      if (gx === 0 || gy === 0) zone[i] = ZONE.STREET;
      else if ((d.kind === "city" || d.kind === "tech") && gx === 2 && gy === 2) zone[i] = ZONE.YARD;
    }
  }
  // villa areas get a few winding-ish roads
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const d = DISTRICTS[grid[i]];
    if (d?.kind === "villa" && !landmarkAt.has(i) && (y % 4 === 0 || (x + Math.floor(y / 4)) % 6 === 0)) zone[i] = ZONE.STREET;
  }
  for (const [x0, y0, x1, y1] of CITY.parks) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (grid[i] !== "~" && !landmarkAt.has(i)) zone[i] = ZONE.PARK;
    }
  }
  return { grid, zone };
}

/** Districts that touch, or face each other across a narrow strait (for the city growing outward). */
export function districtNeighbours(grid, reach = 4) {
  const out = {};
  for (const d of Object.keys(DISTRICTS)) out[d] = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = grid[y * W + x];
    if (a === "~") continue;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const b = grid[ny * W + nx];
      if (b !== "~" && b !== a) { out[a].add(b); out[b].add(a); }
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}

/** Small seeded random generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
