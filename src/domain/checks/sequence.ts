import type { Filing } from '../types'

const numberOf = ({ id }: Filing) => {
  const match = /^([A-Za-z]*)(\d+)$/.exec(id)
  return match ? { prefix: match[1]!, value: Number(match[2]) } : null
}

/**
 * Filing numbers normally rise with time. Finds the longest run of filings where
 * they do, so the filings left over are the ones with an unusual date.
 */
export function readSequence(filings: Filing[]) {
  const items = filings
    .filter(({ filed, use }) => filed && use !== 'repeat')
    .flatMap((filing) => {
      const number = numberOf(filing)
      return number ? [{ filing, ...number, date: filing.filed! }] : []
    })
  const prefixes = new Set(items.map(({ prefix }) => prefix))
  if (prefixes.size !== 1) return { outOfOrder: [], neighbours: () => null }
  items.sort((a, b) => a.value - b.value)

  const tails: number[] = []
  const previous: number[] = []
  items.forEach((item, index) => {
    let low = 0
    let high = tails.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (items[tails[middle]!]!.date <= item.date) low = middle + 1
      else high = middle
    }
    previous[index] = low > 0 ? tails[low - 1]! : -1
    tails[low] = index
  })
  const inOrder = new Set<number>()
  for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]!) inOrder.add(index)

  const position = new Map(items.map(({ filing }, index) => [filing.key, index]))
  const nearest = (from: number, step: 1 | -1) => {
    let index = from + step
    while (index >= 0 && index < items.length && !inOrder.has(index)) index += step
    return items[index]?.filing
  }
  const neighbours = (target: Filing) => {
    const at = position.get(target.key)
    if (at === undefined) return null
    const before = nearest(at, -1)
    const after = nearest(at, 1)
    return before && after ? { before, after } : null
  }

  return {
    outOfOrder: items.filter((_, index) => !inOrder.has(index)).map(({ filing }) => filing),
    neighbours,
  }
}
