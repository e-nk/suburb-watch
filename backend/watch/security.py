"""Who may read data from the API.

Microburbs' terms (clauses 2.2, 3.7, 6.1) say their data is shown only inside the app, to
its own users, never on an open endpoint anyone can scrape. So every data route needs
X-Api-Key: a secret only the Next.js server holds. Browsers never see it. The few routes a
visitor's browser calls directly (subscribe, unsubscribe) return no Microburbs data and
opt out with auth=None.
"""

import hmac

from django.conf import settings
from django.http import HttpRequest
from ninja.security import APIKeyHeader


class FrontendKey(APIKeyHeader):
    param_name = "X-Api-Key"

    def authenticate(self, request: HttpRequest, key: str | None) -> bool:
        expected = settings.FRONTEND_API_KEY
        if not expected:
            return True  # local dev and tests: no key configured, nothing to lock
        # compare_digest takes the same time for any wrong key, so timing leaks nothing.
        return key is not None and hmac.compare_digest(key, expected)
