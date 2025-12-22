from typing import List, Any
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload
from app.api import deps
from app.models.merge_request import MergeRequest
from app.models.project import Project
from sqlalchemy import desc

router = APIRouter()

@router.get("/", response_model=List[dict])
async def read_merge_requests(
    db: AsyncSession = Depends(deps.get_db),
    skip: int = 0,
    limit: int = 100,
):
    """
    Retrieve merge requests.
    """
    result = await db.execute(
        select(MergeRequest)
        .options(selectinload(MergeRequest.project))
        .order_by(desc(MergeRequest.updated_at))
        .offset(skip)
        .limit(limit)
    )
    mrs = result.scalars().all()
    
    # Simple serialization
    response = []
    for mr in mrs:
        project_name = mr.project.name if mr.project else "Unknown"
        # Determine language (mock or from project)
        language = "Unknown"
        if mr.project and mr.project.programming_languages:
            import json as json_module
            try:
                langs = json_module.loads(mr.project.programming_languages)
                if langs and isinstance(langs, list) and len(langs) > 0:
                    language = langs[0]
            except Exception:
                pass
        # Parse findings summary if needed
        
        response.append({
            "id": mr.id,
            "iid": mr.mr_iid,
            "project": project_name,
            "title": mr.title,
            "source_branch": mr.source_branch,
            "target_branch": mr.target_branch,
            "language": language, 
            "risk_score": mr.risk_score,
            "status": mr.state, # open, closed, merged
            "audit_status": mr.audit_status,
            "author": mr.author_name,
            "created_at": mr.created_at,
            "updated_at": mr.updated_at
        })
        
    return response

@router.get("/{mr_id}", response_model=dict)
async def read_merge_request_detail(
    mr_id: str,
    db: AsyncSession = Depends(deps.get_db),
):
    """
    Get Merge Request Detail
    """
    result = await db.execute(
        select(MergeRequest)
        .options(
            selectinload(MergeRequest.project),
            selectinload(MergeRequest.latest_task)
        )
        .where(MergeRequest.id == mr_id)
    )
    mr = result.scalars().first()
    
    if not mr:
        raise HTTPException(status_code=404, detail="Merge request not found")
        
    project_name = mr.project.name if mr.project else "Unknown"
    
    # Process findings if task exists
    findings_stats = {
        "critical": 0, "high": 0, "medium": 0, "low": 0, "total": 0
    }
    
    if mr.latest_task:
        findings_stats["critical"] = mr.latest_task.critical_count
        findings_stats["high"] = mr.latest_task.high_count
        findings_stats["medium"] = mr.latest_task.medium_count
        findings_stats["low"] = mr.latest_task.low_count
        findings_stats["total"] = mr.latest_task.findings_count
        # We could also fetch findings list here if needed, but maybe better in a separate endpoint or field
    
    return {
        "id": mr.id,
        "iid": mr.mr_iid,
        "project": project_name,
        "project_id": mr.project_id,
        "title": mr.title,
        "source_branch": mr.source_branch,
        "target_branch": mr.target_branch,
        "language": (
            json_module.loads(mr.project.programming_languages)[0] 
            if mr.project and mr.project.programming_languages and (
                json_module := __import__('json')
            ) and (
                langs := json_module.loads(mr.project.programming_languages)
            ) and isinstance(langs, list) and len(langs) > 0
            else "Unknown"
        ),
        "risk_score": mr.risk_score,
        "status": mr.state,
        "audit_status": mr.audit_status,
        "author": mr.author_name,
        "task_id": mr.latest_task_id,
        "findings_stats": findings_stats,
        "created_at": mr.created_at,
        "updated_at": mr.updated_at
    }
