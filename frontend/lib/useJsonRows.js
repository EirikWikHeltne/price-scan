'use client'
import { useState, useEffect, useCallback } from 'react'
import { fetchJson } from '@/lib/fetchJson'

const EMPTY = []
const FAILED = 'Kunne ikke hente dataene. Prøv igjen om litt.'

/**
 * Henter en liste fra API-et. `url` er null så lenge siden ikke vet hva den
 * skal hente. Svaret hører til adressen det ble hentet for, så et tregt svar
 * for et tidligere valg vises aldri for det som er valgt nå.
 *
 * `code` er feilkoden fra API-et, når det har en (TABLE_NOT_FOUND, TIMEOUT).
 */
export function useJsonRows(url) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, rows: EMPTY, error: null, code: null })
  const key = url ? `${attempt} ${url}` : null

  useEffect(() => {
    if (!url) return
    let cancelled = false
    const done = r => { if (!cancelled) setResult({ key, rows: EMPTY, error: null, code: null, ...r }) }
    fetchJson(url).then(
      json => done(Array.isArray(json) ? { rows: json } : { error: json?.error || FAILED, code: json?.code ?? null }),
      e => { console.error(e); done({ error: FAILED }) }
    )
    return () => { cancelled = true }
  }, [url, key])

  const retry = useCallback(() => setAttempt(n => n + 1), [])
  const current = key !== null && result.key === key
  return {
    rows: current ? result.rows : EMPTY,
    error: current ? result.error : null,
    code: current ? result.code : null,
    loading: !current,
    retry,
  }
}
