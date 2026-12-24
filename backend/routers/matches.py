from typing import Any, Literal
from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field
from psycopg.rows import dict_row

from database import get_connection
from rules import clean_note, clean_text, dump_board_state, serialize_match

router = APIRouter(prefix="/api/matches", tags=["matches"])

WinnerStatus = Literal["in_progress", "p1", "p2", "draw"]

MATCH_SELECT = """
    select
        m.*,
        p.name as preset_name,
        p.pit_count,
        p.p1_color,
        p.p2_color,
        p.board_color,
        p.bot_level
    from public.congkak_matches m
    join public.congkak_presets p on p.id = m.preset_id
"""


class MatchCreate(BaseModel):
    preset_id: int = Field(gt=0)
    mode: Literal["bot", "pvp"] = "bot"
    p1_name: str = Field(default="Player 1", min_length=1, max_length=40)
    p2_name: str = Field(default="Bot Cube", min_length=1, max_length=40)
    p1_score: int = Field(default=0, ge=0)
    p2_score: int = Field(default=0, ge=0)
    winner: WinnerStatus = "in_progress"
    board_state: dict[str, Any] | None = None
    moves_count: int = Field(default=0, ge=0)
    note: str = Field(default="", max_length=240)


class MatchUpdate(BaseModel):
    p1_name: str = Field(default="Player 1", min_length=1, max_length=40)
    p2_name: str = Field(default="Bot Cube", min_length=1, max_length=40)
    p1_score: int = Field(default=0, ge=0)
    p2_score: int = Field(default=0, ge=0)
    winner: WinnerStatus = "in_progress"
    board_state: dict[str, Any] | None = None
    moves_count: int = Field(default=0, ge=0)
    note: str = Field(default="", max_length=240)


@router.get("")
def list_matches(
    preset_id: int | None = Query(default=None, gt=0),
    winner: WinnerStatus | None = None,
):
    conditions = []
    params = []

    if preset_id is not None:
        conditions.append("m.preset_id = %s")
        params.append(preset_id)
    if winner is not None:
        conditions.append("m.winner = %s")
        params.append(winner)

    where_sql = f"where {' and '.join(conditions)}" if conditions else ""

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            f"{MATCH_SELECT} {where_sql} order by m.updated_at desc, m.id desc",
            tuple(params),
        )
        return [serialize_match(row) for row in cur.fetchall()]


@router.get("/{match_id}")
def get_match(match_id: int):
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"{MATCH_SELECT} where m.id = %s", (match_id,))
        row = cur.fetchone()
        if row is None:
            raise HTTPException(404, "Match not found")
        return serialize_match(row)


@router.post("", status_code=201)
def create_match(payload: MatchCreate):
    p1_name = clean_text(payload.p1_name, "Player 1 name", 1, 40)
    p2_name = clean_text(payload.p2_name, "Player 2 name", 1, 40)
    note = clean_note(payload.note)
    board_json = dump_board_state(payload.board_state)

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            select
                name as preset_name,
                pit_count,
                p1_color,
                p2_color,
                board_color,
                bot_level
            from public.congkak_presets
            where id = %s
            """,
            (payload.preset_id,),
        )
        preset = cur.fetchone()
        if preset is None:
            raise HTTPException(404, "Brick tray preset not found")

        cur.execute(
            """
            insert into public.congkak_matches
                (preset_id, mode, p1_name, p2_name, p1_score, p2_score,
                 winner, board_state, moves_count, note)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            returning *
            """,
            (
                payload.preset_id,
                payload.mode,
                p1_name,
                p2_name,
                payload.p1_score,
                payload.p2_score,
                payload.winner,
                board_json,
                payload.moves_count,
                note,
            ),
        )
        row = cur.fetchone()
        return serialize_match({**row, **preset})


@router.put("/{match_id}")
def update_match(match_id: int, payload: MatchUpdate):
    p1_name = clean_text(payload.p1_name, "Player 1 name", 1, 40)
    p2_name = clean_text(payload.p2_name, "Player 2 name", 1, 40)
    note = clean_note(payload.note)
    board_json = dump_board_state(payload.board_state)

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            update public.congkak_matches
            set p1_name = %s,
                p2_name = %s,
                p1_score = %s,
                p2_score = %s,
                winner = %s,
                board_state = %s,
                moves_count = %s,
                note = %s,
                updated_at = now()
            where id = %s
            returning *
            """,
            (
                p1_name,
                p2_name,
                payload.p1_score,
                payload.p2_score,
                payload.winner,
                board_json,
                payload.moves_count,
                note,
                match_id,
            ),
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(404, "Match not found")

        cur.execute(
            """
            select
                name as preset_name,
                pit_count,
                p1_color,
                p2_color,
                board_color,
                bot_level
            from public.congkak_presets
            where id = %s
            """,
            (row["preset_id"],),
        )
        preset = cur.fetchone()
        return serialize_match({**row, **preset})


@router.delete("/{match_id}", status_code=204)
def delete_match(match_id: int):
    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            "delete from public.congkak_matches where id = %s",
            (match_id,),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Match not found")
    return Response(status_code=204)