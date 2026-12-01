import { HOME, FAMILY, CALENDAR, MOVIES, CINEMAS, SHOWTIMES, RESTAURANTS, WEATHER_FALLBACK } from './seed.js';
import { tmdbMovie, weatherAt, restaurantsNear } from './live.js';
import { resolveDate, relativeDay, weekday, toMin, to12, driveMin, money, links } from './util.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function findSeedMovie(query) {
  const q = norm(query);
  return MOVIES.find((m) => m.id === q || m.aliases.some((a) => q.includes(a) || a.includes(q))) ?? null;
}

export async function getMovie(query, env) {
  const seed = findSeedMovie(query);
  const live = await tmdbMovie(seed?.title ?? query, seed, env);
  if (!seed && !live) return null;
  const m = { ...(seed ?? { id: norm(query).replace(/ /g, '-'), spokenTitle: query, aliases: [] }) };
  for (const [k, v] of Object.entries(live ?? {})) if (v != null && !(Array.isArray(v) && !v.length)) m[k] = v;
  m.spokenTitle ??= m.title;
  m.source = live ? 'tmdb' : 'seeded';
  return m;
}

export function familyContext(date, env) {
  const day = resolveDate(date, env);
  const kids = FAMILY.members.filter((m) => m.role === 'child');
  return {
    date: day,
    day: relativeDay(day, env),
    family: FAMILY.members,
    seats: { total: FAMILY.members.length, adults: FAMILY.members.length - kids.length, children: kids.length },
    calendar: CALENDAR[weekday(day)] ?? [],
    home: HOME,
    prefs: FAMILY.prefs,
  };
}

function seatMix(seats) {
  const kids = FAMILY.members.filter((m) => m.role === 'child').length;
  const children = Math.min(kids, Math.max(0, seats - 1));
  return { adults: seats - children, children };
}

export function showtimesFor(movie, { seats, earliest = 0, latest = 24 * 60, format } = {}) {
  const mix = seatMix(seats);
  return (SHOWTIMES[movie.id] ?? [])
    .map((s) => {
      const cinema = CINEMAS.find((c) => c.id === s.cinema);
      const price = cinema.prices[s.format] ?? cinema.prices.standard;
      const total = mix.adults * price.adult + mix.children * price.child;
      return {
        id: `${s.cinema}-${s.time.replace(':', '')}`,
        cinema, start: toMin(s.time), time: to12(toMin(s.time)), format: s.format,
        seatsTogether: s.seatsTogether, available: s.seatsTogether >= seats,
        driveMin: driveMin(HOME, cinema), total, totalText: money(total),
      };
    })
    .filter((s) => s.start >= earliest && s.start <= latest && (!format || s.format === format))
    .sort((a, b) => a.start - b.start || a.driveMin - b.driveMin);
}

export const findShowtime = (movie, id, seats) => showtimesFor(movie, { seats }).find((s) => s.id === id) ?? null;

const PREMIUM = new Set(['imax', 'xd', 'rpx']);

function score(s, prefer, window) {
  let v = 0;
  v -= s.driveMin * (prefer.includes('closer') ? 3 : 1);
  if (s.start < window[0] || s.start > window[1]) v -= 60;
  if (prefer.includes('imax')) v += s.format === 'imax' ? 80 : PREMIUM.has(s.format) ? 20 : 0;
  else if (prefer.includes('premium')) v += PREMIUM.has(s.format) ? 40 : 0;
  else if (PREMIUM.has(s.format)) v -= 4;
  if (prefer.includes('cheaper')) v -= s.total / 2;
  if (prefer.includes('later')) v += s.start / 10;
  if (prefer.includes('earlier')) v -= s.start / 10;
  // Gentle pull toward ~6:30 pm, the sweet spot for a family evening.
  v -= Math.abs(s.start - toMin('18:30')) / 15;
  return v;
}

async function pickDinner(cinema, start, ctx, env) {
  const live = await restaurantsNear(cinema, env);
  const list = live ?? RESTAURANTS[cinema.id] ?? [];
  const at = Math.floor((start - 90) / 15) * 15;
  const open = (r) => {
    if (!r.opens) return true;
    const o = toMin(r.opens), c = toMin(r.closes) <= o ? toMin(r.closes) + 1440 : toMin(r.closes);
    return o <= at && c >= at + 60;
  };
  const r = list.filter((r) => (ctx.seats.children ? r.kidFriendly : true) && open(r))
    .sort((a, b) => a.walkMin - b.walkMin || (b.rating ?? 0) - (a.rating ?? 0))[0];
  return r ? { ...r, at, time: to12(at), source: live ? 'google-places' : 'seeded' } : null;
}

