// Lilla Spårvägen play stats: a tiny anonymous counter, shared by the Cloudflare Worker (stats/worker.js,
// with D1) and the local Bun server (src/server.ts, with bun:sqlite).
//
// What it keeps, and why that is GDPR-friendly:
// - no cookies, no IP addresses, no user agents, no IDs stored on the player's device;
// - a "session" is one browser tab: a random ID made in memory when the game loads and forgotten when the
//   tab closes, so two visits by the same person can't be linked;
// - only game facts: mode, city, era, weeks played, riders, lines, minutes played, language, phone/desktop;
// - milestones (goals, eras, challenges, tutorial) are plain daily counters, not tied to any session;
// - sessions are deleted after 13 months, counters after 25 (the CNIL audience-measurement limits).
//
// Routes: POST /event (from the game), GET /summary (the admin page; Authorization: Bearer <ADMIN_TOKEN>).

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, day TEXT NOT NULL, started INTEGER NOT NULL, last INTEGER NOT NULL,
    minutes INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0,
    mode TEXT, city TEXT, fresh INTEGER, back INTEGER, lang TEXT, dev TEXT,
    era INTEGER, weeks INTEGER, riders INTEGER, lines INTEGER, tut INTEGER, ach INTEGER)`,
  `CREATE INDEX IF NOT EXISTS sessions_last ON sessions(last)`,
  `CREATE TABLE IF NOT EXISTS counters (
    day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, kind, key))`,
];

const DAY = 86400;
const KEEP_SESSIONS = 395 * DAY; // 13 months
const KEEP_COUNTERS = 760 * DAY; // 25 months
const LIVE = 180; // a tab that checked in within 3 minutes is playing now

const MODES = new Set(["career", "free", "creative", "challenge", "week"]);
const DEVICES = new Set(["phone", "tablet", "desktop"]);
const KINDS = new Set(["goal", "era", "challenge", "tutorial", "achievement"]);

const word = (v) => (typeof v === "string" && /^[a-z0-9_.:-]{1,40}$/i.test(v) ? v : null);
const int = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null);
const dayOf = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);

let ready = null;
async function init(db) {
  // once per database (a Worker isolate or the Bun process)
  if (!ready || ready.db !== db) ready = { db, p: (async () => { for (const s of SCHEMA) await db.prepare(s).run(); })() };
  return ready.p;
}

function cors(req, env) {
  const origin = req.headers.get("origin");
  const allowed = (env.origins ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = !origin || !allowed.length || allowed.includes(origin);
  return {
    ok,
    headers: ok && origin
      ? { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "86400", vary: "origin" }
      : {},
  };
}

const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

/** One request. `db` speaks D1 (prepare/bind/run/all/first); `env` = { token, origins, now? }. */
export async function handle(req, db, env = {}) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/stats/, "").replace(/\/+$/, "") || "/";
  const c = cors(req, env);
  if (req.method === "OPTIONS") return new Response(null, { status: c.ok ? 204 : 403, headers: c.headers });
  if (!c.ok) return json({ error: "origin" }, 403, {});
  const now = Math.floor((env.now ?? Date.now()) / 1000);
  await init(db);

  if (path === "/event" && req.method === "POST") {
    const text = await req.text();
    if (text.length > 2000) return json({ error: "too big" }, 413, c.headers);
    let e;
    try { e = JSON.parse(text); } catch { return json({ error: "json" }, 400, c.headers); }
    const ok = await record(db, e, now);
    return json({ ok }, ok ? 200 : 400, c.headers);
  }

  if (path === "/summary" && req.method === "GET") {
    const auth = req.headers.get("authorization") ?? "";
    if (!env.token || !same(auth, `Bearer ${env.token}`)) return json({ error: "token" }, 401, c.headers);
    await db.prepare("DELETE FROM sessions WHERE last < ?").bind(now - KEEP_SESSIONS).run();
    await db.prepare("DELETE FROM counters WHERE day < ?").bind(dayOf(now - KEEP_COUNTERS)).run();
    return json(await summary(db, now, int(Number(url.searchParams.get("days")), 365) || 30), 200, c.headers);
  }
  return json({ error: "not found" }, 404, c.headers);
}

function same(a, b) {
  // compare the whole string, so the time taken doesn't hint at the token
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

async function record(db, e, now) {
  const sid = typeof e?.s === "string" && /^[a-z0-9]{12,32}$/.test(e.s) ? e.s : null;
  if (!sid) return false;
  const day = dayOf(now);
  if (e.t === "start") {
    const mode = MODES.has(e.mode) ? e.mode : null;
    const dev = DEVICES.has(e.dev) ? e.dev : null;
    const lang = e.lang === "sv" ? "sv" : "en";
    await db.prepare(
      `INSERT INTO sessions (id, day, started, last, games, mode, city, fresh, back, lang, dev) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET last = excluded.last, games = games + 1, mode = excluded.mode, city = excluded.city,
         fresh = MAX(COALESCE(fresh, 0), excluded.fresh), lang = excluded.lang`,
    ).bind(sid, day, now, now, mode, word(e.city), e.fresh ? 1 : 0, e.back ? 1 : 0, lang, dev).run();
    return true;
  }
  if (e.t === "beat") {
    // a minute of play: where the game is now (the furthest era is kept)
    const v = { min: int(e.min, 24 * 60) ?? 0, era: int(e.era, 9), weeks: int(e.weeks, 9999), riders: int(e.riders, 1e9), lines: int(e.lines, 999), tut: e.tut == null ? null : int(e.tut, 99), ach: int(e.ach, 999) };
    await db.prepare(
      `INSERT INTO sessions (id, day, started, last, minutes, era, weeks, riders, lines, tut, ach) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET last = excluded.last, minutes = MAX(minutes, excluded.minutes),
         era = CASE WHEN excluded.era IS NULL THEN era ELSE MAX(COALESCE(era, 0), excluded.era) END,
         weeks = COALESCE(excluded.weeks, weeks), riders = COALESCE(excluded.riders, riders), lines = COALESCE(excluded.lines, lines),
         tut = excluded.tut, ach = COALESCE(excluded.ach, ach)`,
    ).bind(sid, day, now, now, v.min, v.era, v.weeks, v.riders, v.lines, v.tut, v.ach).run();
    return true;
  }
  if (e.t === "mile") {
    // a milestone: a daily count only, not kept with the session
    const kind = KINDS.has(e.k) ? e.k : null, key = word(String(e.v ?? ""));
    if (!kind || !key) return false;
    await db.prepare(`INSERT INTO counters (day, kind, key, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, kind, key) DO UPDATE SET n = n + 1`).bind(day, kind, key).run();
    return true;
  }
  return false;
}

const rows = async (db, sql, ...a) => (await db.prepare(sql).bind(...a).all()).results ?? [];
const one = async (db, sql, ...a) => (await db.prepare(sql).bind(...a).first()) ?? {};

async function summary(db, now, days) {
  const since = now - days * DAY, from = dayOf(since);
  const where = "WHERE last >= ?";
  const total = (since) => one(db, `SELECT COUNT(*) AS sessions, COALESCE(SUM(minutes), 0) AS minutes, COALESCE(SUM(back = 0), 0) AS firstTime FROM sessions WHERE last >= ?`, since);
  const split = (col) => rows(db, `SELECT COALESCE(${col}, '?') AS k, COUNT(*) AS n FROM sessions ${where} GROUP BY 1 ORDER BY n DESC`, since);
  const lengths = await rows(db, `SELECT CASE WHEN minutes < 1 THEN '<1' WHEN minutes < 5 THEN '1-4' WHEN minutes < 15 THEN '5-14'
      WHEN minutes < 30 THEN '15-29' WHEN minutes < 60 THEN '30-59' ELSE '60+' END AS k, COUNT(*) AS n FROM sessions ${where} GROUP BY 1`, since);
  const medianMin = await one(db, `SELECT minutes AS m FROM sessions ${where} ORDER BY minutes LIMIT 1 OFFSET (SELECT COUNT(*) / 2 FROM sessions ${where})`, since, since);
  return {
    now, days,
    live: (await one(db, "SELECT COUNT(*) AS n FROM sessions WHERE last >= ?", now - LIVE)).n ?? 0,
    today: await total(now - (now % DAY)),
    week: await total(now - 7 * DAY),
    period: { ...(await total(since)), medianMinutes: medianMin.m ?? 0 },
    daily: await rows(db, `SELECT day, COUNT(*) AS sessions, SUM(minutes) AS minutes, SUM(back = 0) AS firstTime, SUM(fresh) AS newCities FROM sessions WHERE day >= ? GROUP BY day ORDER BY day`, from),
    modes: await split("mode"),
    cities: await split("city"),
    langs: await split("lang"),
    devices: await split("dev"),
    lengths,
    // how far careers get: the furthest era, the weeks played, the size of the network
    eras: await rows(db, `SELECT era AS k, COUNT(*) AS n FROM sessions ${where} AND mode = 'career' AND era IS NOT NULL GROUP BY era ORDER BY era`, since),
    weeks: await rows(db, `SELECT CASE WHEN weeks = 0 THEN '0' WHEN weeks = 1 THEN '1' WHEN weeks < 4 THEN '2-3' WHEN weeks < 8 THEN '4-7' WHEN weeks < 16 THEN '8-15' ELSE '16+' END AS k,
      COUNT(*) AS n FROM sessions ${where} AND mode = 'career' AND weeks IS NOT NULL GROUP BY 1`, since),
    riders: await rows(db, `SELECT CASE WHEN riders < 1000 THEN '<1k' WHEN riders < 10000 THEN '1k-10k' WHEN riders < 100000 THEN '10k-100k' WHEN riders < 350000 THEN '100k-350k'
      WHEN riders < 800000 THEN '350k-800k' ELSE '800k+' END AS k, COUNT(*) AS n FROM sessions ${where} AND mode = 'career' AND riders IS NOT NULL GROUP BY 1`, since),
    milestones: await rows(db, `SELECT kind, key, SUM(n) AS n FROM counters WHERE day >= ? GROUP BY kind, key ORDER BY kind, n DESC`, from),
  };
}
