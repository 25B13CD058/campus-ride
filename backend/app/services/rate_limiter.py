import time
from collections import defaultdict, deque
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Lightweight sliding-window limiter protecting authentication and QR scan endpoints."""

    def __init__(self, app, rules: dict[str, tuple[int, int]] | None = None):
        super().__init__(app)
        # path_prefix -> (max_requests, window_seconds)
        self.rules = rules or {
            "/api/auth/login": (30, 60),
            "/api/driver/scan": (120, 60),
        }
        self.hits: dict[str, deque] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        matched = next((r for r in self.rules if path.startswith(r)), None)
        if matched:
            limit, window = self.rules[matched]
            client_ip = request.client.host if request.client else "unknown"
            key = f"{client_ip}:{matched}"
            now = time.monotonic()
            q = self.hits[key]
            while q and (now - q[0]) > window:
                q.popleft()
            if len(q) >= limit:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please wait a moment and try again."},
                )
            q.append(now)
        return await call_next(request)
