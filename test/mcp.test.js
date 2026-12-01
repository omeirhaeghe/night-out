import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { resolveDate } from '../src/util.js';

const env = { MODE: 'seeded', DEMO_KEY: 'k', DEMO_DATE: '2026-11-28' };
let n = 0;
const rpc = async (method, params, headers = { 'x-demo-key': 'k' }) => {
  const r = await worker.fetch(new Request('http://x/mcp', {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }),
  }), env);
  return { status: r.status, body: r.status === 200 ? await r.json() : null };
};
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).body.result.structuredContent;

test('rejects calls without the demo key', async () => {
  assert.equal((await rpc('ping', {}, {})).status, 401);
});

test('initialize and list tools', async () => {
  const init = (await rpc('initialize', { protocolVersion: '2025-06-18' })).body.result;
  assert.equal(init.protocolVersion, '2025-06-18');
  const tools = (await rpc('tools/list')).body.result.tools.map((t) => t.name);
  assert.deepEqual(tools, ['identify_movie', 'get_family_context', 'find_showtimes', 'plan_movie_night', 'start_booking']);
});

test('notifications get 202', async () => {
  const r = await worker.fetch(new Request('http://x/mcp', {
    method: 'POST', headers: { 'x-demo-key': 'k' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
  }), env);
  assert.equal(r.status, 202);
});

test('identify_movie knows the roles', async () => {
  const r = await call('identify_movie', { query: 'RAMAYANA poster' });
  assert.match(r.speak, /Ranbir Kapoor plays Lord Rama/);
  assert.match(r.speak, /Sai Pallavi plays Sita/);
});

test('plan avoids the tennis morning, fits 4 together, adds dinner', async () => {
  const r = await call('plan_movie_night', { movie: 'Ramayana' });
  assert.equal(r.plan.date, '2026-11-28');
  assert.equal(r.plan.seats.count, 4);
  assert.match(r.speak, /after Allen's tennis lesson/);
  assert.ok(r.plan.dinner);
  const [h] = r.plan.showtime.time.split(':');
  assert.ok(r.plan.showtime.time.endsWith('pm') && Number(h) >= 5 && Number(h) <= 7, r.plan.showtime.time);
  assert.ok(r.took_ms < 50);
});

test('prefer imax switches to a premium show', async () => {
  const r = await call('plan_movie_night', { movie: 'Ramayana', prefer: ['imax'] });
  assert.equal(r.plan.showtime.format, 'imax');
});

test('start_booking returns links and the card renders', async () => {
  const p = await call('plan_movie_night', {});
  const b = await call('start_booking', { showtime_id: p.plan.showtime.id, date: p.plan.date, seats: 4 });
  assert.equal(b.ok, true);
  const card = await worker.fetch(new Request(b.links.card.replace(/^https?:\/\/[^/]+/, 'http://x')), env);
  assert.equal(card.status, 200);
  const ics = await worker.fetch(new Request(b.links.calendar.replace(/^https?:\/\/[^/]+/, 'http://x')), env);
  assert.match(await ics.text(), /BEGIN:VEVENT/);
});

test('date parsing', () => {
  const thu = new Date('2026-11-26T20:00:00Z');
  assert.equal(resolveDate('saturday', {}, thu), '2026-11-28');
  assert.equal(resolveDate('next saturday', {}, thu), '2026-12-05');
  assert.equal(resolveDate('', {}, thu), '2026-11-28');
  assert.equal(resolveDate('tomorrow', {}, thu), '2026-11-27');
});
