
import asyncio
import sys
import os

# Add app to path
sys.path.append("/app")

from app.services.scanner import get_gitlab_branches
from app.core.config import settings

async def test_gitlab():
    repo_url = "https://gitlab.com/example/api-gateway"
    token = settings.GITLAB_TOKEN
    print(f"Testing URL: {repo_url}")
    print(f"Token: {'Set' if token else 'Not Set'}")
    try:
        branches = await get_gitlab_branches(repo_url, token)
        print(f"Branches: {branches}")
    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    asyncio.run(test_gitlab())
