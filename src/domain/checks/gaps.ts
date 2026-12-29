import { annualReturnDue, yearLabel, yearOfDate, yearsBetween, yearStart } from '../dates'
import { formatMoney, parseAmount } from '../money'
import type { Check, Filing, Issue } from '../types'
import { countWord, listYears, plural, sentenceCase } from '../words'
import { accountsOf, active, isReliable } from './select'

function expectedYears(filings: Filing[]): string[] {
  const reported = active(filings)
    .filter(({ kind, use }) => use !== 'doubtful' && (kind === 'accounts' || kind === 'annual-return'))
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

export const checkMissingAccounts: Check = (filings, { rejected }) => {
  const accounts = accountsOf(filings)
  const have = new Set(accounts.map(({ year }) => year))
  const missing = expectedYears(filings).filter((year) => !have.has(year))
  if (!missing.length || !accounts.length) return { filings, issues: [] }

  const one = missing.length === 1
  const unread = missing.filter((year) => rejected.some((record) => record.kind === 'accounts' && record.year === year))
  const absent = missing.filter((year) => !unread.includes(year))
  const before = accounts.filter(({ year }) => year < missing[0]!).at(-1)
  const after = accounts.find(({ year }) => year > missing[0]!)
  const context =
    one && before && after && isReliable(before) && isReliable(after)
      ? ` Revenue was ${formatMoney(before.figures.revenue)} the year before and ${formatMoney(after.figures.revenue)} the year after.`
      : ''
  return {
    filings,
    issues: [
      {
        code: 'missing-accounts',
        title: !absent.length
          ? `The ${listYears(unread)} accounts are in this list, but could not be read`
          : absent.length === 1
            ? `The ${absent[0]} accounts are not in this list`
            : `The accounts for ${countWord(absent.length)} years are not in this list`,
        found: `${absent.length ? `This list has no accounts for ${listYears(absent)}.` : ''}${absent.length && unread.length ? ' ' : ''}${unread.length ? `The accounts for ${listYears(unread)} are damaged.` : ''}${context}`,
        action: `We left the ${one ? 'year' : 'years'} blank. We did not estimate a figure.`,
        confirm: 'Look in the official record, or ask the company. They may have been filed but left out of this list.',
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
    title: `${sentenceCase(plural(missing.length, 'annual return is', 'annual returns are'))} not in this list`,
    found: `Companies usually file an annual return every year. This list has none for ${listYears(missing)}.${effect}`,
    action: `We show shareholder numbers only for the years in this list.${notDue.length ? ` We did not count ${listYears(notDue)}, because it was not due yet when this list ends.` : ''}`,
    confirm: 'Look in the official record, or ask the company for these returns. They may have been filed but left out of this list.',
    outcome: 'open',
    weight: 70,
    years: [],
    filings: returns.map(({ key }) => key),
  }
  return { filings, issues: [issue] }
}
