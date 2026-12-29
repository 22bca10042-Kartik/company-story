import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { formatExact, formatMoney, formatOnScale, scaleFor, type Scale } from '../domain/money'
import { compareRevenue, marginOf, type ChartYear } from '../domain/story'
import type { Figures } from '../domain/types'
import { sentenceCase } from '../domain/words'
import { IssueMark } from './IssueMark'

const DENSE_AFTER = 14
const CUT_ABOVE = 1.5

export function Chart({ rows }: { rows: ChartYear[] }) {
  const [suggesting, setSuggesting] = useState(false)
  const [selected, setSelected] = useState(rows.findLastIndex(({ filed }) => filed))
  const plot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (plot.current) plot.current.scrollLeft = plot.current.scrollWidth
  }, [])

  const present = (item: Figures | null): item is Figures => item !== null
  const suggestions = rows.filter(({ suggested }) => suggested)
  const certain = rows.filter(({ status }) => status === 'ok').map(({ filed }) => filed).filter(present)
  const all = certain.length
    ? [...certain, ...rows.map(({ suggested }) => suggested).filter(present)]
    : rows.map(({ filed }) => filed).filter(present)
  const revenueTop = Math.max(1, ...all.map(({ revenue }) => revenue))
  const profitTop = Math.max(0, ...all.map(({ profit }) => profit))
  const profitBottom = Math.max(0, ...all.map(({ profit }) => -profit))
  const profitRange = profitTop + profitBottom || 1
  const revenueScale = scaleFor(all.map(({ revenue }) => revenue))
  const profitScale = scaleFor(all.map(({ profit }) => profit))
  const dense = rows.length > DENSE_AFTER
  const cut = rows.filter(({ filed }) => filed && filed.revenue > revenueTop * CUT_ABOVE)
  const at = Math.min(selected, rows.length - 1)
  const row = rows[at]!

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: rows.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const target = Math.min(rows.length - 1, Math.max(0, next))
    setSelected(target)
    event.currentTarget.querySelectorAll('button')[target]?.focus()
  }

  return (
    <section id="numbers" aria-labelledby="numbers-title">
      <div className="section-head">
        <h2 id="numbers-title">Revenue and profit</h2>
        {suggestions.length > 0 && (
          <div className="switch" role="group" aria-label="Which figures to show">
            <button type="button" aria-pressed={!suggesting} onClick={() => setSuggesting(false)}>As filed</button>
            <button type="button" aria-pressed={suggesting} onClick={() => setSuggesting(true)}>With suggestion</button>
          </div>
        )}
      </div>
      <p className="lead">
        {suggesting
          ? 'Solid bars are the filed figures. A dashed outline is our suggestion, which nobody has verified.'
          : 'Pick a year to see its figures. Yellow marks a year with a problem in its figures.'}
        {cut.length > 0 && ` The bar for ${cut.map(({ year }) => year).slice(0, 3).join(', ')} is cut short because the filed figure is far larger than the rest.`}
      </p>

      <div className={dense ? 'chart dense' : 'chart'}>
        <p className="panel-title">Revenue, {revenueScale.name}</p>
        <p className="panel-title lower">Profit or loss, {profitScale.name}</p>
        <div className="plot" ref={plot}>
          <div
            className="columns"
            role="toolbar"
            aria-label="Choose a year"
            onKeyDown={move}
            style={{ '--count': rows.length, '--zero': `${(profitTop / profitRange) * 100}%` } as CSSProperties}
          >
            {rows.map((item, index) => (
              <Column
                key={item.year}
                row={item}
                suggested={suggesting ? item.suggested : null}
                selected={item === row}
                onSelect={() => setSelected(index)}
                revenueShare={(value) => Math.min(100, (value / revenueTop) * 100)}
                profitShare={(value) => Math.min(100 * ((value < 0 ? profitBottom : profitTop) / profitRange), (Math.abs(value) / profitRange) * 100)}
                cut={cut.includes(item)}
                scales={[revenueScale, profitScale]}
              />
            ))}
          </div>
        </div>
      </div>
      <YearDetail row={row} earlier={rows.slice(0, at)} />
    </section>
  )
}

interface ColumnProps {
  row: ChartYear
  suggested: Figures | null
  cut: boolean
  selected: boolean
  onSelect: () => void
  revenueShare: (value: number) => number
  profitShare: (value: number) => number
  scales: [Scale, Scale]
}

