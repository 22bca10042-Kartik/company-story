import type { Analysis } from './analyse'
import { accountsOf, active, isReliable, latestDate, startOf } from './checks/select'
import { foundingDirectors, readBoard } from './checks/directors'
import { lenderOf, loanAmount, readLoans, settlesCharge, type Loan } from './checks/loans'
import { formatDate, yearOfDate, yearsBetween, yearStart } from './dates'
import { formatMoney, parseAmount } from './money'
import type { Figures, Filing, NumberedIssue, Outcome } from './types'
import { groupBy } from './group'
import { buildTurns, type Turn } from './turns'
import { countWord, list, plural, sentenceCase, textOf } from './words'

export type Tone = 'good' | 'bad' | 'gap' | 'check' | 'plain'

export interface StoryEvent {
  key: number
  date: string | null
  text: string
}

export interface Chapter {
  year: string
  title: string
  tone: Tone
  body: string
  events: StoryEvent[]
  hiddenEvents: number
  issues: NumberedIssue[]
}

export type YearStatus = 'ok' | 'verify' | 'missing' | 'unreadable'

export const STATUS_LABEL: Record<YearStatus, string> = {
  ok: 'As filed',
  verify: 'Needs verification',
  missing: 'Not in this list',
  unreadable: 'Could not be read',
}

export interface ChartYear {
  year: string
  key: number | null
  id: string | null
  status: YearStatus
  filed: Figures | null
  suggested: Figures | null
  firstFiled: Figures | null
  reason: string | null
  change: number | null
  issue: NumberedIssue | null
}

export interface Fact {
  label: string
  value: string
  note: string
  issue: NumberedIssue | null
}

export interface Story {
  headline: string
  summary: string[]
  turns: Turn[]
  facts: Fact[]
  chart: ChartYear[]
  chapters: Chapter[]
  unplaced: StoryEvent[]
}

const MAX_EVENTS = 6
const MANY_LOSSES = 4
const MILESTONES = [1_000_000_000, 100_000_000, 10_000_000]
const LOAN_ISSUES = new Set(['loan-order', 'loan-over', 'loan-unclear', 'charge-amount', 'unknown-loan'])
const FIGURE_ISSUES = new Set(['unit-slip', 'huge-jump', 'revised', 'missing-accounts', 'negative-revenue', 'profit-above-revenue', 'future-date', 'early-filing', 'before-start'])

const percent = (ratio: number) => `${Math.abs(Math.round(ratio * 100)).toLocaleString('en-IN')}%`

export const marginOf = ({ revenue, profit }: Figures) =>
  revenue > 0 ? `${((profit / revenue) * 100).toFixed(1).replace('-', '−')}%` : null

export function changeText(change: number): string {
  if (Math.abs(change) < 0.005) return 'no change'
  if (change >= 2) return `${(change + 1).toFixed(1).replace(/\.0$/, '')} times the year before`
  return `${change > 0 ? 'up' : 'down'} ${percent(change)}`
}

export const resultText = (profit: number) =>
  profit < 0
    ? `a loss of ${formatMoney(-profit)}`
    : profit === 0
      ? 'neither a profit nor a loss'
      : `a profit of ${formatMoney(profit)}`

export function eventText(filing: Filing): string {
  const { raw } = filing
  const money = (field: string) => formatMoney(parseAmount(raw[field]) ?? 0)
  if (filing.use === 'unverified' && filing.kind !== 'annual-return') return `“${filing.form}” needs verification. It gives an amount of ${money(filing.kind === 'allotment' ? 'raised_inr' : 'amount_inr')}.`
  switch (filing.kind) {
    case 'incorporation': {
      const directors = foundingDirectors(filing)
      const capital = parseAmount(raw.capital_inr)
      return `Company registered${directors.length ? ` with ${list(directors)} as ${directors.length === 1 ? 'director' : 'directors'}` : ''}${capital === null ? '' : ` and ${formatMoney(capital)} of capital`}.`
    }
    case 'allotment': {
      const raised = parseAmount(raw.raised_inr) ?? 0
      const shares = parseAmount(raw.shares)
      const each = shares ? `, at ${formatMoney(raised / shares)} each` : ''
      return `Raised ${money('raised_inr')} by issuing ${shares ? `${shares.toLocaleString('en-IN')} ` : ''}new shares${each}.`
    }
    case 'loan':
      return `Took a loan of ${money('amount_inr')} from ${lenderOf(filing)}.`
    case 'loan-repaid':
      return settlesCharge(filing)
        ? `Reported a loan charge from ${lenderOf(filing)} as settled in full. The form gives ${money('amount_inr')}.`
        : `Repaid ${money('amount_inr')} to ${lenderOf(filing)}.`
    case 'director-joined':
      return `${textOf(raw.name)} joined as a director.`
    case 'director-left':
      return `${textOf(raw.name)} left as a director.`
    case 'annual-return': {
      const holders = parseAmount(raw.shareholders) ?? 0
      return `Annual return shows ${plural(holders, 'shareholder')}.`
    }
    default:
      return `Filed “${filing.form}”.`
  }
}

