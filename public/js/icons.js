// Lilla Spårvägen: one hand-drawn icon set for the whole interface (24×24, round strokes,
// drawn in currentColor so every icon takes the colour of its button).
const P = {
  look: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11.5v-7a1.5 1.5 0 0 1 3 0v7"/><path d="M14 11.5V6a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.7-2.3L3.6 15a1.5 1.5 0 0 1 2.3-1.9L8 15.3"/>',
  track: '<path d="M7 3 5 21M17 3l2 18"/><path d="M5.6 7h12.8M5.2 12h13.6M4.7 17h14.6"/>',
  tunnel: '<path d="M3 20V12a9 9 0 0 1 18 0v8"/><path d="M7 20v-7a5 5 0 0 1 10 0v7"/><path d="M3 20h18"/>',
  station: '<circle cx="12" cy="8" r="5"/><path d="M10 6h4M12 6v5"/><path d="M12 13v8M8 21h8"/>',
  line: '<circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="6" r="2.2"/><circle cx="12" cy="12" r="2.2"/><path d="M6.6 16.4 10.4 13.6M13.6 10.4l3.8-2.8"/>',
  depot: '<path d="M3 21V10l9-6 9 6v11"/><path d="M7 21v-7h10v7"/><path d="M7 17.5h10"/>',
  bulldoze: '<path d="M3 17h11V9H8l-3 4H3z"/><path d="M14 13h3l2-3h2"/><path d="M19 10v8"/><circle cx="6" cy="19" r="1.6"/><circle cx="11" cy="19" r="1.6"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  fast: '<path d="M4 6v12l8-6zM12 6v12l8-6z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  alert: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.6M12 17v.1"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.5-.9-1.5-1.4-2.6-1.4-1.6 0-2.7.9-2.7 2.1 0 2.9 5.6 1.5 5.6 4.3 0 1.2-1.1 2.1-2.8 2.1-1.2 0-2.3-.5-2.8-1.5M12 6.3v1.5M12 16.3v1.5"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.2 14a4.3 4.3 0 0 0 7.6 0M9 9.5v.1M15 9.5v.1"/>',
  meh: '<circle cx="12" cy="12" r="9"/><path d="M8.5 15h7M9 9.5v.1M15 9.5v.1"/>',
  frown: '<circle cx="12" cy="12" r="9"/><path d="M8.2 16.2a4.3 4.3 0 0 1 7.6 0M9 9.5v.1M15 9.5v.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  cart: '<path d="M3 4h2.5l2.2 11h10.6l2-8H6.5"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L3.5 17.5a2.1 2.1 0 0 0 3 3l5.3-5.3a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2.9-.7-.7-2.9z"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronUp: '<path d="m6 15 6-6 6 6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  route: '<path d="M6 19V8a3 3 0 0 1 6 0v8a3 3 0 0 0 6 0V5"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>',
  city: '<path d="M3 21V9l5-3v15M8 21V4l6 3v14M14 21V11l7 2v8"/><path d="M3 21h18"/>',
  speaker: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/>',
  wave1: '<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/>',
  wave2: '<path d="M18 7a7 7 0 0 1 0 10"/>',
  mute: '<path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  tram: '<rect x="5" y="5" width="14" height="12" rx="3"/><path d="M5 11h14M9 20l1-3M15 20l-1-3M12 5V2.5M9.5 2.5h5"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  ticket: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  briefcase: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3.5 12.5h17"/>',
  ferris: '<circle cx="12" cy="10" r="6.5"/><circle cx="12" cy="10" r="1.2"/><path d="M12 3.5v13M5.5 10h13M7.4 5.4l9.2 9.2M16.6 5.4l-9.2 9.2M9 21l3-4.5 3 4.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bank: '<path d="M3 9.5 12 4l9 5.5z"/><path d="M5 9.5v8M9.7 9.5v8M14.3 9.5v8M19 9.5v8M3 20h18"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  bus: '<rect x="4" y="4" width="16" height="13" rx="3"/><path d="M4 11h16M8 4v7M16 4v7"/><circle cx="8" cy="19.5" r="1.6"/><circle cx="16" cy="19.5" r="1.6"/>',
  road: '<path d="M8 3 4 21M16 3l4 18"/><path d="M12 4v3M12 10.5v3M12 17v3"/>',
  lane: '<path d="M5 3v18M19 3v18M12 3v18"/><rect x="6.5" y="8" width="4" height="8" rx="1.2"/><circle cx="16" cy="12" r="1.6"/>',
  newspaper: '<path d="M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 12.5h7M7 16h4"/>',
  boat: '<path d="M3 15h18l-2.5 4.5h-13z"/><path d="M6 15V10h9l2 5"/><path d="M9 10V6h3v4"/><path d="M3 21c1.5 0 2-1 3.5-1s2 1 3.5 1 2-1 3.5-1 2 1 3.5 1 2-1 3-1"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9 8 6H6M14 6h2l-1 3"/>',
  tree: '<path d="M12 3 6 11h3l-4 6h14l-4-6h3z"/><path d="M12 17v4"/>',
  light: '<rect x="8" y="2" width="8" height="15" rx="2"/><circle cx="12" cy="6" r="1.4"/><circle cx="12" cy="9.5" r="1.4"/><circle cx="12" cy="13" r="1.4"/><path d="M12 17v5"/>',
  roundabout: '<circle cx="12" cy="12" r="4"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/><path d="M15.5 8.5l1.5-1"/>',
  sign: '<path d="M12 2 21 11 12 20 3 11z"/><path d="M12 20v2"/><path d="M12 8v4M12 15v.1"/>',
  car: '<path d="M4 16v-3.5l2-4.5h12l2 4.5V16"/><path d="M3 16h18"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/><path d="M6.5 12.5h11"/>',
  walk: '<circle cx="13" cy="4.5" r="2"/><path d="M11.5 21l2-6-2.5-3 1-5 3 3h3"/><path d="M11 7 8 10v3"/><path d="M13.5 15l2.5 6"/>',
  save: '<path d="M12 4v10"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4.5 15.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3.5"/>',
  rain: '<path d="M7 15a4.5 4.5 0 0 1-.4-9 5.5 5.5 0 0 1 10.6 1.5A3.75 3.75 0 0 1 17 15z"/><path d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M9.5 17h5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M10 5l2 2 2-2M10 19l2-2 2 2"/>',
};

