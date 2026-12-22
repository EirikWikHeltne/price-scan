-- Migration: fix the Kategoritrend page timing out, and load the price table
-- in one query. Run it once in the Supabase SQL editor; it is safe to run
-- again. No existing data is changed.
--
-- kategori_historikk() averaged every raw price in the period on each call.
-- Since the product list grew to over 4000 products, 90 days is more than a
-- million rows and Postgres cancels the query (error 57014). The daily sums
-- are now stored in a small table that the nightly job rebuilds, so a call
-- reads a few thousand rows however long the history gets.

-- 1. Daily sums per group and retailer.
--    Sums and counts, not averages, so nivå 2 rows add up to nivå 1 and
--    category figures. butikk = 'alle' holds the number of distinct products
--    with a price at any retailer that day.
create table if not exists public.kategori_dagssum (
  dato     date    not null,
  kategori text    not null,
  niva1    text    not null default '',  -- '' = the product has no such level
  niva2    text    not null default '',
  butikk   text    not null,
  sum_pris numeric not null default 0,
  antall   integer not null,
  primary key (dato, kategori, niva1, niva2, butikk)
);

alter table public.kategori_dagssum enable row level security;
drop policy if exists "Public read kategori_dagssum" on public.kategori_dagssum;
create policy "Public read kategori_dagssum" on public.kategori_dagssum for select using (true);
grant select on public.kategori_dagssum to anon, authenticated, service_role;
grant insert, delete on public.kategori_dagssum to service_role;

-- 2. Rebuild the sums for a range of days (both ends included). Uses the
--    category tree and `aktiv` as they are now, so rebuilding all days after
--    the product list changes keeps the history consistent.
create or replace function public.oppdater_kategori_dagssum(fra date, til date)
returns integer
language plpgsql
set search_path = public
as $$
declare
  rader integer;
begin
  -- Two overlapping rebuilds would both insert the same keys.
  perform pg_advisory_xact_lock(hashtext('kategori_dagssum'));
  delete from kategori_dagssum where dato between fra and til;

  insert into kategori_dagssum (dato, kategori, niva1, niva2, butikk, sum_pris, antall)
  with daglig as (
    -- One price per product, retailer and day: the latest that was found.
    select distinct on (pr.produkt_id, pr.butikk, pr.scraped_at::date)
      pr.produkt_id, pr.butikk, pr.scraped_at::date as dato, pr.pris,
      p.kategori, coalesce(p.niva1, '') as niva1, coalesce(p.niva2, '') as niva2
    from priser pr
    join produkter p on p.id = pr.produkt_id
    where p.aktiv
      and pr.pris is not null
      and pr.scraped_at >= fra::timestamptz
      and pr.scraped_at < (til + 1)::timestamptz
    order by pr.produkt_id, pr.butikk, pr.scraped_at::date, pr.scraped_at desc
  )
  select dato, kategori, niva1, niva2, butikk, sum(pris), count(*)
  from daglig
  group by dato, kategori, niva1, niva2, butikk
  union all
  select dato, kategori, niva1, niva2, 'alle', 0, count(distinct produkt_id)
  from daglig
  group by dato, kategori, niva1, niva2;

  get diagnostics rader = row_count;
  return rader;
end
$$;

revoke execute on function public.oppdater_kategori_dagssum(date, date) from public, anon, authenticated;
grant execute on function public.oppdater_kategori_dagssum(date, date) to service_role;

-- 3. Same arguments and same answer as before, read from the daily sums.
--   [{ dato, kategori, antall, snitt, <butikk>: snitt, ... }, ...]
-- The groups are the top-level categories; with `under_kategori` they are
-- that category's nivå 1 groups, and with `under_niva1` as well, the nivå 2
-- groups below it. The group name is always returned as `kategori`.
-- `snitt` is the mean of the retailer means, so a retailer with more product
-- coverage does not dominate. `antall` is the number of products with a price.
create or replace function public.kategori_historikk(
  dager integer default 90,
  under_kategori text default null,
  under_niva1 text default null
)
returns json
language sql
stable
set search_path = public
as $$
  with gruppert as (
    select dato, butikk, sum_pris, antall,
           case when under_kategori is null then kategori
                when under_niva1 is null then niva1
                else niva2 end as gruppe
    from kategori_dagssum
    where (dager <= 0 or dato >= current_date - dager)
      and (under_kategori is null or kategori = under_kategori)
      and (under_niva1 is null or niva1 = under_niva1)
  ),
  per_butikk as (
    select dato, gruppe, butikk, sum(sum_pris) / sum(antall) as snitt, sum(antall) as antall
    from gruppert
    where gruppe <> ''
    group by dato, gruppe, butikk
  ),
  per_dag as (
    select dato, gruppe,
      jsonb_build_object(
        'dato', dato,
        'kategori', gruppe,
        'antall', max(antall) filter (where butikk = 'alle'),
        'snitt', round(avg(snitt) filter (where butikk <> 'alle'), 2)
      ) || jsonb_object_agg(butikk, round(snitt, 2)) filter (where butikk <> 'alle') as rad
    from per_butikk
    group by dato, gruppe
  )
  select coalesce(json_agg(rad order by dato, gruppe), '[]'::json)
  from per_dag
$$;

grant execute on function public.kategori_historikk(integer, text, text) to anon, authenticated, service_role;

-- 4. The whole price table as one JSON value. Reading the view page by page
--    computed it once per page (five times for 4400 products).
create or replace function public.prisliste()
returns json
language sql
stable
set search_path = public
as $$
  select coalesce(json_agg(p order by p.kategori, p.merke, p.id), '[]'::json)
  from prissammenligning p
$$;

grant execute on function public.prisliste() to anon, authenticated, service_role;

-- 5. Fill the table for the history that already exists.
select public.oppdater_kategori_dagssum(min(scraped_at)::date, max(scraped_at)::date)
from public.priser
having count(*) > 0;

notify pgrst, 'reload schema';