/** Annual returns describe the year they cover; everything else belongs to the year it was filed. */
const storyYear = (filing: Filing) =>
  filing.kind === 'annual-return' ? filing.year : filing.filed ? yearOfDate(filing.filed) : filing.year

const toEvent = (filing: Filing): StoryEvent => ({
  key: filing.key,
  date: filing.kind === 'annual-return' ? null : filing.filed,
  text: eventText(filing),
})

function buildChart({ filings, issues, rejected }: Analysis, years: string[]): ChartYear[] {
  const accounts = new Map(accountsOf(filings).map((filing) => [filing.year, filing]))
  const replaced = groupBy(filings.filter(({ use }) => use === 'replaced'), ({ year }) => year)
  const unread = new Set(rejected.filter(({ kind }) => kind === 'accounts').map(({ year }) => year))
  return years.map((year, index) => {
    const filing = accounts.get(year)
    const before = index > 0 ? accounts.get(years[index - 1]!) : undefined
    const first = (replaced.get(year) ?? []).sort((a, b) => (a.filed ?? '').localeCompare(b.filed ?? ''))[0]
    const comparable = filing && before && isReliable(filing) && isReliable(before) && before.figures.revenue > 0
    return {
      year,
      key: filing?.key ?? null,
      id: filing?.id ?? null,
      status: filing ? (isReliable(filing) ? 'ok' : 'verify') : unread.has(year) ? 'unreadable' : 'missing',
      filed: filing?.figures ?? null,
      suggested: filing?.suggestion?.figures ?? null,
      firstFiled: first?.figures ?? null,
      reason: filing?.doubt ?? null,
      change: comparable ? filing.figures.revenue / before.figures.revenue - 1 : null,
      issue: issues.find((issue) => FIGURE_ISSUES.has(issue.code) && issue.years.includes(year)) ?? null,
    }
  })
}

type ReliableYear = ChartYear & { filed: Figures }

export const isOk = (row: ChartYear): row is ReliableYear => row.status === 'ok'

/** Compares with the year before, or else with the last year that can be relied on. */
export function compareRevenue(row: ChartYear, earlier: ChartYear[]): string | null {
  if (row.change !== null) return changeText(row.change)
  const last = earlier.filter(isOk).at(-1)
  if (!isOk(row) || !last || last.filed.revenue <= 0 || row.filed.revenue < 0) return null
  const ratio = row.filed.revenue / last.filed.revenue
  const span = yearStart(row.year) - yearStart(last.year)
  if (span === 1) return null
  const size = ratio >= 2 ? `${ratio.toFixed(1).replace(/\.0$/, '')} times` : ratio === 1 ? 'the same as' : `${percent(ratio - 1)} ${ratio > 1 ? 'above' : 'below'}`
  return `${size} ${last.year}, ${plural(span, 'year')} earlier`
}

function describeProfit({ profit }: Figures, before: Figures | null): string {
  if (!before) return `It made ${resultText(profit)}.`
  const now = formatMoney(Math.abs(profit))
  const then = formatMoney(Math.abs(before.profit))
  if (profit > 0 && before.profit > 0) {
    return profit === before.profit ? `Profit stayed at ${now}.` : `Profit ${profit > before.profit ? 'rose' : 'fell'} to ${now} from ${then}.`
  }
  if (profit < 0 && before.profit < 0) {
    return profit === before.profit ? `The loss stayed at ${now}.` : `The loss ${profit < before.profit ? 'grew' : 'shrank'} to ${now} from ${then}.`
  }
  return `It made ${resultText(profit)}, after ${resultText(before.profit)} the year before.`
}

