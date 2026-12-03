// Only the private Codespaces calendar receives the demonstration service and schedule.
import { readFile, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import pg from 'pg'

const url = new URL(process.env.DATABASE_URL)
if (process.env.GRSA_PREVIEW_CALENDAR !== '1' || url.pathname !== '/grsa_preview' ||
    url.hostname !== 'localhost' || url.username !== 'preview' ||
    url.searchParams.get('host') !== '/var/run/postgresql' || [...url.searchParams].length !== 1) {
  throw Error('Expected the isolated Codespaces database on its local socket.')
}
await import('../scripts/migrate.mjs')
try {
  await writeFile('.grsa-preview-key', randomBytes(48).toString('hex'), { mode: 0o600, flag: 'wx' })
} catch (error) {
  if (error.code !== 'EEXIST') throw error
}
const profile = JSON.parse(await readFile(new URL('../src/data/business.json', import.meta.url), 'utf8'))
const db = new pg.Client({ connectionString: url.href })
await db.connect()
try {
  await db.query('begin')
  await db.query('select studio.calendar_lock()')
  await db.query('create table if not exists studio.preview_init (id boolean primary key check(id))')
  const initialized = await db.query('insert into studio.preview_init values (true) on conflict do nothing returning id')
  if (initialized.rowCount) {
    const service = await db.query(
      'insert into studio.services(name,description,price,minutes,active) values ($1,$2,0,30,true) returning id',
      [{ sr: 'Probno šišanje', hu: 'Próbahajvágás', en: 'Trial haircut' }, { sr: '', hu: '', en: '' }])
    const staff = await db.query("insert into studio.staff(name,active) values ('Grša · Demo',true) returning id")
    await db.query('insert into studio.assignments values ($1,$2)', [staff.rows[0].id, service.rows[0].id])
    for (let day = 1; day <= 6; day++) {
      const [open, close] = day === 6 ? profile.weeklyHours.value.saturday : profile.weeklyHours.value.weekdays
      await db.query('insert into studio.hours(staff_id,weekday,opens,closes) values(null,$1,$2,$3),($4,$1,$2,$3)',
        [day, open, close, staff.rows[0].id])
    }
    await db.query('update studio.settings set data=data || $1::jsonb', [{
      calendar_mode: 'internal', hours_verified: true, approval: false,
      allow_cancel: true, allow_move: true, cancel_hours: 0, move_hours: 0,
      notify_email: false, notify_sms: false, notify_owner: false, reminders: false,
    }])
  }
  await db.query('commit')
} catch (error) {
  await db.query('rollback')
  throw error
} finally {
  await db.end()
}
