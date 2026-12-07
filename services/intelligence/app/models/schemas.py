from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class ScoringWeightConfig(BaseModel):
    executive_title_points: int = Field(default=25, ge=0, le=50)
    director_title_points: int = Field(default=18, ge=0, le=50)
    manager_title_points: int = Field(default=12, ge=0, le=50)
    high_budget_threshold: float = Field(default=100000.0, ge=0)
    high_budget_points: int = Field(default=30, ge=0, le=50)
    mid_budget_threshold: float = Field(default=40000.0, ge=0)
    mid_budget_points: int = Field(default=18, ge=0, le=50)
    high_intent_sources: list[str] = Field(
        default_factory=lambda: ["inbound_demo", "partner_referral", "webinar", "pricing_page"]
    )
    high_intent_source_points: int = Field(default=22, ge=0, le=50)
    complete_profile_points: int = Field(default=13, ge=0, le=30)
    corporate_domain_points: int = Field(default=10, ge=0, le=30)


class ExistingRecordRef(BaseModel):
    id: str
    email: str
    first_name: str = ""
    last_name: str = ""
    company_name: str = ""


class LeadInputRow(BaseModel):
    row_number: int | None = None
    first_name: str = ""
    last_name: str = ""
    email: str = ""
    phone: str | None = None
    company_name: str | None = None
    company_domain: str | None = None
    job_title: str | None = None
    industry: str | None = None
    source: str | None = "csv_import"
    estimated_budget: float | str | None = None


class ProcessCsvRequest(BaseModel):
    csv_content: str = Field(..., min_length=1, max_length=2_000_000)
    existing_records: list[ExistingRecordRef] = Field(default_factory=list)
    scoring_config: ScoringWeightConfig = Field(default_factory=ScoringWeightConfig)


class ScoreLeadsRequest(BaseModel):
    leads: list[LeadInputRow] = Field(..., min_length=1)
    existing_records: list[ExistingRecordRef] = Field(default_factory=list)
    scoring_config: ScoringWeightConfig = Field(default_factory=ScoringWeightConfig)


class ScoreFactor(BaseModel):
    factor: str
    points: int
    reason: str


class DuplicateCandidate(BaseModel):
    matched_id: str | None = None
    matched_row_number: int | None = None
    match_type: Literal["exact_email", "batch_duplicate_email", "fuzzy_name_company"]
    confidence: float = Field(ge=0.0, le=1.0)
    matched_email: str


class ProcessedLeadResult(BaseModel):
    row_number: int
    valid: bool
    errors: list[str] = Field(default_factory=list)
    normalized: dict[str, Any] = Field(default_factory=dict)
    score: int = Field(default=0, ge=0, le=100)
    priority_tier: Literal["Hot", "Warm", "Nurture"] = "Nurture"
    score_factors: list[ScoreFactor] = Field(default_factory=list)
    duplicate_candidates: list[DuplicateCandidate] = Field(default_factory=list)


class ValidationReport(BaseModel):
    total_rows: int
    valid_rows: int
    invalid_rows: int
    duplicate_rows: int
    processing_ms: float
    error_summary: dict[str, int]


class ProcessLeadsResponse(BaseModel):
    report: ValidationReport
    rows: list[ProcessedLeadResult]


class StageInput(BaseModel):
    id: str
    name: str
    position: int
    probability: int = Field(ge=0, le=100)
    is_won: bool = False
    is_lost: bool = False


class OpportunityInput(BaseModel):
    id: str
    title: str
    stage_id: str
    owner_id: str
    owner_name: str = "Rep"
    amount: float = Field(ge=0)
    created_at: str
    closed_at: str | None = None
    expected_close_date: str | None = None
    split_total_pct: float = Field(default=100.0, ge=0, le=100)


class LeadPriorityInput(BaseModel):
    id: str
    full_name: str
    company_name: str | None = None
    email: str
    score: int = Field(ge=0, le=100)
    status: str
    estimated_budget: float | None = None
    score_factors: list[dict[str, Any]] = Field(default_factory=list)


class SalesIntelligenceRequest(BaseModel):
    stages: list[StageInput]
    opportunities: list[OpportunityInput]
    leads: list[LeadPriorityInput] = Field(default_factory=list)
    reference_date: str | None = None


class StageConversionMetric(BaseModel):
    stage_id: str
    stage_name: str
    position: int
    probability: int
    opportunity_count: int
    total_amount: float
    weighted_amount: float
    conversion_from_previous_pct: float


class SalesVelocityMetrics(BaseModel):
    open_opportunities_count: int
    average_deal_value: float
    win_rate_pct: float
    average_sales_cycle_days: float
    monthly_velocity: float
    annualized_velocity: float
    formula: str
    assumptions: list[str]


class ForecastBreakdown(BaseModel):
    closed_won_revenue: float
    weighted_open_pipeline: float
    best_case_pipeline: float
    committed_pipeline: float
    closed_lost_excluded: float
    total_projected_revenue: float
    by_owner: list[dict[str, Any]]


class LeadPriorityRank(BaseModel):
    id: str
    full_name: str
    company_name: str | None
    email: str
    score: int
    priority_tier: Literal["Hot", "Warm", "Nurture"]
    recommended_action: str
    top_factors: list[str]


class SalesIntelligenceResponse(BaseModel):
    pipeline_conversion: list[StageConversionMetric]
    sales_velocity: SalesVelocityMetrics
    forecast: ForecastBreakdown
    lead_priorities: list[LeadPriorityRank]
    methodology_version: str = "1.0.0"
