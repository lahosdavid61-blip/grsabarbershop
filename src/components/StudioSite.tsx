'use client'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { google, instagram } from '@/lib/base'
import { storage } from '@/lib/client'
import { words } from '@/lib/copy'
import { languages, price, url, type Lang, type Page, type Studio } from '@/lib/types'
import { Icon, Scissors, Clipper, Strand } from './Art'
import { Booking, Manage } from './Booking'
import { Gallery } from './Gallery'
import { Visit } from './Visit'
import { Dialog } from './Dialog'
function Brand({ studio, dark }: { studio: Studio; dark: boolean }) {
  const asset =
    (dark ? studio.assets.find((a) => a.kind === 'logo_dark') : undefined) ??
    studio.assets.find((a) => a.kind === 'logo')
  return asset ? (
    <img className="brand-image" src={'/media/' + asset.id} alt="Hair Studio Grša" />
  ) : (
    <span className="brand-type">
      <b>Grša</b>
      <small>
        Hair
        <br />
        Studio
      </small>
    </span>
  )
}
const heroSizes = '(max-width: 700px) 90vw, (min-width: 1600px) 720px, 46vw'
function toolSources(format: string, mobile: boolean) {
  const prefix = '/images/details/optimized/' + (mobile ? 'mobile-' : 'shears-')
  return (mobile ? [360, 540, 720] : [384, 768, 1120])
    .map(width => prefix + width + '.' + format + ' ' + width + 'w')
    .join(', ')
}

