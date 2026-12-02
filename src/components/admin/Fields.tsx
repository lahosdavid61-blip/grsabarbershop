'use client'
import { useState } from 'react'
import { api, problem } from '@/lib/client'
import { words } from '@/lib/copy'
import type { Settings } from '@/lib/types'
export type Table = 'services' | 'staff' | 'hours' | 'holidays' | 'blocks' | 'assets' | 'settings'
export type Row = Record<string, unknown>
export interface Data {
  role: string
  settings: Settings
  services: Row[]
  staff: Row[]
  hours: Row[]
  holidays: Row[]
  blocks: Row[]
  assets: Row[]
}
type Field = [string, string, string, string[]?]
const fields: Record<Table, Field[]> = {
  services: [
    ['name', 'Naziv', 'words'],
    ['description', 'Opis', 'words'],
    ['price', 'Cena (RSD)', 'number'],
    ['minutes', 'Trajanje (min)', 'number'],
    ['buffer_before', 'Priprema (min)', 'number'],
    ['buffer_after', 'Čišćenje (min)', 'number'],
    ['active', 'Potvrđeno za objavu', 'bool'],
  ],
  staff: [
    ['name', 'Ime frizera', 'text'],
    ['services', 'Usluge koje obavlja', 'assign'],
    ['active', 'Aktivan i odobren za javni prikaz', 'bool'],
  ],
  hours: [
    ['staff_id', 'Raspored za', 'staff'],
    ['weekday', 'Dan', 'day'],
    ['opens', 'Početak', 'time'],
    ['closes', 'Kraj', 'time'],
  ],
  holidays: [
    ['day', 'Datum izuzetka', 'date'],
    ['opens', 'Otvaranje (prazno za neradni dan)', 'optional-time'],
    ['closes', 'Zatvaranje (prazno za neradni dan)', 'optional-time'],
  ],
  blocks: [
    ['staff_id', 'Blokada za', 'staff'],
    ['starts', 'Početak (vreme u Subotici)', 'zoned'],
    ['ends', 'Kraj (vreme u Subotici)', 'zoned'],
    ['reason', 'Razlog', 'text'],
  ],
  assets: [
    ['kind', 'Namena', 'select', ['gallery', 'hero', 'logo', 'logo_dark', 'before', 'after']],
    ['category', 'Kategorija', 'select', ['haircuts', 'salon', 'details', 'team']],
    ['caption', 'Opis i alternativni tekst', 'words'],
    ['pair_id', 'ID stvarnog para pre/posle (opciono)', 'nullable'],
    ['approved_source', 'Izvor slike ili autor', 'text'],
    ['permission_note', 'Dozvola za objavu', 'text'],
    ['file', 'Odobrena slika (JPEG, PNG, WebP ili AVIF, do 2 MB)', 'file'],
    ['published', 'Objavljeno', 'bool'],
  ],
  settings: [
    ['phone', 'Telefon (+381…)', 'tel'],
    ['email', 'E-pošta studija', 'email'],
    ['address', 'Adresa za klijente', 'text'],
    ['latitude', 'Geografska širina', 'decimal'],
    ['longitude', 'Geografska dužina', 'decimal'],
    ['location_verified', 'Ulaz i koordinate su potvrđeni', 'bool'],
    ['hours_verified', 'Radno vreme je potvrđeno', 'bool'],
    ['calendar_mode', 'Način zakazivanja', 'select', ['phone', 'internal', 'external']],
    ['external_url', 'Zvanični spoljašnji kalendar (HTTPS)', 'text'],
    ['approval', 'Svaki zahtev odobrava studio', 'bool'],
    ['lead_minutes', 'Najkraće vreme do rezervacije (min)', 'number'],
    ['horizon_days', 'Dostupni dani unapred', 'number'],
    ['step_minutes', 'Razmak početaka (min)', 'number'],
    ['allow_cancel', 'Dozvoli otkazivanje preko privatnog linka', 'bool'],
    ['cancel_hours', 'Rok za otkazivanje (sati)', 'number'],
    ['allow_move', 'Dozvoli promenu preko privatnog linka', 'bool'],
    ['move_hours', 'Rok za promenu (sati)', 'number'],
    ['notify_email', 'Obaveštenja klijentima e-poštom', 'bool'],
    ['notify_sms', 'SMS klijentima', 'bool'],
    ['notify_owner', 'Obaveštenja vlasniku', 'bool'],
    ['reminders', 'Podsetnik 24 sata ranije', 'bool'],
    ['retention_days', 'Čuvanje termina nakon posete (dani)', 'number'],
  ],
}
export const titles: Record<Table, string> = {
  services: 'Usluge',
  staff: 'Frizeri',
  hours: 'Nedeljni raspored',
  holidays: 'Praznici i izuzeci',
  blocks: 'Odsustva i blokade',
  assets: 'Fotografije i logo',
  settings: 'Podešavanja',
}
const options: Record<string, string> = {
  gallery: 'Galerija',
  hero: 'Naslovna slika',
  logo: 'Logo',
  logo_dark: 'Logo na tamnoj podlozi',
  before: 'Pre',
  after: 'Posle',
  haircuts: 'Frizure',
  salon: 'Studio',
  details: 'Detalji',
  team: 'Tim',
  phone: 'Telefon',
  internal: 'Interni kalendar',
  external: 'Postojeći sistem',
}
export const weekdays = [
  '',
  'Ponedeljak',
  'Utorak',
  'Sreda',
  'Četvrtak',
  'Petak',
  'Subota',
  'Nedelja',
]
export const adminError = (e: unknown) =>
  (
    ({
      unauthorized: 'Prijava nije važeća ili nemate dozvolu.',
      setup: 'Potrebna je aktivna usluga sa dodeljenim frizerom, rasporedom studija i frizera.',
      origin: 'Adresa aplikacije ne odgovara postavci SITE_ORIGIN.',
      missing: 'Zapis više nije dostupan.',
    }) as Record<string, string>
  )[problem(e)] ??
  words('sr')[problem(e) as 'invalid'] ??
  words('sr').offline
