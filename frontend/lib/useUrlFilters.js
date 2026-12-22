'use client'
import { useState, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react'
import { readFilters, writeFilters } from '@/lib/urlFilters'

const subscribe = () => () => {}
const getSearch = () => window.location.search
const getServerSearch = () => ''

/**
 * Filtervalg som ligger i adressen, slik at en filtrert visning kan deles og
 * overlever en oppfrisking. `defaults` må være et fast objekt (utenfor
 * komponenten); verdier lik standarden utelates fra adressen.
 */
export function useUrlFilters(defaults) {
  const search = useSyncExternalStore(subscribe, getSearch, getServerSearch)
  const [changed, setChanged] = useState({})
  const filters = useMemo(
    () => ({ ...readFilters(search, defaults), ...changed }),
    [search, defaults, changed]
  )

  useEffect(() => {
    // Litt forsinket: nettlesere begrenser hvor ofte adressen kan endres, og
    // søkefeltet endrer den for hvert tastetrykk.
    const timer = setTimeout(() => {
      const next = writeFilters(window.location.search, filters, defaults)
      if (next !== window.location.search) {
        window.history.replaceState(null, '', window.location.pathname + next)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [filters, defaults])

  const update = useCallback(patch => setChanged(c => ({ ...c, ...patch })), [])
  return [filters, update]
}
