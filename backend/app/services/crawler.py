import httpx
import logging
from typing import List, Dict, Any

logger = logging.getLogger(__name__)

class CVECrawler:
    """
    Crawler service to fetch CVE data from public APIs.
    Source: cve.circl.lu (Open Source Computer Security Incident Response Team Luxembourg)
    """
    BASE_URL = "https://cve.circl.lu/api/last"

    @classmethod
    async def fetch_latest_cves(cls, limit: int = 30) -> List[Dict[str, Any]]:
        """
        Fetch latest CVEs from CIRCL API.
        The API typically returns the last 30 CVEs.
        """
        logger.info(f"Fetching latest CVEs from {cls.BASE_URL}...")
        async with httpx.AsyncClient() as client:
            try:
                # Add a timeout to prevent hanging
                response = await client.get(cls.BASE_URL, timeout=30.0)
                response.raise_for_status()
                data = response.json()
                
                if not isinstance(data, list):
                    logger.warning(f"Unexpected response format from CVE API: {type(data)}")
                    return []
                
                logger.info(f"Successfully fetched {len(data)} CVEs from CIRCL.")
                return data
            except httpx.HTTPError as e:
                logger.error(f"HTTP error occurred while fetching CVEs: {e}")
                return []
            except Exception as e:
                logger.error(f"Unexpected error while fetching CVEs: {e}")
                return []

class OWASPCrawler:
    """
    Crawler service to fetch OWASP Cheat Sheet Series.
    Source: OWASP CheatSheetSeries GitHub Repository (Index)
    """
    INDEX_URL = "https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/Index.md"
    BASE_URL = "https://cheatsheetseries.owasp.org/cheatsheets/"

    @classmethod
    async def fetch_owasp_cheatsheets(cls, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Fetch OWASP Cheat Sheets index and construct rule metadata.
        """
        logger.info(f"Fetching OWASP Cheat Sheets from {cls.INDEX_URL}...")
        async with httpx.AsyncClient() as client:
            try:
                # Fetch the index markdown file
                response = await client.get(cls.INDEX_URL, timeout=30.0)
                if response.status_code != 200:
                    logger.warning(f"Failed to fetch OWASP index: {response.status_code}")
                    return cls._get_fallback_data()
                
                content = response.text
                cheatsheets = []
                
                # Simple parsing of markdown links: * [Name](filename.md)
                lines = content.split('\n')
                for line in lines:
                    line = line.strip()
                    # Match [Name](path.md)
                    # Note: path usually starts with 'cheatsheets/' in the index
                    if line.startswith('[') and '](' in line and '.md' in line:
                        try:
                            # Split by first occurrence of ](
                            parts = line.split('](')
                            name_part = parts[0].replace('[', '')
                            # Get filename part, remove closing paren and potential assets after
                            file_part = parts[1].split(')')[0]
                            
                            # Ensure we only get the filename if it has a directory prefix
                            if '/' in file_part:
                                file_part = file_part.split('/')[-1]
                            
                            # Construct full URL
                            full_url = f"{cls.BASE_URL}{file_part.replace('.md', '.html')}"
                            
                            cheatsheets.append({
                                "title": name_part,
                                "filename": file_part,
                                "url": full_url,
                                "summary": f"OWASP {name_part} Best Practices"
                            })
                            
                            if len(cheatsheets) >= limit:
                                break
                        except Exception:
                            continue
                            
                logger.info(f"Successfully fetched {len(cheatsheets)} OWASP Cheat Sheets.")
                return cheatsheets
            
            except Exception as e:
                logger.error(f"Error fetching OWASP data: {e}")
                return cls._get_fallback_data()

    @staticmethod
    def _get_fallback_data() -> List[Dict[str, Any]]:
        """Fallback data in case of network issues"""
        return [
            {
                "title": "SQL Injection Prevention",
                "filename": "SQL_Injection_Prevention_Cheat_Sheet.md",
                "url": "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html",
                "summary": "Primary Defenses: Use of Prepared Statements (Parameterized Queries), Use of Stored Procedures, Whitelist Input Validation."
            },
            {
                "title": "Cross-Site Scripting (XSS) Prevention",
                "filename": "Cross_Site_Scripting_Prevention_Cheat_Sheet.md",
                "url": "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html",
                "summary": "XSS attacks occur when an attacker uses a web application to send malicious code, generally in the form of a browser side script, to a different end user."
            },
            {
                "title": "Authentication",
                "filename": "Authentication_Cheat_Sheet.md",
                "url": "https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html",
                "summary": "Authentication is the process of verifying that an individual, entity or website is who it claims to be."
            }
        ]
