// Felles feilsvar for API-rutene. Feil skal aldri caches i CDN-et: da ville
// ett uhell i databasen blitt servert til alle i flere minutter.
const NO_STORE = { 'Cache-Control': 'no-store' }

export function jsonError(message, status, code) {
  return Response.json(code ? { error: message, code } : { error: message }, { status, headers: NO_STORE })
}

export const missingConfig = () => jsonError('Serveren mangler databaseoppsett', 500)

export function databaseError(error) {
  console.error('Supabase error:', error)
  // 57014: Postgres avbrøt spørringen fordi den tok for lang tid.
  if (error?.code === '57014') {
    return jsonError('Perioden er for stor til å regnes ut nå. Velg en kortere periode.', 504, 'TIMEOUT')
  }
  return jsonError('Kunne ikke hente data fra databasen', 500)
}
