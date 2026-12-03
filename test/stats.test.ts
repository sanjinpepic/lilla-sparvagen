import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { handle } from "../stats/handler.js";
import { d1 } from "../stats/sqlite.js";

const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
function setup() {
  const db = d1(new Database(":memory:"));
  let now = T0;
  const env = (o = {}) => ({ token: "secret", origins: "https://game.example", now, ...o });
  const send = (e: any, origin = "https://game.example") =>
    handle(new Request("http://x/api/stats/event", { method: "POST", headers: { origin, "content-type": "text/plain" }, body: JSON.stringify(e) }), db, env());
  const summary = async (auth = "Bearer secret") => {
    const r = await handle(new Request("http://x/api/stats/summary", { headers: { authorization: auth } }), db, env());
    return { status: r.status, body: await r.json() };
  };
  return { db, send, summary, tick: (sec: number) => (now += sec * 1000) };
}

test("play stats: sessions, how far careers get, milestones, and who's playing now", async () => {
  const s = setup();
  expect((await s.send({ s: "aaaaaaaaaaaa", t: "start", mode: "career", city: "stockholm", fresh: true, back: false, lang: "en", dev: "desktop" })).status).toBe(200);
  await s.send({ s: "bbbbbbbbbbbb", t: "start", mode: "free", city: "malmo", back: true, lang: "sv", dev: "phone" });
  s.tick(60);
  await s.send({ s: "aaaaaaaaaaaa", t: "beat", min: 1, era: 1, weeks: 0, riders: 500, lines: 1, tut: 3, ach: 0 });
  s.tick(60 * 20);
  await s.send({ s: "aaaaaaaaaaaa", t: "beat", min: 21, era: 2, weeks: 3, riders: 120000, lines: 4, tut: null, ach: 2 });
  await s.send({ s: "aaaaaaaaaaaa", t: "mile", k: "era", v: "2" });
  await s.send({ s: "cccccccccccc", t: "mile", k: "goal", v: "first-line" });
  await s.send({ s: "cccccccccccc", t: "mile", k: "goal", v: "first-line" });

  const { status, body } = await s.summary();
  expect(status).toBe(200);
  expect(body.live).toBe(1); // b went quiet 21 minutes ago
  expect(body.period.sessions).toBe(2);
  expect(body.period.firstTime).toBe(1);
  expect(body.period.minutes).toBe(21);
  expect(body.eras).toEqual([{ k: 2, n: 1 }]);
  expect(body.weeks).toEqual([{ k: "2-3", n: 1 }]);
  expect(body.daily[0]).toMatchObject({ day: "2026-12-03", sessions: 2, newCities: 1 });
  expect(body.milestones).toContainEqual({ kind: "goal", key: "first-line", n: 2 });
  expect(body.modes.map((m: any) => m.k).sort()).toEqual(["career", "free"]);
});

test("play stats: the furthest era stays, and nothing but game facts is kept", async () => {
  const s = setup();
  await s.send({ s: "aaaaaaaaaaaa", t: "beat", min: 5, era: 3 });
  await s.send({ s: "aaaaaaaaaaaa", t: "beat", min: 6, era: 1, email: "x@y.z", ip: "1.2.3.4" });
  const row: any = await s.db.prepare("SELECT * FROM sessions").first();
  expect(row.era).toBe(3);
  expect(row.minutes).toBe(6);
  expect(Object.keys(row)).not.toContain("ip");
  expect(JSON.stringify(row)).not.toContain("x@y.z");
});

test("play stats: bad input, other sites and a wrong token are turned away", async () => {
  const s = setup();
  expect((await s.send({ s: "short", t: "start" })).status).toBe(400);
  expect((await s.send({ s: "aaaaaaaaaaaa", t: "mile", k: "hack", v: "x" })).status).toBe(400);
  expect((await s.send({ s: "aaaaaaaaaaaa", t: "mile", k: "goal", v: "<script>" })).status).toBe(400);
  expect((await s.send({ s: "aaaaaaaaaaaa", t: "start", city: "x".repeat(3000) })).status).toBe(413);
  expect((await s.send({ s: "aaaaaaaaaaaa", t: "start" }, "https://evil.example")).status).toBe(403);
  expect((await s.summary("Bearer nope")).status).toBe(401);
  expect((await s.summary("")).status).toBe(401);
});

test("play stats: sessions go after 13 months", async () => {
  const s = setup();
  await s.send({ s: "aaaaaaaaaaaa", t: "start", mode: "career" });
  s.tick(400 * 86400);
  await s.send({ s: "bbbbbbbbbbbb", t: "start", mode: "career" });
  await s.summary();
  const n: any = await s.db.prepare("SELECT COUNT(*) AS n FROM sessions").first();
  expect(n.n).toBe(1);
});
