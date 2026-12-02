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
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 940 })
    for (const l of ['sr', 'hu', 'en'] as const)
      for (const theme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: theme })
        await page.goto('/' + l)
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
  await expect(page.getByRole('link', { name: '+381 61 209 5002', exact: true })).toHaveAttribute(
    'href',
    'tel:+381612095002',
  )
  await page.goto('/hu/gallery')
  await expect(page.getByRole('link', { name: '@hair_studio_grsa' }).first()).toHaveAttribute(
    'href',
    'https://www.instagram.com/hair_studio_grsa/',
  )
  await page.goto('/en/contact')
  await page.getByRole('button', { name: copy.en.mapLoad }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: copy.en.reject }).click()
  await expect(page.locator('.gl-map')).toHaveCount(0)
  await page.getByRole('button', { name: copy.en.theme }).click()
  const theme = await page.locator('html').getAttribute('data-theme')
  await page.reload()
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
    await page.getByLabel(copy.en.date, { exact: true }).fill(day)
    await page.locator('.time-list button').first().click()
    await page.getByRole('button', { name: copy.en.next, exact: true }).click()
    await page.getByLabel(copy.en.name).fill('Test Client')
    await page.getByLabel(copy.en.phone, { exact: true }).fill('+381600000000')
    await page.getByLabel(copy.en.language).selectOption('hu')
    await expect(page.getByLabel(copy.hu.name)).toHaveValue('Test Client')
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
  } finally {
    await pool.query('delete from studio.assets where id=any($1::uuid[])', [inserted])
    await clean(pool)
    await pool.end()
  }
})
