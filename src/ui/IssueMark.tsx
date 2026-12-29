import type { NumberedIssue } from '../domain/types'

export const IssueMark = ({ issue }: { issue: NumberedIssue }) => (
  <a className="mark" href={`#problem-${issue.number}`} aria-label={`Problem ${issue.number}: ${issue.title}`} title={issue.title}>
    {issue.number}
  </a>
)
