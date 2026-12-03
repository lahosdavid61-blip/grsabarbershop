export type Lang = 'sr' | 'hu' | 'en'
export type Words = Record<Lang, string>
export type Page =
  | 'home'
  | 'services'
  | 'gallery'
  | 'about'
  | 'contact'
  | 'book'
  | 'manage'
  | 'privacy'
  | 'terms'
  | 'cancellation'
export type Status = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show'
export interface Service {
  id: string
  name: Words
  description: Words
  price: number
  minutes: number
  buffer_before: number
  buffer_after: number
  active: boolean
}
export interface Staff {
  id: string
  name: string
  active: boolean
  services: string[]
}
export interface Hours {
  id: string
  staff_id: string | null
  weekday: number
  opens: string
  closes: string
}
export interface Holiday {
  id: string
  day: string
  opens: string | null
  closes: string | null
}
export interface Block {
  id: string
  staff_id: string | null
  starts: string
  ends: string
  reason: string
}
export interface Asset {
  id: string
  kind: 'hero' | 'gallery' | 'logo' | 'logo_dark' | 'before' | 'after'
  caption: Words
  category: 'haircuts' | 'salon' | 'details' | 'team'
  pair_id: string | null
  published: boolean
}
export interface Settings {
  phone: string
  email: string
  address: string
  latitude: number | null
  longitude: number | null
  location_verified: boolean
  hours_verified: boolean
  calendar_mode: 'phone' | 'internal' | 'external'
  external_url: string
  approval: boolean
  lead_minutes: number
  horizon_days: number
  step_minutes: number
  cancel_hours: number
  move_hours: number
  allow_cancel: boolean
  allow_move: boolean
  notify_email: boolean
  notify_sms: boolean
  notify_owner: boolean
  reminders: boolean
  retention_days: number
}
export interface Studio {
  previewCalendar?: boolean
  settings: Settings
  services: Service[]
  staff: Staff[]
  hours: Hours[]
  holidays: Holiday[]
  assets: Asset[]
}
export interface Appointment {
  id: string
  service_id: string
  staff_id: string
  name: Words
  barber: string
  starts: string
  ends: string
  status: Status
  price: number
  token?: string
  canCancel: boolean
  canMove: boolean
}
export const languages: Lang[] = ['sr', 'hu', 'en']
export const pages: Page[] = [
  'home',
  'services',
  'gallery',
  'about',
  'contact',
  'book',
  'manage',
  'privacy',
  'terms',
  'cancellation',
]
export const locale = (lang: Lang) => ({ sr: 'sr-Latn-RS', hu: 'hu-HU', en: 'en-GB' })[lang]
export const zone = 'Europe/Belgrade'
export const url = (lang: Lang, page: Page = 'home') =>
  '/' + lang + (page === 'home' ? '' : '/' + page)
export function localDay(value: Date | string = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value))
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k)?.value).join('-')
}
export function calendarDayAfter(days: number, today = localDay()) {
  const date = new Date(today + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function formatTime(value: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}
export function price(value: number, lang: Lang) {
  return new Intl.NumberFormat(locale(lang), {
    style: 'currency',
    currency: 'RSD',
    currencyDisplay: 'code',
    maximumFractionDigits: 0,
  }).format(value)
}
