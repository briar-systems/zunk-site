# tidepool

A task queue in one SQLite file, for programs that are too small to need a broker.

```python
from tidepool import Queue, Worker

queue = Queue("jobs.db")
queue.add("mail.welcome", {"to": 41})

Worker(queue, {"mail.welcome": send_welcome}).run()
```

A job that raises is tried again, up to five times. After that it is kept with
its error, so nothing is lost.
