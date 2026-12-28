"""Live updates. The socket only says "something changed"; the browser then refetches
through the normal, permission-checked API, so no private data travels over it.

Connections are kept in memory, which is right for one server process."""

import asyncio
import secrets
import time
import uuid

from fastapi import WebSocket

TICKET_SECONDS = 30
_tickets: dict[str, tuple[uuid.UUID, float]] = {}
_sockets: dict[uuid.UUID, set[WebSocket]] = {}


def new_ticket(user_id: uuid.UUID) -> str:
    now = time.monotonic()
    for key, (_, expires) in list(_tickets.items()):
        if expires < now:
            _tickets.pop(key, None)
    ticket = secrets.token_urlsafe(24)
    _tickets[ticket] = (user_id, now + TICKET_SECONDS)
    return ticket


def use_ticket(ticket: str) -> uuid.UUID | None:
    user_id, expires = _tickets.pop(ticket, (None, 0))
    return user_id if expires >= time.monotonic() else None


def add(user_id: uuid.UUID, socket: WebSocket) -> None:
    _sockets.setdefault(user_id, set()).add(socket)


def remove(user_id: uuid.UUID, socket: WebSocket) -> None:
    _sockets.get(user_id, set()).discard(socket)


async def send(user_id: uuid.UUID, message: dict) -> None:
    for socket in list(_sockets.get(user_id, ())):
        try:
            await asyncio.wait_for(socket.send_json(message), 2)
        except Exception:  # a dead connection must never break the request that triggered it
            remove(user_id, socket)


async def ping(user_id: uuid.UUID, kind: str = "changed") -> None:
    await send(user_id, {"type": kind})


def is_online(user_id: uuid.UUID) -> bool:
    return bool(_sockets.get(user_id))