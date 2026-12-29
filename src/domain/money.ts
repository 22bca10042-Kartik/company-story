import type { Unit } from './types'

const LAKH = 100_000
const CRORE = 10_000_000

export const UNIT_SIZE: Record<Unit, number> = { rupees: 1, lakhs: LAKH, crores: CRORE }

export const toRupees = (amount: number, unit: Unit) => Math.round(amount * UNIT_SIZE[unit])

const FORMATS = [0, 1, 2].map((digits) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }))

const trim = (value: number, digits: 0 | 1 | 2 = 2) => FORMATS[digits]!.format(value)

export function formatMoney(rupees: number): string {
  const size = Math.abs(rupees)
  const sign = rupees < 0 ? '−' : ''
  if (size >= CRORE) return `${sign}₹${trim(size / CRORE)}\u00a0crore`
  if (size >= LAKH) return `${sign}₹${trim(size / LAKH)}\u00a0lakh`
  return `${sign}₹${trim(size, 0)}`
}

export const formatExact = (rupees: number) =>
  `${rupees < 0 ? '−' : ''}₹${trim(Math.abs(rupees), 0)}`

export interface Scale {
  size: number
  name: string
}

export function scaleFor(values: number[]): Scale {
  const max = Math.max(0, ...values.map(Math.abs))
  if (max >= 2 * CRORE) return { size: CRORE, name: '₹ crore' }
  if (max >= LAKH) return { size: LAKH, name: '₹ lakh' }
  return { size: 1, name: '₹' }
}

export function formatOnScale(rupees: number, scale: Scale): string {
  const value = Math.abs(rupees) / scale.size
  const digits = value >= 100 ? 0 : value >= 20 ? 1 : 2
  return `${rupees < 0 ? '−' : ''}${trim(value, digits)}`
}

const LARGEST = 1e15
const inRange = (value: number) => (Math.abs(value) <= LARGEST ? value : null)

export function parseAmount(value: unknown): number | null {
  if (typeof value === 'number') return inRange(value)
  if (typeof value !== 'string') return null
  const text = value.replace(/[₹,\s]/g, '')
  return /^-?\d+(\.\d+)?$/.test(text) ? inRange(Number(text)) : null
}

export function parseUnit(value: unknown): Unit | null {
  const text = String(value ?? '').trim().toLowerCase()
  if (/^(rupees?|inr|rs\.?)$/.test(text)) return 'rupees'
  if (/^(lakhs?|lacs?)$/.test(text)) return 'lakhs'
  if (/^(crores?|cr)$/.test(text)) return 'crores'
  return null
}
