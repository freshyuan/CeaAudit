import asyncio
import os
from app.services.platform.gitlab_service import GitLabService

async def test_real_gitlab_comment():
    print("🧪 Testing Real GitLab Comment...")
    
    # Use internal docker network URL
    repo_url = "http://gitlab:8929/root/deepaudit-test-cpp.git"
    mr_iid = 2
    body = "✅ **DeepAudit Verification**: This comment confirms system configuration is correct."
    
    success = await GitLabService.post_mr_comment(repo_url, mr_iid, body)
    
    if success:
        print("✅ SUCCESS: Comment posted to GitLab!")
    else:
        print("❌ FAILURE: Could not post comment.")

if __name__ == "__main__":
    asyncio.run(test_real_gitlab_comment())
