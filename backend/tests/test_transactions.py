def test_create_and_get_transaction(client, auth_headers):
    payload = {
        "title": "Monthly Salary",
        "amount": 75000.00,
        "type": "income",
        "category": "Salary",
        "payment_method": "bank_transfer",
        "date": "2026-11-01T10:00:00Z",
        "notes": "Direct bank deposit"
    }
    create_res = client.post("/api/v1/transactions", json=payload, headers=auth_headers)
    assert create_res.status_code == 201
    created_tx = create_res.json()
    assert created_tx["title"] == "Monthly Salary"
    assert float(created_tx["amount"]) == 75000.00
    assert created_tx["type"] == "income"

    tx_id = created_tx["id"]

    # Get single transaction
    get_res = client.get(f"/api/v1/transactions/{tx_id}", headers=auth_headers)
    assert get_res.status_code == 200
    assert get_res.json()["id"] == tx_id


def test_transaction_list_and_filters(client, auth_headers):
    # Add an expense
    client.post("/api/v1/transactions", json={
        "title": "Grocery Shopping",
        "amount": 2500.50,
        "type": "expense",
        "category": "Groceries",
        "payment_method": "upi",
        "date": "2026-11-02T15:30:00Z"
    }, headers=auth_headers)

    res = client.get("/api/v1/transactions", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "transactions" in data
    assert "total" in data
    assert data["total"] >= 1

    # Filter by type=expense
    res_filtered = client.get("/api/v1/transactions?type=expense", headers=auth_headers)
    assert res_filtered.status_code == 200
    for item in res_filtered.json()["transactions"]:
        assert item["type"] == "expense"


def test_update_and_delete_transaction(client, auth_headers):
    tx = client.post("/api/v1/transactions", json={
        "title": "Dinner with friends",
        "amount": 1200.00,
        "type": "expense",
        "category": "Dining",
        "payment_method": "upi",
        "date": "2026-11-03T20:00:00Z"
    }, headers=auth_headers).json()

    tx_id = tx["id"]

    # Update
    update_res = client.put(f"/api/v1/transactions/{tx_id}", json={
        "title": "Dinner with team",
        "amount": 1500.00
    }, headers=auth_headers)
    assert update_res.status_code == 200
    assert update_res.json()["title"] == "Dinner with team"
    assert float(update_res.json()["amount"]) == 1500.00

    # Delete
    del_res = client.delete(f"/api/v1/transactions/{tx_id}", headers=auth_headers)
    assert del_res.status_code == 200

    # Verify 404 after delete
    get_after = client.get(f"/api/v1/transactions/{tx_id}", headers=auth_headers)
    assert get_after.status_code == 404


def test_transaction_reject_zero_or_negative_amount(client, auth_headers):
    res = client.post("/api/v1/transactions", json={
        "title": "Invalid Amount",
        "amount": -50.00,
        "type": "expense",
        "category": "Other",
        "date": "2026-11-01T10:00:00Z"
    }, headers=auth_headers)
    assert res.status_code in (400, 422)


def test_user_data_isolation(client, auth_headers):
    # 1. User 1 creates a private transaction
    tx_res = client.post("/api/v1/transactions", json={
        "title": "Confidential User 1 Expense",
        "amount": 9999.00,
        "type": "expense",
        "category": "Investment",
        "date": "2026-11-04T10:00:00Z"
    }, headers=auth_headers)
    assert tx_res.status_code == 201
    user1_tx_id = tx_res.json()["id"]

    # 2. Register and login User 2
    u2_res = client.post("/api/v1/auth/register", json={
        "email": "user2_isolated@kuber.ai",
        "password": "Password123!",
        "full_name": "Second User",
        "currency": "INR"
    })
    assert u2_res.status_code == 201
    u2_token = u2_res.json()["access_token"]
    u2_headers = {"Authorization": f"Bearer {u2_token}"}

    # 3. User 2 tries to GET User 1's transaction -> Expect 404 (Not Found / Isolated)
    get_res = client.get(f"/api/v1/transactions/{user1_tx_id}", headers=u2_headers)
    assert get_res.status_code == 404

    # 4. User 2 tries to DELETE User 1's transaction -> Expect 404
    del_res = client.delete(f"/api/v1/transactions/{user1_tx_id}", headers=u2_headers)
    assert del_res.status_code == 404

    # 5. User 2's transaction list does NOT contain User 1's transaction
    u2_list = client.get("/api/v1/transactions", headers=u2_headers).json()
    assert all(t["id"] != user1_tx_id for t in u2_list["transactions"])


def test_transaction_update_full_fields_and_decimal_precision(client, auth_headers):
    """Test updating all supported fields and preserving exact Decimal precision."""
    create_res = client.post(
        "/api/v1/transactions",
        json={
            "title": "Initial Electric Bill",
            "amount": 1250.50,
            "type": "expense",
            "category": "utilities",
            "payment_method": "upi",
            "date": "2026-11-05T10:00:00Z",
            "notes": "BESCOM power bill",
        },
        headers=auth_headers,
    )
    assert create_res.status_code == 201
    tx_id = create_res.json()["id"]

    # Update all editable fields
    update_res = client.put(
        f"/api/v1/transactions/{tx_id}",
        json={
            "title": "Updated Electric & Solar Bill",
            "amount": 2345.67,
            "type": "expense",
            "category": "utilities",
            "payment_method": "bank_transfer",
            "date": "2026-11-06T12:00:00Z",
            "notes": "Revised after solar credit adjustment",
            "tags": ["utility", "green_energy"],
        },
        headers=auth_headers,
    )
    assert update_res.status_code == 200
    updated = update_res.json()
    assert updated["title"] == "Updated Electric & Solar Bill"
    assert float(updated["amount"]) == 2345.67
    assert updated["payment_method"] == "bank_transfer"
    assert updated["notes"] == "Revised after solar credit adjustment"
    assert "utility" in updated["tags"]


def test_transaction_update_rejects_invalid_amount(client, auth_headers):
    """Test update rejects zero and negative amounts."""
    create_res = client.post(
        "/api/v1/transactions",
        json={
            "title": "Valid Food",
            "amount": 500.00,
            "type": "expense",
            "category": "food_dining",
            "date": "2026-11-01T12:00:00Z",
        },
        headers=auth_headers,
    )
    tx_id = create_res.json()["id"]

    # Zero amount
    res_zero = client.put(
        f"/api/v1/transactions/{tx_id}",
        json={"amount": 0.00},
        headers=auth_headers,
    )
    assert res_zero.status_code in (400, 422)

    # Negative amount
    res_neg = client.put(
        f"/api/v1/transactions/{tx_id}",
        json={"amount": -150.00},
        headers=auth_headers,
    )
    assert res_neg.status_code in (400, 422)


def test_transaction_update_not_found(client, auth_headers):
    """Test 404 returned when updating non-existent transaction."""
    import uuid
    fake_id = str(uuid.uuid4())
    res = client.put(
        f"/api/v1/transactions/{fake_id}",
        json={"title": "Ghost Transaction"},
        headers=auth_headers,
    )
    assert res.status_code == 404


def test_transaction_cross_user_update_rejection(client, auth_headers):
    """Test user isolation: User B cannot update User A's transaction."""
    # User A creates transaction
    tx_res = client.post(
        "/api/v1/transactions",
        json={
            "title": "User A Private Expense",
            "amount": 5000.00,
            "type": "expense",
            "category": "shopping",
            "date": "2026-11-05T10:00:00Z",
        },
        headers=auth_headers,
    )
    tx_id = tx_res.json()["id"]

    # Register User B
    import uuid
    u2_email = f"user_b_{uuid.uuid4().hex[:6]}@kuber.ai"
    u2_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": u2_email,
            "password": "Password123!",
            "full_name": "User B",
        },
    )
    u2_headers = {"Authorization": f"Bearer {u2_res.json()['access_token']}"}

    # User B tries to update User A's transaction -> Expect 404
    update_res = client.put(
        f"/api/v1/transactions/{tx_id}",
        json={"title": "Hacked Title"},
        headers=u2_headers,
    )
    assert update_res.status_code == 404

    # Verify User A's record remains unmodified
    get_res = client.get(f"/api/v1/transactions/{tx_id}", headers=auth_headers)
    assert get_res.json()["title"] == "User A Private Expense"


