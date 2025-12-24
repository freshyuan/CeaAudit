import httpx
from urllib.parse import urlparse, quote
from typing import Optional
import logging
from app.core.config import settings

logger = logging.getLogger(__name__)

class GitLabService:
    @staticmethod
    async def post_mr_comment(repository_url: str, mr_iid: int, body: str, token: Optional[str] = None) -> bool:
        """
        Post a comment to a GitLab Merge Request
        """
        try:
            # 1. Parse URL to get base URL and Project Path
            parsed = urlparse(repository_url)
            base_url = f"{parsed.scheme}://{parsed.netloc}"
            
            # Extract token from URL if present
            extracted_token = token
            if parsed.username:
                if parsed.username == 'oauth2' and parsed.password:
                    extracted_token = parsed.password
                elif parsed.username and not parsed.password:
                    extracted_token = parsed.username # Access token as username
            
            # Use provided token or settings token if URL token is missing
            final_token = extracted_token or settings.GITLAB_TOKEN
            
            if not final_token:
                logger.warning("GitLab API Token not found. Cannot post MR comment.")
                return False

            # Parse Project Path
            path = parsed.path.strip('/')
            if path.endswith('.git'):
                path = path[:-4]
            
            # URL Encode Project Path (e.g. group/project -> group%2Fproject)
            project_path_encoded = quote(path, safe='')
            
            # 2. Build API URL
            api_url = f"{base_url}/api/v4/projects/{project_path_encoded}/merge_requests/{mr_iid}/notes"
            
            # 3. Send Request
            headers = {
                "PRIVATE-TOKEN": final_token,
                "Content-Type": "application/json"
            }
            
            payload = {"body": body}
            
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(api_url, headers=headers, json=payload)
                
                if response.status_code == 201:
                    logger.info(f"✅ Successfully posted comment to MR !{mr_iid} in {path}")
                    return True
                else:
                    logger.error(f"❌ Failed to post GitLab comment: {response.status_code} - {response.text}")
                    return False
                    
        except Exception as e:
            logger.error(f"❌ Error posting GitLab comment: {e}")
            return False

    @staticmethod
    async def post_commit_comment(repository_url: str, commit_sha: str, body: str, token: Optional[str] = None) -> bool:
        """
        Post a comment to a specific Commit in GitLab
        """
        try:
            # 1. Parse URL to get base URL and Project Path
            parsed = urlparse(repository_url)
            base_url = f"{parsed.scheme}://{parsed.netloc}"
            
            # Extract token from URL if present
            extracted_token = token
            if parsed.username:
                if parsed.username == 'oauth2' and parsed.password:
                    extracted_token = parsed.password
                elif parsed.username and not parsed.password:
                    extracted_token = parsed.username
            
            # Use provided token or settings token
            final_token = extracted_token or settings.GITLAB_TOKEN
            
            if not final_token:
                logger.warning("GitLab API Token not found. Cannot post Commit comment.")
                return False

            # Parse Project Path
            path = parsed.path.strip('/')
            if path.endswith('.git'):
                path = path[:-4]
            
            # URL Encode Project Path
            project_path_encoded = quote(path, safe='')
            
            # 2. Build API URL for Commits
            # POST /projects/:id/repository/commits/:sha/comments
            api_url = f"{base_url}/api/v4/projects/{project_path_encoded}/repository/commits/{commit_sha}/comments"
            
            # 3. Send Request
            headers = {
                "PRIVATE-TOKEN": final_token,
                "Content-Type": "application/json"
            }
            
            # Note key is simply "note" for commits
            payload = {"note": body}
            
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(api_url, headers=headers, json=payload)
                
                if response.status_code == 201:
                    logger.info(f"✅ Successfully posted comment to Commit {commit_sha[:8]} in {path}")
                    return True
                else:
                    logger.error(f"❌ Failed to post GitLab commit comment: {response.status_code} - {response.text}")
                    return False
                    
        except Exception as e:
            logger.error(f"❌ Error posting GitLab commit comment: {e}")
            return False