const tr = (v: unknown) => (v as { sr?: string } | undefined)?.sr ?? ''
export function labelRow(table: Table, r: Row, data: Data) {
  if (table === 'services') return tr(r.name) + ' · ' + r.price + ' RSD · ' + r.minutes + ' min'
  if (table === 'staff') return String(r.name)
  if (table === 'assets') return options[String(r.kind)] + ' · ' + tr(r.caption)
  const person = data.staff.find((p) => p.id === r.staff_id)?.name ?? 'Studio'
  if (table === 'hours')
    return (
      person +
      ' · ' +
      weekdays[Number(r.weekday)] +
      ' ' +
      String(r.opens).slice(0, 5) +
      ' – ' +
      String(r.closes).slice(0, 5)
    )
  if (table === 'holidays')
    return (
      r.day +
      ' · ' +
      (r.opens ? String(r.opens).slice(0, 5) + ' – ' + String(r.closes).slice(0, 5) : 'Zatvoreno')
    )
  return (
    person +
    ' · ' +
    (r.reason || 'Blokada') +
    ' · ' +
    new Date(String(r.starts)).toLocaleString('sr-Latn', { timeZone: 'Europe/Belgrade' })
  )
}
const wall = (d: Date) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Belgrade',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(d)
    .replace(' ', 'T')
