"""Strict JSON on the standard library: UTF-8 bytes out, only valid JSON in."""

import json
from json import JSONDecodeError
from typing import Any

__all__ = ["JSONDecodeError", "dumps", "loads"]


def _reject_constant(name: str) -> None:
    raise JSONDecodeError(f"{name} is not valid JSON", name, 0)


def dumps(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")


def loads(data: str | bytes) -> Any:
    try:
        return json.loads(data, parse_constant=_reject_constant)
    except JSONDecodeError:
        raise
    except (RecursionError, ValueError) as exc:
        # Too deeply nested, an over-long integer, or bytes that are not UTF-8.
        raise JSONDecodeError(f"unreadable JSON: {exc}", "", 0) from exc
