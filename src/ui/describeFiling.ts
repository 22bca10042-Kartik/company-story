import { formatDate } from '../domain/dates'
import { eventText } from '../domain/story'
import type { Filing, Use } from '../domain/types'

export const USE_LABEL: Record<Use, string> = {
  used: 'Used',
  corrected: 'Used, unit corrected',
  repeat: 'Repeat, not counted',
  replaced: 'Replaced by a later one',
  doubtful: 'Date not trusted',
}

export const asWritten = (filing: Filing) =>
  filing.kind === 'accounts'
    ? `Revenue ${filing.raw.revenue}, profit ${filing.raw.profit}, in ${filing.raw.unit}`
    : eventText(filing)

export const filedOn = ({ filed, filedRaw }: Filing) => (filed ? formatDate(filed) : filedRaw || 'No date')
