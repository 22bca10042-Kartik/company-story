import type { Check, Filing, Issue } from '../types'
import { textOf } from '../words'
import { active } from './select'

const tidy = (name: string) => name.replace(/\s+/g, ' ')
const nameOf = (filing: Filing) => textOf(filing.raw.name)

export const foundingDirectors = (filing: Filing): string[] =>
  Array.isArray(filing.raw.directors)
    ? filing.raw.directors.map(textOf).filter(Boolean)
    : []

const sameName = (a: string, b: string) => clean(a) === clean(b)
const clean = (name: string) => name.replace(/\s+/g, ' ').toLowerCase()

export function readBoard(filings: Filing[]) {
  const events = active(filings)
    .filter(({ kind }) => kind === 'incorporation' || kind === 'director-joined' || kind === 'director-left')
    .sort((a, b) => (a.filed ?? '9999').localeCompare(b.filed ?? '9999') || rank(a) - rank(b))
  const board: string[] = []
  const strangers: Filing[] = []
  for (const filing of events) {
    if (filing.kind === 'incorporation') board.push(...foundingDirectors(filing).map(tidy))
    else if (filing.kind === 'director-joined') {
      if (!board.some((name) => sameName(name, nameOf(filing)))) board.push(tidy(nameOf(filing)))
    } else {
      const at = board.findIndex((name) => sameName(name, nameOf(filing)))
      if (at >= 0) board.splice(at, 1)
      else strangers.push(filing)
    }
  }
  return { board, strangers }
}

const rank = ({ kind }: Filing) => ({ incorporation: 0, 'director-joined': 1, 'director-left': 2 })[kind as string] ?? 3

export const checkDirectors: Check = (filings) => ({
  filings,
  issues: readBoard(filings).strangers.map((filing): Issue => ({
    code: 'unknown-director',
    title: `${nameOf(filing)} left, but was never recorded as joining`,
    found: `${filing.id} says ${nameOf(filing)} stopped being a director. No earlier filing names them.`,
    action: 'We show the exit as filed.',
    confirm: 'Ask for the form that appointed them.',
    outcome: 'open',
    weight: 55,
    years: [],
    filings: [filing.key],
  })),
})