function Intro({ studio, dark }: { studio: Studio; dark: boolean }) {
  const [phase, setPhase] = useState<'hidden' | 'waiting' | 'opening'>('hidden')
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      if (sessionStorage.getItem('grsa-cut')) return
      sessionStorage.setItem('grsa-cut', '1')
    } catch {
      return
    }
    const image = document.querySelector<HTMLImageElement>('.hero-plate img')
    if (!image || (image.complete && document.fonts.status === 'loaded')) return
    let active = true
    let finish: ReturnType<typeof setTimeout>
    setPhase('waiting')
    const hardStop = setTimeout(() => {
      active = false
      setPhase('hidden')
    }, 1250)
    Promise.all([document.fonts.ready, image.decode()]).then(() => {
      if (!active) return
      if (document.hidden) { setPhase('hidden'); return }
      setPhase('opening')
      finish = setTimeout(() => setPhase('hidden'), 620)
    }).catch(() => { if (active) setPhase('hidden') })
    return () => {
      active = false
      clearTimeout(hardStop)
      clearTimeout(finish)
    }
  }, [])
  return phase !== 'hidden' ? (
    <div className="intro-cut" data-phase={phase} aria-hidden="true">
      <div />
      <div />
      <span>
        <Brand studio={studio} dark={dark} />
        <Scissors />
      </span>
    </div>
  ) : null
}
export function StudioSite({
  initialLang,
  page,
  studio,
}: {
  initialLang: Lang
  page: Page
  studio: Studio
}) {
  const [lang, setLang] = useState(initialLang),
    [dark, setDark] = useState(false),
    [menu, setMenu] = useState(false),
    [preferences, setPrefs] = useState(false),
    [maps, setMaps] = useState(false),
    [barHidden, setBarHidden] = useState(page === 'home')
  const heroAction = useRef<HTMLAnchorElement>(null),
    footer = useRef<HTMLElement>(null),
    plate = useRef<HTMLElement>(null),
    t = words(lang),
    s = studio.settings
  const bookHref = url(lang, 'book'),
    bookText = t.book,
    home = page === 'home'
  const heroAsset = studio.assets.find((a) => a.kind === 'hero'),
    links: Page[] = ['services', 'gallery', 'about', 'contact']
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark')
    setMaps(storage('maps') === 'yes')
    const mq = matchMedia('(prefers-color-scheme:dark)')
    const sync = () => {
      if (!storage('theme')) {
        document.documentElement.dataset.theme = mq.matches ? 'dark' : 'light'
        setDark(mq.matches)
      }
    }
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    if (!footer.current) return
    const visible = new Set<Element>()
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target)
        else visible.delete(entry.target)
      }
      setBarHidden(visible.size > 0)
    })
    io.observe(footer.current)
    if (heroAction.current) io.observe(heroAction.current)
    return () => io.disconnect()
  }, [page])
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            e.target.classList.add('inview')
            io.unobserve(e.target)
          }
      },
      { threshold: 0.12 },
    )
    document.querySelectorAll('.cut-reveal').forEach((v) => io.observe(v))
    return () => io.disconnect()
  }, [page])
  useEffect(() => {
    const frame = plate.current
    if (
      !frame ||
      !matchMedia('(pointer:coarse) and (prefers-reduced-motion:no-preference)').matches
    )
      return
    let raf = 0,
      visible = false
    function update() {
      raf = 0
      if (visible && !document.hidden && frame)
        frame.style.setProperty(
          '--dy',
          Math.max(-4, Math.min(4, frame.getBoundingClientRect().top / 100)) + 'px',
        )
    }
    function scroll() {
      if (visible && !raf) raf = requestAnimationFrame(update)
    }
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) scroll()
    })
    io.observe(frame)
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      io.disconnect()
      window.removeEventListener('scroll', scroll)
      cancelAnimationFrame(raf)
    }
  }, [])
  function language(l: Lang) {
    setLang(l)
    document.documentElement.lang = l === 'sr' ? 'sr-Latn' : l
    storage('language', l)
    document.cookie =
      'grsa_lang=' +
      l +
      '; Path=/; SameSite=Lax; Max-Age=31536000' +
      (location.protocol === 'https:' ? '; Secure' : '')
    history.replaceState(history.state, '', url(l, page) + location.search + location.hash)
    const text = words(l)
    document.title = (home ? text.city : text[page]) + ' | Hair Studio Grša'
    document.querySelector('meta[name="description"]')?.setAttribute('content', text.meta)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', text.meta)
    document.querySelector('meta[property="og:locale"]')?.setAttribute('content', { sr: 'sr_RS', hu: 'hu_HU', en: 'en_GB' }[l])
    const alternate = document.querySelector<HTMLLinkElement>(
      'link[rel="alternate"][hreflang="' + (l === 'sr' ? 'sr-Latn' : l) + '"]',
    )
    if (alternate) document.querySelector('link[rel="canonical"]')?.setAttribute('href', alternate.href)
  }
  function theme() {
    const value = !dark
    setDark(value)
    document.documentElement.dataset.theme = value ? 'dark' : 'light'
    storage('theme', value ? 'dark' : 'light')
  }
  function permission(value: boolean) {
    storage('maps', value ? 'yes' : 'no')
    setMaps(value)
    setPrefs(false)
  }
  const closePrefs = useCallback(() => setPrefs(false), [])
  const bookButton = (
    <a
      href={bookHref}
      ref={heroAction}
      className="button booking-cta"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion:reduce)').matches)
          return
        const r = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--mx', (e.clientX - r.left - r.width / 2) * 0.028 + 'px')
      }}
      onPointerLeave={(e) => e.currentTarget.style.removeProperty('--mx')}
    >
      {bookText}
      <Icon name="arrow" />
    </a>
  )
  const nav = (
    <>
      {links.map((p) => (
        <a key={p} aria-current={page === p ? 'page' : undefined} href={url(lang, p)}>
          {t[p]}
        </a>
      ))}
    </>
  )
  const languageControl = (
    <label className="language">
      <span className="sr-only">{t.language}</span>
      <select
        aria-label={t.language}
        value={lang}
        onChange={(e) => language(e.target.value as Lang)}
      >
        {languages.map((l) => (
          <option key={l} value={l}>
            {l.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  )
  function blockTitle(title: string, link?: Page) {
    return (
      <div className="section-head">
        <h2>{title}</h2>
        {link && (
          <a className="textlink" href={url(lang, link)}>
            {link === 'services' ? t.fullMenu : t.works}
            <Icon name="arrow" />
          </a>
        )}
      </div>
    )
  }
  const menuList = (
    <div className="service-sheet cut-reveal">
      <div className="sheet-mark">
        <Clipper />
      </div>
      {studio.services.length ? (
        <div className="service-rows">
          {(home ? studio.services.slice(0, 4) : studio.services).map((v) => (
            <div key={v.id} className="service-row">
              <div>
                <h3>{v.name[lang]}</h3>
                {v.description[lang] && <p>{v.description[lang]}</p>}
              </div>
              <small>
                {v.minutes} {t.minute}
              </small>
              <strong>{price(v.price, lang)}</strong>
              <a
                aria-label={bookText + ' · ' + v.name[lang]}
                href={
                  s.calendar_mode === 'internal' && !studio.staff.some(p => p.services.includes(v.id))
                    ? 'tel:' + s.phone
                    : bookHref + '?service=' + v.id
                }
                className="round"
              >
                <Icon name="arrow" />
              </a>
            </div>
          ))}
        </div>
      ) : (
        <div className="sheet-contact">
          <p>{t.servicesNote}</p>
          <a href={'tel:' + s.phone} className="textlink">
            {t.call}
            <Icon name="diagonal" />
          </a>
        </div>
      )}
    </div>
  )
  const about = (
    <div className="about-copy">
      <div>
        <p>{t.aboutText}</p>
        <div className="byline">
          <span>{t.owner}</span>
          <b>Siniša Gršić</b>
        </div>
      </div>
      <div className="about-links">
        <h3>{t.reviews}</h3>
        <a className="textlink" target="_blank" rel="noreferrer" href={google}>
          {t.google}
          <Icon name="diagonal" />
        </a>
        {studio.staff.length > 0 && (
          <>
            <h3>{t.team}</h3>
            <p>{studio.staff.map((s) => s.name).join(' · ')}</p>
          </>
        )}
      </div>
    </div>
  )
  return (
    <>
      {home && !heroAsset && [true, false].map(mobile => (
        <link key={String(mobile)} rel="preload" as="image" type="image/avif" fetchPriority="high"
          media={mobile ? '(max-width: 700px)' : '(min-width: 701px)'}
          imageSrcSet={toolSources('avif', mobile)} imageSizes={heroSizes} />
      ))}
      <a className="skip" href="#main">
        {t.skip}
      </a>
      <header className="mast">
        <a className="brand" href={url(lang)} aria-label={(studio.assets.some(a => a.kind === 'logo') ? 'Hair Studio Grša' : 'Grša Hair Studio') + ' · ' + t.home}>
          <Brand studio={studio} dark={dark} />
        </a>
        <nav aria-label={t.menu} className="desktop-nav">
          {nav}
        </nav>
        <div className="tools">
          {languageControl}
          <button className="round" onClick={theme} aria-label={t.theme} aria-pressed={dark}>
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          <a href={bookHref} className="header-book">
            {bookText}
            <Icon name="diagonal" size={16} />
          </a>
          <button
            className="round mobile-menu"
            aria-label={t.menu}
            aria-expanded={menu}
            onClick={() => setMenu(true)}
          >
            <Icon name="menu" />
          </button>
        </div>
      </header>
      {menu && (
        <Dialog label={t.menu} close={() => setMenu(false)} className="menu-dialog">
          <div>
            <button className="round" aria-label={t.close} onClick={() => setMenu(false)}>
              <Icon name="close" />
            </button>
            <nav>
              <a href={url(lang)}>{t.home}</a>
              {nav}
              <a href={bookHref}>{bookText}</a>
            </nav>
          </div>
        </Dialog>
      )}
      <main id="main" tabIndex={-1}>
        {home ? (
          <>
            <Intro studio={studio} dark={dark} />
            <section className="hero wrap">
              <div className="hero-copy">
                <p className="eyebrow">
                  <span className="flag" />
                  Hair Studio Grša <i /> {t.city}
                </p>
                <h1>
                  <span>{t.headline1}</span>
                  <span>{t.headline2}</span>
                  <span className="ink-accent">{t.headline3}</span>
                </h1>
                <p className="lead">{t.heroIntro}</p>
                <div className="hero-actions">
                  {bookButton}
                  <a href={url(lang, 'gallery')} className="textlink">
                    {t.works}
                    <Icon name="diagonal" size={17} />
                  </a>
                </div>
              </div>
              <figure
                className="hero-plate"
                ref={plate}
                onPointerMove={(e) => {
                  if (
                    e.pointerType !== 'mouse' ||
                    matchMedia('(prefers-reduced-motion:reduce)').matches
                  )
                    return
                  const b = e.currentTarget.getBoundingClientRect()
                  e.currentTarget.style.setProperty(
                    '--dx',
                    ((e.clientX - b.left) / b.width) * 6 - 3 + 'px',
                  )
                  e.currentTarget.style.setProperty(
                    '--dy',
                    ((e.clientY - b.top) / b.height) * 6 - 3 + 'px',
                  )
                }}
                onPointerLeave={(e) => {
                  e.currentTarget.style.removeProperty('--dx')
                  e.currentTarget.style.removeProperty('--dy')
                }}
              >
                <div className="plate-image">
                  {heroAsset ? (
                    <Image src={'/media/' + heroAsset.id} alt={heroAsset.caption[lang]} fill unoptimized fetchPriority="high" loading="eager" />
                  ) : (
                    <picture>
                      {(['avif', 'webp'] as const).map(format => (
                        <source key={'mobile-' + format} type={'image/' + format} media="(max-width: 700px)"
                          sizes={heroSizes} srcSet={toolSources(format, true)} />
                      ))}
                      {(['avif', 'webp'] as const).map(format => (
                        <source key={format} type={'image/' + format} sizes={heroSizes} srcSet={toolSources(format, false)} />
                      ))}
                      <img src="/images/details/tool-study.jpg" alt={t.toolAlt} loading="eager" fetchPriority="high" width={1122} height={1402} />
                    </picture>
                  )}
                  <span className="corner top" />
                  <span className="corner bottom" />
                </div>
                <figcaption className="plate-caption">
                  <span>{heroAsset ? heroAsset.caption[lang] : t.tool}</span>
                  <em />
                  <span>{heroAsset ? 'Hair Studio Grša' : t.study}</span>
                </figcaption>
              </figure>
            </section>
            <div className="info-strip">
              <div className="wrap">
                <a href={url(lang, 'contact')}>
                  <Icon name="pin" />
                  {t.city}, {t.country}
                </a>
                <a href={'tel:' + s.phone}>
                  <Icon name="phone" />
                  {s.phone.replace('+381612095002', '+381 61 209 5002')}
                </a>
                <a href={instagram} target="_blank" rel="noreferrer">
                  <Icon name="instagram" />
                  @hair_studio_grsa
                  <Icon name="diagonal" size={15} />
                </a>
              </div>
            </div>
            <section className="section wrap">
              {blockTitle(t.servicesTitle, 'services')}
              {menuList}
            </section>
            <section className="editorial-band">
              <div className="wrap">
                {blockTitle(
                  t.galleryTitle,
                  studio.assets.some((a) => a.kind === 'gallery') ? 'gallery' : undefined,
                )}
                <Gallery assets={studio.assets} lang={lang} preview />
              </div>
            </section>
            <section className="section wrap cut-reveal">
              {blockTitle(t.aboutTitle)}
              {about}
            </section>
            <section className="section wrap visit">
              {blockTitle(t.mapTitle)}
              <Visit
                studio={studio}
                lang={lang}
                consent={maps}
                ask={() => setPrefs(true)}
                dark={dark}
              />
            </section>
          </>
        ) : (
          <div className="inner wrap">
            <a href={url(lang)} className="crumb">
              <Icon name="back" size={16} />
              {t.home}
            </a>
            <div className="inner-heading">
              <h1>
                {page === 'services'
                  ? t.servicesTitle
                  : page === 'gallery'
                    ? t.galleryTitle
                    : page === 'contact'
                      ? t.mapTitle
                      : page === 'about'
                        ? t.aboutTitle
                        : t[page]}
              </h1>
              <Strand />
            </div>
            {page === 'services' && menuList}
            {page === 'about' && about}
            {page === 'gallery' && <Gallery assets={studio.assets} lang={lang} />}
            {page === 'contact' && (
              <Visit
                studio={studio}
                lang={lang}
                consent={maps}
                ask={() => setPrefs(true)}
                dark={dark}
              />
            )}
            {page === 'book' && <Booking studio={studio} lang={lang} />}
            {page === 'manage' && <Manage lang={lang} phone={s.phone} />}
            {['privacy', 'terms', 'cancellation'].includes(page) && (
              <article className="legal">
                <p>
                  {page === 'privacy'
                    ? t.privacyBody
                    : page === 'terms'
                      ? t.termsBody
                      : t.cancelBody}
                </p>
                {page === 'privacy' && (
                  <>
                    <p>
                      {t.retention} · {s.retention_days}
                    </p>
                    <p>{t.essential}</p>
                    <p>{t.mapConsent}</p>
                    <button className="textlink" onClick={() => setPrefs(true)}>
                      {t.cookies}
                    </button>
                  </>
                )}
                {page === 'cancellation' && (
                  <>
                    {s.allow_cancel && (
                      <p>
                        {t.cutoffCancel} · {s.cancel_hours}
                      </p>
                    )}
                    {s.allow_move && (
                      <p>
                        {t.cutoffMove} · {s.move_hours}
                      </p>
                    )}
                  </>
                )}
                <p>
                  <a href={'mailto:' + s.email}>{s.email}</a>
                </p>
                <small>{t.legalDraft}</small>
              </article>
            )}
          </div>
        )}
      </main>
      <footer ref={footer} className="footer">
        <div className="wrap foot-top">
          <a className="brand" href={url(lang)}>
            <Brand studio={studio} dark={dark} />
          </a>
          <span>
            {t.city} / {t.country}
          </span>
          <a className="textlink" href={instagram} target="_blank" rel="noreferrer">
            Instagram
            <Icon name="diagonal" />
          </a>
        </div>
        <div className="wrap foot-bottom">
          {(['privacy', 'terms', 'cancellation'] as Page[]).map((p) => (
            <a key={p} href={url(lang, p)}>
              {t[p]}
            </a>
          ))}
          <button onClick={() => setPrefs(true)}>{t.cookies}</button>
        </div>
      </footer>
      {!barHidden && !preferences && !menu && !['book', 'manage'].includes(page) && (
        <div className="sticky-cta">
          <a href={bookHref}>
            {bookText}
            <Icon name="arrow" />
          </a>
          <a href={'tel:' + s.phone} aria-label={t.call}>
            <Icon name="phone" />
          </a>
        </div>
      )}
      {preferences && (
        <Dialog close={closePrefs} label={t.cookies} className="prefs">
          <div>
            <button className="round dismiss" onClick={closePrefs} aria-label={t.close}>
              <Icon name="close" />
            </button>
            <h2>{t.cookies}</h2>
            <p>{t.essential}</p>
            <p>{t.mapConsent}</p>
            <div className="actions">
              <button className="button secondary" onClick={() => permission(false)}>
                {t.reject}
              </button>
              <button className="button secondary" onClick={() => permission(true)}>
                {t.allow}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
