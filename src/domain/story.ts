import type { Analysis } from './analyse'
import { accountsOf, active } from './checks/select'
import { foundingDirectors, readBoard } from './checks/directors'
import { lenderOf, loanAmount, matchLoans } from './checks/loans'
import { formatDate, yearOfDate, yearsBetween, yearStart } from './dates'
import { formatMoney, parseAmount, parseUnit, toRupees } from './money'
import type { Figures, Filing, NumberedIssue } from './types'
import { groupBy } from './group'
import { countWord, list, listYears, plural, sentenceCase, textOf } from './words'

export type Tone = 'good' | 'bad' | 'gap' | 'plain'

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

export interface ChartYear {
  year: string
  settled: Figures | null
  asFiled: Figures | null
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
  facts: Fact[]
  chart: ChartYear[]
  chapters: Chapter[]
  unplaced: StoryEvent[]
}

const MAX_EVENTS = 6
const MILESTONES = [1_000_000_000, 100_000_000, 10_000_000]
const FIGURE_ISSUES = new Set(['unit-slip', 'huge-jump', 'revised', 'missing-accounts'])

const percent = (ratio: number) => `${Math.abs(Math.round(ratio * 100)).toLocaleString('en-IN')}%`

export const marginOf = ({ revenue, profit }: Figures) =>
  revenue > 0 ? `${((profit / revenue) * 100).toFixed(1).replace('-', '−')}%` : null

export function changeText(change: number): string {
  if (Math.abs(change) < 0.005) return 'no change'
  if (change >= 2) return `${(change + 1).toFixed(1).replace(/\.0$/, '')} times the year before`
  return `${change > 0 ? 'up' : 'down'} ${percent(change)}`
}

const resultText = (profit: number) =>
  profit < 0
    ? `a loss of ${formatMoney(-profit)}`
    : profit === 0
      ? 'neither a profit nor a loss'
      : `a profit of ${formatMoney(profit)}`

