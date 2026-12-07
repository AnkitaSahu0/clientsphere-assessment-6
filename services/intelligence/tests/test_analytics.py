from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_sales_intelligence_excludes_closed_lost_and_computes_velocity():
    payload = {
        "stages": [
            {"id": "s1", "name": "Qualification", "position": 1, "probability": 20, "is_won": False, "is_lost": False},
            {"id": "s2", "name": "Proposal", "position": 2, "probability": 50, "is_won": False, "is_lost": False},
            {"id": "s3", "name": "Negotiation", "position": 3, "probability": 80, "is_won": False, "is_lost": False},
            {"id": "s4", "name": "Closed Won", "position": 4, "probability": 100, "is_won": True, "is_lost": False},
            {"id": "s5", "name": "Closed Lost", "position": 5, "probability": 0, "is_won": False, "is_lost": True},
        ],
        "opportunities": [
            {"id": "o1", "title": "Deal 1", "stage_id": "s2", "owner_id": "u1", "owner_name": "Priya", "amount": 100000, "created_at": "2026-11-01T00:00:00Z"},
            {"id": "o2", "title": "Deal 2", "stage_id": "s3", "owner_id": "u1", "owner_name": "Priya", "amount": 50000, "created_at": "2026-11-05T00:00:00Z"},
            {"id": "o3", "title": "Deal Won", "stage_id": "s4", "owner_id": "u2", "owner_name": "Marcus", "amount": 120000, "created_at": "2026-10-01T00:00:00Z", "closed_at": "2026-10-21T00:00:00Z"},
            {"id": "o4", "title": "Deal Lost", "stage_id": "s5", "owner_id": "u1", "owner_name": "Priya", "amount": 90000, "created_at": "2026-10-01T00:00:00Z", "closed_at": "2026-10-15T00:00:00Z"},
        ],
        "leads": [
            {"id": "l1", "full_name": "Rachel Kim", "company_name": "Stratos", "email": "r@stratos.com", "score": 88, "status": "qualified", "score_factors": [{"factor": "Exec", "points": 25}]},
            {"id": "l2", "full_name": "Converted Lead", "company_name": "Done", "email": "d@done.com", "score": 95, "status": "converted", "score_factors": []},
        ],
    }

    res = client.post("/api/v1/analytics/sales-intelligence", json=payload)
    assert res.status_code == 200
    data = res.json()

    forecast = data["forecast"]
    # Weighted open = 100k * 0.5 + 50k * 0.8 = 90k; Closed Won = 120k; Closed Lost = 90k excluded
    assert forecast["weighted_open_pipeline"] == 90000.0
    assert forecast["closed_won_revenue"] == 120000.0
    assert forecast["committed_pipeline"] == 50000.0
    assert forecast["closed_lost_excluded"] == 90000.0
    assert forecast["total_projected_revenue"] == 210000.0

    vel = data["sales_velocity"]
    assert vel["open_opportunities_count"] == 2
    assert vel["average_deal_value"] == 75000.0
    assert vel["win_rate_pct"] == 50.0
    assert vel["average_sales_cycle_days"] == 20.0
    assert vel["monthly_velocity"] > 0

    # Converted lead excluded from active lead priority queue
    assert len(data["lead_priorities"]) == 1
    assert data["lead_priorities"][0]["priority_tier"] == "Hot"


def test_methodology_endpoint():
    res = client.get("/api/v1/analytics/methodology")
    assert res.status_code == 200
    assert "sales_velocity" in res.json()["metrics"]
