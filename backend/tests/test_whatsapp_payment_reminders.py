import pytest
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from app.services.lend_borrow_service import LendBorrowService


def test_phone_number_normalization_rules():
    """Verify Indian phone normalization, country code deduplication, and invalid patterns."""
    # 1. 10-digit standard Indian mobile
    phone, err = LendBorrowService.normalize_phone_number("9876543210")
    assert err is None
    assert phone == "919876543210"

    # 2. Indian mobile with +91 and spaces/hyphens
    phone, err = LendBorrowService.normalize_phone_number("+91 98765-43210")
    assert err is None
    assert phone == "919876543210"

    # 3. Indian mobile with leading 0 (trunk code)
    phone, err = LendBorrowService.normalize_phone_number("09876543210")
    assert err is None
    assert phone == "919876543210"

    # 4. Number already has 91 country code without +
    phone, err = LendBorrowService.normalize_phone_number("919876543210")
    assert err is None
    assert phone == "919876543210"  # Must not duplicate as 91919876543210

    # 5. International E.164 number
    phone, err = LendBorrowService.normalize_phone_number("+1 (555) 234-5678")
    assert err is None
    assert phone == "15552345678"

    # 6. Missing / None / Empty
    phone, err = LendBorrowService.normalize_phone_number(None)
    assert phone is None
    assert "No phone number" in err

    phone, err = LendBorrowService.normalize_phone_number("   ")
    assert phone is None

    # 7. Invalid short string or repeating dummy
    phone, err = LendBorrowService.normalize_phone_number("12345")
    assert phone is None
    assert "valid" in err.lower()

    phone, err = LendBorrowService.normalize_phone_number("0000000000")
    assert phone is None


def test_whatsapp_reminder_lifecycle_and_calculations(client, auth_headers):
    """
    Test end-to-end reminder flow:
    - Contact phone linking
    - Correct outstanding amount after partial repayments
    - WhatsApp URL generation and encoding
    - Preview creates zero history records
    - Explicit confirmation creates exactly one record
    - Over-repayment and full repayment disables reminders
    - Preserves reminder history across subsequent repayments
    """
    # 1. Create a contact with a valid Indian phone number
    contact_payload = {
        "name": "Amit Sharma",
        "phone": "+91 98200 11223",
        "email": "amit.sharma@example.com",
        "relationship": "friend"
    }
    contact_res = client.post("/api/v1/ledger/contacts", json=contact_payload, headers=auth_headers)
    assert contact_res.status_code == 201
    contact = contact_res.json()
    contact_id = contact["id"]

    # 2. Create a lending contract (User lends ₹5,000 to Amit)
    loan_payload = {
        "contact_id": contact_id,
        "contact_name": "Amit Sharma",
        "type": "lend",
        "principal_amount": 5000.00,
        "start_date": "2026-11-01T00:00:00Z",
        "due_date": "2026-11-30T00:00:00Z",
        "interest_rate": 0.0,
        "notes": "Weekend trip advance"
    }
    loan_res = client.post("/api/v1/lend-borrow", json=loan_payload, headers=auth_headers)
    assert loan_res.status_code == 201
    loan = loan_res.json()
    loan_id = loan["id"]
    assert float(loan["remaining_amount"]) == 5000.00

    # 3. Record partial repayment of ₹2,000 -> Outstanding is ₹3,000
    rep_res = client.post(f"/api/v1/lend-borrow/{loan_id}/repayments", json={
        "amount": 2000.00,
        "date": "2026-11-15T00:00:00Z",
        "payment_method": "upi",
        "notes": "First partial payment"
    }, headers=auth_headers)
    assert rep_res.status_code == 201

    # 4. Preview WhatsApp Reminder
    preview_res = client.get(f"/api/v1/lend-borrow/{loan_id}/reminder-preview", headers=auth_headers)
    assert preview_res.status_code == 200
    preview = preview_res.json()

    assert preview["loan_id"] == loan_id
    assert preview["contact_name"] == "Amit Sharma"
    assert preview["contact_phone"] == "919820011223"
    assert preview["has_valid_phone"] is True
    assert preview["can_send_reminder"] is True
    assert preview["is_fully_repaid"] is False
    assert float(preview["outstanding_amount"]) == 3000.00  # Must be latest outstanding, not 5000!

    # Verify message contents and click-to-chat URL
    msg = preview["default_message"]
    assert "Amit Sharma" in msg
    assert "₹3,000" in msg
    assert "30 November 2026" in msg
    assert "Please let me know when you can make the repayment" in msg

    wa_url = preview["whatsapp_url"]
    assert wa_url.startswith("https://wa.me/919820011223?text=")

    # 5. Verify that preview did NOT create any reminder history records
    history_res = client.get(f"/api/v1/lend-borrow/{loan_id}/reminders", headers=auth_headers)
    assert history_res.status_code == 200
    assert len(history_res.json()) == 0

    # 6. User edits message and confirms reminder sent
    custom_msg = f"Hi Amit, please clear the remaining ₹3,000 when free. Cheers!"
    confirm_res = client.post(f"/api/v1/lend-borrow/{loan_id}/reminders/confirm", json={
        "message": custom_msg,
        "phone": preview["contact_phone"],
        "idempotency_key": "idem_test_01"
    }, headers=auth_headers)
    assert confirm_res.status_code == 201
    reminder_record = confirm_res.json()
    assert reminder_record["loan_id"] == loan_id
    assert float(reminder_record["amount"]) == 3000.00
    assert reminder_record["message"] == custom_msg
    assert reminder_record["status"] == "user_confirmed_sent"
    assert reminder_record["channel"] == "whatsapp"

    # 7. Check that exactly 1 reminder is in history now
    history_res2 = client.get(f"/api/v1/lend-borrow/{loan_id}/reminders", headers=auth_headers)
    assert history_res2.status_code == 200
    history_list = history_res2.json()
    assert len(history_list) == 1
    assert history_list[0]["id"] == reminder_record["id"]

    # 8. Duplicate confirmation prevention via idempotency key
    dup_res = client.post(f"/api/v1/lend-borrow/{loan_id}/reminders/confirm", json={
        "message": custom_msg,
        "phone": preview["contact_phone"],
        "idempotency_key": "idem_test_01"
    }, headers=auth_headers)
    assert dup_res.status_code == 201
    assert dup_res.json()["id"] == reminder_record["id"]
    # Still only 1 record
    history_res3 = client.get(f"/api/v1/lend-borrow/{loan_id}/reminders", headers=auth_headers)
    assert len(history_res3.json()) == 1

    # 9. Record full remaining payment of ₹3,000 -> Loan becomes fully paid
    rep2_res = client.post(f"/api/v1/lend-borrow/{loan_id}/repayments", json={
        "amount": 3000.00,
        "date": "2026-11-20T00:00:00Z",
        "payment_method": "upi",
        "notes": "Final settlement"
    }, headers=auth_headers)
    assert rep2_res.status_code == 201

    # Verify reminder history is PRESERVED after repayment
    history_after_full = client.get(f"/api/v1/lend-borrow/{loan_id}/reminders", headers=auth_headers).json()
    assert len(history_after_full) == 1

    # 10. Preview on fully repaid loan must indicate disabled / cannot send
    preview_fully_paid = client.get(f"/api/v1/lend-borrow/{loan_id}/reminder-preview", headers=auth_headers).json()
    assert preview_fully_paid["is_fully_repaid"] is True
    assert preview_fully_paid["can_send_reminder"] is False
    assert float(preview_fully_paid["outstanding_amount"]) == 0.00

    # 11. Attempting to confirm a reminder on fully paid loan must be rejected (422)
    blocked_confirm = client.post(f"/api/v1/lend-borrow/{loan_id}/reminders/confirm", json={
        "message": "Hey please pay",
    }, headers=auth_headers)
    assert blocked_confirm.status_code == 422


