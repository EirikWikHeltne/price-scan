// Samtykke til statistikk (Google Analytics). Valget gjelder i tolv måneder,
// deretter spør vi på nytt.
export const CONSENT_KEY = 'karo-samtykke-statistikk'
export const CONSENT_DAYS = 365

const MAX_AGE_MS = CONSENT_DAYS * 24 * 60 * 60 * 1000

// Lagret verdi -> 'ja', 'nei' eller null (ikke valgt, utløpt eller uleselig).
export function parseConsent(raw, now = Date.now()) {
  try {
    const { valg, tid } = JSON.parse(raw)
    if (valg !== 'ja' && valg !== 'nei') return null
    return now - tid < MAX_AGE_MS ? valg : null
  } catch {
    return null
  }
}

export function serializeConsent(valg, now = Date.now()) {
  return JSON.stringify({ valg, tid: now })
}

// Navnene på informasjonskapslene Google Analytics har satt (_ga, _ga_<id>).
export function analyticsCookieNames(cookie) {
  return cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_ga(_|$)/.test(n))
}

// Domenene en kapsel kan være satt på: a.b.no -> ['a.b.no', 'b.no'].
export function cookieDomains(hostname) {
  const parts = hostname.split('.')
  return parts.slice(0, -1).map((_, i) => parts.slice(i).join('.'))
}
