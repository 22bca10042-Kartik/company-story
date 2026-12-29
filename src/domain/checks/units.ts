import { groupBy } from '../group'
import { formatMoney, UNIT_SIZE } from '../money'
import type { Check, Figures, Issue, Unit } from '../types'
import { list, sentenceCase } from '../words'
import { accountsOf } from './select'

const SUSPICIOUS = 10
const BELIEVABLE = 4
const HUGE_JUMP = 30

const UNITS = Object.keys(UNIT_SIZE) as Unit[]
const gap = (a: number, b: number) => Math.exp(Math.abs(Math.log(a / b)))

export const checkMixedUnits: Check = (filings) => {
  const accounts = accountsOf(filings)
  const groups = groupBy(accounts, ({ figures }) => figures.unit)
  if (groups.size < 2) return { filings, issues: [] }

  const usual = [...groups].sort(([, a], [, b]) => b.length - a.length)[0]![0]
  const others = accounts.filter(({ figures }) => figures.unit !== usual)
  return {
    filings,
    issues: [
      {
        code: 'mixed-units',
        title: 'The accounts use different units',
        found: `Most accounts are in ${usual}, but ${list(others.map(({ year, figures }) => `${year} is in ${figures.unit}`), 4)}.`,
        action: 'We converted every figure to rupees before comparing years.',
        outcome: 'fixed',
        weight: 50,
        years: [],
        filings: others.map(({ key }) => key),
      },
    ],
  }
}

/**
 * A figure is only changed when the years on both sides agree that it is wrong
 * and another unit makes it fit. With one neighbour we report and change nothing.
 */
export const checkUnitSlips: Check = (filings) => {
  const issues: Issue[] = []
  const corrected = new Map<number, Figures>()
  const accounts = accountsOf(filings).filter(({ figures }) => figures.revenue > 0)

  accounts.forEach((filing, index) => {
    const before = accounts[index - 1]
    const after = accounts[index + 1]
    if (!before || !after) return
    const value = filing.figures.revenue
    const low = Math.min(before.figures.revenue, after.figures.revenue)
    const high = Math.max(before.figures.revenue, after.figures.revenue)
    if (value * SUSPICIOUS >= low && value <= high * SUSPICIOUS) return

    const expected = Math.sqrt(low * high)
    const { unit, revenue, profit } = filing.figures
    const best = UNITS.filter((candidate) => candidate !== unit)
      .map((candidate) => ({ candidate, factor: UNIT_SIZE[candidate] / UNIT_SIZE[unit] }))
      .sort((a, b) => gap(revenue * a.factor, expected) - gap(revenue * b.factor, expected))[0]!
    if (gap(revenue * best.factor, expected) > BELIEVABLE) return

    const fixed: Figures = {
      unit: best.candidate,
      revenue: Math.round(revenue * best.factor),
      profit: Math.round(profit * best.factor),
    }
    corrected.set(filing.key, fixed)
    issues.push({
      code: 'unit-slip',
      title: `${filing.year} looks like it is in ${best.candidate}, not ${unit}`,
      found: `${filing.id} says revenue was ${formatMoney(revenue)}. The accounts before it show ${formatMoney(before.figures.revenue)} (${before.year}) and the ones after show ${formatMoney(after.figures.revenue)} (${after.year}).`,
      action: `We read the figures as ${best.candidate}: revenue ${formatMoney(fixed.revenue)} and profit ${formatMoney(fixed.profit)}. That fits the years on both sides.`,
      confirm: `Check the unit on the original ${filing.id} accounts.`,
      outcome: 'assumed',
      weight: 100,
      years: [filing.year],
      filings: [filing.key],
    })
  })

  const settled = accounts.map((filing) => ({ ...filing, figures: corrected.get(filing.key) ?? filing.figures }))
  settled.slice(1).forEach((filing, index) => {
    const before = settled[index]!
    if (gap(filing.figures.revenue, before.figures.revenue) < HUGE_JUMP) return
    issues.push({
      code: 'huge-jump',
      title: `Revenue changes suddenly in ${filing.year}`,
      found: `It goes from ${formatMoney(before.figures.revenue)} in ${before.year} to ${formatMoney(filing.figures.revenue)}.`,
      action: 'We changed nothing. There are not enough years around it to say whether the unit is wrong.',
      confirm: sentenceCase(`check the units on ${before.id} and ${filing.id}.`),
      outcome: 'open',
      weight: 95,
      years: [filing.year],
      filings: [before.key, filing.key],
    })
  })

  return {
    filings: filings.map((filing) => {
      const figures = corrected.get(filing.key)
      return figures ? { ...filing, figures, use: 'corrected' } : filing
    }),
    issues,
  }
}
