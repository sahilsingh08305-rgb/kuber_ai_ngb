def test_insights_and_forecast(client, auth_headers):
    # 1. Fetch insights
    res = client.get("/api/v1/insights", headers=auth_headers)
    assert res.status_code == 200
    insights = res.json()
    assert isinstance(insights, list)

    # 2. Fetch forecast
    forecast_res = client.get("/api/v1/insights/forecast", headers=auth_headers)
    assert forecast_res.status_code == 200
    forecast = forecast_res.json()
    assert "current_month_projected" in forecast
    assert "safe_daily_spend_limit" in forecast


def test_notifications_lifecycle(client, auth_headers):
    # 1. Fetch notifications
    res = client.get("/api/v1/notifications", headers=auth_headers)
    assert res.status_code == 200

    # 2. Mark all as read
    read_all = client.post("/api/v1/notifications/read-all", headers=auth_headers)
    assert read_all.status_code == 200


def test_due_date_system_notification_generation_with_decimal(client, auth_headers):
    from datetime import datetime, timezone, timedelta
    past_due = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat()
    start = (datetime.now(timezone.utc) - timedelta(days=20)).isoformat()

    # Create an overdue loan
    loan_res = client.post("/api/v1/lend-borrow", json={
        "contact_name": "Overdue Friend",
        "type": "lend",
        "principal_amount": "5000.00",
        "start_date": start,
        "due_date": past_due,
        "notes": "Testing overdue system alert"
    }, headers=auth_headers)
    assert loan_res.status_code == 201

    # Fetch notifications to trigger _generate_system_alerts
    notif_res = client.get("/api/v1/notifications", headers=auth_headers)
    assert notif_res.status_code == 200
    notifs = notif_res.json()
    due_alerts = [n for n in notifs if "Overdue Friend" in n["title"]]
    assert len(due_alerts) >= 1
    assert "₹5,000.00" in due_alerts[0]["message"]


def test_password_change_validation(client, auth_headers):
    # 1. Incorrect current password
    bad_pass = client.post("/api/v1/settings/change-password", json={
        "current_password": "WrongPassword123!",
        "new_password": "NewSecretPassword123!"
    }, headers=auth_headers)
    assert bad_pass.status_code == 422

    # 2. Short new password (< 8 chars)
    short_pass = client.post("/api/v1/settings/change-password", json={
        "current_password": "SecurePassword123!",
        "new_password": "short"
    }, headers=auth_headers)
    assert short_pass.status_code == 422

    # 3. Successful password change
    good_pass = client.post("/api/v1/settings/change-password", json={
        "current_password": "SecurePassword123!",
        "new_password": "UpdatedPassword123!"
    }, headers=auth_headers)
    assert good_pass.status_code == 200

    # 4. Revert password back for test harness continuity
    revert_pass = client.post("/api/v1/settings/change-password", json={
        "current_password": "UpdatedPassword123!",
        "new_password": "SecurePassword123!"
    }, headers=auth_headers)
    assert revert_pass.status_code == 200


def test_unauthorized_endpoints_access(client):
    endpoints = [
        "/api/v1/dashboard",
        "/api/v1/transactions",
        "/api/v1/budgets",
        "/api/v1/ledger/contacts",
        "/api/v1/lend-borrow",
        "/api/v1/notifications",
        "/api/v1/settings/preferences",
    ]
    for ep in endpoints:
        res = client.get(ep)
        assert res.status_code == 401


def test_settings_preferences_and_export(client, auth_headers):
    # 1. Get preferences
    pref_res = client.get("/api/v1/settings/preferences", headers=auth_headers)
    assert pref_res.status_code == 200
    prefs = pref_res.json()
    assert prefs["currency"] == "INR"

    # 2. Update preferences
    update_res = client.patch("/api/v1/settings/preferences", json={
        "currency": "USD",
        "theme": "dark"
    }, headers=auth_headers)
    assert update_res.status_code == 200
    assert update_res.json()["currency"] == "USD"
    assert update_res.json()["theme"] == "dark"

    # 3. Update profile
    profile_res = client.patch("/api/v1/settings/profile", json={
        "full_name": "Updated Name",
        "phone_number": "+91 99999 88888"
    }, headers=auth_headers)
    assert profile_res.status_code == 200
    assert profile_res.json()["full_name"] == "Updated Name"

    # 4. Get active sessions
    sess_res = client.get("/api/v1/settings/sessions", headers=auth_headers)
    assert sess_res.status_code == 200
    sessions = sess_res.json()
    assert len(sessions) >= 1

    # 5. Export JSON data
    export_json = client.get("/api/v1/settings/export?format=json", headers=auth_headers)
    assert export_json.status_code == 200
    assert export_json.headers["content-type"] == "application/json"
    assert "kuber_financial_backup" in export_json.headers["content-disposition"]

    # 6. Export CSV data
    export_csv = client.get("/api/v1/settings/export?format=csv", headers=auth_headers)
    assert export_csv.status_code == 200
    assert "text/csv" in export_csv.headers["content-type"]

