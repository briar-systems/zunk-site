import unittest

from tidepool import Queue


class QueueTest(unittest.TestCase):
    def test_takes_jobs_in_order(self):
        queue = Queue()
        queue.add("b", {}, run_at=2)
        queue.add("a", {}, run_at=1)
        self.assertEqual(queue.take(now=5).name, "a")

    def test_leaves_jobs_that_are_not_due(self):
        queue = Queue()
        queue.add("later", {}, run_at=10)
        self.assertIsNone(queue.take(now=5))

    def test_keeps_the_input(self):
        queue = Queue()
        queue.add("mail", {"to": 41})
        self.assertEqual(queue.take(now=0).input, {"to": 41})
