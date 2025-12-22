
import requests
import time
import sys

# Configuration
GITLAB_URL = "http://localhost:8929"
TOKEN_FILE = "gitlab_token.txt"
PROJECT_NAME = "deepaudit-test-cpp"
WEBHOOK_URL = "http://backend:8000/api/v1/webhooks/gitlab"

def get_token():
    try:
        with open(TOKEN_FILE, 'r') as f:
            return f.read().strip()
    except FileNotFoundError:
        print(f"Error: {TOKEN_FILE} not found. Ensure token generation finished.")
        sys.exit(1)

def main():
    token = get_token()
    headers = {"Private-Token": token}
    
    print(f"Using Token: {token[:5]}...")
    
    # 1. Create Project
    print(f"Creating project {PROJECT_NAME}...")
    resp = requests.post(f"{GITLAB_URL}/api/v4/projects", headers=headers, json={
        "name": PROJECT_NAME,
        "visibility": "public",
        "initialize_with_readme": True
    })
    
    if resp.status_code == 201:
        project = resp.json()
        print(f"Project created: ID {project['id']}")
    elif resp.status_code == 400 and "active" in resp.text: # Already exists
        print("Project likely exists, finding it...")
        # Search for project
        search_resp = requests.get(f"{GITLAB_URL}/api/v4/projects?search={PROJECT_NAME}", headers=headers)
        projects = search_resp.json()
        if not projects:
            print("Could not find existing project.")
            sys.exit(1)
        project = projects[0]
        print(f"Found existing project: ID {project['id']}")
    else:
        print(f"Failed to create project: {resp.text}")
        sys.exit(1)
        
    project_id = project['id']
    
    # 2. Add Webhook
    print("Adding Webhook...")
    # Check existing hooks
    hooks_resp = requests.get(f"{GITLAB_URL}/api/v4/projects/{project_id}/hooks", headers=headers)
    existing_hooks = hooks_resp.json()
    hook_exists = any(h['url'] == WEBHOOK_URL for h in existing_hooks)
    
    if not hook_exists:
        hook_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/hooks", headers=headers, json={
            "url": WEBHOOK_URL,
            "merge_requests_events": True,
            "push_events": False, # Only MR
            "token": "secret-token", # Optional
            "enable_ssl_verification": False
        })
        if hook_resp.status_code == 201:
            print("Webhook created.")
        else:
            print(f"Failed to create webhook: {hook_resp.text}")
    else:
        print("Webhook already exists.")

    # 3. Add Vulnerable Code File (to main?) No, to feature branch.
    # First, need a feature branch.
    BRANCH_NAME = "feature/vuln-code-v2" # v2 to avoid conflicts if ran before
    
    print(f"Creating branch {BRANCH_NAME}...")
    # Get default branch (main)
    branch_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/branches", headers=headers, json={
        "branch": BRANCH_NAME,
        "ref": "main"
    })
    
    if branch_resp.status_code == 201 or branch_resp.status_code == 400:
        print("Branch created (or exists).")
    else:
        print(f"Failed to create branch: {branch_resp.text}")
        # Assuming main exists because of initialize_with_readme
        
    # 4. Commit Vulnerable Code
    print("Committing vulnerable code...")
    VULN_CODE = """
#include <iostream>
#include <string>
#include <sqlite3.h>

void unsafe_query(std::string input) {
    sqlite3 *db;
    char *zErrMsg = 0;
    int rc;

    rc = sqlite3_open("test.db", &db);
    
    // VULNERABILITY: SQL Injection
    std::string sql = "SELECT * FROM USERS WHERE NAME = '" + input + "';";
    
    rc = sqlite3_exec(db, sql.c_str(), 0, 0, &zErrMsg);
    
    sqlite3_close(db);
}

int main() {
    unsafe_query("admin' OR '1'='1");
    return 0;
}
"""
    file_path = "vuln.cpp"
    commit_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/commits", headers=headers, json={
        "branch": BRANCH_NAME,
        "commit_message": "Add vulnerable code",
        "actions": [
            {
                "action": "create",
                "file_path": file_path,
                "content": VULN_CODE
            }
        ]
    })
    
    if commit_resp.status_code == 201:
        print("Code committed.")
    elif commit_resp.status_code == 400 and "already exists" in commit_resp.text:
         # Update it then
         print("File exists, updating...")
         requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/commits", headers=headers, json={
            "branch": BRANCH_NAME,
            "commit_message": "Update vulnerable code",
            "actions": [
                {
                    "action": "update",
                    "file_path": file_path,
                    "content": VULN_CODE
                }
            ]
        })
    else:
        print(f"Commit failed (might already exist): {commit_resp.text}")

    # 5. Create Merge Request
    print("Creating Merge Request...")
    mr_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/merge_requests", headers=headers, json={
        "source_branch": BRANCH_NAME,
        "target_branch": "main",
        "title": "Add Vulnerable Code (Trigger Audit)",
        "description": "Please review this code."
    })
    
    if mr_resp.status_code == 201:
        mr = mr_resp.json()
        print(f"MR Created: {mr['iid']}")
    elif mr_resp.status_code == 409: # Check 409 conflict (already exists)
        print("MR likely already exists.")
    else:
        print(f"Failed to create MR: {mr_resp.text}")

    print("Done!")

if __name__ == "__main__":
    main()
