"""add lend_borrow_reminder_history table for payment reminders

Revision ID: 003_add_reminder_history
Revises: 002_fix_schema_mismatches
Create Date: 2026-11-21 12:44:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '003_add_reminder_history'
down_revision = '002_fix_schema_mismatches'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Use checkfirst / if_not_exists to safely handle table creation
    op.create_table(
        'lend_borrow_reminder_history',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('loan_id', sa.String(length=36), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('contact_id', sa.String(length=36), nullable=True),
        sa.Column('contact_name', sa.String(length=255), nullable=False),
        sa.Column('contact_phone', sa.String(length=50), nullable=True),
        sa.Column('channel', sa.String(length=50), nullable=False, server_default='whatsapp'),
        sa.Column('amount', sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('status', sa.String(length=50), nullable=False, server_default='user_confirmed_sent'),
        sa.Column('idempotency_key', sa.String(length=64), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
        sa.ForeignKeyConstraint(['contact_id'], ['contacts.id'], name='fk_reminder_history_contact_id', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['loan_id'], ['lend_borrow_records.id'], name='fk_reminder_history_loan_id', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_reminder_history_user_id', ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_lend_borrow_reminder_history_idempotency_key'), 'lend_borrow_reminder_history', ['idempotency_key'], unique=False)
    op.create_index(op.f('ix_lend_borrow_reminder_history_loan_id'), 'lend_borrow_reminder_history', ['loan_id'], unique=False)
    op.create_index(op.f('ix_lend_borrow_reminder_history_user_id'), 'lend_borrow_reminder_history', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_lend_borrow_reminder_history_user_id'), table_name='lend_borrow_reminder_history')
    op.drop_index(op.f('ix_lend_borrow_reminder_history_loan_id'), table_name='lend_borrow_reminder_history')
    op.drop_index(op.f('ix_lend_borrow_reminder_history_idempotency_key'), table_name='lend_borrow_reminder_history')
    op.drop_table('lend_borrow_reminder_history')

