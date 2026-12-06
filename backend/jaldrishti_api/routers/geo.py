"""Spatial lookups for the groundwater map, answered by PostGIS."""

from __future__ import annotations

import json
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import text

from jaldrishti_api.deps import CurrentCaller, Db
from jaldrishti_api.errors import ApiError

router = APIRouter(prefix="/api/geo", tags=["map data"])

NEARBY_METRES = 3000
MAX_FEATURES = 500


@router.get("/point")
def point_info(
    caller: CurrentCaller,
    db: Db,
    lat: Annotated[float, Query(ge=-90, le=90)],
    lng: Annotated[float, Query(ge=-180, le=180)],
) -> dict:
    """What the stored datasets say about one point, and how far each can be trusted.

    Geological records carry their source and whether it is verified or a
    demonstration. Borewell counts cover only the caller's own borewells:
    other farmers' locations are private and are never returned.
    """
    geology = db.execute(
        text(
            """
            SELECT name, description, record_type, source, source_kind
            FROM geological_records
            WHERE ST_Intersects(geom, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326))
            ORDER BY (source_kind = 'verified') DESC, ST_Area(geom)
            LIMIT 5
            """
        ),
        {"lat": lat, "lng": lng},
    ).mappings().all()

    own_nearby = db.scalar(
        text(
            """
            SELECT count(*) FROM borewells
            WHERE user_id = :user_id AND geom IS NOT NULL
              AND ST_DWithin(geom, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :metres)
            """
        ),
        {"user_id": caller.user.id, "lat": lat, "lng": lng, "metres": NEARBY_METRES},
    )

    best = geology[0] if geology else None
    availability = [
        {
            "key": "potential",
            "label": "Groundwater potential",
            "status": "none",
            "detail": "No prediction map is published for this area. Use Analyze This Location for an estimate.",
        },
        {
            "key": "geology",
            "label": "Geology",
            "status": best["source_kind"] if best else "none",
            "detail": f"From: {best['source']}" if best else "No geological dataset covers this spot",
        },
        {
            "key": "rainfall",
            "label": "Rainfall history",
            "status": "none",
            "detail": "No rainfall dataset is connected",
        },
        {
            "key": "borewells",
            "label": "Your borewells nearby",
            "status": "verified" if own_nearby else "none",
            "detail": f"{own_nearby} of your borewells within {NEARBY_METRES // 1000} km" if own_nearby else "None of your borewells are within 3 km",
        },
    ]
    return {
        "latitude": lat,
        "longitude": lng,
        "geology": [dict(row) for row in geology],
        "own_borewells_nearby": own_nearby,
        "availability": availability,
    }


@router.get("/geology")
def geology_layer(
    caller: CurrentCaller,
    db: Db,
    bbox: Annotated[str, Query(description="West, south, east, north in degrees, comma separated")],
) -> dict:
    """Geological records inside a map view, as GeoJSON."""
    try:
        west, south, east, north = (float(part) for part in bbox.split(","))
    except ValueError as error:
        raise ApiError(422, "bbox must be four numbers: west,south,east,north.") from error
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ApiError(422, "bbox is not a valid area.")

    rows = db.execute(
        text(
            """
            SELECT id, name, description, record_type, source, source_kind,
                   ST_AsGeoJSON(geom, 5) AS geometry
            FROM geological_records
            WHERE geom && ST_MakeEnvelope(:west, :south, :east, :north, 4326)
            ORDER BY ST_Area(geom) DESC
            LIMIT :limit
            """
        ),
        {"west": west, "south": south, "east": east, "north": north, "limit": MAX_FEATURES},
    ).mappings().all()

    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": str(row["id"]),
                "geometry": json.loads(row["geometry"]),
                "properties": {
                    "name": row["name"],
                    "description": row["description"],
                    "record_type": row["record_type"],
                    "source": row["source"],
                    "source_kind": row["source_kind"],
                },
            }
            for row in rows
        ],
    }