def test_dashboard_calculations_after_transaction_update(client, auth_headers):
    """Test dashboard calculations dynamically reflect edited transaction amounts."""
    # 1. Get baseline dashboard summary
    d1 = client.get("/api/v1/dashboard", headers=auth_headers).json()
    base_expense = float(d1["summary"]["total_expenses"])

    # 2. Add an expense of 1000
    tx_res = client.post(
        "/api/v1/transactions",
        json={
            "title": "Gym Membership",
            "amount": 1000.00,
            "type": "expense",
            "category": "health_medical",
            "date": "2026-11-07T08:00:00Z",
        },
        headers=auth_headers,
    )
    tx_id = tx_res.json()["id"]

    d2 = client.get("/api/v1/dashboard", headers=auth_headers).json()
    assert float(d2["summary"]["total_expenses"]) == base_expense + 1000.00

    # 3. Update expense to 2500.00 (+1500 increase)
    update_res = client.put(
        f"/api/v1/transactions/{tx_id}",
        json={"amount": 2500.00},
        headers=auth_headers,
    )
    assert update_res.status_code == 200

    d3 = client.get("/api/v1/dashboard", headers=auth_headers).json()
    assert float(d3["summary"]["total_expenses"]) == base_expense + 2500.00


def test_transaction_sorting_backend(client, auth_headers):
    """Test backend sorting by date, amount, and title."""
    client.post("/api/v1/transactions", json={"title": "Apple Purchase", "amount": 100.00, "type": "expense", "category": "shopping", "date": "2026-11-01T10:00:00Z"}, headers=auth_headers)
    client.post("/api/v1/transactions", json={"title": "Zebra Zoo Ticket", "amount": 900.00, "type": "expense", "category": "entertainment", "date": "2026-11-03T10:00:00Z"}, headers=auth_headers)
    client.post("/api/v1/transactions", json={"title": "Mango Juice", "amount": 50.00, "type": "expense", "category": "food_dining", "date": "2026-11-02T10:00:00Z"}, headers=auth_headers)

    # Sort by amount descending
    res_amt_desc = client.get("/api/v1/transactions?sort_by=amount&sort_order=desc", headers=auth_headers).json()["transactions"]
    amounts = [float(t["amount"]) for t in res_amt_desc]
    assert amounts == sorted(amounts, reverse=True)

    # Sort by amount ascending
    res_amt_asc = client.get("/api/v1/transactions?sort_by=amount&sort_order=asc", headers=auth_headers).json()["transactions"]
    amounts_asc = [float(t["amount"]) for t in res_amt_asc]
    assert amounts_asc == sorted(amounts_asc)

    # Sort by title ascending (A-Z)
    res_title_asc = client.get("/api/v1/transactions?sort_by=title&sort_order=asc", headers=auth_headers).json()["transactions"]
    titles_asc = [t["title"].lower() for t in res_title_asc]
    assert titles_asc == sorted(titles_asc)


