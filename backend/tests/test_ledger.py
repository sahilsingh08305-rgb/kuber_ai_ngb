def test_ledger_contact_and_entry_flow(client, auth_headers):
    # 1. Create a contact
    contact_res = client.post("/api/v1/ledger/contacts", json={
        "name": "Arjun Sharma",
        "phone": "+91 98765 43210",
        "email": "arjun@example.com",
        "relationship": "friend"
    }, headers=auth_headers)
    assert contact_res.status_code == 201
    contact = contact_res.json()
    assert contact["name"] == "Arjun Sharma"
    contact_id = contact["id"]

    # 2. Add entry: Gave 5000 to Arjun
    entry1_res = client.post("/api/v1/ledger/entries", json={
        "contact_id": contact_id,
        "amount": 5000.00,
        "entry_type": "gave",
        "description": "Lent for concert tickets",
        "date": "2026-11-01T12:00:00Z"
    }, headers=auth_headers)
    assert entry1_res.status_code == 201

    # Check contact balance: should be +5000 (Arjun owes user)
    c_check = client.get(f"/api/v1/ledger/contacts/{contact_id}", headers=auth_headers).json()
    assert float(c_check["net_balance"]) == 5000.00
    assert float(c_check["total_lent"]) == 5000.00

    # 3. Add entry: Received 2000 from Arjun
    entry2_res = client.post("/api/v1/ledger/entries", json={
        "contact_id": contact_id,
        "amount": 2000.00,
        "entry_type": "received",
        "description": "Partial return",
        "date": "2026-11-02T12:00:00Z"
    }, headers=auth_headers)
    assert entry2_res.status_code == 201

    c_check2 = client.get(f"/api/v1/ledger/contacts/{contact_id}", headers=auth_headers).json()
    # Net balance: 5000 - 2000 = 3000
    assert float(c_check2["net_balance"]) == 3000.00

    # 4. Attempt overpayment settlement (try to settle 4000 when only 3000 is owed)
    over_res = client.post("/api/v1/ledger/settle", json={
        "contact_id": contact_id,
        "amount": 4000.00,
        "date": "2026-11-03T12:00:00Z"
    }, headers=auth_headers)
    assert over_res.status_code == 422

    # 5. Settle remaining 3000 exactly
    settle_res = client.post("/api/v1/ledger/settle", json={
        "contact_id": contact_id,
        "amount": 3000.00,
        "date": "2026-11-03T12:00:00Z"
    }, headers=auth_headers)
    assert settle_res.status_code == 200

    # 6. Verify contact net balance is now exactly 0
    c_final = client.get(f"/api/v1/ledger/contacts/{contact_id}", headers=auth_headers).json()
    assert float(c_final["net_balance"]) == 0.00

