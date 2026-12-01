// Live data adapters. Each one is optional, times out fast, caches in memory, and returns null on any failure
// so callers fall back to seeded data. MODE=seeded turns all of them off.
import { haversineKm } from './util.js';

const TIMEOUT_MS = 1200;
const TTL_MS = 15 * 60 * 1000;
const cache = new Map();

const isLive = (env) => (env.MODE || 'auto') !== 'seeded';

async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL_MS) return hit.v;
  const v = await fn();
  if (v != null) cache.set(key, { t: Date.now(), v });
  return v;
}

async function getJson(url, init = {}) {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

// TMDB: cast with character names, runtime, poster, trailer.
export function tmdbMovie(query, seed, env) {
  if (!isLive(env) || !(env.TMDB_TOKEN || env.TMDB_KEY)) return Promise.resolve(null);
  return cached(`tmdb:${query.toLowerCase()}`, async () => {
    const headers = env.TMDB_TOKEN ? { Authorization: `Bearer ${env.TMDB_TOKEN}` } : {};
    const u = (p) => `https://api.themoviedb.org/3${p}${env.TMDB_TOKEN ? '' : `${p.includes('?') ? '&' : '?'}api_key=${env.TMDB_KEY}`}`;
    const s = await getJson(u(`/search/movie?query=${encodeURIComponent(query)}&include_adult=false`), { headers });
    const results = s?.results ?? [];
    const hit = results.find((r) => seed?.year && r.release_date?.startsWith(String(seed.year))) ?? results[0];
    if (!hit) return null;
    const d = await getJson(u(`/movie/${hit.id}?append_to_response=credits,videos`), { headers });
    if (!d) return null;
    const yt = d.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    return {
      title: d.title,
      year: Number(d.release_date?.slice(0, 4)) || seed?.year,
      runtimeMin: d.runtime || undefined,
      synopsis: d.overview || undefined,
      cast: (d.credits?.cast ?? []).slice(0, 6).filter((c) => c.character).map((c) => ({ actor: c.name, role: c.character })),
      director: d.credits?.crew?.find((c) => c.job === 'Director')?.name,
      poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : undefined,
      trailer: yt ? `https://www.youtube.com/watch?v=${yt.key}` : undefined,
    };
  });
}

const WMO = (c) =>
  c === 0 ? 'clear' : c <= 2 ? 'mostly clear' : c === 3 ? 'cloudy' : c <= 48 ? 'foggy' : c <= 67 ? 'rainy'
  : c <= 77 ? 'snowy' : c <= 82 ? 'showery' : 'stormy';

// Open-Meteo: free, no key. Hourly forecast at the cinema for the show hour.
export function weatherAt(place, date, hour, env) {
  if (!isLive(env)) return Promise.resolve(null);
  return cached(`wx:${place.lat},${place.lng}:${date}:${hour}`, async () => {
    const q = new URLSearchParams({
      latitude: place.lat, longitude: place.lng, hourly: 'temperature_2m,weather_code,precipitation_probability',
      temperature_unit: 'fahrenheit', timezone: 'America/Los_Angeles', start_date: date, end_date: date,
    });
    const d = await getJson(`https://api.open-meteo.com/v1/forecast?${q}`);
    const i = d?.hourly?.time?.findIndex((t) => t.endsWith(`T${String(hour).padStart(2, '0')}:00`));
    if (i == null || i < 0) return null;
    return {
      tempF: Math.round(d.hourly.temperature_2m[i]),
      summary: WMO(d.hourly.weather_code[i]),
      rainChance: d.hourly.precipitation_probability?.[i] ?? 0,
    };
  });
}

// Google Places API (New): popular restaurants within a short walk of the cinema.
export function restaurantsNear(place, env) {
  if (!isLive(env) || !env.GOOGLE_PLACES_KEY) return Promise.resolve(null);
  return cached(`places:${place.lat},${place.lng}`, async () => {
    const d = await getJson('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY,
        'X-Goog-FieldMask': 'places.displayName,places.rating,places.location,places.priceLevel,places.goodForChildren,places.googleMapsUri,places.primaryTypeDisplayName',
      },
      body: JSON.stringify({
        includedTypes: ['restaurant'], maxResultCount: 6, rankPreference: 'POPULARITY',
        locationRestriction: { circle: { center: { latitude: place.lat, longitude: place.lng }, radius: 600 } },
      }),
    });
    if (!d?.places?.length) return null;
    return d.places.map((p) => ({
      name: p.displayName?.text,
      cuisine: p.primaryTypeDisplayName?.text ?? 'Restaurant',
      walkMin: Math.max(1, Math.round((haversineKm(place, { lat: p.location.latitude, lng: p.location.longitude }) * 1000) / 80)),
      rating: p.rating,
      kidFriendly: p.goodForChildren !== false,
      mapsUrl: p.googleMapsUri,
    }));
  });
}

// ntfy.sh: push the plan card to the phone (only when NTFY_TOPIC is set).
export async function pushToPhone(env, { title, message, click }) {
  if (!isLive(env) || !env.NTFY_TOPIC) return false;
  try {
    const r = await fetch(`https://ntfy.sh/${encodeURIComponent(env.NTFY_TOPIC)}`, {
      method: 'POST', body: message, headers: { Title: title, Click: click, Tags: 'film_frames' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return r.ok;
  } catch {
    return false;
  }
}