def test_reminder_borrow_type_disallowed(client, auth_headers):
    """Ensure borrow records (where user owes money) cannot send payment reminders."""
    borrow_payload = {
        "contact_name": "Suresh Raina",
        "type": "borrow",
        "principal_amount": 2500.00,
        "start_date": "2026-11-01T00:00:00Z",
        "due_date": "2026-12-01T00:00:00Z",
    }
    res = client.post("/api/v1/lend-borrow", json=borrow_payload, headers=auth_headers)
    assert res.status_code == 201
    loan_id = res.json()["id"]

    # Preview
    preview = client.get(f"/api/v1/lend-borrow/{loan_id}/reminder-preview", headers=auth_headers).json()
    assert preview["can_send_reminder"] is False

    # Confirm
    blocked = client.post(f"/api/v1/lend-borrow/{loan_id}/reminders/confirm", json={
        "message": "Please pay me",
    }, headers=auth_headers)
    assert blocked.status_code == 422


def test_reminder_missing_contact_phone_graceful_handling(client, auth_headers):
    """A contact without a saved phone number should indicate missing phone gracefully without crashing."""
    loan_payload = {
        "contact_name": "Pooja Hegde",
        "type": "lend",
        "principal_amount": 1500.00,
        "start_date": "2026-11-01T00:00:00Z",
        "due_date": "2026-11-25T00:00:00Z",
    }
    res = client.post("/api/v1/lend-borrow", json=loan_payload, headers=auth_headers)
    assert res.status_code == 201
    loan_id = res.json()["id"]

    preview = client.get(f"/api/v1/lend-borrow/{loan_id}/reminder-preview", headers=auth_headers).json()
    assert preview["has_valid_phone"] is False
    assert preview["can_send_reminder"] is False
    assert preview["whatsapp_url"] is None
    assert "No phone number saved" in (preview["phone_validation_error"] or "")


def test_reminder_cross_user_isolation(client, auth_headers):
    """Ensure user B cannot preview or confirm reminders for User A's lending records."""
    # User A creates a loan
    loan_payload = {
        "contact_name": "Tanmay Bhat",
        "type": "lend",
        "principal_amount": 7500.00,
        "start_date": "2026-11-01T00:00:00Z",
        "due_date": "2026-11-20T00:00:00Z",
    }
    loan_a = client.post("/api/v1/lend-borrow", json=loan_payload, headers=auth_headers).json()
    loan_id = loan_a["id"]

    # Register and authenticate User B
    reg_b = client.post("/api/v1/auth/register", json={
        "email": "userb_reminder@kuber.ai",
        "password": "Password123!",
        "full_name": "User B"
    }).json()
    headers_b = {"Authorization": f"Bearer {reg_b['access_token']}"}

    # User B attempts to access User A's loan reminder preview
    preview_b = client.get(f"/api/v1/lend-borrow/{loan_id}/reminder-preview", headers=headers_b)
    assert preview_b.status_code == 404

    # User B attempts to confirm a reminder on User A's loan
    confirm_b = client.post(f"/api/v1/lend-borrow/{loan_id}/reminders/confirm", json={
        "message": "Pay me",
    }, headers=headers_b)
    assert confirm_b.status_code == 404

