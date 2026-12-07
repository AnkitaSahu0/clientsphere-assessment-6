from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_and_ready():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert client.get("/ready").status_code == 200


def test_process_csv_normalization_dedup_and_scoring():
    csv_payload = "\n".join(
        [
            "first_name,last_name,email,phone,company_name,company_domain,job_title,industry,source,estimated_budget",
            "elena,rostova,Elena.Rostova@ApexFreight.com,(415) 555-0193,Apex Freight,https://www.apexfreight.com,VP of Supply Chain,Logistics,inbound_demo,$145000",
            "Elena,Rostova,elena.rostova@apexfreight.com,4155550193,Apex Freight,apexfreight.com,VP of Supply Chain,Logistics,inbound_demo,145000",
            "Bad,Row,not-an-email,12,Test,,Intern,Retail,cold,-100",
        ]
    )
    res = client.post(
        "/api/v1/leads/process-csv",
        json={
            "csv_content": csv_payload,
            "existing_records": [
                {
                    "id": "existing-1",
                    "email": "existing.lead@corp.com",
                    "first_name": "Existing",
                    "last_name": "Lead",
                    "company_name": "Corp",
                }
            ],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["report"]["total_rows"] == 3
    assert data["report"]["valid_rows"] == 2
    assert data["report"]["invalid_rows"] == 1
    assert data["report"]["duplicate_rows"] == 1

    first = data["rows"][0]
    assert first["valid"] is True
    assert first["normalized"]["email"] == "elena.rostova@apexfreight.com"
    assert first["normalized"]["phone"] == "+14155550193"
    assert first["normalized"]["company_domain"] == "apexfreight.com"
    assert first["score"] >= 85
    assert first["priority_tier"] == "Hot"
    assert len(first["score_factors"]) >= 4

    second = data["rows"][1]
    assert second["duplicate_candidates"][0]["match_type"] == "batch_duplicate_email"

    third = data["rows"][2]
    assert third["valid"] is False
    assert len(third["errors"]) == 3


def test_process_csv_invalid_empty_fails_safely():
    res = client.post("/api/v1/leads/process-csv", json={"csv_content": "first_name,email"})
    assert res.status_code == 400
    assert "zero data rows" in res.json()["detail"].lower()


def test_fuzzy_duplicate_against_existing_records():
    res = client.post(
        "/api/v1/leads/score",
        json={
            "leads": [
                {
                    "first_name": "Hannah",
                    "last_name": "Lindqvist",
                    "email": "hannah.new@northstarlogistics.com",
                    "company_name": "Northstar Logistics",
                    "job_title": "VP Operations",
                    "source": "webinar",
                    "estimated_budget": 120000,
                }
            ],
            "existing_records": [
                {
                    "id": "contact-1",
                    "email": "h.lindqvist@northstarlogistics.com",
                    "first_name": "Hannah",
                    "last_name": "Lindqvist",
                    "company_name": "Northstar Logistics",
                }
            ],
        },
    )
    assert res.status_code == 200
    row = res.json()["rows"][0]
    assert len(row["duplicate_candidates"]) == 1
    assert row["duplicate_candidates"][0]["match_type"] == "fuzzy_name_company"
