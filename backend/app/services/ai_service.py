import uuid
import json
import urllib.request
import urllib.error
from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, delete, func

from app.models.chat import ChatMessage
from app.models.transaction import Transaction
from app.models.budget import Budget
from app.models.lend_borrow import LendBorrowRecord
from app.models.ledger import LedgerEntry
from app.models.contact import Contact
from app.services.lend_borrow_service import LendBorrowService
from app.services.ledger_service import LedgerService
from app.services.budget_service import BudgetService
from app.core.config import settings
from app.core.logging import logger


SUGGESTED_QUESTIONS = [
    {
        "id": "q1",
        "label": "Monthly Spend Analysis",
        "category": "spending",
        "prompt": "How much did I spend this month and what are my top categories?"
    },
    {
        "id": "q2",
        "label": "Lent & Borrowed Ledger",
        "category": "ledger",
        "prompt": "Who owes me money and what are my upcoming dues?"
    },
    {
        "id": "q3",
        "label": "Budget Check",
        "category": "budgets",
        "prompt": "Am I exceeding any of my category budgets this month?"
    },
    {
        "id": "q4",
        "label": "Savings Recommendation",
        "category": "savings",
        "prompt": "How much can I safely save this month based on my income and current expenses?"
    }
]


class AIService:
    @staticmethod
    def get_suggested_questions() -> List[Dict[str, str]]:
        return SUGGESTED_QUESTIONS

    @staticmethod
    def get_messages(db: Session, user_id: str) -> List[ChatMessage]:
        messages = db.scalars(
            select(ChatMessage)
            .where(ChatMessage.user_id == user_id)
            .order_by(ChatMessage.created_at.asc())
        ).all()

        if not messages:
            # Welcome greeting
            greeting = ChatMessage(
                id=str(uuid.uuid4()),
                user_id=user_id,
                role="assistant",
                content=(
                    "Hello! I'm your **Kuber AI Money Buddy**, your private, read-only financial copilot. "
                    "I analyze your cashflow, budgets, and social ledger to provide clear, actionable guidance. "
                    "How can I help your finances today?"
                ),
                insight_cards=[
                    {
                        "title": "Social Financial Ledger",
                        "type": "tip",
                        "summary": "Track shared expenses and loans with friends directly from the Ledger page.",
                        "action_label": "View Ledger",
                        "action_route": "/app/ledger"
                    }
                ],
                suggested_followups=[
                    "How much did I spend this month?",
                    "Who owes me money?",
                    "Check my budget limits"
                ]
            )
            db.add(greeting)
            db.commit()
            db.refresh(greeting)
            return [greeting]

        return messages

    @staticmethod
    def clear_history(db: Session, user_id: str) -> bool:
        db.execute(delete(ChatMessage).where(ChatMessage.user_id == user_id))
        db.commit()
        return True

    @staticmethod
    def process_chat(
        db: Session,
        user_id: str,
        user_text: str,
        context: Optional[Dict[str, Any]] = None
    ) -> ChatMessage:
        # Save user message
        user_msg = ChatMessage(
            id=str(uuid.uuid4()),
            user_id=user_id,
            role="user",
            content=user_text,
            insight_cards=None,
            suggested_followups=None
        )
        db.add(user_msg)
        db.flush()

        # Gather real factual financial context (strictly read-only)
        financial_summary = AIService._compile_financial_context(db, user_id)

        # Decide whether to call external LLM or rule-based engine
        assistant_content = ""
        insight_cards = []
        suggested_followups = []

        gemini_api_key = getattr(settings, "GEMINI_API_KEY", None)
        if gemini_api_key and gemini_api_key != "YOUR_GEMINI_API_KEY" and len(gemini_api_key) > 10:
            try:
                assistant_content = AIService._call_gemini_api(user_text, financial_summary, gemini_api_key)
            except Exception as e:
                logger.warning(f"Gemini API call failed, falling back to rule-based analysis: {e}")
                assistant_content = None

        if not assistant_content:
            assistant_content, insight_cards, suggested_followups = AIService._generate_local_response(
                user_text, financial_summary
            )

        # Save assistant message
        assistant_msg = ChatMessage(
            id=str(uuid.uuid4()),
            user_id=user_id,
            role="assistant",
            content=assistant_content,
            insight_cards=insight_cards if insight_cards else None,
            suggested_followups=suggested_followups if suggested_followups else None
        )
        db.add(assistant_msg)
        db.commit()
        db.refresh(assistant_msg)

        return assistant_msg

    @staticmethod
    def get_financial_context(db: Session, user_id: str) -> Dict[str, Any]:
        """Fetch real, factual, dynamic financial context strictly read-only."""
        return AIService._compile_financial_context(db, user_id)

    @staticmethod
    def _compile_financial_context(db: Session, user_id: str) -> Dict[str, Any]:
        total_income = (
            db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
            .filter(
                Transaction.user_id == user_id,
                Transaction.type.in_(["income", "credit"]),
            )
            .scalar()
        ) or Decimal("0.00")

        total_expenses = (
            db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
            .filter(
                Transaction.user_id == user_id,
                Transaction.type.in_(["expense", "debit"]),
            )
            .scalar()
        ) or Decimal("0.00")

        net_balance = total_income - total_expenses

        savings_rate = Decimal("0.00")
        if total_income > Decimal("0.00"):
            savings_rate = Decimal(round((net_balance / total_income) * 100, 1))

        tx_count = (
            db.query(func.count(Transaction.id))
            .filter(Transaction.user_id == user_id)
            .scalar()
        ) or 0

        # Category spending across all expense transactions (including imported statement debits)
        cat_rows = (
            db.query(
                Transaction.category,
                func.coalesce(func.sum(Transaction.amount), Decimal("0.00")).label("cat_total")
            )
            .filter(
                Transaction.user_id == user_id,
                Transaction.type.in_(["expense", "debit"])
            )
            .group_by(Transaction.category)
            .order_by(func.sum(Transaction.amount).desc())
            .all()
        )

        top_categories = []
        for cat, amt in cat_rows:
            pct = Decimal(round((amt / total_expenses * 100), 2)) if total_expenses > Decimal("0.00") else Decimal("0.00")
            top_categories.append({
                "category": cat,
                "amount": amt,
                "percentage": pct
            })

        # Loans & dues via LendBorrowService (correctly handles repayments and remaining balances)
        all_loans = LendBorrowService.get_records(db, user_id)
        active_loans_out = []
        receivables = Decimal("0.00")
        payables = Decimal("0.00")

        for l in all_loans:
            if l.status != "paid":
                if l.type == "lend":
                    receivables += l.remaining_amount
                elif l.type == "borrow":
                    payables += l.remaining_amount
                active_loans_out.append({
                    "contact": l.contact_name,
                    "type": l.type,
                    "remaining": l.remaining_amount,
                    "due": str(l.due_date.date()) if l.due_date else None,
                    "status": l.status
                })

        # Social ledger via LedgerService
        contacts = LedgerService.get_contacts(db, user_id)
        net_ledger_balance = sum((c.net_balance for c in contacts), Decimal("0.00"))

        # Budgets via BudgetService
        budgets_data = BudgetService.get_budgets(db, user_id)
        budget_context = [
            {
                "name": b.name,
                "category": b.category,
                "limit": b.limit_amount,
                "spent": b.spent_amount,
                "remaining": b.remaining_amount,
                "is_exceeded": b.is_exceeded
            }
            for b in budgets_data
        ]

        return {
            "total_income": total_income,
            "total_expenses": total_expenses,
            "net_balance": net_balance,
            "savings_rate": savings_rate,
            "transaction_count": tx_count,
            "top_categories": top_categories,
            "total_receivable": receivables,
            "total_payable": payables,
            "net_ledger_balance": net_ledger_balance,
            "active_loans": active_loans_out,
            "budgets": budget_context
        }

    @staticmethod
    def _generate_local_response(
        query: str,
        context: Dict[str, Any]
    ) -> tuple[str, list, list]:
        lower = query.lower()
        tot_inc = context["total_income"]
        tot_exp = context["total_expenses"]
        bal = context["net_balance"]
        top_cats = context["top_categories"]
        receivable = context["total_receivable"]
        payable = context["total_payable"]
        loans = context["active_loans"]
        budgets = context["budgets"]

        insight_cards = []
        followups = []

        if any(w in lower for w in ["owe", "lend", "borrow", "debt", "loan", "receivable"]):
            lent_info = [f"• **{l['contact']}**: ₹{l['remaining']:,.2f} (Due: {l['due']})" for l in loans if l['type'] == 'lend']
            borrow_info = [f"• **{l['contact']}**: ₹{l['remaining']:,.2f} (Due: {l['due']})" for l in loans if l['type'] == 'borrow']

            response_lines = ["### Social Ledger & Loan Summary\n"]
            if receivable > 0:
                response_lines.append(f"You are owed a total of **₹{receivable:,.2f}** from others:")
                response_lines.extend(lent_info if lent_info else ["No individual lent items."])
                response_lines.append("")
            else:
                response_lines.append("Nobody currently owes you money.\n")

            if payable > 0:
                response_lines.append(f"You currently owe **₹{payable:,.2f}** in borrowings:")
                response_lines.extend(borrow_info if borrow_info else ["No individual borrow items."])
            else:
                response_lines.append("You have no pending borrowed amounts to pay back.\n")

            insight_cards.append({
                "title": "Outstanding Receivables",
                "type": "opportunity" if receivable > 0 else "tip",
                "summary": f"₹{receivable:,.2f} pending collection from friends.",
                "action_label": "Manage Loans",
                "action_route": "/app/lend-borrow",
                "metric": f"₹{receivable:,.2f}"
            })

            followups = [
                "How much did I spend this month?",
                "Are my budgets safe?",
                "What is my net balance?"
            ]
            return "\n".join(response_lines), insight_cards, followups

        elif any(w in lower for w in ["budget", "limit", "exceed", "threshold"]):
            if not budgets:
                msg = (
                    "You currently do not have any active budgets configured. "
                    "Setting up monthly category limits helps keep your discretionary expenses in check!"
                )
                insight_cards.append({
                    "title": "Create Your First Budget",
                    "type": "tip",
                    "summary": "Define spending thresholds for Dining, Groceries, or Shopping.",
                    "action_label": "Set Budgets",
                    "action_route": "/app/budgets"
                })
            else:
                msg = f"You have **{len(budgets)}** active budget(s) set up:\n\n"
                for b in budgets:
                    msg += f"• **{b['name']}** ({b['category']}): Limit of ₹{b['limit']:,.2f}\n"
                msg += "\nKeep track of your current month transactions to prevent exceeding these targets."

            followups = [
                "What are my highest spending categories?",
                "Who owes me money?",
                "How much can I safely save?"
            ]
            return msg, insight_cards, followups

        elif any(w in lower for w in ["save", "saving", "runway", "surplus"]):
            savings = tot_inc - tot_exp
            rate = Decimal(round((savings / tot_inc * Decimal("100")), 1)) if tot_inc > Decimal("0.00") else Decimal("0.00")
            safe_daily = Decimal(round(savings / Decimal("30"), 2)) if savings > Decimal("0.00") else Decimal("0.00")

            msg = (
                f"### Savings & Runway Analysis\n\n"
                f"• **Total Recorded Income:** ₹{tot_inc:,.2f}\n"
                f"• **Total Recorded Expenses:** ₹{tot_exp:,.2f}\n"
                f"• **Net Savings Surplus:** **₹{savings:,.2f}** (Savings rate: **{rate}%**)\n\n"
            )
            if savings > Decimal("0.00"):
                msg += f"Your recommended safe daily discretionary spending is **₹{safe_daily:,.2f}/day** to maintain this surplus."
                insight_cards.append({
                    "title": "Healthy Savings Rate",
                    "type": "tip",
                    "summary": f"You are saving {rate}% of your income. Consider allocating some to emergency reserves or index funds.",
                    "metric": f"{rate}%"
                })
            else:
                msg += "Your expenses currently match or exceed your income. Look for categories where spending can be trimmed."
                insight_cards.append({
                    "title": "Budget Alert",
                    "type": "warning",
                    "summary": "Negative or zero net savings detected. Review discretionary transactions.",
                    "metric": f"₹{savings:,.2f}"
                })

            followups = [
                "Show my category breakdown",
                "Check my budget limits",
                "Who owes me money?"
            ]
            return msg, insight_cards, followups

        else:
            # Default spending / overview answer
            msg = (
                f"### Current Financial Overview\n\n"
                f"• **Net Balance:** **₹{bal:,.2f}**\n"
                f"• **Total Income:** ₹{tot_inc:,.2f}\n"
                f"• **Total Expenses:** ₹{tot_exp:,.2f}\n\n"
            )
            if top_cats:
                msg += "#### Top Expense Categories:\n"
                for cat in top_cats:
                    msg += f"• **{cat['category']}**: ₹{cat['amount']:,.2f}\n"
            else:
                msg += "No expense transactions recorded yet. Add transactions or import a bank statement to see deep insights."

            insight_cards.append({
                "title": "Cashflow Health",
                "type": "projection" if bal >= 0 else "warning",
                "summary": f"Your current net financial position is ₹{bal:,.2f}.",
                "action_label": "View Dashboard",
                "action_route": "/app/dashboard",
                "metric": f"₹{bal:,.2f}"
            })

            followups = [
                "Who owes me money?",
                "How much can I safely save this month?",
                "Are my budgets safe?"
            ]
            return msg, insight_cards, followups

    @staticmethod
    def _call_gemini_api(user_text: str, context: Dict[str, Any], api_key: str) -> Optional[str]:
        system_instruction = (
            "You are Kuber AI Money Buddy, a personal finance expert and financial copilot. "
            "You have READ-ONLY access to the user's factual financial summary below. "
            "IMPORTANT FINANCIAL INTEGRITY RULES: "
            "1. You CANNOT create, update, or delete transactions or balances. "
            "2. Always give accurate, objective advice based strictly on the provided context numbers. "
            "3. Format currency with ₹ (INR) symbol. "
            "4. Be friendly, concise, and structured with markdown headings and bullet points."
        )

        prompt_payload = {
            "contents": [
                {
                    "parts": [
                        {"text": f"{system_instruction}\n\nUser Context:\n{json.dumps(context, indent=2, default=str)}\n\nUser Question:\n{user_text}"}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 600
            }
        }

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
        data_bytes = json.dumps(prompt_payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=data_bytes,
            headers={"Content-Type": "application/json"},
            method="POST"
        )

        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status == 200:
                result = json.loads(resp.read().decode("utf-8"))
                candidates = result.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts:
                        return parts[0].get("text", "")
        return None

