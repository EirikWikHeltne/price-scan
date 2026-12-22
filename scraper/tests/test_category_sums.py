from datetime import date
from types import SimpleNamespace

from scripts import update_category_sums as ucs


class FakeClient:
    """Answers the two date lookups and records the rebuild calls."""

    def __init__(self, first, last, error=None):
        self.first, self.last, self.error, self.calls = first, last, error, []

    def table(self, _):
        return self

    def select(self, _):
        return self

    def order(self, _, desc):
        self.answer = self.last if desc else self.first
        return self

    def limit(self, _):
        return self

    def execute(self):
        return SimpleNamespace(data=[{"scraped_at": self.answer}] if self.answer else [])

    def rpc(self, name, args):
        self.calls.append(args)

        def execute():
            if self.error:
                raise RuntimeError(self.error)
            return SimpleNamespace(data=1)
        return SimpleNamespace(execute=execute)


def test_windows_cover_every_day_once_newest_first():
    got = list(ucs.windows(date(2026, 12, 1), date(2026, 12, 16), 7))
    assert got == [
        (date(2026, 12, 10), date(2026, 12, 16)),
        (date(2026, 12, 3), date(2026, 12, 9)),
        (date(2026, 12, 1), date(2026, 12, 2)),
    ]


def test_rebuilds_from_first_to_last_scrape(monkeypatch):
    client = FakeClient("2026-12-20T09:00:00+00:00", "2026-12-22T09:00:00+00:00")
    monkeypatch.setattr(ucs, "get_client", lambda: client)
    assert ucs.main() == 0
    assert client.calls == [{"fra": "2026-12-20", "til": "2026-12-22"}]


def test_missing_function_warns_but_does_not_fail(monkeypatch, capsys):
    client = FakeClient("2026-12-01T09:00:00+00:00", "2026-12-22T09:00:00+00:00", "PGRST202")
    monkeypatch.setattr(ucs, "get_client", lambda: client)
    assert ucs.main() == 0
    assert len(client.calls) == 1
    assert "::warning::" in capsys.readouterr().out


def test_failed_window_fails_the_job_but_not_the_rest(monkeypatch):
    client = FakeClient("2026-12-01T09:00:00+00:00", "2026-12-22T09:00:00+00:00", "timeout")
    monkeypatch.setattr(ucs, "get_client", lambda: client)
    assert ucs.main() == 1
    assert len(client.calls) == 4


def test_no_prices_is_not_an_error(monkeypatch):
    monkeypatch.setattr(ucs, "get_client", lambda: FakeClient(None, None))
    assert ucs.main() == 0
