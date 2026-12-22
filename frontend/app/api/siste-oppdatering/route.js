import { getSupabase } from '@/lib/supabaseServer'
import { databaseError, missingConfig } from '@/lib/apiError'

export const dynamic = 'force-dynamic'

// Dette svaret avgjør hvilken versjon av prisene nettleseren ber om (se
// lib/fetchJson.js), så det caches bare et øyeblikk.
const HEADERS = { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=60' }

export async function GET() {
  let supabase
  try {
    supabase = getSupabase()
  } catch {
    return missingConfig()
  }

  // Nyeste skanning leses rett fra priser-tabellen, der scraped_at er
  // indeksert. Visningen prishistorikk kan ikke bruke indeksen når den
  // sorteres på dato, og måtte sortere hele prishistorikken for ett svar.
  const { data, error } = await supabase
    .from('priser')
    .select('scraped_at')
    .order('scraped_at', { ascending: false })
    .limit(1)

  if (error) return databaseError(error)

  const sist = data?.[0]?.scraped_at ?? null
  return Response.json(
    // Minuttet holder: nattjobben lagrer prisene i noen få større bolker.
    { dato: sist?.slice(0, 10) ?? null, versjon: sist?.slice(0, 16) ?? null },
    { headers: HEADERS }
  )
}
