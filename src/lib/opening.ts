// Executed in the document head before the public page can paint.
export const openingScript = `(() => {
  const path = location.pathname.match(/^\\/(sr|hu|en)(?:\\/([^/]+))?\\/?$/)
  if (!path) return
  const root = document.documentElement
  const nav = performance.getEntriesByType('navigation')[0]
  const reload = nav ? nav.type === 'reload' : performance.navigation?.type === 1
  const home = '/' + path[1]
  const returning = location.hash === '#grsa-reload'
  if (reload && location.pathname !== home) {
    location.replace(home + '#grsa-reload')
    return
  }
  if (returning || (reload && (location.search || location.hash))) history.replaceState(history.state, '', home)
  if (reload || returning) {
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
  }
  let first = true
  try {
    first = !sessionStorage.getItem('grsa-visited')
    sessionStorage.setItem('grsa-visited', '1')
  } catch {}
  if ((!first && !reload && !returning) || nav?.type === 'back_forward') return
  root.dataset.studioLoading = String(performance.now())
  const clear = () => { delete root.dataset.studioLoading }
  setTimeout(clear, 2950)
  window.addEventListener('pagehide', clear, { once: true })
})()`
