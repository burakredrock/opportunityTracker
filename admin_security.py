"""Local operator authentication. Customer accounts cannot authenticate here."""
import hashlib
import hmac
import os
import secrets
import threading
import time
from http.cookies import SimpleCookie


class AdminAuth:
    ttl = 8 * 3600
    def __init__(self, username=None, password=None):
        self.username = username or os.getenv("ADMIN_USERNAME") or "admin"
        configured = password if password is not None else os.getenv("ADMIN_PASSWORD")
        if configured is not None and len(configured) < 16:
            raise ValueError("ADMIN_PASSWORD must be at least 16 characters.")
        self.generated = configured is None
        self.password = configured if configured is not None else secrets.token_urlsafe(24)
        self.sessions = {}
        self.failures = []
        self.lock = threading.Lock()

    @staticmethod
    def digest(value):
        return hashlib.sha256(value.encode()).hexdigest()

    def login(self, username, password):
        with self.lock:
            now = time.time()
            self.failures = [t for t in self.failures if now - t < 300]
            if len(self.failures) >= 5:
                return None, "rate_limited"
            valid = hmac.compare_digest(self.digest(username), self.digest(self.username))
            valid &= hmac.compare_digest(self.digest(password), self.digest(self.password))
            if not valid:
                self.failures.append(now)
                return None, "invalid_credentials"
            self.failures.clear()
            self.sessions = {k:v for k,v in self.sessions.items() if v > now}
            raw = secrets.token_urlsafe(32)
            self.sessions[self.digest(raw)] = now + self.ttl
            return raw, None

    def read_cookie(self, header):
        try:
            cookie = SimpleCookie(header or "").get("ot_admin")
            return cookie.value if cookie else ""
        except Exception:
            return ""

    def valid(self, raw):
        if not raw or len(raw) > 128:
            return False
        with self.lock:
            return self.sessions.get(self.digest(raw), 0) > time.time()

    def logout(self, raw):
        with self.lock:
            self.sessions.pop(self.digest(raw), None)
