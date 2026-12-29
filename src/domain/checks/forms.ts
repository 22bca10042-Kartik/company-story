import type { Check } from '../types'
import { list, plural, sentenceCase } from '../words'
import { active } from './select'

export const checkForms: Check = (filings) => {
  const unknown = active(filings).filter(({ kind }) => kind === 'other')
  if (!unknown.length) return { filings, issues: [] }
  const names = [...new Set(unknown.map(({ form }) => `“${form}”`))]
  return {
    filings,
    issues: [
      {
        code: 'unknown-form',
        title: `${sentenceCase(plural(unknown.length, 'form was', 'forms were'))} not understood`,
        found: `This page does not know how to read ${list(names, 4)}.`,
        action: 'We list these forms, but nothing in the story is based on them. They may hold something important.',
        confirm: 'Read these forms yourself, or ask your accountant what they say.',
        outcome: 'open',
        weight: 62,
        years: [],
        filings: unknown.map(({ key }) => key),
      },
    ],
  }
}
