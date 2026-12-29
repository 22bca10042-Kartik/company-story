import { yearLabel } from './domain/dates'

export const SAMPLES = [
  { id: 'empty', name: 'A company with no filings' },
  { id: 'broken', name: 'A file that is cut off' },
  { id: 'damaged', name: 'A file with damaged records' },
  { id: 'long', name: '60 years and over 1,000 filings' },
] as const

const damaged = {
  company: 'Sample Traders LLP',
  filings: [
    { id: 'D1', form: 'Incorporation', filed: '2020-05-04', financial_year: null, directors: ['Nila Sen'], capital_inr: 50000 },
    { id: 'D2', form: 'Accounts', filed: '2021-10-20', financial_year: '2020-21', unit: 'lakhs', revenue: 'about forty', profit: 2 },
    { id: 'D3', form: 'Accounts', filed: '2022-10-21', financial_year: '2021-22', unit: 'lakhs', revenue: '52.5', profit: 3.1 },
    { id: 'D4', form: 'Accounts', filed: '31/02/2023', financial_year: '2022-23', unit: 'lakhs', revenue: 60.2, profit: -1.4 },
    { id: 'D5', form: 'Director left', filed: '2023-06-01', financial_year: null, name: 'Om Das' },
    null,
    { id: 'D7', filed: '2023-07-01' },
  ],
}

function longHistory() {
  const filings: object[] = []
  let number = 1000
  const add = (record: object) => filings.push({ id: `L${number++}`, ...record })
  add({ form: 'Incorporation', filed: '1964-06-10', financial_year: null, directors: ['Asha Pillai', 'Dev Menon'], capital_inr: 200000 })
  for (let i = 0; i < 60; i++) {
    const start = 1964 + i
    const revenue = Math.round(250_000 * 1.11 ** i * (1 + 0.12 * Math.sin(i * 1.7)))
    const profit = Math.round(revenue * 0.09 * Math.sin(i * 0.9 + 1))
    add({ form: 'Accounts', filed: `${start + 1}-10-20`, financial_year: yearLabel(start), unit: 'rupees', revenue, profit })
    add({ form: 'Annual return', filed: `${start + 1}-11-20`, financial_year: yearLabel(start), shareholders: 2 + i })
    for (let n = 0; n < 16; n++) {
      add({ form: 'Share allotment', filed: `${start + 1}-12-${String(n + 5).padStart(2, '0')}`, financial_year: null, shares: 100, raised_inr: 10000 + i * 500 })
    }
  }
  return {
    company: 'Shri Venkateshwara Agricultural Implements, Industrial Packaging and General Engineering Works (South India) Private Limited',
    filings,
  }
}

export function sampleText(id: string): string | null {
  if (id === 'empty') return JSON.stringify({ company: 'New Leaf Foods Private Limited', filings: [] })
  if (id === 'broken') return '{ "company": "Tarangini Packaging Private Limited", "filings": [ { "id": "S1001", '
  if (id === 'damaged') return JSON.stringify(damaged)
  if (id === 'long') return JSON.stringify(longHistory())
  return null
}
