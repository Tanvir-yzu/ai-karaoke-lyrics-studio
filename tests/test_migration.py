"""Exercise the actual SQL scripts with a populated v1 database."""

import sqlite3
from pathlib import Path


def test_preserves_v1(tmp_path):
    scripts = Path("src-tauri/migrations")
    path = tmp_path / "db.sqlite"
    db = sqlite3.connect(path)
    db.executescript((scripts / "001.sql").read_text())
    db.executescript("""
    INSERT INTO projects VALUES ('a','中文','{"version":1}',42);
    INSERT INTO revisions VALUES ('a','{}');
    INSERT INTO history VALUES ('export','{}',1);
    INSERT INTO cache VALUES ('model','{}');
    """)

    def snapshot(con):
        return [
            con.execute("SELECT * FROM " + t).fetchall()
            for t in ("projects", "revisions", "history", "cache")
        ]

    original = snapshot(db)
    db.executescript((scripts / "002.sql").read_text())
    db.execute(
        "INSERT INTO jobs(id,project,kind,state) VALUES('j','a','align','interrupted')"
    )
    db.commit()
    db.executescript((scripts / "003.sql").read_text())
    db.executescript((scripts / "004.sql").read_text())
    db.executescript((scripts / "005.sql").read_text())
    db.close()
    db = sqlite3.connect(path)
    assert db.execute("PRAGMA user_version").fetchone() == (5,)
    assert db.execute("SELECT preset FROM jobs").fetchone() == (None,)
    assert db.execute("SELECT state,model FROM jobs").fetchone() == (
        "interrupted",
        None,
    )
    assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
    assert snapshot(db) == original
    db.close()
