// Run the Worker locally on plain Node (no wrangler needed): npm run dev
import http from 'node:http';
import worker from '../src/index.js';

const PORT = Number(process.env.PORT) || 8787;
const env = Object.fromEntries(
  ['DEMO_KEY', 'TMDB_TOKEN', 'TMDB_KEY', 'GOOGLE_PLACES_KEY', 'NTFY_TOPIC', 'MODE', 'DEMO_DATE']
    .filter((k) => process.env[k]).map((k) => [k, process.env[k]]),
);

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined,
  });
  const t0 = Date.now();
  const r = await worker.fetch(request, env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
  console.log(`${req.method} ${req.url} → ${r.status} (${Date.now() - t0} ms)`);
}).listen(PORT, () => {
  console.log(`Qira Night Out on http://localhost:${PORT}/mcp  mode=${env.MODE || 'auto'}  auth=${env.DEMO_KEY ? 'on' : 'off'}`);
  console.log(`live: tmdb=${!!(env.TMDB_TOKEN || env.TMDB_KEY)} places=${!!env.GOOGLE_PLACES_KEY} weather=${env.MODE !== 'seeded'} ntfy=${!!env.NTFY_TOPIC}`);
});
