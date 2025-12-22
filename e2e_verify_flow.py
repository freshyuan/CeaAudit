import sys
import os
import uuid
import asyncio
import json
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker

# Add app to path
sys.path.append("/root/liuyuan/XCodeReviewer/backend")
from app.models.project import Project
from app.models.user import User
from app.db.base import Base

# Database Config from settings would be better, but let's be direct
DATABASE_URL = "postgresql+asyncpg://postgres:postgres@db/deepaudit"

async def run_e2e():
    engine = create_async_engine(DATABASE_URL, echo=False)
    AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with AsyncSessionLocal() as db:
        # 1. Get a user to own the project
        result = await db.execute(select(User).limit(1))
        user = result.scalars().first()
        if not user:
            print("❌ Error: No user found in database")
            return

        project_name = "e2e-verify-project"
        repo_url = "https://gitlab.com/e2e/valid-project.git"
        
        # Cleanup if exists
        result = await db.execute(select(Project).where(Project.name == project_name))
        existing = result.scalars().first()
        if existing:
            await db.delete(existing)
            await db.commit()
            print(f"🗑️ Cleaned up existing project: {project_name}")

        # 2. Create Project (Simulate Phase 1)
        project = Project(
            id=str(uuid.uuid4()),
            name=project_name,
            repository_url=repo_url,
            repository_type="gitlab",
            default_branch="master",
            owner_id=user.id,
            programming_languages='["Python"]'
        )
        db.add(project)
        await db.commit()
        print(f"✅ Created Project: {project_name} with URL: {repo_url}")

        # 3. Simulate Webhook (Phase 2 & 3 Verification)
        import requests
        webhook_url = "http://localhost:8000/api/v1/webhooks/gitlab"
        
        headers = {
            "Content-Type": "application/json",
            "X-Gitlab-Event": "Merge Request Hook"
        }

        # TEST A: Exact Match (Success)
        payload_success = {
            "object_kind": "merge_request",
            "object_attributes": {
                "iid": 123,
                "title": "Valid MR",
                "source_branch": "feature",
                "target_branch": "master",
                "state": "opened",
                "action": "open"
            },
            "project": {
                "name": project_name,
                "git_http_url": repo_url
            }
        }
        
        print("\n--- Testing Authorized Webhook (URL Match) ---")
        try:
            # We use localhost:8000 because we are running inside the container or on the same network
            # But the backend listens on 8000 inside its own container.
            # If we run this script inside the backend container, localhost:8000 is correct.
            resp = requests.post(webhook_url, json=payload_success, headers=headers)
            print(f"Response: {resp.status_code} - {resp.json()}")
            if resp.json().get("status") == "processed":
                print("✅ PASSED: Webhook authorized")
            else:
                print("❌ FAILED: Webhook rejected unexpectedly")
        except Exception as e:
            print(f"❌ Error: {e}")

        # TEST B: Name Match, URL Mismatch (Failure)
        payload_fail = {
            "object_kind": "merge_request",
            "object_attributes": {
                "iid": 124,
                "title": "Impersonator MR",
                "source_branch": "feature",
                "target_branch": "master",
                "state": "opened",
                "action": "open"
            },
            "project": {
                "name": project_name, # Same name
                "git_http_url": "https://gitlab.com/hacker/impersonator.git" # Different URL
            }
        }
        
        print("\n--- Testing Unauthorized Webhook (Name Match only) ---")
        try:
            resp = requests.post(webhook_url, json=payload_fail, headers=headers)
            print(f"Response: {resp.status_code} - {resp.json()}")
            if resp.json().get("status") == "failed" and resp.json().get("reason") == "Unregistered project":
                print("✅ PASSED: Webhook rejected correctly")
            else:
                print("❌ FAILED: Webhook should have been rejected")
        except Exception as e:
            print(f"❌ Error: {e}")

if __name__ == "__main__":
    asyncio.run(run_e2e())
