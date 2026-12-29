import type { Figures, Filing } from '../types'

export type AccountsFiling = Filing & { year: string; figures: Figures }

const counted = ({ use }: Filing) => use !== 'repeat' && use !== 'replaced'

export const active = (filings: Filing[]) => filings.filter(counted)

export const isReliable = ({ use }: Filing) => use === 'used'

export const accountsOf = (filings: Filing[]): AccountsFiling[] =>
  filings
    .filter((filing): filing is AccountsFiling => filing.kind === 'accounts' && counted(filing) && filing.use !== 'doubtful')
    .sort((a, b) => a.year.localeCompare(b.year))
