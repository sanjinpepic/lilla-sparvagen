// The play-stats server on Cloudflare: a Worker with a D1 database (see stats/README.md).
import { handle } from "./handler.js";

export default {
  fetch: (req, env) => handle(req, env.DB, { token: env.ADMIN_TOKEN, origins: env.ORIGINS }),
};
