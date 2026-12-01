from fastapi import APIRouter
from app.api.v1.endpoints import (
    auth,
    dashboard,
    transactions,
    ledger,
    lend_borrow,
    budgets,
    bank_statements,
    money_buddy,
    insights,
    notifications,
    analytics,
    settings
)

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["Dashboard"])
api_router.include_router(transactions.router, prefix="/transactions", tags=["Transactions"])
api_router.include_router(ledger.router, prefix="/ledger", tags=["Social Ledger"])
api_router.include_router(lend_borrow.router, prefix="/lend-borrow", tags=["Lend & Borrow"])
api_router.include_router(budgets.router, prefix="/budgets", tags=["Budgets"])
api_router.include_router(bank_statements.router, prefix="/bank-statements", tags=["Bank Statements"])
api_router.include_router(money_buddy.router, prefix="/money-buddy", tags=["AI Money Buddy"])
api_router.include_router(insights.router, prefix="/insights", tags=["Insights & Projections"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["Notifications"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["Analytics"])
api_router.include_router(settings.router, prefix="/settings", tags=["User Settings"])

