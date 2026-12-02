// Tools for lines you already run: split one in two at a stop, join two that meet end to end, copy
// one as the start of another, and reroute a stretch by dragging it onto other track (the line then
// goes through the tile you dragged it to, on the way between those two stops).
// Part of the rules (no graphics); world.js re-exports all of it.
import { createLine, deleteLine, emit, lineById, recomputeLine, stationById, transferVehicle } from "./world.js";

const kindOf = (l) => (l.ferry ? "ferry" : l.bus ? "bus" : l.freight ? "freight" : l.intercity ? "intercity" : "rail");

/** Split line lineId at its k-th stop: it keeps the stops up to there, a new line takes the rest
 * (from that stop on), and half its vehicles go over to the new line. */
export function splitLine(st, lineId, k) {
  const l = lineById(st, lineId);
  if (!l) return { ok: false, reason: "That line is gone." };
  if (l.loop) return { ok: false, reason: "A loop has no ends to split at: make it end-to-end first." };
  if (l.intercity || l.freight) return { ok: false, reason: "That line can't be split." };
  if (k < 1 || k > l.stations.length - 2) return { ok: false, reason: "Split at a stop between the two ends." };
  const tail = l.stations.slice(k);
  const made = createLine(st, tail);
  if (!made.ok) return made;
  const keep = l.stations.slice(0, k + 1);
  l.stations = keep;
  if (l.via) for (const key of Object.keys(l.via)) { const [a, b] = key.split(">").map(Number); if (!(keep.includes(a) && keep.includes(b))) { (made.line.via ??= {})[key] = l.via[key]; delete l.via[key]; } }
  recomputeLine(st, l);
  recomputeLine(st, made.line);
  for (const v of st.vehicles) if (v.line === l.id && v.pos > l.length) v.pos = l.length;
  const vs = st.vehicles.filter((v) => v.line === l.id);
  for (const v of vs.slice(Math.ceil(vs.length / 2))) transferVehicle(st, v.id, made.line.id);
  emit(st, { type: "news", text: `Line ${l.number} splits at ${stationById(st, keep[keep.length - 1])?.name ?? "a stop"}: line ${made.line.number} runs on from there.` });
  return { ok: true, line: made.line };
}

/** Join two lines that meet at an end (the same stop, or the same station on another level):
 * the first runs on along the second, which closes; its vehicles join the first. */
export function joinLines(st, aId, bId) {
  const a = lineById(st, aId), b = lineById(st, bId);
  if (!a || !b || a === b) return { ok: false, reason: "Pick two different lines." };
  if (a.loop || b.loop) return { ok: false, reason: "Loops have no ends to join." };
  if (kindOf(a) !== kindOf(b) || a.intercity || a.freight) return { ok: false, reason: "Only two lines of the same kind can be joined." };
  const same = (x, y) => x === y || (stationById(st, x)?.group != null && stationById(st, x)?.group === stationById(st, y)?.group);
  const A = a.stations, B = b.stations;
  // the four ways two lines can meet end to end
  const ways = [[A, B], [A, [...B].reverse()], [[...A].reverse(), B], [B, A]];
  const way = ways.find(([p, q]) => same(p[p.length - 1], q[0]));
  if (!way) return { ok: false, reason: `Lines ${a.number} and ${b.number} don't meet at an end.` };
  const [p, q] = way;
  const before = { stations: a.stations, via: a.via };
  a.stations = [...p, ...q.slice(same(p[p.length - 1], q[0]) && p[p.length - 1] === q[0] ? 1 : 0)];
  a.via = { ...(a.via ?? {}), ...(b.via ?? {}) };
  recomputeLine(st, a);
  if (a.broken) { a.stations = before.stations; a.via = before.via; recomputeLine(st, a); return { ok: false, reason: "Those lines' track doesn't join up." }; }
  for (const v of st.vehicles.filter((v) => v.line === b.id)) { const r = transferVehicle(st, v.id, a.id); if (!r.ok) { /* can't run here: it's sold with the line */ } }
  const n = b.number;
  deleteLine(st, b.id);
  emit(st, { type: "news", text: `Lines ${a.number} and ${n} run as one now: line ${a.number}.` });
  return { ok: true, line: a };
}

/** A new line calling at the same stops (no vehicles yet): a start for a variant. */
export function copyLine(st, lineId) {
  const l = lineById(st, lineId);
  if (!l || l.intercity || l.freight) return { ok: false, reason: "That line can't be copied." };
  const made = createLine(st, l.stations, l.loop);
  if (!made.ok) return made;
  if (l.via) { made.line.via = { ...l.via }; recomputeLine(st, made.line); }
  return { ok: true, line: made.line };
}

/** Which two stops' stretch the route's tile k lies on: [from id, to id], or null at a stop. */
export function stretchAt(l, k) {
  if (!l?.path || k == null) return null;
  const seq = l.loop ? [...l.stations, l.stations[0]] : l.stations;
  for (let j = 1; j < l.stops.length; j++) if (k > l.stops[j - 1] && k < l.stops[j]) return [seq[j - 1], seq[j]];
  return null;
}
/** Reroute line lineId's stretch through route tile k so it goes through (x, y) instead (on the
 * same level as the track there). Undone if there's no way through, or if it would turn back on itself. */
export function rerouteLine(st, lineId, k, x, y, level = 0) {
  const l = lineById(st, lineId);
  if (!l?.path) return { ok: false, reason: "That line isn't running." };
  if (l.ferry) return { ok: false, reason: "Ferries find their own way across the water." };
  const pair = stretchAt(l, k);
  if (!pair) return { ok: false, reason: "Drag the line between two of its stops, not at a stop." };
  const key = `${pair[0]}>${pair[1]}`;
  const before = l.via?.[key];
  l.via = { ...(l.via ?? {}), [key]: level ? [x, y, level] : [x, y] };
  recomputeLine(st, l);
  // no way through there, or the way would double back on itself: as it was
  const backs = l.path && l.path.some((p, j) => j > 1 && p[0] === l.path[j - 2][0] && p[1] === l.path[j - 2][1] && (p[2] ?? 0) === (l.path[j - 2][2] ?? 0));
  const through = l.path?.some((p) => p[0] === x && p[1] === y); // (with no way there it falls back to the shortest)
  if (l.broken || backs || !through) {
    if (before) l.via[key] = before; else delete l.via[key];
    if (!Object.keys(l.via).length) delete l.via;
    recomputeLine(st, l);
    return { ok: false, reason: backs ? "That way the line would have to turn back on itself." : "No track takes the line through there." };
  }
  for (const v of st.vehicles) if (v.line === l.id && v.pos > l.length) v.pos = l.length;
  return { ok: true };
}
/** Back to the shortest way everywhere. */
export function clearReroutes(st, lineId) {
  const l = lineById(st, lineId);
  if (!Object.keys(l?.via ?? {}).length) return { ok: false, reason: "It takes the shortest way already." };
  delete l.via;
  recomputeLine(st, l);
  for (const v of st.vehicles) if (v.line === l.id && v.pos > l.length) v.pos = l.length;
  return { ok: true };
}
/** The lines line l could be joined with (same kind, meeting it at an end). */
export function joinCandidates(st, l) {
  if (!l || l.loop || l.intercity || l.freight) return [];
  const same = (x, y) => x === y || (stationById(st, x)?.group != null && stationById(st, x)?.group === stationById(st, y)?.group);
  const ends = (q) => [q.stations[0], q.stations[q.stations.length - 1]];
  return st.lines.filter((q) => q !== l && !q.loop && kindOf(q) === kindOf(l) && ends(l).some((a) => ends(q).some((b) => same(a, b))));
}
