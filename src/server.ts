// Lilla Spårvägen: static server. `bun start`, then open http://localhost:3458
import { join, normalize, sep } from "node:path";
import { Database } from "bun:sqlite";
import { handle } from "../stats/handler.js";
import { d1 } from "../stats/sqlite.js";

const PUBLIC = join(import.meta.dir, "..", "public");
const PORT = Number(process.env.PORT ?? 3458);

// Play stats, the same as the Cloudflare Worker but kept in a local SQLite file: only when STATS_DB is set
// (`STATS_DB=stats.db ADMIN_TOKEN=dev bun start`, then open /admin.html). See stats/README.md.
const statsDb = process.env.STATS_DB ? d1(new Database(process.env.STATS_DB)) : null;

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p.startsWith("/api/stats/")) return statsDb ? handle(req, statsDb, { token: process.env.ADMIN_TOKEN }) : new Response("Stats are off", { status: 404 });
    if (p === "/") p = "/index.html";
    const file = normalize(join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + sep)) return new Response("Not found", { status: 404 });
    const f = Bun.file(file);
    if (!(await f.exists())) return new Response("Not found", { status: 404 });
    return new Response(f, { headers: { "cache-control": "no-store" } });
  },
});
console.log(`Lilla Spårvägen running at http://localhost:${server.port}`);
