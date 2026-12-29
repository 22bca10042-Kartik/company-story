import { analyse, type Analysis } from './analyse'
import { readFile, type Problem } from './readFile'
import { buildStory, type Story } from './story'

export interface CompanyView extends Analysis {
  company: string
  story: Story
  source: string
}

export type Result = { ok: true; view: CompanyView } | { ok: false; problem: Problem }

const localToday = () => new Date().toLocaleDateString('en-CA')

export function tellStory(source: string, today = localToday()): Result {
  const file = readFile(source)
  if (!file.ok) return file
  const analysis = analyse(file.filings, file.rejected, today)
  return { ok: true, view: { company: file.company, ...analysis, story: buildStory(analysis), source } }
}
