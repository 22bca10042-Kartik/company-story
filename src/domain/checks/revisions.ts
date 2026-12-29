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

  for (const [year, group] of groupBy(accountsOf(filings), (filing) => filing.year)) {
    if (group.length < 2) continue
    const ordered = [...group].sort(
      (a, b) => Number(isRevised(a)) - Number(isRevised(b)) || (a.filed ?? '').localeCompare(b.filed ?? ''),
    )
    const keep = ordered.at(-1)!
    const older = ordered.slice(0, -1)
    older.forEach((filing) => replaced.add(filing.key))
    const marked = isRevised(keep)
    issues.push({
      code: 'revised',
      title: `${year} has ${group.length === 2 ? 'two sets' : `${group.length} sets`} of accounts`,
      found: `${older.slice(-1).map(describe)[0]}. ${describe(keep)}${marked ? ', and is marked “Revised”' : ''}.`,
      action: marked
        ? `We used the revised accounts, ${keep.id}.`
        : `We used the one filed last, ${keep.id}. It is not marked as a revision.`,
      confirm: marked ? undefined : 'Ask the company which set of accounts is final.',
      outcome: marked ? 'fixed' : 'assumed',
      weight: 80,
      years: [year],
      filings: ordered.map(({ key }) => key),
    })
  }
  return {
    filings: filings.map((filing) => (replaced.has(filing.key) ? { ...filing, use: 'replaced' } : filing)),
    issues,
  }
}
