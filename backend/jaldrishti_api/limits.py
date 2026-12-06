"""A ceiling on how much a client may upload in one request.

Without one, a single request could make the server read an arbitrarily large
body into memory. Ordinary requests are small; only the geological import
carries a file.
"""

from __future__ import annotations

import json

from jaldrishti_api.errors import ApiError

DEFAULT_MAX_BYTES = 256 * 1024
#: Paths that accept a data file, and how large it may be.
LARGE_BODY_PATHS = {"/api/admin/geological-records/import": 12 * 1024 * 1024}


class BodyTooLarge(ApiError):
    def __init__(self, limit: int):
        megabytes = limit / (1024 * 1024)
        size = f"{megabytes:g} MB" if megabytes >= 1 else f"{limit // 1024} KB"
        super().__init__(413, f"This request is too large. The limit is {size}.")


class BodyLimitMiddleware:
    """Refuses a request whose declared or actual body is over the limit for its path."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        limit = LARGE_BODY_PATHS.get(scope["path"], DEFAULT_MAX_BYTES)
        refused = False

        async def refuse() -> None:
            nonlocal refused
            refused = True
            error = BodyTooLarge(limit)
            body = json.dumps({"error": {"code": error.code, "message": error.message, "details": []}}).encode()
            await send(
                {
                    "type": "http.response.start",
                    "status": 413,
                    "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
                }
            )
            await send({"type": "http.response.body", "body": body})

        declared = dict(scope["headers"]).get(b"content-length")
        if declared is not None and (not declared.isdigit() or int(declared) > limit):
            await refuse()
            return

        received = 0

        async def counted_receive():
            # A body sent in pieces without a declared length is counted as it arrives.
            nonlocal received
            message = await receive()
            if message["type"] == "http.request" and not refused:
                received += len(message.get("body", b""))
                if received > limit:
                    await refuse()
                    return {"type": "http.disconnect"}
            return message

        async def guarded_send(message):
            # Once the request has been refused, the application has nothing more to say.
            if not refused:
                await send(message)

        try:
            await self.app(scope, counted_receive, guarded_send)
        except Exception:
            if not refused:
                raise
