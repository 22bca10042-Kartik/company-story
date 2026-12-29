import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const SIZES = [[320, 640], [375, 812], [1366, 768]] as const
const PAGES = ['/', '/?try=damaged', '/?try=broken', '/?try=empty', '/?try=long']

for (const [width, height] of SIZES) {
  test.describe(`${width} wide`, () => {
    test.use({ viewport: { width, height } })
    for (const path of PAGES) {
      test(`${path} fits and has no accessibility faults`, async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', (error) => errors.push(error.message))
        page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
        await page.goto(path)
        await expect(page.locator('main h1')).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
        expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.html}`)).toEqual([])
        expect(errors).toEqual([])
      })
    }
    test('the file window and the open details have no accessibility faults', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: 'With suggestion' }).click()
      await page.locator('details').evaluateAll((all) => all.forEach((item) => item.setAttribute('open', '')))
      expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([])
      await page.getByRole('button', { name: 'Open a file' }).click()
      expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    })
  })
}
