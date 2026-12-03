import { z } from 'zod'
import sharp from 'sharp'
import type { PoolClient } from 'pg'
import { base } from '@/lib/base'
import { pool, Problem, settings, transaction } from './db'
import { audit, day, iso, uuid } from './booking'
export interface Admin {
  id: string
  role: 'owner' | 'manager'
}
export async function admin(req: Request): Promise<Admin> {
  const token = (req.headers.get('cookie') || '').match(/(?:^|;\s*)grsa_admin=([^;]+)/)?.[1]
  if (!token) throw new Problem('unauthorized', 401)
  const { url, key } = authConfig()
  const res = await fetch(url + '/auth/v1/user', {
    headers: { apikey: key, Authorization: 'Bearer ' + token },
    cache: 'no-store',
    signal: AbortSignal.timeout(7000),
  })
  if (!res.ok) throw new Problem('unauthorized', 401)
  const user = await res.json()
  const roles = await pool().query(
    'select user_id as id,role from studio.admins where user_id=$1',
    [uuid.parse(user.id)],
  )
  if (!roles.rowCount) throw new Problem('unauthorized', 403)
  return roles.rows[0]
}
function authConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, ''),
    key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Problem('offline', 503)
  return { url, key }
}
export function sessionCookie(token: string, age: number) {
  const origin = process.env.SITE_ORIGIN
  const loopback = origin && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)
  const secure = origin?.startsWith('https:') || (process.env.NODE_ENV === 'production' && !loopback)
  return (
    'grsa_admin=' +
    token +
    '; HttpOnly; Path=/api; SameSite=Strict; Max-Age=' +
    age +
    (secure ? '; Secure' : '')
  )
}
export async function login(input: unknown) {
  const value = z
      .object({ email: z.email().max(200), password: z.string().min(1).max(256) })
      .parse(input),
    { url, key } = authConfig()
  const res = await fetch(url + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
    cache: 'no-store',
    signal: AbortSignal.timeout(7000),
  })
  if (!res.ok) throw new Problem('unauthorized', 401)
  const data = await res.json()
  const r = await pool().query('select role from studio.admins where user_id=$1', [
    uuid.parse(data.user.id),
  ])
  if (!r.rowCount) throw new Problem('unauthorized', 403)
  return sessionCookie(data.access_token, Math.min(Number(data.expires_in), 3600))
}
const words = (min: number) =>
  z
    .object({
      sr: z.string().trim().min(min).max(500),
      hu: z.string().trim().min(min).max(500),
      en: z.string().trim().min(min).max(500),
    })
    .strict()
const integer = (lo: number, hi: number) => z.number().int().min(lo).max(hi)
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/)
const url = z.union([z.url({ protocol: /^https$/ }).max(500), z.literal('')])
const config = z
  .object({
    phone: z.string().regex(/^\+[\d ()-]{7,24}$/),
    email: z.email(),
    address: z.string().max(200),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    location_verified: z.boolean(),
    hours_verified: z.boolean(),
    calendar_mode: z.enum(['phone', 'internal', 'external']),
    external_url: url,
    approval: z.boolean(),
    lead_minutes: integer(0, 43200),
    horizon_days: integer(1, 365),
    step_minutes: integer(5, 120),
    cancel_hours: integer(0, 720),
    move_hours: integer(0, 720),
    allow_cancel: z.boolean(),
    allow_move: z.boolean(),
    notify_email: z.boolean(),
    notify_sms: z.boolean(),
    notify_owner: z.boolean(),
    reminders: z.boolean(),
    retention_days: integer(1, 3650),
  })
  .strict()
  .refine(
    (v) =>
      !v.location_verified ||
      (v.address.trim() !== '' && v.latitude !== null && v.longitude !== null),
  )
  .refine((v) => v.calendar_mode !== 'external' || !!v.external_url)
  .refine((v) => v.calendar_mode !== 'internal' || v.hours_verified)
