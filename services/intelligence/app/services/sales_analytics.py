from __future__ import annotations

from datetime import datetime, timezone
from app.models.schemas import (
    ForecastBreakdown,
    LeadPriorityRank,
    SalesIntelligenceRequest,
    SalesIntelligenceResponse,
    SalesVelocityMetrics,
    StageConversionMetric,
)


def _parse_iso(dt_str: str | None) -> datetime | None:
    if not dt_str:
        return None
    normalized = dt_str.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(normalized)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def compute_sales_intelligence(req: SalesIntelligenceRequest) -> SalesIntelligenceResponse:
    stages_sorted = sorted(req.stages, key=lambda s: s.position)
    stage_by_id = {s.id: s for s in stages_sorted}

    # Count opportunities per stage (strictly filtering out unknown stages)
    opps_by_stage: dict[str, list] = {s.id: [] for s in stages_sorted}
    for opp in req.opportunities:
        if opp.stage_id in opps_by_stage:
            opps_by_stage[opp.stage_id].append(opp)

    # Cumulative funnel counts for active/won progression (exclude lost from funnel progression denominator)
    open_and_won_stages = [s for s in stages_sorted if not s.is_lost]
    cumulative_counts: dict[str, int] = {}
    running = 0
    for st in reversed(open_and_won_stages):
        running += len(opps_by_stage[st.id])
        cumulative_counts[st.id] = running

    pipeline_conversion: list[StageConversionMetric] = []
    prev_cum: int | None = None
    for st in stages_sorted:
        st_opps = opps_by_stage[st.id]
        total_amt = round(sum(o.amount for o in st_opps), 2)
        # Note (Incident 04 fix): Closed-Lost probability is 0% and excluded from weighted forecast
        effective_prob = 0 if st.is_lost else st.probability
        weighted_amt = round(total_amt * (effective_prob / 100.0), 2)

        if st.is_lost:
            conv_pct = 0.0
        else:
            cum = cumulative_counts.get(st.id, 0)
            if prev_cum is None:
                conv_pct = 100.0 if cum > 0 else 0.0
            else:
                conv_pct = round((cum / prev_cum) * 100.0, 2) if prev_cum > 0 else 0.0
            prev_cum = cum

        pipeline_conversion.append(
            StageConversionMetric(
                stage_id=st.id,
                stage_name=st.name,
                position=st.position,
                probability=effective_prob,
                opportunity_count=len(st_opps),
                total_amount=total_amt,
                weighted_amount=weighted_amt,
                conversion_from_previous_pct=conv_pct,
            )
        )

    # Categorize opportunities accurately (Incident 04 safeguard: never count Closed Lost in open/weighted forecast)
    closed_won = [o for o in req.opportunities if stage_by_id.get(o.stage_id) and stage_by_id[o.stage_id].is_won]
    closed_lost = [o for o in req.opportunities if stage_by_id.get(o.stage_id) and stage_by_id[o.stage_id].is_lost]
    open_opps = [
        o for o in req.opportunities
        if stage_by_id.get(o.stage_id)
        and not stage_by_id[o.stage_id].is_won
        and not stage_by_id[o.stage_id].is_lost
    ]

    closed_won_rev = round(sum(o.amount for o in closed_won), 2)
    closed_lost_rev = round(sum(o.amount for o in closed_lost), 2)
    weighted_open = round(
        sum(o.amount * (stage_by_id[o.stage_id].probability / 100.0) for o in open_opps), 2
    )
    best_case = round(sum(o.amount for o in open_opps), 2)
    committed = round(
        sum(o.amount for o in open_opps if stage_by_id[o.stage_id].probability >= 70), 2
    )

    # Owner forecast breakdown
    owner_map: dict[str, dict] = {}
    for o in req.opportunities:
        st = stage_by_id.get(o.stage_id)
        if not st:
            continue
        entry = owner_map.setdefault(
            o.owner_id,
            {
                "owner_id": o.owner_id,
                "owner_name": o.owner_name,
                "open_count": 0,
                "won_revenue": 0.0,
                "weighted_pipeline": 0.0,
            },
        )
        if st.is_won:
            entry["won_revenue"] = round(entry["won_revenue"] + o.amount, 2)
        elif not st.is_lost:
            entry["open_count"] += 1
            entry["weighted_pipeline"] = round(
                entry["weighted_pipeline"] + o.amount * (st.probability / 100.0), 2
            )

    # Sales Velocity = (Open_Opps * Avg_Deal_Value * Win_Rate) / Avg_Sales_Cycle_Days
    open_count = len(open_opps)
    avg_deal = round((sum(o.amount for o in open_opps) / open_count), 2) if open_count > 0 else 0.0
    decided_count = len(closed_won) + len(closed_lost)
    win_rate = (len(closed_won) / decided_count) if decided_count > 0 else 0.35

    cycle_days_list: list[float] = []
    for o in closed_won:
        created = _parse_iso(o.created_at)
        closed = _parse_iso(o.closed_at)
        if created and closed and closed >= created:
            cycle_days_list.append(max(1.0, (closed - created).total_seconds() / 86400.0))
    avg_cycle_days = round(sum(cycle_days_list) / len(cycle_days_list), 2) if cycle_days_list else 30.0

    daily_velocity = (open_count * avg_deal * win_rate) / max(avg_cycle_days, 1.0)
    monthly_velocity = round(daily_velocity * 30.0, 2)
    annualized_velocity = round(daily_velocity * 365.0, 2)

    # Lead priority ranking
    priorities: list[LeadPriorityRank] = []
    for ld in sorted(
        (l for l in req.leads if l.status != "converted" and l.status != "unqualified"),
        key=lambda x: x.score,
        reverse=True,
    ):
        tier = "Hot" if ld.score >= 75 else ("Warm" if ld.score >= 45 else "Nurture")
        action = (
            "Schedule discovery call within 4 business hours"
            if tier == "Hot"
            else (
                "Enroll in tailored case-study outreach sequence"
                if tier == "Warm"
                else "Keep in automated monthly nurture campaign"
            )
        )
        top_factors = [
            f"{f.get('factor', 'Signal')} (+{f.get('points', 0)})"
            for f in ld.score_factors[:3]
        ]
        priorities.append(
            LeadPriorityRank(
                id=ld.id,
                full_name=ld.full_name,
                company_name=ld.company_name,
                email=ld.email,
                score=ld.score,
                priority_tier=tier,
                recommended_action=action,
                top_factors=top_factors,
            )
        )

    return SalesIntelligenceResponse(
        pipeline_conversion=pipeline_conversion,
        sales_velocity=SalesVelocityMetrics(
            open_opportunities_count=open_count,
            average_deal_value=avg_deal,
            win_rate_pct=round(win_rate * 100.0, 2),
            average_sales_cycle_days=avg_cycle_days,
            monthly_velocity=monthly_velocity,
            annualized_velocity=annualized_velocity,
            formula="(Open_Opportunities * Average_Deal_Value * Win_Rate) / Average_Sales_Cycle_Days * 30",
            assumptions=[
                "Closed-Lost opportunities are strictly excluded from open pipeline and weighted forecast.",
                "When fewer than 1 Closed-Won opportunity has valid timestamps, default cycle length is 30.0 days.",
                "When zero closed opportunities exist, baseline win rate defaults to 35.0%.",
                "Committed forecast includes open opportunities at >= 70% stage probability.",
            ],
        ),
        forecast=ForecastBreakdown(
            closed_won_revenue=closed_won_rev,
            weighted_open_pipeline=weighted_open,
            best_case_pipeline=best_case,
            committed_pipeline=committed,
            closed_lost_excluded=closed_lost_rev,
            total_projected_revenue=round(closed_won_rev + weighted_open, 2),
            by_owner=list(owner_map.values()),
        ),
        lead_priorities=priorities,
    )
