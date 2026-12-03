import { manageToken, pool, settings, transaction } from './db'
import { locale, zone, type Lang } from '@/lib/types'
const titles = {
  sr: {
    created: 'Vaš termin',
    move: 'Promena termina',
    pending: 'Zahtev je primljen',
    confirmed: 'Termin je potvrđen',
    cancelled: 'Termin je otkazan',
    completed: 'Termin je završen',
    no_show: 'Dolazak nije evidentiran',
    reminder: 'Podsetnik za termin',
    manage: 'Upravljajte terminom',
  },
  hu: {
    created: 'Foglalásod',
    move: 'Új időpont',
    pending: 'A kérésed beérkezett',
    confirmed: 'Időpontod visszaigazolva',
    cancelled: 'Időpont lemondva',
    completed: 'Az időpont lezárult',
    no_show: 'Nem jelentél meg',
    reminder: 'Időpont-emlékeztető',
    manage: 'Foglalás kezelése',
  },
  en: {
    created: 'Your appointment',
    move: 'Appointment rescheduled',
    pending: 'Request received',
    confirmed: 'Appointment confirmed',
    cancelled: 'Appointment cancelled',
    completed: 'Appointment completed',
    no_show: 'Visit marked as missed',
    reminder: 'Appointment reminder',
    manage: 'Manage your appointment',
  },
}
type Message = {
  id: string
  appointment_id: string
  channel: string
  event: string
  lang: Lang
  name: Record<Lang, string>
  barber: string
  starts: Date
  status: keyof typeof titles.en
  customer_name: string
  phone: string
  email: string
  attempts: number
}
async function send(m: Message, ownerEmail: string) {
  const t = titles[m.lang],
    title = t[m.event as keyof typeof t] ?? t.created
  const date = new Intl.DateTimeFormat(locale(m.lang), {
    timeZone: zone,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(m.starts)
  const parts = ['Hair Studio Grša', title, t[m.status], m.name[m.lang], m.barber, date]
  if (m.channel === 'owner') parts.push(m.customer_name, m.phone)
  else if (process.env.SITE_ORIGIN)
    parts.push(
      t.manage +
        ' · ' +
        process.env.SITE_ORIGIN.replace(/\/$/, '') +
        '/' +
        m.lang +
        '/manage#' +
        manageToken(m.appointment_id),
    )
  const text = parts.join('\n')
  let response: Response
  if (m.channel === 'sms') {
    const sid = process.env.TWILIO_ACCOUNT_SID,
      token = process.env.TWILIO_AUTH_TOKEN,
      from = process.env.TWILIO_FROM
    if (!sid || !token || !from) return { state: 'unconfigured', ref: null }
    response = await fetch(
      'https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json',
      {
        method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + token).toString('base64') },
        body: new URLSearchParams({ From: from, To: m.phone, Body: text }),
        signal: AbortSignal.timeout(8000),
      },
    )
  } else {
    const key = process.env.RESEND_API_KEY,
      from = process.env.MAIL_FROM,
      to = m.channel === 'owner' ? ownerEmail : m.email
    if (!to) return { state: 'no_recipient', ref: null }
    if (!key || !from) return { state: 'unconfigured', ref: null }
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': m.id,
      },
      body: JSON.stringify({ from, to, subject: 'Hair Studio Grša · ' + title, text }),
      signal: AbortSignal.timeout(8000),
    })
  }
  if (!response.ok) {
    if (response.status >= 500 || response.status === 429) throw Error('retry')
    return { state: 'rejected', ref: null }
  }
  const result = await response.json()
  const ref = result.id ?? result.sid
  return { state: ref ? 'accepted' : 'uncertain', ref: ref ?? null }
}
export async function processNotices() {
  const db = pool(),
    s = await settings(db)
  await db.query(
    "update studio.notices set state=case when channel='sms' then 'uncertain' else 'queued' end where state='processing' and claimed_at<now()-interval '15 minutes'",
  )
  let count = 0
  for (let i = 0; i < 12; i++) {
    const msg = await transaction(async (client) => {
      const r = await client.query(
        "with pick as (select id from studio.notices where state='queued' and deliver_at<=now() order by deliver_at for update skip locked limit 1), claim as (update studio.notices n set state='processing',claimed_at=now(),attempts=attempts+1 from pick where n.id=pick.id returning n.*) select c.*,a.starts,a.status,a.lang,a.name,a.barber,a.customer_name,a.email,a.phone,c.version_at=a.updated_at as current_version from claim c join studio.appointments a on a.id=c.appointment_id",
      )
      return r.rows[0]
    })
    if (!msg) break
    try {
      let result: { state: string; ref: string | null }
      if (
        !msg.current_version ||
        (msg.event === 'reminder' &&
          (msg.status !== 'confirmed' || +new Date(msg.starts) <= Date.now()))
      )
        result = { state: 'superseded', ref: null }
      else if (
        (msg.event === 'reminder' && !s.reminders) ||
        (msg.channel === 'sms' && !s.notify_sms) ||
        (msg.channel === 'email' && !s.notify_email) ||
        (msg.channel === 'owner' && !s.notify_owner)
      )
        result = { state: 'disabled', ref: null }
      else result = await send(msg, s.email)
      await db.query('update studio.notices set state=$2,provider_ref=$3 where id=$1', [
        msg.id,
        result.state,
        result.ref,
      ])
    } catch {
      await db.query(
        "update studio.notices set state=$2,deliver_at=now()+interval '10 minutes' where id=$1",
        [msg.id, msg.channel === 'sms' ? 'uncertain' : msg.attempts < 5 ? 'queued' : 'failed'],
      )
    }
    count++
  }
  await db.query('delete from studio.appointments where ends<now()-make_interval(days=>$1)', [
    s.retention_days,
  ])
  await db.query('delete from studio.rate_limits where expires<now()')
  await db.query('delete from studio.audit where at<now()-make_interval(days=>$1)', [
    s.retention_days,
  ])
  return { processed: count }
}
