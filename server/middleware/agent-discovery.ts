export default defineEventHandler((event) => {
  const path = event.path.split('?')[0]
  const links = ['<https://hr.actionmobileb2b.io/llms.txt>; rel="describedby"; type="text/plain"']
  if (path === '/') links.push('<https://hr.actionmobileb2b.io/>; rel="alternate"; type="text/markdown"')
  if (path === '/') links.push('<https://hr.actionmobileb2b.io/>; rel="canonical"')
  setHeader(event, 'Link', links.join(', '))

  if (path === '/.well-known/mcp/server-card.json') {
    setHeader(event, 'Access-Control-Allow-Origin', '*')
    setHeader(event, 'Access-Control-Allow-Methods', 'GET')
    setHeader(event, 'Access-Control-Allow-Headers', 'Content-Type')
    setHeader(event, 'Cache-Control', 'public, max-age=3600')
  }

  const accept = getRequestHeader(event, 'accept') || ''
  if ((path === '/' || path === '/welcome') && accept.toLowerCase().includes('text/markdown')) {
    setHeader(event, 'Content-Type', 'text/markdown; charset=utf-8')
    setHeader(event, 'Vary', 'Accept')
    return send(event, '# Action Group Employee Portal\n\n> Official employee portal for Action Group in Jordan. Employees can manage leave, vacations, salary advances, attendance, payroll details, and announcements.\n\n## Public pages\n- [About Action Group](https://hr.actionmobileb2b.io/about)\n- [Contact](https://hr.actionmobileb2b.io/contact)\n- [Privacy policy](https://hr.actionmobileb2b.io/privacy)\n- [Terms of use](https://hr.actionmobileb2b.io/terms)\n- [Employee login](https://hr.actionmobileb2b.io/login)')
  }
})
