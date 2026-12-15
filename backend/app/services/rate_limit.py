"""Small in-process sliding-window limiter for authentication endpoints.

The local deployment runs one API process, so process memory is sufficient. State is
lost on restart by design; this is abuse friction, not an audit record.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable

MAX_KEYS = 10_000


class SlidingWindowLimiter:
    def __init__(
        self, limit: int, window_seconds: int, clock: Callable[[], float] = time.monotonic
    ):
        self.limit = limit
        self.window = window_seconds
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> deque[float]:
        hits = self._hits.get(key)
        if hits is None:
            return deque()
        while hits and hits[0] <= now - self.window:
            hits.popleft()
        if not hits:
            del self._hits[key]
        return hits

    def retry_after(self, key: str) -> int:
        """Seconds until another attempt is allowed; 0 when allowed now."""
        with self._lock:
            now = self._clock()
            hits = self._recent(key, now)
            if len(hits) < self.limit:
                return 0
            return max(1, math.ceil(hits[0] + self.window - now))

    def hit(self, key: str) -> None:
        with self._lock:
            now = self._clock()
            if key not in self._hits and len(self._hits) >= MAX_KEYS:
                for stale in [k for k in self._hits if not self._recent(k, now)]:
                    self._hits.pop(stale, None)
                if len(self._hits) >= MAX_KEYS:
                    # Bounded memory under key flooding: forget the oldest key.
                    self._hits.pop(next(iter(self._hits)))
            self._recent(key, now)
            self._hits.setdefault(key, deque()).append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)
