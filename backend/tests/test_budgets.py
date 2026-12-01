from datetime import datetime, timezone

def test_budget_creation_and_spending_calculation(client, auth_headers):
    # 1. Create a dining budget with 6000 limit
    budget_res = client.post("/api/v1/budgets", json={
        "category": "Dining",
        "name": "Dining & Cafes",
        "limit_amount": 6000.00,
        "period": "monthly",
        "alert_threshold": 80
    }, headers=auth_headers)
    assert budget_res.status_code == 201
    budget = budget_res.json()
    budget_id = budget["id"]
    assert float(budget["limit_amount"]) == 6000.00
    assert float(budget["spent_amount"]) == 0.00
    assert float(budget["remaining_amount"]) == 6000.00
    assert budget["is_exceeded"] is False

    # 2. Add an expense in the Dining category within the current month
    now_iso = datetime.now(timezone.utc).isoformat()
    client.post("/api/v1/transactions", json={
        "title": "Bistro lunch",
        "amount": 2500.00,
        "type": "expense",
        "category": "Dining",
        "date": now_iso
    }, headers=auth_headers)

    # 3. Retrieve budget again: spent_amount should now be 2500, remaining 3500
    budgets_list = client.get("/api/v1/budgets", headers=auth_headers).json()
    matched = next((b for b in budgets_list if b["id"] == budget_id), None)
    assert matched is not None
    assert float(matched["spent_amount"]) == 2500.00
    assert float(matched["remaining_amount"]) == 3500.00
    assert matched["is_exceeded"] is False

    # 4. Update budget limit to 2000 (spent is 2500 -> is_exceeded becomes True)
    update_res = client.put(f"/api/v1/budgets/{budget_id}", json={
        "limit_amount": 2000.00
    }, headers=auth_headers)
    assert update_res.status_code == 200
    assert update_res.json()["is_exceeded"] is True
    assert float(update_res.json()["remaining_amount"]) == 0.00

    # 5. Delete budget
    del_res = client.delete(f"/api/v1/budgets/{budget_id}", headers=auth_headers)
    assert del_res.status_code == 200

