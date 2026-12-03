# Play stats

Anonymous numbers on who plays and how far they get, plus an admin page to read them.

- **The game** (`public/js/telemetry.js`) sends a few small messages:
  - when a city opens: mode, city, new or saved city, whether this browser has played before, language, phone/tablet/desktop;
  - each minute of play: minutes played, era, weeks, riders, lines, tutorial step, achievements unlocked;
  - milestones (goals, eras, challenges, tutorial steps): kept only as daily counters, not tied to a session.
- **The server** (`stats/handler.js`) keeps them in SQLite: a Cloudflare Worker with D1 (`stats/worker.js`) online, or a local file with `bun start`.
- **The admin page** is `public/admin.html` (on the site: `/admin.html`). Sign in with the admin token.

## Privacy (GDPR / ePrivacy)

- No cookies, no IP addresses, no user agents, no fingerprinting, and nothing written to the player's device.
- A "session" is one browser tab: a random ID made in memory and gone when the tab closes, so visits can't be linked to each other or to a person.
- Only game facts are kept. The server accepts nothing else: unknown fields are dropped, and text is limited to short ids.
- Sessions are deleted after 13 months and counters after 25 months, the CNIL limits for exempt audience measurement.
- Players can turn stats off in Settings → Game → Anonymous play stats. Browsers that send Global Privacy Control or Do Not Track send nothing.
- Create the D1 database in the EU jurisdiction (below), so the data stays in the EU.

## Running it locally

```sh
STATS_DB=stats.db ADMIN_TOKEN=dev bun start
# play at http://localhost:3458, read at http://localhost:3458/admin.html (token: dev)
```

Robots (`navigator.webdriver`) send nothing, so the browser tests never add rows.

## Putting it online (Cloudflare, free plan)

The Pages workflow does it on each push to main, once these three repository secrets exist
(GitHub: Settings → Secrets and variables → Actions → New repository secret):

| Secret | What |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → "Edit Cloudflare Workers" template, plus Account → D1 → Edit |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID (right-hand side) |
| `STATS_ADMIN_TOKEN` | A long random password: what you type on the admin page |

It creates the D1 database in the EU jurisdiction the first time, deploys the Worker, and writes the
Worker's address into the `lilla-stats` meta tag of the published game and admin page.
`ORIGINS` in `wrangler.toml` lists the sites allowed to send stats.

By hand instead: `cd stats && npx wrangler login && npx wrangler d1 create lilla-stats --jurisdiction eu`
(paste the id into `wrangler.toml`), `npx wrangler secret put ADMIN_TOKEN`, `npx wrangler deploy`.
