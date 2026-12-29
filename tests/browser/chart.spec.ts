import { expect, test, type Page } from '@playwright/test'

const column = (page: Page, year: string) => page.locator('#numbers').getByRole('button', { name: new RegExp(`^${year}:`) })
const detail = (page: Page) => page.locator('.detail')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.headline')).toBeVisible()
})

test('moving the mouse from a year to its link keeps that year', async ({ page }) => {
  await column(page, '2023-24').click()
  const link = detail(page).getByRole('link', { name: '2023-24 may be in crores, not lakhs', exact: true })
  await link.scrollIntoViewIfNeeded()
  const from = (await column(page, '2023-24').boundingBox())!
  const to = (await link.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height - 30)
  await page.mouse.move(to.x + 40, to.y + to.height / 2, { steps: 40 })
  await expect(detail(page).getByRole('heading')).toHaveText('2023-24')
  await page.mouse.down()
  await page.mouse.up()
  await expect(page).toHaveURL(/#problem-1$/)
})

test('hovering does not change the chosen year', async ({ page }) => {
  await expect(detail(page).getByRole('heading')).toHaveText('2024-25')
  await column(page, '2017-18').hover()
  await expect(detail(page).getByRole('heading')).toHaveText('2024-25')
})

test('the keyboard can choose a year', async ({ page }) => {
  await column(page, '2024-25').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(column(page, '2023-24')).toBeFocused()
  await expect(detail(page).getByRole('heading')).toHaveText('2023-24')
  await page.keyboard.press('Home')
  await expect(detail(page).getByRole('heading')).toHaveText('2016-17')
  await page.keyboard.press('ArrowLeft')
  await expect(detail(page).getByRole('heading')).toHaveText('2016-17')
  await page.keyboard.press('End')
  await expect(detail(page).getByRole('heading')).toHaveText('2024-25')
  for (const [key, year] of [['Enter', '2018-19'], ['Space', '2019-20']] as const) {
    await column(page, year).focus()
    await page.keyboard.press(key)
    await expect(detail(page).getByRole('heading')).toHaveText(year)
  }
})

test('the suggestion is an outline beside the filed bar, and never replaces it', async ({ page }) => {
  await column(page, '2023-24').click()
  await expect(detail(page)).toContainText('Filed revenue₹8.91 lakh')
  await expect(detail(page)).toContainText('Suggested revenue₹8.91 crore')
  await expect(detail(page)).toContainText('Needs verification')
  await expect(page.locator('.bar-revenue.suggested')).toHaveCount(0)
  await page.getByRole('button', { name: 'With suggestion' }).click()
  const outline = page.locator('.bar-revenue.suggested')
  await expect(outline).toHaveCount(1)
  await expect(outline).toHaveCSS('border-top-style', 'dashed')
  await expect(column(page, '2023-24').locator('.bar-revenue:not(.suggested) .value')).toHaveText('0.09')
})

test('a year after an unverified one shows no confirmed growth', async ({ page }) => {
  await expect(detail(page)).toContainText('76% above 2022-23, two years earlier')
  await expect(page.locator('main')).not.toContainText(/26%/)
})

for (const width of [375, 1366]) {
  test(`a far larger filed figure is cut short, and no label covers a title, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    const filings = [300, 400, 45000, 600].map((revenue, index) => ({
      id: `A${index}`, form: 'AOC-4', filed: `${2020 + index}-10-20`, financial_year: `${2019 + index}-${20 + index}`, unit: 'lakhs', revenue, profit: 20,
    }))
    await page.getByRole('button', { name: 'Open a file' }).click()
    await page.locator('#paste').fill(JSON.stringify({ company: 'Big', filings }))
    await page.getByRole('button', { name: 'Read this text' }).click()
    await expect(page.locator('#numbers .lead')).toContainText('2021-22 is cut short')
    await expect(page.locator('.column.cut .bar-revenue')).toHaveCount(1)
    const title = (await page.locator('.panel-title.lower').boundingBox())!
    const label = (await page.locator('.bar-profit .value').first().boundingBox())!
    expect(label.y).toBeGreaterThanOrEqual(title.y + title.height - 3)
  })
}

for (const width of [320, 375]) {
  test(`no chart label is cut off at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    for (const view of ['As filed', 'With suggestion']) {
      await page.getByRole('button', { name: view, exact: true }).click()
      const cut = await page.locator('.plot').evaluate((plot) => {
        const { left, right } = plot.getBoundingClientRect()
        const labels = [...plot.querySelectorAll('.value, .gap-label, .year-label')]
        return {
          scroll: plot.scrollWidth - plot.clientWidth,
          labels: labels.filter((label) => label.getBoundingClientRect().left < left || label.getBoundingClientRect().right > right).map((label) => label.textContent),
        }
      })
      expect(cut).toEqual({ scroll: 0, labels: [] })
    }
  })
}

for (const width of [320, 375, 768, 1366]) {
  test(`choosing the first year leaves the profit title uncovered at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await column(page, '2016-17').click()
    await expect(column(page, '2016-17')).toHaveAttribute('aria-pressed', 'true')
    const covered = await page.locator('.panel-title.lower').evaluate((title: HTMLElement) => {
      title.scrollIntoView({ block: 'center' })
      title.style.pointerEvents = 'auto'
      const { left, top, width, height } = title.getBoundingClientRect()
      const points = [0.02, 0.1, 0.25, 0.5, 0.75, 0.98]
      const hidden = points.filter((share) => document.elementFromPoint(left + width * share, top + height / 2) !== title)
      title.style.pointerEvents = ''
      return hidden
    })
    expect(covered).toEqual([])
    const title = (await page.locator('.panel-title.lower').boundingBox())!
    await column(page, '2024-25').click()
    await page.mouse.click(title.x + 8, title.y + title.height / 2)
    await expect(detail(page).getByRole('heading')).toHaveText('2016-17')
  })
}
