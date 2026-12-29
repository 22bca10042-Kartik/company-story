import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const openPage = async (page: Page, path = '/') => {
  await page.goto(path)
  await expect(page.locator('main h1')).toBeVisible()
}
const saved = async (page: Page, button: RegExp) => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()])
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') }
}
const upload = async (page: Page, name: string, text: string) => {
  await page.getByRole('button', { name: 'Open a file' }).click()
  await page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) })
}

test('every problem link lands on its problem', async ({ page }) => {
  await openPage(page)
  const links = await page.locator('main a[href^="#problem-"]').evaluateAll((all) => [...new Set(all.map((link) => link.getAttribute('href')!))])
  expect(links.length).toBeGreaterThan(5)
  for (const href of links) {
    await page.locator(`main a[href="${href}"]`).first().click()
    await expect(page.locator(href)).toBeInViewport()
  }
})

test('the original filings download without a single change', async ({ page }) => {
  await openPage(page)
  const { name, text } = await saved(page, /filings \(JSON\)/)
  expect(name).toBe('tarangini-packaging-private-limited-filings.json')
  expect(text).toBe(await readFile('public/filings.json', 'utf8'))
})

test('the other downloads say what is not verified', async ({ page }) => {
  await openPage(page)
  expect((await saved(page, /figures \(CSV\)/)).text).toMatch(/2023-24,S1239,891000,77000,89100000,7700000,Needs verification/)
  expect(JSON.parse((await saved(page, /reading \(JSON\)/)).text).years[7].status).toBe('Needs verification')
})

test('search finds filings and explains an empty result', async ({ page }) => {
  await openPage(page)
  const search = page.getByRole('searchbox')
  await search.fill('farah')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await search.fill('zzz'.repeat(200))
  await expect(page.locator('#filings').getByRole('status')).toContainText('No filing matches')
  await page.getByRole('button', { name: 'Clear the search' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(19)
})

test('the checklist is copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openPage(page)
  await page.getByRole('button', { name: /Copy the checklist/ }).click()
  await expect(page.locator('.copy').getByRole('status')).toContainText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('2023-24 may be in crores, not lakhs')
})

test('a good file opens and replaces the company', async ({ page }) => {
  await openPage(page)
  const filings = [2020, 2021].map((year, index) => ({ id: `Q${index}`, form: 'AOC-4', filed: `${year + 1}-10-01`, financial_year: `${year}-${year - 1999}`, unit: 'lakhs', revenue: 10 + index, profit: 1 }))
  await upload(page, 'other.json', JSON.stringify({ company: 'Other Foods', filings }))
  await expect(page.locator('main h1')).toHaveText('Other Foods')
  await expect(page.locator('footer')).not.toContainText('Tarangini')
})

test('bad files get a clear message and a way back', async ({ page }) => {
  await openPage(page)
  for (const [text, title] of [['', 'This file is empty'], ['{ "filings": [', 'This file is not valid JSON'], ['{"a":1}', 'There is no list of filings here']]) {
    await upload(page, 'bad.json', text!)
    await expect(page.getByRole('alert')).toContainText(title!)
  }
  await page.getByRole('link', { name: 'Show Tarangini Packaging' }).click()
  await expect(page.locator('.headline')).toBeVisible()
})

test('losing the connection offers another try', async ({ page }) => {
  await page.route('**/filings.json', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('The filings did not load')
  await page.unroute('**/filings.json')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.headline')).toBeVisible()
})

test('on a phone a problem link opens the full explanation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openPage(page)
  await expect(page.locator('#problem-3 details dl')).toBeHidden()
  await page.locator('.facts a[href="#problem-3"]').click()
  await expect(page.locator('#problem-3 details dl')).toBeVisible()
  await expect(page.locator('#problem-3')).toBeInViewport()
})

test('on a phone the page stays under ten screens, with eight filings first', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openPage(page)
  await expect(page.locator('tbody tr')).toHaveCount(8)
  await page.getByRole('button', { name: /Show more/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(19)
  await page.reload()
  await expect(page.locator('tbody tr')).toHaveCount(8)
  expect(await page.evaluate(() => document.documentElement.scrollHeight / innerHeight)).toBeLessThan(10)
})
