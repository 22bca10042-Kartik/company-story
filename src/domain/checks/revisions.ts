import { groupBy } from '../group'
import { formatDate } from '../dates'
import { formatMoney } from '../money'
import type { Check, Issue } from '../types'
import { textOf } from '../words'
import { accountsOf, type AccountsFiling } from './select'

const isRevised = (filing: AccountsFiling) => /revis/i.test(textOf(filing.raw.note))

const describe = ({ id, figures, filed }: AccountsFiling) =>
  `${id}${filed ? ` (${formatDate(filed)})` : ''} says revenue ${formatMoney(figures.revenue)} and profit ${formatMoney(figures.profit)}`

export const checkRevisions: Check = (filings) => {
  const issues: Issue[] = []
  const replaced = new Set<number>()
  const unsure = new Map<number, string>()

  for (const [year, group] of groupBy(accountsOf(filings), (filing) => filing.year)) {
    if (group.length < 2) continue
    const ordered = [...group].sort(
      (a, b) => Number(b.use === 'unverified') - Number(a.use === 'unverified') || Number(isRevised(a)) - Number(isRevised(b)) || (a.filed ?? '').localeCompare(b.filed ?? ''),
    )
    const keep = ordered.at(-1)!
    const older = ordered.slice(0, -1)
    older.forEach((filing) => replaced.add(filing.key))
    const marked = isRevised(keep)
    const differs = older.some(({ figures }) => figures.revenue !== keep.figures.revenue || figures.profit !== keep.figures.profit)
    if (!marked && differs) unsure.set(keep.key, `The list has ${group.length} different sets of accounts for this year, and none is marked as final.`)
    issues.push({
      code: 'revised',
      title: `${year} has ${group.length === 2 ? 'two sets' : `${group.length} sets`} of accounts`,
      found: `${older.slice(-1).map(describe)[0]}. ${describe(keep)}${marked ? ', and is marked “Revised”' : ''}.`,
      action: marked
        ? `We used the revised accounts, ${keep.id}. The first version stays in the list of filings.`
        : `We used the one filed last, ${keep.id}. It is not marked as a revision${differs ? ', so its figures need verification' : ''}.`,
      confirm: marked ? undefined : 'Ask the company which set of accounts is final.',
      outcome: marked ? 'fixed' : 'assumed',
      weight: 80,
      years: [year],
      filings: ordered.map(({ key }) => key),
    })
  }
  return {
    filings: filings.map((filing) => {
      if (replaced.has(filing.key)) return { ...filing, use: 'replaced' }
      const doubt = unsure.get(filing.key)
      return doubt ? { ...filing, use: 'unverified', doubt } : filing
    }),
    issues,
  }
}
