# Qira Night Out — MCP server for the Las Vegas demo

Poster → "find tickets for my family this Saturday" → a whole evening plan in one tool call:
best showtime (after Allen's tennis, 4 seats together), drive time, dinner nearby, weather,
and a phone card with Book / Ride / Directions / Calendar / Trailer.

No dependencies. Runs on plain Node locally and as a Cloudflare Worker.

## Run it

```sh
cp .dev.vars.example .dev.vars   # optional: keys, DEMO_KEY
npm run dev                      # http://localhost:8787/mcp
npm run demo                     # walks the stage script, prints what Qira says + timings
npm test
```

## Tools

| Tool | What it returns |
|---|---|
| `identify_movie(query)` | Title, director, cast **with roles**, runtime, trailer |
| `get_family_context(date?)` | Family (4 seats: 2 adults, 2 kids), calendar for the day, home |
| `find_showtimes(movie, date?, after?, seats?, format?)` | Showtimes with drive time, seats together, total price |
| `plan_movie_night(movie?, date?, seats?, after?, prefer?)` | **The star.** One call → best show + dinner + drive + weather + links + 2 alternatives. `prefer`: `closer`, `imax`, `premium`, `later`, `earlier`, `cheaper` for follow-ups |
| `start_booking(showtime_id, date?, seats?)` | Book / ride / directions / calendar / card links; pushes to the phone via ntfy if set. Never charges |

Every result has a `speak` field: a short line written to be read aloud.

Other routes: `/card?showtime=rrk-1830&date=…&seats=4` (phone card), `/ics?…` (calendar hold),
`/warm` (prefill live caches before going on stage), `/health`.

## Data: seeded first, live where it's free

| Piece | Live source | Without a key |
|---|---|---|
| Movie, cast, poster, trailer | TMDB (`TMDB_TOKEN`) | Seeded Ramayana |
| Weather at show time | Open-Meteo (no key) | 58° and clear |
| Dinner near the cinema | Google Places New (`GOOGLE_PLACES_KEY`) | Seeded list |
| Push to phone | ntfy.sh (`NTFY_TOPIC`) | Links only |
| Showtimes, family, calendar | — (no open API) | Seeded in `src/seed.js` |

Each live call has a 1.2 s timeout, falls back to the seed, and is cached for 15 minutes.
On stage, set `MODE=seeded` to never touch the network, or call `/warm` first.

**Verify before the demo:** cinema addresses are real, but showtimes, prices, seat counts and the
restaurant list in `src/seed.js` are invented. Ramayana's runtime and US rating are placeholders.

## Connect it

GPT-Live delegation (OpenAI calls the server directly, so it must be deployed):

```json
{ "type": "mcp", "server_label": "qira_night_out",
  "server_url": "https://qira-night-out.<you>.workers.dev/mcp",
  "headers": { "x-demo-key": "<DEMO_KEY>" }, "require_approval": "never" }
```

Claude Code, for poking at it: `claude mcp add --transport http qira http://localhost:8787/mcp`

## Deploy

```sh
npx wrangler secret put DEMO_KEY      # plus TMDB_TOKEN / GOOGLE_PLACES_KEY / NTFY_TOPIC if you have them
npm run deploy
npm run demo -- https://qira-night-out.<you>.workers.dev/mcp <DEMO_KEY>
```