function instant(w: string) {
  const base = Date.parse(w + 'Z')
  if (!Number.isFinite(base)) throw Error('invalid')
  const matches = [base - 3600000, base - 7200000].filter((t) => wall(new Date(t)) === w)
  if (matches.length !== 1) throw Error('invalid')
  return new Date(matches[0]).toISOString()
}
function blank(type: string, list?: string[]) {
  if (type === 'select') return list?.[0]
  if (type === 'bool') return false
  if (type === 'number') return 0
  if (type === 'day') return 1
  if (['staff', 'decimal', 'optional-time', 'nullable'].includes(type)) return null
  if (type === 'assign') return []
  if (type === 'words') return { sr: '', hu: '', en: '' }
  return ''
}
export function Editor({
  table,
  row,
  data,
  done,
  back,
}: {
  table: Table
  row: Row
  data: Data
  done: () => void
  back: () => void
}) {
  const [form, setForm] = useState<Row>(() =>
      Object.fromEntries(
        fields[table].map(([k, , type, options]) => [
          k,
          type === 'zoned' && row[k]
            ? wall(new Date(String(row[k])))
            : (row[k] ?? blank(type, options)),
        ]),
      ),
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [file, setFile] = useState<File | null>(null)
  const change = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }))
  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const value = { ...form }
      if (table === 'blocks') {
        value.starts = instant(String(form.starts))
        value.ends = instant(String(form.ends))
      }
      if (table === 'assets') {
        delete value.file
        if (file) {
          if (file.size > 2000000) throw Error('invalid')
          value.file = await new Promise<string>((ok, no) => {
            const rd = new FileReader()
            rd.onload = () => ok(String(rd.result).split(',')[1])
            rd.onerror = () => no(Error('invalid'))
            rd.readAsDataURL(file)
          })
        }
      }
      await api('admin/edit', { table, id: row.id ?? null, value })
      done()
    } catch (e) {
      setError(adminError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="editor" onSubmit={save}>
      <h2>{titles[table]}</h2>
      {table === 'settings' && (
        <p>
          Uključite interni kalendar tek kada su postojeći termini uneti i studio je odobrio prijem
          rezervacija.
        </p>
      )}
      {fields[table].map(([k, label, type, opts]) => {
        const v = form[k]
        if (type === 'bool')
          return (
            <label key={k} className="checkbox">
              <input
                type="checkbox"
                checked={Boolean(v)}
                onChange={(e) => change(k, e.target.checked)}
              />
              {label}
            </label>
          )
        if (type === 'words')
          return (
            <fieldset key={k}>
              <legend>{label}</legend>
              {['sr', 'hu', 'en'].map((l) => (
                <label key={l}>
                  {l.toUpperCase()}
                  <input
                    value={String((v as Row)[l] ?? '')}
                    required={k !== 'description'}
                    onChange={(e) => change(k, { ...(v as Row), [l]: e.target.value })}
                  />
                </label>
              ))}
            </fieldset>
          )
        if (type === 'assign')
          return (
            <fieldset key={k}>
              <legend>{label}</legend>
              {data.services.map((a) => (
                <label key={String(a.id)} className="checkbox">
                  <input
                    type="checkbox"
                    checked={(v as string[]).includes(String(a.id))}
                    onChange={(e) =>
                      change(
                        k,
                        e.target.checked
                          ? [...(v as string[]), a.id]
                          : (v as string[]).filter((x) => x !== a.id),
                      )
                    }
                  />
                  {tr(a.name)}
                </label>
              ))}
            </fieldset>
          )
        if (type === 'file')
          return (
            <label key={k}>
              {label}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                required={!row.id}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          )
        if (['select', 'day', 'staff'].includes(type))
          return (
            <label key={k}>
              {label}
              <select
                value={String(v ?? '')}
                onChange={(e) =>
                  change(k, type === 'day' ? +e.target.value : e.target.value || null)
                }
              >
                {type === 'staff' ? (
                  <>
                    <option value="">Studio</option>
                    {data.staff.map((a) => (
                      <option key={String(a.id)} value={String(a.id)}>
                        {String(a.name)}
                      </option>
                    ))}
                  </>
                ) : type === 'day' ? (
                  weekdays.slice(1).map((d, i) => (
                    <option value={i + 1} key={d}>
                      {d}
                    </option>
                  ))
                ) : (
                  opts?.map((o) => (
                    <option value={o} key={o}>
                      {options[o] ?? o}
                    </option>
                  ))
                )}
              </select>
            </label>
          )
        const input =
          (
            {
              zoned: 'datetime-local',
              decimal: 'number',
              'optional-time': 'time',
              nullable: 'text',
            } as Record<string, string>
          )[type] ?? type
        return (
          <label key={k}>
            {label}
            <input
              type={input}
              step={type === 'decimal' ? 'any' : undefined}
              value={String(v ?? '')}
              onChange={(e) =>
                change(
                  k,
                  ['number', 'decimal'].includes(type)
                    ? e.target.value === ''
                      ? null
                      : Number(e.target.value)
                    : ['optional-time', 'nullable'].includes(type)
                      ? e.target.value || null
                      : e.target.value,
                )
              }
            />
          </label>
        )
      })}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="textlink" onClick={back}>
          Nazad
        </button>
        <button className="button" disabled={busy}>
          Sačuvaj
        </button>
      </div>
    </form>
  )
}
