// Run in the disposable CI Compose project, using the same local API as a preview visitor.
import assert from 'node:assert/strict'
import { URLSearchParams } from "node:url"
import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import pg from 'pg'
const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
try {
  assert.equal((await db.query('select current_database() db')).rows[0].db, 'grsa_preview')
  const { staff_id: staff, service_id: service } = (await db.query('select * from studio.assignments')).rows[0]
  const origin = process.env.SITE_ORIGIN
  const url = new URL('/api/slots/next', origin)
  url.search = new URLSearchParams({ staff, service })
  const next = await fetch(url)
  assert.equal(next.status, 200)
  const starts = await next.json()
  assert.ok(starts)
  if (process.argv.includes('--check')) {
    assert.notEqual(starts, await readFile('/tmp/grsa-smoke-slot', 'utf8'))
    assert.equal((await db.query('select count(*)::int n from studio.appointments')).rows[0].n, 1)
    assert.equal((await db.query('select count(*)::int n from studio.hours')).rows[0].n, 12)
  } else {
    assert.match(await (await fetch(origin + '/hu/book')).text(), /Próbafoglalás/)
    const submit = () => fetch(origin + '/api/book', { method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ requestKey: randomUUID(), service, staff, starts, name: 'Preview guest',
        phone: '000000000', lang: 'en', consent: true }) })
    const responses = await Promise.all([submit(), submit()])
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 409])
    await writeFile('/tmp/grsa-smoke-slot', starts)
  }
} finally {
  await db.end()
}
