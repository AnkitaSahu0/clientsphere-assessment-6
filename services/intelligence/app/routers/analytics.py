from fastapi import APIRouter
from app.models.schemas import SalesIntelligenceRequest, SalesIntelligenceResponse
from app.services.sales_analytics import compute_sales_intelligence

router = APIRouter(prefix="/api/v1/analytics", tags=["Sales Intelligence"])


@router.post("/sales-intelligence", response_model=SalesIntelligenceResponse)
def sales_intelligence_endpoint(payload: SalesIntelligenceRequest) -> SalesIntelligenceResponse:
    """Compute pipeline conversion, sales velocity, forecast breakdown, and lead priorities."""
    return compute_sales_intelligence(payload)


@router.get("/methodology")
def get_methodology() -> dict:
    """Document reproducible formulas and assumptions used across sales intelligence metrics."""
    return {
        "version": "1.0.0",
        "metrics": {
            "sales_velocity": {
                "formula": "(Open_Opportunities * Average_Deal_Value * Win_Rate) / Average_Sales_Cycle_Days",
                "monthly_projection": "daily_velocity * 30",
                "annualized_projection": "daily_velocity * 365",
                "fallbacks": {
                    "win_rate_when_zero_closed": 0.35,
                    "sales_cycle_days_when_no_closed_won": 30.0,
                },
            },
            "weighted_pipeline": "SUM(open_opportunity.amount * (stage.probability / 100.0))",
            "committed_pipeline": "SUM(open_opportunity.amount WHERE stage.probability >= 70)",
            "closed_lost_handling": "Strictly excluded from open pipeline, weighted forecast, and committed forecast.",
        },
    }
