"""The GitHub-side fallback for the cron Worker (scripts/schedule_fallback.py)."""

from datetime import UTC, datetime, timedelta
from pathlib import Path

from scripts import schedule_fallback as fallback

NOW = datetime(2026, 11, 3, 12, tzinfo=UTC)
WORKFLOWS = Path(__file__).resolve().parents[1] / ".github" / "workflows"


def _runs(**hours_ago):
    runs = {name: NOW - timedelta(hours=1) for name in fallback.MAX_AGE_HOURS}
    for name, hours in hours_ago.items():
        runs[name.replace("_", "-") + ".yml"] = NOW - timedelta(hours=hours)
    return runs


def test_nothing_is_overdue_while_the_worker_keeps_time():
    assert fallback.overdue(_runs(ingest=25, score_week=7 * 24), NOW) == []


def test_only_the_missed_workflow_is_overdue():
    assert fallback.overdue(_runs(ingest=27), NOW) == ["ingest.yml"]
    assert fallback.overdue(_runs(score_week=7 * 24 + 3), NOW) == ["score-week.yml"]


def test_a_workflow_that_never_ran_is_overdue():
    assert fallback.overdue({}, NOW) == list(fallback.MAX_AGE_HOURS)


def _fake_api(monkeypatch, created, refuse=()):
    sent = []

    def api(path, body=None):
        if body is None:
            return {"workflow_runs": [{"created_at": created}]}
        if path.split("/")[0] in refuse:
            raise OSError("HTTP Error 403")
        sent.append(path)
        return {}

    monkeypatch.setattr(fallback, "_api", api)
    return sent


def test_overdue_workflows_are_started_and_the_run_goes_red(monkeypatch):
    sent = _fake_api(monkeypatch, "2026-11-01T00:10:14Z", refuse=("ingest.yml",))
    assert fallback.main() == 1
    assert "backup.yml/dispatches" in sent, "one refusal held back the others"


def test_a_healthy_check_starts_nothing(monkeypatch):
    fresh = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    sent = _fake_api(monkeypatch, fresh)
    assert fallback.main() == 0
    assert sent == []


def test_every_watched_workflow_exists_and_can_be_dispatched():
    for name in fallback.MAX_AGE_HOURS:
        assert "workflow_dispatch" in (WORKFLOWS / name).read_text(encoding="utf-8")


def test_the_fallback_is_the_only_repository_schedule():
    scheduled = [
        p.name
        for p in WORKFLOWS.glob("*.yml")
        if "\n  schedule:" in p.read_text(encoding="utf-8")
    ]
    assert scheduled == ["schedule-fallback.yml"]
