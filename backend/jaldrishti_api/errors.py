"""One error shape for the whole API.

Every failure is returned as:

    { "error": { "code": "not_found", "message": "Borewell not found.", "details": [...] } }

`code` is stable and meant for programs; `message` is plain language meant for
people; `details` lists the individual problems for validation errors.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("jaldrishti.api")

_STATUS_CODES = {
    400: "bad_request",
    401: "not_authenticated",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    413: "too_large",
    422: "validation_error",
    429: "rate_limited",
    503: "unavailable",
}


class ApiError(Exception):
    def __init__(self, status_code: int, message: str, code: str | None = None, details: list | None = None):
        self.status_code = status_code
        self.message = message
        self.code = code or _STATUS_CODES.get(status_code, "error")
        self.details = details or []
        super().__init__(message)


def not_found(what: str) -> ApiError:
    return ApiError(404, f"{what} not found.")


def _body(code: str, message: str, details: list | None = None) -> dict:
    return {"error": {"code": code, "message": message, "details": details or []}}


def _field(location: tuple) -> str:
    parts = [str(part) for part in location if part not in ("body", "query", "path")]
    return ".".join(parts) or "request"


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, error: ApiError) -> JSONResponse:
        return JSONResponse(status_code=error.status_code, content=_body(error.code, error.message, error.details))

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, error: StarletteHTTPException) -> JSONResponse:
        code = _STATUS_CODES.get(error.status_code, "error")
        return JSONResponse(
            status_code=error.status_code, content=_body(code, str(error.detail)), headers=getattr(error, "headers", None)
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
        details = [
            {"field": _field(item["loc"]), "message": item["msg"].removeprefix("Value error, ")} for item in error.errors()
        ]
        return JSONResponse(
            status_code=422, content=_body("validation_error", "Some of the information sent is not valid.", details)
        )

    @app.exception_handler(RateLimitExceeded)
    async def rate_limited(_: Request, error: RateLimitExceeded) -> JSONResponse:
        return JSONResponse(
            status_code=429,
            content=_body("rate_limited", "Too many requests. Please wait a moment and try again."),
            headers={"Retry-After": "60"},
        )

    @app.exception_handler(IntegrityError)
    async def conflict(_: Request, error: IntegrityError) -> JSONResponse:
        # Two requests changed the same record at the same moment. Nothing was saved by this one.
        logger.warning("Conflicting change rejected by the database: %s", type(error.orig).__name__)
        return JSONResponse(
            status_code=409, content=_body("conflict", "This was changed at the same moment by another request. Please try again.")
        )

    @app.exception_handler(Exception)
    async def unexpected(_: Request, error: Exception) -> JSONResponse:
        # Log the cause for operators; never send internals to the client.
        logger.exception("Unhandled error", exc_info=error)
        return JSONResponse(status_code=500, content=_body("server_error", "Something went wrong on our side."))
