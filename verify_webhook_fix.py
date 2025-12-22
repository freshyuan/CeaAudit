import requests
import json

base_url = "http://localhost:8001/api/v1/webhooks/gitlab"

def test_webhook(name, url, expected_status, description):
    payload = {
        "object_kind": "merge_request",
        "object_attributes": {
            "iid": 999,
            "title": f"Test MR for {description}",
            "source_branch": "feature",
            "target_branch": "main",
            "state": "opened",
            "action": "open"
        },
        "project": {
            "name": name,
            "git_http_url": url
        },
        "user": {"name": "Test User"}
    }
    headers = {"Content-Type": "application/json", "X-Gitlab-Event": "Merge Request Hook"}
    
    print(f"\n--- Testing: {description} ---")
    print(f"Project Name: {name}, URL: {url}")
    try:
        response = requests.post(base_url, json=payload, headers=headers)
        result = response.json()
        print(f"Response Status Code: {response.status_code}")
        print(f"Response Body: {json.dumps(result, indent=2)}")
        
        status = result.get("status")
        if status == expected_status:
            print(f"✅ SUCCESS: Got expected status '{status}'")
        else:
            print(f"❌ FAILURE: Expected '{expected_status}', but got '{status}'")
    except Exception as e:
        print(f"❌ ERROR: {e}")

# Case 1: Matching URL (Positive)
test_webhook(
    "deepaudit-test-simulated", 
    "file:///tmp/repos/test-project", 
    "processed", 
    "Matching URL (Registered Project)"
)

# Case 2: Matching Name, Mismatching URL (Negative)
test_webhook(
    "电商平台后端", 
    "https://gitlab.com/hacker/fake-repo", 
    "failed", 
    "Matching Name, Mismatching URL (Should FAIL)"
)

# Case 3: Completely Unregistered Project (Negative)
test_webhook(
    "Unknown Project", 
    "https://gitlab.com/unknown/repo", 
    "failed", 
    "Completely Unregistered Project"
)
