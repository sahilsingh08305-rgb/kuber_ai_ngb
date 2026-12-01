import uuid
from decimal import Decimal
from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.contact import Contact
from app.models.ledger import LedgerEntry
from app.schemas.ledger import ContactCreate, ContactOut, LedgerEntryCreate, LedgerEntryOut, SettleBalanceRequest
from app.core.exceptions import NotFoundException, FinancialValidationException


class LedgerService:
    @staticmethod
    def calculate_contact_balances(db: Session, user_id: str, contact_id: str):
        """Calculate person-wise financial ledger balance from validated records."""
        entries = db.query(LedgerEntry).filter(
            LedgerEntry.user_id == user_id,
            LedgerEntry.contact_id == contact_id,
        ).all()

        total_lent = Decimal("0.00")
        total_borrowed = Decimal("0.00")
        total_settled = Decimal("0.00")

        for entry in entries:
            amt = entry.amount
            if entry.entry_type in ("gave", "expense_split"):
                total_lent += amt
            elif entry.entry_type == "received":
                total_borrowed += amt
            elif entry.entry_type == "settlement":
                total_settled += amt
                # If settlement was paying off money borrowed by the user, offset total_borrowed
                if entry.notes and "settle_borrowed" in entry.notes:
                    total_borrowed -= amt
                elif "Settled debt" in entry.description:
                    total_borrowed -= amt
                else:
                    # Otherwise, settlement was receiving money lent by user, offset total_lent
                    total_lent -= amt

        # Net balance: positive = contact owes user; negative = user owes contact
        net_balance = total_lent - total_borrowed
        return net_balance, total_lent, total_borrowed, total_settled

    @staticmethod
    def get_contacts(db: Session, user_id: str) -> List[ContactOut]:
        contacts = db.query(Contact).filter(Contact.user_id == user_id).order_by(Contact.name.asc()).all()
        result = []
        for c in contacts:
            net_balance, total_lent, total_borrowed, total_settled = LedgerService.calculate_contact_balances(
                db, user_id, c.id
            )
            # Find last interaction
            last_entry = db.query(LedgerEntry.date).filter(
                LedgerEntry.user_id == user_id,
                LedgerEntry.contact_id == c.id,
            ).order_by(LedgerEntry.date.desc()).first()

            last_interaction = last_entry[0] if last_entry else c.created_at

            result.append(
                ContactOut(
                    id=c.id,
                    user_id=c.user_id,
                    name=c.name,
                    phone=c.phone,
                    email=c.email,
                    avatar=c.avatar,
                    relationship=c.relationship_type,
                    net_balance=net_balance,
                    total_lent=total_lent,
                    total_borrowed=total_borrowed,
                    total_settled=total_settled,
                    last_interaction=last_interaction,
                    created_at=c.created_at,
                )
            )
        return result

    @staticmethod
    def get_contact(db: Session, user_id: str, contact_id: str) -> ContactOut:
        c = db.query(Contact).filter(Contact.id == contact_id, Contact.user_id == user_id).first()
        if not c:
            raise NotFoundException("Contact not found")

        net_balance, total_lent, total_borrowed, total_settled = LedgerService.calculate_contact_balances(
            db, user_id, c.id
        )
        last_entry = db.query(LedgerEntry.date).filter(
            LedgerEntry.user_id == user_id,
            LedgerEntry.contact_id == c.id,
        ).order_by(LedgerEntry.date.desc()).first()

        last_interaction = last_entry[0] if last_entry else c.created_at

        return ContactOut(
            id=c.id,
            user_id=c.user_id,
            name=c.name,
            phone=c.phone,
            email=c.email,
            avatar=c.avatar,
            relationship=c.relationship_type,
            net_balance=net_balance,
            total_lent=total_lent,
            total_borrowed=total_borrowed,
            total_settled=total_settled,
            last_interaction=last_interaction,
            created_at=c.created_at,
        )

    @staticmethod
    def create_contact(db: Session, user_id: str, payload: ContactCreate) -> ContactOut:
        c = Contact(
            id=str(uuid.uuid4()),
            user_id=user_id,
            name=payload.name.strip(),
            phone=payload.phone.strip() if payload.phone else None,
            email=payload.email.strip() if payload.email else None,
            relationship_type=payload.relationship or "friend",
        )
        db.add(c)
        db.commit()
        db.refresh(c)

        return ContactOut(
            id=c.id,
            user_id=c.user_id,
            name=c.name,
            phone=c.phone,
            email=c.email,
            avatar=c.avatar,
            relationship=c.relationship_type,
            net_balance=Decimal("0.00"),
            total_lent=Decimal("0.00"),
            total_borrowed=Decimal("0.00"),
            total_settled=Decimal("0.00"),
            last_interaction=c.created_at,
            created_at=c.created_at,
        )

    @staticmethod
    def get_contact_entries(db: Session, user_id: str, contact_id: str) -> List[LedgerEntryOut]:
        # Validate contact ownership
        c = db.query(Contact).filter(Contact.id == contact_id, Contact.user_id == user_id).first()
        if not c:
            raise NotFoundException("Contact not found")

        entries = db.query(LedgerEntry).filter(
            LedgerEntry.user_id == user_id,
            LedgerEntry.contact_id == contact_id,
        ).order_by(LedgerEntry.date.desc()).all()

        return [LedgerEntryOut.model_validate(e) for e in entries]

    @staticmethod
    def create_entry(db: Session, user_id: str, payload: LedgerEntryCreate) -> LedgerEntryOut:
        if payload.amount <= 0:
            raise FinancialValidationException("Entry amount must be greater than zero")

        contact = db.query(Contact).filter(Contact.id == payload.contact_id, Contact.user_id == user_id).first()
        if not contact:
            raise NotFoundException("Contact not found")

        entry = LedgerEntry(
            id=str(uuid.uuid4()),
            user_id=user_id,
            contact_id=payload.contact_id,
            amount=payload.amount,
            entry_type=payload.entry_type,
            description=payload.description.strip(),
            date=payload.date,
            due_date=payload.due_date,
            notes=payload.notes,
            settled=False,
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return LedgerEntryOut.model_validate(entry)

    @staticmethod
    def settle_contact_balance(db: Session, user_id: str, payload: SettleBalanceRequest) -> LedgerEntryOut:
        if payload.amount <= 0:
            raise FinancialValidationException("Settlement amount must be greater than zero")

        contact = db.query(Contact).filter(Contact.id == payload.contact_id, Contact.user_id == user_id).first()
        if not contact:
            raise NotFoundException("Contact not found")

        net_balance, _, _, _ = LedgerService.calculate_contact_balances(db, user_id, contact.id)
        if net_balance == 0:
            raise FinancialValidationException("Outstanding balance is already completely settled")

        abs_balance = abs(net_balance)
        if payload.amount > abs_balance:
            raise FinancialValidationException(
                f"Settlement amount ({payload.amount}) cannot exceed current outstanding balance ({abs_balance})"
            )

        # Track settlement direction based on who owes whom
        is_paying_debt = net_balance < 0
        direction_tag = "settle_borrowed" if is_paying_debt else "settle_lent"
        description = (
            f"Settled debt to {contact.name}"
            if is_paying_debt
            else f"Settled outstanding balance with {contact.name}"
        )
        notes = f"{payload.notes} [{direction_tag}]" if payload.notes else f"[{direction_tag}]"

        entry = LedgerEntry(
            id=str(uuid.uuid4()),
            user_id=user_id,
            contact_id=contact.id,
            amount=payload.amount,
            entry_type="settlement",
            description=description,
            date=payload.date,
            notes=notes,
            settled=True,
            settled_date=payload.date,
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return LedgerEntryOut.model_validate(entry)

