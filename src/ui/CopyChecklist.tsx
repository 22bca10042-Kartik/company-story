import { useState } from 'react'
import { checklistText, toCheck } from '../domain/exports'
import type { NumberedIssue } from '../domain/types'
import { plural } from '../domain/words'
import { download, fileSlug } from './download'

export function CopyChecklist({ company, issues }: { company: string; issues: NumberedIssue[] }) {
  const [status, setStatus] = useState('')

  const copy = async () => {
    const text = checklistText(company, issues)
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Copied. Paste it into an email or message.')
    } catch {
      download(`${fileSlug(company)}-checklist.txt`, text, 'text/plain')
      setStatus('Saved as a text file, because this browser blocked copying.')
    }
  }

  return (
    <div className="copy">
      <button className="button plain" type="button" onClick={() => void copy()}>
        Copy the checklist ({plural(toCheck(issues).length, 'item')})
      </button>
      <span role="status">{status}</span>
    </div>
  )
}
