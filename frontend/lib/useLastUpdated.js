'use client'
import { useState, useEffect } from 'react'
import { fetchJson } from '@/lib/fetchJson'

/**
 * Dato for siste prisoppdatering. Hvis /api/siste-oppdatering ikke gir noen
 * dato, utledes den fra nyeste `sist_oppdatert` i `rows` (når tilgjengelig).
 */
export function useLastUpdated(rows) {
  const [dato, setDato] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetchJson('/api/siste-oppdatering')
      .then(json => { if (!cancelled && typeof json?.dato === 'string') setDato(json.dato.slice(0, 10)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const latest = dato ?? rows?.reduce((max, r) => (r.sist_oppdatert > max ? r.sist_oppdatert : max), '').slice(0, 10)
  if (!latest) return null
  // Midt på dagen for å unngå at tidssone-forskyvning flytter datoen
  const parsed = new Date(latest + 'T12:00:00')
  return isNaN(parsed) ? null : parsed
}