const service = z
  .object({
    name: words(1),
    description: words(0),
    price: integer(0, 1000000),
    minutes: integer(5, 600),
    buffer_before: integer(0, 120),
    buffer_after: integer(0, 120),
    active: z.boolean(),
  })
  .strict()
const member = z
  .object({
    name: z.string().trim().min(1).max(90),
    active: z.boolean(),
    services: z.array(uuid).max(100),
  })
  .strict()
const hours = z
  .object({ staff_id: uuid.nullable(), weekday: integer(1, 7), opens: clock, closes: clock })
  .strict()
  .refine((v) => v.opens.slice(0, 5) < v.closes.slice(0, 5))
const holiday = z
  .object({ day, opens: clock.nullable(), closes: clock.nullable() })
  .strict()
  .refine((v) =>
    v.opens === null
      ? v.closes === null
      : v.closes !== null && v.opens.slice(0, 5) < v.closes.slice(0, 5),
  )
const block = z
  .object({ staff_id: uuid.nullable(), starts: iso, ends: iso, reason: z.string().max(200) })
  .strict()
  .refine((v) => Date.parse(v.starts) < Date.parse(v.ends))
const picture = z
  .object({
    kind: z.enum(['hero', 'gallery', 'logo', 'logo_dark', 'before', 'after']),
    category: z.enum(['haircuts', 'salon', 'details', 'team']),
    caption: words(1),
    published: z.boolean(),
    approved_source: z.string().trim().min(1).max(500),
    permission_note: z.string().trim().min(1).max(500),
    pair_id: uuid.nullable(),
    file: z.string().max(2750000).optional(),
  })
  .strict()
