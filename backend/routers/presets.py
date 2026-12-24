from typing import Literal
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field
from psycopg.rows import dict_row

from database import get_connection
from rules import clean_text, serialize_preset, validate_color

router = APIRouter(prefix="/api/presets", tags=["presets"])


class PresetInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    pit_count: int = Field(default=7, ge=5, le=7)
    stones_per_pit: int = Field(default=7, ge=3, le=10)
    p1_color: str = "#22C55E"
    p2_color: str = "#3B82F6"
    board_color: str = "#D97706"
    bot_level: Literal["easy", "smart"] = "smart"


@router.get("")
def list_presets():
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            select p.*, count(m.id)::int as match_count
            from public.congkak_presets p
            left join public.congkak_matches m on m.preset_id = p.id
            group by p.id
            order by p.id asc
            """
        )
        return [serialize_preset(row) for row in cur.fetchall()]


@router.get("/{preset_id}")
def get_preset(preset_id: int):
    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            select p.*, count(m.id)::int as match_count
            from public.congkak_presets p
            left join public.congkak_matches m on m.preset_id = p.id
            where p.id = %s
            group by p.id
            """,
            (preset_id,),
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(404, "Brick tray preset not found")
        return serialize_preset(row)


@router.post("", status_code=201)
def create_preset(payload: PresetInput):
    name = clean_text(payload.name, "Preset name", 1, 80)
    p1_color = validate_color(payload.p1_color, "Player 1 color")
    p2_color = validate_color(payload.p2_color, "Player 2 color")
    board_color = validate_color(payload.board_color, "Board color")

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            insert into public.congkak_presets
                (name, pit_count, stones_per_pit, p1_color, p2_color, board_color, bot_level)
            values (%s, %s, %s, %s, %s, %s, %s)
            returning *
            """,
            (
                name,
                payload.pit_count,
                payload.stones_per_pit,
                p1_color,
                p2_color,
                board_color,
                payload.bot_level,
            ),
        )
        row = cur.fetchone()
        return serialize_preset(row)


@router.put("/{preset_id}")
def update_preset(preset_id: int, payload: PresetInput):
    name = clean_text(payload.name, "Preset name", 1, 80)
    p1_color = validate_color(payload.p1_color, "Player 1 color")
    p2_color = validate_color(payload.p2_color, "Player 2 color")
    board_color = validate_color(payload.board_color, "Board color")

    with get_connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            update public.congkak_presets
            set name = %s,
                pit_count = %s,
                stones_per_pit = %s,
                p1_color = %s,
                p2_color = %s,
                board_color = %s,
                bot_level = %s,
                updated_at = now()
            where id = %s
            returning *
            """,
            (
                name,
                payload.pit_count,
                payload.stones_per_pit,
                p1_color,
                p2_color,
                board_color,
                payload.bot_level,
                preset_id,
            ),
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(404, "Brick tray preset not found")

        cur.execute(
            "select count(*)::int as match_count from public.congkak_matches where preset_id = %s",
            (preset_id,),
        )
        row["match_count"] = cur.fetchone()["match_count"]
        return serialize_preset(row)


@router.delete("/{preset_id}", status_code=204)
def delete_preset(preset_id: int):
    with get_connection() as conn, conn.cursor() as cur:
        cur.execute(
            "delete from public.congkak_presets where id = %s",
            (preset_id,),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Brick tray preset not found")
    return Response(status_code=204)