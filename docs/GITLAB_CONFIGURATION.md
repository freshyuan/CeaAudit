# GitLab Integration Setup Guide

DeepAudit integrates with GitLab to automatically scan Merge Requests and post security findings directly as comments.

## 1. Generate GitLab Access Token

You need a **Personal Access Token** or **Project Access Token** to allow DeepAudit to read code and post comments.

### Steps:
1.  Log in to your GitLab instance (GitLab.com or Self-Managed).
2.  Go to **User Settings** > **Access Tokens**.
    *   *Direct Link (GitLab.com)*: [https://gitlab.com/-/profile/personal_access_tokens](https://gitlab.com/-/profile/personal_access_tokens)
3.  Click **"Add new token"**.
4.  **Name**: Enter a name, e.g., `DeepAudit Bot`.
5.  **Expiration date**: Set as desired (or leave empty for no expiration).
6.  **Scopes** (Crucial):
    *   Check ✅ **`api`** (Required for reading code AND posting comments).
    *   *Note: `read_repository` is enough for scanning, but `api` is needed for MR commenting.*
7.  Click **Create personal access token**.
8.  **Copy the token immediately**. You won't see it again.

## 2. Configure DeepAudit Server

You need to add this token to your DeepAudit deployment configuration.

### Steps:
1.  SSH into your DeepAudit server.
2.  Navigate to the installation directory (e.g., `deepaudit_package_v3.0.0`).
3.  Edit the `.env` file in the `backend` directory (or the root `.env` if using the installer).
    ```bash
    nano backend/.env
    ```
4.  Find and update the following variables:

    ```bash
    # GitLab Token (Starts with glpat-...)
    GITLAB_TOKEN=glpat-xxxxxxxxxxxxxxxxxxxx

    # Frontend URL (Important for clickable links in comments)
    # Set this to the http://IP:PORT that users use to access DeepAudit
    FRONTEND_URL=http://192.168.1.100  
    ```

5.  **Restart the Backend Service** to apply changes:
    ```bash
    docker compose restart backend
    ```

## 3. Verify Integration

1.  Create a new Merge Request in your GitLab project.
2.  Ensure the Webhook is configured to point to `http://<deepaudit-ip>/api/v1/webhooks/gitlab` (Trigger: Merge request events).
3.  DeepAudit should automatically Pick up the MR -> Scan it -> Post a comment when done.
