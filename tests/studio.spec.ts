import { test, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import copy from '../src/data/copy.json'
// Fixture SQL lives in one shared JS file for the Node and browser test suites.
// @ts-expect-error Node test fixtures are intentionally plain ESM.
import { seed, clean, testPool, ids } from './fixtures.mjs'
const host = 'http://127.0.0.1:3000'
test('public pages, 36 responsive views, themes, languages and fallbacks', async ({ page }) => {
  await mkdir('artifacts/screens', { recursive: true })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('grsa-test-saved')) localStorage.setItem('grsa-theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 940 })
    for (const l of ['sr', 'hu', 'en'] as const)
      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme })
        await page.goto('/' + l)
        await expect(page.locator('.opening')).toBeHidden()
        await page.locator('.hero-plate img').evaluate((img: HTMLImageElement) => img.decode())
        await page.evaluate(() => document.fonts.ready.then(() => true))
        await expect(page.getByRole('heading', { level: 1 })).toContainText(copy[l].headline1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        )
        await page.screenshot({
          path: 'artifacts/screens/' + width + '-' + l + '-' + theme + '.png',
          fullPage: true,
        })
      }
  }
  await page.goto('/en/book')
  await expect(page.getByRole('link', { name: '+381 60 517 7798', exact: true })).toHaveAttribute(
    'href',
    'tel:+381605177798',
  )
  await page.goto('/hu/gallery')
  const thumbnails = page.locator('.photo img')
  await expect(thumbnails).toHaveCount(4)
  await thumbnails.first().scrollIntoViewIfNeeded()
  await expect.poll(() => thumbnails.first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(640)
  await page.locator('.photo').first().click()
  await expect(page.getByRole('dialog').getByRole('link')).toHaveAttribute('href', /instagram.com.*Dd8944ljQCP/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('link', { name: '@hair_studio_grsa' }).first()).toHaveAttribute(
    'href',
    'https://www.instagram.com/hair_studio_grsa/',
  )
  await page.goto('/en/contact')
  await page.getByRole('button', { name: copy.en.mapLoad }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: copy.en.reject }).click()
  await expect(page.locator('.gl-map')).toHaveCount(0)
  await page.evaluate(() => sessionStorage.setItem('grsa-test-saved', '1'))
  await page.getByRole('button', { name: copy.en.theme }).click()
  const theme = await page.locator('html').getAttribute('data-theme')
  await page.reload({ waitUntil: 'commit' })
  await expect(page).toHaveURL(/\/en$/)
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme!)
  expect(errors).toEqual([])
})
test('authenticated administration, guest booking, persistence, policy and overlap', async ({
  page,
  request,
}) => {
  const pool: Pool = testPool()
  const inserted: string[] = []
  try {
    await clean(pool)
    await seed(pool)
    await page.goto('/admin')
    await page.getByLabel('E-pošta', { exact: true }).fill('owner@example.test')
    await page.getByLabel('Lozinka').fill('local-test-pass')
    await page.getByRole('button', { name: 'Prijavi se' }).click()
    await expect(page.getByRole('button', { name: 'Dodaj termin' })).toBeVisible()
    const publicAdmin = await request.get('/api/admin/state')
    expect(publicAdmin.status()).toBe(401)
    const csrf = await request.post('/api/book', { data: {} })
    expect(csrf.status()).toBe(403)
    for (let i = 0; i < 2; i++) {
      const a = await pool.query(
        "insert into studio.assets(kind,category,caption,approved_source,permission_note,published,image) values('gallery','details',$1,'QA','test fixture',true,$2) returning id",
        [
          { sr: 'Alat ' + i, hu: 'Eszköz ' + i, en: 'Tool ' + i },
          await (await import('sharp'))
            .default('public/images/details/tool-study.jpg')
            .resize(240)
            .webp()
            .toBuffer(),
        ],
      )
      inserted.push(a.rows[0].id)
    }
    await page.goto('/en/gallery')
    await page.locator('.photo').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('.viewer-controls')).toContainText('2 / 2')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const day = (
      await pool.query("select ((now() at time zone 'Europe/Belgrade')::date+3)::text as day")
    ).rows[0].day
    await page.goto('/en/book')
    await page.getByLabel(copy.en.selection, { exact: true }).selectOption(ids.service)
    await page.getByRole('button', { name: copy.en.nextAvailable }).click()
    await expect(page.locator('.time-list button[aria-pressed="true"]')).toHaveCount(1)
    await page.getByLabel(copy.en.date, { exact: true }).fill(day)
    await page.locator('.time-list button').first().click()
    await page.getByRole('button', { name: copy.en.next, exact: true }).click()
    await page.getByLabel(copy.en.name).fill('Test Client')
    await page.getByLabel(copy.en.phone, { exact: true }).fill('+381600000000')
    await page.getByLabel(copy.en.language).selectOption('hu')
    await expect(page.getByLabel(copy.hu.name)).toHaveValue('Test Client')
    await page.getByLabel(copy.hu.language).selectOption('sr')
    await expect(page.getByLabel(copy.sr.phone, { exact: true })).toHaveValue('+381600000000')
    await page.getByLabel(copy.sr.language).selectOption('hu')
    await page.getByLabel(copy.hu.language).selectOption('en')
    await expect(page.getByLabel(copy.en.name)).toHaveValue('Test Client')
    await page.getByLabel(copy.en.language).selectOption('hu')
    await page.getByLabel(copy.hu.consent).check()
    await page.getByRole('button', { name: copy.hu.next, exact: true }).click()
    await page.getByRole('button', { name: copy.hu.submit }).click()
    await expect(page.getByRole('heading', { name: copy.hu.confirmed })).toBeVisible()
    const link = page.getByRole('link', { name: copy.hu.manage, exact: true })
    const href = (await link.getAttribute('href'))!
    const id = href.split('#')[1].split('.')[0]
    const row = (
      await pool.query('select starts,status from studio.appointments where id=$1', [id])
    ).rows[0]
    expect(row.status).toEqual('confirmed')
    const repeat = await request.post('/api/book', {
      headers: { origin: host },
      data: {
        requestKey: randomUUID(),
        service: ids.service,
        staff: ids.staff,
        starts: new Date(row.starts).toISOString(),
        name: 'Test Other',
        phone: '+381600000001',
        lang: 'en',
        consent: true,
      },
    })
    expect(repeat.status()).toBe(409)
    await link.click()
    await page.getByRole('button', { name: copy.hu.move }).click()
    await page.getByLabel(copy.hu.date, { exact: true }).fill(day)
    await page.locator('.time-list button').nth(4).click()
    await page.getByRole('button', { name: copy.hu.saveMove }).click()
    await expect(page.getByRole('button', { name: copy.hu.saveMove })).toHaveCount(0)
    await page.getByRole('button', { name: copy.hu.cancel, exact: true }).click()
    await page.getByRole('button', { name: copy.hu.cancelConfirm }).click()
    await expect(page.getByRole('heading', { name: copy.hu.cancelled })).toBeVisible()
    await page.goto(href)
    await expect(page.getByRole('heading', { name: copy.hu.cancelled })).toBeVisible()
    const bad = await request.post('/api/manage/get', {
      headers: { origin: host },
      data: { token: id + '.wrong' },
    })
    expect(bad.status()).toBe(404)
    const notices = await pool.query(
      'select count(*)::int n from studio.notices where appointment_id=$1',
      [id],
    )
    expect(notices.rows[0].n).toBe(0)
    await pool.query('update studio.staff set active=false where id=$1', [ids.staff])
    await page.goto('/en/book')
    await expect(page.getByRole('heading', { name: copy.en.phoneBook })).toBeVisible()
  } finally {
    await pool.query('delete from studio.assets where id=any($1::uuid[])', [inserted])
    await clean(pool)
    await pool.end()
  }
})

