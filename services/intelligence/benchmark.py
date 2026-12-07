"""Performance benchmark for Assessment 05: CSV lead processing & scoring."""
from __future__ import annotations

import time
from app.models.schemas import ExistingRecordRef, ScoringWeightConfig
from app.services.csv_processor import parse_csv_to_rows, process_lead_rows


def run_benchmark(num_rows: int = 1000) -> None:
    header = "first_name,last_name,email,phone,company_name,company_domain,job_title,industry,source,estimated_budget"
    lines = [header]
    for i in range(num_rows):
        lines.append(
            f"Alex{i},Mercer{i},alex.mercer{i}@enterprise{i % 50}.com,+1415555{i % 9000 + 1000:04d},"
            f"Enterprise {i % 50},enterprise{i % 50}.com,VP of Operations,SaaS,inbound_demo,{50000 + (i % 10) * 15000}"
        )
    csv_text = "\n".join(lines)
    existing = [
        ExistingRecordRef(
            id=f"existing-{j}",
            email=f"alex.mercer{j}@enterprise{j}.com",
            first_name=f"Alex{j}",
            last_name=f"Mercer{j}",
            company_name=f"Enterprise {j}",
        )
        for j in range(50)
    ]

    t0 = time.perf_counter()
    rows = parse_csv_to_rows(csv_text)
    result = process_lead_rows(rows, existing, ScoringWeightConfig())
    elapsed_ms = (time.perf_counter() - t0) * 1000

    print(
        f"Processed {result.report.total_rows} rows in {elapsed_ms:.2f} ms "
        f"({result.report.total_rows / (elapsed_ms / 1000):.0f} rows/sec) | "
        f"valid={result.report.valid_rows} duplicates={result.report.duplicate_rows}"
    )


if __name__ == "__main__":
    run_benchmark(1000)
