// Minimal stateless MCP server over Streamable HTTP (JSON responses, no SSE, no sessions).
import { TOOLS, publicTools } from './tools.js';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const INFO = { name: 'qira-night-out', title: 'Qira Night Out', version: '0.1.0' };
const INSTRUCTIONS =
  'Tools for planning a family night out in Las Vegas from a movie poster. ' +
  'For tickets, call plan_movie_night once (it already knows the family and calendar), read its `speak` aloud, ' +
  'and call start_booking only after the user says yes.';

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(msg, env, origin) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return err(msg?.id ?? null, -32600, 'Invalid Request');
  if (msg.id === undefined) return null; // notification
  const { id, method, params = {} } = msg;
  switch (method) {
    case 'initialize':
      return ok(id, {
        protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: INFO,
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: publicTools() });
    case 'resources/list':
      return ok(id, { resources: [] });
    case 'prompts/list':
      return ok(id, { prompts: [] });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return err(id, -32602, `Unknown tool: ${params.name}`);
      const t0 = Date.now();
      try {
        const result = await tool.run(params.arguments ?? {}, env, origin);
        result.took_ms ??= Date.now() - t0;
        return ok(id, { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result });
      } catch (e) {
        return ok(id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
      }
    }
    default:
      return err(id, -32601, `Method not found: ${method}`);
  }
}

export async function handleMcp(request, env, origin) {
  if (request.method !== 'POST') return new Response('Use POST', { status: 405, headers: { Allow: 'POST' } });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json(err(null, -32700, 'Parse error'), { status: 400 });
  }
  const batch = Array.isArray(body);
  const out = (await Promise.all((batch ? body : [body]).map((m) => handle(m, env, origin)))).filter(Boolean);
  if (!out.length) return new Response(null, { status: 202 });
  return Response.json(batch ? out : out[0]);
}
