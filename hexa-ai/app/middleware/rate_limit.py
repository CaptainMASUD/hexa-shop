import math
import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import Request


class InMemoryRateLimiter:
    """Simple sliding-window limiter with periodic stale-key eviction for a single process."""

    def __init__(
        self,
        limit: int,
        window_seconds: int = 60,
        clock: Callable[[], float] = time.monotonic,
        cleanup_interval: int = 200,
    ) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self.clock = clock
        self._cleanup_interval = max(1, cleanup_interval)
        self._checks_since_cleanup = 0
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune_stale_keys(self, cutoff: float) -> None:
        stale_keys: list[str] = []
        for k, q in self._events.items():
            while q and q[0] <= cutoff:
                q.popleft()
            if not q:
                stale_keys.append(k)
        for k in stale_keys:
            del self._events[k]

    def check(self, key: str) -> int | None:
        """Record a request; return retry-after seconds when the key is limited."""
        now = self.clock()
        cutoff = now - self.window_seconds

        with self._lock:
            self._checks_since_cleanup += 1
            if self._checks_since_cleanup >= self._cleanup_interval:
                self._prune_stale_keys(cutoff)
                self._checks_since_cleanup = 0

            events = self._events[key]
            while events and events[0] <= cutoff:
                events.popleft()

            if len(events) >= self.limit:
                retry_after = self.window_seconds - (now - events[0])
                return max(1, math.ceil(retry_after))

            events.append(now)
            return None


def build_rate_limit_key(
    request: Request,
    authorization: str | None = None,
    *,
    trust_proxy_headers: bool = False,
) -> str:
    # Only trust proxy-forwarded headers when explicitly configured behind a reverse proxy.
    # Never bucket purely on an unverified Authorization header, which attackers could spoof.
    if trust_proxy_headers:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            client_ip = forwarded_for.split(",", 1)[0].strip()
            if client_ip:
                return f"ip:{client_ip}"

        real_ip = request.headers.get("x-real-ip")
        if real_ip and real_ip.strip():
            return f"ip:{real_ip.strip()}"

    if request.client and request.client.host:
        client_ip = request.client.host
    else:
        client_ip = "unknown"

    return f"ip:{client_ip}"
