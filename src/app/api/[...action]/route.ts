import { z } from 'zod'
import type { NextRequest } from 'next/server'
import { admin, adminState, calendar, edit, login, sessionCookie } from '@/server/admin'
import {
  available,
  book,
  change,
  createInput,
  day,
  getAppointment,
  iso,
  uuid,
} from '@/server/booking'
import { limit, pool, Problem, same, tokenId } from '@/server/db'
import { processNotices } from '@/server/notices'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const endpoint = (req: Request) => new URL(req.url).pathname.replace(/^\/api\//, '')
function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', ...headers },
  })
}
function errorResponse(e: unknown) {
  if (e instanceof Problem) return json({ error: e.code }, e.status)
  if (e instanceof z.ZodError || e instanceof SyntaxError) return json({ error: 'invalid' }, 400)
  const code = (e as { code?: string })?.code
  if (code && ['23P01', '23505', '23503', '23514', '40P01', '40001'].includes(code))
    return json({ error: 'unavailable' }, 409)
  console.error('Studio request failed', code || 'unavailable')
  return json({ error: 'offline' }, 503)
}
async function body(req: Request, max: number): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    throw new Problem('invalid', 415)
  const reader = req.body?.getReader()
  if (!reader) throw new Problem('invalid')
  const parts: Uint8Array[] = []
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      throw new Problem('invalid', 413)
    }
    parts.push(value)
  }
  return z.record(z.string(), z.unknown()).parse(JSON.parse(Buffer.concat(parts).toString('utf8')))
}
function sameOrigin(req: Request) {
  const expected = process.env.SITE_ORIGIN
    ? new URL(process.env.SITE_ORIGIN).origin
    : new URL(req.url).origin
  if (req.headers.get('origin') !== expected) throw new Problem('origin', 403)
}
export async function GET(req: NextRequest) {
  try {
    const path = endpoint(req),
      p = new URL(req.url).searchParams
    if (path === 'cron') {
      const secret = process.env.CRON_SECRET
      if (!secret || !same(req.headers.get('authorization') || '', 'Bearer ' + secret))
        throw new Problem('unauthorized', 401)
      return json(await processNotices())
    }
    if (path === 'slots/next') {
      await limit(req, 'slots-next', 120)
      const result = await pool().query(`
        select next.starts from studio.settings cfg
        cross join generate_series(0, least(365, coalesce((cfg.data->>'horizon_days')::int,45))) n
        cross join lateral (select starts from studio.slots($1,$2,
          (now() at time zone 'Europe/Belgrade')::date+n) order by starts limit 1) next
        order by n limit 1`, [uuid.parse(p.get('service')), uuid.parse(p.get('staff'))])
      return json(result.rows[0]?.starts ?? null)
    }
    if (path === 'slots') {
      await limit(req, 'slots', 600)
      return json(
        await available(
          pool(),
          uuid.parse(p.get('service')),
          uuid.parse(p.get('staff')),
          day.parse(p.get('day')),
        ),
      )
    }
    if (path.startsWith('admin/')) {
      const user = await admin(req)
      if (path === 'admin/state') return json({ ...(await adminState()), role: user.role })
      if (path === 'admin/calendar') {
        const from = day.parse(p.get('from')),
          to = day.parse(p.get('to')),
          rows = await calendar(from, to)
        const stats = await pool().query('select studio.analytics($1,$2) metrics', [from, to])
        return json({ rows, metrics: stats.rows[0].metrics })
      }
      if (path === 'admin/slots')
        return json(
          await available(
            pool(),
            uuid.parse(p.get('service')),
            uuid.parse(p.get('staff')),
            day.parse(p.get('day')),
            p.has('ignore') ? uuid.parse(p.get('ignore')) : null,
            true,
          ),
        )
    }
    throw new Problem('missing', 404)
  } catch (e) {
    return errorResponse(e)
  }
}
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req)
    const path = endpoint(req)
    if (path === 'admin/logout')
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) })
    if (path === 'admin/login') {
      await limit(req, 'login', 15)
      return json({ ok: true }, 200, { 'Set-Cookie': await login(await body(req, 4000)) })
    }
    if (path.startsWith('admin/')) {
      const user = await admin(req)
      const data = await body(req, path === 'admin/edit' ? 2800000 : 12000)
      if (path === 'admin/edit') {
        await edit(user, data)
        return json({ ok: true })
      }
      if (path === 'admin/book') return json(await book(createInput.parse(data), user.id), 201)
      if (path === 'admin/change')
        return json(
          await change(
            uuid.parse(data.id),
            z
              .enum(['move', 'confirmed', 'cancelled', 'completed', 'no_show', 'pending'])
              .parse(data.action),
            data.starts ? iso.parse(data.starts) : undefined,
            user.id,
          ),
        )
      throw new Problem('missing', 404)
    }
    if (path === 'book') {
      await limit(req, 'book', 35)
      return json(await book(createInput.parse(await body(req, 9000))), 201)
    }
    if (path.startsWith('manage/')) {
      await limit(req, 'manage', 200)
      const data = await body(req, 4500),
        id = tokenId(z.string().max(120).parse(data.token))
      if (path === 'manage/get') return json(await getAppointment(pool(), id))
      if (path === 'manage/slots') {
        const a = await getAppointment(pool(), id)
        if (!a.canMove) throw new Problem('policy', 409)
        return json(await available(pool(), a.service_id, a.staff_id, day.parse(data.day), id))
      }
      if (path === 'manage/cancel') return json(await change(id, 'cancelled', undefined, null))
      if (path === 'manage/move')
        return json(await change(id, 'move', iso.parse(data.starts), null))
    }
    throw new Problem('missing', 404)
  } catch (e) {
    return errorResponse(e)
  }
}
