from fastapi import APIRouter, HTTPException
from app.models.schemas import (
    ProcessCsvRequest,
    ProcessLeadsResponse,
    ScoreLeadsRequest,
    ScoringWeightConfig,
)
from app.services.csv_processor import parse_csv_to_rows, process_lead_rows

router = APIRouter(prefix="/api/v1/leads", tags=["Lead Processing"])


@router.get("/scoring-config", response_model=ScoringWeightConfig)
def get_default_scoring_config() -> ScoringWeightConfig:
    """Return the default configurable lead scoring weights."""
    return ScoringWeightConfig()


@router.post("/process-csv", response_model=ProcessLeadsResponse)
def process_csv_endpoint(payload: ProcessCsvRequest) -> ProcessLeadsResponse:
    """Parse CSV rows, normalize fields, detect duplicate candidates, validate, and score leads."""
    try:
        rows = parse_csv_to_rows(payload.csv_content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return process_lead_rows(
        rows=rows,
        existing_records=payload.existing_records,
        scoring_config=payload.scoring_config,
    )


@router.post("/score", response_model=ProcessLeadsResponse)
def score_leads_endpoint(payload: ScoreLeadsRequest) -> ProcessLeadsResponse:
    """Normalize, deduplicate, validate, and score structured lead payloads."""
    return process_lead_rows(
        rows=payload.leads,
        existing_records=payload.existing_records,
        scoring_config=payload.scoring_config,
    )