test('approved map, route consent, provider failure and revocation', async ({ page, context }) => {
  const pool: Pool = testPool()
  const settings = (await pool.query('select data from studio.settings')).rows[0].data
  let tileRequests = 0, routeRequests = 0
  try {
    await pool.query('update studio.settings set data=$1', [
      { ...settings, address: 'QA entrance', location_verified: true, latitude: 46.101, longitude: 19.667 },
    ])
    await context.grantPermissions(['geolocation'], { origin: host })
    await context.setGeolocation({ latitude: 46.1, longitude: 19.666 })
    await page.route('https://tiles.openfreemap.org/styles/positron', async route => {
      tileRequests++
      await route.fulfill({ json: {
        version: 8, sources: {}, layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#eeeade' } }],
      } })
    })
    await page.route('https://route-fixture.invalid/**', async route => {
      routeRequests++
      if (routeRequests === 1) {
        await route.fulfill({ json: { routes: [{ geometry: { type: 'LineString', coordinates: [[19.666,46.1],[19.667,46.101]] } }] } })
      } else {
        await route.fulfill({ status: 503, json: {} })
      }
    })
    await page.goto('/en/contact')
    await expect(page.getByRole('link', { name: copy.en.directions })).toHaveAttribute('href', /destination=46\.101,19\.667$/)
    expect(tileRequests).toBe(0)
    await page.getByRole('button', { name: copy.en.mapLoad }).click()
    await page.getByRole('button', { name: copy.en.allow, exact: true }).click()
    await expect(page.locator('.map-marker')).toBeVisible()
    expect(tileRequests).toBe(1)
    const marker = page.locator('.map-marker')
    await page.waitForTimeout(1000) // let the initial camera settle before measuring a user drag
    const canvas = page.locator('.gl-map canvas')
    await canvas.scrollIntoViewIfNeeded()
    const initial = await marker.boundingBox()
    const bounds = (await canvas.boundingBox())!
    const x = bounds.x + bounds.width * .35, y = bounds.y + bounds.height * .4
    await expect.poll(() => page.evaluate(([cx, cy]) =>
      document.elementFromPoint(cx, cy)?.tagName, [x, y])).toBe('CANVAS')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 70, y + 30, { steps: 10 })
    await page.mouse.up()
    await expect.poll(async () => Math.abs((await marker.boundingBox())!.x - initial!.x)).toBeGreaterThan(30)
    await expect(page.getByRole('button', { name: copy.en.mapOff })).toBeVisible()
    await page.getByRole('button', { name: copy.en.zoomIn }).click()
    await page.getByRole('button', { name: copy.en.mapOff }).click()
    expect(routeRequests).toBe(0)
    await page.getByRole('button', { name: copy.en.route }).click()
    await expect.poll(() => routeRequests).toBe(1)
    await expect(page.getByRole('button', { name: copy.en.route })).toBeEnabled()
    await page.getByRole('button', { name: copy.en.route }).click()
    await expect(page.getByText(copy.en.routeFail, { exact: true })).toHaveAttribute('role', 'alert')
    await page.getByRole('button', { name: copy.en.cookies }).click()
    await page.getByRole('button', { name: copy.en.reject }).click()
    await expect(page.locator('.gl-map')).toHaveCount(0)
  } finally {
    await pool.query('update studio.settings set data=$1', [settings])
    await pool.end()
  }
})

