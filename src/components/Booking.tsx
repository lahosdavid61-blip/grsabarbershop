'use client'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { phoneText } from '@/lib/base'
import { api, download, problem } from '@/lib/client'
import { words, message } from '@/lib/copy'
import {
  calendarDayAfter,
  formatTime,
  localDay,
  locale,
  price,
  url,
  zone,
  type Appointment,
  type Lang,
  type Studio,
} from '@/lib/types'
import { Icon, Scissors } from './Art'
export function Times({
  lang,
  date,
  service,
  staff,
  token,
  admin = false,
  ignore,
  selected,
  select,
  refresh = 0,
}: {
  lang: Lang
  date: string
  service: string
  staff: string
  token?: string
  admin?: boolean
  ignore?: string
  selected: string
  select: (s: string) => void
  refresh?: number
}) {
  const t = words(lang),
    [result, set] = useState<{ key: string; slots: string[]; error: string } | null>(null)
  const key = [date, service, staff, token, ignore, refresh].join('/')
  const checkSelection = useEffectEvent((slots: string[]) => {
    if (selected && !slots.includes(selected)) select('')
  })
  useEffect(() => {
    if (!date || !staff || !service) return
    let active = true
    const path =
      (admin ? 'admin/' : '') +
      'slots?' +
      new URLSearchParams({ service, staff, day: date, ...(ignore ? { ignore } : {}) })
    let pending = false
    async function reload() {
      if (pending || document.hidden) return
      pending = true
      try {
        const slots = await (token ? api<string[]>('manage/slots', { token, day: date }) : api<string[]>(path))
        if (active) {
          set({ key, slots, error: '' })
          checkSelection(slots)
        }
      } catch (error) {
        if (active) {
          set({ key, slots: [], error: problem(error) })
          checkSelection([])
        }
      } finally {
        pending = false
      }
    }
    void reload()
    const timer = window.setInterval(reload, 30000)
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', reload)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [key, date, service, staff, token, admin, ignore])
  if (!date || !service || !staff) return null
  if (result?.key !== key) return <p role="status">{t.loading}</p>
  if (result.error) return <p role="alert">{message(t, result.error)}</p>
  const labels = result.slots.map((s) => formatTime(s, lang))
  return (
    <fieldset className="time-list">
      <legend>
        {t.time} · {t.localTime}
      </legend>
      {result.slots.length ? (
        result.slots.map((s, i) => (
          <button key={s} type="button" aria-pressed={selected === s} onClick={() => select(s)}>
            {labels.indexOf(labels[i]) !== labels.lastIndexOf(labels[i])
              ? new Intl.DateTimeFormat(locale(lang), {
                  timeZone: zone,
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZoneName: 'shortOffset',
                }).format(new Date(s))
              : labels[i]}
          </button>
        ))
      ) : (
        <p>{t.noSlots}</p>
      )}
    </fieldset>
  )
}
function prettyDate(a: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: zone,
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date(a))
}
function ical(a: Appointment, lang: Lang) {
  const stamp = (s: string) =>
    new Date(s)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '')
  const escape = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&')
  const rows = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hair Studio Grsa//Booking//EN',
    'BEGIN:VEVENT',
    'UID:' + a.id + '@grsa',
    'DTSTAMP:' + stamp(new Date().toISOString()),
    'DTSTART:' + stamp(a.starts),
    'DTEND:' + stamp(a.ends),
    'SUMMARY:' + escape('Hair Studio Grša · ' + a.name[lang]),
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  download(rows.join('\r\n') + '\r\n', 'grsa.ics', 'text/calendar;charset=utf-8')
}
function Receipt({ a, lang }: { a: Appointment; lang: Lang }) {
  const t = words(lang)
  return (
    <div className="receipt" aria-live="polite">
      {a.status === 'confirmed' && (
        <div className="success-cut">
          <Scissors />
          <Icon name="check" size={36} />
        </div>
      )}
      <h2>{t[a.status]}</h2>
      <dl className="summary">
        <dt>{t.selection}</dt>
        <dd>{a.name[lang]}</dd>
        <dt>{t.barber}</dt>
        <dd>{a.barber}</dd>
        <dt>{t.date}</dt>
        <dd>{prettyDate(a.starts, lang)}</dd>
        <dt>{t.servicesTitle}</dt>
        <dd>{price(a.price, lang)}</dd>
      </dl>
      {a.status === 'confirmed' && (
        <button className="button secondary" onClick={() => ical(a, lang)}>
          <Icon name="calendar" />
          {t.calendar}
        </button>
      )}
      {a.token && (
        <div className="private-link">
          <p>{t.saveLink}</p>
          <a className="textlink" href={url(lang, 'manage') + '#' + a.token}>
            {t.manage}
            <Icon name="arrow" />
          </a>
        </div>
      )}
    </div>
  )
}
export function Booking({
  studio,
  lang,
  initialService = '',
}: {
  studio: Studio
  lang: Lang
  initialService?: string
}) {
  const t = words(lang),
    s = studio.settings
  const bookable = studio.services.filter((item) => studio.staff.some((person) => person.services.includes(item.id)))
  const [step, setStep] = useState(1),
    [service, setService] = useState(initialService || (bookable.length === 1 ? bookable[0].id : '')),
    [staff, setStaff] = useState(''),
    [date, setDate] = useState(() => localDay()),
    [slot, setSlot] = useState(''),
    [name, setName] = useState(''),
    [phone, setPhone] = useState(''),
    [email, setEmail] = useState(''),
    [note, setNote] = useState(''),
    [consent, setConsent] = useState(false),
    [pot, setPot] = useState(''),
    [key, setKey] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setErr] = useState(''),
    [refresh, setRefresh] = useState(0),
    [receipt, setReceipt] = useState<Appointment | null>(null)
  useEffect(() => {
    if (!service) {
      const id = new URLSearchParams(location.search).get('service')
      if (id && studio.services.some((s) => s.id === id) && studio.staff.some((p) => p.services.includes(id))) setService(id)
    }
  }, [service, studio.services, studio.staff])
  const chosen = studio.services.find((v) => v.id === service),
    people = studio.staff.filter((x) => x.services.includes(service)),
    person = people.length === 1 ? people[0] : people.find((x) => x.id === staff)
  const lookup = useRef(0)
  const [searching, setSearching] = useState(false)
  function resetLookup() {
    lookup.current++
    setSearching(false)
    setErr('')
  }
  async function nextAvailable() {
    if (!person) return
    const revision = ++lookup.current
    setSearching(true)
    setErr('')
    try {
      const start = await api<string | null>('slots/next?' + new URLSearchParams({ service, staff: person.id }))
      if (revision !== lookup.current) return
      if (start) {
        setDate(localDay(start))
        setSlot(start)
        setRefresh(v => v + 1)
        newKey()
      } else {
        setSlot('')
        setErr('noAvailability')
      }
    } catch (e) {
      if (revision === lookup.current) setErr(problem(e))
    } finally {
      if (revision === lookup.current) setSearching(false)
    }
  }
  const newKey = () => setKey(crypto.randomUUID())
  async function submit() {
    if (busy || !person) return
    setBusy(true)
    setErr('')
    const requestKey = key || crypto.randomUUID()
    setKey(requestKey)
    try {
      setReceipt(
        await api<Appointment>('book', {
          requestKey,
          service,
          staff: person.id,
          starts: slot,
          name,
          phone,
          email,
          note,
          lang,
          consent,
          website: pot,
        }),
      )
    } catch (e) {
      const code = problem(e)
      setErr(code)
      if (code === 'unavailable') {
        setStep(1)
        setSlot('')
        setRefresh((v) => v + 1)
        newKey()
      }
    } finally {
      setBusy(false)
    }
  }
  if (receipt) return <Receipt a={receipt} lang={lang} />
  if (s.calendar_mode === 'external' && s.external_url)
    return (
      <div className="paper-block">
        <p>{t.externalNote}</p>
        <a href={s.external_url} className="button">
          {t.externalBook}
          <Icon name="diagonal" />
        </a>
      </div>
    )
  if (s.calendar_mode !== 'internal' || !bookable.length)
    return (
      <div className="booking-contact">
        <div>
          <Scissors />
          <h2>{t.phoneBook}</h2>
          <p>{t.phoneBookNote}</p>
        </div>
        <a className="button" href={'tel:' + s.phone}>
          <Icon name="phone" />
          {phoneText(s.phone)}
        </a>
      </div>
    )
  return (
    <div className="book-panel">
      <ol className="steps">
        {[t.selection, t.contactInfo, t.review].map((x, i) => (
          <li key={i} aria-current={step === i + 1 ? 'step' : undefined}>
            <b>{i + 1}</b>
            {x}
          </li>
        ))}
      </ol>
      {step === 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (person && slot) {
              setErr('')
              setStep(2)
            }
          }}
        >
          <label>
            {t.selection}
            <select
              required
              aria-label={t.selection}
              value={service}
              onChange={(e) => {
                resetLookup()
                setService(e.target.value)
                setStaff('')
                setSlot('')
                newKey()
              }}
            >
              <option value="">{t.choose}</option>
              {bookable.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name[lang]} · {v.minutes} {t.minute} · {price(v.price, lang)}
                  </option>
                ))}
            </select>
          </label>
          {chosen && people.length > 1 && (
            <label>
              {t.barber}
              <select
                required
                aria-label={t.barber}
                value={staff}
                onChange={(e) => {
                  resetLookup()
                  setStaff(e.target.value)
                  setSlot('')
                  newKey()
                }}
              >
                <option value="">{t.choose}</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {person && (
            <>
              <p className="muted">
                {t.barber} · {person.name}
              </p>
              <label>
                {t.date}
                <input
                  required
                  type="date"
                  min={localDay()}
                  max={calendarDayAfter(s.horizon_days)}
                  value={date}
                  onChange={(e) => {
                    resetLookup()
                    setDate(e.target.value)
                    setSlot('')
                    newKey()
                  }}
                />
              </label>
              <button type="button" className="textlink" disabled={searching} onClick={nextAvailable}>
                {searching ? t.loading : t.nextAvailable}<Icon name="arrow" size={16} />
              </button>
              <Times
                lang={lang}
                date={date}
                service={service}
                staff={person.id}
                selected={slot}
                select={(v) => {
                  resetLookup()
                  setSlot(v)
                  newKey()
                }}
                refresh={refresh}
              />
            </>
          )}
          <button className="button" disabled={!slot || !person}>
            {t.next}
            <Icon name="arrow" />
          </button>
        </form>
      )}
      {step === 2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setStep(3)
            setErr('')
          }}
        >
          <label>
            {t.name}
            <input
              required
              autoComplete="name"
              minLength={2}
              maxLength={90}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            {t.phone}
            <input
              required
              type="tel"
              autoComplete="tel"
              minLength={7}
              maxLength={24}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label>
            {t.optionalEmail}
            <input
              type="email"
              autoComplete="email"
              maxLength={200}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            {t.note}
            <textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="trap" aria-hidden="true">
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={pot}
              onChange={(e) => setPot(e.target.value)}
            />
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t.consent}
          </label>
          <p className="inline-links">
            <a target="_blank" rel="noreferrer" href={url(lang, 'privacy')}>
              {t.privacy}
            </a>
            <a target="_blank" rel="noreferrer" href={url(lang, 'terms')}>
              {t.terms}
            </a>
          </p>
          <div className="actions">
            <button type="button" className="textlink" onClick={() => setStep(1)}>
              {t.back}
            </button>
            <button className="button">
              {t.next}
              <Icon name="arrow" />
            </button>
          </div>
        </form>
      )}
      {step === 3 && chosen && person && (
        <>
          <h2>{t.review}</h2>
          <dl className="summary">
            {[
              [t.selection, chosen.name[lang] + ' · ' + price(chosen.price, lang)],
              [t.barber, person.name],
              [t.date, prettyDate(slot, lang)],
              [t.name, name],
              [t.phone, phone],
              ...(email ? [[t.email, email]] : []),
              ...(note ? [[t.note, note]] : []),
            ].map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
          <div className="actions">
            <button className="textlink" disabled={busy} onClick={() => setStep(2)}>
              {t.back}
            </button>
            <button className="button" disabled={busy} onClick={submit}>
              {busy ? t.loading : t.submit}
              <Icon name="arrow" />
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{message(t, error)}</p>}
    </div>
  )
}
export function Manage({ lang, phone }: { lang: Lang; phone: string }) {
  const t = words(lang),
    [token, setToken] = useState(''),
    [a, setA] = useState<Appointment | null>(null),
    [err, setErr] = useState(''),
    [mode, setMode] = useState(''),
    [date, setDate] = useState(''),
    [slot, setSlot] = useState(''),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const value = location.hash.slice(1)
    setToken(value)
    if (!value) {
      setErr('invalidLink')
      return
    }
    let active = true
    api<Appointment>('manage/get', { token: value })
      .then((x) => {
        if (active) setA(x)
      })
      .catch((e) => {
        if (active) setErr(problem(e))
      })
    return () => {
      active = false
    }
  }, [])
  async function change() {
    setBusy(true)
    setErr('')
    try {
      setA(
        await api<Appointment>('manage/' + mode, {
          token,
          ...(mode === 'move' ? { starts: slot } : {}),
        }),
      )
      setMode('')
    } catch (e) {
      setErr(problem(e))
      setSlot('')
      setRefresh((v) => v + 1)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="book-panel">
      {a ? (
        <>
          <Receipt a={a} lang={lang} />
          <div className="actions">
            {a.canCancel && (
              <button className="textlink" onClick={() => setMode('cancel')}>
                {t.cancel}
              </button>
            )}
            {a.canMove && (
              <button className="textlink" onClick={() => setMode('move')}>
                {t.move}
              </button>
            )}
          </div>
          {mode === 'move' && (
            <>
              <label>
                {t.date}
                <input
                  type="date"
                  min={localDay()}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setSlot('')
                  }}
                />
              </label>
              <Times
                lang={lang}
                token={token}
                date={date}
                service={a.service_id}
                staff={a.staff_id}
                selected={slot}
                select={setSlot}
                refresh={refresh}
              />
            </>
          )}
          {mode && (
            <div className="actions">
              <button className="textlink" onClick={() => setMode('')}>
                {t.back}
              </button>
              <button
                className="button"
                disabled={busy || (mode === 'move' && !slot)}
                onClick={change}
              >
                {mode === 'move' ? t.saveMove : t.cancelConfirm}
              </button>
            </div>
          )}
        </>
      ) : (
        !err && <p role="status">{t.loading}</p>
      )}
      {err && <p role="alert">{message(t, err)}</p>}
      <a className="textlink" href={'tel:' + phone}>
        {t.call}
        <Icon name="phone" />
      </a>
    </div>
  )
}
