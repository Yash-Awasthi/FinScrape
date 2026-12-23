"""Renamed or merged companies must not map to symbols that stopped trading."""

import json
from pathlib import Path

from finscrape.analysis.ticker_map import TICKER_SECTOR, resolve_company_tickers

# Block trades as XYZ since January 2025; Coterra (CTRA) no longer trades.
RETIRED = {"SQ", "CTRA"}
INDEX = Path(__file__).resolve().parents[1] / "finscrape/extract/data/entity_index.json"


def test_block_resolves_to_its_current_symbol():
    assert "XYZ" in resolve_company_tickers("Block Inc raises its profit outlook")
    assert TICKER_SECTOR["XYZ"] == "financials"


def test_no_retired_symbol_is_reachable():
    assert not RETIRED & set(TICKER_SECTOR)
    named = json.loads(INDEX.read_text("utf-8"))
    assert not [s for s in RETIRED if f'"{s}"' in json.dumps(named)]
