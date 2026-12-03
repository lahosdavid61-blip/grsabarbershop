import data from '@/data/business.json'
import type { Settings } from './types'
export const base: Settings = {
  phone: data.phone.value,
  email: data.email.value,
  address: data.visitorAddress.value,
  latitude: null,
  longitude: null,
  location_verified: false,
  hours_verified: false,
  calendar_mode: 'phone',
  external_url: '',
  approval: true,
  lead_minutes: 120,
  horizon_days: 45,
  step_minutes: 15,
  cancel_hours: 24,
  move_hours: 24,
  allow_cancel: false,
  allow_move: false,
  notify_email: false,
  notify_sms: false,
  notify_owner: false,
  reminders: false,
  retention_days: 180,
}
export const instagram = data.instagram.value
export const google = data.google.value

export const publishedHours = Array.from({ length: 6 }, (_, i) => {
  const [opens, closes] = i === 5 ? data.weeklyHours.value.saturday : data.weeklyHours.value.weekdays
  return { id: 'profile-' + i, staff_id: null, weekday: i + 1, opens, closes }
})
export function phoneText(phone: string) {
  return phone === data.phone.value ? '+381 60 517 7798' : phone
}
