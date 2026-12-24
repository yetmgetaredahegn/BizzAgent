"""A small in-process sliding-window limiter for sign-in attempts and model calls.

It is per process: behind several workers the effective limit multiplies. Put a
shared limiter at the proxy before running more than one worker.
"""

import time
from collections import defaultdict, deque
from threading import Lock


class SlidingWindow:
    def __init__(self, limit: int, seconds: float, max_keys: int = 10_000) -> None:
        self.limit = limit
        self.seconds = seconds
        self.max_keys = max_keys
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, key: str) -> bool:
        """Record an attempt; False once the key has used up its window."""
        moment = time.monotonic()
        with self._lock:
            if len(self._hits) > self.max_keys:
                self._drop_stale(moment)
            hits = self._hits[key]
            while hits and moment - hits[0] > self.seconds:
                hits.popleft()
            if len(hits) >= self.limit:
                return False
            hits.append(moment)
            return True

    def _drop_stale(self, moment: float) -> None:
        for key in [k for k, h in self._hits.items() if not h or moment - h[-1] > self.seconds]:
            del self._hits[key]

    def clear(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)


login_attempts = SlidingWindow(limit=10, seconds=15 * 60)
#: Password links per address, so nobody's inbox can be flooded.
reset_requests = SlidingWindow(limit=3, seconds=60 * 60)
#: Confirmation links, per account and per address.
confirmation_mails = SlidingWindow(limit=5, seconds=60 * 60)
#: Calls from one connected agent, so a loop cannot keep the server busy.
connector_calls = SlidingWindow(limit=300, seconds=60 * 60)
#: Model calls per user, so a stuck page cannot run up someone's bill.
model_calls = SlidingWindow(limit=40, seconds=60 * 60)
