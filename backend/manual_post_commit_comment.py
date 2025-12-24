import asyncio
import os
from app.services.platform.gitlab_service import GitLabService

async def post_manual_commit_comment():
    print("🚀 Posting Manual Comment to Commit 'd191029'...")
    
    repo_url = "http://gitlab:8929/root/deepaudit-test-cpp.git"
    commit_sha = "d1910295333ec97159dbacf01e4347c172863a80"
    
    comment_body = (
        f"### 🛡️ DeepAudit Security Scan (Commit Verification)\n\n"
        f"This comment confirms that audit results are now also attached to the specific commit.\n\n"
        f"**Commit**: `{commit_sha[:8]}`\n"
        f"**Status**: ✅ Verified"
    )
    
    try:
        success = await GitLabService.post_commit_comment(repo_url, commit_sha, comment_body)
    except Exception as e:
        import traceback
        traceback.print_exc()
        success = False
    
    if success:
        print("✅ SUCCESS: Comment posted to Commit!")
    else:
        print("❌ FAILURE: Could not post comment to Commit.")

if __name__ == "__main__":
    asyncio.run(post_manual_commit_comment())
