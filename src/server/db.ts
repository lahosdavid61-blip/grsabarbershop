import 'server-only'
import { Pool, type PoolClient } from 'pg'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { base, publishedHours } from '@/lib/base'
import type { Settings, Studio } from '@/lib/types'
export class Problem extends Error {
  constructor(
    public code: string,
    public status = 400,
  ) {
    super(code)
  }
}
const globalDb = globalThis as typeof globalThis & { grsaPool?: Pool }
export function pool() {
  if (!process.env.DATABASE_URL) throw new Problem('offline', 503)
  return (globalDb.grsaPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 4500,
    idleTimeoutMillis: 15000,
  }))
}
export async function transaction<T>(fn: (db: PoolClient) => Promise<T>, lock = false) {
  const db = await pool().connect()
  try {
    await db.query('begin')
    if (lock) await db.query('select studio.calendar_lock()')
    const value = await fn(db)
    await db.query('commit')
    return value
  } catch (error) {
    await db.query('rollback')
    throw error
  } finally {
    db.release()
  }
}
export function signature(data: string) {
  const key = process.env.STUDIO_SECRET
  if (!key || key.length < 32) throw new Problem('offline', 503)
  return createHmac('sha256', key).update(data).digest('base64url')
}
export function same(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
export function manageToken(id: string) {
  return id + '.' + signature('manage:v1:' + id)
}
export function tokenId(token: string) {
  const [id] = token.split('.')
  if (!/^[0-9a-f-]{36}$/i.test(id) || !same(token, manageToken(id)))
    throw new Problem('invalidLink', 404)
  return id
}
export async function limit(req: Request, bucket: string, max: number, minutes = 15) {
  const ip = process.env.VERCEL
    ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'shared'
    : 'shared'
  const key = signature('limit:' + bucket + ':' + ip)
  const r = await pool().query(
    'insert into studio.rate_limits as l values($1,1,now()+make_interval(mins=>$2)) on conflict(key) do update set hits=case when l.expires<=now() then 1 else l.hits+1 end, expires=case when l.expires<=now() then excluded.expires else l.expires end returning hits',
    [key, minutes],
  )
  if (r.rows[0].hits > max) throw new Problem('rate', 429)
}
export async function settings(db: Pick<PoolClient, 'query'> = pool()): Promise<Settings> {
  const r = await db.query('select data from studio.settings')
  return { ...base, ...r.rows[0]?.data }
}
export async function studioData(): Promise<Studio> {
  const previewCalendar = process.env.GRSA_PREVIEW_CALENDAR === '1'
  const fallback = {
    previewCalendar,
    settings: { ...base, hours_verified: true },
    services: [],
    staff: [],
    hours: publishedHours,
    holidays: [],
    assets: [],
  }
  if (!process.env.DATABASE_URL) return fallback
  try {
    const db = pool()
    const [s, sv, staff, hours, holidays, assets] = await Promise.all([
      settings(db),
      db.query("select * from studio.services where active order by name->>'sr'"),
      db.query(
        'select s.*,array(select service_id from studio.assignments where staff_id=s.id) services from studio.staff s where active order by s.name',
      ),
      db.query('select * from studio.hours order by weekday,opens'),
      db.query(
        "select id,day::text,opens,closes from studio.holidays where day>=(now() at time zone 'Europe/Belgrade')::date order by day",
      ),
      db.query(
        'select id,kind,category,caption,pair_id,published from studio.assets where published order by added_at desc',
      ),
    ])
    if (!s.location_verified) {
      s.address = base.address
      s.latitude = null
      s.longitude = null
    }
    if (!process.env.STUDIO_SECRET || process.env.STUDIO_SECRET.length < 32) {
      if (s.calendar_mode === 'internal') s.calendar_mode = 'phone'
    }
    return {
      previewCalendar,
      settings: { ...s, hours_verified: true },
      services: sv.rows,
      staff: staff.rows,
      hours: s.hours_verified ? hours.rows.filter((h) => h.staff_id === null) : publishedHours,
      holidays: s.hours_verified ? holidays.rows : [],
      assets: assets.rows,
    }
  } catch {
    console.error('Studio data unavailable')
    return fallback
  }
}
