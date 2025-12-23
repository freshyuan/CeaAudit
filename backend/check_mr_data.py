
import asyncio
import os
import sys

# Add backend to path
sys.path.append("/root/liuyuan/XCodeReviewer/backend")

from app.db.session import async_session_factory
from app.models.project import Project
from app.models.merge_request import MergeRequest
from sqlalchemy.future import select

async def check_data():
    async with async_session_factory() as db:
        # Find project
        result = await db.execute(select(Project).where(Project.name == "deepaudit-test-cpp"))
        project = result.scalars().first()
        
        if not project:
            print("Project 'deepaudit-test-cpp' not found.")
            return

        print(f"Project ID: {project.id}")
        print(f"Name: {project.name}")
        print(f"Repo URL: {project.repository_url}")
        print(f"Repo Type: {project.repository_type}")
        
        # Check MR 999
        result = await db.execute(select(MergeRequest).where(MergeRequest.project_id == project.id).where(MergeRequest.mr_iid == "999"))
        mr = result.scalars().first()
        
        if not mr:
            print("MR 999 not found for this project.")
            # List all MRs
            result = await db.execute(select(MergeRequest).where(MergeRequest.project_id == project.id))
            mrs = result.scalars().all()
            print(f"Found {len(mrs)} MRs for project.")
            for m in mrs:
                print(f" - MR {m.mr_iid}: {m.title}")
        else:
            print(f"MR ID: {mr.id}")
            print(f"MR IID: {mr.mr_iid}")

if __name__ == "__main__":
    asyncio.run(check_data())
