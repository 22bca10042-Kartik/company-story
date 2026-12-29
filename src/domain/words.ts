import { yearStart } from './dates'

const MAX_TEXT = 160

/** Text from the file, or nothing if the value is not text. Very long values are cut. */
export function textOf(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  const text = String(value).trim()
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text
}

/** A form's name without "Form", capitals, spaces or dashes, so "Form CHG-4" and "chg 4" are the same. */
export const formName = (form: string) => form.toLowerCase().replace(/^form\s+/, '').replace(/[^a-z0-9]/g, '')

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

export const countWord = (n: number) => SMALL[n] ?? n.toLocaleString('en-IN')

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${countWord(n)} ${n === 1 ? one : many}`

export const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function list(items: string[], max = 6): string {
  const shown = items.length > max ? items.slice(0, max - 1) : items
  const all = items.length > max ? [...shown, `${items.length - shown.length} more`] : shown
  if (all.length < 2) return all.join('')
  return `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`
}

export function listYears(years: string[]): string {
  const runs: string[][] = []
  for (const year of [...years].sort()) {
    const run = runs.at(-1)
    if (run && yearStart(run.at(-1)!) + 1 === yearStart(year)) run.push(year)
    else runs.push([year])
  }
  return list(
    runs.flatMap((run) => (run.length > 2 ? [`${run[0]} to ${run.at(-1)}`] : run)),
  )
}
