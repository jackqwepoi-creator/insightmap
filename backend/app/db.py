"""SQLite 连接与建表。使用标准库 sqlite3，避免引入额外依赖。"""
import sqlite3
from contextlib import contextmanager
from .config import DB_PATH, SCHEMA_PATH


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def db():
    conn = get_conn()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    sql = SCHEMA_PATH.read_text(encoding="utf-8")
    conn = get_conn()
    try:
        conn.executescript(sql)
        migrate_favorite(conn)
        migrate_relation_basis(conn)
        conn.commit()
    finally:
        conn.close()


def migrate_favorite(conn: sqlite3.Connection) -> None:
    """为旧版 favorite 表补上自增 id 列，不删除任何已有数据。"""
    try:
        conn.execute("SELECT id FROM favorite LIMIT 1")
        return  # 结构已正确，无需迁移
    except sqlite3.OperationalError:
        pass
    # SQLite 表重建流程：建新表 → 复制数据 → 删旧表 → 重命名
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS _favorite_new (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            key         TEXT NOT NULL UNIQUE,
            research_id TEXT NOT NULL,
            kind        TEXT NOT NULL,
            payload     TEXT NOT NULL,
            created_at  TEXT NOT NULL
        );
        INSERT INTO _favorite_new (key, research_id, kind, payload, created_at)
        SELECT key, research_id, kind, payload, created_at FROM favorite;
        DROP TABLE favorite;
        ALTER TABLE _favorite_new RENAME TO favorite;
    """)


def migrate_relation_basis(conn: sqlite3.Connection) -> None:
    """为旧版 relation 表补上共同来源依据列，不删除任何已有数据。"""
    cols = {row[1] for row in conn.execute("PRAGMA table_info(relation)").fetchall()}
    if "basis" not in cols:
        conn.execute("ALTER TABLE relation ADD COLUMN basis TEXT")


def rows_to_dicts(rows):
    return [dict(r) for r in rows]
