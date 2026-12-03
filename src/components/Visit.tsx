'use client'
import { useEffect, useRef, useState } from 'react'
import type { Map as GLMap, GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { words } from '@/lib/copy'
import { phoneText, google } from '@/lib/base'
import { localDay, locale, zone, type Lang, type Settings, type Studio } from '@/lib/types'
import { Icon } from './Art'
const city: [number, number] = [19.66667, 46.1]
function weekDay(date: string) {
  return new Date(date + 'T12:00:00Z').getUTCDay() || 7
}
function intervals(studio: Studio, date: string) {
  const special = studio.holidays.find((h) => h.day === date)
  if (special)
    return special.opens && special.closes
      ? [[special.opens.slice(0, 5), special.closes.slice(0, 5)]]
      : []
  return studio.hours
    .filter((h) => !h.staff_id && h.weekday === weekDay(date))
    .map((h) => [h.opens.slice(0, 5), h.closes.slice(0, 5)])
}
export function Hours({ studio, lang }: { studio: Studio; lang: Lang }) {
  const t = words(lang),
    s = studio.settings,
    [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])
  if (!s.hours_verified)
    return (
      <a className="textlink" href={'tel:' + s.phone}>
        {t.askHours}
        <Icon name="phone" />
      </a>
    )
  const today = localDay(now ?? new Date()),
    clock = now
      ? new Intl.DateTimeFormat('en-GB', {
          timeZone: zone,
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(now)
      : '',
    open = intervals(studio, today).some(([a, b]) => clock >= a && clock < b)
  const monday = new Date(today + 'T12:00:00Z')
  monday.setUTCDate(monday.getUTCDate() - weekDay(today) + 1)
  return (
    <div className="hours">
      {now && (
        <p className="status">
          <i className={open ? 'is-open' : ''} />
          {open ? t.open : t.closed}
        </p>
      )}
      <dl>
        {Array.from({ length: 7 }, (_, i) => {
          const day = new Date(+monday + i * 86400000),
            key = day.toISOString().slice(0, 10),
            ranges = intervals(studio, key)
          return (
            <div key={key} className={key === today ? 'today' : ''}>
              <dt>
                {new Intl.DateTimeFormat(locale(lang), { weekday: 'long', timeZone: zone }).format(
                  day,
                )}
                {studio.holidays.some((h) => h.day === key) && <small> · {t.specialHours}</small>}
              </dt>
              <dd>{ranges.length ? ranges.map((p) => p.join(' – ')).join(', ') : (!studio.holidays.some(h => h.day === key) && studio.hours.some(h => h.id === 'profile-1') ? t.notListed : t.closedDay)}</dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}
export function MapPanel({
  s,
  lang,
  consent,
  ask,
  dark,
}: {
  s: Settings
  lang: Lang
  consent: boolean
  ask: () => void
  dark: boolean
}) {
  const t = words(lang),
    el = useRef<HTMLDivElement>(null),
    map = useRef<GLMap | null>(null),
    frame = useRef(0),
    inView = useRef(false),
    abort = useRef<AbortController | null>(null),
    [seen, setSeen] = useState(false),
    [interactive, setInteractive] = useState(true),
    [failed, setFail] = useState(false),
    [routing, setRouting] = useState(false),
    [routeError, setRouteError] = useState(false)
  const verified = s.location_verified && s.longitude !== null && s.latitude !== null
  const dest: [number, number] = verified ? [s.longitude!, s.latitude!] : city
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!root.current) return
    const io = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry.isIntersecting
        if (entry.isIntersecting) setSeen(true)
        else {
          cancelAnimationFrame(frame.current)
          map.current?.stop()
        }
      },
      { rootMargin: '60px' },
    )
    io.observe(root.current)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!seen || !consent || !el.current) return
    let dead = false
    let instance: GLMap | undefined
    setFail(false)
    setInteractive(true)
    setRouteError(false)
    import('maplibre-gl')
      .then((gl) => {
        if (dead || !el.current) return
        const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches
        instance = new gl.Map({
          container: el.current,
          style:
            (dark ? process.env.NEXT_PUBLIC_MAP_STYLE_DARK : process.env.NEXT_PUBLIC_MAP_STYLE) ||
            'https://tiles.openfreemap.org/styles/positron',
          center: city,
          zoom: 12.2,
          attributionControl: { compact: true },
          interactive: true,
          canvasContextAttributes: { antialias: false },
          locale: { 'AttributionControl.ToggleAttribution': t.maps, 'Map.Title': t.cityMap },
        })
        const m = instance
        map.current = m
        m.scrollZoom.disable()
        m.touchZoomRotate.disableRotation()
        m.boxZoom.disable()
        m.dragRotate.disable()
        m.getCanvas().tabIndex = 0
        m.on('error', () => {
          if (!dead && !m.isStyleLoaded()) setFail(true)
        })
        m.on('load', () => {
          if (dead) return
          setFail(false)
          if (
            !(dark ? process.env.NEXT_PUBLIC_MAP_STYLE_DARK : process.env.NEXT_PUBLIC_MAP_STYLE)
          ) {
            for (const layer of m.getStyle().layers ?? []) {
              if (layer.type === 'background')
                m.setPaintProperty(layer.id, 'background-color', dark ? '#292c28' : '#edeadf')
              if (layer.type === 'fill') {
                const group = 'source-layer' in layer ? layer['source-layer'] : ''
                const fill =
                  group === 'water'
                    ? dark
                      ? '#344348'
                      : '#c5d0ca'
                    : group === 'building'
                      ? dark
                        ? '#4c4e47'
                        : '#d3cec0'
                      : dark
                        ? '#30362e'
                        : '#e3e0d4'
                m.setPaintProperty(layer.id, 'fill-color', fill)
              }
              if (
                layer.type === 'line' &&
                'source-layer' in layer &&
                layer['source-layer'] === 'transportation'
              )
                m.setPaintProperty(layer.id, 'line-color', dark ? '#818176' : '#88887c')
              if (layer.type === 'symbol' && layer.layout?.['text-field']) {
                m.setPaintProperty(layer.id, 'text-color', dark ? '#e4e2d6' : '#343a33')
                m.setPaintProperty(layer.id, 'text-halo-color', dark ? '#30362d' : '#eeeade')
              }
            }
          }
          if (verified) {
            const node = document.createElement('div')
            node.className = 'map-marker'
            node.style.backgroundImage = 'url(/animations/map-shears.svg)'
            node.setAttribute('aria-label', 'Hair Studio Grša')
            new gl.Marker({ element: node }).setLngLat([s.longitude!, s.latitude!]).addTo(m)
            m.easeTo({
              center: [s.longitude!, s.latitude!],
              zoom: 15.2,
              duration: reduce || !inView.current ? 0 : 850,
            })
          }
        })
      })
      .catch(() => {
        if (!dead) setFail(true)
      })
    return () => {
      dead = true
      abort.current?.abort()
      cancelAnimationFrame(frame.current)
      map.current = null
      instance?.remove()
    }
  }, [seen, consent, dark, verified, s.latitude, s.longitude, t.maps])
  function toggle() {
    const m = map.current
    if (!m) return
    const on = !interactive
    setInteractive(on)
    m.stop()
    if (on) {
      m.dragPan.enable()
      m.touchZoomRotate.enable()
      m.keyboard.enable()
      m.doubleClickZoom.enable()
    } else {
      m.dragPan.disable()
      m.touchZoomRotate.disable()
      m.keyboard.disable()
      m.doubleClickZoom.disable()
    }
    m.getCanvas().tabIndex = on ? 0 : -1
  }
  const routingBase = process.env.NEXT_PUBLIC_ROUTING_URL
  async function route() {
    const m = map.current
    if (!m || !routingBase || !verified) return
    setRouteError(false)
    setRouting(true)
    abort.current?.abort()
    const ctr = new AbortController()
    abort.current = ctr
    try {
      const position = await new Promise<GeolocationPosition>((ok, no) =>
        navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 30000 }),
      )
      if (ctr.signal.aborted) return
      const coords =
        [position.coords.longitude, position.coords.latitude].join(',') + ';' + dest.join(',')
      const resp = await fetch(
        routingBase.replace(/\/$/, '') + '/' + coords + '?geometries=geojson&overview=full',
        { signal: ctr.signal, referrerPolicy: 'no-referrer' },
      )
      const res = await resp.json(),
        points = res.routes?.[0]?.geometry?.coordinates as [number, number][] | undefined
      if (
        !resp.ok ||
        !points ||
        points.length < 2 ||
        points.some((p) => p.length < 2 || !p.every(Number.isFinite))
      )
        throw Error()
      if (ctr.signal.aborted || map.current !== m) return
      const geometry = (n: number) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates: points.slice(0, Math.max(2, n)) },
      })
      if (!m.getSource('visit-route')) {
        m.addSource('visit-route', { type: 'geojson', data: geometry(2) })
        m.addLayer({
          id: 'visit-route',
          type: 'line',
          source: 'visit-route',
          paint: { 'line-color': dark ? '#a66743' : '#86492b', 'line-width': 4 },
        })
      }
      const source = m.getSource('visit-route') as GeoJSONSource
      const bounds = points.reduce(
        (b, p) => [
          Math.min(b[0], p[0]),
          Math.min(b[1], p[1]),
          Math.max(b[2], p[0]),
          Math.max(b[3], p[1]),
        ],
        [180, 90, -180, -90],
      )
      const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches
      m.fitBounds(
        [
          [bounds[0], bounds[1]],
          [bounds[2], bounds[3]],
        ],
        { padding: 36, duration: reduce ? 0 : 400 },
      )
      cancelAnimationFrame(frame.current)
      const start = performance.now()
      function draw(now: number) {
        if (ctr.signal.aborted || !source || map.current !== m) return
        const ratio =
          reduce || document.hidden || !inView.current ? 1 : Math.min(1, (now - start) / 850)
        source.setData(geometry(Math.ceil(points!.length * ratio)))
        if (ratio < 1) frame.current = requestAnimationFrame(draw)
      }
      draw(start)
    } catch {
      if (!ctr.signal.aborted) setRouteError(true)
    } finally {
      if (!ctr.signal.aborted) setRouting(false)
    }
  }
  return (
    <div className="map-column" ref={root}>
      <div className="map-plate">
        <div className="map-paper" aria-hidden="true">
          <div className="map-orbit" />
          <div className="map-cross" />
          <div className="city-label">{t.city}</div>
        </div>
        {consent && seen && <div className={'gl-map ' + (failed ? 'failed' : '')} ref={el} />}
        {!consent && (
          <button className="map-load" onClick={ask}>
            <Icon name="pin" />
            {t.mapLoad}
            <Icon name="arrow" />
          </button>
        )}
        {consent && failed && (
          <span className="map-load" role="status">
            {t.mapFail}
          </span>
        )}
        {consent && seen && !failed && (
          <div className="map-tools">
            <button aria-pressed={interactive} onClick={toggle}>{interactive ? t.mapOff : t.mapOn}</button>
            <button aria-label={t.zoomIn} onClick={() => map.current?.zoomIn({ duration: 0 })}>
              +
            </button>
            <button aria-label={t.zoomOut} onClick={() => map.current?.zoomOut({ duration: 0 })}>
              −
            </button>
          </div>
        )}
      </div>
      <div className="plate-caption">
        <span>{verified ? s.address : t.cityMap}</span>
        <span>{t.city} / RS</span>
      </div>
      {verified && consent && routingBase && (
        <button className="textlink" disabled={routing} onClick={route}>
          {routing ? t.loading : t.route}
          <Icon name="diagonal" />
        </button>
      )}
      {routeError && <p role="alert">{t.routeFail}</p>}
    </div>
  )
}
export function Visit({
  studio,
  lang,
  consent,
  ask,
  dark,
}: {
  studio: Studio
  lang: Lang
  consent: boolean
  ask: () => void
  dark: boolean
}) {
  const t = words(lang),
    s = studio.settings,
    [copied, setCopied] = useState('')
  const has = s.location_verified && s.latitude !== null && s.longitude !== null
  return (
    <div className="visit-grid">
      <MapPanel s={s} lang={lang} consent={consent} ask={ask} dark={dark} />
      <div className="visit-info">
        <div>
          <h3>{t.location}</h3>
          <p>{s.address || t.mapNote}</p>
          <a
            href={
              has
                ? 'https://www.google.com/maps/dir/?api=1&destination=' +
                  s.latitude +
                  ',' +
                  s.longitude
                : s.address ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(s.address) : google
            }
            target="_blank"
            rel="noreferrer"
            className="textlink"
          >
            {s.address ? t.directions : t.google}
            <Icon name="diagonal" />
          </a>
          {has && (
            <div>
              <a
                href={
                  'https://www.google.com/maps/search/?api=1&query=' +
                  s.latitude +
                  ',' +
                  s.longitude
                }
                target="_blank"
                rel="noreferrer"
              >
                {t.maps}
              </a>
              <button
                className="textlink"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(s.address)
                    setCopied('copied')
                  } catch {
                    setCopied('copyFail')
                  }
                }}
              >
                {t.copy}
              </button>
              <span role="status">{copied ? t[copied as 'copied' | 'copyFail'] : ''}</span>
            </div>
          )}
        </div>
        <div>
          <h3>{t.hours}</h3>
          <Hours studio={studio} lang={lang} />
        </div>
        <div>
          <h3>{t.contact}</h3>
          <a className="contact-detail" href={'tel:' + s.phone}>
            {phoneText(s.phone)}
          </a>
          <a className="contact-detail" href={'mailto:' + s.email}>
            {s.email}
          </a>
        </div>
      </div>
    </div>
  )
}
