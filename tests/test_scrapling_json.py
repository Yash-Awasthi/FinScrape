"""The vendored scraper's JSON helper keeps the strictness its callers rely on."""

import pytest
from lxml.html import fromstring

from finscrape.engine.scrapling.core._json import JSONDecodeError, dumps, loads
from finscrape.engine.scrapling.core.custom_types import AttributesHandler, TextHandler
from finscrape.engine.scrapling.core.storage import SQLiteStorageSystem


def test_dumps_is_compact_utf8_bytes():
    assert dumps({"a": [1, "é"], "b": None}) == '{"a":[1,"é"],"b":null}'.encode()


@pytest.mark.parametrize(
    "bad",
    ["", "{", "NaN", '{"a": Infinity}', "[1,]", b"\xff\xfe\xfa", "9" * 5000, "[" * 200_000],
    ids=["empty", "open", "nan", "infinity", "trailing-comma", "not-utf8", "huge-int", "deep"],
)
def test_loads_reports_every_bad_document_as_a_decode_error(bad):
    with pytest.raises(JSONDecodeError):
        loads(bad)


def test_text_and_attributes_round_trip():
    assert TextHandler('{"price": 1.5}').json() == {"price": 1.5}
    attributes = AttributesHandler({"class": "tick", "title": "Zürich"})
    assert loads(attributes.json_string) == {"class": "tick", "title": "Zürich"}


def test_storage_round_trip_and_rows_written_as_text(tmp_path):
    store = SQLiteStorageSystem(str(tmp_path / "elements.db"), "https://example.com")
    element = fromstring('<div><p class="lead">Größe</p></div>')[0]
    store.save(element, "lead")
    saved = store.retrieve("lead")
    assert saved is not None
    assert saved["tag"] == "p"
    assert saved["text"] == "Größe"

    store.cursor.execute("UPDATE storage SET element_data = ?", ('{"tag":"p"}',))
    assert store.retrieve("lead") == {"tag": "p"}
    assert store.retrieve("missing") is None
