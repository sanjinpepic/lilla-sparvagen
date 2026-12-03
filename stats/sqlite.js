// bun:sqlite dressed as Cloudflare D1, so stats/handler.js runs the same locally (src/server.ts, tests).
export function d1(db) {
  return {
    prepare: (sql) => {
      const q = db.prepare(sql);
      const bound = (a) => ({ run: async () => q.run(...a), all: async () => ({ results: q.all(...a) }), first: async () => q.get(...a) ?? null });
      return { ...bound([]), bind: (...a) => bound(a) };
    },
  };
}
