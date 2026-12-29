import { parseDate, parseYear } from './dates'
import { parseAmount, parseUnit, toRupees } from './money'
import { textOf } from './words'
import type { Filing, Kind, RawRecord, Rejected } from './types'

export const MAX_BYTES = 5_000_000

export interface Problem {
  title: string
  detail: string
}

export type ReadResult =
  | { ok: true; company: string; filings: Filing[]; rejected: Rejected[] }
  | { ok: false; problem: Problem }

/** Forms with one clear meaning. DIR-12 and CHG-1 are left out because each can mean several things. */
const KINDS: Record<string, Kind> = {
  incorporation: 'incorporation',
  accounts: 'accounts',
  financialstatements: 'accounts',
  aoc4: 'accounts',
  aoc4xbrl: 'accounts',
  annualreturn: 'annual-return',
  mgt7: 'annual-return',
  mgt7a: 'annual-return',
  shareallotment: 'allotment',
  returnofallotment: 'allotment',
  pas3: 'allotment',
  loanregistered: 'loan',
  loanrepaid: 'loan-repaid',
  satisfactionofcharge: 'loan-repaid',
  chg4: 'loan-repaid',
  directorjoined: 'director-joined',
  directorleft: 'director-left',
}

const kindOf = (form: string): Kind => {
  const name = form.toLowerCase().replace(/^form\s+/, '').replace(/[^a-z0-9]/g, '')
  return Object.hasOwn(KINDS, name) ? KINDS[name]! : 'other'
}

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const fail = (title: string, detail: string): ReadResult => ({ ok: false, problem: { title, detail } })

const REQUIRED: Partial<Record<Kind, [string, 'amount' | 'count' | 'text']>> = {
  loan: ['amount_inr', 'amount'],
  'loan-repaid': ['amount_inr', 'amount'],
  allotment: ['raised_inr', 'amount'],
  'annual-return': ['shareholders', 'count'],
  'director-joined': ['name', 'text'],
  'director-left': ['name', 'text'],
}

function readRecord(raw: unknown, key: number): Filing | string {
  if (!isRecord(raw)) return 'It is not a filing record.'
  const form = textOf(raw.form)
  if (!form) return 'It does not say which form was filed.'

  const kind = kindOf(form)
  const year = parseYear(raw.financial_year)
  const filing: Filing = {
    key,
    id: textOf(raw.id) || `Record ${key + 1}`,
    form,
    kind,
    filed: parseDate(raw.filed).iso,
    filedRaw: textOf(raw.filed),
    year,
    figures: null,
    suggestion: null,
    doubt: null,
    dateDoubt: false,
    use: 'used',
    raw,
  }

  if (kind === 'accounts' || kind === 'annual-return') {
    if (!year) return 'The financial year is missing or not valid.'
  }
  if (kind === 'accounts') {
    const unit = parseUnit(raw.unit)
    const revenue = parseAmount(raw.revenue)
    const profit = parseAmount(raw.profit)
    if (!unit) return 'It does not say whether figures are in rupees, lakhs or crores.'
    if (revenue === null || profit === null) return 'Revenue or profit is not a number.'
    filing.figures = { unit, revenue: toRupees(revenue, unit), profit: toRupees(profit, unit) }
  }

  const required = REQUIRED[kind]
  if (required) {
    const [field, type] = required
    const value = raw[field]
    const amount = parseAmount(value)
    const present =
      type === 'text' ? textOf(value) !== '' : amount !== null && (type === 'amount' || (amount >= 0 && Number.isInteger(amount)))
    if (!present) return `The “${field}” value is missing or not valid.`
  }
  return filing
}

export function readFile(text: string): ReadResult {
  if (!text.trim()) return fail('This file is empty', 'There is nothing in it to read. Choose a filings file that has content.')
  if (text.length > MAX_BYTES) return fail('This file is too big', 'The limit is 5 MB. Split the filings into smaller files and open one at a time.')

  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail('This file is not valid JSON', 'It may be cut off or saved in another format. Download it again and open the new copy.')
  }

  const records = Array.isArray(data) ? data : isRecord(data) ? data.filings : null
  if (!Array.isArray(records)) {
    return fail('There is no list of filings here', 'The file opened, but it has no “filings” list. Check that you chose the right file.')
  }

  const company = isRecord(data) && typeof data.company === 'string' ? data.company.trim() : ''
  const filings: Filing[] = []
  const rejected: Rejected[] = []
  records.forEach((raw: unknown, index) => {
    const result = readRecord(raw, index)
    if (typeof result !== 'string') filings.push(result)
    else {
      const record = isRecord(raw) ? raw : {}
      rejected.push({
        position: index + 1,
        id: textOf(record.id) || `Record ${index + 1}`,
        kind: kindOf(textOf(record.form)),
        year: parseYear(record.financial_year),
        reason: result,
      })
    }
  })
  return { ok: true, company: company || 'Unnamed company', filings, rejected }
}
