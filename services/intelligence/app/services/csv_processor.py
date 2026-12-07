from __future__ import annotations

import csv
import io
import re
import time
from difflib import SequenceMatcher

from app.models.schemas import (
    DuplicateCandidate,
    ExistingRecordRef,
    LeadInputRow,
    ProcessedLeadResult,
    ProcessLeadsResponse,
    ScoringWeightConfig,
    ValidationReport,
)
from app.services.lead_scorer import compute_lead_score

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def normalize_email(raw: str | None) -> str:
    return (raw or "").strip().lower()


def normalize_phone(raw: str | None) -> str | None:
    if not raw or not raw.strip():
        return None
    stripped = raw.strip()
    has_plus = stripped.startswith("+")
    digits = re.sub(r"\D", "", stripped)
    if len(digits) < 7 or len(digits) > 15:
        return None
    if has_plus:
        return f"+{digits}"
    if len(digits) == 10:
        return f"+1{digits}"
    return f"+{digits}"


def normalize_name(raw: str | None) -> str:
    cleaned = re.sub(r"\s+", " ", (raw or "").strip())
    return cleaned.title() if cleaned else ""


def normalize_domain(raw: str | None, email: str) -> str | None:
    candidate = (raw or "").strip().lower()
    candidate = re.sub(r"^https?://", "", candidate).split("/")[0]
    if candidate.startswith("www."):
        candidate = candidate[4:]
    if candidate:
        return candidate
    if "@" in email:
        return email.split("@", 1)[1].lower()
    return None


def parse_budget(raw: float | str | None) -> tuple[float | None, str | None]:
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return None, None
    if isinstance(raw, (int, float)):
        val = float(raw)
    else:
        cleaned = raw.strip().replace(",", "").replace("$", "")
        try:
            val = float(cleaned)
        except ValueError:
            return None, f"Invalid estimated_budget '{raw}'"
    if val < 0:
        return None, "estimated_budget cannot be negative"
    return val, None


