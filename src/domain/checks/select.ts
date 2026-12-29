import type { Figures, Filing } from '../types'

export type AccountsFiling = Filing & { year: string; figures: Figures }

const counted = ({ use }: Filing) => use !== 'repeat' && use !== 'replaced'

export const active = (filings: Filing[]) => filings.filter(counted)

export const accountsOf = (filings: Filing[]): AccountsFiling[] =>
  filings
    .filter((filing): filing is AccountsFiling => filing.kind === 'accounts' && counted(filing))
    .sort((a, b) => a.year.localeCompare(b.year))
