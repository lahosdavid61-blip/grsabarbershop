export async function api<T>(path: string, data?: unknown): Promise<T> {
  const res = await fetch('/api/' + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: 'no-store',
  })
  const result = await res.json().catch(() => ({ error: 'offline' }))
  if (!res.ok) throw Error(result.error || 'offline')
  return result
}
export function problem(e: unknown) {
  return e instanceof Error ? e.message : 'offline'
}
export function storage(key: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem('grsa-' + key, value)
    return localStorage.getItem('grsa-' + key)
  } catch {
    return null
  }
}
export function download(text: string, name: string, type: string) {
  const link = document.createElement('a'),
    href = URL.createObjectURL(new Blob([text], { type }))
  link.href = href
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
