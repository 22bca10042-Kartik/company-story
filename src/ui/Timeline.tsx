import { useState } from 'react'
import { formatDate } from '../domain/dates'
import type { Story, StoryEvent } from '../domain/story'
import type { NumberedIssue } from '../domain/types'
import { IssueMark } from './IssueMark'

const PAGE = 12

const Events = ({ events }: { events: StoryEvent[] }) => (
  <ul className="events">
    {events.map(({ key, date, text }) => (
      <li key={key}>
        <span>{text}</span>
        {date && <time dateTime={date}>{formatDate(date)}</time>}
      </li>
    ))}
  </ul>
)

export function Timeline({ story, issues }: { story: Story; issues: NumberedIssue[] }) {
  const [shown, setShown] = useState(PAGE)
  const { chapters, unplaced } = story
  const doubts = issues.filter(({ filings }) => unplaced.some(({ key }) => filings.includes(key))).slice(0, 4)
  return (
    <section id="years" aria-labelledby="years-title">
      <h2 id="years-title">Year by year</h2>
      <p className="lead">Each year runs from April to March. Dates are the days the forms were filed.</p>
      <ol className="chapters">
        {chapters.slice(0, shown).map((chapter) => (
          <li key={chapter.year} className={`chapter ${chapter.tone}`}>
            <p className="chapter-year">{chapter.year}</p>
            <div className="chapter-body">
              <h3>{chapter.title}</h3>
              <p>{chapter.body}</p>
              {chapter.events.length > 0 && <Events events={chapter.events} />}
              {chapter.hiddenEvents > 0 && (
                <p className="more-events">
                  {chapter.hiddenEvents} more in the <a href="#filings">list of filings</a>
                </p>
              )}
              {chapter.issues.map((issue) => (
                <p key={issue.number} className="chapter-issue">
                  <IssueMark issue={issue} /> <a href={`#problem-${issue.number}`}>{issue.title}</a>
                </p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {chapters.length > shown && (
        <button className="button plain" type="button" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, chapters.length - shown)} more years
        </button>
      )}
      {unplaced.length > 0 && (
        <div className="unplaced">
          <h3>Date not certain</h3>
          <Events events={unplaced.slice(0, PAGE).map((event) => ({ ...event, date: null }))} />
          {doubts.map((issue) => (
            <p key={issue.number} className="chapter-issue">
              <IssueMark issue={issue} /> <a href={`#problem-${issue.number}`}>{issue.title}</a>
            </p>
          ))}
        </div>
      )}
    </section>
  )
}
