import { formatDate } from '../dates'
import { formatMoney, parseAmount } from '../money'
import type { Check, Filing, Issue, Kind } from '../types'
import { groupBy } from '../group'
import { formName, textOf } from '../words'
import { active } from './select'
import { readSequence } from './sequence'

export const loanAmount = (filing: Filing) => parseAmount(filing.raw.amount_inr) ?? 0
export const lenderOf = (filing: Filing) => textOf(filing.raw.lender) || 'an unnamed lender'

const FULL_SETTLEMENT = new Set(['chg4', 'satisfactionofcharge'])

/** CHG-4 reports a charge paid or satisfied in full (Companies Act 2013, section 82), so it is never a part payment. */
export const settlesCharge = ({ form }: Filing) => FULL_SETTLEMENT.has(formName(form))

export interface Loan {
  filing: Filing
  left: number
}

/** 'over' repays more than is left, 'early' comes before the loan, 'unclear' fits several loans, 'charge' settles in full for another amount, 'flagged' has an amount already in doubt. */
type Match = 'ok' | 'over' | 'early' | 'unclear' | 'charge' | 'unknown' | 'flagged'

export interface Repayment {
  repaid: Filing
  loan: Filing | null
  match: Match
}

const inOrder = (a: Filing, b: Filing) => {
  const [first, second] = [a.filed ?? '9999', b.filed ?? '9999']
  return first < second ? -1 : first > second ? 1 : 0
}

/** Takes each repayment off the one loan it can belong to. Anything else is left unmatched, never guessed. */
export function readLoans(filings: Filing[]) {
  const ofKind = (kind: Kind) => active(filings).filter((filing) => filing.kind === kind).sort(inOrder)
  const flagged = new Set(ofKind('loan').filter((filing) => loanAmount(filing) <= 0).map((filing) => lenderOf(filing).toLowerCase()))
  const loans = ofKind('loan').filter((filing) => loanAmount(filing) > 0).map((filing): Loan => ({ filing, left: loanAmount(filing) }))
  const byLender = groupBy(loans, ({ filing }) => lenderOf(filing).toLowerCase())

  const settle = (repaid: Filing): Repayment => {
    const amount = loanAmount(repaid)
    if (amount <= 0 || flagged.has(lenderOf(repaid).toLowerCase())) return { repaid, loan: null, match: 'flagged' }
    const all = byLender.get(lenderOf(repaid).toLowerCase()) ?? []
    const earlier = all.filter(({ filing }) => !repaid.filed || !filing.filed || filing.filed <= repaid.filed)
    const fits = earlier.filter(({ left }) => left > 0 && left >= amount)
    const target = fits.find(({ left }) => left === amount) ?? (fits.length === 1 && !settlesCharge(repaid) ? fits[0]! : null)
    if (target) {
      target.left -= amount
      return { repaid, loan: target.filing, match: 'ok' }
    }
    if (fits.length > 1) return { repaid, loan: null, match: 'unclear' }
    const later = all.filter((loan) => !earlier.includes(loan))
    const same = later.find(({ filing }) => loanAmount(filing) === amount)
    if (same ?? (!earlier.length && later[0])) return { repaid, loan: (same ?? later[0]!).filing, match: 'early' }
    if (earlier.length && settlesCharge(repaid)) return { repaid, loan: (fits[0] ?? earlier.at(-1)!).filing, match: 'charge' }
    return earlier.length ? { repaid, loan: earlier.at(-1)!.filing, match: 'over' } : { repaid, loan: null, match: 'unknown' }
  }
  return { loans, repayments: ofKind('loan-repaid').map(settle) }
}

const NO_BALANCE = 'We cannot say whether the loan is open or repaid, so we show no balance.'

export const checkLoans: Check = (filings) => {
  const issues: Issue[] = []
  const doubtful = new Set<number>()
  const sequence = readSequence(filings)

  for (const { repaid, loan, match } of readLoans(filings).repayments) {
    if (match === 'ok' || match === 'flagged') continue
    const amount = formatMoney(loanAmount(repaid))
    if (match === 'unclear') {
      issues.push({
        code: 'loan-unclear',
        title: 'A repayment could belong to more than one loan',
        found: `${repaid.id} records ${amount} repaid to ${lenderOf(repaid)}, which has more than one open loan.`,
        action: 'We did not guess which loan it belongs to, so we show no balance.',
        confirm: `Ask ${lenderOf(repaid)} which loan this repayment was for.`,
        outcome: 'open',
        weight: 72,
        years: [],
        filings: [repaid.key],
      })
      continue
    }
    if (!loan) {
      issues.push({
        code: 'unknown-loan',
        title: 'A repayment has no matching loan',
        found: `${repaid.id} records ${amount} repaid to ${lenderOf(repaid)}, but this list has no loan from them.`,
        action: 'We show the repayment, but no loan balance.',
        confirm: 'Ask for the form that registered the loan.',
        outcome: 'open',
        weight: 75,
        years: [],
        filings: [repaid.key],
      })
      continue
    }
    if (match === 'charge') {
      issues.push({
        code: 'charge-amount',
        title: 'A loan charge was settled for a different amount',
        found: `${repaid.id} (${repaid.form}) reports a charge from ${lenderOf(repaid)} as settled in full, and gives ${amount}. ${loan.id} registered ${formatMoney(loanAmount(loan))}. Together with any earlier repayments, the amounts do not match.`,
        action: `${NO_BALANCE} This form is for a charge settled in full, so we do not treat the difference as still owed.`,
        confirm: `Ask ${lenderOf(repaid)} for a letter that says whether the whole loan is closed.`,
        outcome: 'open',
        weight: 82,
        years: [],
        filings: [loan.key, repaid.key],
      })
      continue
    }
    if (match === 'over') {
      issues.push({
        code: 'loan-over',
        title: 'More was repaid than was borrowed',
        found: `${loan.id} registered a loan of ${formatMoney(loanAmount(loan))} from ${lenderOf(loan)}. With ${repaid.id}, which says ${amount}, the repayments come to more than that.`,
        action: NO_BALANCE,
        confirm: `Check the amounts on ${loan.id} and ${repaid.id}, and ask whether another loan is not in this list.`,
        outcome: 'conflict',
        weight: 84,
        years: [],
        filings: [loan.key, repaid.key],
      })
      continue
    }
    doubtful.add(repaid.key)
    const near = sequence.neighbours(repaid)
    const clue = near
      ? ` The number ${repaid.id} falls between ${near.before.id} (${formatDate(near.before.filed!)}) and ${near.after.id} (${formatDate(near.after.filed!)}), so the date may have been typed wrong.`
      : ''
    issues.push({
      code: 'loan-order',
      title: 'A loan is marked repaid before it was taken',
      found: `${repaid.id} says ${amount} was repaid to ${lenderOf(repaid)} on ${formatDate(repaid.filed!)}. ${loan.id} says that loan was registered later, on ${formatDate(loan.filed!)}.${clue}`,
      action: `${NO_BALANCE} We leave the repayment out of the yearly story until its date is checked.`,
      confirm: `Ask ${lenderOf(repaid)} for the repayment date and the balance today, or check the original ${repaid.id} form.`,
      outcome: 'conflict',
      weight: 85,
      years: [],
      filings: [loan.key, repaid.key],
    })
  }
  return {
    filings: filings.map((filing) => (doubtful.has(filing.key) ? { ...filing, use: 'doubtful', dateDoubt: true, doubt: 'It is dated before the loan was registered.' } : filing)),
    issues,
  }
}
