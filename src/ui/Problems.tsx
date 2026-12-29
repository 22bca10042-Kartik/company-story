import { useEffect, useMemo, useState } from 'react'
import type { Filing, NumberedIssue, Outcome } from '../domain/types'
import { countWord, list, plural, sentenceCase } from '../domain/words'
import { toCheck } from '../domain/exports'
import { CopyChecklist } from './CopyChecklist'
import { asWritten } from './describeFiling'
import { usePhone } from './usePhone'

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

const firstSentence = (text: string) => /^.*?[.](?=\s[A-Z]|$)/.exec(text)?.[0] ?? text

const Part = ({ name, text }: { name: string; text: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{text}</dd>
  </div>
)

export function Problems({ company, issues, filings }: { company: string; issues: NumberedIssue[]; filings: Filing[] }) {
  const [shown, setShown] = useState(PAGE)
  const phone = usePhone()
  const byKey = useMemo(() => new Map(filings.map((filing) => [filing.key, filing])), [filings])

  useEffect(() => {
    const reveal = () => {
      const number = Number(/^#problem-(\d+)$/.exec(location.hash)?.[1])
      if (!number) return
      setShown((current) => Math.max(current, number))
      requestAnimationFrame(() => {
        const problem = document.getElementById(`problem-${number}`)
        const details = problem?.querySelector('details')
        if (details && matchMedia('(max-width: 760px)').matches) details.open = true
        problem?.scrollIntoView()
      })
    }
    reveal()
    addEventListener('hashchange', reveal)
    return () => removeEventListener('hashchange', reveal)
  }, [])

  const count = (...outcomes: Outcome[]) => issues.filter(({ outcome }) => outcomes.includes(outcome)).length
  const unanswered = count('open', 'conflict', 'warning', 'unusual')
  const parts = [
    count('fixed') && `${countWord(count('fixed'))} ${count('fixed') === 1 ? 'is' : 'are'} settled`,
    count('assumed') && `${countWord(count('assumed'))} ${count('assumed') === 1 ? 'is' : 'are'} our best reading`,
    count('suggested') && `${countWord(count('suggested'))} ${count('suggested') === 1 ? 'has' : 'have'} a suggested correction`,
    unanswered && `${countWord(unanswered)} ${unanswered === 1 ? 'needs' : 'need'} an answer`,
  ].filter((part): part is string => Boolean(part))

  return (
    <section id="problems" aria-labelledby="problems-title">
      <h2 id="problems-title">{issues.length ? `${sentenceCase(plural(issues.length, 'problem'))} in the filings` : 'Problems in the filings'}</h2>
      <p className="lead">
        {issues.length
          ? `The most serious come first. ${sentenceCase(list(parts))}.`
          : 'We checked for repeats, missing years, mixed units, late accounts and dates that do not fit. We found none.'}
      </p>
      {toCheck(issues).length > 0 && <CopyChecklist company={company} issues={issues} />}
      <ol className="problems">
        {issues.slice(0, shown).map((issue) => {
          const short = phone || issue.weight <= MINOR
          const found = <Part name="What the filings say" text={issue.found} />
          const action = <Part name="What we did" text={issue.action} />
          const check = issue.confirm && <Part name="What to check" text={issue.confirm} />
          return (
            <li key={issue.number} id={`problem-${issue.number}`} className="problem">
              <span className="problem-number" aria-hidden="true">{issue.number}</span>
              <div>
                <div className="problem-head">
                  <h3>{issue.title}</h3>
                  <span className={`outcome ${issue.outcome}`}>{OUTCOME[issue.outcome]}</span>
                </div>
                {short ? <p className="problem-short">{firstSentence(issue.action)}</p> : <dl>{found}{action}{check}</dl>}
                {(short || issue.filings.length > 0) && (
                  <details>
                    <summary>{short ? (issue.confirm ? 'See why and what to check' : 'See why') : issue.filings.length === 1 ? 'See the filing' : `See the ${issue.filings.length} filings`}</summary>
                    {short && <dl>{found}{action}{check}</dl>}
                    {issue.filings.length > 0 && <Evidence filings={issue.filings.map((key) => byKey.get(key)!)} />}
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

function Evidence({ filings }: { filings: Filing[] }) {
  return (
    <ul className="evidence">
      {filings.slice(0, EVIDENCE).map((filing) => (
        <li key={filing.key}>
          <strong>{filing.id}</strong> {filing.form}
          {filing.year ? ` ${filing.year}` : ''}, filed “{filing.filedRaw}”. {asWritten(filing)}
        </li>
      ))}
      {filings.length > EVIDENCE && <li>{filings.length - EVIDENCE} more in the list of filings</li>}
    </ul>
  )
}