export function eventText(filing: Filing): string {
  const { raw } = filing
  const money = (field: string) => formatMoney(parseAmount(raw[field]) ?? 0)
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
      return `Repaid a loan of ${money('amount_inr')} to ${lenderOf(filing)}.`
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

function buildChart(filings: Filing[], issues: NumberedIssue[], years: string[]): ChartYear[] {
  const settled = new Map(accountsOf(filings).map((filing) => [filing.year, filing.figures]))
  const asFiled = new Map<string, Figures>()
  const firstFiled = filings
    .filter(({ kind }) => kind === 'accounts')
    .sort((a, b) => (a.filed ?? '').localeCompare(b.filed ?? ''))
  for (const { raw, year } of firstFiled) {
    if (asFiled.has(year!)) continue
    const unit = parseUnit(raw.unit)!
    asFiled.set(year!, {
      unit,
      revenue: toRupees(parseAmount(raw.revenue)!, unit),
      profit: toRupees(parseAmount(raw.profit)!, unit),
    })
  }
  return years.map((year, index) => {
    const now = settled.get(year) ?? null
    const before = index > 0 ? settled.get(years[index - 1]!) : undefined
    return {
      year,
      settled: now,
      asFiled: asFiled.get(year) ?? null,
      change: now && before && before.revenue > 0 ? now.revenue / before.revenue - 1 : null,
      issue: issues.find((issue) => FIGURE_ISSUES.has(issue.code) && issue.years.includes(year)) ?? null,
    }
  })
}

function describeYear(row: ChartYear, earlier: ChartYear[]): Pick<Chapter, 'title' | 'tone' | 'body'> {
  if (!row.settled) {
    return { title: 'No accounts on file', tone: 'gap', body: 'We do not know the revenue or profit for this year.' }
  }
  const { revenue, profit } = row.settled
  const known = earlier.filter(({ settled }) => settled)
  const last = known.at(-1)
  const consecutive = last !== undefined && last === earlier.at(-1)
  const change = row.change

  let comparison = ''
  if (change !== null) comparison = `, ${changeText(change)}`
  else if (last?.settled && !consecutive && last.settled.revenue > 0) {
    comparison = `, against ${formatMoney(last.settled.revenue)} in ${last.year}`
  }
  const body = `Revenue was ${formatMoney(revenue)}${comparison}, with ${resultText(profit)}.`

  if (profit < 0) {
    const title = !last ? 'Started with a loss' : last.settled!.profit < 0 ? 'Another loss' : 'Slipped into a loss'
    return { title, tone: 'bad', body }
  }
  if (last && !known.some(({ settled }) => settled!.profit > 0) && profit > 0) return { title: 'First profit', tone: 'good', body }
  if (last && last.settled!.profit < 0 && profit > 0) return { title: 'Back in profit', tone: 'good', body }
  if (change !== null && change >= 1) return { title: 'Revenue more than doubled', tone: 'good', body }

  const best = Math.max(0, ...known.map(({ settled }) => settled!.revenue))
  const milestone = MILESTONES.find((size) => revenue >= size && best < size)
  if (milestone && last) return { title: `Revenue passed ${formatMoney(milestone)}`, tone: 'good', body }
  if (change === null) return { title: last ? 'Accounts on file again' : 'First accounts on file', tone: 'plain', body }
  if (Math.abs(change) < 0.03) return { title: 'A steady year', tone: 'plain', body }
  return change > 0
    ? { title: `Revenue grew ${percent(change)}`, tone: 'good', body }
    : { title: `Revenue fell ${percent(change)}`, tone: 'bad', body }
}

function buildHeadline(chart: ChartYear[]): string {
  const known = chart.filter(({ settled }) => settled)
  const first = known[0]
  const last = known.at(-1)
  if (!first?.settled || !last?.settled) return 'No accounts on file yet'
  if (first === last) return `Revenue of ${formatMoney(last.settled.revenue)} in ${last.year}`
  const span = yearStart(last.year) - yearStart(first.year)
  const from = formatMoney(first.settled.revenue)
  const to = formatMoney(last.settled.revenue)
  const verb = last.settled.revenue >= first.settled.revenue ? 'grew' : 'fell'
  return `Revenue ${verb} from ${from} to ${to} in ${plural(span, 'year')}`
}

function buildSummary(filings: Filing[], issues: NumberedIssue[], chart: ChartYear[]): string[] {
  const sentences: string[] = []
  const start = filings.find(({ kind }) => kind === 'incorporation')
  if (start?.filed) {
    const directors = foundingDirectors(start)
    sentences.push(
      `The company started on ${formatDate(start.filed)}${directors.length ? ` with ${list(directors)} as ${directors.length === 1 ? 'its director' : 'directors'}` : ''}.`,
    )
  }
  const known = chart.filter(({ settled }) => settled)
  const losses = known.filter(({ settled }) => settled!.profit < 0).map(({ year }) => year)
  if (known.length > 1) {
    if (!losses.length) sentences.push('It has not reported a loss in any year on file.')
    else if (losses.length === known.length) sentences.push('It made a loss in every year on file.')
    else if (losses.length <= 4) sentences.push(`It made a loss in ${listYears(losses)}, and no loss in the other years on file.`)
    else sentences.push(`It made a loss in ${losses.length} of the ${known.length} years on file.`)
  }
  const missing = chart.filter(({ settled }) => !settled).map(({ year }) => year)
  if (missing.length && known.length) sentences.push(`The accounts for ${listYears(missing)} are missing.`)
  if (issues.length) {
    const open = issues.filter(({ outcome }) => outcome === 'open').length
    const settled = issues.length - open
    const still = `${open === 1 ? 'needs' : 'need'} an answer`
    const split = !open
      ? 'We dealt with all of them.'
      : !settled
        ? `${open === 1 ? 'It' : 'They all'} still ${still}.`
        : `We dealt with ${countWord(settled)}, and ${countWord(open)} still ${still}.`
    sentences.push(`We found ${plural(issues.length, 'problem')} in the filings. ${split}`)
  } else if (filings.length) sentences.push('We found no problems in the filings.')
  return sentences
}

function buildFacts(filings: Filing[], issues: NumberedIssue[], chart: ChartYear[]): Fact[] {
  const facts: Fact[] = []
  const latest = chart.filter(({ settled }) => settled).at(-1)
  if (latest?.settled) {
    const { revenue, profit } = latest.settled
    const margin = marginOf({ ...latest.settled, profit: Math.abs(profit) })
    facts.push(
      { label: `Revenue, ${latest.year}`, value: formatMoney(revenue), note: latest.change === null ? 'Latest accounts on file' : sentenceCase(changeText(latest.change)), issue: latest.issue },
      { label: `${profit < 0 ? 'Loss' : 'Profit'}, ${latest.year}`, value: formatMoney(Math.abs(profit)), note: margin ? `${margin} of revenue` : 'Latest accounts on file', issue: latest.issue },
    )
  }

  const { board } = readBoard(filings)
  if (board.length) {
    facts.push({ label: 'Directors now', value: list(board, 3), note: 'Going by the filings on record', issue: null })
  }

  const { loans, repayments } = matchLoans(filings)
  const repaid = new Map(repayments.filter(({ loan }) => loan).map((pair) => [pair.loan!.key, pair.repaid]))
  const open = loans
    .map((loan) => loanAmount(loan) - (repaid.has(loan.key) ? loanAmount(repaid.get(loan.key)!) : 0))
    .filter((left) => left > 0)
  if (loans.length) {
    const doubt = issues.find(({ code }) => code === 'loan-order') ?? null
    facts.push(
      open.length
        ? { label: 'Loans open', value: formatMoney(open.reduce((sum, left) => sum + left, 0)), note: `${sentenceCase(plural(open.length, 'loan'))} not marked as repaid`, issue: null }
        : { label: 'Loans open', value: 'None', note: doubt ? `${formatMoney(loanAmount(loans[0]!))} repaid, date unclear` : 'All registered loans repaid', issue: doubt },
    )
  }
  return facts
}

export function buildStory({ filings, issues }: Analysis): Story {
  const accounts = accountsOf(filings)
  const eventful = active(filings).filter(({ kind }) => kind !== 'accounts')
  const isPlaced = (filing: Filing) => filing.use !== 'doubtful' && storyYear(filing) !== null
  const unplaced = eventful.filter((filing) => !isPlaced(filing))
  const eventsByYear = groupBy(eventful.filter(isPlaced), (filing) => storyYear(filing)!)

  const accountYears = accounts.map(({ year }) => year)
  const missing = issues.find(({ code }) => code === 'missing-accounts')?.years ?? []
  const reported = [...accountYears, ...missing].sort()
  const chartYears = reported.length ? yearsBetween(reported[0]!, reported.at(-1)!) : []
  const chart = buildChart(filings, issues, chartYears)

  const started = filings.find(({ kind }) => kind === 'incorporation')?.filed
  const partYear = started && !started.endsWith('-04-01') ? yearOfDate(started) : null

  const chapterYears = [...new Set([...chartYears, ...eventsByYear.keys()])].sort()
  const chapters = chapterYears.map((year): Chapter => {
    const index = chart.findIndex((row) => row.year === year)
    const events = (eventsByYear.get(year) ?? [])
      .sort((a, b) => Number(a.kind === 'annual-return') - Number(b.kind === 'annual-return') || (a.filed ?? '').localeCompare(b.filed ?? ''))
      .map(toEvent)
    const summary =
      index >= 0
        ? describeYear(chart[index]!, chart.slice(0, index))
        : { title: 'Other filings', tone: 'plain' as const, body: 'There are no accounts for this year in the list.' }
    return {
      year,
      ...summary,
      body: year === partYear && accountYears.includes(year) ? `${summary.body} The company was open for only part of this year.` : summary.body,
      events: events.slice(0, MAX_EVENTS),
      hiddenEvents: Math.max(0, events.length - MAX_EVENTS),
      issues: issues.filter((issue) => issue.years.includes(year)),
    }
  })

  return {
    headline: buildHeadline(chart),
    summary: buildSummary(filings, issues, chart),
    facts: buildFacts(filings, issues, chart),
    chart,
    chapters,
    unplaced: unplaced.map(toEvent),
  }
}
