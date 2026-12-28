export const ENDPOINT = 'https://mcp.desearch.ai/mcp';
export type Source = {title: string; url: string; snippet: string};
type Rpc = {id?: number; result?: Record<string, unknown>; error?: unknown};
export class SearchError extends Error {}
const failure = () => new SearchError('Search failed. Check your API key, balance and connection, then try again.');

// Only fixed, generic errors cross this boundary: servers and fetch can echo credentials.
export async function searchWeb(key: string, query: string, signal?: AbortSignal,
  transport: typeof fetch = fetch): Promise<Source[]> {
  if (!key.trim()) throw new SearchError('Enter your Desearch API key in plugin settings.');
  if (!query.trim() || query.length > 2000) throw new SearchError('Enter a search query of 1–2000 characters.');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'x-api-key': key.trim(),
  };
  const abort = AbortSignal.any([AbortSignal.timeout(45000), ...(signal ? [signal] : [])]);
  async function rpc(method: string, params?: unknown, id?: number): Promise<Rpc> {
    const response = await transport(ENDPOINT, {method: 'POST', headers, redirect: 'error', signal: abort,
      body: JSON.stringify({jsonrpc: '2.0', ...(id === undefined ? {} : {id}), method, ...(params ? {params} : {})})});
    if (!response.ok) throw failure();
    const session = response.headers.get('Mcp-Session-Id');
    if (session) headers['Mcp-Session-Id'] = session;
    if (id === undefined) return {};
    const raw = await response.text();
    let message: Rpc | undefined;
    if (response.headers.get('Content-Type')?.includes('text/event-stream')) {
      for (const event of raw.replace(/\r\n/g, '\n').split('\n\n')) {
        const data = event.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (data) {
          const candidate = JSON.parse(data) as Rpc;
          if (candidate.id === id) message = candidate;
        }
      }
    } else message = JSON.parse(raw) as Rpc;
    if (!message || message.id !== id || message.error || !message.result) throw failure();
    return message;
  }
  try {
    const initialized = await rpc('initialize', {protocolVersion: '2025-03-26', capabilities: {},
      clientInfo: {name: 'desearch-siyuan-plugin', version: '0.1.0'}}, 1);
    const protocol = initialized.result?.protocolVersion;
    if (typeof protocol !== 'string') throw failure();
    headers['MCP-Protocol-Version'] = protocol;
    await rpc('notifications/initialized');
    const reply = await rpc('tools/call', {name: 'search-api', arguments: {query: query.trim()}}, 2);
    if (reply.result?.isError) throw failure();
    return readSources(reply.result, key.trim());
  } catch {
    if (signal?.aborted) throw new SearchError('Search cancelled.');
    throw failure();
  }
}

export function readSources(result: unknown, key: string): Source[] {
  const clean = (text: string) => key ? text.split(key).join('[redacted]') : text;
  const found: Source[] = [];
  const seen = new Set<string>();
  function addResults(payload: unknown): void {
    if (!payload || typeof payload !== 'object' || !('results' in payload) || !Array.isArray(payload.results)) return;
    for (const item of payload.results) {
      if (found.length >= 20) break;
      if (typeof item?.title !== 'string' || !item.title.trim() || typeof item.url !== 'string') continue;
      let url: URL;
      try {url = new URL(item.url);} catch {continue;}
      // Do not transform credential-bearing URLs into clickable targets.
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (key && item.url.includes(key))) continue;
      if (seen.has(url.href)) continue;
      seen.add(url.href);
      const snippet = Array.isArray(item.highlights)
        ? item.highlights.filter((part: unknown) => typeof part === 'string').join(' ') : '';
      found.push({title: clean(item.title).slice(0, 500), url: url.href, snippet: clean(snippet).slice(0, 1200)});
    }
  }
  if (!result || typeof result !== 'object') return found;
  if ('structuredContent' in result) addResults(result.structuredContent);
  if ('content' in result && Array.isArray(result.content)) {
    for (const block of result.content) {
      if (block?.type !== 'text' || typeof block.text !== 'string') continue;
      try {addResults(JSON.parse(block.text));} catch { /* Ignore non-JSON text. */ }
    }
  }
  return found;
}
