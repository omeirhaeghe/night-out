// Walk the stage script against a running server and print what Qira would say, with timings.
//   npm run demo                         (local, http://localhost:8787/mcp)
//   npm run demo -- https://…/mcp KEY    (deployed)
const [url = 'http://localhost:8787/mcp', key = process.env.DEMO_KEY] = process.argv.slice(2);
let id = 0;

async function rpc(method, params) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(key && { 'x-demo-key': key }) },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

const call = async (name, args) => {
  const t0 = Date.now();
  const res = await rpc('tools/call', { name, arguments: args });
  return { ...res.structuredContent, rtt: Date.now() - t0 };
};

const line = (who, text) => console.log(`\n${who.padEnd(6)} ${text}`);
const meta = (o) => console.log(`       ↳ ${o.rtt} ms round trip${o.sources ? ` · ${JSON.stringify(o.sources)}` : o.source ? ` · ${o.source}` : ''}`);

await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'demo-script', version: '0' } });

line('USER', '"Hey Qira, this poster looks interesting. What is this?"');
const m = await call('identify_movie', { query: 'Ramayana' });
line('QIRA', m.speak); meta(m);

line('USER', '"Who is playing Lord Rama? And Yash and Sai Pallavi?"');
line('QIRA', `(answered from the same result) ${m.movie.cast.slice(0, 3).map((c) => `${c.actor} plays ${c.role}`).join('; ')}.`);

line('USER', '"Awesome, find movie tickets for my family for this coming Saturday."');
const p = await call('plan_movie_night', { movie: 'Ramayana', date: 'saturday' });
line('QIRA', p.speak); meta(p);
console.log('       timeline:', p.plan.timeline.map((t) => `${t.at} ${t.what}`).join(' → '));

line('USER', '"Is there anything in IMAX?"');
const i = await call('plan_movie_night', { movie: 'Ramayana', date: 'saturday', prefer: ['imax'] });
line('QIRA', i.speak); meta(i);

line('USER', '"Let\'s do the first one."');
const b = await call('start_booking', { showtime_id: p.plan.showtime.id, date: p.plan.date, seats: p.plan.seats.count });
line('QIRA', b.speak); meta(b);
console.log(`       phone card: ${b.links.card}\n`);
