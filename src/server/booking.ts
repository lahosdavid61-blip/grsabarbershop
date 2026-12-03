import { z } from 'zod'
import type { PoolClient } from 'pg'
import { manageToken, Problem, settings, transaction } from './db'
import { localDay, type Settings, type Status } from '@/lib/types'
export const uuid = z.uuid()
export const iso = z.iso.datetime({ offset: true })
export const day = z.iso.date()
export const createInput = z
  .object({
    requestKey: uuid,
    service: uuid,
    staff: uuid,
    starts: iso,
    name: z.string().trim().min(2).max(90),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d ()-]{7,24}$/)
      .refine((v) => v.replace(/\D/g, '').length >= 7),
    email: z.union([z.email().max(200), z.literal('')]).default(''),
    note: z.string().trim().max(500).default(''),
    lang: z.enum(['sr', 'hu', 'en']),
    consent: z.literal(true),
    website: z.literal('').default(''),
  })
  .strict()
export async function available(
  db: Pick<PoolClient, 'query'>,
  service: string,
  staff: string,
  date: string,
  ignore: string | null = null,
  manual = false,
): Promise<string[]> {
  if (manual && (await settings(db)).calendar_mode === 'external') return []
  const r = await db.query('select starts from studio.slots($1,$2,$3,$4,$5)', [
    service,
    staff,
    date,
    ignore,
    manual,
  ])
  return r.rows.map((v) => new Date(v.starts).toISOString())
}
async function validateSlot(
  db: PoolClient,
  service: string,
  staff: string,
  start: string,
  ignore: string | null,
  manual: boolean,
) {
  const iso = new Date(start).toISOString()
  if (!(await available(db, service, staff, localDay(iso), ignore, manual)).includes(iso))
    throw new Problem('unavailable', 409)
}
export async function getAppointment(db: Pick<PoolClient, 'query'>, id: string, withToken = false) {
  const r = await db.query(
    'select id,service_id,staff_id,name,barber,price,starts,ends,status from studio.appointments where id=$1',
    [id],
  )
  if (!r.rowCount) throw new Problem('invalidLink', 404)
  const a = r.rows[0],
    s = await settings(db),
    active = ['pending', 'confirmed'].includes(a.status),
    hours = (+new Date(a.starts) - Date.now()) / 3600000
  return {
    ...a,
    canCancel: active && s.allow_cancel && hours >= s.cancel_hours,
    canMove: active && s.allow_move && s.calendar_mode === 'internal' && hours >= s.move_hours,
    ...(withToken ? { token: manageToken(id) } : {}),
  }
}
export async function enqueue(db: PoolClient, id: string, event: string, s: Settings) {
  await db.query(
    "update studio.notices set state='superseded' where appointment_id=$1 and state='queued' and event='reminder'",
    [id],
  )
  const channels = [
    ...(s.notify_email ? ['email'] : []),
    ...(s.notify_sms ? ['sms'] : []),
    ...(s.notify_owner ? ['owner'] : []),
  ]
  for (const c of channels) {
    await db.query(
      'insert into studio.notices(appointment_id,event,channel,version_at) select id,$2,$3,updated_at from studio.appointments where id=$1 on conflict do nothing',
      [id, event, c],
    )
    if (s.reminders && c !== 'owner')
      await db.query(
        "insert into studio.notices(appointment_id,event,channel,version_at,deliver_at) select id,'reminder',$2,updated_at,starts-interval '24 hours' from studio.appointments where id=$1 and status='confirmed' and starts>now()+interval '24 hours' on conflict do nothing",
        [id, c],
      )
  }
}
export async function book(input: z.infer<typeof createInput>, actor: string | null = null) {
  return transaction(async (db) => {
    const existing = (
      await db.query(
        'select id,service_id,staff_id,starts,phone from studio.appointments where request_key=$1',
        [input.requestKey],
      )
    ).rows[0]
    if (existing) {
      if (
        existing.service_id !== input.service ||
        existing.staff_id !== input.staff ||
        existing.phone !== input.phone ||
        +new Date(existing.starts) !== +new Date(input.starts)
      )
        throw new Problem('unavailable', 409)
      return getAppointment(db, existing.id, true)
    }
    const s = await settings(db)
    if (s.calendar_mode === 'external' || (!actor && s.calendar_mode !== 'internal'))
      throw new Problem('offline', 503)
    await validateSlot(db, input.service, input.staff, input.starts, null, Boolean(actor))
    const r = await db.query(
      'insert into studio.appointments(request_key,service_id,staff_id,name,barber,price,starts,ends,busy_from,busy_to,customer_name,phone,email,note,lang,status) select $1,v.id,b.id,v.name,b.name,v.price,$4::timestamptz,$4::timestamptz+make_interval(mins=>v.minutes),$4::timestamptz-make_interval(mins=>v.buffer_before),$4::timestamptz+make_interval(mins=>v.minutes+v.buffer_after),$5,$6,$7,$8,$9,$10 from studio.services v cross join studio.staff b where v.id=$2 and b.id=$3 returning id',
      [
        input.requestKey,
        input.service,
        input.staff,
        input.starts,
        input.name,
        input.phone,
        input.email,
        input.note,
        input.lang,
        s.approval && !actor ? 'pending' : 'confirmed',
      ],
    )
    const id = r.rows[0].id
    await enqueue(db, id, 'created', s)
    await audit(db, actor, 'book', id)
    return getAppointment(db, id, true)
  }, true)
}
export async function audit(
  db: PoolClient,
  actor: string | null,
  action: string,
  id: string | null,
) {
  await db.query('insert into studio.audit(actor,action,subject) values($1,$2,$3)', [
    actor,
    action,
    id,
  ])
}
export async function change(
  id: string,
  action: 'move' | Status,
  start: string | undefined,
  actor: string | null,
) {
  return transaction(async (db) => {
    const a = await getAppointment(db, id),
      s = await settings(db)
    if (a.status === action && (actor || action === 'cancelled')) return a
    if (
      !actor &&
      ((action === 'cancelled' && !a.canCancel) ||
        (action === 'move' && !a.canMove) ||
        !['cancelled', 'move'].includes(action))
    )
      throw new Problem('policy', 409)
    if (!['confirmed', 'pending'].includes(a.status)) throw new Problem('policy', 409)
    if (action === 'move') {
      if (!start) throw new Problem('invalid')
      if (Date.parse(start) === new Date(a.starts).getTime()) return a
      await validateSlot(db, a.service_id, a.staff_id, start, id, !!actor)
      await db.query(
        'update studio.appointments a set starts=$2::timestamptz,ends=$2::timestamptz+make_interval(mins=>s.minutes),busy_from=$2::timestamptz-make_interval(mins=>s.buffer_before),busy_to=$2::timestamptz+make_interval(mins=>s.minutes+s.buffer_after),updated_at=clock_timestamp() from studio.services s where a.id=$1 and s.id=a.service_id',
        [id, start],
      )
    } else {
      await db.query(
        'update studio.appointments set status=$2,updated_at=clock_timestamp() where id=$1',
        [id, action],
      )
    }
    await enqueue(db, id, action, s)
    await audit(db, actor, action, id)
    return getAppointment(db, id)
  }, true)
}