def test_transaction_pagination_and_metadata(client, auth_headers):
    """Test pagination metadata and page slicing."""
    res_page_1 = client.get("/api/v1/transactions?page=1&limit=2", headers=auth_headers)
    assert res_page_1.status_code == 200
    data_1 = res_page_1.json()
    assert "page" in data_1
    assert "limit" in data_1
    assert "total_pages" in data_1
    assert data_1["page"] == 1
    assert data_1["limit"] == 2
    assert len(data_1["transactions"]) <= 2

    if data_1["total"] > 2:
        res_page_2 = client.get("/api/v1/transactions?page=2&limit=2", headers=auth_headers)
        data_2 = res_page_2.json()
        assert data_2["page"] == 2
        # Verify page 1 and page 2 items are distinct
        p1_ids = {t["id"] for t in data_1["transactions"]}
        p2_ids = {t["id"] for t in data_2["transactions"]}
        assert p1_ids.isdisjoint(p2_ids)


def test_transaction_combined_filters_and_payment_method(client, auth_headers):
    """Test filtering by payment method and combined search/category."""
    client.post(
        "/api/v1/transactions",
        json={
            "title": "Cash Grocery Quick Mart",
            "amount": 350.00,
            "type": "expense",
            "category": "groceries",
            "payment_method": "cash",
            "date": "2026-11-04T12:00:00Z",
        },
        headers=auth_headers,
    )
    client.post(
        "/api/v1/transactions",
        json={
            "title": "UPI Grocery Super Market",
            "amount": 750.00,
            "type": "expense",
            "category": "groceries",
            "payment_method": "upi",
            "date": "2026-11-04T14:00:00Z",
        },
        headers=auth_headers,
    )

    # Filter payment_method=cash
    res_cash = client.get(
        "/api/v1/transactions?payment_method=cash&category=groceries",
        headers=auth_headers,
    ).json()
    assert len(res_cash["transactions"]) >= 1
    for t in res_cash["transactions"]:
        assert t["payment_method"] == "cash"
        assert t["category"] == "groceries"