test('approval mode, retry safety and unconfigured notification channels', async ({ request }) => {
  const pool: Pool = testPool()
  const headers = { origin: host }
  try {
    await clean(pool)
    await seed(pool)
    await pool.query("update studio.settings set data=data||$1::jsonb", [{
      approval: true, notify_email: true, notify_sms: true, notify_owner: true, reminders: true,
    }])
    const day = (await pool.query("select ((now() at time zone 'Europe/Belgrade')::date+3)::text as day")).rows[0].day
    const times = await request.get('/api/slots?' + new URLSearchParams({ service: ids.service, staff: ids.staff, day }))
    const start = (await times.json())[0]
    const input = { requestKey: randomUUID(), service: ids.service, staff: ids.staff, starts: start, name: 'Fixture Guest', phone: '+381600000002', email: 'qa@example.test', lang: 'sr', consent: true }
    const [a,b] = await Promise.all([request.post('/api/book',{headers,data:input}),request.post('/api/book',{headers,data:input})])
    expect(a.status()).toBe(201)
    expect(b.status()).toBe(201)
    const receipt = await a.json()
    expect((await b.json()).id).toBe(receipt.id)
    expect(receipt.status).toBe('pending')
    expect(receipt).not.toHaveProperty('phone')
    const unauth = await request.get('/api/cron')
    expect(unauth.status()).toBe(401)
    const login = await request.post('/api/admin/login', { headers, data: { email:'owner@example.test', password:'local-test-pass' }})
    expect(login.ok()).toBeTruthy()
    const confirmed = await request.post('/api/admin/change', { headers, data: { id:receipt.id, action:'confirmed' }})
    expect((await confirmed.json()).status).toBe('confirmed')
    const worker = await request.get('/api/cron', { headers: { authorization:'Bearer ' + process.env.CRON_SECRET }})
    expect(worker.ok()).toBeTruthy()
    const notices = (await pool.query('select event,state from studio.notices where appointment_id=$1',[receipt.id])).rows
    expect(notices.filter(n=>n.event==='confirmed').every(n=>n.state==='unconfigured')).toBe(true)
    expect(notices.some(n=>n.event==='reminder'&&n.state==='queued')).toBe(true)
    expect(notices.some(n=>n.state==='accepted')).toBe(false)
    await pool.query("update studio.settings set data=data||'{\"reminders\":false}'::jsonb")
    await pool.query("update studio.notices set deliver_at=now() where appointment_id=$1 and event='reminder'", [receipt.id])
    await request.get('/api/cron', { headers: { authorization:'Bearer ' + process.env.CRON_SECRET } })
    const disabled = await pool.query("select state from studio.notices where appointment_id=$1 and event='reminder'", [receipt.id])
    expect(disabled.rows.every(n => n.state === 'disabled')).toBe(true)
  } finally {
    await clean(pool)
    await pool.end()
  }
})

