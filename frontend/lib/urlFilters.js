// Leser filtrene i `defaults` fra en adresse. Ukjente parametre ignoreres.
export function readFilters(search, defaults) {
  const params = new URLSearchParams(search)
  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [key, params.get(key) || fallback])
  )
}

// Adressens parametre med filtrene satt. Standardverdier utelates, og
// parametre som ikke er filtre beholdes.
export function writeFilters(search, filters, defaults) {
  const params = new URLSearchParams(search)
  for (const [key, fallback] of Object.entries(defaults)) {
    if (filters[key] && filters[key] !== fallback) params.set(key, filters[key])
    else params.delete(key)
  }
  const out = params.toString()
  return out ? `?${out}` : ''
}
