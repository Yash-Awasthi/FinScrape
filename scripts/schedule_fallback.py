"""Start any timed workflow the Cloudflare cron Worker failed to start.

The Worker owns the clock; this runs from a GitHub schedule every three hours, so an expired
Worker token cannot stop ingest, backups and summaries unnoticed. It exits 1 whenever it had
to step in, because GitHub emails the owner on a failed run.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request
from datetime import UTC, datetime

# Hours between Worker runs plus slack for a slow start.
MAX_AGE_HOURS = {
    "ingest.yml": 26,
    "telegram-summary.yml": 26,
    "backup.yml": 26,
    "score-week.yml": 7 * 24 + 2,
}


def overdue(last_runs: dict[str, datetime | None], now: datetime) -> list[str]:
    """Workflows whose newest run is older than its limit, or that never ran."""
    return [
        name
        for name, limit in MAX_AGE_HOURS.items()
        if (last := last_runs.get(name)) is None
        or (now - last).total_seconds() > limit * 3600
    ]


def _api(path: str, body: dict | None = None) -> dict:
    request = urllib.request.Request(
        f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/actions/workflows/{path}",
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "Authorization": f"Bearer {os.environ['GH_TOKEN']}",
            "Accept": "application/vnd.github+json",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read() or b"{}")


def last_run(workflow: str) -> datetime | None:
    runs = _api(f"{workflow}/runs?per_page=1")["workflow_runs"]
    return datetime.fromisoformat(runs[0]["created_at"]) if runs else None


def main() -> int:
    late = overdue({name: last_run(name) for name in MAX_AGE_HOURS}, datetime.now(UTC))
    for name in late:
        try:
            _api(f"{name}/dispatches", {"ref": "master"})
        except OSError as exc:  # one refused dispatch must not hold back the others
            print(f"::error::{name} is overdue and could not be started: {exc}")
        else:
            print(f"::error::{name} was overdue; started it here")
    if late:
        print("Check the winfin-ingest-cron Worker and its GH_TOKEN (docs/RUNBOOK.md).")
    else:
        print("every timed workflow is on schedule")
    return 1 if late else 0


if __name__ == "__main__":
    sys.exit(main())
