import { useDeferredValue, useMemo, useState } from 'react'
import type { CompanyView } from '../domain'
import { figuresCsv, readingJson } from '../domain/exports'
import { asWritten, filedOn, USE_LABEL } from './describeFiling'
import { download, fileSlug } from './download'
import { usePhone } from './usePhone'

const PAGE = 25
const PHONE_PAGE = 8

export function Filings({ view }: { view: CompanyView }) {
  const { filings, story, company, source } = view
  const [query, setQuery] = useState('')
  const [more, setMore] = useState(0)
  const shown = (usePhone() ? PHONE_PAGE : PAGE) + more
  const search = useDeferredValue(query.trim().toLowerCase())

  const rows = useMemo(
    () =>
      filings.map((filing) => {
        const says = asWritten(filing)
        const filed = filedOn(filing)
        const use = USE_LABEL[filing.use]
        return { filing, says, filed, use, text: [filing.id, filing.form, filed, filing.filedRaw, filing.year, says, use].join(' ').replaceAll('\u00a0', ' ').toLowerCase() }
      }),
    [filings],
  )
  const found = search ? rows.filter(({ text }) => text.includes(search)) : rows
  const slug = fileSlug(company)

  return (
    <section id="filings" aria-labelledby="filings-title">
      <h2 id="filings-title">All {filings.length.toLocaleString('en-IN')} filings</h2>
      <p className="lead">Every record as it was filed, and how we used it.</p>
      <div className="tools">
        <input
          type="search"
          value={query}
          placeholder="Search form, year or name"
          aria-label="Search the filings"
          onChange={(event) => {
            setQuery(event.target.value)
            setMore(0)
          }}
        />
        <button className="button" type="button" onClick={() => download(`${slug}-filings.json`, source, 'application/json')}>
          Download the filings (JSON)
        </button>
        {story.chart.length > 0 && (
          <>
            <button className="button plain" type="button" onClick={() => download(`${slug}-figures.csv`, `\uFEFF${figuresCsv(story.chart)}`, 'text/csv')}>
              Download the figures (CSV)
            </button>
            <button className="button plain" type="button" onClick={() => download(`${slug}-reading.json`, readingJson(view), 'application/json')}>
              Download our reading (JSON)
            </button>
          </>
        )}
      </div>

      {found.length === 0 ? (
        <p className="none" role="status">
          No filing matches “{query.trim().slice(0, 80)}”. <button className="link" type="button" onClick={() => setQuery('')}>Clear the search</button>
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Number</th>
              <th scope="col">Form</th>
              <th scope="col">Filed</th>
              <th scope="col">Year</th>
              <th scope="col">What it says</th>
              <th scope="col">How we used it</th>
            </tr>
          </thead>
          <tbody>
            {found.slice(0, shown).map(({ filing, says, filed, use }) => (
              <tr key={filing.key} className={filing.use === 'used' ? undefined : 'touched'}>
                <td className="cell-id">{filing.id}</td>
                <td className="cell-form">{filing.form}</td>
                <td className="cell-filed">{filed}</td>
                <td className="cell-year">{filing.year}</td>
                <td className="cell-says">{says}</td>
                <td className="cell-use"><span>{use}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {found.length > shown && (
        <button className="button plain" type="button" onClick={() => setMore(more + PAGE * 4)}>
          Show more ({(found.length - shown).toLocaleString('en-IN')} left)
        </button>
      )}
    </section>
  )
}
