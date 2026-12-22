create table public.produkter (
  id               bigint generated always as identity primary key,
  varenummer       text unique not null,
  ean              text,
  merke            text not null,
  produkt          text not null,
  kategori         text not null,  -- top level of the category tree
  niva1            text,
  niva2            text,
  niva3            text,
  produsent        text,
  segment          text,           -- 'Karo', 'Egne merker' or 'Andre'
  url_farmasiet    text,
  url_boots        text,
  url_vitusapotek  text,
  url_apotek1      text,
  url_oda          text,
  url_apotera      text,
  aktiv            boolean default true,
  opprettet        timestamptz default now()
);

create table public.priser (
  id          bigint generated always as identity primary key,
  produkt_id  bigint references produkter(id) on delete cascade,
  butikk      text not null check (butikk in ('farmasiet','boots','vitusapotek','apotek1','oda','apotera')),
  pris        numeric(8,2),
  pa_lager    boolean,
  scraped_at  timestamptz default now()
);

create index on priser (produkt_id);
create index on priser (butikk);
create index on priser (scraped_at desc);
create index on priser (produkt_id, scraped_at desc);
create index idx_priser_produkt_butikk_scraped on priser (produkt_id, butikk, scraped_at desc);
create index on produkter (kategori);
create index idx_produkter_kategoritre on produkter (kategori, niva1, niva2);
create index on produkter (merke);

-- Latest price per product and retailer: one index lookup each, so the cost
-- does not grow with the price history.
create view siste_priser as
select
  p.id as produkt_id, p.varenummer, p.merke, p.produkt, p.kategori,
  pr.butikk, pr.pris, pr.pa_lager, pr.scraped_at
from produkter p
cross join (values
  ('farmasiet'), ('boots'), ('vitusapotek'), ('apotek1'), ('oda'), ('apotera')
) as b(butikk)
cross join lateral (
  select x.butikk, x.pris, x.pa_lager, x.scraped_at
  from priser x
  where x.produkt_id = p.id and x.butikk = b.butikk
  order by x.scraped_at desc
  limit 1
) pr;

create view prissammenligning as
select
  p.id, p.varenummer, p.merke, p.produkt, p.kategori,
  max(case when pr.butikk = 'farmasiet'   then pr.pris end) as farmasiet,
  max(case when pr.butikk = 'boots'       then pr.pris end) as boots,
  max(case when pr.butikk = 'vitusapotek' then pr.pris end) as vitusapotek,
  max(case when pr.butikk = 'apotek1'     then pr.pris end) as apotek1,
  max(case when pr.butikk = 'oda'         then pr.pris end) as oda,
  max(case when pr.butikk = 'apotera'     then pr.pris end) as apotera,
  min(pr.pris) as laveste_pris,
  max(pr.pris) as hoyeste_pris,
  max(pr.scraped_at) as sist_oppdatert,
  p.niva1, p.niva2, p.niva3, p.segment
from produkter p
cross join (values
  ('farmasiet'), ('boots'), ('vitusapotek'), ('apotek1'), ('oda'), ('apotera')
) as b(butikk)
cross join lateral (
  select x.butikk, x.pris, x.scraped_at
  from priser x
  where x.produkt_id = p.id and x.butikk = b.butikk
  order by x.scraped_at desc
  limit 1
) pr
where p.aktiv = true
group by p.id, p.varenummer, p.merke, p.produkt, p.kategori,
         p.niva1, p.niva2, p.niva3, p.segment;

create view prishistorikk as
select
  p.id          as produkt_id,
  p.varenummer,
  p.merke,
  p.produkt,
  p.kategori,
  pr.butikk,
  pr.pris,
  pr.pa_lager,
  pr.scraped_at,
  pr.scraped_at::date as dato
from produkter p
join priser pr on pr.produkt_id = p.id
order by p.id, pr.butikk, pr.scraped_at desc;

alter table produkter enable row level security;
alter table priser     enable row level security;
create policy "Public read produkter" on produkter for select using (true);
create policy "Public read priser"    on priser    for select using (true);

grant select on public.prishistorikk to anon, authenticated;

-- Aggregates for the frontend, computed in the database so it never has to
-- download raw price rows. Each function returns the finished result as a
-- single JSON value, so it is one request and the PostgREST row cap does
-- not apply.
--
--    Both use one price per product, retailer and day (the latest scrape
--    that found a price), so a manual re-run on the same day does not count
--    twice. Rows without a price are ignored. `dager` <= 0 means all history.

-- Daily sums per group and retailer.
--    Sums and counts, not averages, so nivå 2 rows add up to nivå 1 and
--    category figures. butikk = 'alle' holds the number of distinct products
--    with a price at any retailer that day.
create table public.kategori_dagssum (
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
create policy "Public read kategori_dagssum" on public.kategori_dagssum for select using (true);
grant select on public.kategori_dagssum to anon, authenticated, service_role;
grant insert, delete on public.kategori_dagssum to service_role;

-- Rebuild the sums for a range of days (both ends included). Uses the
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

-- Average price per group, retailer and day, read from the daily sums:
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

-- The whole price table as one JSON value. Reading the view page by page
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

-- Average price per product, retailer and ISO week (keyed by its Monday):
--   [{ varenummer, produkt, merke, kategori, niva1, niva2, niva3,
--      uker: { "2026-11-16": { <butikk>: snitt, ... }, ... } }, ...]
-- `under_kategori` and `under_niva1` limit the answer to one branch of the
-- category tree, which keeps it small enough to send to the browser.
-- Only products that are still tracked (aktiv) are included.
create or replace function public.ukesnitt(
  dager integer default 84,
  under_kategori text default null,
  under_niva1 text default null
)
returns json
language sql
stable
set search_path = public
as $$
  with utvalg as (
    select p.id
    from produkter p
    where p.aktiv
      and (under_kategori is null or p.kategori = under_kategori)
      and (under_niva1 is null or p.niva1 = under_niva1)
  ),
  daglig as (
    select distinct on (pr.produkt_id, pr.butikk, pr.scraped_at::date)
      pr.produkt_id, pr.butikk, pr.scraped_at::date as dato, pr.pris
    from priser pr
    join utvalg u on u.id = pr.produkt_id
    where pr.pris is not null
      and pr.scraped_at >= case when dager <= 0 then '-infinity'::timestamptz
                                else (current_date - dager)::timestamptz end
    order by pr.produkt_id, pr.butikk, pr.scraped_at::date, pr.scraped_at desc
  ),
  ukentlig as (
    select produkt_id, date_trunc('week', dato)::date as mandag, butikk,
           round(avg(pris), 2) as snitt
    from daglig
    group by produkt_id, date_trunc('week', dato)::date, butikk
  ),
  per_uke as (
    select produkt_id, mandag, jsonb_object_agg(butikk, snitt) as priser
    from ukentlig
    group by produkt_id, mandag
  ),
  per_produkt as (
    select produkt_id, jsonb_object_agg(mandag::text, priser) as uker
    from per_uke
    group by produkt_id
  )
  select coalesce(
    json_agg(
      json_build_object(
        'varenummer', p.varenummer,
        'produkt', p.produkt,
        'merke', p.merke,
        'kategori', p.kategori,
        'niva1', p.niva1,
        'niva2', p.niva2,
        'niva3', p.niva3,
        'uker', pp.uker
      )
      order by p.produkt, p.id
    ),
    '[]'::json
  )
  from per_produkt pp
  join produkter p on p.id = pp.produkt_id
$$;

grant execute on function public.ukesnitt(integer, text, text) to anon, authenticated, service_role;
