def test_lend_borrow_lifecycle_and_repayments(client, auth_headers):
    # 1. Create a loan record (User lends 10000 to Rohan)
    loan_payload = {
        "contact_name": "Rohan Mehra",
        "type": "lend",
        "principal_amount": 10000.00,
        "start_date": "2026-11-01T00:00:00Z",
        "due_date": "2026-12-01T00:00:00Z",
        "interest_rate": 0.0,
        "notes": "Laptop repair loan"
    }
    create_res = client.post("/api/v1/lend-borrow", json=loan_payload, headers=auth_headers)
    assert create_res.status_code == 201
    loan = create_res.json()
    loan_id = loan["id"]
    assert float(loan["principal_amount"]) == 10000.00
    assert float(loan["remaining_amount"]) == 10000.00
    assert loan["status"] == "active"

    # 2. Record partial repayment of 4000
    rep1_res = client.post(f"/api/v1/lend-borrow/{loan_id}/repayments", json={
        "amount": 4000.00,
        "date": "2026-11-15T00:00:00Z",
        "payment_method": "upi",
        "notes": "First installment"
    }, headers=auth_headers)
    assert rep1_res.status_code == 201

    # Verify updated loan state
    loan_after_rep1 = client.get(f"/api/v1/lend-borrow/{loan_id}", headers=auth_headers).json()
    assert float(loan_after_rep1["amount_paid"]) == 4000.00
    assert float(loan_after_rep1["remaining_amount"]) == 6000.00
    assert loan_after_rep1["status"] == "partially_paid"

    # 3. Attempt over-repayment (attempt 7000 when only 6000 is remaining)
    over_res = client.post(f"/api/v1/lend-borrow/{loan_id}/repayments", json={
        "amount": 7000.00,
        "date": "2026-11-20T00:00:00Z"
    }, headers=auth_headers)
    assert over_res.status_code == 422

    # 4. Complete remaining 6000
    rep2_res = client.post(f"/api/v1/lend-borrow/{loan_id}/repayments", json={
        "amount": 6000.00,
        "date": "2026-11-20T00:00:00Z"
    }, headers=auth_headers)
    assert rep2_res.status_code == 201

    # 5. Loan should now be marked "paid" with remaining 0
    loan_final = client.get(f"/api/v1/lend-borrow/{loan_id}", headers=auth_headers).json()
    assert float(loan_final["remaining_amount"]) == 0.00
    assert float(loan_final["amount_paid"]) == 10000.00
    assert loan_final["status"] == "paid"

