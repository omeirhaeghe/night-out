export const TZ = 'America/Los_Angeles';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function todayLV(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return p; // YYYY-MM-DD
}

function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
export const dayName = (iso) => DAYS[weekday(iso)].replace(/^./, (c) => c.toUpperCase());

// Accepts YYYY-MM-DD, "today", "tomorrow", "saturday", "this saturday", "next saturday". Empty → DEMO_DATE or this Saturday.
export function resolveDate(input, env = {}, now = new Date()) {
  const today = todayLV(now);
  const s = String(input ?? '').trim().toLowerCase();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (!s) return env.DEMO_DATE || nextWeekday(today, 6, false);
  if (s === 'today' || s === 'tonight') return today;
  if (s === 'tomorrow') return addDays(today, 1);
  const m = s.match(/^(this |next |coming |this coming )?(sun|mon|tue|wed|thu|fri|sat)[a-z]*$/);
  if (m) return nextWeekday(today, DAYS.findIndex((d) => d.startsWith(m[2])), m[1] === 'next ');
  return env.DEMO_DATE || nextWeekday(today, 6, false);
}

function nextWeekday(today, wd, skipWeek) {
  let n = (wd - weekday(today) + 7) % 7;
  if (skipWeek) n += 7;
  return addDays(today, n);
}

export function relativeDay(iso, env = {}, now = new Date()) {
  const today = todayLV(now);
  if (iso === today) return 'today';
  if (iso === addDays(today, 1)) return 'tomorrow';
  const diff = (new Date(iso) - new Date(today)) / 86400000;
  if (diff > 0 && diff < 7) return (iso === resolveDate('', {}, now) ? 'this ' : '') + dayName(iso);
  return dayName(iso) + ' ' + new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export function to12(min) {
  const h = Math.floor(min / 60) % 24, m = min % 60;
  const hh = ((h + 11) % 12) + 1;
  return `${hh}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}

export function haversineKm(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Saturday-evening city driving: road factor 1.3, ~45 km/h, plus parking.
export const driveMin = (a, b) => Math.round((haversineKm(a, b) * 1.3 / 45) * 60 + 4);

export const money = (n) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

export function links({ origin, movie, cinema, showtimeId, date, seats }) {
  const q = new URLSearchParams({ showtime: showtimeId, date, seats: String(seats) });
  return {
    card: `${origin}/card?${q}`,
    book: `https://www.fandango.com/search?q=${encodeURIComponent(`${movie.title} ${cinema.name}`)}`,
    ride: `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${cinema.lat}&dropoff[longitude]=${cinema.lng}&dropoff[nickname]=${encodeURIComponent(cinema.name)}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${cinema.lat},${cinema.lng}`,
    calendar: `${origin}/ics?${q}`,
    trailer: movie.trailer,
  };
}