def process_lead_rows(
    rows: list[LeadInputRow],
    existing_records: list[ExistingRecordRef],
    scoring_config: ScoringWeightConfig,
) -> ProcessLeadsResponse:
    started = time.perf_counter()

    existing_by_email: dict[str, ExistingRecordRef] = {
        normalize_email(rec.email): rec for rec in existing_records if rec.email
    }
    seen_batch_emails: dict[str, int] = {}
    error_summary: dict[str, int] = {}
    results: list[ProcessedLeadResult] = []
    valid_count = 0
    invalid_count = 0
    duplicate_count = 0

    def add_error(err_key: str, msg: str, bucket: list[str]) -> None:
        bucket.append(msg)
        error_summary[err_key] = error_summary.get(err_key, 0) + 1

    for idx, row in enumerate(rows, start=1):
        row_num = row.row_number or idx
        errors: list[str] = []

        first_name = normalize_name(row.first_name)
        last_name = normalize_name(row.last_name)
        email = normalize_email(row.email)
        phone_norm = normalize_phone(row.phone)
        company_name = re.sub(r"\s+", " ", (row.company_name or "").strip()) or None
        company_domain = normalize_domain(row.company_domain, email)
        job_title = re.sub(r"\s+", " ", (row.job_title or "").strip()) or None
        industry = re.sub(r"\s+", " ", (row.industry or "").strip()) or None
        source = (row.source or "csv_import").strip().lower().replace(" ", "_")
        budget, budget_err = parse_budget(row.estimated_budget)

        if not first_name:
            add_error("missing_first_name", "first_name is required", errors)
        if not last_name:
            add_error("missing_last_name", "last_name is required", errors)
        if not email or not EMAIL_REGEX.match(email):
            add_error("invalid_email", f"Invalid email '{row.email}'", errors)
        if row.phone and row.phone.strip() and phone_norm is None:
            add_error("invalid_phone", f"Invalid phone number '{row.phone}'", errors)
        if budget_err:
            add_error("invalid_budget", budget_err, errors)

        duplicates: list[DuplicateCandidate] = []
        if email:
            if email in existing_by_email:
                match = existing_by_email[email]
                duplicates.append(
                    DuplicateCandidate(
                        matched_id=match.id,
                        match_type="exact_email",
                        confidence=1.0,
                        matched_email=match.email,
                    )
                )
            elif email in seen_batch_emails:
                duplicates.append(
                    DuplicateCandidate(
                        matched_row_number=seen_batch_emails[email],
                        match_type="batch_duplicate_email",
                        confidence=1.0,
                        matched_email=email,
                    )
                )
            else:
                # Fuzzy name + company similarity check against existing records
                full_new = f"{first_name} {last_name}".strip().lower()
                comp_new = (company_name or "").lower()
                for rec in existing_records:
                    full_existing = f"{rec.first_name} {rec.last_name}".strip().lower()
                    if not full_new or not full_existing:
                        continue
                    name_sim = SequenceMatcher(None, full_new, full_existing).ratio()
                    comp_sim = (
                        SequenceMatcher(None, comp_new, rec.company_name.lower()).ratio()
                        if comp_new and rec.company_name
                        else 0.0
                    )
                    combined = round(0.65 * name_sim + 0.35 * comp_sim, 3)
                    if name_sim >= 0.85 and comp_sim >= 0.80:
                        duplicates.append(
                            DuplicateCandidate(
                                matched_id=rec.id,
                                match_type="fuzzy_name_company",
                                confidence=combined,
                                matched_email=rec.email,
                            )
                        )
                        break

            seen_batch_emails.setdefault(email, row_num)

        if duplicates:
            duplicate_count += 1

        is_valid = len(errors) == 0
        if is_valid:
            valid_count += 1
        else:
            invalid_count += 1

        score, tier, factors = compute_lead_score(
            email=email,
            phone=phone_norm,
            company_name=company_name,
            company_domain=company_domain,
            job_title=job_title,
            source=source,
            estimated_budget=budget,
            config=scoring_config,
        )

        results.append(
            ProcessedLeadResult(
                row_number=row_num,
                valid=is_valid,
                errors=errors,
                normalized={
                    "first_name": first_name,
                    "last_name": last_name,
                    "email": email,
                    "email_normalized": email,
                    "phone": phone_norm,
                    "phone_normalized": phone_norm,
                    "company_name": company_name,
                    "company_domain": company_domain,
                    "job_title": job_title,
                    "industry": industry,
                    "source": source,
                    "estimated_budget": budget,
                    "dedup_key": f"email:{email}" if email else "",
                },
                score=score,
                priority_tier=tier,
                score_factors=factors,
                duplicate_candidates=duplicates,
            )
        )

    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    return ProcessLeadsResponse(
        report=ValidationReport(
            total_rows=len(rows),
            valid_rows=valid_count,
            invalid_rows=invalid_count,
            duplicate_rows=duplicate_count,
            processing_ms=elapsed_ms,
            error_summary=error_summary,
        ),
        rows=results,
    )


def parse_csv_to_rows(csv_content: str) -> list[LeadInputRow]:
    reader = csv.DictReader(io.StringIO(csv_content.strip()))
    if not reader.fieldnames:
        raise ValueError("CSV file is missing a header row.")

    normalized_headers = {h: h.strip().lower().replace(" ", "_") for h in reader.fieldnames if h}
    rows: list[LeadInputRow] = []

    for idx, raw_row in enumerate(reader, start=1):
        mapped = {normalized_headers[k]: (v or "").strip() for k, v in raw_row.items() if k in normalized_headers}
        rows.append(
            LeadInputRow(
                row_number=idx,
                first_name=mapped.get("first_name", ""),
                last_name=mapped.get("last_name", ""),
                email=mapped.get("email", ""),
                phone=mapped.get("phone") or None,
                company_name=mapped.get("company_name") or mapped.get("company") or None,
                company_domain=mapped.get("company_domain") or mapped.get("domain") or None,
                job_title=mapped.get("job_title") or mapped.get("title") or None,
                industry=mapped.get("industry") or None,
                source=mapped.get("source") or "csv_import",
                estimated_budget=mapped.get("estimated_budget") or mapped.get("budget") or None,
            )
        )

    if not rows:
        raise ValueError("CSV contains headers but zero data rows.")
    return rows