async function weatherFor(cinema, date, start, env) {
  const w = await weatherAt(cinema, date, Math.floor(start / 60), env);
  return { ...(w ?? WEATHER_FALLBACK), source: w ? 'open-meteo' : 'seeded' };
}

// The one-shot planner: family + calendar → best show → dinner, drive, weather, links, all in parallel.
export async function planMovieNight(args, env, origin) {
  const t0 = Date.now();
  const prefer = (args.prefer ?? []).map(norm);
  const ctx = familyContext(args.date, env);
  const seats = Number(args.seats) || ctx.seats.total;
  const movie = await getMovie(args.movie ?? 'Ramayana', env);
  if (!movie) throw new Error(`I don't know a movie called "${args.movie}".`);

  const busyEnd = Math.max(0, ...ctx.calendar.map((e) => toMin(e.end)));
  const window = (ctx.prefs.weekendShowWindow ?? ['17:00', '21:00']).map(toMin);
  const earliest = Math.max(args.after ? toMin(args.after) : 0, busyEnd + 60);
  const all = showtimesFor(movie, { seats, earliest });
  const options = all.filter((s) => s.available).sort((a, b) => score(b, prefer, window) - score(a, prefer, window));
  if (!options.length) {
    return { speak: `I couldn't find ${seats} seats together for ${movie.spokenTitle} ${ctx.day}. Want me to try another day?`, movie: movie.title, date: ctx.date };
  }

  const best = options[0];
  const [dinner, weather] = await Promise.all([
    ctx.prefs.dinnerBeforeShow ? pickDinner(best.cinema, best.start, ctx, env) : null,
    weatherFor(best.cinema, ctx.date, best.start, env),
  ]);

  const leave = (dinner ? dinner.at : best.start - 20) - best.driveMin - 5;
  const ends = best.start + 20 + (movie.runtimeMin ?? 150);
  const event = ctx.calendar[0];
  const why = [
    event ? `after ${event.who}'s ${event.what}` : null,
    `${best.driveMin} minutes from home`,
    `${seats} seats together for ${best.totalText}`,
  ].filter(Boolean);
  const fmt = PREMIUM.has(best.format) ? ` in ${best.format.toUpperCase()}` : '';

  const speak = [
    `The best fit is the ${best.time} show${fmt} at ${best.cinema.short}, ${ctx.day}: ${why.join(', ')}.`,
    dinner ? `You could have dinner at ${dinner.name} at ${dinner.time}, ${dinner.walkMin === 1 ? 'a minute' : `${dinner.walkMin} minutes`}' walk from the cinema.` : null,
    `It'll be ${weather.tempF} degrees and ${weather.summary}.`,
    `Should I send it to your phone?`,
  ].filter(Boolean).join(' ');

  const l = links({ origin, movie, cinema: best.cinema, showtimeId: best.id, date: ctx.date, seats });
  return {
    speak,
    plan: {
      movie: { title: movie.title, runtimeMin: movie.runtimeMin, poster: movie.poster },
      date: ctx.date,
      day: ctx.day,
      showtime: { id: best.id, time: best.time, format: best.format, cinema: best.cinema.name, address: best.cinema.address },
      seats: { count: seats, together: true, total: best.totalText },
      timeline: [
        { at: to12(leave), what: `Leave home (${best.driveMin} min drive)` },
        dinner && { at: dinner.time, what: `Dinner at ${dinner.name}` },
        { at: best.time, what: `${movie.spokenTitle} at ${best.cinema.short}` },
        { at: to12(ends), what: 'Movie ends' },
      ].filter(Boolean),
      dinner: dinner && { name: dinner.name, cuisine: dinner.cuisine, time: dinner.time, walkMin: dinner.walkMin, rating: dinner.rating, kidFriendly: dinner.kidFriendly },
      weather,
      reasons: why,
      links: l,
    },
    alternatives: options.slice(1, 3).map((s) => ({ id: s.id, time: s.time, format: s.format, cinema: s.cinema.name, driveMin: s.driveMin, total: s.totalText })),
    next: `If the user agrees, call start_booking with showtime_id "${best.id}", date "${ctx.date}", seats ${seats}.`,
    sources: { movie: movie.source, showtimes: 'seeded', dinner: dinner?.source ?? 'none', weather: weather.source, calendar: 'seeded' },
    took_ms: Date.now() - t0,
  };
}
