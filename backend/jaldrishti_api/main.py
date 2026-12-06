"""The platform API.

    uvicorn jaldrishti_api.main:app --port 8000

Interactive documentation is served at /docs (disabled in production).
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi.middleware import SlowAPIMiddleware

from jaldrishti_api import __version__, db, errors
from jaldrishti_api.deps import limiter
from jaldrishti_api.limits import BodyLimitMiddleware
from jaldrishti_api.routers import admin, alerts, auth, borewells, geo, me, predictions, reports
from jaldrishti_api.settings import get_settings
from jaldrishti_ml.predict import PredictionService

logger = logging.getLogger("jaldrishti.api")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "Permissions-Policy": "geolocation=(), camera=(), microphone=()",
}


def create_app(artifacts_dir: Path | None = None) -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.prediction_service = PredictionService(artifacts_dir=artifacts_dir)
        try:
            with db.session_factory()() as session:
                predictions.sync_model_registry(session, app.state.prediction_service)
                session.commit()
        except Exception:  # the API can still start; /health reports the database state
            logger.exception("Could not record the loaded models in the database.")
        yield

    app = FastAPI(
        title="JalDrishti API",
        version=__version__,
        description="Accounts, farms, borewells, monitoring, alerts, predictions, reports and administration.",
        lifespan=lifespan,
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )

    errors.install(app)

    app.state.limiter = limiter
    app.add_middleware(SlowAPIMiddleware)
    app.add_middleware(BodyLimitMiddleware)
    # Exact origins only, so that cookies can be allowed safely.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        max_age=600,
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        for header, value in SECURITY_HEADERS.items():
            response.headers.setdefault(header, value)
        if settings.is_production:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response

    @app.get("/health", tags=["service"])
    def health() -> dict:
        """Liveness, and whether the database and its PostGIS extension can be reached."""
        from sqlalchemy import text

        try:
            with db.get_engine().connect() as connection:
                postgis = connection.execute(text("SELECT PostGIS_Lib_Version()")).scalar()
            return {"status": "ok", "database": "ok", "postgis": postgis}
        except Exception:
            return {"status": "degraded", "database": "unreachable", "postgis": None}

    for module in (auth, me, borewells, alerts, predictions, reports, geo, admin):
        app.include_router(module.router)

    return app


app = create_app()
