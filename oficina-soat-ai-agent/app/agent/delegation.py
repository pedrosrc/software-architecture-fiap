from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar

_delegation_token: ContextVar[str | None] = ContextVar("delegation_token", default=None)


@contextmanager
def delegated_to(token: str | None) -> Iterator[None]:
    previous = _delegation_token.set(token)
    try:
        yield
    finally:
        _delegation_token.reset(previous)


def current_delegation_token() -> str | None:
    return _delegation_token.get()
