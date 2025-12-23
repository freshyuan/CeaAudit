import asyncio
from app.db.session import async_session_maker
from app.models.project import Project
from sqlalchemy import select

REPO_URL = "http://gitlab.example.com:8929/root/deepaudit-test-cpp.git"

async def check():
    async with async_session_maker() as db:
        result = await db.execute(select(Project).where(Project.repository_url == REPO_URL))
        existing = result.scalars().first()
        if existing:
            print(f"FOUND Project: {existing.id}")
        else:
            print("NOT FOUND")

if __name__ == "__main__":
    import sys
    sys.path.append("/root/liuyuan/XCodeReviewer/backend")
    asyncio.run(check())
