"""FastAPI application.

    uvicorn jaldrishti_ml.api.main:app --port 8000

Interactive documentation is served at /docs.
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from jaldrishti_ml import __version__
from jaldrishti_ml.api.schemas import FailureRiskRequest, PredictionResponse, SiteFeatures
from jaldrishti_ml.predict import ModelNotAvailable, PredictionService

DEFAULT_ORIGINS = "http://localhost:5173,http://localhost:5180"


def create_app(artifacts_dir: Path | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.service = PredictionService(artifacts_dir=artifacts_dir)
        yield

    app = FastAPI(
        title="JalDrishti prediction engine",
        version=__version__,
        description=(
            "Groundwater potential, depth and borewell failure risk. The engine declines to answer when the "
            "evidence is too thin, and labels results from synthetic training data as DEMONSTRATION ONLY."
        ),
        lifespan=lifespan,
    )

    origins = [o.strip() for o in os.environ.get("JALDRISHTI_CORS_ORIGINS", DEFAULT_ORIGINS).split(",") if o.strip()]
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["*"])

    def service(request: Request) -> PredictionService:
        return request.app.state.service

    @app.exception_handler(ModelNotAvailable)
    async def model_not_available(_: Request, error: ModelNotAvailable) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": str(error)})

    @app.get("/health", tags=["service"])
    def health() -> dict:
        return {"status": "ok"}

    @app.get("/api/model/status", tags=["model"])
    def model_status(request: Request) -> dict:
        """Which models are loaded, how they were trained and evaluated, and what data is connected."""
        return service(request).status()

    @app.post("/api/predict/groundwater", response_model=PredictionResponse, tags=["predictions"])
    def predict_groundwater(features: SiteFeatures, request: Request) -> dict:
        """Groundwater potential at a location: low, moderate or high."""
        return service(request).predict_potential(features.model_dump())

    @app.post("/api/predict/depth", response_model=PredictionResponse, tags=["predictions"])
    def predict_depth(features: SiteFeatures, request: Request) -> dict:
        """Estimated depth to the water-bearing zone, as a range in metres."""
        return service(request).predict_depth(features.model_dump())

    @app.post("/api/predict/failure-risk", response_model=PredictionResponse, tags=["predictions"])
    def predict_failure_risk(features: FailureRiskRequest, request: Request) -> dict:
        """Risk that an existing borewell fails: low, moderate or high."""
        return service(request).predict_failure_risk(features.flat())

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"service": "JalDrishti prediction engine", "version": __version__, "documentation": "/docs"}

    return app


app = create_app()