function describeDoubt({ filed, suggested }: ChartYear): string {
  const said = `The accounts say revenue was ${formatMoney(filed!.revenue)}, with ${resultText(filed!.profit)}.`
  return suggested
    ? `${said} If the unit is wrong and they are in ${suggested.unit}, revenue was ${formatMoney(suggested.revenue)}, with ${resultText(suggested.profit)}.`
    : `${said} We do not use these figures to describe growth.`
}

/** The earliest year with accounts in the list, even if they are doubtful or could not be read. */
function firstAccountsYear({ filings, rejected }: Analysis): string | null {
  const years = [...filings, ...rejected].filter(({ kind }) => kind === 'accounts').map(({ year }) => year)
  return years.includes(null) ? null : (years.sort()[0] ?? null)
}

function describeYear(row: ChartYear, earlier: ChartYear[], partYear: string | null, firstAccounts: string | null): Pick<Chapter, 'title' | 'tone' | 'body'> {
  if (row.status === 'missing') return { title: 'No accounts in this list', tone: 'gap', body: 'We do not know the revenue or profit for this year.' }
  if (row.status === 'unreadable') return { title: 'Accounts could not be read', tone: 'gap', body: 'The record is damaged, so we do not know the revenue or profit.' }
  if (!isOk(row)) return { title: 'Revenue needs verification', tone: 'check', body: describeDoubt(row) }

  const { revenue, profit } = row.filed
  const known = earlier.filter(isOk)
  const last = known.at(-1)
  const previous = earlier.at(-1)
  const next = last !== undefined && last === previous
  const complete = known.length === earlier.length

  const comparison = compareRevenue(row, earlier)
  const partial = next && last.year === partYear ? ', which was a part year' : ''
  const body = [
    `Revenue was ${formatMoney(revenue)}${comparison ? `, ${comparison}${partial}` : ''}.`,
    describeProfit(row.filed, next ? last.filed : null),
    previous?.status === 'verify' ? `Growth from ${previous.year} is not confirmed.` : '',
    row.year === partYear ? 'The company was open for only part of this year.' : '',
  ].filter(Boolean).join(' ')

  if (profit < 0) {
    const title = !last ? (row.year === partYear ? 'Started with a loss' : 'A loss') : !next ? 'A loss' : last.filed.profit < 0 ? 'Another loss' : 'Slipped into a loss'
    return { title, tone: 'bad', body }
  }
  if (last && complete && profit > 0 && !known.some(({ filed }) => filed.profit > 0)) return { title: 'First profit', tone: 'good', body }
  if (last && last.filed.profit < 0 && profit > 0) return { title: known.some(({ filed }) => filed.profit > 0) ? 'Back in profit' : 'In profit', tone: 'good', body }

  const { change } = row
  if (change === null) {
    return { title: row.year === firstAccounts ? 'First accounts in this list' : `Revenue of ${formatMoney(revenue)}`, tone: 'plain', body }
  }
  if (change >= 1) return { title: 'Revenue more than doubled', tone: 'good', body }
  const best = Math.max(0, ...known.map(({ filed }) => filed.revenue))
  const milestone = complete ? MILESTONES.find((size) => revenue >= size && best < size) : undefined
  if (milestone) return { title: `Revenue passed ${formatMoney(milestone)}`, tone: 'good', body }
  if (Math.abs(change) < 0.03) return { title: 'A steady year', tone: 'plain', body }
  return change > 0
    ? { title: `Revenue grew ${percent(change)}`, tone: 'good', body }
    : { title: `Revenue fell ${percent(change)}`, tone: 'bad', body }
}

