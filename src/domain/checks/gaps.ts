import { annualReturnDue, yearLabel, yearOfDate, yearsBetween, yearStart } from '../dates'
import { formatMoney, parseAmount } from '../money'
import type { Check, Filing, Issue } from '../types'
import { countWord, listYears, plural, sentenceCase } from '../words'
import { accountsOf, active } from './select'

function expectedYears(filings: Filing[]): string[] {
  const reported = active(filings)
    .filter(({ kind }) => kind === 'accounts' || kind === 'annual-return')
    .map(({ year }) => year!)
    .sort()
  const last = reported.at(-1)
  if (!last) return []

  const started = filings.find(({ kind, filed }) => kind === 'incorporation' && filed)?.filed
  if (!started) return yearsBetween(reported[0]!, last)
  const month = Number(started.slice(5, 7))
  const own = yearOfDate(started)
  const first = month <= 3 ? yearLabel(yearStart(own) + 1) : own
  return yearsBetween(first < reported[0]! ? first : reported[0]!, last)
}

export const checkMissingAccounts: Check = (filings) => {
  const accounts = accountsOf(filings)
  const have = new Set(accounts.map(({ year }) => year))
  const missing = expectedYears(filings).filter((year) => !have.has(year))
  if (!missing.length || !accounts.length) return { filings, issues: [] }

  const one = missing.length === 1
  const before = accounts.filter(({ year }) => year < missing[0]!).at(-1)
  const after = accounts.find(({ year }) => year > missing[0]!)
  const context =
    one && before && after
      ? ` Revenue was ${formatMoney(before.figures.revenue)} the year before and ${formatMoney(after.figures.revenue)} the year after.`
      : ''
  return {
    filings,
    issues: [
      {
        code: 'missing-accounts',
        title: one ? `The ${missing[0]} accounts are missing` : `Accounts are missing for ${countWord(missing.length)} years`,
        found: `There are no accounts for ${listYears(missing)}.${context}`,
        action: `We left the ${one ? 'year' : 'years'} blank. We did not estimate a figure.`,
        confirm: `Ask the company whether ${one ? 'they were' : 'these were'} ever filed.`,
        outcome: 'open',
        weight: 90,
        years: missing,
        filings: [],
      },
    ],
  }
}

export const checkMissingReturns: Check = (filings) => {
  const returns = active(filings)
    .filter(({ kind }) => kind === 'annual-return')
    .sort((a, b) => a.year!.localeCompare(b.year!))
  if (!returns.length) return { filings, issues: [] }

  const have = new Set(returns.map(({ year }) => year))
  const listEnds = filings.map(({ filed }) => filed ?? '').sort().at(-1)!
  const absent = expectedYears(filings).filter((year) => !have.has(year))
  const missing = absent.filter((year) => annualReturnDue(year) <= listEnds)
  const notDue = absent.filter((year) => annualReturnDue(year) > listEnds)
  if (!missing.length) return { filings, issues: [] }

  const holders = returns.map((filing) => parseAmount(filing.raw.shareholders)!)
  const changed = returns.findIndex(
    (filing, i) => i > 0 && holders[i] !== holders[i - 1] && missing.some((year) => year > returns[i - 1]!.year! && year < filing.year!),
  )
  const effect =
    changed > 0
      ? ` Shareholders went from ${countWord(holders[changed - 1]!)} (${returns[changed - 1]!.year}) to ${countWord(holders[changed]!)} (${returns[changed]!.year}) in between, so we cannot say when.`
      : ''
  const issue: Issue = {
    code: 'missing-returns',
    title: `${sentenceCase(plural(missing.length, 'annual return is', 'annual returns are'))} missing`,
    found: `An annual return is due every year. There is none for ${listYears(missing)}.${effect}`,
    action: `We show shareholder numbers only for the years on file.${notDue.length ? ` We did not count ${listYears(notDue)}, because it was not due yet when this list ends.` : ''}`,
    confirm: 'Ask the company for the missing returns.',
    outcome: 'open',
    weight: 70,
    years: [],
    filings: returns.map(({ key }) => key),
  }
  return { filings, issues: [issue] }
}
