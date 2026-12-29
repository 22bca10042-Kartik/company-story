import { formatDate, parseDate } from '../dates'
import type { Check, Issue } from '../types'
import { list, plural, sentenceCase } from '../words'

export const checkDates: Check = (filings) => {
  const issues: Issue[] = []
  const dated = filings.map((filing) => ({ filing, date: parseDate(filing.filedRaw) }))
  const dayFirst = dated.filter(({ date }) => date.style === 'day-first')
  const unreadable = dated.filter(({ date }) => date.style === 'unreadable')
  const ambiguous = dayFirst.some(({ date }) => date.ambiguous)

  if (dayFirst.length) {
    issues.push({
      code: 'date-style',
      title: dayFirst.length === 1 ? 'One date is written differently' : `${sentenceCase(plural(dayFirst.length, 'date'))} are written differently`,
      found: `Most dates put the year first. ${list([...new Set(dayFirst.map(({ filing }) => `${filing.id} says “${filing.filedRaw}”`))], 4)}.`,
      action: `We read ${dayFirst.length === 1 ? 'it' : 'them'} the Indian way, day first: ${list([...new Set(dayFirst.map(({ filing }) => formatDate(filing.filed!)))], 4)}.`,
      confirm: ambiguous ? 'Some of these could also be read month first. Check them against the original forms.' : undefined,
      outcome: ambiguous ? 'assumed' : 'fixed',
      weight: 20,
      years: [],
      filings: dayFirst.map(({ filing }) => filing.key),
    })
  }
  if (unreadable.length) {
    issues.push({
      code: 'date-unreadable',
      title: unreadable.length === 1 ? 'One filing has no usable date' : `${sentenceCase(plural(unreadable.length, 'filing'))} have no usable date`,
      found: `${list(unreadable.map(({ filing }) => `${filing.id} says “${filing.filedRaw || 'nothing'}”`), 4)}.`,
      action: 'We placed accounts and annual returns by their financial year. Anything else is listed without a date.',
      confirm: 'Look up the filing date on the original form.',
      outcome: 'open',
      weight: 60,
      years: [],
      filings: unreadable.map(({ filing }) => filing.key),
    })
  }
  return { filings, issues }
}
