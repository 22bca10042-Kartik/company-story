import { useSyncExternalStore } from 'react'

const query = matchMedia('(max-width: 760px)')

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const usePhone = () => useSyncExternalStore(subscribe, () => query.matches)
