from fastapi import APIRouter, Header, Request, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from app.api import deps
from app.models.project import Project
from app.models.merge_request import MergeRequest
from app.models.agent_task import AgentTask, AgentTaskStatus
from app.core.config import settings
import app.api.v1.endpoints.agent_tasks as agent_tasks_api
import logging
import uuid
from typing import Optional
from sqlalchemy.sql import func
from datetime import datetime, timezone

router = APIRouter()
logger = logging.getLogger(__name__)

@router.post("/gitlab")
async def gitlab_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_gitlab_token: Optional[str] = Header(None),
    x_gitlab_event: Optional[str] = Header(None),
    db: AsyncSession = Depends(deps.get_db)
):
    """
    Handle GitLab Webhooks
    """
    payload = await request.json()
    event_type = payload.get("object_kind")

    logger.info(f"Received GitLab Webhook: {event_type}")

    if event_type == "merge_request":
        return await handle_merge_request(payload, db, background_tasks)
    
    return {"status": "ignored", "event": event_type}

async def handle_merge_request(payload: dict, db: AsyncSession, background_tasks: BackgroundTasks):
    """
    Process Merge Request Event
    """
    attr = payload.get("object_attributes", {})
    project_info = payload.get("project", {})
    
    # Gitlab MR IID (Internal ID within project)
    mr_iid = attr.get("iid")
    state = attr.get("state")  # opened, closed, merged
    action = attr.get("action") # open, update, close, merge
    
    # Only process interesting actions
    if action not in ["open", "reopen", "update"]:
        return {"status": "skipped", "reason": f"Action {action} not monitored"}

    # Find Project
    repo_url = project_info.get("git_http_url")
    ssh_url = project_info.get("git_ssh_url")
    
    def normalize_url(url: str) -> str:
        if not url: return ""
        url = url.lower().rstrip('/')
        if url.endswith('.git'):
            url = url[:-4]
        return url

    norm_repo_url = normalize_url(repo_url)
    norm_ssh_url = normalize_url(ssh_url)

    # Use strict URL matching
    query = select(Project).where(
        (func.lower(func.replace(Project.repository_url, '.git', '')) == norm_repo_url) |
        (func.lower(func.replace(Project.repository_url, '.git', '')) == norm_ssh_url)
    )
    result = await db.execute(query)
    project = result.scalars().first()

    if not project:
        logger.warning(f"Unauthorized or unregistered project webhook received: {repo_url or ssh_url}")
        return {"status": "failed", "reason": "Unregistered project"}

    # Create/Update MergeRequest Record
    result = await db.execute(
        select(MergeRequest)
        .where(MergeRequest.project_id == project.id)
        .where(MergeRequest.mr_iid == mr_iid)
    )
    mr = result.scalars().first()

    if not mr:
        mr = MergeRequest(
            project_id=project.id,
            mr_iid=mr_iid,
            title=attr.get("title"),
            source_branch=attr.get("source_branch"),
            target_branch=attr.get("target_branch"),
            author_name=payload.get("user", {}).get("name"),
            state=state,
            audit_status="pending",
            web_url=attr.get("url") # Precise URL from webhook
        )
        db.add(mr)
    else:
        mr.title = attr.get("title")
        mr.state = state
        if attr.get("url"):
            mr.web_url = attr.get("url")
        mr.updated_at = func.now()
        mr.audit_status = "pending" # Reset audit status

    await db.commit()
    await db.refresh(mr)

    # Trigger Agent Audit if opened/reopened or updated
    if state in ["opened", "reopened"] or action == "update":
        # Extract Commit SHA
        last_commit = attr.get("last_commit", {})
        commit_sha = last_commit.get("id")
        
        # Create an AgentTask
        task_id = str(uuid.uuid4())
        
        # Store Commit SHA in agent_config
        agent_config = {}
        if commit_sha:
            agent_config["commit_sha"] = commit_sha
            
        agent_task = AgentTask(
            id=task_id,
            project_id=project.id,
            name=f"MR #{mr_iid}: {attr.get('title')}",
            description=f"Auto-audit for Merge Request #{mr_iid}",
            status=AgentTaskStatus.PENDING,
            created_by=project.owner_id, # Use project owner as task creator
            branch_name=attr.get("source_branch"),
            task_type="mr_review",
            agent_config=agent_config
        )
        db.add(agent_task)
        await db.commit()
        
        # Link Task to MR
        mr.latest_task_id = task_id
        await db.commit()
        
        # Trigger execution
        background_tasks.add_task(agent_tasks_api._execute_agent_task, task_id)
        
        # Update MR status to processing
        mr.audit_status = "processing"
        await db.commit()

    return {"status": "processed", "mr_id": mr.id}

