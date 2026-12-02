import pg from 'pg'
export const ids = {
  service: '00000000-1111-4111-8111-000000000001',
  staff: '00000000-1111-4111-8111-000000000002',
  owner: '00000000-1111-4111-8111-000000000003',
}
export function testPool() {
  const raw = process.env.DATABASE_URL ?? ''
  if (
    !raw ||
    new URL(raw).pathname !== '/studio_test' ||
    !['localhost', '127.0.0.1'].includes(new URL(raw).hostname)
  )
    throw Error('Integration tests require an isolated local database named studio_test.')
  return new pg.Pool({ connectionString: raw })
}
export async function seed(db) {
  const svc = { sr: 'Test usluga', hu: 'Teszt szolgáltatás', en: 'Test service' }
  await db.query(
    'insert into studio.services(id,name,description,price,minutes,buffer_before,buffer_after,active) values($1,$2,$2,1500,30,0,15,true)',
    [ids.service, svc],
  )
  await db.query('insert into studio.staff values($1,$2,true)', [ids.staff, 'Test barber'])
  await db.query('insert into studio.assignments values($1,$2)', [ids.staff, ids.service])
  await db.query(
    "insert into studio.hours(staff_id,weekday,opens,closes) select staff,day,'08:00','18:00' from unnest(array[null::uuid,$1]) staff cross join generate_series(1,7) day",
    [ids.staff],
  )
  await db.query('update studio.settings set data=$1', [
    {
      hours_verified: true,
      calendar_mode: 'internal',
      approval: false,
      lead_minutes: 0,
      horizon_days: 365,
      step_minutes: 15,
      allow_cancel: true,
      allow_move: true,
      cancel_hours: 0,
      move_hours: 0,
    },
  ])
  await db.query("insert into studio.admins values($1,'owner') on conflict do nothing", [ids.owner])
}
export async function clean(db) {
  await db.query('delete from studio.appointments where staff_id=$1', [ids.staff])
  await db.query('delete from studio.blocks where staff_id=$1', [ids.staff])
  await db.query(
    "delete from studio.hours where staff_id=$1 or (staff_id is null and opens='08:00' and closes='18:00')",
    [ids.staff],
  )
  await db.query('delete from studio.staff where id=$1', [ids.staff])
  await db.query('delete from studio.services where id=$1', [ids.service])
  await db.query('delete from studio.admins where user_id=$1', [ids.owner])
  await db.query("update studio.settings set data='{}'")
}
