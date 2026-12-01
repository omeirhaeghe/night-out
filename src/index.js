import { handleMcp } from './mcp.js';
import { getMovie, findShowtime, familyContext, planMovieNight } from './plan.js';
import { resolveDate, relativeDay, toMin, links } from './util.js';
import { RESTAURANTS } from './seed.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization, x-demo-key, mcp-protocol-version, mcp-session-id',
};

function authorized(request, env) {
  if (!env.DEMO_KEY) return true; // local dev without a key
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  return request.headers.get('x-demo-key') === env.DEMO_KEY || bearer === env.DEMO_KEY;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function load(url, env) {
  const p = url.searchParams;
  const date = resolveDate(p.get('date'), env);
  const seats = Number(p.get('seats')) || familyContext(date, env).seats.total;
  const movie = await getMovie(p.get('movie') ?? 'Ramayana', env);
  const s = movie && findShowtime(movie, p.get('showtime') ?? '', seats);
  return s && { movie, s, date, seats, l: links({ origin: url.origin, movie, cinema: s.cinema, showtimeId: s.id, date, seats }) };
}

function ics({ movie, s, date }) {
  const d = date.replace(/-/g, '');
  const t = (min) => `${d}T${String(Math.floor(min / 60)).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`;
  const end = s.start + 20 + (movie.runtimeMin ?? 150);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Qira//Night Out//EN', 'BEGIN:VEVENT',
    `UID:${s.id}-${d}@qira-night-out`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=America/Los_Angeles:${t(s.start)}`, `DTEND;TZID=America/Los_Angeles:${t(end)}`,
    `SUMMARY:${movie.spokenTitle} at ${s.cinema.short}`, `LOCATION:${s.cinema.name}\\, ${s.cinema.address.replace(/,/g, '\\,')}`,
    'BEGIN:VALARM', 'TRIGGER:-PT90M', 'ACTION:DISPLAY', 'DESCRIPTION:Time to head out', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

function card({ movie, s, date, seats, l }, env) {
  const dinner = (RESTAURANTS[s.cinema.id] ?? [])[0];
  const fmt = s.format === 'standard' ? '' : ` · ${s.format.toUpperCase()}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(movie.spokenTitle)} · ${esc(s.time)}</title>
<style>
:root{color-scheme:dark;--bg:#0d0b12;--fg:#f4efe6;--mute:#a59fb0;--gold:#e8b04b;--card:#1a1622}
*{box-sizing:border-box}body{margin:0;font:16px/1.45 -apple-system,system-ui,sans-serif;background:var(--bg);color:var(--fg)}
.hero{height:260px;background:${movie.poster ? `url('${esc(movie.poster)}') center/cover` : 'radial-gradient(circle at 30% 20%,#7a3b12,#2a1030 60%,#0d0b12)'};position:relative}
.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 40%,var(--bg))}
main{padding:0 20px 32px;margin-top:-70px;position:relative}
h1{font-size:30px;margin:0 0 4px;letter-spacing:-.01em}.sub{color:var(--mute);margin:0 0 20px}
.big{font-size:44px;font-weight:700;color:var(--gold);line-height:1}
.box{background:var(--card);border-radius:16px;padding:16px;margin:12px 0}
.row{display:flex;justify-content:space-between;gap:12px;padding:6px 0}.row span:first-child{color:var(--mute)}
a.btn{display:block;text-align:center;padding:15px;border-radius:14px;margin:10px 0;text-decoration:none;font-weight:600;background:var(--card);color:var(--fg)}
a.btn.primary{background:var(--gold);color:#1a1205}
</style></head><body><div class="hero"></div><main>
<h1>${esc(movie.spokenTitle)}</h1><p class="sub">${esc(movie.cast.slice(0, 3).map((c) => c.actor).join(' · '))}</p>
<div class="box"><div class="big">${esc(s.time)}</div><div class="sub" style="margin:6px 0 0">${esc(relativeDay(date, env))} · ${esc(s.cinema.name)}${esc(fmt)}</div></div>
<div class="box">
<div class="row"><span>Seats</span><span>${seats} together</span></div>
<div class="row"><span>Total</span><span>${esc(s.totalText)}</span></div>
<div class="row"><span>Drive from home</span><span>${s.driveMin} min</span></div>
${dinner ? `<div class="row"><span>Dinner before</span><span>${esc(dinner.name)}, ${dinner.walkMin} min walk</span></div>` : ''}
</div>
<a class="btn primary" href="${esc(l.book)}">Book ${seats} tickets</a>
<a class="btn" href="${esc(l.ride)}">Get a ride</a>
<a class="btn" href="${esc(l.directions)}">Directions</a>
<a class="btn" href="${esc(l.calendar)}">Add to calendar</a>
<a class="btn" href="${esc(l.trailer)}">Watch the trailer</a>
</main></body></html>`;
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const withCors = (r) => { for (const [k, v] of Object.entries(CORS)) r.headers.set(k, v); return r; };

    switch (url.pathname) {
      case '/mcp':
        if (!authorized(request, env)) return withCors(new Response('Unauthorized', { status: 401 }));
        return withCors(await handleMcp(request, env, url.origin));
      case '/health':
        return withCors(Response.json({ ok: true, mode: env.MODE || 'auto', date: resolveDate('', env) }));
      case '/warm': {
        // Prefill the live caches before going on stage.
        const t0 = Date.now();
        const plan = await planMovieNight({ movie: 'Ramayana' }, env, url.origin);
        return withCors(Response.json({ ok: true, took_ms: Date.now() - t0, sources: plan.sources, speak: plan.speak }));
      }
      case '/card':
      case '/ics': {
        const data = await load(url, env);
        if (!data) return new Response('Showtime not found', { status: 404 });
        return url.pathname === '/ics'
          ? new Response(ics(data), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="movie-night.ics"' } })
          : new Response(card(data, env), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      case '/':
        return new Response('Qira Night Out MCP server. POST JSON-RPC to /mcp.', { headers: { 'Content-Type': 'text/plain' } });
      default:
        return new Response('Not found', { status: 404 });
    }
  },
};
