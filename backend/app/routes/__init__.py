"""Registre des appels « callable » : POST /api/{nom} avec un corps JSON, comme les Cloud Functions."""

from collections.abc import Callable

from fastapi import Request

Handler = Callable[[Request, dict], dict]
CALLABLES: dict[str, Handler] = {}


def callable_(name: str):
    def deco(fn: Handler) -> Handler:
        CALLABLES[name] = fn
        return fn

    return deco
