"""Rebuild the daily category sums that the Kategoritrend page reads.

Run after the nightly scrape. All days are rebuilt, a week per request so
each stays well inside the database's statement timeout: the sums follow the
current category tree, and a product that is moved or deactivated must move in
the history as well.
"""
import os
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from db import get_client

WINDOW_DAYS = 7


def windows(first: date, last: date, days: int = WINDOW_DAYS):
    """Split first..last (both included) into (from, to) ranges, newest first."""
    end = last
    while end >= first:
        start = max(first, end - timedelta(days=days - 1))
        yield start, end
        end = start - timedelta(days=1)


def _scrape_date(client, newest: bool) -> date | None:
    rows = (
        client.table("priser").select("scraped_at")
        .order("scraped_at", desc=newest).limit(1).execute().data
    )
    return date.fromisoformat(rows[0]["scraped_at"][:10]) if rows else None


def main() -> int:
    client = get_client()
    first, last = _scrape_date(client, newest=False), _scrape_date(client, newest=True)
    if not first or not last:
        print("No prices yet, nothing to do")
        return 0

    failed = 0
    for start, end in windows(first, last):
        try:
            rows = client.rpc(
                "oppdater_kategori_dagssum", {"fra": str(start), "til": str(end)}
            ).execute().data
            print(f"  {start} to {end}: {rows} rows")
        except Exception as e:
            if "PGRST202" in str(e):
                print("::warning::kategori_dagssum is missing. Run "
                      "supabase_migration_category_rollup.sql in Supabase.")
                return 0
            failed += 1
            print(f"::error::Category sums for {start} to {end} failed: {e}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
