export type Unit = 'rupees' | 'lakhs' | 'crores'

export type Kind =
  | 'incorporation'
  | 'accounts'
  | 'annual-return'
  | 'allotment'
  | 'loan'
  | 'loan-repaid'
  | 'director-joined'
  | 'director-left'
  | 'other'

export type RawRecord = Record<string, unknown>

/** Revenue and profit are always whole rupees. */
export interface Figures {
  unit: Unit
  revenue: number
  profit: number
}

export type Use = 'used' | 'corrected' | 'repeat' | 'replaced' | 'doubtful'

export interface Filing {
  key: number
  id: string
  form: string
  kind: Kind
  filed: string | null
  filedRaw: string
  year: string | null
  figures: Figures | null
  use: Use
  raw: RawRecord
}

export interface Rejected {
  position: number
  id: string
  reason: string
}

export type Outcome = 'fixed' | 'assumed' | 'open'

export interface Issue {
  code: string
  title: string
  found: string
  action: string
  confirm?: string
  outcome: Outcome
  weight: number
  years: string[]
  filings: number[]
}

export interface NumberedIssue extends Issue {
  number: number
}

export interface CheckResult {
  filings: Filing[]
  issues: Issue[]
}

export type Check = (filings: Filing[]) => CheckResult
