"""With FINSCRAPE_AI_ENABLED off (the default) nothing may reach a model provider."""

import argparse
import asyncio
import io
import urllib.error

import pytest

from finscrape.analysis import ai_client
from finscrape.models import ScrapedArticle
from finscrape.pipeline import FinScrapePipeline
from finscrape.settings import AI_OFF_MESSAGE, ai_enabled
from scripts import eval_model, llm
from scripts.reanalyse import _NoDedup
from server import ai as server_ai
from server.routes import ai as route
from server.settings import Settings, get_settings


@pytest.fixture(params=[None, "", "false", "0"])
def ai_off(request, monkeypatch):
    """Every way of being off, with a fully configured backend and a tripwire on the wire."""
    if request.param is None:
        monkeypatch.delenv("FINSCRAPE_AI_ENABLED")
    else:
        monkeypatch.setenv("FINSCRAPE_AI_ENABLED", request.param)
    monkeypatch.setenv("OPENAI_BASE_URL", "https://llm.example/v1")
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    monkeypatch.setenv("OPENROUTER_API_KEY", "k")
    monkeypatch.setenv("FINSCRAPE_MODEL", "m")

    def tripwire(*args, **kwargs):
        raise AssertionError("a model was called while AI is off")

    monkeypatch.setattr(ai_client.requests, "post", tripwire)
    monkeypatch.setattr(server_ai.requests, "post", tripwire)
    get_settings.cache_clear()
    ai_client.clear_cache()
    yield
    get_settings.cache_clear()


def test_call_ai_makes_no_request_and_says_why(ai_off, caplog):
    assert not ai_enabled()
    assert ai_client.call_ai("p", "s") is None
    assert AI_OFF_MESSAGE in caplog.text


def test_ingest_still_writes_events_from_keywords(ai_off, monkeypatch):
    monkeypatch.setenv("FINSCRAPE_HEURISTIC_FALLBACK", "true")
    article = ScrapedArticle(
        url="https://example.com/a",
        title="Oil prices surge as Iran closes the Strait of Hormuz to tankers",
        text="Crude jumped after Iran closed the strait. ExxonMobil shares rose.",
        source="world/test:wire",
        published_at=None,
        age_hours=1.0,
        raw_tickers=["XOM"],
    )
    event = FinScrapePipeline(_NoDedup())._analyze_article("world", article)
    assert event is not None
    assert event.to_dict()["key_metrics"]["prompt_variant"] == "heuristic"


def test_the_dashboard_is_told_and_no_backup_job_starts(ai_off, monkeypatch):
    async def none(pool, eid):
        return None

    async def event(pool, eid):
        return {"id": eid, "subject": "s", "verdict": "OBSERVE", "tickers": []}

    def dispatched(event_id):
        raise AssertionError("a backup job was dispatched while AI is off")

    monkeypatch.setattr(route.db, "pool", lambda: None)
    monkeypatch.setattr(route.queries, "get_ai_cache_for_event", none)
    monkeypatch.setattr(route.queries, "get_event_by_id", event)
    monkeypatch.setattr(route, "_dispatch_job", dispatched)
    body = asyncio.run(route.analyze(id=7))
    assert body["disabled"] is True
    assert body["message"] == AI_OFF_MESSAGE
    assert "pending" not in body


def test_a_stored_explanation_is_still_served(ai_off, monkeypatch):
    async def cached(pool, eid):
        return {"summary": "written earlier"}

    monkeypatch.setattr(route.db, "pool", lambda: None)
    monkeypatch.setattr(route.queries, "get_ai_cache_for_event", cached)
    assert asyncio.run(route.analyze(id=7)) == {"summary": "written earlier"}


def test_health_reports_no_model_and_a_live_eval_refuses(ai_off):
    assert not Settings().has_llm
    with pytest.raises(SystemExit, match="turned off"):
        eval_model.run_live([], "some-model", "v1")


def test_on_restores_the_backend(monkeypatch):
    monkeypatch.setenv("FINSCRAPE_AI_ENABLED", "true")
    monkeypatch.setenv("OPENAI_BASE_URL", "https://llm.example/v1")
    assert ai_enabled()
    assert Settings().has_llm


def _args(**given):
    return argparse.Namespace(
        **{"ai": None, "model": None, "url": None, "key": None, "fallback": None, **given}
    )


def test_the_llm_command_flips_the_switch_and_leaves_the_rest():
    assert llm.settings(_args(ai="on")) == {"FINSCRAPE_AI_ENABLED": "true"}
    assert llm.settings(_args(ai="off")) == {"FINSCRAPE_AI_ENABLED": "false"}
    assert llm.settings(_args(model="m")) == {"FINSCRAPE_MODEL": "m"}


def test_a_refused_render_key_prints_the_steps_without_the_secret(monkeypatch, capsys):
    def refuse(values, token):
        raise urllib.error.HTTPError("https://api.render.com", 401, "no", {}, io.BytesIO())

    monkeypatch.setattr(llm, "github", lambda values: None)
    monkeypatch.setattr(llm, "render_token", lambda: "t")
    monkeypatch.setattr(llm, "render", refuse)
    monkeypatch.setattr("sys.argv", ["llm.py", "--ai", "on", "--key", "sk-secret"])
    llm.main()
    out = capsys.readouterr().out
    assert "HTTP 401" in out
    assert "FINSCRAPE_AI_ENABLED=true" in out
    assert "sk-secret" not in out