function Column({ row, suggested, cut, selected, onSelect, revenueShare, profitShare, scales }: ColumnProps) {
  const { filed: figures, status } = row
  const label = figures
    ? `${row.year}: revenue ${formatMoney(figures.revenue)}, ${resultLabel(figures)}${status === 'verify' ? ', as filed, needs verification' : ''}${suggested ? `. Suggested revenue ${formatMoney(suggested.revenue)}, ${resultLabel(suggested)}` : ''}`
    : `${row.year}: ${status === 'unreadable' ? 'accounts could not be read' : 'no accounts in this list'}`
  return (
    <button
      type="button"
      className={`column${figures ? '' : ' missing'}${row.issue ? ' marked' : ''}${cut ? ' cut' : ''}`}
      aria-pressed={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
    >
      <span className="visually-hidden">{label}</span>
      <span className="revenue-zone" aria-hidden="true">
        {suggested && (
          <span className="bar-revenue suggested" style={{ height: `${Math.max(0, revenueShare(suggested.revenue))}%` }}>
            <span className="value">{formatOnScale(suggested.revenue, scales[0])}</span>
          </span>
        )}
        {figures ? (
          <span className="bar-revenue" style={{ height: `${Math.max(0, revenueShare(figures.revenue))}%` }}>
            <span className="value">{formatOnScale(figures.revenue, scales[0])}</span>
          </span>
        ) : (
          <span className="gap-label">{status === 'unreadable' ? 'Not readable' : 'No accounts'}</span>
        )}
      </span>
      <span className="year-label" aria-hidden="true">
        <span className="century">{row.year.slice(0, 2)}</span>
        {row.year.slice(2)}
      </span>
      <span className="profit-zone" aria-hidden="true">
        {suggested && (
          <span className={`bar-profit suggested${suggested.profit < 0 ? ' loss' : ''}`} style={{ height: `${profitShare(suggested.profit)}%` }}>
            <span className="value">{formatOnScale(suggested.profit, scales[1])}</span>
          </span>
        )}
        {figures && (
          <span
            className={figures.profit < 0 ? 'bar-profit loss' : 'bar-profit'}
            style={{ height: `${profitShare(figures.profit)}%` }}
          >
            <span className="value">{formatOnScale(figures.profit, scales[1])}</span>
          </span>
        )}
      </span>
    </button>
  )
}

const resultLabel = ({ profit }: Figures) => `${profit < 0 ? 'loss' : 'profit'} ${formatMoney(Math.abs(profit))}`

const Money = ({ label, value }: { label: string; value: number }) => (
  <div>
    <dt>{label}</dt>
    <dd title={formatExact(value)}>{formatMoney(value)}</dd>
  </div>
)

const resultName = ({ profit }: Figures) => (profit < 0 ? 'loss' : 'profit')

function YearDetail({ row, earlier }: { row: ChartYear; earlier: ChartYear[] }) {
  const { filed, suggested, firstFiled, status } = row
  const verify = status === 'verify'
  const comparison = compareRevenue(row, earlier)
  return (
    <div className="detail" aria-live="polite">
      <h3>{row.year}</h3>
      {!filed && <p>{status === 'unreadable' ? 'The accounts for this year could not be read.' : 'There are no accounts for this year in this list.'}</p>}
      {filed && (
        <dl>
          <Money label={verify ? 'Filed revenue' : 'Revenue'} value={filed.revenue} />
          <Money label={verify ? `Filed ${resultName(filed)}` : sentenceCase(resultName(filed))} value={Math.abs(filed.profit)} />
          {suggested && <Money label="Suggested revenue" value={suggested.revenue} />}
          {suggested && <Money label={`Suggested ${resultName(suggested)}`} value={Math.abs(suggested.profit)} />}
          {verify ? (
            <div className="wide"><dt>Status</dt><dd><span className="verify">Needs verification</span></dd></div>
          ) : (
            <div><dt>Profit margin</dt><dd>{marginOf(filed) ?? 'Not known'}</dd></div>
          )}
          {!verify && (comparison || earlier.at(-1)?.status === 'verify') && (
            <div><dt>Revenue change</dt><dd>{comparison ? sentenceCase(comparison) : 'Not confirmed'}</dd></div>
          )}
        </dl>
      )}
      {row.reason && <p className="detail-note">{row.reason}</p>}
      {firstFiled && filed && (firstFiled.revenue !== filed.revenue || firstFiled.profit !== filed.profit) && (
        <p className="detail-note">
          An earlier version said revenue {formatMoney(firstFiled.revenue)} and {resultLabel(firstFiled)}. We show the later one.
        </p>
      )}
      {row.issue && (
        <p className="detail-issue">
          <IssueMark issue={row.issue} /> <a href={`#problem-${row.issue.number}`}>{row.issue.title}</a>
        </p>
      )}
    </div>
  )
}
