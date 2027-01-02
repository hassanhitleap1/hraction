const portalResources = [
  {
    uri: 'https://hr.actionmobileb2b.io/',
    name: 'home',
    title: 'Action Group employee portal',
    description: 'Public overview of the employee portal.',
    mimeType: 'text/markdown',
    text: '# Action Group Employee Portal\n\nThe official employee portal for Action Group in Jordan. Employees can manage leave, vacations, salary advances, attendance, payroll details, and announcements.\n\n- [About](https://hr.actionmobileb2b.io/about)\n- [Contact](https://hr.actionmobileb2b.io/contact)\n- [Privacy](https://hr.actionmobileb2b.io/privacy)\n- [Terms](https://hr.actionmobileb2b.io/terms)',
  },
  {
    uri: 'https://hr.actionmobileb2b.io/about',
    name: 'about',
    title: 'About Action Group',
    description: 'About the employee portal and the group companies represented in it.',
    mimeType: 'text/markdown',
    text: '# About Action Group\n\nThis is the Action Group employee portal. Employees can manage leave, vacation, salary advance, attendance, payroll details, and announcements. The group companies featured in this portal are Action Express, Action Media, Action Mobile, and Action Website.',
  },
  {
    uri: 'https://hr.actionmobileb2b.io/contact',
    name: 'contact',
    title: 'Contact',
    description: 'How employees can contact Human Resources through their organization.',
    mimeType: 'text/markdown',
    text: '# Contact Action Group\n\nFor questions about your employee account, contact the Human Resources department through your organization.',
  },
  {
    uri: 'https://hr.actionmobileb2b.io/privacy',
    name: 'privacy',
    title: 'Privacy policy',
    description: 'Privacy information for the employee portal.',
    mimeType: 'text/markdown',
    text: '# Privacy policy\n\nRead the privacy policy at https://hr.actionmobileb2b.io/privacy. It describes the employee data used by the portal and how it is handled.',
  },
  {
    uri: 'https://hr.actionmobileb2b.io/terms',
    name: 'terms',
    title: 'Terms of use',
    description: 'Terms for authorized use of the employee portal.',
    mimeType: 'text/markdown',
    text: '# Terms of Use\n\nThis portal is for authorized Action Group employees. Use your own account and access only information you are permitted to view. Follow your organization’s policies when submitting requests or handling employee information. Access may be suspended or changed by the organization. For questions, contact Human Resources through your organization.',
  },
  {
    uri: 'https://hr.actionmobileb2b.io/llms.txt',
    name: 'agent-guide',
    title: 'Agent guide',
    description: 'Index of public pages and a summary of the portal.',
    mimeType: 'text/plain',
    text: '# Action Group Employee Portal\n\n> Official employee portal for Action Group in Jordan. Employees can manage leave, vacations, salary advances, attendance, payroll details, and announcements.\n\n## Public pages\n- [About Action Group](https://hr.actionmobileb2b.io/about)\n- [Contact](https://hr.actionmobileb2b.io/contact)\n- [Privacy policy](https://hr.actionmobileb2b.io/privacy)\n- [Terms of use](https://hr.actionmobileb2b.io/terms)\n- [Employee login](https://hr.actionmobileb2b.io/login)',
  },
]

export default defineEventHandler(async (event) => {
  setHeader(event, 'Access-Control-Allow-Origin', '*')
  setHeader(event, 'Access-Control-Allow-Methods', 'POST, OPTIONS')
  setHeader(event, 'Access-Control-Allow-Headers', 'Content-Type, Accept')
  setHeader(event, 'Cache-Control', 'no-store')

  if (event.method === 'OPTIONS') {
    setResponseStatus(event, 204)
    return ''
  }
  if (event.method !== 'POST') {
    setHeader(event, 'Allow', 'POST, OPTIONS')
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  }

  const request = await readBody<{ jsonrpc?: string, id?: string | number | null, method?: string, params?: Record<string, unknown> }>(event)
  const hasId = Object.hasOwn(request ?? {}, 'id')
  if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON-RPC request' })
  }
  if (!hasId) {
    setResponseStatus(event, 202)
    return ''
  }

  let result: unknown
  if (request.method === 'initialize') {
    const requestedVersion = request.params?.protocolVersion
    if (requestedVersion !== '2025-06-18') {
      return { jsonrpc: '2.0', id: request.id, error: { code: -32602, message: 'Unsupported protocol version; this server supports 2025-06-18.' } }
    }
    result = {
      protocolVersion: '2025-06-18',
      capabilities: { resources: {} },
      serverInfo: { name: 'action-group/action-hr-public', title: 'Action HR public information', version: '1.0.0' },
      instructions: 'This is a read-only public information server. It exposes public portal information, contact guidance, privacy policy, terms, and agent guidance. It does not expose employee records or perform actions.',
    }
  }
  else if (request.method === 'ping') {
    result = {}
  }
  else if (request.method === 'resources/list') {
    result = { resources: portalResources.map(({ text: _text, ...resource }) => resource) }
  }
  else if (request.method === 'resources/read') {
    const uri = request.params?.uri
    const resource = portalResources.find(item => item.uri === uri)
    if (!resource) {
      return { jsonrpc: '2.0', id: request.id, error: { code: -32602, message: 'Unknown resource URI.' } }
    }
    result = { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text: resource.text }] }
  }
  else {
    return { jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Method not found.' } }
  }

  return { jsonrpc: '2.0', id: request.id, result }
})
