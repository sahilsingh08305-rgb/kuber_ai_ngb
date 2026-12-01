"""fix schema mismatches between ORM models and database tables

Revision ID: 002_fix_schema_mismatches
Revises: 001_initial
Create Date: 2026-11-07 01:25:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '002_fix_schema_mismatches'
down_revision = '001_initial'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Align 'users' table with User ORM model
    op.add_column('users', sa.Column('email_verified', sa.Boolean(), nullable=False, server_default=sa.text('1')))
    op.add_column('users', sa.Column('two_factor_enabled', sa.Boolean(), nullable=False, server_default=sa.text('0')))
    op.alter_column('users', 'avatar_url', existing_type=sa.String(length=500), type_=sa.String(length=512), existing_nullable=True)
    op.drop_column('users', 'is_active')

    # 2. Align 'bank_statements' table with BankStatement ORM model
    op.add_column('bank_statements', sa.Column('file_path', sa.String(length=512), nullable=False, server_default=''))

    # 3. Align 'ledger_entries' table with LedgerEntry ORM model
    op.add_column('ledger_entries', sa.Column('transaction_id', sa.String(length=36), nullable=True))

    # 4. Align 'parsed_bank_transactions' table with ParsedBankTransaction ORM model
    op.add_column('parsed_bank_transactions', sa.Column('user_id', sa.String(length=36), nullable=False))
    op.create_index(op.f('ix_parsed_bank_transactions_user_id'), 'parsed_bank_transactions', ['user_id'], unique=False)
    op.create_foreign_key(
        'fk_parsed_bank_transactions_user_id',
        'parsed_bank_transactions',
        'users',
        ['user_id'],
        ['id'],
        ondelete='CASCADE'
    )
    op.add_column('parsed_bank_transactions', sa.Column('is_imported', sa.Boolean(), nullable=False, server_default=sa.text('0')))


def downgrade() -> None:
    # 4. Revert 'parsed_bank_transactions'
    op.drop_column('parsed_bank_transactions', 'is_imported')
    op.drop_constraint('fk_parsed_bank_transactions_user_id', 'parsed_bank_transactions', type_='foreignkey')
    op.drop_index(op.f('ix_parsed_bank_transactions_user_id'), table_name='parsed_bank_transactions')
    op.drop_column('parsed_bank_transactions', 'user_id')

    # 3. Revert 'ledger_entries'
    op.drop_column('ledger_entries', 'transaction_id')

    # 2. Revert 'bank_statements'
    op.drop_column('bank_statements', 'file_path')

    # 1. Revert 'users'
    op.add_column('users', sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('1')))
    op.alter_column('users', 'avatar_url', existing_type=sa.String(length=512), type_=sa.String(length=500), existing_nullable=True)
    op.drop_column('users', 'two_factor_enabled')
    op.drop_column('users', 'email_verified')

