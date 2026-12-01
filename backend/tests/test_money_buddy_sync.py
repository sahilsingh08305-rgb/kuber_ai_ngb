import pytest
import uuid
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from app.models.user import User
from app.models.transaction import Transaction
from app.models.budget import Budget
from app.models.lend_borrow import LendBorrowRecord, RepaymentRecord
from app.models.contact import Contact
from app.models.ledger import LedgerEntry
from app.services.ai_service import AIService
from app.services.dashboard_service import DashboardService
from app.services.analytics_service import AnalyticsService


@pytest.fixture
def sync_test_user(db_session):
    user = User(
        email=f"mb_sync_{uuid.uuid4().hex[:8]}@kuber.ai",
        full_name="Money Buddy Sync Tester",
        hashed_password="hashed_pwd_placeholder",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_money_buddy_financial_context_sync_with_dashboard_and_analytics(db_session, sync_test_user):
    user_id = sync_test_user.id
    now = datetime.now(timezone.utc)

    # Add diverse transactions with types 'income', 'credit', 'expense', 'debit'
    tx1 = Transaction(
        user_id=user_id,
        title="Salary Direct Deposit",
        amount=Decimal("50000.00"),
        type="income",
        category="salary",
        date=now - timedelta(days=20),
    )
    tx2 = Transaction(
        user_id=user_id,
        title="Bank Interest Credit",
        amount=Decimal("1225.00"),
        type="credit",
        category="investment",
        date=now - timedelta(days=10),
    )
    tx3 = Transaction(
        user_id=user_id,
        title="Supermarket Groceries",
        amount=Decimal("4500.00"),
        type="expense",
        category="groceries",
        date=now - timedelta(days=15),
    )
    tx4 = Transaction(
        user_id=user_id,
        title="Electricity Bill Debit",
        amount=Decimal("2200.00"),
        type="debit",
        category="utilities",
        date=now - timedelta(days=5),
    )
    tx5 = Transaction(
        user_id=user_id,
        title="Dining Out with Friends",
        amount=Decimal("1300.00"),
        type="expense",
        category="food_dining",
        date=now - timedelta(days=2),
    )
    db_session.add_all([tx1, tx2, tx3, tx4, tx5])
    db_session.commit()

    # Query Dashboard, Analytics, and Money Buddy context
    dash_data = DashboardService.get_dashboard_data(db_session, user_id)
    dash_summary = dash_data.summary
    analytics_summary = AnalyticsService.get_analytics(db_session, user_id, time_range="all")
    mb_context = AIService.get_financial_context(db_session, user_id)

    expected_income = Decimal("51225.00")
    expected_expense = Decimal("8000.00")
    expected_balance = Decimal("43225.00")
    expected_savings_rate = Decimal(round((expected_balance / expected_income) * 100, 1))

    # Assert 100% exact parity across all three services
    assert mb_context["total_income"] == expected_income
    assert mb_context["total_expenses"] == expected_expense
    assert mb_context["net_balance"] == expected_balance
    assert mb_context["savings_rate"] == expected_savings_rate
    assert mb_context["transaction_count"] == 5

    assert dash_summary.total_income == expected_income
    assert dash_summary.total_expenses == expected_expense
    assert dash_summary.total_balance == expected_balance
    assert dash_summary.savings_rate == expected_savings_rate

    assert analytics_summary.total_income == expected_income
    assert analytics_summary.total_expenses == expected_expense
    assert (analytics_summary.total_income - analytics_summary.total_expenses) == expected_balance
    assert analytics_summary.savings_rate == expected_savings_rate

    # Verify category aggregation includes both 'expense' and 'debit'
    cats = {c["category"]: c["amount"] for c in mb_context["top_categories"]}
    assert cats["groceries"] == Decimal("4500.00")
    assert cats["utilities"] == Decimal("2200.00")
    assert cats["food_dining"] == Decimal("1300.00")


def test_money_buddy_chat_response_and_read_only_integrity(db_session, sync_test_user):
    user_id = sync_test_user.id
    now = datetime.now(timezone.utc)

    # Setup transaction
    tx = Transaction(
        user_id=user_id,
        title="Consulting Income",
        amount=Decimal("30000.00"),
        type="income",
        category="salary",
        date=now,
    )
    db_session.add(tx)
    db_session.commit()

    tx_count_before = db_session.query(Transaction).filter(Transaction.user_id == user_id).count()

    # Process chat for net balance
    msg = AIService.process_chat(
        db=db_session,
        user_id=user_id,
        user_text="What is my current net balance?",
    )

    # AI response must contain the real dynamic balance
    assert "₹30,000.00" in msg.content
    assert msg.role == "assistant"

    # Verify STRICT READ-ONLY INTEGRITY: no transaction was added, modified, or deleted
    tx_count_after = db_session.query(Transaction).filter(Transaction.user_id == user_id).count()
    assert tx_count_before == tx_count_after == 1

    tx_check = db_session.query(Transaction).filter(Transaction.user_id == user_id).first()
    assert tx_check.amount == Decimal("30000.00")


def test_money_buddy_lend_borrow_and_ledger_context(db_session, sync_test_user):
    user_id = sync_test_user.id
    now = datetime.now(timezone.utc)

    # Add active lend record with partial repayment
    loan = LendBorrowRecord(
        user_id=user_id,
        contact_name="Aarav Sharma",
        type="lend",
        principal_amount=Decimal("10000.00"),
        status="active",
        due_date=now + timedelta(days=15),
    )
    db_session.add(loan)
    db_session.commit()
    db_session.refresh(loan)

    # Add partial repayment of 3000
    repayment = RepaymentRecord(
        loan_id=loan.id,
        user_id=user_id,
        amount=Decimal("3000.00"),
        date=now,
    )
    db_session.add(repayment)
    db_session.commit()

    # Fetch Money Buddy context
    mb_context = AIService.get_financial_context(db_session, user_id)

    # Remaining balance should be 7000.00 (10000 - 3000)
    assert mb_context["total_receivable"] == Decimal("7000.00")
    assert mb_context["total_payable"] == Decimal("0.00")
    assert len(mb_context["active_loans"]) == 1
    assert mb_context["active_loans"][0]["contact"] == "Aarav Sharma"
    assert mb_context["active_loans"][0]["remaining"] == Decimal("7000.00")
