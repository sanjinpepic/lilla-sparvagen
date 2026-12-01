// cities on file: save one to share or back up, load it anywhere
import * as G from "./world.js";
import { play } from "./audio.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createCityFiles(ctx) {
// ---------------------------------------------------------------- cities on file: save one to share or back up, load it anywhere
function exportCity() {
  if (!ctx.st || ctx.st.backdrop) return;
  const blob = new Blob([G.serialize(ctx.st)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `lilla-sparvagen-${G.CITY.id}-${ctx.st.mode ?? "career"}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  ctx.flashHint("Your city is saved to a file. Load it from the main menu, on any computer.");
}
function importCity() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", async () => {
    const f = input.files?.[0];
    if (!f) return ctx.homeCard();
    let state;
    try { state = G.deserialize(await f.text()); } catch {
      play("error");
      return ctx.showCard(`<h2>Couldn't load that file</h2><p>It isn't a Lilla Spårvägen city, or it was saved by an older version of the game.</p>`, [{ label: "OK", cls: "dark", do: () => ctx.homeCard() }], () => ctx.homeCard());
    }
    adoptCity(state, f.name);
  });
  input.click();
}
/** Start a city that came from a file or a link, asking before it replaces one of your saves. */
function adoptCity(state, from) {
  state.mode ??= "career";
  const go = () => { ctx.startGame(state, false); ctx.save(); play("goal"); ctx.flashHint(`Loaded ${G.CITY.name} from ${from}.`); };
  if (state.mode === "free") {
    // free build has three slots too: an empty one if there is one
    const emptyFree = [1, 2, 3].find((n) => !ctx.peekSlot(n, "free"));
    if (emptyFree) { ctx.setFreeSlot(emptyFree); return go(); }
  }
  if (state.mode !== "career") {
    let had = false;
    try { had = !!localStorage.getItem(ctx.keyFor(state.mode)); } catch {}
    if (!had) return go();
    return ctx.showCard(`<h2>Replace your ${ctx.esc(MODE_NAMES[state.mode] ?? state.mode)} city?</h2><p>You already have a city in this mode. Opening this one replaces it.</p>`, [
      { label: "Keep my city", cls: "dark", do: () => ctx.homeCard() },
      { label: "Replace it", cls: "danger", do: go },
    ], () => ctx.homeCard());
  }
  // a career goes into an empty slot, or asks before replacing the current one
  const empty = [1, 2, 3].find((n) => !ctx.peekSlot(n));
  if (empty) { ctx.setSlot(empty); return go(); }
  ctx.showCard(`<h2>Replace slot ${ctx.slot}?</h2><p>All three career slots are in use. Loading this city replaces the one in slot ${ctx.slot}.</p>`, [
    { label: "Keep my city", cls: "dark", do: () => ctx.homeCard() },
    { label: `Replace slot ${ctx.slot}`, cls: "danger", do: go },
  ], () => ctx.homeCard());
}
const MODE_NAMES = { career: "career", challenge: "challenge", week: "City of the day", free: "Free build", sandbox: "sandbox" };

// ---------------------------------------------------------------- share a city as a link
// The whole city, squeezed into the link after the #: nothing is uploaded anywhere. Waiting crowds
// and riders on board are left out (they're only a moment), which keeps links short.
const toB64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const fromB64 = (code) => { const s = atob(code.replace(/-/g, "+").replace(/_/g, "/")); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function packCity() {
  const o = JSON.parse(G.serialize(ctx.st));
  for (const s of o.stations) s.waiting = [];
  for (const v of o.vehicles) v.load = [];
  o.chronicle = (o.chronicle ?? []).slice(-60);
  const cs = new CompressionStream("deflate-raw");
  const w = cs.writable.getWriter();
  w.write(new TextEncoder().encode(JSON.stringify(o)));
  w.close();
  return toB64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
}
async function unpackCity(code) {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(fromB64(code));
  w.close();
  return G.deserialize(await new Response(ds.readable).text());
}
async function shareCity() {
  if (!ctx.st || ctx.st.backdrop) return;
  if (!("CompressionStream" in window)) return ctx.flashHint("This browser can't make share links. Use Save to a file instead.");
  let url;
  try { url = `${location.origin}${location.pathname}#city=${await packCity()}`; } catch { return ctx.flashHint("Couldn't make a link this time. Use Save to a file instead."); }
  let copied = false;
  try { await navigator.clipboard.writeText(url); copied = true; } catch {}
  const kb = Math.round(url.length / 1024);
  ctx.showCard(`<h2>Share your city</h2><p>${copied ? "The link is copied. " : ""}Anyone who opens it gets a copy of ${ctx.esc(G.CITY.name)} as it is now, to look around or keep playing. Nothing is uploaded: the whole city is in the link.</p>
    <input class="shareLink" type="text" readonly value="${ctx.esc(url)}" aria-label="Share link">
    <p class="muted">${kb} KB${kb > 60 ? ". That's long for some chat apps: if it gets cut off, use Save to a file instead." : "."}</p>`, [
    { label: copied ? "Copy again" : "Copy link", cls: "dark", keep: true, do: async () => { try { await navigator.clipboard.writeText(url); ctx.flashHint("Link copied."); } catch { document.querySelector(".shareLink")?.select(); ctx.flashHint("Press Ctrl+C to copy."); } } },
    { label: "Done", cls: "ghost", do: () => {} },
  ], () => {});
  setTimeout(() => { const el = document.querySelector(".shareLink"); el?.addEventListener("focus", () => el.select()); }, 0);
}
/** Opened with a #city= link: offer to open the shared city. */
async function openSharedLink() {
  const m = location.hash.match(/^#city=([A-Za-z0-9_-]+)$/);
  if (!m) return false;
  window.history.replaceState(null, "", location.pathname + location.search); // a reload shouldn't ask again
  let state;
  try { state = await unpackCity(m[1]); } catch {
    ctx.showCard(`<h2>Couldn't open that link</h2><p>It may have been cut off on the way, or made by an older version of the game.</p>`, [{ label: "OK", cls: "dark", do: () => ctx.homeCard() }], () => ctx.homeCard());
    return true;
  }
  const lines = state.lines?.length ?? 0, riders = state.delivered ?? 0;
  const where = { stockholm: "Stockholm", goteborg: "Göteborg", malmo: "Malmö" }[state.city] ?? "a city";
  ctx.showCard(`<h2>A city for you</h2><p>Someone shared their ${ctx.esc(where)}: ${lines} line${lines === 1 ? "" : "s"} and ${riders.toLocaleString("sv-SE")} riders so far.</p>`, [
    { label: "Open it", cls: "dark", do: () => adoptCity(state, "a shared link") },
    { label: "Not now", cls: "ghost", do: () => ctx.homeCard() },
  ], () => ctx.homeCard());
  return true;
}

  return {
    exportCity,
    importCity,
    shareCity,
    openSharedLink,
  };
}
