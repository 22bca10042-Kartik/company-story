import type { CompanyView } from '../domain'
import { IssueMark } from './IssueMark'

export function Hero({ view: { company, story, filings, issues } }: { view: CompanyView }) {
  return (
    <section className="hero">
      <h1>{company}</h1>
      {filings.length > 0 && (
        <>
          <p className="headline">{story.headline}</p>
          <p className="summary">{story.summary.join(' ')} {issues.length > 0 && <a href="#problems">See the problems</a>}</p>
          {story.turns.length > 1 && (
            <ol className="turns" aria-label="The main turning points">
              {story.turns.map(({ year, text, tone }) => (
                <li key={year} className={tone}>
                  <strong>{year}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          )}
          {story.facts.length > 0 && (
            <dl className="facts">
              {story.facts.map(({ label, value, note, issue }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                  <dd className="fact-note">
                    {note} {issue && <IssueMark issue={issue} />}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  )
}