/** An inline SVG icon. Decorative by default (hidden from screen readers: the button names itself). */
export function icon(name, size = 20, extra = "") {
  const body = P[name];
  if (!body) return "";
  return `<svg class="ic ic-${name}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${extra}>${body}</svg>`;
}
/** Fill every element marked data-icon="name" (optionally data-icon-size). */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) {
    if (el.dataset.iconDone) continue;
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon, Number(el.dataset.iconSize) || 20));
    el.dataset.iconDone = "1";
  }
}
export const ICONS = Object.keys(P);

// Older parts of the game (and old saves) name pictures by emoji. Draw them from the icon set
// instead, so everything looks of a piece on every computer.
const EMOJI = {
  "🚋": "tram", "🚆": "tram", "🚄": "tram", "🚇": "tunnel", "🚌": "bus", "⛴": "boat", "🚢": "boat", "✈": "route", "🛫": "route",
  "🏆": "trophy", "🏅": "trophy", "👑": "trophy", "⭐": "star", "🌟": "star", "🎉": "star", "🎓": "star", "🅰": "star", "👗": "star",
  "👍": "check", "✅": "check", "🗳": "check", "📋": "newspaper", "📚": "newspaper", "📰": "newspaper",
  "😬": "frown", "😕": "frown", "😠": "frown", "🙂": "smile", "😀": "smile", "💙": "heart",
  "💥": "alert", "⚠": "alert", "⛽": "alert", "🏁": "flag", "⚽": "flag", "🏒": "flag", "🎪": "flag", "🏳": "flag",
  "🔁": "route", "🏙": "city", "🌆": "city", "🗓": "calendar", "📅": "calendar", "🌧": "rain", "❄": "snow",
  "🚦": "sign", "🌳": "tree", "🌼": "tree", "🎄": "tree", "🚶": "walk", "🏃": "walk", "🚲": "bike", "🧳": "briefcase", "💻": "briefcase",
  "🏛": "station", "🚉": "station", "🎤": "speaker", "🎸": "speaker", "🏮": "light", "🦉": "moon", "⚡": "bolt", "🎯": "target", "🔧": "wrench", "🌅": "clock", "⏱": "clock", "🚧": "alert", "🗺": "map", "🏭": "depot", "🌉": "route", "🏝": "boat", "🚗": "car",
};
/** An icon from a name ("tram") or one of the game's old emoji; a bell if it's neither. */
export function pic(glyph, size = 20) {
  if (P[glyph]) return icon(glyph, size);
  const key = String(glyph ?? "").replace(/[\uFE0F\u200D].*$/u, "").replace(/\uFE0F/g, "");
  return icon(EMOJI[key] ?? "bell", size);
}
