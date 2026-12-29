import type { Check } from '../types'
import { checkDates } from './dates'
import { checkDirectors } from './directors'
import { checkDuplicates } from './duplicates'
import { checkForms } from './forms'
import { checkMissingAccounts, checkMissingReturns } from './gaps'
import { checkLoans } from './loans'
import { checkPlausible } from './plausible'
import { checkRevisions } from './revisions'
import { checkTiming } from './timing'
import { checkMixedUnits, checkUnitSlips } from './units'

/** Order matters: repeats and old versions must be set aside before years are compared. */
export const CHECKS: Check[] = [
  checkDates,
  checkDuplicates,
  checkForms,
  checkPlausible,
  checkMixedUnits,
  checkRevisions,
  checkUnitSlips,
  checkMissingAccounts,
  checkMissingReturns,
  checkLoans,
  checkDirectors,
  checkTiming,
]
