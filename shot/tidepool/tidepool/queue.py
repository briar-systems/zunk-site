"""Jobs in a SQLite table, taken in the order they are due."""

import json
import sqlite3
from dataclasses import dataclass

SCHEMA = """
create table if not exists job (
    id     integer primary key,
    name   text not null,
    input  text not null,
    run_at real not null,
    tries  integer not null default 0,
    error  text
)
"""


@dataclass
class Job:
    id: int
    name: str
    input: dict
    run_at: float
    tries: int


class Queue:
    def __init__(self, path=":memory:"):
        self.db = sqlite3.connect(path)
        self.db.execute(SCHEMA)

    def add(self, name, input, run_at=0.0):
        with self.db:
            row = self.db.execute(
                "insert into job (name, input, run_at) values (?, ?, ?)",
                (name, json.dumps(input), run_at),
            )
        return row.lastrowid

    def take(self, now):
        """Return the next job that is due, or None."""
        row = self.db.execute(
            "select id, name, input, run_at, tries from job"
            " where run_at <= ? and error is null order by run_at, id limit 1",
            (now,),
        ).fetchone()
        if row is None:
            return None
        return Job(row[0], row[1], json.loads(row[2]), row[3], row[4])

    def retry(self, job, run_at):
        with self.db:
            self.db.execute(
                "update job set tries = tries + 1, run_at = ? where id = ?",
                (run_at, job.id),
            )

    def finish(self, job):
        with self.db:
            self.db.execute("delete from job where id = ?", (job.id,))

    def fail(self, job, error):
        with self.db:
            self.db.execute("update job set error = ? where id = ?", (error, job.id))
