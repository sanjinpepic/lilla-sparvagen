// The vehicle catalog: trams, metros and commuter trains inspired by real ones.
// Lengths are in tiles (a tile is roughly a city block side). Liveries and shapes are
// toy-sized approximations of the real vehicles.
//
// needs: null, or "train" (unlocked by the goal Över vattnet)
//
// shape: what makes each one look like itself
//   floor, height, wd   body bottom above the rail, body height, body width
//   belt                where the lower colour ends (two-tone liveries)
//   nose, noseLen       vintage | flat | slope | round | bullet | pcc | pointed | wedge | loco | bonnet
//   ws                  windscreen starts this far up the body (0..1)
//   windows             separate | band | tall | double
//   bogies              single | visible | hidden | rubber
//   roof                rounded | clerestory | equipment | flat
//   collector           pole | bow | panto | none
//   lights              single | round | slit | eyes
//   joints              bellows | gangway | coupler
//   doors               door positions along a normal section (0..1)
//   stripes             [{ y (0..1 of height), h, color: key in colors or hex }]
//   frame               how far the dark window surround reaches past the glass (a dark band when large)
//   logo                the SL roundel on the sides
//   ledStrips           slim LED light strips either side of the windscreen, like the C30:
//                       white at the front of the train, red at the back
//   grille, battery     bus details: a chrome radiator grille, roof batteries
//   chargeRail          rails on the roof for a charger at the end of the line
//
// A section may override colours and shape (sec.colors, sec.shape) and may be a locomotive or
// power car (role: "loco"): no passenger windows, cooling grilles, cab doors.

const tramSections = (n, end, mid, pantoAt) =>
  Array.from({ length: n }, (_, k) => ({ len: k === 0 || k === n - 1 ? end : mid, cab: k === 0 ? 1 : k === n - 1 ? -1 : 0, panto: k === pantoAt }));
/** Alternating long modules on bogies and short suspended ones, like Citadis/Urbos/Flexity. */
const modular = (n, end, long, short, pantoAt) =>
  Array.from({ length: n }, (_, k) => ({
    len: k === 0 || k === n - 1 ? end : k % 2 ? short : long,
    cab: k === 0 ? 1 : k === n - 1 ? -1 : 0,
    panto: k === pantoAt,
    short: k % 2 === 1 && k !== n - 1,
  }));
const cars = (n, len, pantoAt = -1) =>
  Array.from({ length: n }, (_, k) => ({ len, cab: k === 0 ? 1 : k === n - 1 ? -1 : 0, panto: k === pantoAt }));
const single = (len) => [{ len, cab: 2, panto: true }]; // cab: 2 = cabs at both ends
const coaches = (n, len) => Array.from({ length: n }, () => ({ len, cab: 0, panto: false }));

