'use client'
import { useState, useCallback } from 'react'

// Sortering av en tabell: { col, dir } og en funksjon som velger kolonne.
// Samme kolonne to ganger snur retningen. `firstDir` gir startretningen.
export function useSort(col, dir = 'asc', firstDir = () => 'asc') {
  const [sort, setSort] = useState({ col, dir })
  const toggle = useCallback(next => setSort(s => (
    s.col === next
      ? { col: next, dir: s.dir === 'asc' ? 'desc' : 'asc' }
      : { col: next, dir: firstDir(next) }
  )), [firstDir])
  return [sort, toggle]
}
