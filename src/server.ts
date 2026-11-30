// Lilla Spårvägen: static server. `bun start`, then open http://localhost:3458
import { join, normalize, sep } from "node:path";

const PUBLIC = join(import.meta.dir, "..", "public");
const PORT = Number(process.env.PORT ?? 3458);

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === "/") p = "/index.html";
    const file = normalize(join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + sep)) return new Response("Not found", { status: 404 });
    const f = Bun.file(file);
    if (!(await f.exists())) return new Response("Not found", { status: 404 });
    return new Response(f, { headers: { "cache-control": "no-store" } });
  },
});
console.log(`Lilla Spårvägen running at http://localhost:${server.port}`);
