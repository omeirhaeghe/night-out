import { getMovie, familyContext, showtimesFor, findShowtime, planMovieNight } from './plan.js';
import { pushToPhone } from './live.js';
import { resolveDate, relativeDay, toMin, links } from './util.js';

const SAY = 'The `speak` field is a short reply written to be read aloud: say it in your own voice, without reading out links or IDs.';

export const TOOLS = [
  {
    name: 'identify_movie',
    title: 'Identify a movie',
    description: `Look up a movie from its title or the text on a poster: what it is, the cast and who plays whom, runtime, trailer. ${SAY}`,
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Movie title or poster text, e.g. "Ramayana".' } },
      required: ['query'],
    },
    async run({ query }, env) {
      const m = await getMovie(query, env);
      if (!m) return { speak: `I'm not sure which movie that is.`, found: false };
      const lead = m.cast.slice(0, 3);
      const roles = lead.map((c) => `${c.actor} plays ${c.role}`);
      return {
        speak: `That's ${m.spokenTitle}, ${m.director ? `${m.director}'s ` : 'an '}${m.synopsis ? m.synopsis.replace(/^An? /, '').replace(/\.$/, '') : 'film'}. ${roles.slice(0, -1).join(', ')}, and ${roles.at(-1)}.`,
        found: true,
        movie: {
          title: m.title, year: m.year, director: m.director, runtimeMin: m.runtimeMin, rating: m.rating,
          languages: m.languages, synopsis: m.synopsis, cast: m.cast, poster: m.poster, trailer: m.trailer,
        },
        source: m.source,
      };
    },
  },
  {
    name: 'get_family_context',
    title: 'Family and calendar',
    description: 'Who is in the family (seat count, adults/children), their calendar for a day, home location and movie-night preferences.',
    inputSchema: {
      type: 'object',
      properties: { date: { type: 'string', description: 'YYYY-MM-DD, or "saturday", "tomorrow"… Defaults to this Saturday.' } },
    },
    async run({ date }, env) {
      const c = familyContext(date, env);
      const ev = c.calendar.map((e) => `${e.who} has ${e.what} from ${e.start} to ${e.end}`);
      return { speak: `There are ${c.seats.total} of you. ${ev.length ? ev.join('; ') + '.' : `Nothing on the calendar ${c.day}.`}`, ...c };
    },
  },
  {
    name: 'find_showtimes',
    title: 'Find showtimes',
    description: 'List Las Vegas showtimes for a movie on a day, with drive time from home, seats together and total price.',
    inputSchema: {
      type: 'object',
      properties: {
        movie: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD or a weekday. Defaults to this Saturday.' },
        after: { type: 'string', description: 'Earliest start, HH:MM 24h.' },
        seats: { type: 'integer', minimum: 1, maximum: 12 },
        format: { type: 'string', enum: ['standard', 'imax', 'xd', 'rpx'] },
      },
      required: ['movie'],
    },
    async run({ movie, date, after, seats, format }, env) {
      const m = await getMovie(movie, env);
      if (!m) return { speak: `I couldn't find showtimes for ${movie}.`, showtimes: [] };
      const day = resolveDate(date, env);
      const n = seats || familyContext(day, env).seats.total;
      const list = showtimesFor(m, { seats: n, earliest: after ? toMin(after) : 0, format }).filter((s) => s.available);
      return {
        speak: list.length
          ? `${m.spokenTitle} is playing at ${new Set(list.map((s) => s.cinema.short)).size} cinemas ${relativeDay(day, env)}, from ${list[0].time} to ${list.at(-1).time}.`
          : `No showings with ${n} seats together.`,
        date: day,
        showtimes: list.map((s) => ({ id: s.id, time: s.time, format: s.format, cinema: s.cinema.name, driveMin: s.driveMin, seatsTogether: s.seatsTogether, total: s.totalText })),
        source: 'seeded',
      };
    },
  },
  {
    name: 'plan_movie_night',
    title: 'Plan a family movie night',
    description:
      'Use this when the user wants tickets or a movie outing. One call does everything: reads the family size and calendar, ' +
      'picks the best showtime, and adds dinner nearby, drive time, weather and booking links. ' +
      'For follow-ups ("something closer", "IMAX?", "later?", "cheaper?") call it again with `prefer`. ' + SAY,
    inputSchema: {
      type: 'object',
      properties: {
        movie: { type: 'string', description: 'Movie title. Defaults to the poster movie (Ramayana).' },
        date: { type: 'string', description: 'YYYY-MM-DD or a weekday. Defaults to this Saturday.' },
        seats: { type: 'integer', description: 'Defaults to the whole family.' },
        after: { type: 'string', description: 'Earliest start, HH:MM 24h.' },
        prefer: { type: 'array', items: { type: 'string', enum: ['closer', 'imax', 'premium', 'later', 'earlier', 'cheaper'] } },
      },
    },
    run: (args, env, origin) => planMovieNight(args, env, origin),
  },
  {
    name: 'start_booking',
    title: 'Send the booking to the phone',
    description:
      'After the user says yes to a plan: sends the ticket link, a ride to the cinema, directions and a calendar hold to the phone. ' +
      'The user pays in the ticketing app; this does not charge anything. ' + SAY,
    inputSchema: {
      type: 'object',
      properties: {
        showtime_id: { type: 'string' },
        date: { type: 'string' },
        seats: { type: 'integer' },
        movie: { type: 'string' },
      },
      required: ['showtime_id'],
    },
    async run({ showtime_id, date, seats, movie }, env, origin) {
      const m = await getMovie(movie ?? 'Ramayana', env);
      const day = resolveDate(date, env);
      const n = seats || familyContext(day, env).seats.total;
      const s = m && findShowtime(m, showtime_id, n);
      if (!s) return { speak: `That showtime isn't available any more. Want me to look again?`, ok: false };
      const l = links({ origin, movie: m, cinema: s.cinema, showtimeId: s.id, date: day, seats: n });
      const pushed = await pushToPhone(env, {
        title: `${m.spokenTitle}, ${s.time} at ${s.cinema.short}`,
        message: `${n} seats together, ${s.totalText}. Tap to book, get a ride and add it to the calendar.`,
        click: l.card,
      });
      return {
        speak: `Done. I've sent it to your phone: one tap to book ${n} seats for ${s.totalText}, plus a ride to ${s.cinema.short} and a calendar hold.`,
        ok: true,
        pushed,
        showtime: { id: s.id, time: s.time, cinema: s.cinema.name, date: day, seats: n, total: s.totalText },
        links: l,
      };
    },
  },
];

export const publicTools = () => TOOLS.map(({ run, ...t }) => t);