test('studio opening uses the supplied logo, waits for assets and restarts on reload', async ({ page }) => {
  await page.goto('/hu/gallery', { waitUntil: 'domcontentloaded' })
  const opening = page.locator('.opening')
  await expect(opening).toBeVisible()
  await expect(opening.locator('img')).toHaveAttribute('src', '/brand/grsa.jpg')
  await expect(opening).toBeHidden()
  await expect(page).toHaveURL(/\/hu\/gallery$/)
  await page.locator('.crumb').click()
  await expect(opening).toBeHidden()

  await page.goto('/hu/contact?from=test#details')
  await expect(opening).toBeHidden()
  await page.reload({ waitUntil: 'commit' })
  await expect(page).toHaveURL(/\/hu$/)
  await expect(opening).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hu')
  await expect(opening).toBeHidden()
  await page.evaluate(() => {
    history.replaceState(history.state, '', '/hu?from=test#main')
    scrollTo(0, document.body.scrollHeight)
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(/\/hu$/)
  await expect(opening).toBeVisible()
  await expect(opening.locator('.opening-rule')).toBeVisible()
  await expect(opening).toBeHidden()
  await expect(page.locator('.mast .brand-image')).toBeVisible()
  const logo = await page.locator('.mast .brand-image').evaluate((img: HTMLImageElement) => img.naturalWidth)
  expect(logo).toBe(150)
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('a slow hero keeps the gate until its deadline and missing scripts leave the site usable', async ({ page, browser }) => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const root = document.documentElement
      if (!root) return
      const start = root.getAttribute('data-studio-loading')
      if (start !== null) {
        performance.mark('opening-start', { startTime: Number(start) })
      } else if (performance.getEntriesByName('opening-start').length && !performance.getEntriesByName('opening-end').length) {
        performance.mark('opening-end')
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-studio-loading'] })
  })
  let release!: () => void
  const delay = new Promise<void>(resolve => { release = resolve })
  await page.route('**/images/details/optimized/**', async route => { await delay; await route.continue() })
  try {
    await page.goto('/sr', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.opening')).toBeVisible()
    await expect(page.locator('.opening')).toBeHidden({ timeout: 6000 })
    const duration = await page.evaluate(() => performance.measure('opening', 'opening-start', 'opening-end').duration)
    expect(duration).toBeGreaterThanOrEqual(2800)
    expect(duration).toBeLessThan(4000)
  } finally {
    release()
  }
  const staticPage = await browser.newPage({ javaScriptEnabled: false })
  try {
    await staticPage.goto(host + '/en/services')
    await expect(staticPage.locator('.opening')).toBeHidden()
    await expect(staticPage.locator('main h1')).toBeVisible()
  } finally {
    await staticPage.close()
  }
})
