
import requests
import sys
import time

# Configuration
GITLAB_URL = "http://localhost:8929"
TOKEN_FILE = "gitlab_token.txt"
PROJECT_NAME = "deepaudit-test-cpp"
BRANCH_NAME = "feature/owasp-manual-mr"
FILE_PATH = "vulnerable_owasp.cpp"

# Vulnerable Code (Memory Safety + Logic)
VULN_CODE = """#include <iostream>
#include <cstring>
#include <vector>

// OWASP Top 10 Example: Buffer Overflow & Integer Overflow

void unsafe_copy(const char* input) {
    char buffer[10];
    // VULNERABILITY: Stack-based Buffer Overflow
    // 'strcpy' does not check the length of source string
    strcpy(buffer, input); 
    std::cout << "Copied: " << buffer << std::endl;
}

void integer_overflow(int count) {
    // VULNERABILITY: Integer Overflow leading to small allocation
    int size = count * 1024; 
    // If count is large enough, 'size' wraps around to a small positive or negative number
    
    char* buffer = new char[size]; 
    if (buffer) {
        std::cout << "Allocated " << size << " bytes" << std::endl;
        delete[] buffer;
    }
}

int main(int argc, char* argv[]) {
    if (argc > 1) {
        unsafe_copy(argv[1]);
    }
    
    integer_overflow(10000000); // Trigger potential overflow logic
    
    return 0;
}
"""

def get_token():
    try:
        with open(TOKEN_FILE, 'r') as f:
            return f.read().strip()
    except FileNotFoundError:
        print(f"Error: {TOKEN_FILE} not found. Please ensure GitLab is set up.")
        sys.exit(1)

def main():
    token = get_token()
    headers = {"Private-Token": token}
    
    print(f"1. Finding Project '{PROJECT_NAME}'...")
    search_resp = requests.get(f"{GITLAB_URL}/api/v4/projects?search={PROJECT_NAME}", headers=headers)
    
    if search_resp.status_code != 200:
        print(f"Failed to search project: {search_resp.status_code} {search_resp.text}")
        sys.exit(1)
        
    projects = search_resp.json()
    project_id = None
    
    # Handle API returning dict on error or list on success
    if isinstance(projects, dict):
        print(f"Unexpected response type (dict): {projects}")
        sys.exit(1)
        
    if not projects:
        print(f"Project '{PROJECT_NAME}' not found. Creating it...")
        resp = requests.post(f"{GITLAB_URL}/api/v4/projects", headers=headers, json={
            "name": PROJECT_NAME,
            "visibility": "public",
            "initialize_with_readme": True
        })
        if resp.status_code != 201:
            print(f"Failed to create project: {resp.text}")
            sys.exit(1)
        project = resp.json()
        project_id = project['id']
        print(f"Created Project ID: {project_id}")
        
        # Add Webhook
        print("Adding Webhook...")
        WEBHOOK_URL = "http://backend:8000/api/v1/webhooks/gitlab"
        requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/hooks", headers=headers, json={
            "url": WEBHOOK_URL,
            "merge_requests_events": True,
            "enable_ssl_verification": False
        })
        
        # Wait for repo init
        time.sleep(2)
        
    else:
        project = projects[0]
        project_id = project['id']
        print(f"   Found Project ID: {project_id}")
    
    # 2. Create Branch
    print(f"2. Creating/Resetting Branch '{BRANCH_NAME}'...")
    # Try deleting it first to ensure clean state (optional, but good for retries)
    requests.delete(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/branches/{BRANCH_NAME}", headers=headers)
    
    # Create
    branch_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/branches", headers=headers, json={
        "branch": BRANCH_NAME,
        "ref": "main" # Base on main
    })
    
    if branch_resp.status_code not in [200, 201]:
        print(f"   Failed to create branch (maybe main doesn't exist?): {branch_resp.text}")
        # Try master usage?
        branch_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/branches", headers=headers, json={
            "branch": BRANCH_NAME,
            "ref": "master"
        })
        if branch_resp.status_code == 201:
             print("   Branch created from master.")
        else:
            # If both failed, maybe empty repo? Commit to main first logic?
            # Assuming main exists because initialized with readme.
            print("   Could not create branch. Is repository empty?")
    else:
        print("   Branch created.")

    # 3. Commit File
    print(f"3. Committing '{FILE_PATH}'...")
    commit_resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/commits", headers=headers, json={
        "branch": BRANCH_NAME,
        "commit_message": "Add OWASP vulnerable C++ code for audit test",
        "actions": [
            {
                "action": "create",
                "file_path": FILE_PATH,
                "content": VULN_CODE
            }
        ]
    })
    
    if commit_resp.status_code == 201:
        print("   Success! File pushed.")
        # Fetch project details for URL
        p_resp = requests.get(f"{GITLAB_URL}/api/v4/projects/{project_id}", headers=headers)
        if p_resp.status_code == 200:
            p_data = p_resp.json()
            mr_url = f"{p_data['web_url']}/-/merge_requests/new?merge_request%5Bsource_branch%5D={BRANCH_NAME}"
            print(f"\n[READY] Branch '{BRANCH_NAME}' is ready.")
            print(f"Please manually create a Merge Request from '{BRANCH_NAME}' to 'main'.")
            print(f"Direct Link: {mr_url}")
        else:
            print("Done. Please create MR manually.")
    elif commit_resp.status_code == 400 and "already exists" in commit_resp.text:
         print("   File already exists. Updating...")
         resp = requests.post(f"{GITLAB_URL}/api/v4/projects/{project_id}/repository/commits", headers=headers, json={
            "branch": BRANCH_NAME,
            "commit_message": "Update OWASP vulnerable C++ code",
             "actions": [
            {
                "action": "update",
                "file_path": FILE_PATH,
                "content": VULN_CODE
            }
            ]
         })
         if resp.status_code == 201:
             print("   Updated successfully.")
    else:
        print(f"   Commit failed: {commit_resp.text}")

if __name__ == "__main__":
    main()
