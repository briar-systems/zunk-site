import unittest

from tidepool import Queue, Worker


def broken(input):
    raise ValueError("no such address")


class WorkerTest(unittest.TestCase):
    def test_runs_a_job_once(self):
        queue, seen = Queue(), []
        queue.add("mail", {"to": 41})
        worker = Worker(queue, {"mail": seen.append})
        self.assertTrue(worker.step(now=0))
        self.assertFalse(worker.step(now=0))
        self.assertEqual(seen, [{"to": 41}])

    def test_keeps_a_job_that_failed(self):
        queue = Queue()
        queue.add("mail", {"to": 41})
        self.assertTrue(Worker(queue, {"mail": broken}).step(now=0))
        self.assertEqual(queue.db.execute("select tries from job").fetchone(), (1,))
