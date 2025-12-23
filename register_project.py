
import sys
import os
import asyncio
import uuid

# Fix path to include backend
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from app.db.session import async_session_maker
from app.models.project import Project
from app.models.user import User
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

# URL to match the webhook
REPO_URL = "http://gitlab.example.com:8929/root/deepaudit-test-cpp.git"
NAME = "deepaudit-test-cpp"

async def register():
    async with async_session_maker() as db:
        # 1. Get Owner (Admin)
        result = await db.execute(select(User).limit(1))
        owner = result.scalars().first()
        if not owner:
            print("Error: No users found. Run init_db or seed first.")
            return

        # 2. Check if exists
        result = await db.execute(select(Project).where(Project.repository_url == REPO_URL))
        existing = result.scalars().first()
        
        if existing:
            print(f"Project already exists: {existing.id}")
            return

        # 3. Create
        new_project = Project(
            id=str(uuid.uuid4()),
            name=NAME,
            description="Auto-registered for OWASP demo",
            repository_url=REPO_URL,
            owner_id=owner.id,
            is_active=True
        )
        db.add(new_project)
        try:
            await db.commit()
            print(f"Successfully registered project: {new_project.id}")
        except IntegrityError as e:
            print(f"Error registering: {e}")

if __name__ == "__main__":
    asyncio.run(register())
