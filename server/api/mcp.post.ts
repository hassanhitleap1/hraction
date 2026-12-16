// Read-only public MCP endpoint. It exposes only public discovery documents.
export default defineEventHandler(async (event) => {
  const body = await readBody<{ jsonrpc?: string, id?: string | number | null, method?: string, params?: Record<string, unknown> }>(event)
  if (body?.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    setResponseStatus(event, 400)
    return { jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32600, message: 'Invalid Request' } }
  }

  const result = body.method === 'notifications/initialized'
    ? {}
    : body.method === 'initialize'
    ? { protocolVersion: '2025-06-18', capabilities: { resources: {} }, serverInfo: { name: 'action-group-employee-portal', version: '1.0.0', title: 'Action Group Employee Portal' } }
    : body.method === 'ping'
      ? {}
      : body.method === 'resources/list'
        ? { resources: [{ uri: 'https://hr.actionmobileb2b.io/llms.txt', name: 'Agent guide', description: 'Public pages and a summary of the Action Group employee portal.', mimeType: 'text/plain' }] }
        : body.method === 'resources/read' && body.params?.uri === 'https://hr.actionmobileb2b.io/llms.txt'
          ? { contents: [{ uri: 'https://hr.actionmobileb2b.io/llms.txt', mimeType: 'text/plain', text: '# Action Group Employee Portal\n\n> Official employee portal for Action Group.\n\n## Public pages\n- [Home](https://hr.actionmobileb2b.io/)\n- [About](https://hr.actionmobileb2b.io/about)\n- [Contact](https://hr.actionmobileb2b.io/contact)\n- [Privacy](https://hr.actionmobileb2b.io/privacy)\n- [Terms](https://hr.actionmobileb2b.io/terms)' }] }
          : body.method === 'tools/list' || body.method === 'prompts/list'
            ? body.method === 'tools/list' ? { tools: [] } : { prompts: [] }
            : null

  if (result === null) {
    return { jsonrpc: '2.0', id: body.id ?? null, error: { code: -32601, message: 'Method not found' } }
  }
  if (body.id === undefined) {
    setResponseStatus(event, 202)
    return null
  }
  return { jsonrpc: '2.0', id: body.id, result }
})
