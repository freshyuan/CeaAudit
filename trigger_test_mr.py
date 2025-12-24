import httpx
import asyncio
import random
import string
import base64

# Configuration
GITLAB_URL = "http://gitlab:8929" # Use service name for container-to-container communication
GITLAB_API_URL = f"{GITLAB_URL}/api/v4"
TOKEN = "glpat-LaNpVK5Mw5ZJG2R34l99lG86MQp1OjEH.01.0w0qrhq3t" # Updated from backend/.env
PROJECT_NAME = "audit-target"
SOURCE_BRANCH = f"feature/vuln-cpp-{random.randint(1000,9999)}"
TARGET_BRANCH = "deepaudit-test-cpp"

# Vulnerable Code (C++)
VULN_CODE = """
#include <iostream>
#include <cstring>

void vulnerable_function(char *input) {
    char buffer[10];
    // Buffer Overflow - High Severity
    strcpy(buffer, input);
    std::cout << "Buffer: " << buffer << std::endl;
}

int main(int argc, char *argv[]) {
    if (argc > 1) {
        vulnerable_function(argv[1]);
    }
    // Hardcoded password
    const char* password = "admin_password_123";
    return 0;
}
"""

async def create_mr():
    headers = {"PRIVATE-TOKEN": TOKEN}
    async with httpx.AsyncClient(timeout=60.0) as client:
        print(f"🔌 Connecting to GitLab at {GITLAB_URL}...")
        
        # 1. Get/Create Project
        # First list projects to find ID
        resp = await client.get(f"{GITLAB_API_URL}/projects", headers=headers, params={"search": PROJECT_NAME})
        print(f"Status: {resp.status_code}")
        try:
            projects = resp.json()
            if not isinstance(projects, list):
                 print(f"⚠️ Unexpected response type: {type(projects)}")
                 print(f"Response: {projects}")
                 return
        except Exception as e:
            print(f"❌ Failed to parse JSON: {resp.text}")
            return
            
        project_id = None
        
        for p in projects:
            if p['name'] == PROJECT_NAME:
                project_id = p['id']
                print(f"✅ Found existing project '{PROJECT_NAME}' (ID: {project_id})")
                break
        
        if not project_id:
            print(f"⚠️ Project '{PROJECT_NAME}' not found. Creating it...")
            create_payload = {
                "name": PROJECT_NAME,
                "initialize_with_readme": True,
                "visibility": "public"
            }
            resp = await client.post(f"{GITLAB_API_URL}/projects", headers=headers, json=create_payload)
            if resp.status_code == 201:
                project_id = resp.json()['id']
                print(f"✅ Project created. ID: {project_id}")
                # Wait for gitlab to be ready
                await asyncio.sleep(5)
            else:
                print(f"❌ Failed to create project: {resp.text}")
                return

        # 1.5 Configure Webhook
        WEBHOOK_URL = "http://backend:8000/api/v1/webhooks/gitlab"
        print(f"🔗 Configuring Webhook to {WEBHOOK_URL}...")
        
        # Check existing hooks
        hooks_resp = await client.get(f"{GITLAB_API_URL}/projects/{project_id}/hooks", headers=headers)
        existing_hooks = hooks_resp.json()
        hook_exists = any(h['url'] == WEBHOOK_URL for h in existing_hooks)
        
        if not hook_exists:
            hook_payload = {
                "url": WEBHOOK_URL,
                "merge_requests_events": True,
                "push_events": True,
                "note_events": True,
                "token": "secret" # Optional
            }
            h_resp = await client.post(f"{GITLAB_API_URL}/projects/{project_id}/hooks", headers=headers, json=hook_payload)
            if h_resp.status_code == 201:
                print("✅ Webhook configured.")
            else:
                print(f"❌ Failed to configure webhook: {h_resp.text}")
        else:
             print("✅ Webhook already exists.")

        # 2. Create Branch
        print(f"🌿 Creating branch '{SOURCE_BRANCH}'...")
        resp = await client.post(f"{GITLAB_API_URL}/projects/{project_id}/repository/branches", headers=headers, params={
            "branch": SOURCE_BRANCH,
            "ref": TARGET_BRANCH
        })
        
        if resp.status_code == 201:
            print("✅ Branch created.")
        elif resp.status_code == 400 and "already exists" in resp.text:
             print("⚠️ Branch already exists, reusing.")
        else:
             print(f"❌ Failed to create branch: {resp.text}")
             # Try to continue if branch exists, otherwise fail?
             # If branch creation failed (main might not exist?), we might need to create main first.
             # Assuming main exists for now.

        # 3. Create/Update File
        print(f"📝 Committing vulnerable code...")
        file_path = "vulnerable_test.py"
        action = "create"
        
        # Check if file exists to decide create vs update
        check_resp = await client.head(f"{GITLAB_API_URL}/projects/{project_id}/repository/files/{file_path}", headers=headers, params={"ref": SOURCE_BRANCH})
        if check_resp.status_code == 200:
            action = "update"

        commit_payload = {
            "branch": SOURCE_BRANCH,
            "commit_message": "feat: add vulnerable code for testing",
            "actions": [{
                "action": action,
                "file_path": file_path,
                "content": VULN_CODE
            }]
        }
        
        resp = await client.post(f"{GITLAB_API_URL}/projects/{project_id}/repository/commits", headers=headers, json=commit_payload)
        
        if resp.status_code == 201:
            print("✅ Code committed.")
        else:
            print(f"❌ Failed to commit code: {resp.text}")
            return

        # 4. Create Merge Request
        print(f"🔀 Creating Merge Request...")
        mr_payload = {
            "source_branch": SOURCE_BRANCH,
            "target_branch": TARGET_BRANCH,
            "title": f"Test Vuln MR {random.randint(100,999)}",
            "description": "This MR contains intentional vulnerabilities to test DeepAudit."
        }
        
        resp = await client.post(f"{GITLAB_API_URL}/projects/{project_id}/merge_requests", headers=headers, json=mr_payload)
        
        if resp.status_code == 201:
            mr_data = resp.json()
            print(f"\n🎉 SUCCESS! MR Created: {mr_data['web_url']}")
            print(f"MR IID: {mr_data['iid']}")
        else:
             print(f"❌ Failed to create MR: {resp.text}")

if __name__ == "__main__":
    asyncio.run(create_mr())