const adminTables = ['services', 'staff', 'hours', 'holidays', 'blocks', 'assets'] as const
export const tableName = z.enum(adminTables)
export async function adminState() {
  const db = pool(),
    [s, sv, staff, h, hday, b, a] = await Promise.all([
      settings(db),
      db.query("select * from studio.services order by name->>'sr'"),
      db.query(
        'select s.*,array(select service_id from studio.assignments where staff_id=s.id) services from studio.staff s order by name',
      ),
      db.query('select * from studio.hours order by weekday,opens'),
      db.query('select id,day::text,opens,closes from studio.holidays order by day desc'),
      db.query('select * from studio.blocks order by starts desc'),
      db.query(
        'select id,kind,category,caption,published,pair_id,approved_source,permission_note from studio.assets order by added_at desc',
      ),
    ])
  return {
    settings: s,
    services: sv.rows,
    staff: staff.rows,
    hours: h.rows,
    holidays: hday.rows,
    blocks: b.rows,
    assets: a.rows,
  }
}
async function saveRow(
  db: PoolClient,
  table: (typeof adminTables)[number],
  id: string | null,
  props: Record<string, unknown>,
) {
  // table and column names come only from the fixed schemas above.
  const keys = Object.keys(props),
    values = Object.values(props)
  const sql = id
    ? 'update studio.' +
      table +
      ' set ' +
      keys.map((key, i) => key + '=$' + (i + 1)).join(',') +
      ' where id=$' +
      (keys.length + 1) +
      ' returning id'
    : 'insert into studio.' +
      table +
      ' (' +
      keys.join(',') +
      ') values (' +
      keys.map((_, i) => '$' + (i + 1)).join(',') +
      ') returning id'
  const r = await db.query(sql, id ? [...values, id] : values)
  if (!r.rowCount) throw new Problem('missing', 404)
  return String(r.rows[0].id)
}
export async function edit(user: Admin, raw: unknown) {
  const { table, id, value, remove } = z
    .object({
      table: z.enum(['settings', ...adminTables]),
      id: uuid.nullable().optional(),
      value: z.unknown().optional(),
      remove: z.boolean().optional(),
    })
    .strict()
    .parse(raw)
  if (table === 'settings' && user.role !== 'owner') throw new Problem('unauthorized', 403)
  return transaction(async (db) => {
    if (table === 'settings') {
      const s = config.parse(value)
      if (s.calendar_mode === 'internal') {
        const prepared = await db.query(
          'select 1 from studio.assignments a join studio.staff b on b.id=a.staff_id and b.active join studio.services v on v.id=a.service_id and v.active join studio.hours h on h.staff_id=b.id join studio.hours w on w.staff_id is null and w.weekday=h.weekday and w.opens<h.closes and w.closes>h.opens limit 1',
        )
        if (!prepared.rowCount) throw new Problem('setup', 409)
      }
      await db.query('update studio.settings set data=$1', [{ ...base, ...s }])
      await audit(db, user.id, 'settings', null)
      return
    }
    if (remove) {
      if (!id) throw new Problem('invalid')
      if (table === 'services' || table === 'staff')
        await db.query('update studio.' + table + ' set active=false where id=$1', [id])
      else await db.query('delete from studio.' + table + ' where id=$1', [id])
      await audit(db, user.id, 'remove ' + table, id)
      return
    }
    let key: string
    if (table === 'staff') {
      const { services, ...row } = member.parse(value)
      key = await saveRow(db, table, id ?? null, row)
      await db.query('delete from studio.assignments where staff_id=$1', [key])
      await db.query(
        'insert into studio.assignments select $1,x from unnest($2::uuid[]) x on conflict do nothing',
        [key, services],
      )
    } else if (table === 'assets') {
      const { file, ...row } = picture.parse(value)
      let image: Buffer | undefined
      if (file) {
        try {
          const source = Buffer.from(file, 'base64')
          const transformer = sharp(source, { limitInputPixels: 24000000 })
          const meta = await transformer.metadata()
          if (!['jpeg', 'png', 'webp', 'avif', 'heif'].includes(meta.format ?? '')) throw Error()
          image = await transformer
            .rotate()
            .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 84 })
            .toBuffer()
        } catch {
          throw new Problem('invalid')
        }
      }
      if (!id && !image) throw new Problem('invalid')
      key = await saveRow(db, table, id ?? null, { ...row, ...(image ? { image } : {}) })
    } else if (table === 'blocks') {
      const row = block.parse(value)
      const busy = await db.query(
        "select 1 from studio.appointments where ($1::uuid is null or staff_id=$1) and status in ('pending','confirmed') and tstzrange(busy_from,busy_to,'[)') && tstzrange($2,$3,'[)') limit 1",
        [row.staff_id, row.starts, row.ends],
      )
      if (busy.rowCount) throw new Problem('unavailable', 409)
      key = await saveRow(db, table, id ?? null, row)
    } else if (table === 'hours') {
      const row = hours.parse(value)
      const overlap = await db.query(
        'select 1 from studio.hours where staff_id is not distinct from $1 and weekday=$2 and opens<$4::time and closes>$3::time and id is distinct from $5',
        [row.staff_id, row.weekday, row.opens, row.closes, id ?? null],
      )
      if (overlap.rowCount) throw new Problem('unavailable', 409)
      key = await saveRow(db, table, id ?? null, row)
    } else
      key = await saveRow(
        db,
        table,
        id ?? null,
        table === 'services' ? service.parse(value) : holiday.parse(value),
      )
    await audit(db, user.id, 'save ' + table, key)
  }, true)
}
export async function calendar(from: string, to: string) {
  if (to < from || (Date.parse(to) - Date.parse(from)) / 86400000 > 93) throw new Problem('invalid')
  return (
    await pool().query(
      "select id,service_id,staff_id,name,barber,starts,ends,busy_from,busy_to,status,price,customer_name,phone,email,note from studio.appointments where starts>=($1::date::timestamp at time zone 'Europe/Belgrade') and starts<(($2::date+1)::timestamp at time zone 'Europe/Belgrade') order by starts",
      [from, to],
    )
  ).rows
}
