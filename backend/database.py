import os
from dotenv import load_dotenv
import psycopg
from fastapi import HTTPException

load_dotenv()


def get_connection():
    db_url = os.getenv("SUPABASE_DB_URL")
    if not db_url:
        raise HTTPException(503, "Missing server setting: SUPABASE_DB_URL")
    return psycopg.connect(db_url)