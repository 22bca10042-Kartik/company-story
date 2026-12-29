import { useCallback, useEffect, useState } from 'react'
import { tellStory, type Result } from '../domain'
import { MAX_BYTES } from '../domain/readFile'
import { sampleText } from '../samples'

export type State =
  | { status: 'loading' }
  | { status: 'offline' }
  | { status: 'ready'; result: Result; name: string | null }

export function useCompany() {
  const [state, setState] = useState<State>({ status: 'loading' })

  const loadDefault = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const response = await fetch('./filings.json')
      if (!response.ok) throw new Error(String(response.status))
      setState({ status: 'ready', result: tellStory(await response.text()), name: null })
    } catch {
      setState({ status: 'offline' })
    }
  }, [])

  const openText = useCallback((text: string, name: string) => {
    setState({ status: 'ready', result: tellStory(text), name })
  }, [])

  const openFile = useCallback(
    async (file: File) => openText(file.size > MAX_BYTES ? 'x'.repeat(MAX_BYTES + 1) : await file.text(), file.name),
    [openText],
  )

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('try')
    const sample = id ? sampleText(id) : null
    if (sample === null) void loadDefault()
    else openText(sample, 'an example file')
  }, [loadDefault, openText])

  return { state, loadDefault, openText, openFile }
}
