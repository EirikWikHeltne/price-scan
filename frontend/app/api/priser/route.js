import { getSupabase } from '@/lib/supabaseServer'
import { missingConfig, databaseError } from '@/lib/apiError'
import { cacheHeaders } from '@/lib/cacheHeaders'
import { toSearchTerm } from '@/lib/search'
import { fetchAllRows } from '@/lib/fetchAllRows'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  let supabase
  try {
    supabase = getSupabase()
  } catch {
    return missingConfig()
  }

  const { searchParams } = new URL(request.url)
  const kategori = searchParams.get('kategori')
  const search = searchParams.get('search')

  const safe = toSearchTerm(search)

  const startedAt = performance.now()

  // Hele listen i én spørring. PGRST202: databasen har ikke funksjonen ennå
  // (supabase_migration_category_rollup.sql), så les visningen side for side.
  if (!safe && (!kategori || kategori === 'alle')) {
    const { data, error } = await supabase.rpc('prisliste')
    if (!error) return Response.json(data ?? [], { headers: cacheHeaders(startedAt) })
    if (error.code !== 'PGRST202') return databaseError(error)
  }

  const { data, error } = await fetchAllRows(() => {
    let query = supabase
      .from('prissammenligning')
      .select('*', { count: 'exact' })
      .order('kategori')
      .order('merke')
      .order('id')

    if (kategori && kategori !== 'alle') {
      query = query.eq('kategori', kategori)
    }
    if (safe) {
      query = query.or(`produkt.ilike.%${safe}%,merke.ilike.%${safe}%,varenummer.ilike.%${safe}%`)
    }
    return query
  })

  if (error) {
    return databaseError(error)
  }
  return Response.json(data, { headers: cacheHeaders(startedAt) })
}
