"""In-process pub/sub feeding the dashboard SSE stream (single-node demo)."""
from __future__ import annotations

import asyncio
from typing import Any

_subscribers: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()


def subscribe() -> tuple[asyncio.AbstractEventLoop, asyncio.Queue]:
    sub = (asyncio.get_running_loop(), asyncio.Queue(maxsize=256))
    _subscribers.add(sub)
    return sub


def unsubscribe(sub: tuple[asyncio.AbstractEventLoop, asyncio.Queue]) -> None:
    _subscribers.discard(sub)


def publish(event: str, data: dict[str, Any]) -> None:
    """Thread-safe; callable from sync request handlers."""
    for loop, q in list(_subscribers):
        try:
            loop.call_soon_threadsafe(q.put_nowait, {"event": event, "data": data})
        except RuntimeError:  # loop closed
            _subscribers.discard((loop, q))
