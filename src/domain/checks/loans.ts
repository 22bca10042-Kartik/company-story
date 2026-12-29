import { formatDate } from '../dates'
import { formatMoney, parseAmount } from '../money'
import type { Check, Filing, Issue } from '../types'
import { groupBy } from '../group'
import { textOf } from '../words'
import { active } from './select'
import { readSequence } from './sequence'

export const loanAmount = (filing: Filing) => parseAmount(filing.raw.amount_inr) ?? 0
export const lenderOf = (filing: Filing) => textOf(filing.raw.lender) || 'an unnamed lender'

/** Pairs each repayment with one loan from the same lender, preferring the same amount. */
export function matchLoans(filings: Filing[]) {
  const loans = active(filings).filter(({ kind }) => kind === 'loan')
  const byLender = groupBy(loans, lenderOf)
  const repayments = active(filings)
    .filter(({ kind }) => kind === 'loan-repaid')
    .map((repaid) => {
      const same = byLender.get(lenderOf(repaid)) ?? []
      const exact = same.findIndex((item) => loanAmount(item) === loanAmount(repaid))
      const loan = same.splice(Math.max(0, exact), 1)[0] ?? null
      return { repaid, loan }
    })
  return { loans, repayments }
}

export const checkLoans: Check = (filings) => {
  const issues: Issue[] = []
  const doubtful = new Set<number>()
  const sequence = readSequence(filings)

  for (const { repaid, loan } of matchLoans(filings).repayments) {
    const amount = formatMoney(loanAmount(repaid))
    if (!loan) {
      issues.push({
        code: 'unknown-loan',
        title: `A loan was repaid that was never registered`,
        found: `${repaid.id} records ${amount} repaid to ${lenderOf(repaid)}, but no loan from them is on file.`,
        action: 'We show the repayment and count no loan as open.',
        confirm: 'Ask for the form that registered the loan.',
        outcome: 'open',
        weight: 75,
        years: [],
        filings: [repaid.key],
      })
      continue
    }
    if (!repaid.filed || !loan.filed || repaid.filed >= loan.filed) continue
    doubtful.add(repaid.key)
    const near = sequence.neighbours(repaid)
    const clue = near
      ? ` The number ${repaid.id} falls between ${near.before.id} (${formatDate(near.before.filed!)}) and ${near.after.id} (${formatDate(near.after.filed!)}), so the date was probably typed wrong.`
      : ''
    issues.push({
      code: 'loan-order',
      title: 'A loan is marked repaid before it was taken',
      found: `${repaid.id} says ${amount} was repaid to ${lenderOf(repaid)} on ${formatDate(repaid.filed)}. ${loan.id} says that loan was registered later, on ${formatDate(loan.filed)}.${clue}`,
      action: 'We treat the loan as repaid, but leave the repayment out of the yearly story because we do not trust its date.',
      confirm: `Get the real repayment date from ${lenderOf(repaid)} or the original ${repaid.id} form.`,
      outcome: 'open',
      weight: 85,
      years: [],
      filings: [loan.key, repaid.key],
    })
  }
  return {
    filings: filings.map((filing) => (doubtful.has(filing.key) ? { ...filing, use: 'doubtful' } : filing)),
    issues,
  }
}
