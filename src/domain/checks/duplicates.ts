import { groupBy } from '../group'
import { parseDate } from '../dates'
import type { Check, Filing, Issue } from '../types'
import { list, plural, sentenceCase } from '../words'

const content = ({ raw, filed, filedRaw }: Filing) =>
  JSON.stringify(Object.entries({ ...raw, filed: filed ?? filedRaw }).sort(([a], [b]) => a.localeCompare(b)))

export const checkDuplicates: Check = (filings) => {
  const byId = groupBy(filings, (filing) => filing.id)
  const repeats = new Set<number>()
  const repeated: Filing[] = []
  const clashes: Filing[][] = []

  for (const group of byId.values()) {
    if (group.length < 2) continue
    const versions = [...groupBy(group, content).values()]
    for (const copies of versions) {
      if (copies.length < 2) continue
      const keep = copies.find((copy) => parseDate(copy.filedRaw).style === 'iso') ?? copies[0]!
      copies.filter((copy) => copy !== keep).forEach((copy) => repeats.add(copy.key))
      repeated.push(keep)
    }
    if (versions.length > 1) clashes.push(group)
  }

  const issues: Issue[] = []
  if (repeated.length) {
    const years = [...new Set(repeated.flatMap(({ year }) => year ?? []))]
    const one = repeated.length === 1
    const ids = new Set(repeated.map(({ id }) => id))
    const restyled = new Set(filings.filter(({ id }) => id === repeated[0]!.id).map(({ filedRaw }) => filedRaw)).size > 1
    issues.push({
      code: 'duplicate',
      title: one ? 'The same filing appears twice' : `${sentenceCase(plural(repeated.length, 'filing'))} appear more than once`,
      found: one
        ? `${repeated[0]!.id} (${repeated[0]!.form}${repeated[0]!.year ? `, ${repeated[0]!.year}` : ''}) is listed twice with the same details${restyled ? ', but the date is written in two ways' : ''}.`
        : `${list(repeated.map(({ id }) => id))} are repeated with the same details.`,
      action: `We counted ${one ? 'it' : 'each one'} once.`,
      outcome: 'fixed',
      weight: 40,
      years,
      filings: filings.filter(({ id }) => ids.has(id)).map(({ key }) => key),
    })
  }
  for (const group of clashes) {
    issues.push({
      code: 'id-clash',
      title: `Different filings share the number ${group[0]!.id}`,
      found: `${group.length} records use ${group[0]!.id}, but their details do not match.`,
      action: 'We kept them all, because we cannot tell which number is wrong.',
      confirm: 'Compare them with the original forms.',
      outcome: 'open',
      weight: 65,
      years: [],
      filings: group.map(({ key }) => key),
    })
  }
  return {
    filings: filings.map((filing) => (repeats.has(filing.key) ? { ...filing, use: 'repeat' } : filing)),
    issues,
  }
}
