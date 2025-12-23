"""create_merge_requests_table

Revision ID: 30894e63777d
Revises: 4bf1a00cfc0f
Create Date: 2025-12-23 20:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '30894e63777d'
down_revision = '4bf1a00cfc0f'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('merge_requests',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('project_id', sa.String(), nullable=False),
        sa.Column('mr_iid', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(), nullable=True),
        sa.Column('source_branch', sa.String(), nullable=True),
        sa.Column('target_branch', sa.String(), nullable=True),
        sa.Column('author_name', sa.String(), nullable=True),
        sa.Column('state', sa.String(), server_default='open', nullable=True),
        sa.Column('audit_status', sa.String(), server_default='pending', nullable=True),
        sa.Column('risk_score', sa.Float(), server_default='0.0', nullable=True),
        sa.Column('findings_summary', sa.Text(), server_default='{}', nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('latest_task_id', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['latest_task_id'], ['agent_tasks.id'], ),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ),
        sa.PrimaryKeyConstraint('id')
    )


def downgrade() -> None:
    op.drop_table('merge_requests')