function buildHeadline(chart: ChartYear[]): string {
  const known = chart.filter(({ filed }) => filed)
  const reliable = known.filter(isOk)
  const first = reliable[0]
  const last = reliable.at(-1)
  if (!known.length) return 'No accounts in this list'
  if (!first || !last) return known.length === 1 ? 'The revenue figure needs verification' : 'The revenue figures need verification'
  const latest = `Revenue was ${formatMoney(last.filed.revenue)} in ${last.year}`
  if (known.at(-1) !== last) return `${latest}. The latest year needs verification`
  if (known[0] !== first) return `${latest}. Earlier years need verification`
  if (first === last) return `Revenue of ${formatMoney(last.filed.revenue)} in ${last.year}`
  const span = plural(yearStart(last.year) - yearStart(first.year), 'year')
  if (last.filed.revenue === first.filed.revenue) return `Revenue was ${formatMoney(last.filed.revenue)}, the same as ${span} earlier`
  const verb = last.filed.revenue > first.filed.revenue ? 'grew' : 'fell'
  return `Revenue ${verb} from ${formatMoney(first.filed.revenue)} to ${formatMoney(last.filed.revenue)} in ${span}`
}

function describeOutcomes(issues: NumberedIssue[]): string {
  const count = (...outcomes: Outcome[]) => issues.filter(({ outcome }) => outcomes.includes(outcome)).length
  const settled = count('fixed')
  const suggested = count('suggested')
  const judged = count('assumed')
  const open = count('open', 'conflict', 'warning', 'unusual')
  if (issues.length === 1) return settled ? 'We settled it.' : suggested ? 'We suggest a correction, which needs verification.' : judged ? 'We made a judgement, which needs checking.' : 'It needs an answer.'
  const ours = [
    settled && `settled ${settled === issues.length ? 'all of them' : countWord(settled)}`,
    suggested && `suggested a correction for ${countWord(suggested)}`,
    judged && `made a judgement on ${countWord(judged)}`,
  ].filter((part): part is string => Boolean(part))
  const rest = open === issues.length ? 'They all need an answer' : open ? `${countWord(open)} ${open === 1 ? 'needs' : 'need'} an answer` : ''
  if (!ours.length) return `${rest}.`
  return rest ? `We ${ours.join(', ')}, and ${rest}.` : `We ${list(ours)}.`
}

function describeProfitChange(chart: ChartYear[]): string | null {
  const known = chart.filter(({ filed }) => filed)
  const first = known[0]
  const last = known.at(-1)
  if (!first || !last || first === last || !isOk(first) || !isOk(last)) return null
  const from = first.filed.profit
  const to = last.filed.profit
  if (from > 0 && to > 0 && from !== to) return `Yearly profit ${to > from ? 'rose' : 'fell'} from ${formatMoney(from)} in ${first.year} to ${formatMoney(to)} in ${last.year}.`
  return `It went from ${resultText(from)} in ${first.year} to ${resultText(to)} in ${last.year}.`
}

function buildSummary(filings: Filing[], issues: NumberedIssue[], chart: ChartYear[]): string[] {
  const sentences: string[] = []
  const profit = describeProfitChange(chart)
  if (profit) sentences.push(profit)
  const known = chart.filter(isOk)
  const losses = known.filter(({ filed }) => filed.profit < 0)
  if (losses.length > MANY_LOSSES) sentences.push(`It made a loss in ${losses.length} of the ${known.length} years we can rely on.`)
  if (issues.length) {
    sentences.push(`We found ${plural(issues.length, 'problem')} in the filings. ${describeOutcomes(issues)}`)
  } else if (filings.length) sentences.push('We found no problems in the filings.')
  return sentences
}

function describeLoans(filings: Filing[], issues: NumberedIssue[]): Fact | null {
  const { loans, repayments } = readLoans(filings)
  const records = active(filings).filter(({ kind }) => kind === 'loan' || kind === 'loan-repaid')
  if (!records.length) return null
  const issue = issues.find(({ code }) => LOAN_ISSUES.has(code))
  if (issue || repayments.some(({ match }) => match !== 'ok')) {
    return { label: 'Loan status', value: 'Not confirmed', note: 'The repayment records do not agree, so we cannot work out a balance', issue: issue ?? null }
  }
  const doubted = records.filter((filing) => filing.use !== 'used' || loanAmount(filing) <= 0).map(({ key }) => key)
  if (doubted.length) {
    const cause = issues.find(({ filings: keys }) => keys.some((key) => doubted.includes(key))) ?? null
    return { label: 'Loan status', value: 'Not confirmed', note: 'A loan record needs checking, so we cannot work out a balance', issue: cause }
  }
  const total = (items: Loan[], amount: (loan: Loan) => number) => items.reduce((sum, loan) => sum + amount(loan), 0)
  const open = loans.filter(({ left }) => left > 0)
  if (!open.length) return { label: 'Loans open', value: 'None', note: 'All loans in this list are marked as repaid', issue: null }
  const left = total(open, (loan) => loan.left)
  const taken = total(open, ({ filing }) => loanAmount(filing))
  const note = left < taken ? `${formatMoney(taken - left)} of ${formatMoney(taken)} marked as repaid` : `${sentenceCase(plural(open.length, 'loan'))} not marked as repaid`
  return { label: 'Loans open', value: formatMoney(left), note, issue: null }
}

