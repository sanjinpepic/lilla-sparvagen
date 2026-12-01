// Long-run regression: the playtest bot plays a career in every city for a few weeks, and each
// city's last week is checked against a stored baseline (riders, lines, vehicles, money). Catches a
// change that quietly breaks the simulation, or swings the balance a long way.
// Run: bun test/regression.ts [weeks]          check against test/regression-baseline.json
//      bun test/regression.ts [weeks] update   store the results as the new baseline
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const WEEKS = Number(process.argv[2] ?? 4);
const UPDATE = process.argv.includes("update");
const CITIES = ["stockholm", "goteborg", "malmo"];
const BASELINE = new URL("./regression-baseline.json", import.meta.url);
const TOLERANCE = 0.35; // riders and vehicles may drift this far either way before it counts

type Result = { riders: number; lines: number; vehicles: number; money: number; grade: string };
function play(city: string): Promise<Result> {
  return new Promise((done, fail) => {
    const p = spawn("bun", [new URL("./playtest.ts", import.meta.url).pathname, String(WEEKS), city, "norain"], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => {
      const last = out.split("\n").filter((l) => l.startsWith("week ")).pop();
      if (code !== 0 || !last) return fail(new Error(`${city}: the bot stopped (exit ${code})\n${err.slice(-2000)}`));
      const num = (re: RegExp) => Number(last.match(re)?.[1] ?? NaN);
      done({ riders: num(/riders (\d+)/), lines: num(/lines (\d+)/), vehicles: num(/veh (\d+)/), money: num(/money (-?\d+)/), grade: last.match(/grade (\S+)/)?.[1] ?? "?" });
    });
  });
}

const t0 = Date.now();
const results = Object.fromEntries(await Promise.all(CITIES.map(async (c) => [c, await play(c)] as const)));
const problems: string[] = [];
for (const [c, r] of Object.entries(results)) {
  console.log(`${c.padEnd(10)} week ${WEEKS}: riders ${r.riders}, lines ${r.lines}, vehicles ${r.vehicles}, money ${r.money}, grade ${r.grade}`);
  if (!Number.isFinite(r.money) || !Number.isFinite(r.riders)) problems.push(`${c}: numbers went wrong`);
  if (r.lines < 1 || r.riders <= 0) problems.push(`${c}: nobody rides`);
}
const key = `${WEEKS}w`;
const all = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : {};
if (UPDATE) {
  all[key] = results;
  writeFileSync(BASELINE, JSON.stringify(all, null, 2) + "\n");
  console.log(`baseline for ${key} stored`);
} else if (all[key]) {
  for (const c of CITIES) {
    const a = all[key][c], b = results[c];
    if (!a) continue;
    for (const k of ["riders", "vehicles"] as const) {
      const lo = a[k] * (1 - TOLERANCE), hi = a[k] * (1 + TOLERANCE);
      if (b[k] < lo || b[k] > hi) problems.push(`${c}: ${k} ${b[k]}, baseline ${a[k]} (±${TOLERANCE * 100}%)`);
    }
    if (b.lines < a.lines - 3) problems.push(`${c}: only ${b.lines} lines, baseline ${a.lines}`);
  }
} else console.log(`no baseline for ${key} yet: run with "update" to store one`);
console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`);
if (problems.length) { console.error("REGRESSION:\n  " + problems.join("\n  ")); process.exit(1); }
console.log("all cities fine");
