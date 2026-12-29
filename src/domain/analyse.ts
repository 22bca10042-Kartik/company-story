import { CHECKS } from './checks'
import type { Filing, Issue, NumberedIssue, Rejected } from './types'
import { list, plural, sentenceCase } from './words'

export interface Analysis {
  filings: Filing[]
  issues: NumberedIssue[]
  rejected: Rejected[]
}

const unreadable = (rejected: Rejected[]): Issue[] =>
  rejected.length === 0
    ? []
    : [
        {
          code: 'unreadable',
          title: `${sentenceCase(plural(rejected.length, 'record'))} could not be read`,
          found: list(rejected.map(({ id, reason }) => `${id}: ${reason.replace(/\.$/, '')}`), 5) + '.',
          action: 'We left them out and built the story from the rest.',
          confirm: 'Correct these records in the file and open it again.',
          outcome: 'open',
          weight: 98,
          years: [],
          filings: [],
        },
      ]

export function analyse(filings: Filing[], rejected: Rejected[], today: string): Analysis {
  let current = filings
  const issues = unreadable(rejected)
  for (const check of CHECKS) {
    const result = check(current, { today, rejected })
    current = result.filings
    issues.push(...result.issues)
  }
  return {
    filings: current,
    rejected,
    issues: issues
      .sort((a, b) => b.weight - a.weight)
      .map((issue, index) => ({ ...issue, number: index + 1 })),
  }
}
