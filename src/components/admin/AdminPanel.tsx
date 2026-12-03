'use client'
import { useEffect, useRef, useState } from 'react'
import { api, download, problem } from '@/lib/client'
import { localDay, zone } from '@/lib/types'
import { Times } from '../Booking'
import { Icon } from '../Art'
import { Dialog } from '../Dialog'
import { Editor, adminError, labelRow, titles, type Data, type Row, type Table } from './Fields'
const statuses: Record<string, string> = {
  pending: 'Čeka odobrenje',
  confirmed: 'Potvrđeno',
  cancelled: 'Otkazano',
  completed: 'Završeno',
  no_show: 'Nije došao/la',
}
const pretty = (s: unknown) =>
  new Date(String(s)).toLocaleString('sr-Latn-RS', {
    timeZone: zone,
    dateStyle: 'short',
    timeStyle: 'short',
  })
const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T12:00Z') + n * 86400000).toISOString().slice(0, 10)
function bounds(date: string, mode: string) {
  if (mode === 'week') {
    const dow = new Date(date + 'T12:00Z').getUTCDay() || 7
    return [addDays(date, 1 - dow), addDays(date, 7 - dow)]
  }
  if (mode === 'month') {
    const [y, m] = date.split('-').map(Number)
    return [date.slice(0, 7) + '-01', new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10)]
  }
  if (mode === 'upcoming') return [date, addDays(date, 30)]
  if (mode === 'history') return [addDays(date, -30), date]
  return [date, date]
}
interface Metric {
  count: number
  occupancy: number | null
  cancelRate: number | null
  returning: number
  top: string | null
}
interface Calendar {
  rows: Row[]
  metrics: Metric
}
function AppointmentForm({ data, item, done }: { data: Data; item: Row | null; done: () => void }) {
  const [service, setSvc] = useState(String(item?.service_id ?? '')),
    [staff, setStaff] = useState(String(item?.staff_id ?? '')),
    [date, setDate] = useState(item ? localDay(String(item.starts)) : localDay()),
    [slot, setSlot] = useState(''),
    [name, setName] = useState(''),
    [phone, setPhone] = useState(''),
    [email, setEmail] = useState(''),
    [note, setNote] = useState(''),
    [lang, setLang] = useState('sr'),
    [error, setErr] = useState(''),
    [busy, setBusy] = useState(false)
  const key = useRef('')
  const people = data.staff.filter((x) => x.active && (x.services as string[]).includes(service))
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      if (item) await api('admin/change', { id: item.id, action: 'move', starts: slot })
      else {
        key.current ||= crypto.randomUUID()
        await api('admin/book', {
          requestKey: key.current,
          service,
          staff,
          starts: slot,
          name,
          phone,
          email,
          note,
          lang,
          consent: true,
        })
      }
      done()
    } catch (e) {
      setErr(adminError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="editor" onSubmit={submit}>
      <h2>{item ? 'Promeni termin' : 'Novi termin'}</h2>
      {!item && (
        <>
          <label>
            Usluga
            <select
              required
              value={service}
              onChange={(e) => {
                setSvc(e.target.value)
                setStaff('')
                setSlot('')
                key.current = ''
              }}
            >
              <option value="">Izaberite</option>
              {data.services
                .filter((x) => x.active)
                .map((x) => (
                  <option key={String(x.id)} value={String(x.id)}>
                    {String((x.name as Row).sr)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Frizer
            <select
              required
              value={staff}
              onChange={(e) => {
                setStaff(e.target.value)
                setSlot('')
                key.current = ''
              }}
            >
              <option value="">Izaberite</option>
              {people.map((x) => (
                <option key={String(x.id)} value={String(x.id)}>
                  {String(x.name)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        Datum
        <input
          required
          type="date"
          value={date}
          min={localDay()}
          onChange={(e) => {
            setDate(e.target.value)
            setSlot('')
            key.current = ''
          }}
        />
      </label>
      <Times
        admin
        lang="sr"
        service={service}
        staff={staff}
        date={date}
        ignore={item ? String(item.id) : undefined}
        selected={slot}
        select={(v) => {
          setSlot(v)
          key.current = ''
        }}
      />
      {!item && (
        <>
          <label>
            Ime klijenta
            <input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Telefon
            <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            E-pošta (opciono)
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Napomena
            <textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label>
            Jezik klijenta
            <select value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="sr">Srpski</option>
              <option value="hu">Magyar</option>
              <option value="en">English</option>
            </select>
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={!slot || busy}>
        Sačuvaj
      </button>
    </form>
  )
}
function Schedule({ data }: { data: Data }) {
  const [date, setDate] = useState(localDay()),
    [mode, setMode] = useState('day'),
    [version, reload] = useState(0),
    [result, setResult] = useState<Calendar | null>(null),
    [error, setErr] = useState(''),
    [form, setForm] = useState<Row | null | undefined>(undefined),
    [confirm, setConfirm] = useState<{ id: string; action: string } | null>(null),
    [working, setWorking] = useState(false)
  const [from, to] = bounds(date, mode)
  useEffect(() => {
    let on = true
    setResult(null)
    setErr('')
    api<Calendar>('admin/calendar?' + new URLSearchParams({ from, to }))
      .then((r) => {
        if (on) setResult(r)
      })
      .catch((e) => {
        if (on) setErr(adminError(e))
      })
    return () => {
      on = false
    }
  }, [from, to, version])
  function exportCsv() {
    if (!result) return
    const clean = (v: unknown) => {
      const s = String(v ?? '')
      return '"' + (/^[\s]*[=+@\-\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"'
    }
    const rows = [
      ['Datum', 'Frizer', 'Usluga', 'Status', 'Ime', 'Telefon', 'E-pošta'],
      ...result.rows.map((a) => [
        pretty(a.starts),
        a.barber,
        (a.name as Row).sr,
        statuses[String(a.status)],
        a.customer_name,
        a.phone,
        a.email,
      ]),
    ]
    download(
      '\uFEFF' + rows.map((r) => r.map(clean).join(',')).join('\r\n'),
      'termini-' + from + '.csv',
      'text/csv;charset=utf-8',
    )
  }
  async function act() {
    if (!confirm) return
    setWorking(true)
    try {
      await api('admin/change', confirm)
      setConfirm(null)
      reload((x) => x + 1)
    } catch (e) {
      setErr(adminError(e))
    } finally {
      setWorking(false)
    }
  }
  const days = Array.from(
    { length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 },
    (_, i) => addDays(from, i),
  )
  function navigate(sign: number) {
    if (mode === 'month') {
      const d = new Date(date.slice(0, 7) + '-01T12:00Z')
      d.setUTCMonth(d.getUTCMonth() + sign)
      setDate(d.toISOString().slice(0, 10))
    } else setDate(addDays(date, sign * (mode === 'week' ? 7 : mode === 'day' ? 1 : 30)))
  }
  return (
    <section>
      <div className="admin-tools">
        <label>
          Prikaz
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            {Object.entries({
              day: 'Dan',
              week: 'Nedelja',
              month: 'Mesec',
              upcoming: 'Predstojeći',
              history: 'Istorija',
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Datum
          <input
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value)
            }}
          />
        </label>
        <button className="round" aria-label="Prethodni period" onClick={() => navigate(-1)}>
          <Icon name="back" />
        </button>
        <button className="round" aria-label="Sledeći period" onClick={() => navigate(1)}>
          <Icon name="arrow" />
        </button>
        {data.settings.calendar_mode === 'external' ? (
          <a className="button" href={data.settings.external_url}>Otvori kalendar studija</a>
        ) : (
          <button className="button" onClick={() => setForm(null)}>Dodaj termin</button>
        )}
        <button className="textlink" onClick={exportCsv} disabled={!result}>
          Izvezi CSV
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {result ? (
        <>
          <div className="metrics">
            {[
              ['Termini', result.metrics.count],
              [
                'Popunjenost',
                result.metrics.occupancy === null ? '—' : result.metrics.occupancy + '%',
              ],
              [
                'Otkazano',
                result.metrics.cancelRate === null ? '—' : result.metrics.cancelRate + '%',
              ],
              ['Povratnici', result.metrics.returning],
              ['Najčešća usluga', result.metrics.top ?? '—'],
            ].map(([a, b]) => (
              <div key={a}>
                <small>{a}</small>
                <strong>{b}</strong>
              </div>
            ))}
          </div>
          {(mode === 'week' || mode === 'month') && (
            <div className="calendar-grid">
              {days.map((d) => (
                <button
                  key={d}
                  onClick={() => {
                    setDate(d)
                    setMode('day')
                  }}
                >
                  {d.slice(8)}
                  <small>
                    {result.rows.filter((r) => localDay(String(r.starts)) === d).length}
                  </small>
                </button>
              ))}
            </div>
          )}
          {!result.rows.length && <p>Nema termina za izabrani period.</p>}
          {result.rows.map((r) => (
            <article className="appt" key={String(r.id)}>
              <div>
                <small>
                  {pretty(r.starts)} · {String(r.barber)} · {statuses[String(r.status)]}
                </small>
                <h3>
                  {String((r.name as Row).sr)} / {String(r.customer_name)}
                </h3>
                <a href={'tel:' + r.phone}>{String(r.phone)}</a>
                {!!r.email && <a href={'mailto:' + r.email}>{String(r.email)}</a>}
                {!!r.note && <p>{String(r.note)}</p>}
              </div>
              {['pending', 'confirmed'].includes(String(r.status)) && (
                <div className="actions">
                  <button className="textlink" onClick={() => setForm(r)}>
                    Pomeri
                  </button>
                  {(r.status === 'pending'
                    ? ['confirmed', 'cancelled']
                    : ['completed', 'no_show', 'cancelled']
                  ).map((action) => (
                    <button
                      key={action}
                      className="textlink"
                      onClick={() => setConfirm({ id: String(r.id), action })}
                    >
                      {
                        (
                          {
                            confirmed: 'Potvrdi',
                            cancelled: 'Otkaži',
                            completed: 'Završi',
                            no_show: 'Nije došao/la',
                          } as Record<string, string>
                        )[action]
                      }
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </>
      ) : (
        !error && <p role="status">Učitavanje…</p>
      )}
      {form !== undefined && (
        <Dialog label="Termin" close={() => setForm(undefined)}>
          <div className="dialog-body">
            <button
              className="round dismiss"
              aria-label="Zatvori"
              onClick={() => setForm(undefined)}
            >
              <Icon name="close" />
            </button>
            <AppointmentForm
              data={data}
              item={form}
              done={() => {
                setForm(undefined)
                reload((x) => x + 1)
              }}
            />
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog label="Potvrdi promenu" close={() => setConfirm(null)}>
          <div className="dialog-body">
            <h2>Promeni status?</h2>
            <p>{statuses[confirm.action]}</p>
            <div className="actions">
              <button className="textlink" onClick={() => setConfirm(null)}>
                Nazad
              </button>
              <button className="button" disabled={working} onClick={act}>
                Potvrdi
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
export function AdminPanel() {
  const [data, setData] = useState<Data | null>(null),
    [loading, setLoading] = useState(true),
    [err, setErr] = useState(''),
    [email, setEmail] = useState(''),
    [pass, setPass] = useState(''),
    [tab, setTab] = useState<Table | 'calendar'>('calendar'),
    [edit, setEdit] = useState<Row | null>(null),
    [remove, setRemove] = useState<Row | null>(null),
    [busy, setBusy] = useState(false)
  async function load() {
    try {
      const x = await api<Data>('admin/state')
      setData(x)
      setErr('')
    } catch (e) {
      if (problem(e) === 'unauthorized') setData(null)
      else setErr(adminError(e))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  async function login(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      await api('admin/login', { email, password: pass })
      setPass('')
      await load()
    } catch (e) {
      setErr(adminError(e))
    } finally {
      setBusy(false)
    }
  }
  async function erase() {
    if (!remove) return
    setBusy(true)
    try {
      await api('admin/edit', { table: tab, id: remove.id, remove: true })
      setRemove(null)
      await load()
    } catch (e) {
      setErr(adminError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="admin wrap">
      <div className="admin-head">
        <a className="textlink" href="/sr">
          <Icon name="back" /> Hair Studio Grša
        </a>
        {data && (
          <button
            className="textlink"
            onClick={async () => {
              try {
                await api('admin/logout', {})
                setData(null)
              } catch (e) {
                setErr(adminError(e))
              }
            }}
          >
            Odjavi se
          </button>
        )}
      </div>
      <h1>Administracija</h1>
      {err && <p role="alert">{err}</p>}
      {loading ? (
        <p>Učitavanje…</p>
      ) : !data ? (
        <form className="editor login" onSubmit={login}>
          <label>
            E-pošta
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Lozinka
            <input
              required
              type="password"
              autoComplete="current-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          </label>
          <button className="button" disabled={busy}>
            Prijavi se
          </button>
        </form>
      ) : (
        <>
          <nav aria-label="Administracija" className="admin-tabs">
            {(['calendar', ...Object.keys(titles)] as const)
              .filter((k) => k !== 'settings' || data.role === 'owner')
              .map((k) => (
                <button
                  key={k}
                  aria-pressed={tab === k}
                  onClick={() => {
                    setTab(k as Table | 'calendar')
                    setEdit(null)
                    setErr('')
                  }}
                >
                  {k === 'calendar' ? 'Termini' : titles[k as Table]}
                </button>
              ))}
          </nav>
          {tab === 'calendar' ? (
            <Schedule data={data} />
          ) : edit || tab === 'settings' ? (
            <Editor
              key={tab + String(edit?.id ?? '')}
              table={tab}
              row={edit ?? { ...data.settings }}
              data={data}
              back={() => {
                setEdit(null)
                if (tab === 'settings') setTab('calendar')
              }}
              done={() => {
                setEdit(null)
                if (tab === 'settings') setTab('calendar')
                void load()
              }}
            />
          ) : (
            <>
              <div className="admin-tools">
                <h2>{titles[tab]}</h2>
                <button className="button" onClick={() => setEdit({})}>
                  Dodaj
                </button>
              </div>
              {data[tab].length === 0 && <p>Nema unosa.</p>}
              {data[tab].map((r) => (
                <div className="admin-row" key={String(r.id)}>
                  <div>
                    {labelRow(tab, r, data)}
                    {('active' in r || 'published' in r) && (
                      <small>{r.active || r.published ? 'Objavljeno' : 'Neaktivno'}</small>
                    )}
                  </div>
                  <div className="actions">
                    <button className="textlink" onClick={() => setEdit(r)}>
                      Izmeni
                    </button>
                    <button className="textlink" onClick={() => setRemove(r)}>
                      {['services', 'staff'].includes(tab) ? 'Deaktiviraj' : 'Ukloni'}
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      )}
      {remove && (
        <Dialog label="Potvrdi izmenu" close={() => setRemove(null)}>
          <div className="dialog-body">
            <h2>Potvrdi izmenu</h2>
            <p>{data && tab !== 'calendar' ? labelRow(tab, remove, data) : ''}</p>
            <div className="actions">
              <button onClick={() => setRemove(null)} className="textlink">
                Nazad
              </button>
              <button className="button" onClick={erase} disabled={busy}>
                Potvrdi
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  )
}
