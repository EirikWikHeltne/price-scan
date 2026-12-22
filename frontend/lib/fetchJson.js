'use client'

// Enkel klient-side cache for API-kall. Prisdataene oppdateres én gang i døgnet,
// så det er ingen grunn til å hente hele pristabellen på nytt hver gang man
// bytter fane. Samtidige kall til samme URL deler ett nettverkskall.
const TTL_MS = 5 * 60 * 1000
const cache = new Map() // url -> { promise, time }

const VERSION_URL = '/api/siste-oppdatering'

async function request(url) {
  const res = await fetch(url)
  const json = await res.json().catch(() => null)
  return { res, json }
}

// Legger tidspunktet for siste skanning til i adressen. CDN-et svarer straks
// med det det har lagret, også når det er fra i går; med versjonen i adressen
// får ferske priser sin egen plass i cachen, og ingen ser gårsdagens priser
// etter at nye er på plass. Er versjonen ukjent, brukes adressen som den er.
async function versioned(url) {
  if (url.startsWith(VERSION_URL)) return url
  const versjon = await fetchJson(VERSION_URL).then(json => json?.versjon, () => null)
  if (!versjon) return url
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(versjon)}`
}

export function fetchJson(url) {
  const hit = cache.get(url)
  if (hit && Date.now() - hit.time < TTL_MS) return hit.promise

  const entry = { promise: null, time: Date.now() }
  // Feil caches ikke: neste forsøk skal gå mot serveren igjen.
  const forget = () => { if (cache.get(url) === entry) cache.delete(url) }

  entry.promise = versioned(url).then(request).then(({ res, json }) => {
    if (res.ok) return json
    forget()
    // Feil med kode er noe siden kan forklare brukeren, så de returneres.
    if (json?.code) return json
    const err = new Error(`Server error: ${res.status}`)
    err.status = res.status
    throw err
  })
  entry.promise.catch(forget)
  cache.set(url, entry)
  return entry.promise
}
