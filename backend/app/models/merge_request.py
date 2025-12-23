import uuid
from sqlalchemy import Column, String, Integer, Float, DateTime, ForeignKey, Text, Enum
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.db.base import Base

class MergeRequest(Base):
    __tablename__ = "merge_requests"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    
    # GitLab/GitHub MR ID (e.g., 324)
    mr_iid = Column(Integer, nullable=False)
    
    # Precise Web URL from webhook
    web_url = Column(String, nullable=True)
    
    title = Column(String, nullable=True)
    source_branch = Column(String, nullable=True)
    target_branch = Column(String, nullable=True)
    author_name = Column(String, nullable=True)
    
    # Status: open, merged, closed, locked
    state = Column(String, default="open")
    
    # Audit Status: pending, processing, completed, failed
    audit_status = Column(String, default="pending")
    
    # Results
    risk_score = Column(Float, default=0.0)
    findings_summary = Column(Text, default="{}") # JSON string of findings
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Link to the latest Agent Task
    latest_task_id = Column(String, ForeignKey("agent_tasks.id"), nullable=True)

    # Relationships
    project = relationship("Project", back_populates="merge_requests")
    latest_task = relationship("AgentTask", foreign_keys=[latest_task_id])
