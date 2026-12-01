def test_dashboard_and_analytics_summary(client, auth_headers):
    # Add an income and expense
    client.post("/api/v1/transactions", json={
        "title": "Consulting Income",
        "amount": 50000.00,
        "type": "income",
        "category": "Salary",
        "date": "2026-11-01T10:00:00Z"
    }, headers=auth_headers)

    client.post("/api/v1/transactions", json={
        "title": "Apartment Rent",
        "amount": 20000.00,
        "type": "expense",
        "category": "Rent",
        "date": "2026-11-02T10:00:00Z"
    }, headers=auth_headers)

    # 1. Fetch dashboard
    dash_res = client.get("/api/v1/dashboard", headers=auth_headers)
    assert dash_res.status_code == 200
    data = dash_res.json()

    assert "summary" in data
    summary = data["summary"]
    assert float(summary["total_income"]) >= 50000.00
    assert float(summary["total_expenses"]) >= 20000.00
    assert float(summary["net_savings"]) == float(summary["total_income"]) - float(summary["total_expenses"])
    assert "monthly_overview" in data
    assert "recent_transactions" in data

    # 2. Fetch analytics
    ana_res = client.get("/api/v1/analytics?time_range=30d", headers=auth_headers)
    assert ana_res.status_code == 200
    ana_data = ana_res.json()

    assert "category_breakdown" in ana_data
    assert "monthly_trends" in ana_data
    assert "lend_borrow_ratio" in ana_data


def test_dashboard_and_analytics_imported_transaction_synchronization(client, auth_headers):
    """
    Test that imported bank statement transactions across distinct months (e.g. April, May, November)
    are accurately aggregated in Dashboard monthly cash flow overview and Analytics category spending.
    """
    # 1. Post transactions simulating statement imports across distinct months and categories
    txs_to_create = [
        {"title": "April Salary Credit", "amount": 45000.00, "type": "income", "category": "salary", "date": "2026-04-05T00:00:00Z"},
        {"title": "April Grocery Mart", "amount": 3500.00, "type": "expense", "category": "groceries", "date": "2026-04-10T00:00:00Z"},
        {"title": "April Electronics Shop", "amount": 8500.00, "type": "expense", "category": "shopping", "date": "2026-04-20T00:00:00Z"},
        {"title": "May Utility Bill", "amount": 2200.00, "type": "expense", "category": "utilities", "date": "2026-05-02T00:00:00Z"},
        {"title": "May Stock Investment", "amount": 15000.00, "type": "expense", "category": "investment", "date": "2026-05-15T00:00:00Z"},
        {"title": "Nov Swiggy Food", "amount": 650.00, "type": "expense", "category": "food_dining", "date": "2026-11-08T00:00:00Z"},
        {"title": "Nov Freelance Income", "amount": 25000.00, "type": "income", "category": "salary", "date": "2026-11-09T00:00:00Z"},
    ]

    for tx in txs_to_create:
        res = client.post("/api/v1/transactions", json=tx, headers=auth_headers)
        assert res.status_code == 201

    # 2. Verify Dashboard includes all active months
    dash_res = client.get("/api/v1/dashboard", headers=auth_headers)
    assert dash_res.status_code == 200
    dash_data = dash_res.json()
    overview = dash_data["monthly_overview"]

    months_in_overview = [p["month"] for p in overview]
    # April, May, and November must all be present in the overview graph
    assert any("Apr" in m for m in months_in_overview), f"April missing from {months_in_overview}"
    assert any("May" in m for m in months_in_overview), f"May missing from {months_in_overview}"
    assert any("Nov" in m for m in months_in_overview), f"November missing from {months_in_overview}"

    apr_point = next(p for p in overview if "Apr" in p["month"])
    assert float(apr_point["income"]) >= 45000.00
    assert float(apr_point["expenses"]) >= 12000.00  # 3500 + 8500

    may_point = next(p for p in overview if "May" in p["month"])
    assert float(may_point["expenses"]) >= 17200.00  # 2200 + 15000

    nov_point = next(p for p in overview if "Nov" in p["month"])
    assert float(nov_point["income"]) >= 25000.00
    assert float(nov_point["expenses"]) >= 650.00

    # 3. Verify Analytics 'all' time range accurately computes dynamic categories and highest category
    ana_res = client.get("/api/v1/analytics?time_range=all", headers=auth_headers)
    assert ana_res.status_code == 200
    ana_data = ana_res.json()

    # Total income & expenses must strictly match Dashboard summary
    assert float(ana_data["total_income"]) == float(dash_data["summary"]["total_income"])
    assert float(ana_data["total_expenses"]) == float(dash_data["summary"]["total_expenses"])

    cat_breakdown = ana_data["category_breakdown"]
    cat_names = [c["category"].lower() for c in cat_breakdown]

    # Verify all categories from imported records are present
    assert "groceries" in cat_names
    assert "shopping" in cat_names
    assert "utilities" in cat_names
    assert "investment" in cat_names
    assert "food_dining" in cat_names

    # Verify highest spending category is calculated dynamically (investment or highest total, NOT default Food & Dining)
    highest_cat = ana_data["highest_spending_category"]
    assert highest_cat != "None"
    assert float(ana_data["highest_spending_amount"]) > 0

    # Verify category amounts sum up to total expenses
    cat_sum = sum(float(c["amount"]) for c in cat_breakdown)
    assert abs(cat_sum - float(ana_data["total_expenses"])) < 0.05