export const MODELS = [
  // ---- vintage trams: cheap, slow, lovely
  {
    id: "lis_28", name: "Remodelado", city: "Lisbon", flag: "🇵🇹", kind: "tram",
    blurb: "The little yellow tram of line 28. One truck, a trolley pole, and it rattles up any hill.",
    cap: 22, speed: 1.5, run: 1.0, cost: 1800, needs: null,
    sections: single(0.46), gap: 0,
    colors: { body: "#f5c518", upper: "#f7f1e1", stripe: "#c99a00", window: "#2a3a46", roof: "#ece6d4", front: "#f5c518", door: "#f5c518" },
    shape: { floor: 0.09, height: 0.29, wd: 0.25, belt: 0.48, nose: "vintage", noseLen: 0.03, ws: 0.52, windows: "separate", bogies: "single", roof: "rounded", collector: "pole", lights: "single", joints: "coupler", doors: [], stripes: [{ y: 0.47, h: 0.02, color: "stripe" }] },
  },
  {
    id: "sthlm_classic", name: "Classic A25", short: "A25", city: "Stockholm", flag: "🇸🇪", kind: "tram",
    blurb: "The 1940s 'Mustang' in sky blue and cream, Stockholm's last word in trams before they stopped in 1967.",
    cap: 28, speed: 1.6, run: 1.2, cost: 2200, needs: null,
    sections: single(0.6), gap: 0,
    colors: { body: "#5d93c4", upper: "#f1e4c2", stripe: "#5d93c4", window: "#2a3a46", roof: "#5b6166", front: "#5d93c4", door: "#5d93c4" },
    shape: { floor: 0.08, height: 0.29, wd: 0.27, belt: 0.45, nose: "vintage", noseLen: 0.04, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "bow", lights: "single", joints: "coupler", doors: [0.12, 0.88], stripes: [] },
  },
  {
    id: "gbg_m21", name: "M4 heritage tram", short: "M4", city: "Göteborg", flag: "🇸🇪", kind: "tram",
    blurb: "A 1902 two-axle car in pale sky blue with a bow collector. It still runs out to Liseberg on summer days.",
    cap: 28, speed: 1.6, run: 1.2, cost: 2200, needs: null,
    sections: single(0.58), gap: 0,
    colors: { body: "#4b9bd3", upper: "#f3efe4", stripe: "#f3efe4", window: "#2a3a46", roof: "#5b6166", front: "#4b9bd3", door: "#4b9bd3" },
    shape: { floor: 0.08, height: 0.29, wd: 0.27, belt: 0.47, nose: "vintage", noseLen: 0.04, ws: 0.5, windows: "separate", bogies: "single", roof: "clerestory", collector: "bow", lights: "single", joints: "coupler", doors: [0.12, 0.88], stripes: [{ y: 0.43, h: 0.02, color: "stripe" }] },
  },
  {
    id: "se_trailer", name: "Motor car and trailer", short: "With trailer", city: "Sweden", flag: "🇸🇪", kind: "tram",
    blurb: "A 1920s motor car pulling a trailer, the way every Swedish city doubled its trams before the war. Twice the seats for one driver.",
    cap: 58, speed: 1.6, run: 2.1, cost: 3900, needs: null,
    sections: [{ len: 0.6, cab: 1, panto: true }, { len: 0.54, cab: -1, panto: false }], gap: 0.07,
    colors: { body: "#3d6fa8", upper: "#f1e4c2", stripe: "#2a4f7c", window: "#2a3a46", roof: "#5b6166", front: "#3d6fa8", door: "#2a4f7c" },
    shape: { floor: 0.08, height: 0.29, wd: 0.27, belt: 0.46, nose: "vintage", noseLen: 0.035, ws: 0.5, windows: "separate", bogies: "visible", roof: "clerestory", collector: "bow", lights: "single", joints: "coupler", doors: [0.12, 0.88], stripes: [{ y: 0.44, h: 0.02, color: "stripe" }] },
  },
  {
    id: "mlm_mustang", name: "Malmö Mustang", short: "Mustang", city: "Malmö", flag: "🇸🇪", kind: "tram",
    blurb: "Malmö's 1946 bogie tram in green and cream, the last kind to run on line 4 before the trams stopped in 1973.",
    cap: 36, speed: 2.0, run: 1.75, cost: 3100, needs: null,
    sections: single(0.64), gap: 0,
    colors: { body: "#3f7a4a", upper: "#efe6cc", stripe: "#2c5a36", window: "#2a3a46", roof: "#5b6166", front: "#3f7a4a", door: "#3f7a4a" },
    shape: { floor: 0.08, height: 0.29, wd: 0.27, belt: 0.45, nose: "vintage", noseLen: 0.04, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "bow", lights: "single", joints: "coupler", doors: [0.12, 0.88], stripes: [{ y: 0.43, h: 0.02, color: "stripe" }] },
  },
  {
    id: "mel_w", name: "W-class", city: "Melbourne", flag: "🇦🇺", kind: "tram",
    blurb: "Green with gold lining and a low drop-centre in the middle. Everybody waves at it.",
    cap: 32, speed: 1.7, run: 1.4, cost: 2600, needs: null,
    sections: [{ len: 0.66, cab: 2, panto: true, dropCentre: true }], gap: 0,
    colors: { body: "#2c6a3d", upper: "#2c6a3d", stripe: "#d4b04a", window: "#2a3a46", roof: "#4d5357", front: "#2c6a3d", door: "#efe2b8" },
    shape: { floor: 0.08, height: 0.29, wd: 0.27, belt: 0.45, nose: "vintage", noseLen: 0.03, ws: 0.5, windows: "separate", bogies: "visible", roof: "clerestory", collector: "pole", lights: "single", joints: "coupler", doors: [0.5], stripes: [{ y: 0.44, h: 0.015, color: "stripe" }, { y: 0.9, h: 0.012, color: "stripe" }] },
  },
  {
    id: "bru_pcc", name: "PCC 7000", city: "Brussels", flag: "🇧🇪", kind: "tram",
    blurb: "Articulated yellow PCC with that round 1950s streamlined nose.",
    cap: 40, speed: 2.1, run: 1.8, cost: 3400, needs: null,
    sections: [{ len: 0.45, cab: 1, panto: true }, { len: 0.45, cab: -1 }], gap: 0.035,
    colors: { body: "#f2c231", upper: "#f6e7b4", stripe: "#d79a18", window: "#2a3a46", roof: "#e8e2d2", front: "#f2c231", door: "#d79a18" },
    shape: { floor: 0.07, height: 0.29, wd: 0.28, belt: 0.5, nose: "pcc", noseLen: 0.09, ws: 0.52, windows: "band", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "bellows", doors: [0.2, 0.75], stripes: [{ y: 0.5, h: 0.02, color: "stripe" }] },
  },
  {
    id: "gbg_m25", name: "M25", city: "Göteborg", flag: "🇸🇪", kind: "tram",
    blurb: "Göteborg's late-fifties workhorse in blue and white: rounded ends, big windows, and a famous rattle over every switch on the way to Saltholmen.",
    cap: 40, speed: 2.1, run: 2.0, cost: 3400, needs: null,
    sections: single(0.68), gap: 0,
    colors: { body: "#3a86c8", upper: "#f4f6f7", stripe: "#1f5e9a", window: "#22303b", roof: "#d9dde0", front: "#3a86c8", door: "#1f5e9a" },
    shape: { floor: 0.08, height: 0.3, wd: 0.28, belt: 0.48, nose: "pcc", noseLen: 0.07, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "coupler", doors: [0.14, 0.86], stripes: [{ y: 0.46, h: 0.03, color: "stripe" }] },
  },
  {
    id: "sthlm_lidingo", name: "Lidingöbanan train", short: "Lidingö", city: "Stockholm", flag: "🇸🇪", kind: "tram",
    blurb: "A motor car and a trailer for the long run out over the Lidingö bridge: more seats than a city tram, and a little quicker on the open stretches.",
    cap: 70, speed: 2.4, run: 2.6, cost: 4400, needs: null,
    sections: [{ len: 0.6, cab: 1, panto: true }, { len: 0.56, cab: -1, panto: false }], gap: 0.06,
    colors: { body: "#2b4f86", upper: "#efe6cc", stripe: "#1b355c", window: "#22303b", roof: "#6a7076", front: "#2b4f86", door: "#1b355c" },
    shape: { floor: 0.09, height: 0.3, wd: 0.27, belt: 0.46, nose: "flat", noseLen: 0.04, ws: 0.5, windows: "separate", bogies: "visible", roof: "clerestory", collector: "bow", lights: "single", joints: "coupler", doors: [0.12, 0.88], stripes: [{ y: 0.44, h: 0.02, color: "stripe" }] },
  },
  {
    id: "gbg_m29", name: "M29", city: "Göteborg", flag: "🇸🇪", kind: "tram",
    blurb: "The boxy 1969 Göteborg tram: light blue and white, flat face, round lamps. Two cars coupled back to back.",
    cap: 42, speed: 2.1, run: 2.2, cost: 3600, needs: null,
    sections: [{ len: 0.6, cab: 1, panto: true }, { len: 0.6, cab: -1, panto: false }], gap: 0.06,
    colors: { body: "#5aa9e0", upper: "#f4f6f7", stripe: "#2f78c4", window: "#22303b", roof: "#d9dde0", front: "#5aa9e0", door: "#2f78c4" },
    shape: { floor: 0.08, height: 0.3, wd: 0.28, belt: 0.5, nose: "flat", noseLen: 0.04, ws: 0.5, windows: "separate", bogies: "visible", roof: "flat", collector: "panto", lights: "round", joints: "coupler", doors: [0.14, 0.5, 0.86], stripes: [{ y: 0.47, h: 0.03, color: "stripe" }] },
  },
  {
    id: "gbg_m31", name: "M31", city: "Göteborg", flag: "🇸🇪", kind: "tram",
    blurb: "Göteborg's everyday 1980s tram in light blue and white, later rebuilt with a low-floor middle section.",
    cap: 50, speed: 2.2, run: 2.8, cost: 5000, needs: null,
    sections: [{ len: 0.5, cab: 1, panto: true }, { len: 0.22, cab: 0, short: true }, { len: 0.5, cab: -1 }], gap: 0.03,
    colors: { body: "#5aa9e0", upper: "#f4f6f7", stripe: "#2f78c4", window: "#22303b", roof: "#d9dde0", front: "#5aa9e0", door: "#2f78c4", mask: "#1a242c" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, belt: 0.48, nose: "slope", noseLen: 0.05, ws: 0.42, windows: "band", bogies: "visible", roof: "flat", collector: "panto", lights: "round", joints: "bellows", doors: [0.2, 0.8], stripes: [{ y: 0.46, h: 0.03, color: "stripe" }] },
  },
  // ---- classics from round the world
  {
    id: "mil_ventotto", name: "Ventotto", city: "Milan", flag: "🇮🇹", kind: "tram",
    blurb: "Milan's 1928 'Peter Witt' car: long, orange and cream, with a door in the middle. Some still rattle round the Duomo nearly a century on.",
    cap: 46, speed: 1.8, run: 1.7, cost: 3000, needs: null,
    sections: single(0.8), gap: 0,
    colors: { body: "#e9832b", upper: "#f2e6c8", stripe: "#b85c17", window: "#2a3a46", roof: "#5b6166", front: "#e9832b", door: "#b85c17" },
    shape: { floor: 0.08, height: 0.3, wd: 0.27, belt: 0.46, nose: "vintage", noseLen: 0.035, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "bow", lights: "single", joints: "coupler", doors: [0.1, 0.5, 0.9], stripes: [{ y: 0.44, h: 0.02, color: "stripe" }] },
  },
  {
    id: "tor_pcc", name: "PCC streamliner", short: "PCC", city: "Toronto", flag: "🇨🇦", kind: "tram",
    blurb: "The 1938 streamlined car that modernised trams everywhere: rounded at both ends, red with a cream belt, smooth, quiet and quick away from a stop.",
    cap: 50, speed: 2.2, run: 1.9, cost: 3400, accel: 1.2, needs: null,
    sections: single(0.7), gap: 0,
    colors: { body: "#c8202b", upper: "#c8202b", stripe: "#f1e4c2", window: "#22303b", roof: "#d9d6cc", front: "#c8202b", door: "#8e1720" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, belt: 0.5, nose: "pcc", noseLen: 0.08, ws: 0.52, windows: "band", bogies: "visible", roof: "rounded", collector: "pole", lights: "round", joints: "coupler", doors: [0.15, 0.6], stripes: [{ y: 0.42, h: 0.05, color: "stripe" }] },
  },
  {
    id: "de_gt6", name: "Düwag GT6", short: "GT6", city: "Germany", flag: "🇩🇪", kind: "tram",
    blurb: "The 1956 articulated tram that half of Germany bought: cream with a red band, a bend in the middle and big windows all round.",
    cap: 64, speed: 2.2, run: 2.4, cost: 4200, needs: null,
    sections: [{ len: 0.5, cab: 1, panto: true }, { len: 0.5, cab: -1 }], gap: 0.035,
    colors: { body: "#efe6cf", upper: "#efe6cf", stripe: "#b3242a", window: "#22303b", roof: "#d6d0c0", front: "#efe6cf", door: "#b3242a" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, nose: "round", noseLen: 0.05, ws: 0.5, windows: "band", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "bellows", doors: [0.2, 0.75], stripes: [{ y: 0.3, h: 0.06, color: "stripe" }] },
  },
  {
    id: "ams_3g", name: "Werkspoor 3G", short: "3G", city: "Amsterdam", flag: "🇳🇱", kind: "tram",
    blurb: "Amsterdam's long three-part tram of the late fifties, in blue and cream, with a conductor at his own little desk by the back door.",
    cap: 68, speed: 2.2, run: 2.6, cost: 4500, needs: null,
    sections: [{ len: 0.44, cab: 1, panto: true }, { len: 0.3, cab: 0 }, { len: 0.44, cab: -1 }], gap: 0.03,
    colors: { body: "#2a5aa8", upper: "#f3efe0", stripe: "#1d3f78", window: "#22303b", roof: "#d6d3c8", front: "#2a5aa8", door: "#1d3f78" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, belt: 0.47, nose: "round", noseLen: 0.05, ws: 0.48, windows: "band", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "bellows", doors: [0.2, 0.8], stripes: [{ y: 0.45, h: 0.025, color: "stripe" }] },
  },
  {
    id: "cz_t3", name: "Tatra T3", short: "T3", city: "Prague", flag: "🇨🇿", kind: "tram",
    blurb: "The most-built tram in history: more than 13 000, from Prague to Vladivostok. Red and cream, rounded ends, and it lasts for ever.",
    cap: 54, speed: 2.3, run: 2.1, cost: 3800, accel: 1.1, needs: null,
    sections: single(0.74), gap: 0,
    colors: { body: "#d0202e", upper: "#f2e8cc", stripe: "#f2e8cc", window: "#22303b", roof: "#e3dccb", front: "#d0202e", door: "#a3171f" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, belt: 0.5, nose: "round", noseLen: 0.07, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "coupler", doors: [0.14, 0.5, 0.86], stripes: [{ y: 0.12, h: 0.035, color: "stripe" }] },
  },
  {
    id: "cz_k2", name: "Tatra K2", short: "K2", city: "Brno", flag: "🇨🇿", kind: "tram",
    blurb: "The classic articulated Tatra: two rounded bodies on three bogies, red and cream. Brno ran them for half a century.",
    cap: 76, speed: 2.3, run: 2.8, cost: 5000, needs: null,
    sections: [{ len: 0.52, cab: 1, panto: true }, { len: 0.52, cab: -1 }], gap: 0.04,
    colors: { body: "#d0202e", upper: "#f2e8cc", stripe: "#f2e8cc", window: "#22303b", roof: "#e3dccb", front: "#d0202e", door: "#a3171f" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, belt: 0.5, nose: "round", noseLen: 0.07, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "bellows", doors: [0.15, 0.55, 0.9], stripes: [{ y: 0.12, h: 0.035, color: "stripe" }] },
  },
  {
    id: "zh_tram2000", name: "Tram 2000", short: "Tram 2000", city: "Zürich", flag: "🇨🇭", kind: "tram",
    blurb: "Zürich's crisp 1976 tram in blue and white: square, sensible and on time to the second.",
    cap: 66, speed: 2.4, run: 2.8, cost: 5200, needs: null,
    sections: [{ len: 0.54, cab: 1, panto: true }, { len: 0.54, cab: -1 }], gap: 0.035,
    colors: { body: "#2b63b5", upper: "#f4f5f6", stripe: "#1d4a8c", window: "#1f2b34", roof: "#d8dcdf", front: "#2b63b5", door: "#1d4a8c", mask: "#151a1f" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, belt: 0.42, nose: "flat", noseLen: 0.04, ws: 0.44, windows: "band", bogies: "visible", roof: "flat", collector: "panto", lights: "round", joints: "bellows", doors: [0.15, 0.55, 0.88], stripes: [] },
  },
  {
    id: "cz_kt8", name: "Tatra KT8D5", short: "KT8", city: "Prague", flag: "🇨🇿", kind: "tram",
    blurb: "A three-part Tatra with a cab at each end, built for the long hilly lines out of Prague and Košice. Huge, and it never needs a loop.",
    cap: 90, speed: 2.4, run: 3.6, cost: 6600, needs: null,
    sections: [{ len: 0.46, cab: 1, panto: true }, { len: 0.32, cab: 0 }, { len: 0.46, cab: -1, panto: true }], gap: 0.03,
    colors: { body: "#d0202e", upper: "#f2e8cc", stripe: "#f2e8cc", window: "#1f2b34", roof: "#d9d3c4", front: "#d0202e", door: "#a3171f", mask: "#161b20" },
    shape: { floor: 0.07, height: 0.31, wd: 0.29, belt: 0.48, nose: "slope", noseLen: 0.05, ws: 0.42, windows: "band", bogies: "visible", roof: "flat", collector: "panto", lights: "slit", joints: "bellows", doors: [0.2, 0.8], stripes: [{ y: 0.12, h: 0.035, color: "stripe" }] },
  },
  {
    id: "cz_14t", name: "Škoda 14T", short: "14T", city: "Prague", flag: "🇨🇿", kind: "tram",
    blurb: "Prague's low-floor tram styled by Porsche: red and grey, five modules, a sharp face with slim lamps.",
    cap: 70, speed: 2.4, run: 3.8, cost: 6400, needs: null,
    sections: modular(5, 0.33, 0.3, 0.17, 2), gap: 0.02,
    colors: { body: "#d0202e", upper: "#e9e9e6", stripe: "#5d646b", window: "#1f2b34", roof: "#c9ccce", front: "#d0202e", door: "#5d646b", mask: "#15191d" },
    shape: { floor: 0.03, height: 0.31, wd: 0.3, belt: 0.4, nose: "slope", noseLen: 0.08, ws: 0.36, windows: "tall", bogies: "hidden", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [{ y: 0.04, h: 0.06, color: "stripe" }] },
  },
  {
    id: "cz_15t", name: "Škoda 15T ForCity", short: "15T", city: "Prague", flag: "🇨🇿", kind: "tram",
    blurb: "The long red and cream ForCity: four sections, every one on its own bogies, so it glides through Prague's tight curves.",
    cap: 82, speed: 2.6, run: 4.2, cost: 7800, needs: null,
    sections: tramSections(4, 0.38, 0.36, 1), gap: 0.02,
    colors: { body: "#d0202e", upper: "#f2ead2", stripe: "#3a3f44", window: "#1f2b34", roof: "#d6d2c6", front: "#d0202e", door: "#3a3f44", mask: "#14181c" },
    shape: { floor: 0.03, height: 0.31, wd: 0.3, belt: 0.42, nose: "slope", noseLen: 0.1, ws: 0.34, windows: "tall", bogies: "hidden", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [{ y: 0.04, h: 0.05, color: "stripe" }] },
  },
  // ---- modern low-floor trams
  {
    id: "tram", name: "A32 Flexity Swift", city: "Stockholm", flag: "🇸🇪", kind: "tram",
    blurb: "The everyday SL tram on Tvärbanan: all light blue with white doors, a sloped nose and a dark mask.",
    cap: 40, speed: 2.4, run: 2.6, cost: 4400, needs: null,
    sections: tramSections(3, 0.42, 0.36, 1), gap: 0.035,
    colors: { body: "#2b7fd2", upper: "#2b7fd2", stripe: "#3a4148", window: "#22303b", roof: "#c5ccd2", front: "#2b7fd2", door: "#f2f4f5", mask: "#1a2027" },
    shape: { floor: 0.06, height: 0.29, wd: 0.3, nose: "slope", noseLen: 0.08, ws: 0.45, windows: "band", bogies: "visible", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [] },
  },
  {
    id: "vie_ulf", name: "ULF", city: "Vienna", flag: "🇦🇹", kind: "tram",
    blurb: "Ultra Low Floor: sits almost on the rails, many short modules, white roof band.",
    cap: 42, speed: 2.3, run: 2.6, cost: 4600, needs: null,
    sections: tramSections(5, 0.3, 0.2, 2), gap: 0.02,
    colors: { body: "#d9342b", upper: "#d9342b", stripe: "#f3f3f0", window: "#22303b", roof: "#f3f3f0", front: "#d9342b", door: "#b8261f" },
    shape: { floor: 0.015, height: 0.31, wd: 0.29, nose: "flat", noseLen: 0.035, ws: 0.42, windows: "tall", bogies: "hidden", roof: "equipment", roofBand: "#f3f3f0", collector: "panto", lights: "round", joints: "bellows", doors: [0.5], stripes: [{ y: 0.9, h: 0.04, color: "stripe" }] },
  },
  {
    id: "ams_15g", name: "15G Urbos", city: "Amsterdam", flag: "🇳🇱", kind: "tram",
    blurb: "White with a blue skirt and red front, rounded bullet nose, long and roomy.",
    cap: 56, speed: 2.4, run: 3.6, cost: 6000, needs: null,
    sections: modular(5, 0.33, 0.32, 0.18, 2), gap: 0.02,
    colors: { body: "#f4f5f6", upper: "#f4f5f6", stripe: "#1f3d8f", window: "#1f2b34", roof: "#cfd5d9", front: "#d2232a", door: "#1f3d8f" },
    shape: { floor: 0.03, height: 0.31, wd: 0.3, nose: "bullet", noseLen: 0.1, ws: 0.4, windows: "tall", bogies: "hidden", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [{ y: 0.04, h: 0.1, color: "stripe" }] },
  },
  {
    id: "bru_t4000", name: "T4000 Flexity Outlook", city: "Brussels", flag: "🇧🇪", kind: "tram",
    blurb: "Silver and very long, rounded nose with big 'eye' headlights. Swallows a whole queue.",
    cap: 64, speed: 2.5, run: 4, cost: 7000, needs: null,
    sections: modular(7, 0.27, 0.22, 0.13, 3), gap: 0.018,
    colors: { body: "#c8ced3", upper: "#c8ced3", stripe: "#3a4046", window: "#1f2b34", roof: "#aab2b8", front: "#3a4046", door: "#3a4046" },
    shape: { floor: 0.03, height: 0.31, wd: 0.3, nose: "round", noseLen: 0.08, ws: 0.42, windows: "tall", bogies: "hidden", roof: "equipment", collector: "panto", lights: "eyes", joints: "bellows", doors: [0.5], stripes: [{ y: 0.04, h: 0.05, color: "stripe" }] },
  },
  {
    id: "par_citadis", name: "Citadis 402", city: "Paris", flag: "🇫🇷", kind: "tram",
    blurb: "The extra-long T3 tram: seven modules, sleek bullet front, white with teal.",
    cap: 70, speed: 2.6, run: 4.5, cost: 8000, needs: null,
    sections: modular(7, 0.28, 0.24, 0.14, 3), gap: 0.018,
    colors: { body: "#f3f4f4", upper: "#f3f4f4", stripe: "#00a48d", window: "#1f2b34", roof: "#d3d8da", front: "#00a48d", door: "#00a48d" },
    shape: { floor: 0.03, height: 0.3, wd: 0.3, nose: "bullet", noseLen: 0.12, ws: 0.36, windows: "tall", bogies: "hidden", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [{ y: 0.96, h: 0.04, color: "stripe" }] },
  },
  {
    id: "gbg_m32", name: "M32 Sirio", city: "Göteborg", flag: "🇸🇪", kind: "tram",
    blurb: "Göteborg's sleek Italian low-floor tram: light blue under white, with a long rounded nose.",
    cap: 58, speed: 2.4, run: 3.6, cost: 6200, needs: null,
    sections: modular(5, 0.34, 0.3, 0.16, 2), gap: 0.02,
    colors: { body: "#5aa9e0", upper: "#f4f6f7", stripe: "#2f78c4", window: "#1f2b34", roof: "#d3d8db", front: "#5aa9e0", door: "#2f78c4", mask: "#1a242c" },
    shape: { floor: 0.03, height: 0.31, wd: 0.3, belt: 0.36, nose: "round", noseLen: 0.06, ws: 0.38, windows: "tall", bogies: "hidden", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [] },
  },
  {
    id: "gbg_m33", name: "M33 Flexity", city: "Göteborg", flag: "🇸🇪", kind: "tram",
    blurb: "Göteborg's newest tram: three sections, light blue, with a white roof and a big panoramic windscreen.",
    cap: 66, speed: 2.5, run: 4, cost: 7400, needs: null,
    sections: tramSections(3, 0.38, 0.4, 1), gap: 0.018,
    colors: { body: "#4ea3dc", upper: "#4ea3dc", stripe: "#f4f6f7", window: "#1f2b34", roof: "#e8ecee", front: "#4ea3dc", door: "#2f78c4" },
    shape: { floor: 0.03, height: 0.31, wd: 0.3, nose: "round", noseLen: 0.09, ws: 0.3, windows: "tall", bogies: "hidden", roof: "equipment", roofBand: "#f4f6f7", collector: "panto", lights: "slit", joints: "bellows", doors: [0.5], stripes: [] },
  },
  // ---- metros (need the train unlock)
  {
    id: "sthlm_cx", name: "Cx", city: "Stockholm", flag: "🇸🇪", kind: "metro",
    blurb: "The classic green tunnelbana car: square face, round lamps and the SL roundel on the side. It ran for half a century.",
    cap: 120, speed: 3.9, run: 8, cost: 12000, needs: "train",
    sections: cars(3, 0.86), gap: 0.04,
    colors: { body: "#3f8a5a", upper: "#3f8a5a", stripe: "#2f6a45", window: "#1f2b34", roof: "#9aa3aa", front: "#3f8a5a", door: "#3f8a5a" },
    shape: { floor: 0.08, height: 0.3, wd: 0.31, nose: "flat", noseLen: 0.025, ws: 0.5, windows: "band", bogies: "visible", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.2, 0.5, 0.8], logo: true, stripes: [] },
  },
  {
    id: "sthlm_c20", name: "C20", city: "Stockholm", flag: "🇸🇪", kind: "metro",
    blurb: "The tunnelbana workhorse: bare corrugated steel, blue cab ends and doors, and a big dark windscreen.",
    cap: 145, speed: 4.2, run: 9, cost: 14000, needs: "train",
    sections: [{ len: 0.76, cab: 1, panto: false, shape: { doors: [0.3, 0.72] } }, { len: 0.76, cab: 0, panto: false }, { len: 0.76, cab: -1, panto: false, shape: { doors: [0.28, 0.7] } }], gap: 0.03,
    colors: { body: "#b9bec3", upper: "#b9bec3", stripe: "#1c4f8f", window: "#1f2b34", roof: "#b2bbc2", front: "#2a78c6", door: "#2a78c6", mask: "#141a20" },
    shape: { floor: 0.07, height: 0.31, wd: 0.32, nose: "flat", noseLen: 0.04, ws: 0.36, windows: "band", bogies: "visible", roof: "flat", collector: "none", lights: "slit", joints: "bellows", doors: [0.18, 0.5, 0.82], logo: true, stripes: [], frame: 0.03 },
  },
  {
    id: "sthlm_c30", name: "C30", city: "Stockholm", flag: "🇸🇪", kind: "metro",
    blurb: "The newest tunnelbana train: white with blue doors and slim LED strips by the windscreen, red at the back.",
    cap: 165, speed: 4.6, run: 10, cost: 17500, needs: "train",
    sections: cars(4, 0.8), gap: 0.03,
    colors: { body: "#e9ecee", upper: "#e9ecee", stripe: "#9aa1a7", window: "#1f2b34", roof: "#c3c9ce", front: "#e9ecee", door: "#1d5fae", mask: "#161b20" },
    shape: { floor: 0.06, height: 0.32, wd: 0.32, nose: "slope", noseLen: 0.05, ws: 0.3, windows: "band", bogies: "visible", roof: "flat", collector: "none", lights: "slit", joints: "gangway", doors: [0.2, 0.5, 0.8], ledStrips: true, stripes: [{ y: 0.06, h: 0.05, color: "stripe" }] },
  },
  {
    id: "ams_m5", name: "M5", city: "Amsterdam", flag: "🇳🇱", kind: "metro",
    blurb: "Open-gangway metro with a big curved windscreen, white with red and blue.",
    cap: 170, speed: 4.4, run: 10, cost: 17000, needs: "train",
    sections: cars(3, 0.92), gap: 0.03,
    colors: { body: "#f2f3f4", upper: "#f2f3f4", stripe: "#d2232a", window: "#1f2b34", roof: "#c7cdd2", front: "#1f3d8f", door: "#d2232a" },
    shape: { floor: 0.07, height: 0.32, wd: 0.32, nose: "round", noseLen: 0.1, ws: 0.35, windows: "band", bogies: "visible", roof: "flat", collector: "none", lights: "slit", joints: "gangway", doors: [0.2, 0.5, 0.8], stripes: [{ y: 0.08, h: 0.06, color: "front" }] },
  },
  {
    id: "par_mp89", name: "MP 89", short: "MP 89", city: "Paris", flag: "🇫🇷", kind: "metro",
    blurb: "Rubber tyres, a raked front and sea-green trim. Quiet, and quick off the mark.",
    cap: 130, speed: 4.6, run: 9.5, cost: 15500, accel: 1.5, needs: "train",
    sections: cars(3, 0.85), gap: 0.06,
    colors: { body: "#eef0ef", upper: "#eef0ef", stripe: "#00866e", window: "#1f2b34", roof: "#c9cfcd", front: "#1b4f8a", door: "#00866e" },
    shape: { floor: 0.08, height: 0.3, wd: 0.31, nose: "slope", noseLen: 0.09, ws: 0.4, windows: "band", bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.2, 0.5, 0.8], stripes: [{ y: 0.25, h: 0.05, color: "stripe" }] },
  },
  {
    id: "lon_1973", name: "Tube, 1973 stock", short: "Tube", city: "London", flag: "🇬🇧", kind: "metro",
    blurb: "Bare aluminium, red doors and a low round roof to fit the Piccadilly line's narrow tunnels. Mind the gap.",
    cap: 130, speed: 4.0, run: 8.4, cost: 13000, needs: "train",
    sections: cars(3, 0.8), gap: 0.04,
    colors: { body: "#c4c9cd", upper: "#c4c9cd", stripe: "#c8102e", window: "#1f2b34", roof: "#b3b9be", front: "#c8102e", door: "#c8102e", mask: "#14181c" },
    shape: { floor: 0.07, height: 0.27, wd: 0.29, nose: "flat", noseLen: 0.03, ws: 0.42, windows: "band", bogies: "visible", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.18, 0.5, 0.82], stripes: [] },
  },
  {
    id: "msk_717", name: "81-717", short: "81-717", city: "Moscow", flag: "🌐", kind: "metro",
    blurb: "The Moscow metro's blue workhorse, with a white stripe and a big flat face. It ran from Prague to Tashkent, every ninety seconds.",
    cap: 150, speed: 4.2, run: 9, cost: 14500, needs: "train",
    sections: cars(3, 0.86), gap: 0.04,
    colors: { body: "#3a73b8", upper: "#3a73b8", stripe: "#eef1f3", window: "#1f2b34", roof: "#9aa3aa", front: "#3a73b8", door: "#2b5891", mask: "#141a20" },
    shape: { floor: 0.08, height: 0.31, wd: 0.32, nose: "flat", noseLen: 0.04, ws: 0.48, windows: "band", bogies: "visible", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.14, 0.38, 0.62, 0.86], stripes: [{ y: 0.3, h: 0.05, color: "stripe" }] },
  },
  {
    id: "cph_metro", name: "Copenhagen Metro", short: "Cph Metro", city: "Copenhagen", flag: "🇩🇰", kind: "metro",
    blurb: "No driver at all: sit at the very front and watch the tunnel come at you. Short, light, and round the clock.",
    cap: 110, speed: 4.4, run: 7.6, cost: 15000, accel: 1.4, needs: "train",
    sections: cars(3, 0.62), gap: 0.03,
    colors: { body: "#c9ced2", upper: "#c9ced2", stripe: "#d2232a", window: "#1a2027", roof: "#b9c0c6", front: "#c9ced2", door: "#3a3f44", mask: "#121619" },
    shape: { floor: 0.06, height: 0.3, wd: 0.3, nose: "round", noseLen: 0.08, ws: 0.2, windows: "tall", frame: 0.03, bogies: "visible", roof: "flat", collector: "none", lights: "slit", joints: "gangway", doors: [0.25, 0.75], stripes: [{ y: 0.06, h: 0.04, color: "stripe" }] },
  },
  // ---- commuter trains (need the train unlock)
  {
    id: "train", name: "X60 Pendeltåg", city: "Stockholm", flag: "🇸🇪", kind: "train",
    blurb: "Stockholm's pendeltåg with the long pointed nose. Big and quick between the suburbs.",
    cap: 160, speed: 4.6, run: 10, cost: 16500, accel: 1.0, needs: "train",
    sections: cars(3, 0.92, 1), gap: 0.07,
    colors: { body: "#e8eaec", upper: "#e8eaec", stripe: "#2e6fbe", window: "#1f2b34", roof: "#b9c0c6", front: "#d9dcdf", door: "#2e6fbe", mask: "#151a1f" },
    shape: { floor: 0.05, height: 0.34, wd: 0.32, nose: "pointed", noseLen: 0.22, ws: 0.4, windows: "band", bogies: "visible", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.25, 0.75], stripes: [{ y: 0.36, h: 0.025, color: "stripe" }, { y: 0.88, h: 0.025, color: "stripe" }] },
  },
  {
    id: "be_am08", name: "Desiro AM08", city: "Belgium", flag: "🇧🇪", kind: "train",
    blurb: "Belgian rail's suburban train: white, with a round blue nose.",
    cap: 165, speed: 4.5, run: 10.2, cost: 16800, needs: "train",
    sections: cars(3, 0.94, 1), gap: 0.05,
    colors: { body: "#eef0f2", upper: "#eef0f2", stripe: "#1d5aa8", window: "#1f2b34", roof: "#bcc4ca", front: "#1d5aa8", door: "#1d5aa8" },
    shape: { floor: 0.06, height: 0.34, wd: 0.32, nose: "round", noseLen: 0.14, ws: 0.42, windows: "band", bogies: "visible", roof: "equipment", collector: "panto", lights: "round", joints: "gangway", doors: [0.25, 0.75], stripes: [{ y: 0.18, h: 0.03, color: "stripe" }] },
  },
  {
    id: "nl_sng", name: "Sprinter (SNG)", city: "Netherlands", flag: "🇳🇱", kind: "train",
    blurb: "Yellow and blue with an angular black-masked face. Built for short hops between Dutch towns.",
    cap: 170, speed: 4.7, run: 10.8, cost: 17500, needs: "train",
    sections: cars(3, 0.95, 1), gap: 0.04,
    colors: { body: "#ffc917", upper: "#ffc917", stripe: "#003082", window: "#1f2b34", roof: "#c9ccd0", front: "#ffc917", door: "#003082", mask: "#14181c" },
    shape: { floor: 0.05, height: 0.34, wd: 0.32, nose: "slope", noseLen: 0.13, ws: 0.3, windows: "band", bogies: "visible", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.25, 0.75], stripes: [{ y: 0.05, h: 0.12, color: "stripe" }] },
  },
  {
    id: "par_mi09", name: "MI 09 (RER A)", short: "MI 09", city: "Paris", flag: "🇫🇷", kind: "train",
    blurb: "Double-decker RER: two floors of windows, three big doors. Moves a small town every trip.",
    cap: 250, speed: 4.4, run: 14.5, cost: 23000, accel: 0.9, needs: "train",
    sections: cars(3, 0.95, 1), gap: 0.06,
    colors: { body: "#f1f2f4", upper: "#f1f2f4", stripe: "#2b4fa2", window: "#1f2b34", roof: "#c3cad0", front: "#e3302b", door: "#2b4fa2" },
    shape: { floor: 0.05, height: 0.45, wd: 0.32, nose: "slope", noseLen: 0.06, ws: 0.58, windows: "double", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "coupler", doors: [0.18, 0.5, 0.82], stripes: [{ y: 0.04, h: 0.05, color: "stripe" }, { y: 0.5, h: 0.02, color: "front" }] },
  },
  // ---- high-speed trains: fast, huge and dear
  {
    id: "jp_0", hs: true, name: "Shinkansen 0 series", short: "Shinkansen", city: "Japan", flag: "🇯🇵", kind: "train",
    blurb: "The first bullet train, 1964: white and blue, with that round nose. Tokyo to Osaka in four hours, and the world never looked back.",
    cap: 280, speed: 5.6, run: 17, cost: 34000, accel: 0.8, needs: "train",
    sections: cars(4, 0.9, 1), gap: 0.04,
    colors: { body: "#f4f4f1", upper: "#f4f4f1", stripe: "#1d3a8a", window: "#1a2433", roof: "#d6d8da", front: "#f4f4f1", door: "#1d3a8a", mask: "#1a2433" },
    shape: { floor: 0.06, height: 0.33, wd: 0.32, nose: "bullet", noseLen: 0.28, ws: 0.5, windows: "band", frame: 0.05, bogies: "hidden", roof: "rounded", collector: "panto", lights: "round", joints: "gangway", doors: [0.08, 0.92], stripes: [{ y: 0.06, h: 0.12, color: "stripe" }] },
  },
  {
    id: "fr_tgv", hs: true, name: "TGV Sud-Est", short: "TGV", city: "France", flag: "🇫🇷", kind: "train",
    blurb: "The orange TGV of 1981: a power car at each end, low coaches between, and a world record for a train on wheels.",
    cap: 260, speed: 6.0, run: 18, cost: 38000, accel: 0.7, needs: "train",
    sections: [
      { len: 0.66, cab: 1, panto: true, role: "loco" },
      ...coaches(3, 0.8),
      { len: 0.66, cab: -1, panto: true, role: "loco" },
    ], gap: 0.04,
    colors: { body: "#e2651a", upper: "#e2651a", stripe: "#f3efe6", window: "#1d2329", roof: "#b8bcbf", front: "#e2651a", door: "#a9480f", mask: "#1d2329" },
    shape: { floor: 0.05, height: 0.31, wd: 0.31, nose: "wedge", noseLen: 0.24, ws: 0.42, windows: "band", frame: 0.06, bogies: "visible", roof: "rounded", collector: "panto", lights: "slit", joints: "gangway", doors: [0.07, 0.93], stripes: [{ y: 0.3, h: 0.05, color: "stripe" }] },
  },
  {
    id: "de_ice1", hs: true, name: "ICE 1", short: "ICE", city: "Germany", flag: "🇩🇪", kind: "train",
    blurb: "Germany's white express with the red stripe: a power car at each end and a long row of quiet, wide coaches.",
    cap: 270, speed: 5.9, run: 17.5, cost: 37000, accel: 0.8, needs: "train",
    sections: [
      { len: 0.68, cab: 1, panto: true, role: "loco" },
      ...coaches(3, 0.84),
      { len: 0.68, cab: -1, panto: true, role: "loco" },
    ], gap: 0.04,
    colors: { body: "#f2f3f4", upper: "#f2f3f4", stripe: "#e3051b", window: "#1d2329", roof: "#d5d8db", front: "#f2f3f4", door: "#c7ccd0", mask: "#1d2329" },
    shape: { floor: 0.05, height: 0.33, wd: 0.32, nose: "round", noseLen: 0.2, ws: 0.44, windows: "band", frame: 0.06, bogies: "visible", roof: "rounded", collector: "panto", lights: "slit", joints: "gangway", doors: [0.07, 0.93], stripes: [{ y: 0.1, h: 0.05, color: "stripe" }] },
  },
  {
    id: "jp_e5", hs: true, name: "Shinkansen E5 Hayabusa", short: "E5", city: "Japan", flag: "🇯🇵", kind: "train",
    blurb: "Green and white, with a pink stripe and a nose fifteen metres long to calm the tunnel boom. The quickest thing on your rails.",
    cap: 320, speed: 6.5, run: 20, cost: 42000, accel: 0.8, needs: "train",
    sections: cars(4, 0.92, 1), gap: 0.04,
    colors: { body: "#f4f4f1", upper: "#1f8a5a", stripe: "#e5679b", window: "#1a2433", roof: "#1f8a5a", front: "#f4f4f1", door: "#d6d8da", mask: "#1a2433" },
    shape: { floor: 0.06, height: 0.32, wd: 0.32, belt: 0.55, nose: "wedge", noseLen: 0.4, ws: 0.55, windows: "band", frame: 0.04, bogies: "hidden", roof: "rounded", collector: "panto", lights: "slit", joints: "gangway", doors: [0.08, 0.92], stripes: [{ y: 0.53, h: 0.03, color: "stripe" }] },
  },
  // ---- SJ: Swedish mainline trains
  {
    id: "sj_rc6", name: "SJ Rc6 + coaches", short: "Rc6", city: "Sweden", flag: "🇸🇪", kind: "train",
    blurb: "The black Rc locomotive with a row of SJ coaches. Slow to get going, but it carries a crowd for little.",
    cap: 240, speed: 4, run: 14, cost: 21000, accel: 0.6, needs: "train",
    sections: [
      { len: 0.5, cab: 2, panto: true, role: "loco", colors: { body: "#1c1e21", upper: "#1c1e21", front: "#1c1e21", stripe: "#b3242a", door: "#1c1e21", roof: "#55595e", mask: "#33414d", window: "#0f1215" }, shape: { nose: "loco", noseLen: 0.04, ws: 0.55, height: 0.34, roof: "rounded", stripes: [{ y: 0, h: 0.08, color: "stripe" }] } },
      ...coaches(3, 0.84),
    ], gap: 0.09,
    colors: { body: "#2a2d31", upper: "#2a2d31", stripe: "#c7ccd0", window: "#1a2027", roof: "#5c6268", front: "#2a2d31", door: "#25292e" },
    shape: { floor: 0.07, height: 0.33, wd: 0.31, nose: "flat", noseLen: 0.03, ws: 0.5, windows: "separate", bogies: "visible", roof: "rounded", collector: "panto", lights: "round", joints: "gangway", doors: [0.07, 0.93], stripes: [{ y: 0.42, h: 0.025, color: "stripe" }] },
  },
  {
    id: "sj_x2", hs: true, name: "SJ X2", short: "X2", city: "Sweden", flag: "🇸🇪", kind: "train",
    blurb: "The tilting X2000 express in dark anthracite: a wedge-nosed power car, coaches and a driving car at the back. It leans into bends.",
    cap: 230, speed: 5.4, run: 15, cost: 30000, accel: 0.7, curve: 1.6, needs: "train",
    sections: [{ len: 0.62, cab: 1, panto: true, role: "loco" }, ...coaches(2, 0.84), { len: 0.84, cab: -1, panto: false }], gap: 0.05,
    colors: { body: "#4d5359", upper: "#4d5359", stripe: "#7d848a", window: "#25292d", roof: "#8d949a", front: "#454b51", door: "#3f454b", mask: "#1b1f23" },
    shape: { floor: 0.06, height: 0.32, wd: 0.31, nose: "wedge", noseLen: 0.22, ws: 0.42, windows: "band", frame: 0.06, bogies: "visible", roof: "rounded", collector: "panto", lights: "slit", joints: "gangway", doors: [0.07, 0.93], stripes: [{ y: 0.08, h: 0.06, color: "stripe" }] },
  },
  {
    id: "sj_x40", name: "SJ X40", short: "X40", city: "Sweden", flag: "🇸🇪", kind: "train",
    blurb: "SJ's double-decker regional train: two floors of seats and a rounded grey nose. Room for everyone going home on a Friday.",
    cap: 290, speed: 4.6, run: 15, cost: 27000, needs: "train",
    sections: cars(3, 0.95, 1), gap: 0.05,
    colors: { body: "#cdd1d4", upper: "#cdd1d4", stripe: "#3b4148", window: "#1f2b34", roof: "#c3c9ce", front: "#a3a9ae", door: "#3b4148", mask: "#111417" },
    shape: { floor: 0.05, height: 0.46, wd: 0.32, nose: "round", noseLen: 0.15, ws: 0.55, windows: "double", frame: 0.03, bogies: "visible", roof: "rounded", collector: "panto", lights: "slit", joints: "gangway", doors: [0.2, 0.8], stripes: [{ y: 0.04, h: 0.05, color: "stripe" }] },
  },
  {
    id: "sj_x55", hs: true, name: "SJ X55", short: "X55", city: "Sweden", flag: "🇸🇪", kind: "train",
    blurb: "The Regina express in bare stainless steel, with a short grey nose and a wide body. Quick and quiet.",
    cap: 220, speed: 5.1, run: 14, cost: 26000, accel: 1.0, needs: "train",
    sections: cars(4, 0.76, 1), gap: 0.04,
    colors: { body: "#c4c8cb", upper: "#c4c8cb", stripe: "#2b2f34", window: "#1f2b34", roof: "#c7ccd0", front: "#5d646b", door: "#5d646b", mask: "#15191d" },
    shape: { floor: 0.05, height: 0.34, wd: 0.33, nose: "round", noseLen: 0.13, ws: 0.38, windows: "band", frame: 0.04, bogies: "visible", roof: "equipment", collector: "panto", lights: "slit", joints: "gangway", doors: [0.15, 0.85], stripes: [{ y: 0.05, h: 0.04, color: "stripe" }] },
  },
  // ---- Skåne: Malmö's trains
  {
    id: "skane_x61", name: "Pågatåg X61", short: "X61", city: "Malmö", flag: "🇸🇪", kind: "train",
    blurb: "Skåne's purple Pågatåg: the X60's sister, with a pointed nose, hopping between towns round Malmö.",
    cap: 165, speed: 4.7, run: 10.4, cost: 17200, accel: 1.0, needs: "train",
    sections: cars(3, 0.92, 1), gap: 0.07,
    colors: { body: "#e9e6ee", upper: "#e9e6ee", stripe: "#6c2a86", window: "#1f2b34", roof: "#bcb7c4", front: "#6c2a86", door: "#6c2a86", mask: "#15121a" },
    shape: { floor: 0.05, height: 0.34, wd: 0.32, nose: "pointed", noseLen: 0.22, ws: 0.4, windows: "band", bogies: "visible", roof: "equipment", collector: "panto", lights: "slit", joints: "bellows", doors: [0.25, 0.75], stripes: [{ y: 0.04, h: 0.2, color: "stripe" }] },
  },
  {
    id: "oresund_x31", name: "Öresundståg", short: "Öresund", city: "Malmö", flag: "🇸🇪", kind: "train",
    blurb: "The train over the Öresund bridge to Copenhagen: silver, with a rounded grey nose and a dark window band.",
    cap: 230, speed: 5.0, run: 13.5, cost: 25000, needs: "train",
    sections: cars(3, 0.96, 1), gap: 0.05,
    colors: { body: "#d7dadc", upper: "#d7dadc", stripe: "#3b4148", window: "#1a2027", roof: "#b9bec2", front: "#8e959b", door: "#5d646b", mask: "#111417" },
    shape: { floor: 0.06, height: 0.34, wd: 0.32, nose: "round", noseLen: 0.16, ws: 0.42, windows: "band", frame: 0.05, bogies: "visible", roof: "rounded", collector: "panto", lights: "slit", joints: "gangway", doors: [0.2, 0.8], stripes: [{ y: 0.05, h: 0.04, color: "stripe" }] },
  },
  // ---- buses: no track needed, they run on the streets (and over bridges)
  {
    id: "bus_vabis", name: "Scania-Vabis", short: "Vabis", city: "Stockholm", flag: "🇸🇪", kind: "bus",
    blurb: "A rounded 1930s bus with a long bonnet. Small, slow and charming, and it goes where no track goes.",
    cap: 18, speed: 1.4, run: 1.3, cost: 1400, needs: null,
    sections: [{ len: 0.62, cab: 1, panto: false }], gap: 0,
    colors: { body: "#c8352b", upper: "#f4eddc", stripe: "#8f241b", window: "#2a3a46", roof: "#f4eddc", front: "#c8352b", door: "#8f241b" },
    shape: { floor: 0.07, height: 0.27, wd: 0.26, belt: 0.5, nose: "bonnet", noseLen: 0.1, ws: 0.55, windows: "separate", bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.2], grille: true, stripes: [{ y: 0.5, h: 0.02, color: "stripe" }] },
  },
  {
    id: "bus_dd", name: "Leyland double-decker", city: "Stockholm", flag: "🇸🇪", kind: "bus",
    blurb: "Two decks, a big crowd. Stockholm ran double-deckers in the fifties and sixties.",
    cap: 40, speed: 1.5, run: 2.4, cost: 3000, needs: null,
    sections: [{ len: 0.7, cab: 1, panto: false }], gap: 0,
    colors: { body: "#c8352b", upper: "#c8352b", stripe: "#f4eddc", window: "#2a3a46", roof: "#c8352b", front: "#c8352b", door: "#8f241b" },
    shape: { floor: 0.07, height: 0.52, wd: 0.27, belt: 0.3, nose: "flat", noseLen: 0.03, ws: 0.28, windows: "separate", bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.15], stripes: [{ y: 0.52, h: 0.03, color: "stripe" }] },
  },
  {
    id: "bus_volvo", name: "SL red bus", short: "Red bus", city: "Stockholm", flag: "🇸🇪", kind: "bus",
    blurb: "The classic red SL city bus: a dark window band, low steps and a cheerful hiss at every stop.",
    cap: 34, speed: 1.9, run: 2.4, cost: 2600, needs: null,
    sections: [{ len: 0.78, cab: 1, panto: false }], gap: 0,
    colors: { body: "#cf2f2a", upper: "#cf2f2a", stripe: "#1d2a36", window: "#1a2027", roof: "#cf2f2a", front: "#cf2f2a", door: "#1d2a36", mask: "#151a1f" },
    shape: { floor: 0.06, height: 0.3, wd: 0.28, nose: "flat", noseLen: 0.025, ws: 0.3, windows: "band", frame: 0.04, bogies: "rubber", roof: "equipment", collector: "none", lights: "slit", joints: "coupler", doors: [0.12, 0.55], stripes: [] },
  },
  {
    id: "bus_blue", name: "SL blue bus", short: "Blue bus", city: "Stockholm", flag: "🇸🇪", kind: "bus",
    blurb: "The long blue trunk-line bus, bending in the middle. Runs the busiest routes across town.",
    cap: 64, speed: 2.1, run: 4.4, cost: 5000, needs: null,
    sections: [{ len: 0.62, cab: 1, panto: false }, { len: 0.54, cab: 0, panto: false }], gap: 0.05,
    colors: { body: "#1f6dc2", upper: "#1f6dc2", stripe: "#7fb6e8", window: "#1a2027", roof: "#1f6dc2", front: "#1f6dc2", door: "#16314f", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.3, wd: 0.28, nose: "slope", noseLen: 0.035, ws: 0.28, windows: "band", frame: 0.04, bogies: "rubber", roof: "equipment", collector: "none", lights: "slit", joints: "bellows", doors: [0.14, 0.6], stripes: [] },
  },
  {
    id: "bus_electric", name: "SL electric bus", short: "E-bus", city: "Stockholm", flag: "🇸🇪", kind: "bus",
    blurb: "Blue, quiet and charged at the garage overnight, with batteries on the roof. You hear the birds instead of the engine.",
    cap: 40, speed: 2, run: 2.6, cost: 4200, needs: null,
    sections: [{ len: 0.8, cab: 1, panto: false }], gap: 0,
    colors: { body: "#1f6dc2", upper: "#1f6dc2", stripe: "#a7e0c9", window: "#1a2027", roof: "#e8edf0", front: "#1f6dc2", door: "#16314f", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.3, wd: 0.28, nose: "slope", noseLen: 0.04, ws: 0.26, windows: "band", frame: 0.04, bogies: "rubber", roof: "equipment", battery: true, collector: "none", lights: "slit", joints: "coupler", doors: [0.15, 0.6], stripes: [{ y: 0.12, h: 0.025, color: "stripe" }] },
  },
  {
    id: "bus_dd2", name: "SL double-decker", short: "SL decker", city: "Stockholm", flag: "🇸🇪", kind: "bus",
    blurb: "A modern blue double-decker for the long commuter routes. Sit upstairs at the front for the view.",
    cap: 76, speed: 1.8, run: 5, cost: 5600, needs: null,
    sections: [{ len: 0.84, cab: 1, panto: false }], gap: 0,
    colors: { body: "#1f6dc2", upper: "#1f6dc2", stripe: "#7fb6e8", window: "#1a2027", roof: "#dfe3e6", front: "#1f6dc2", door: "#16314f", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.5, wd: 0.28, nose: "flat", noseLen: 0.03, ws: 0.2, windows: "double", frame: 0.035, bogies: "rubber", roof: "rounded", collector: "none", lights: "slit", joints: "coupler", doors: [0.1, 0.5], stripes: [] },
  },
  // ---- Göteborg buses
  {
    id: "bus_gbg_gs", name: "GS city bus", short: "GS bus", city: "Göteborg", flag: "🇸🇪", kind: "bus",
    blurb: "Göteborgs Spårvägar's own bus, in the same light blue and white as the trams.",
    cap: 34, speed: 1.9, run: 2.4, cost: 2600, needs: null,
    sections: [{ len: 0.78, cab: 1, panto: false }], gap: 0,
    colors: { body: "#2f86d2", upper: "#f4f6f7", stripe: "#2f78c4", window: "#1a2027", roof: "#f4f6f7", front: "#2f86d2", door: "#2f78c4", mask: "#151a1f" },
    shape: { floor: 0.06, height: 0.3, wd: 0.28, belt: 0.48, nose: "flat", noseLen: 0.025, ws: 0.3, windows: "band", frame: 0.02, bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.12, 0.55], stripes: [{ y: 0.45, h: 0.03, color: "stripe" }] },
  },
  {
    id: "bus_gbg_electricity", name: "ElectriCity bus", short: "ElectriCity", city: "Göteborg", flag: "🇸🇪", kind: "bus",
    blurb: "The pale mint electric bus of line 55, silently topping up its batteries at the end of the line.",
    cap: 40, speed: 2, run: 2.6, cost: 4200, needs: null,
    sections: [{ len: 0.8, cab: 1, panto: false }], gap: 0,
    colors: { body: "#d3e2c2", upper: "#d3e2c2", stripe: "#2a2f33", window: "#1a2027", roof: "#e8ece4", front: "#d3e2c2", door: "#2a2f33", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.3, wd: 0.28, nose: "slope", noseLen: 0.04, ws: 0.26, windows: "band", frame: 0.05, bogies: "rubber", roof: "equipment", battery: true, chargeRail: true, collector: "none", lights: "slit", joints: "coupler", doors: [0.15, 0.6], stripes: [{ y: 0.02, h: 0.14, color: "stripe" }] },
  },
  // ---- Malmö buses
  {
    id: "bus_mlm_ml", name: "Malmö Lokaltrafik bus", short: "ML bus", city: "Malmö", flag: "🇸🇪", kind: "bus",
    blurb: "The city's own green bus from the Malmö Lokaltrafik days. Its green became the colour of every city bus in Skåne.",
    cap: 34, speed: 1.9, run: 2.4, cost: 2600, needs: null,
    sections: [{ len: 0.76, cab: 1, panto: false }], gap: 0,
    colors: { body: "#2e8b50", upper: "#2e8b50", stripe: "#1f5f38", window: "#1a2027", roof: "#2e8b50", front: "#2e8b50", door: "#1f5f38", mask: "#151a1f" },
    shape: { floor: 0.06, height: 0.3, wd: 0.28, nose: "flat", noseLen: 0.025, ws: 0.32, windows: "band", frame: 0.02, bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.12, 0.55], stripes: [{ y: 0.04, h: 0.1, color: "stripe" }] },
  },
  {
    id: "bus_mlm_green", name: "Skåne city bus", short: "Skåne bus", city: "Malmö", flag: "🇸🇪", kind: "bus",
    blurb: "Malmö's lime-green city bus with the double arrows on its side. Low floor, big windows, everywhere in town.",
    cap: 42, speed: 2, run: 3, cost: 3400, needs: null,
    sections: [{ len: 0.8, cab: 1, panto: false }], gap: 0,
    colors: { body: "#3aa63c", upper: "#3aa63c", stripe: "#f4f6f2", window: "#1a2027", roof: "#eef0ea", front: "#3aa63c", door: "#3f6e1a", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.3, wd: 0.28, nose: "slope", noseLen: 0.035, ws: 0.27, windows: "band", frame: 0.04, bogies: "rubber", roof: "equipment", collector: "none", lights: "slit", joints: "coupler", doors: [0.14, 0.58], stripes: [{ y: 0.2, h: 0.03, color: "stripe" }] },
  },
  {
    id: "bus_mlm_mex", name: "MalmöExpressen", short: "MEX", city: "Malmö", flag: "🇸🇪", kind: "bus",
    blurb: "The 24-metre MalmöExpressen in lighter lime green: three sections and four doors, and you board at all of them. Almost a tram.",
    cap: 96, speed: 2.2, run: 6.6, cost: 7600, needs: null,
    sections: [{ len: 0.56, cab: 1, panto: false, shape: { doors: [0.2, 0.8] } }, { len: 0.46, cab: 0, panto: false, shape: { doors: [0.5] } }, { len: 0.46, cab: 0, panto: false, shape: { doors: [0.5] } }], gap: 0.05,
    colors: { body: "#8cc63f", upper: "#8cc63f", stripe: "#3a3f44", window: "#1a2027", roof: "#e6ebe4", front: "#8cc63f", door: "#1d5a27", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.3, wd: 0.28, nose: "round", noseLen: 0.06, ws: 0.24, windows: "band", frame: 0.04, bogies: "rubber", roof: "equipment", battery: true, collector: "none", lights: "slit", joints: "bellows", doors: [0.2, 0.62], stripes: [{ y: 0.02, h: 0.12, color: "stripe" }] },
  },
  // ---- buses from round the world
  {
    id: "bus_tn6", name: "Renault TN6", short: "TN6", city: "Paris", flag: "🇫🇷", kind: "bus",
    blurb: "The green and cream Paris bus of the thirties, with a bonnet up front and an open platform at the back to hop on and off.",
    cap: 30, speed: 1.5, run: 1.8, cost: 2000, needs: null,
    sections: [{ len: 0.7, cab: 1, panto: false }], gap: 0,
    colors: { body: "#2e6b4b", upper: "#efe6cc", stripe: "#1f4a33", window: "#2a3a46", roof: "#efe6cc", front: "#2e6b4b", door: "#1f4a33" },
    shape: { floor: 0.07, height: 0.28, wd: 0.26, belt: 0.48, nose: "bonnet", noseLen: 0.09, ws: 0.55, windows: "separate", bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.9], grille: true, stripes: [{ y: 0.46, h: 0.02, color: "stripe" }] },
  },
  {
    id: "bus_bulldog", name: "Scania-Vabis Bulldog", short: "Bulldog", city: "Sweden", flag: "🇸🇪", kind: "bus",
    blurb: "The 1940s Swedish bus with the engine tucked inside a round snub nose: more seats in the same length, and a face only a mother could love.",
    cap: 36, speed: 1.6, run: 2.0, cost: 2400, needs: null,
    sections: [{ len: 0.76, cab: 1, panto: false }], gap: 0,
    colors: { body: "#c8352b", upper: "#f1e6c8", stripe: "#8f241b", window: "#2a3a46", roof: "#f1e6c8", front: "#c8352b", door: "#8f241b" },
    shape: { floor: 0.07, height: 0.29, wd: 0.27, belt: 0.48, nose: "round", noseLen: 0.05, ws: 0.52, windows: "separate", bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.12, 0.62], grille: true, stripes: [{ y: 0.46, h: 0.025, color: "stripe" }] },
  },
  {
    id: "bus_routemaster", name: "AEC Routemaster", short: "Routemaster", city: "London", flag: "🇬🇧", kind: "bus",
    blurb: "London's red double-decker of 1956: hop on at the open back platform and the conductor comes round for your fare.",
    cap: 64, speed: 1.6, run: 3.4, cost: 4200, needs: null,
    sections: [{ len: 0.74, cab: 1, panto: false }], gap: 0,
    colors: { body: "#c8102e", upper: "#c8102e", stripe: "#f1e6c8", window: "#2a3a46", roof: "#c8102e", front: "#c8102e", door: "#8e0c21" },
    shape: { floor: 0.07, height: 0.52, wd: 0.27, belt: 0.3, nose: "flat", noseLen: 0.04, ws: 0.3, windows: "double", bogies: "rubber", roof: "rounded", collector: "none", lights: "round", joints: "coupler", doors: [0.92], grille: true, stripes: [{ y: 0.5, h: 0.025, color: "stripe" }] },
  },
  {
    id: "bus_ikarus", name: "Ikarus 280", short: "Ikarus", city: "Budapest", flag: "🇭🇺", kind: "bus",
    blurb: "The bendy bus of the seventies, built by the tens of thousands in Budapest: boxy, blue, loud, and it swallows a whole queue.",
    cap: 84, speed: 1.8, run: 4.6, cost: 5200, needs: null,
    sections: [{ len: 0.62, cab: 1, panto: false }, { len: 0.52, cab: 0, panto: false }], gap: 0.05,
    colors: { body: "#2a5fb0", upper: "#2a5fb0", stripe: "#eef1f3", window: "#1a2027", roof: "#d9dde0", front: "#2a5fb0", door: "#1d4380", mask: "#141a20" },
    shape: { floor: 0.07, height: 0.3, wd: 0.28, nose: "flat", noseLen: 0.025, ws: 0.32, windows: "band", frame: 0.03, bogies: "rubber", roof: "flat", collector: "none", lights: "round", joints: "bellows", doors: [0.12, 0.55], stripes: [{ y: 0.12, h: 0.04, color: "stripe" }] },
  },
  {
    id: "bus_o405", name: "Mercedes O405", short: "O405", city: "Germany", flag: "🇩🇪", kind: "bus",
    blurb: "The German standard city bus of the late eighties, in Hamburg red and white: big windows, a kneeling step, and nothing ever wrong with it.",
    cap: 44, speed: 2.0, run: 2.8, cost: 3600, needs: null,
    sections: [{ len: 0.8, cab: 1, panto: false }], gap: 0,
    colors: { body: "#c8202b", upper: "#f4f5f6", stripe: "#c8202b", window: "#1a2027", roof: "#f4f5f6", front: "#c8202b", door: "#8e1720", mask: "#141a20" },
    shape: { floor: 0.06, height: 0.3, wd: 0.28, belt: 0.36, nose: "flat", noseLen: 0.03, ws: 0.3, windows: "band", frame: 0.03, bogies: "rubber", roof: "equipment", collector: "none", lights: "slit", joints: "coupler", doors: [0.12, 0.55], stripes: [] },
  },
  {
    id: "bus_nrm", name: "New Routemaster", short: "New RM", city: "London", flag: "🇬🇧", kind: "bus",
    blurb: "London's 2012 double-decker: red, with a glass staircase sweeping diagonally up the side and three doors to get everyone on quickly.",
    cap: 80, speed: 1.9, run: 4.2, cost: 6400, needs: null,
    sections: [{ len: 0.86, cab: 1, panto: false }], gap: 0,
    colors: { body: "#c8102e", upper: "#c8102e", stripe: "#1a2027", window: "#1a2027", roof: "#c8102e", front: "#c8102e", door: "#8e0c21", mask: "#141a20" },
    shape: { floor: 0.05, height: 0.5, wd: 0.28, nose: "round", noseLen: 0.05, ws: 0.24, windows: "double", frame: 0.05, bogies: "rubber", roof: "rounded", collector: "none", lights: "slit", joints: "coupler", doors: [0.12, 0.5, 0.88], stripes: [] },
  },
  {
    id: "bus_exquicity", name: "Van Hool Exqui.City", short: "Exqui.City", city: "Belgium", flag: "🇧🇪", kind: "bus",
    blurb: "A bus dressed up as a tram: three sections, a tram's rounded nose and doors all along, gliding down its own lane.",
    cap: 110, speed: 2.2, run: 6.4, cost: 8400, needs: null,
    sections: [{ len: 0.56, cab: 1, panto: false }, { len: 0.44, cab: 0, panto: false }, { len: 0.44, cab: 0, panto: false }], gap: 0.05,
    colors: { body: "#e8eaec", upper: "#e8eaec", stripe: "#7a2d8c", window: "#1a2027", roof: "#d4d8db", front: "#7a2d8c", door: "#7a2d8c", mask: "#141a20" },
    shape: { floor: 0.04, height: 0.31, wd: 0.29, nose: "round", noseLen: 0.08, ws: 0.24, windows: "tall", frame: 0.03, bogies: "rubber", roof: "equipment", battery: true, collector: "none", lights: "slit", joints: "bellows", doors: [0.2, 0.75], stripes: [{ y: 0.03, h: 0.08, color: "stripe" }] },
  },
  // ---- ferries: piers on the shore, routes over open water
  {
    id: "ferry_steam", name: "Djurgården steam ferry", short: "Steam ferry", city: "Stockholm", flag: "🇸🇪", kind: "ferry",
    blurb: "A little white steamer with a tall black funnel, puffing across to Djurgården since the 1860s. Slow, cheap, and it needs no bridge.",
    cap: 60, speed: 1.1, run: 1.4, cost: 3000, needs: null,
    sections: [{ len: 0.72, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#1d2329", body: "#f4f1ea", stripe: "#c8352b", deck: "#b98a5a", roof: "#f4f1ea", funnel: "#1d2329", band: "#f2c23a", window: "#2a3a46" },
    shape: { boat: "steam", wd: 0.3, height: 0.16, floor: 0.06 },
  },
  {
    id: "ferry_waxholm", name: "Waxholm boat", short: "Waxholm", city: "Stockholm", flag: "🇸🇪", kind: "ferry",
    blurb: "The archipelago's white motor boat with a yellow funnel and a blue band: bigger, quicker, and a coffee kiosk on board.",
    cap: 120, speed: 1.3, run: 2.6, cost: 6500, needs: null,
    sections: [{ len: 0.88, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#f4f1ea", body: "#f4f1ea", stripe: "#1f4e8c", deck: "#c79a63", roof: "#f4f1ea", funnel: "#f2c23a", band: "#1f4e8c", window: "#23313c" },
    shape: { boat: "motor", wd: 0.32, height: 0.2, floor: 0.07 },
  },
  {
    id: "ferry_alvsnabben", name: "Älvsnabben", short: "Älvsnabben", city: "Göteborg", flag: "🇸🇪", kind: "ferry",
    blurb: "Göteborg's quick river ferry, zipping across the Göta älv between Stenpiren and Lindholmspiren every few minutes.",
    cap: 160, speed: 2.0, run: 4.0, cost: 12000, needs: null,
    sections: [{ len: 0.92, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#1d4f91", body: "#f4f6f8", stripe: "#1d4f91", deck: "#9aa3ab", roof: "#f4f6f8", funnel: "#1d4f91", band: "#f4f6f8", window: "#1a2530" },
    shape: { boat: "modern", wd: 0.34, height: 0.2, floor: 0.07 },
  },
  {
    id: "ferry_vaporetto", name: "Vaporetto", city: "Venice", flag: "🇮🇹", kind: "ferry",
    blurb: "Venice's water bus: a low white motor boat with a long cabin, stopping at every pier along the canal. Standing room on the deck.",
    cap: 90, speed: 1.2, run: 2.0, cost: 4800, needs: null,
    sections: [{ len: 0.8, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#2a3a46", body: "#f4f1ea", stripe: "#e9a21b", deck: "#9aa3ab", roof: "#f4f1ea", funnel: "#f4f1ea", band: "#e9a21b", window: "#23313c" },
    shape: { boat: "motor", wd: 0.3, height: 0.16, floor: 0.06 },
  },
  {
    id: "ferry_star", name: "Star Ferry", city: "Hong Kong", flag: "🌏", kind: "ferry",
    blurb: "Green and white, two decks, across the harbour since 1888 and in these boats since the fifties. The cheapest view in the world.",
    cap: 150, speed: 1.3, run: 3.0, cost: 8000, needs: null,
    sections: [{ len: 0.88, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#2f7a4a", body: "#f4f1ea", stripe: "#2f7a4a", deck: "#b98a5a", roof: "#f4f1ea", funnel: "#2f7a4a", band: "#f4f1ea", window: "#23313c" },
    shape: { boat: "motor", wd: 0.33, height: 0.21, floor: 0.07 },
  },
  {
    id: "ferry_staten", name: "Staten Island Ferry", short: "Staten Island", city: "New York", flag: "🇺🇸", kind: "ferry",
    blurb: "The big orange ferry past the Statue of Liberty: thousands aboard every crossing, and it costs nothing to ride.",
    cap: 240, speed: 1.3, run: 5.0, cost: 15000, needs: null,
    sections: [{ len: 1.0, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#e86a10", body: "#e86a10", stripe: "#f4f1ea", deck: "#9aa3ab", roof: "#f4f1ea", funnel: "#f4f1ea", band: "#e86a10", window: "#1a2530" },
    shape: { boat: "modern", wd: 0.36, height: 0.24, floor: 0.08 },
  },
  {
    id: "ferry_candela", name: "Candela P-12", short: "P-12", city: "Stockholm", flag: "🇸🇪", kind: "ferry",
    blurb: "Stockholm's electric commuter boat that rises up on hydrofoils and flies over the water, silent and quick, with no wake.",
    cap: 30, speed: 3.0, run: 1.6, cost: 9000, needs: null,
    sections: [{ len: 0.66, cab: 1, panto: false }], gap: 0,
    colors: { hull: "#1d2329", body: "#e8eaec", stripe: "#1d2329", deck: "#5b6166", roof: "#1d2329", funnel: "#1d2329", band: "#e8eaec", window: "#1a2530" },
    shape: { boat: "modern", wd: 0.28, height: 0.16, floor: 0.09 },
  },
];

// ---- coupled sets: two of the same vehicle running as one, with one driver
// They're not in the shop: you couple vehicles you already run (and need long enough platforms).
export const COUPLE_SUFFIX = "+2";
/** Rail vehicles can run in pairs; buses, ferries and locomotive-hauled trains can't. */
export const canCouple = (m) => !!m && ["tram", "metro", "train"].includes(m.kind) && !m.sections.some((s) => s.role === "loco") && !m.coupled;
export const COUPLED = MODELS.filter(canCouple).map((m) => ({
  ...m,
  id: m.id + COUPLE_SUFFIX,
  name: `${m.name} ×2`,
  short: `${m.short ?? m.name.split(" ")[0]} ×2`,
  cap: m.cap * 2,
  run: m.run * 1.7, // one driver for both
  cost: m.cost * 2,
  sections: [...m.sections, ...m.sections],
  gap: Math.max(m.gap, 0.05),
  coupled: 2,
  base: m.id,
}));
/** The single vehicle a set is made of (the vehicle itself when it isn't a set). */
export const baseOf = (id) => (id?.endsWith(COUPLE_SUFFIX) ? id.slice(0, -COUPLE_SUFFIX.length) : id);

export const MODEL = Object.fromEntries([...MODELS, ...COUPLED].map((m) => [m.id, m]));

/** Total consist length in tiles. */
export function consistLength(m) {
  return m.sections.reduce((a, s) => a + s.len, 0) + m.gap * (m.sections.length - 1);
}

/** Vehicles from this city (or from all of Sweden) count as local in the shop. */
export const isLocal = (m, cityName) => m.city === cityName || m.city === "Sweden";

export const KIND_LABEL = { tram: "Trams", metro: "Metro", train: "Trains", bus: "Buses", ferry: "Ferries" };

/** Resolve a colour that may be a key into the model's colours. */
export const colorOf = (m, c) => (c && c.startsWith("#") ? c : m.colors[c] ?? m.colors.stripe);

/**
 * Side profile of a cab nose: points (u, y) running from the bottom front round to the
 * top of the body. u = 0 is the end of the body, u grows outwards; y is height above the rail.
 */
export function noseProfile(shape) {
  const { floor: f, height: h, noseLen: n, nose } = shape;
  const top = f + h;
  const arc = (u0, y0, ru, ry, a0, a1, steps = 8) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / steps;
      return [u0 + ru * Math.cos(a), y0 + ry * Math.sin(a)];
    });
  switch (nose) {
    case "vintage":
      return [[0, f - 0.02], [n, f - 0.02], [n, top - 0.03], [n * 0.6, top - 0.005], [0, top]];
    case "flat":
      return [[0, f], [n, f], [n, top - 0.02], [n * 0.5, top], [0, top]];
    case "slope":
      return [[0, f], [n, f], [n, f + h * 0.42], [n * 0.15, top], [0, top]];
    case "pointed":
      return [[0, f], [n * 0.9, f + 0.01], [n, f + 0.05], [n * 0.85, f + h * 0.32], [n * 0.2, top - 0.01], [0, top]];
    case "bonnet":
      return [[0, f], [n, f], [n, f + h * 0.42], [n * 0.85, f + h * 0.5], [n * 0.2, f + h * 0.52], [0, top]];
    case "wedge":
      return [[0, f], [n * 0.96, f + 0.012], [n, f + 0.03], [n * 0.9, f + h * 0.24], [n * 0.36, top - 0.035], [n * 0.12, top - 0.006], [0, top]];
    case "loco":
      return [[0, f - 0.03], [n, f - 0.03], [n, f + h * 0.52], [n * 0.45, top - 0.015], [0, top]];
    case "pcc":
      return [...arc(0, f + h * 0.5, n, h * 0.5, -Math.PI / 2, Math.PI / 2, 12)];
    case "bullet":
      return [[0, f], ...arc(n * 0.25, f + h * 0.45, n * 0.75, h * 0.45, -Math.PI / 2, 0, 6), ...arc(0, f + h * 0.45, n, h * 0.55, 0, Math.PI / 2, 8).slice(1)];
    case "round":
    default:
      return [[0, f], [n * 0.8, f], [n, f + 0.04], ...arc(0, f + h * 0.5, n, h * 0.5, 0, Math.PI / 2, 8)];
  }
}

/** How far the nose sticks out at height y. */
export function noseReach(profile, y) {
  for (let i = 0; i + 1 < profile.length; i++) {
    const [u0, y0] = profile[i], [u1, y1] = profile[i + 1];
    if ((y - y0) * (y - y1) <= 0 && y0 !== y1) return u0 + ((u1 - u0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}