function buildFacts(filings: Filing[], issues: NumberedIssue[], chart: ChartYear[]): Fact[] {
  const facts: Fact[] = []
  const at = chart.findLastIndex(({ filed }) => filed)
  const latest = chart[at]
  if (latest?.filed) {
    const { revenue, profit } = latest.filed
    const reliable = isOk(latest)
    const margin = reliable ? marginOf({ ...latest.filed, profit: Math.abs(profit) }) : null
    const comparison = compareRevenue(latest, chart.slice(0, at))
    const fallback = reliable ? 'Latest accounts in this list' : 'As filed, needs verification'
    facts.push(
      { label: `Revenue, ${latest.year}`, value: formatMoney(revenue), note: comparison ? sentenceCase(comparison) : fallback, issue: latest.issue },
      { label: `${profit < 0 ? 'Loss' : 'Profit'}, ${latest.year}`, value: formatMoney(Math.abs(profit)), note: margin ? `${margin} of revenue` : fallback, issue: latest.issue },
    )
  }

  const { board } = readBoard(filings.filter(({ kind, use }) => kind === 'incorporation' || use !== 'doubtful'))
  if (board.length) {
    const latestFiling = latestDate(filings)
    facts.push({ label: 'Directors on record', value: list(board, 3), note: latestFiling ? `Filings up to ${formatDate(latestFiling)}` : 'No filing has a usable date', issue: null })
  }

  const loanFact = describeLoans(filings, issues)
  if (loanFact) facts.push(loanFact)
  return facts
}

export function buildStory(analysis: Analysis): Story {
  const { filings, issues } = analysis
  const accounts = accountsOf(filings)
  const eventful = active(filings).filter(({ kind }) => kind !== 'accounts')
  const isPlaced = (filing: Filing) => filing.use !== 'doubtful' && storyYear(filing) !== null
  const unplaced = eventful.filter((filing) => !isPlaced(filing))
  const eventsByYear = groupBy(eventful.filter(isPlaced), (filing) => storyYear(filing)!)

  const accountYears = accounts.map(({ year }) => year)
  const missing = issues.find(({ code }) => code === 'missing-accounts')?.years ?? []
  const reported = [...accountYears, ...missing].sort()
  const chartYears = reported.length ? yearsBetween(reported[0]!, reported.at(-1)!) : []
  const chart = buildChart(analysis, chartYears)

  const started = startOf(filings)?.filed
  const partYear = started && !started.endsWith('-04-01') ? yearOfDate(started) : null

  const firstAccounts = firstAccountsYear(analysis)
  const chapterYears = [...new Set([...chartYears, ...eventsByYear.keys()])].sort()
  const chapters = chapterYears.map((year): Chapter => {
    const index = chart.findIndex((row) => row.year === year)
    const events = (eventsByYear.get(year) ?? [])
      .sort((a, b) => Number(a.kind === 'annual-return') - Number(b.kind === 'annual-return') || (a.filed ?? '').localeCompare(b.filed ?? ''))
      .map(toEvent)
    const summary =
      index >= 0
        ? describeYear(chart[index]!, chart.slice(0, index), partYear, firstAccounts)
        : { title: 'Other filings', tone: 'plain' as const, body: 'There are no accounts for this year in the list.' }
    return {
      year,
      ...summary,
      events: events.slice(0, MAX_EVENTS),
      hiddenEvents: Math.max(0, events.length - MAX_EVENTS),
      issues: issues.filter((issue) => issue.years.includes(year)),
    }
  })

  return {
    headline: buildHeadline(chart),
    summary: buildSummary(filings, issues, chart),
    turns: buildTurns(filings, chart),
    facts: buildFacts(filings, issues, chart),
    chart,
    chapters,
    unplaced: unplaced.map(toEvent),
  }
}
