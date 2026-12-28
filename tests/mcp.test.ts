import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {searchWeb, readSources, ENDPOINT} from '../src/mcp.ts';

function transportFor(content: unknown, sse = false) {
  const requests: {url: string; options: RequestInit; payload: Record<string, unknown>}[] = [];
  const transport: typeof fetch = async (url, options = {}) => {
    const payload = JSON.parse(String(options.body));
    requests.push({url: String(url), options: {...options, headers: {...options.headers}}, payload});
    if (!payload.id) return new Response(null, {status: 202});
    const result = payload.method === 'initialize' ? {protocolVersion: '2025-03-26'} : content;
    const body = JSON.stringify({jsonrpc: '2.0', id: payload.id, result});
    return new Response(sse ? `event: message\r\ndata: ${body}\r\n\r\n` : body,
      {headers: {'Content-Type': sse ? 'text/event-stream' : 'application/json', 'Mcp-Session-Id': 'test-session'}});
  };
  return {transport, requests};
}
for (const sse of [false, true]) test(`MCP ${sse ? 'SSE' : 'JSON'} initializes and calls search-api`, async () => {
  const results = [{title: 'SiYuan', url: 'https://b3log.org/siyuan', highlights: ['Notes', 'and links']}];
  const {transport, requests} = transportFor({content: [{type: 'text', text: JSON.stringify({results})}]}, sse);
  assert.deepEqual(await searchWeb('temporary', '  notes  ', undefined, transport), [{title: 'SiYuan', url: 'https://b3log.org/siyuan', snippet: 'Notes and links'}]);
  assert.deepEqual(requests.map(r => r.payload.method), ['initialize', 'notifications/initialized', 'tools/call']);
  assert.ok(requests.every(r => r.url === ENDPOINT && r.options.redirect === 'error'));
  assert.deepEqual(requests[2].payload.params, {name: 'search-api', arguments: {query: 'notes'}});
  assert.equal((requests[2].options.headers as Record<string,string>)['MCP-Protocol-Version'], '2025-03-26');
  assert.equal((requests[2].options.headers as Record<string,string>)['Mcp-Session-Id'], 'test-session');
});
test('only search results become sources, even without highlights', () => {
  const results = [{title: 'Notes', url: 'https://example.org'}];
  const meta = {title: 'Metadata', url: 'https://example.com'};
  assert.deepEqual(readSources({structuredContent: {results, meta}}, ''), [
    {title: 'Notes', url: 'https://example.org/', snippet: ''},
  ]);
  assert.deepEqual(readSources({content: [{type: 'text', text: '{"results":[]}'}]}, ''), []);
});
test('canary key never appears in raw transport error or result text exposed to UI', async () => {
  const canary = randomUUID();
  const bad: typeof fetch = async () => {throw new Error(`echo ${canary}`);};
  await assert.rejects(searchWeb(canary, 'query', undefined, bad), error => error instanceof Error && !error.message.includes(canary) && error.message.includes('Search failed'));
  const result = readSources({structuredContent: {results: [
    {title: `Title ${canary}`, url: 'https://example.com', highlights: [`echo ${canary}`]},
    {title: 'credential', url: `https://example.com/?key=${canary}`},
    {title: 'unsafe', url: 'javascript:alert(1)'},
    {title: 'auth', url: 'https://user:password@example.com'},
    {title: 'duplicate', url: 'https://example.com'},
  ]}}, canary);
  assert.equal(result.length, 1);
  assert.ok(!JSON.stringify(result).includes(canary));
});
test('missing key or invalid query makes no network request', async () => {
  let calls = 0;
  const bad: typeof fetch = async () => {calls++; throw Error();};
  await assert.rejects(searchWeb('', 'query', undefined, bad), /Enter your Desearch API key/);
  await assert.rejects(searchWeb('temporary', '', undefined, bad), /Enter a search query/);
  assert.equal(calls, 0);
});
test('HTTP, RPC, tool and malformed failures expose only generic errors', async () => {
  for (const transport of [
    async () => new Response('private detail', {status: 401}),
    async () => new Response('{bad'),
    transportFor({isError: true, content: []}).transport,
    async () => new Response(JSON.stringify({id:1,error:{message:'private detail'}})),
  ]) await assert.rejects(searchWeb('temporary', 'query', undefined, transport), /Search failed/);
});
test('abort is presented as cancellation', async () => {
  const controller = new AbortController(); controller.abort();
  const transport: typeof fetch = async () => {throw Error();};
  await assert.rejects(searchWeb('temporary', 'query', controller.signal, transport), /cancelled/);
});
