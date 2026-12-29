import type { Figures, Filing } from '../types'

export type AccountsFiling = Filing & { year: string; figures: Figures }

const counted = ({ use }: Filing) => use !== 'repeat' && use !== 'replaced'

export const active = (filings: Filing[]) => filings.filter(counted)

/** The form that started the company, if its date can be trusted. */
export const startOf = (filings: Filing[]) =>
  active(filings)
    .filter((filing): filing is Filing & { filed: string } => filing.kind === 'incorporation' && filing.filed !== null && !filing.dateDoubt)
    .sort((a, b) => a.filed.localeCompare(b.filed))[0]

export function latestDate(filings: Filing[]): string | null {
  let latest: string | null = null
  for (const { filed, dateDoubt } of filings) if (filed && !dateDoubt && (!latest || filed > latest)) latest = filed
  return latest
}

export const isReliable = ({ use }: Filing) => use === 'used'

export const accountsOf = (filings: Filing[]): AccountsFiling[] =>
  filings
    .filter((filing): filing is AccountsFiling => filing.kind === 'accounts' && counted(filing) && filing.use !== 'doubtful')
    .sort((a, b) => a.year.localeCompare(b.year))
