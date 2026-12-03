"""Authentication backends and login throttling."""

from __future__ import annotations

import grp
import os
import pwd
import threading
import time
from typing import Protocol

from werkzeug.security import check_password_hash

from settings import Settings

MAX_TRACKED_KEYS = 1000
MAX_USERNAME_LENGTH = 64
MAX_PASSWORD_LENGTH = 256


class Authenticator(Protocol):
    """Interface every login backend implements."""

    def authenticate(self, username: str, password: str) -> bool:
        """Return True when the credentials are valid and authorized."""


class PamAuthenticator:
    """Authenticates local accounts through PAM; sudo-group members only."""

    def __init__(self, admin_groups: tuple[str, ...]) -> None:
        self._admin_groups = admin_groups

    def is_authorized_user(self, username: str) -> bool:
        """Check that the user is not root and belongs to an admin group.

        Args:
            username: Local account name.

        Returns:
            True if the account may use the manager.
        """
        try:
            account = pwd.getpwnam(username)
        except KeyError:
            return False
        if account.pw_uid == 0:
            return False
        for group_name in self._admin_groups:
            try:
                group = grp.getgrnam(group_name)
            except KeyError:
                continue
            if username in group.gr_mem or account.pw_gid == group.gr_gid:
                return True
        return False

    def authenticate(self, username: str, password: str) -> bool:
        """Verify the password through PAM after the authorization check.

        Args:
            username: Local account name.
            password: Password to verify.

        Returns:
            True if PAM accepts the credentials and the user is authorized.
        """
        # Imported lazily so the env backend works on hosts without libpam.
        import pam

        if not self.is_authorized_user(username):
            return False
        return bool(pam.authenticate(username, password, service="login"))


class EnvAuthenticator:
    """Authenticates a single account defined in environment variables."""

    def __init__(self, username: str, password_hash: str) -> None:
        self._username = username
        self._password_hash = password_hash

    def authenticate(self, username: str, password: str) -> bool:
        """Compare credentials with ADMIN_USERNAME / ADMIN_PASSWORD_HASH.

        Args:
            username: Submitted username.
            password: Submitted password.

        Returns:
            True if both match the configured account.
        """
        if not self._username or not self._password_hash:
            return False
        # Always hash-check so timing does not reveal whether the username matched.
        password_ok = check_password_hash(self._password_hash, password)
        return password_ok and username == self._username


def build_authenticator(settings: Settings) -> Authenticator:
    """Create the authenticator selected in config.ini.

    Args:
        settings: Application settings.

    Returns:
        The configured authentication backend.

    Raises:
        ValueError: If env auth is selected but variables are missing.
    """
    if settings.auth_method == "pam":
        return PamAuthenticator(settings.admin_groups)
    username = os.environ.get("ADMIN_USERNAME", "")
    password_hash = os.environ.get("ADMIN_PASSWORD_HASH", "")
    if not username or not password_hash:
        raise ValueError("ADMIN_USERNAME and ADMIN_PASSWORD_HASH are required for env auth")
    return EnvAuthenticator(username, password_hash)


class LoginThrottle:
    """Thread-safe failed-login tracker keyed by username and client address.

    Long-term IP banning is intentionally left to fail2ban.
    """

    def __init__(self, max_attempts: int, lockout_seconds: int) -> None:
        self._max_attempts = max_attempts
        self._lockout_seconds = lockout_seconds
        self._failures: dict[tuple[str, str], list[float]] = {}
        self._lock = threading.Lock()

    def _recent_failures(self, key: tuple[str, str], now: float) -> list[float]:
        window_start = now - self._lockout_seconds
        recent = [stamp for stamp in self._failures.get(key, []) if stamp > window_start]
        if recent:
            self._failures[key] = recent
        else:
            self._failures.pop(key, None)
        return recent

    def is_locked(self, username: str, client_address: str) -> bool:
        """Return True if the key has exhausted its attempts.

        Args:
            username: Submitted username.
            client_address: Client IP address.
        """
        with self._lock:
            recent = self._recent_failures((username.lower(), client_address), time.monotonic())
            return len(recent) >= self._max_attempts

    def record_failure(self, username: str, client_address: str) -> None:
        """Record a failed login attempt.

        Args:
            username: Submitted username.
            client_address: Client IP address.
        """
        now = time.monotonic()
        key = (username.lower(), client_address)
        with self._lock:
            if len(self._failures) >= MAX_TRACKED_KEYS and key not in self._failures:
                oldest_key = min(self._failures, key=lambda tracked: self._failures[tracked][-1])
                del self._failures[oldest_key]
            self._failures.setdefault(key, []).append(now)

    def reset(self, username: str, client_address: str) -> None:
        """Clear failures after a successful login.

        Args:
            username: Submitted username.
            client_address: Client IP address.
        """
        with self._lock:
            self._failures.pop((username.lower(), client_address), None)


def is_valid_credential_shape(username: str, password: str) -> bool:
    """Reject empty or oversized credentials before touching PAM.

    Args:
        username: Submitted username.
        password: Submitted password.

    Returns:
        True if lengths are within limits.
    """
    if not username or not password:
        return False
    return len(username) <= MAX_USERNAME_LENGTH and len(password) <= MAX_PASSWORD_LENGTH
