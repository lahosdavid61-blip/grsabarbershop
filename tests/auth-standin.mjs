// Test process only. The application always uses its normal Auth HTTP interface.
import { createServer } from 'node:http'
import { ids } from './fixtures.mjs'
const allowed = 'local-fixture-access'
createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  res.setHeader('content-type', 'application/json')
  if (
    req.url === '/auth/v1/token?grant_type=password' &&
    req.method === 'POST' &&
    JSON.parse(raw).password === 'local-test-pass'
  )
    return res.end(
      JSON.stringify({ access_token: allowed, expires_in: 3600, user: { id: ids.owner } }),
    )
  if (req.url === '/auth/v1/user' && req.headers.authorization === 'Bearer ' + allowed)
    return res.end(JSON.stringify({ id: ids.owner }))
  if (req.url === '/ready') return res.end('{}')
  res.writeHead(401)
  res.end('{}')
}).listen(54321, '127.0.0.1')
