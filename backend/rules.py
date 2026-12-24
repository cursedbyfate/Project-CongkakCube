import json
import re
from typing import Any
from fastapi import HTTPException

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
MAX_BOARD_STATE_CHARS = 16_000


def clean_text(value: str, label: str, min_len: int, max_len: int) -> str:
    cleaned = value.strip()
    if not (min_len <= len(cleaned) <= max_len):
        raise HTTPException(
            422,
            f"{label} must be between {min_len} and {max_len} characters",
        )
    return cleaned


def clean_note(value: str, max_len: int = 240) -> str:
    cleaned = value.strip()
    if len(cleaned) > max_len:
        raise HTTPException(422, f"Note must be at most {max_len} characters")
    return cleaned


def validate_color(value: str, label: str) -> str:
    cleaned = value.strip().upper()
    if not HEX_COLOR_RE.match(cleaned):
        raise HTTPException(422, f"{label} must be a hex color like #22C55E")
    return cleaned


def dump_board_state(state: dict[str, Any] | None) -> str | None:
    if state is None:
        return None
    encoded = json.dumps(state)
    if len(encoded) > MAX_BOARD_STATE_CHARS:
        raise HTTPException(422, "Saved board state is too large")
    return encoded


def parse_board_state(raw: str | None) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        return json.loads(raw)
    except ValueError:
        return None


def serialize_preset(row: dict[str, Any]) -> dict[str, Any]:
    return {
        **row,
        "match_count": int(row.get("match_count", 0)),
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }


def serialize_match(row: dict[str, Any]) -> dict[str, Any]:
    return {
        **row,
        "board_state": parse_board_state(row.get("board_state")),
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }