import { active, startOf } from './checks/select'
import { foundingDirectors } from './checks/directors'
import { lenderOf, loanAmount } from './checks/loans'
import { yearOfDate } from './dates'
import { groupBy } from './group'
import { formatMoney, parseAmount } from './money'
import { isOk, resultText, type ChartYear, type Tone } from './story'
import type { Filing } from './types'
import { list, textOf } from './words'

export interface Turn {
  year: string
  text: string
  tone: Tone
}

const MAX_TURNS = 8

interface Point {
  year: string
  weight: number
  text: string
  tone?: Tone
}

function figurePoints(chart: ChartYear[]): Point[] {
  const latest = chart.findLastIndex(({ filed }) => filed)
  return chart.flatMap((row, index): Point[] => {
    const { year } = row
    if (row.status === 'missing') return [{ year, weight: 7, text: 'No accounts in this list', tone: 'gap' }]
    if (row.status === 'unreadable') return [{ year, weight: 7, text: 'The accounts could not be read', tone: 'gap' }]
    if (!isOk(row)) return [{ year, weight: 7, text: 'Revenue needs verification', tone: 'check' }]
    const { revenue, profit } = row.filed
    const tone = profit < 0 ? 'bad' : 'good'
    if (index === latest) return [{ year, weight: 9, text: `Revenue of ${formatMoney(revenue)} and ${resultText(profit)}`, tone }]
    if (profit < 0) return [{ year, weight: 5, text: `Lost ${formatMoney(-profit)}`, tone }]
    const earlier = chart.slice(0, index)
    const known = earlier.filter(isOk)
    if (profit === 0 || !known.length || known.at(-1)!.filed.profit >= 0) return []
    if (known.some(({ filed }) => filed.profit > 0)) return [{ year, weight: 4, text: `Back in profit, with ${formatMoney(profit)}`, tone }]
    return [{ year, weight: 4, text: `${known.length === earlier.length ? 'First profit' : 'In profit'}, of ${formatMoney(profit)}`, tone }]
  })
}

function eventPoints(filings: Filing[]): Point[] {
  const points: Point[] = []
  const start = startOf(filings)
  if (start) {
    const directors = foundingDirectors(start)
    points.push({ year: yearOfDate(start.filed), weight: 10, text: `Started${directors.length ? ` with ${list(directors, 3)} as ${directors.length === 1 ? 'director' : 'directors'}` : ''}` })
  }
  const usable = active(filings).filter(({ use, filed }) => use === 'used' && filed)
  for (const [year, group] of groupBy(usable, ({ filed }) => yearOfDate(filed!))) {
    const of = (kind: Filing['kind']) => group.filter((filing) => filing.kind === kind)
    const raised = of('allotment').reduce((sum, { raw }) => sum + (parseAmount(raw.raised_inr) ?? 0), 0)
    if (raised > 0) points.push({ year, weight: 4, text: `Raised ${formatMoney(raised)} from new shares` })

    const loans = of('loan').filter((filing) => loanAmount(filing) > 0)
    const borrowed = loans.reduce((sum, filing) => sum + loanAmount(filing), 0)
    if (loans.length) points.push({ year, weight: 4, text: `Borrowed ${formatMoney(borrowed)} from ${list([...new Set(loans.map(lenderOf))], 2)}` })

    const names = (kind: Filing['kind']) => list(of(kind).map(({ raw }) => textOf(raw.name)), 3)
    const moves = [names('director-left') && `${names('director-left')} left`, names('director-joined') && `${names('director-joined')} joined`].filter(Boolean)
    const people = of('director-left').length + of('director-joined').length
    if (people) points.push({ year, weight: 3, text: `${moves.join(' and ')} as ${people === 1 ? 'a director' : 'directors'}` })
  }
  return points
}

/** The few years that matter most, in order. The start and the latest result always stay. */
export function buildTurns(filings: Filing[], chart: ChartYear[]): Turn[] {
  const events = eventPoints(filings)
  const start = events.filter(({ weight }) => weight === 10)
  const others = events.filter(({ weight }) => weight < 10)
  const byYear = [...groupBy([...start, ...figurePoints(chart), ...others], ({ year }) => year)]
  return byYear
    .map(([year, points]) => ({ year, points, weight: Math.max(...points.map(({ weight }) => weight)) }))
    .sort((a, b) => b.weight - a.weight || a.year.localeCompare(b.year))
    .slice(0, MAX_TURNS)
    .sort((a, b) => a.year.localeCompare(b.year))
    .map(({ year, points }) => ({ year, text: `${points.map(({ text }) => text).join('. ')}.`, tone: points.find(({ tone }) => tone)?.tone ?? 'plain' }))
}
