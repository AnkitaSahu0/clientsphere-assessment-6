from __future__ import annotations

from typing import Literal
from app.models.schemas import ScoreFactor, ScoringWeightConfig

FREE_EMAIL_DOMAINS = {
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "icloud.com",
    "protonmail.com",
    "aol.com",
}


def compute_lead_score(
    *,
    email: str,
    phone: str | None,
    company_name: str | None,
    company_domain: str | None,
    job_title: str | None,
    source: str | None,
    estimated_budget: float | None,
    config: ScoringWeightConfig,
) -> tuple[int, Literal["Hot", "Warm", "Nurture"], list[ScoreFactor]]:
    """Compute a deterministic, explainable 0-100 lead score with factor breakdown."""
    factors: list[ScoreFactor] = []
    title_lower = (job_title or "").lower()

    if any(k in title_lower for k in ("chief", "cto", "cfo", "cro", "ceo", "vp", "vice president", "head of")):
        factors.append(
            ScoreFactor(
                factor="Seniority: Executive / VP",
                points=config.executive_title_points,
                reason=f"Title '{job_title}' indicates executive buying authority.",
            )
        )
    elif "director" in title_lower:
        factors.append(
            ScoreFactor(
                factor="Seniority: Director",
                points=config.director_title_points,
                reason=f"Title '{job_title}' indicates departmental decision power.",
            )
        )
    elif any(k in title_lower for k in ("manager", "lead", "architect")):
        factors.append(
            ScoreFactor(
                factor="Seniority: Manager / Lead",
                points=config.manager_title_points,
                reason=f"Title '{job_title}' indicates operational influence.",
            )
        )

    if estimated_budget is not None:
        if estimated_budget >= config.high_budget_threshold:
            factors.append(
                ScoreFactor(
                    factor="Budget Fit: Enterprise",
                    points=config.high_budget_points,
                    reason=f"Estimated budget ${estimated_budget:,.0f} meets >= ${config.high_budget_threshold:,.0f}.",
                )
            )
        elif estimated_budget >= config.mid_budget_threshold:
            factors.append(
                ScoreFactor(
                    factor="Budget Fit: Mid-Market",
                    points=config.mid_budget_points,
                    reason=f"Estimated budget ${estimated_budget:,.0f} meets >= ${config.mid_budget_threshold:,.0f}.",
                )
            )

    norm_source = (source or "").strip().lower()
    if norm_source in {s.lower() for s in config.high_intent_sources}:
        factors.append(
            ScoreFactor(
                factor=f"High-Intent Source ({norm_source})",
                points=config.high_intent_source_points,
                reason=f"Lead originated from high-intent channel '{norm_source}'.",
            )
        )

    email_domain = email.split("@", 1)[1].lower() if "@" in email else ""
    effective_domain = (company_domain or email_domain).lower()
    if effective_domain and effective_domain not in FREE_EMAIL_DOMAINS:
        factors.append(
            ScoreFactor(
                factor="Verified Corporate Domain",
                points=config.corporate_domain_points,
                reason=f"Corporate domain '{effective_domain}' verified (non-webmail).",
            )
        )

    if phone and company_name and job_title:
        factors.append(
            ScoreFactor(
                factor="Complete Profile",
                points=config.complete_profile_points,
                reason="Phone, company name, and job title are all populated.",
            )
        )

    total = min(100, sum(f.points for f in factors))
    tier: Literal["Hot", "Warm", "Nurture"]
    if total >= 75:
        tier = "Hot"
    elif total >= 45:
        tier = "Warm"
    else:
        tier = "Nurture"

    return total, tier, factors
