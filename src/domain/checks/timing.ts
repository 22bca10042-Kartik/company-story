import { accountsDue, formatDate } from '../dates'
import type { Check, Issue } from '../types'
import { list, listYears, plural, sentenceCase } from '../words'
import { firstYear } from './gaps'
import { readSequence } from './sequence'

/** Covid extensions of the yearly meeting. Neither covered a company's first meeting. */
function extensionNote(year: string, filed: string): string {
  if (year === '2019-20') {
    const note = ' For 2019-20, Covid rules gave companies until 31 December 2020 to hold the yearly meeting, and accounts are due 30 days after it.'
    return filed <= '2021-01-30' ? `${note} So these may have been on time.` : note
  }
  if (year === '2020-21') {
    return ' Because of Covid, Registrars could allow up to two more months for the 2020-21 yearly meeting. This list does not show whether that covered this company, so we do not say the accounts were on time.'
  }
  return ''
}

export const checkTiming: Check = (filings) => {
  const issues: Issue[] = []
  const { outOfOrder } = readSequence(filings.filter(({ use }) => use !== 'doubtful'))
  const outOfOrderKeys = new Set(outOfOrder.map(({ key }) => key))
  const first = firstYear(filings)
  const firstForYear = new Map(
    filings
      .filter(({ kind, filed, use, dateDoubt }) => kind === 'accounts' && filed && use !== 'repeat' && !dateDoubt)
      .sort((a, b) => b.filed!.localeCompare(a.filed!))
      .map((filing) => [filing.year!, filing]),
  )
  const late = [...firstForYear.values()]
    .filter(({ year, filed }) => filed! > accountsDue(year!, year === first))
    .sort((a, b) => a.year!.localeCompare(b.year!))

  if (late.length) {
    const one = late.length === 1
    const strange = late.filter(({ key }) => outOfOrderKeys.has(key))
    const extensions = late.filter(({ year }) => year !== first).map(({ year, filed }) => extensionNote(year!, filed!)).join('')
    issues.push({
      code: 'late-accounts',
      title: one ? `The ${late[0]!.year} accounts came after the usual date` : `Accounts came after the usual date for ${plural(late.length, 'year')}`,
      found: `Accounts are normally due by 30 October${late.some(({ year }) => year === first) ? ', or 30 January for a company’s first accounts' : ''}. ${list(late.map(({ id, filed }) => `${id} was filed on ${formatDate(filed!)}`), 4)}.${strange.length ? ` ${list(strange.map(({ id }) => id))} also ${strange.length === 1 ? 'has a lower number than filings' : 'have lower numbers than filings'} dated earlier.` : ''}`,
      action: `We used the figures as filed.${extensions}`,
      confirm: `Check the date of the yearly shareholders’ meeting for ${listYears(late.map(({ year }) => year!))}.`,
      outcome: 'open',
      weight: 30,
      years: late.map(({ year }) => year!),
      filings: late.map(({ key }) => key),
    })
  }

  const explained = new Set(late.map(({ key }) => key))
  const unexplained = outOfOrder.filter(({ key }) => !explained.has(key))
  if (unexplained.length) {
    issues.push({
      code: 'out-of-order',
      title: `${sentenceCase(plural(unexplained.length, 'filing'))} ${unexplained.length === 1 ? 'has a date' : 'have dates'} out of order`,
      found: `Filing numbers rise with time, but ${list(unexplained.map(({ id, filed }) => `${id} is dated ${formatDate(filed!)}`), 4)}, which does not match the filings around it.`,
      action: 'We kept the dates as filed.',
      confirm: 'Check these dates against the original forms.',
      outcome: 'open',
      weight: 25,
      years: [],
      filings: unexplained.map(({ key }) => key),
    })
  }
  return { filings, issues }
}
