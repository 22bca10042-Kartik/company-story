import { useEffect, useMemo, useState } from 'react'
import type { Filing, NumberedIssue, Outcome } from '../domain/types'
import { plural, sentenceCase } from '../domain/words'
import { toCheck } from '../domain/exports'
import { CopyChecklist } from './CopyChecklist'
import { asWritten } from './describeFiling'

const PAGE = 12
const EVIDENCE = 6
const MINOR = 50

const OUTCOME: Record<Outcome, string> = {
  fixed: 'Settled',
  assumed: 'Our best reading',
  suggested: 'Correction suggested',
  conflict: 'Records disagree',
  warning: 'Probably a mistake',
  unusual: 'Unusual, worth a check',
  open: 'Needs an answer',
}

const Part = ({ name, text }: { name: string; text: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{text}</dd>
  </div>
)

export function Problems({ company, issues, filings }: { company: string; issues: NumberedIssue[]; filings: Filing[] }) {
  const [shown, setShown] = useState(PAGE)
  const byKey = useMemo(() => new Map(filings.map((filing) => [filing.key, filing])), [filings])

  useEffect(() => {
    const reveal = () => {
      const number = Number(/^#problem-(\d+)$/.exec(location.hash)?.[1])
      if (!number) return
      setShown((current) => Math.max(current, number))
      requestAnimationFrame(() => document.getElementById(`problem-${number}`)?.scrollIntoView())
    }
    addEventListener('hashchange', reveal)
    return () => removeEventListener('hashchange', reveal)
  }, [])

  const count = (...outcomes: Outcome[]) => issues.filter(({ outcome }) => outcomes.includes(outcome)).length
  const unanswered = count('open', 'conflict', 'warning', 'unusual')
  const parts = [
    count('fixed') && `${count('fixed')} settled`,
    count('assumed') && `${count('assumed')} our best reading`,
    count('suggested') && `${count('suggested')} with a suggested correction`,
    unanswered && `${unanswered} ${unanswered === 1 ? 'needs' : 'need'} an answer`,
  ].filter(Boolean)

  return (
    <section id="problems" aria-labelledby="problems-title">
      <h2 id="problems-title">{issues.length ? `${sentenceCase(plural(issues.length, 'problem'))} in the filings` : 'Problems in the filings'}</h2>
      <p className="lead">
        {issues.length
          ? `The most serious come first: ${parts.join(', ')}.`
          : 'We checked for repeats, missing years, mixed units, late accounts and dates that do not fit. We found none.'}
      </p>
      {toCheck(issues).length > 0 && <CopyChecklist company={company} issues={issues} />}
      <ol className="problems">
        {issues.slice(0, shown).map((issue) => {
          const minor = issue.weight <= MINOR
          const found = <Part name="What the filings say" text={issue.found} />
          const check = issue.confirm && <Part name="What to check" text={issue.confirm} />
          return (
          <li key={issue.number} id={`problem-${issue.number}`} className="problem">
            <span className="problem-number" aria-hidden="true">{issue.number}</span>
            <div>
              <div className="problem-head">
                <h3>{issue.title}</h3>
                <span className={`outcome ${issue.outcome}`}>{OUTCOME[issue.outcome]}</span>
              </div>
              <dl>
                {!minor && found}
                <Part name="What we did" text={issue.action} />
                {!minor && check}
              </dl>
              {(minor || issue.filings.length > 0) && (
                <details>
                  <summary>{minor ? 'See the details' : issue.filings.length === 1 ? 'See the filing' : `See the ${issue.filings.length} filings`}</summary>
                  {minor && <dl>{found}{check}</dl>}
                  <ul className="evidence">
                    {issue.filings.slice(0, EVIDENCE).map((key) => {
                      const filing = byKey.get(key)!
                      return (
                        <li key={key}>
                          <strong>{filing.id}</strong> {filing.form}
                          {filing.year ? ` ${filing.year}` : ''}, filed “{filing.filedRaw}”. {asWritten(filing)}
                        </li>
                      )
                    })}
                    {issue.filings.length > EVIDENCE && <li>{issue.filings.length - EVIDENCE} more in the list of filings</li>}
                  </ul>
                </details>
              )}
            </div>
          </li>
          )
        })}
      </ol>
      {issues.length > shown && (
        <button className="button plain" type="button" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, issues.length - shown)} more problems
        </button>
      )}
    </section>
  )
}
