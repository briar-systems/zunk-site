"""Runs the jobs of a queue, one at a time."""

import time

MAX_TRIES = 5


class Worker:
    def __init__(self, queue, handlers):
        self.queue = queue
        self.handlers = handlers

    def step(self, now):
        """Run one job that is due. Return whether there was one."""
        job = self.queue.take(now)
        if job is None:
            return False
        try:
            self.handlers[job.name](job.input)
        except Exception as error:
            self.put_back(job, error, now)
        else:
            self.queue.finish(job)
        return True

    def put_back(self, job, error, now):
        if job.tries + 1 == MAX_TRIES:
            self.queue.fail(job, str(error))
            return
        self.queue.retry(job, run_at=now)

    def run(self, idle=0.5):
        while True:
            if not self.step(time.time()):
                time.sleep(idle)
