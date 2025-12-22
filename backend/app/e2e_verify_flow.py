import sys
import os
import uuid
import asyncio
import json
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker

# Add app to path - we are in /app already
sys.path.append("/app")
from app.models.project import Project
from app.models.user import User
from app.db.base import Base

# Database Config from settings
DATABASE_URL = "postgresql+asyncpg://postgres:postgres@db/deepaudit"

async def run_e2e():
    engine = create_async_engine(DATABASE_URL, echo=False)
    AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with AsyncSessionLocal() as db:
        # 1. Get a user
        result = await db.execute(select(User).limit(1))
        user = result.scalars().first()
        if not user:
            print("❌ Error: No user found in database")
            return

        project_name = "e2e-verify-flow-project"
        repo_url = "https://gitlab.com/e2e/verified-repo.git"
        
        # Cleanup
        result = await db.execute(select(Project).where(Project.name == project_name))
        existing = result.scalars().all()
        for p in existing:
            await db.delete(p)
        await db.commit()
        print(f"🗑️ Cleaned up existing projects with name: {project_name}")

        # 2. Create Project
        project = Project(
            id=str(uuid.uuid4()),
            name=project_name,
            repository_url=repo_url,
            repository_type="gitlab",
            default_branch="main",
            owner_id=user.id,
            programming_languages='["Python"]'
        )
        db.add(project)
        await db.commit()
        print(f"✅ Registered Project: {project_name} | URL: {repo_url}")

        # 3. Test Webhook
        import requests
        webhook_url = "http://localhost:8000/api/v1/webhooks/gitlab"
        headers = {"Content-Type": "application/json", "X-Gitlab-Event": "Merge Request Hook"}

        # Authorized Scenario (URL Match)
        print("\n[TEST] Authorized Trigger (Matching URL)")
        payload_ok = {
            "object_kind": "merge_request",
            "object_attributes": {"iid": 1, "title": "Test MR OK", "source_branch": "feat", "target_branch": "main", "state": "opened", "action": "open"},
            "project": {"name": project_name, "git_http_url": repo_url}
        }
        res_ok = requests.post(webhook_url, json=payload_ok, headers=headers).json()
        print(f"Result: {json.dumps(res_ok)}")
        if res_ok.get("status") == "processed":
            print("🌟 SUCCESS: Verified Authorized Flow")
        else:
            print("❌ FAILURE: Authorized flow failed")

        # Unauthorized Scenario (Name match, URL mismatch)
        print("\n[TEST] Unauthorized Trigger (Name-only Match)")
        payload_fail = {
            "object_kind": "merge_request",
            "object_attributes": {"iid": 2, "title": "Test MR FAIL", "source_branch": "feat", "target_branch": "main", "state": "opened", "action": "open"},
            "project": {"name": project_name, "git_http_url": "https://gitlab.com/wrong/repo.git"}
        }
        res_fail = requests.post(webhook_url, json=payload_fail, headers=headers).json()
        print(f"Result: {json.dumps(res_fail)}")
        if res_fail.get("status") == "failed" and res_fail.get("reason") == "Unregistered project":
            print("🌟 SUCCESS: Verified Name-only rejection")
        else:
            print("❌ FAILURE: Name-only rejection failed")

if __name__ == "__main__":
    asyncio.run(run_e2e())
