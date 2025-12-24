import asyncio
import os
from app.services.platform.gitlab_service import GitLabService

async def post_manual_comment():
    print("🚀 Posting Manual Audit Result for MR !2...")
    
    # Configuration matches the last completed audit
    task_id = "8c670266-b0d2-4db9-9646-1944452849ec"
    repo_url = "http://gitlab:8929/root/deepaudit-test-cpp.git"
    mr_iid = 2
    
    # Mock data from the logs (3 findings)
    findings_count = 3
    quality_score = 85.0 # Estimate
    critical_count = 0
    high_count = 3
    medium_count = 0
    low_count = 0
    frontend_url = "http://localhost" # Default from env
    
    def get_severity_emoji(count):
        return "🔴" if count > 0 else "⚪"

    report_link = f"{frontend_url}/agent-audit/{task_id}"
    
    comment_body = (
        f"### 🛡️ DeepAudit Security Scan Completed\n\n"
        f"**Result**: {findings_count} findings found with Security Score {quality_score:.1f}/100\n\n"
        f"| Severity | Count | Status |\n"
        f"| :--- | :--- | :--- |\n"
        f"| **Critical** | {critical_count} | {get_severity_emoji(critical_count)} |\n"
        f"| **High** | {high_count} | {get_severity_emoji(high_count)} |\n"
        f"| **Medium** | {medium_count} | {get_severity_emoji(medium_count)} |\n"
        f"| **Low** | {low_count} | {get_severity_emoji(low_count)} |\n\n"
        f"🔍 [**View Detailed Audit Report**]({report_link})\n\n"
        f"*(This result was re-pushed manually to verify configuration)*"
    )
    
    try:
        success = await GitLabService.post_mr_comment(repo_url, mr_iid, comment_body)
    except Exception as e:
        import traceback
        traceback.print_exc()
        success = False
    
    if success:
        print("✅ SUCCESS: Comment posted to GitLab!")
    else:
        print("❌ FAILURE: Could not post comment.")

if __name__ == "__main__":
    asyncio.run(post_manual_comment())
