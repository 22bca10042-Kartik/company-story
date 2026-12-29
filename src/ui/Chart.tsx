import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { formatExact, formatMoney, formatOnScale, scaleFor, type Scale } from '../domain/money'
import { changeText, marginOf, type ChartYear } from '../domain/story'
import type { Figures } from '../domain/types'
import { IssueMark } from './IssueMark'

type Mode = 'settled' | 'asFiled'

const DENSE_AFTER = 14

export function Chart({ rows }: { rows: ChartYear[] }) {
  const [mode, setMode] = useState<Mode>('settled')
  const [selected, setSelected] = useState(rows.findLastIndex(({ settled }) => settled))
  const plot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (plot.current) plot.current.scrollLeft = plot.current.scrollWidth
  }, [])

  const all = rows.flatMap(({ settled, asFiled }) => [settled, asFiled]).filter((item): item is Figures => item !== null)
  const revenueTop = Math.max(1, ...all.map(({ revenue }) => revenue))
  const profitTop = Math.max(0, ...all.map(({ profit }) => profit))
  const profitBottom = Math.max(0, ...all.map(({ profit }) => -profit))
  const profitRange = profitTop + profitBottom || 1
  const revenueScale = scaleFor(all.map(({ revenue }) => revenue))
  const profitScale = scaleFor(all.map(({ profit }) => profit))
  const dense = rows.length > DENSE_AFTER
  const changed = rows.filter(({ settled, asFiled }) => settled && asFiled && settled.revenue !== asFiled.revenue)
  const row = rows[selected] ?? rows.at(-1)!

  return (
    <section id="numbers" aria-labelledby="numbers-title">
      <div className="section-head">
        <h2 id="numbers-title">Revenue and profit</h2>
        {changed.length > 0 && (
          <div className="switch" role="group" aria-label="Which figures to show">
            <button type="button" aria-pressed={mode === 'settled'} onClick={() => setMode('settled')}>Corrected</button>
            <button type="button" aria-pressed={mode === 'asFiled'} onClick={() => setMode('asFiled')}>As filed</button>
          </div>
        )}
      </div>
      <p className="lead">
        {mode === 'settled'
          ? 'Pick a year to see its figures. Yellow marks a year with a problem in its figures.'
          : `These are the figures exactly as first filed. ${changed.map(({ year, asFiled }) => `${year} shows ${formatMoney(asFiled!.revenue)}`).slice(0, 3).join(', ')}.`}
      </p>

      <div className={dense ? 'chart dense' : 'chart'}>
        <p className="panel-title">Revenue, {revenueScale.name}</p>
        <p className="panel-title lower">Profit or loss, {profitScale.name}</p>
        <div className="plot" ref={plot}>
          <div
            className="columns"
            style={{ '--count': rows.length, '--zero': `${(profitTop / profitRange) * 100}%` } as CSSProperties}
          >
            {rows.map((item, index) => (
              <Column
                key={item.year}
                row={item}
                figures={item[mode]}
                marked={mode === 'settled' && item.issue !== null}
                selected={item === row}
                onSelect={() => setSelected(index)}
                revenueShare={(value) => (value / revenueTop) * 100}
                profitShare={(value) => (value / profitRange) * 100}
                scales={[revenueScale, profitScale]}
              />
            ))}
          </div>
        </div>
      </div>
      <YearDetail row={row} figures={row[mode]} corrected={mode === 'settled'} />
    </section>
  )
}

interface ColumnProps {
  row: ChartYear
  figures: Figures | null
  marked: boolean
  selected: boolean
  onSelect: () => void
  revenueShare: (value: number) => number
  profitShare: (value: number) => number
  scales: [Scale, Scale]
}

function Column({ row, figures, marked, selected, onSelect, revenueShare, profitShare, scales }: ColumnProps) {
  const label = figures
    ? `${row.year}: revenue ${formatMoney(figures.revenue)}, ${figures.profit < 0 ? 'loss' : 'profit'} ${formatMoney(Math.abs(figures.profit))}`
    : `${row.year}: no accounts on file`
  return (
    <button
      type="button"
      className={`column${figures ? '' : ' missing'}${marked ? ' marked' : ''}`}
      aria-pressed={selected}
      onClick={onSelect}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onSelect()}
    >
      <span className="visually-hidden">{label}</span>
      <span className="revenue-zone" aria-hidden="true">
        {figures ? (
          <span className="bar-revenue" style={{ height: `${Math.max(0, revenueShare(figures.revenue))}%` }}>
            <span className="value">{formatOnScale(figures.revenue, scales[0])}</span>
          </span>
        ) : (
          <span className="gap-label">No accounts</span>
        )}
      </span>
      <span className="year-label" aria-hidden="true">
        <span className="century">{row.year.slice(0, 2)}</span>
        {row.year.slice(2)}
      </span>
      <span className="profit-zone" aria-hidden="true">
        {figures && (
          <span
            className={figures.profit < 0 ? 'bar-profit loss' : 'bar-profit'}
            style={{ height: `${profitShare(Math.abs(figures.profit))}%` }}
          >
            <span className="value">{formatOnScale(figures.profit, scales[1])}</span>
          </span>
        )}
      </span>
    </button>
  )
}

function YearDetail({ row, figures, corrected }: { row: ChartYear; figures: Figures | null; corrected: boolean }) {
  return (
    <div className="detail" aria-live="polite">
      <h3>{row.year}</h3>
      {figures ? (
        <dl>
          <div>
            <dt>Revenue</dt>
            <dd title={formatExact(figures.revenue)}>{formatMoney(figures.revenue)}</dd>
          </div>
          <div>
            <dt>{figures.profit < 0 ? 'Loss' : 'Profit'}</dt>
            <dd title={formatExact(figures.profit)}>{formatMoney(Math.abs(figures.profit))}</dd>
          </div>
          <div>
            <dt>Profit margin</dt>
            <dd>{marginOf(figures) ?? 'Not known'}</dd>
          </div>
          {corrected && row.change !== null && (
            <div>
              <dt>Revenue change</dt>
              <dd>{changeText(row.change)}</dd>
            </div>
          )}
        </dl>
      ) : (
        <p>No accounts on file for this year.</p>
      )}
      {row.issue && (
        <p className="detail-issue">
          <IssueMark issue={row.issue} /> <a href={`#problem-${row.issue.number}`}>{row.issue.title}</a>
        </p>
      )}
    </div>
  )
}
