import logging
import time
import uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.routers import analytics, leads

logging.basicConfig(
    level=logging.INFO,
    format='{"timestamp":"%(asctime)s","level":"%(levelname)s","service":"intelligence","message":"%(message)s"}',
)
logger = logging.getLogger("clientsphere.intelligence")

app = FastAPI(
    title="ClientSphere Sales Intelligence & Lead Processing Service",
    version="1.0.0",
    description="Python FastAPI service for CSV lead normalization, deduplication, explainable scoring, and sales velocity/forecasting analytics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
    started = time.perf_counter()
    try:
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        response.headers["X-Request-Id"] = request_id
        logger.info(
            "method=%s path=%s status=%s duration_ms=%s request_id=%s",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
            request_id,
        )
        return response
    except Exception:
        logger.exception("Unhandled error request_id=%s", request_id)
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "INTERNAL_ERROR", "message": "Intelligence service error", "requestId": request_id}},
        )


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "clientsphere-intelligence", "version": "1.0.0"}


@app.get("/ready")
def ready() -> dict:
    return {"status": "ready", "service": "clientsphere-intelligence"}


app.include_router(leads.router)
app.include_router(analytics.router)
