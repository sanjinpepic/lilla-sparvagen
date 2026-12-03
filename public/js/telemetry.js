// Anonymous play stats (see stats/handler.js for what the server keeps).
// No cookies and nothing stored on the device: the session ID lives in this tab's memory only, so two
// visits can't be linked. Off when the player turns it off in Settings, or the browser asks not to be
// tracked (Global Privacy Control, Do Not Track), or a test robot is playing.

const meta = typeof document !== "undefined" ? document.querySelector('meta[name="lilla-stats"]')?.content?.trim() : "";
const local = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const BASE = local ? "/api/stats" : meta || "";
const BEAT = 60; // seconds of play between check-ins

function sessionId() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join("");
}
function device() {
  const touch = matchMedia?.("(pointer: coarse)").matches;
  const short = Math.min(screen.width, screen.height);
  return touch && short < 600 ? "phone" : touch && short < 1100 ? "tablet" : "desktop";
}

/** ctx: { allowed() (the player's setting), lang(), ach() (achievements unlocked) } */
export function createTelemetry(ctx) {
  const sid = sessionId();
  const back = (() => { try { return Object.keys(localStorage).some((k) => k.startsWith("lilla.save") || k === "lilla.settings"); } catch { return false; } })();
  const refused = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  const blocked = !BASE || navigator.webdriver || refused;
  let played = 0, sentAt = 0, lastTut = null, started = false, lastTick = 0;

  const on = () => !blocked && ctx.allowed();
  function send(e) {
    if (!on()) return;
    const body = JSON.stringify({ s: sid, ...e });
    try {
      // text/plain: no preflight, and sendBeacon still delivers when the tab is closing
      if (!navigator.sendBeacon?.(`${BASE}/event`, new Blob([body], { type: "text/plain" }))) fetch(`${BASE}/event`, { method: "POST", body, keepalive: true }).catch(() => {});
    } catch {}
  }
  const modeOf = (st) => (st.mode === "free" && st.creative ? "creative" : st.mode ?? "career");
  function beat(st) {
    sentAt = played;
    const career = st.mode === "career";
    send({
      t: "beat", min: Math.floor(played / 60),
      era: career ? st.era ?? 1 : null, weeks: career ? st.weeks?.length ?? 0 : null,
      riders: career ? st.delivered ?? 0 : null, lines: st.lines?.length ?? 0,
      tut: st.tutorial ?? null, ach: ctx.ach(),
    });
  }

  return {
    /** A city was opened (a new one, or a saved one). */
    start(st, fresh) {
      if (!st || st.backdrop) return;
      started = true;
      lastTut = st.tutorial ?? null;
      send({ t: "start", mode: modeOf(st), city: st.city ?? "stockholm", fresh: !!fresh, back, lang: ctx.lang(), dev: device() });
    },
    /** Every frame: count the time actually played (tab visible, no menu up), and check in each minute of it. */
    tick(st, playing) {
      if (!started || !st || st.backdrop) return;
      // wall-clock time (frames on a slow computer are capped, so they'd undercount)
      const t = performance.now() / 1000, dt = lastTick ? Math.min(t - lastTick, 2) : 0;
      lastTick = t;
      if (playing && !document.hidden) played += dt;
      if (played - sentAt >= BEAT) beat(st);
      // how far into the tutorial people get (done and skipped are counted where they happen)
      const tut = st.tutorial ?? null;
      if (tut !== lastTut) {
        if (tut != null) this.mile("tutorial", `step-${tut}`);
        lastTut = tut;
      }
    },
    /** Game events before they're shown: eras and goals reached. */
    watch(events) {
      for (const ev of events) {
        if (ev.type === "era") this.mile("era", String(ev.era?.n ?? ""));
        else if (ev.type === "goal" && ev.id) this.mile("goal", String(ev.id));
      }
    },
    mile(k, v) { send({ t: "mile", k, v }); },
    /** Played time is sent when the tab hides, so short visits count too. */
    flush(st) { if (started && st && !st.backdrop && played - sentAt >= 5) beat(st); },
    get on() { return on(); },
    /** The browser asks not to be tracked. */
    get refused() { return refused; },
  };
}
