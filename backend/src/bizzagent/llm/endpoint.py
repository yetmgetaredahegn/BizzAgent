"""Which addresses the server may call for a "compatible" provider (FR-AI-008).

The name is resolved at every call and the connection goes to the address that
was checked, so a name cannot change to a private address in between.
"""

import ipaddress
import socket
from urllib.parse import urlsplit

import httpx

from bizzagent.config import settings
from bizzagent.errors import DomainError


def _refused() -> DomainError:
    return DomainError("endpoint_refused")


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address)
    if isinstance(ip, ipaddress.IPv6Address):
        # Forms that carry an IPv4 address inside; none is needed to reach a public model.
        if ip.ipv4_mapped or ip.sixtofour or ip.teredo:
            return False
        if ip in ipaddress.ip_network("64:ff9b::/96"):
            return False
    return ip.is_global and not ip.is_multicast


def public_address(url: str) -> str | None:
    """The IP to connect to, or None when any address is allowed (self-hosted)."""
    try:
        parts = urlsplit(url)
        host, port = parts.hostname, parts.port
    except ValueError:
        raise _refused() from None
    if not host or parts.username or parts.password or parts.query or parts.fragment:
        raise _refused()
    if settings.allow_private_endpoints:
        if parts.scheme not in ("http", "https"):
            raise _refused()
        return None
    if parts.scheme != "https":
        raise _refused()
    try:
        found = socket.getaddrinfo(host, port or 443, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError):
        raise DomainError("ai_unreachable", 502) from None
    addresses = [str(entry[4][0]) for entry in found]
    if not addresses or not all(_is_public(a) for a in addresses):
        raise _refused()
    return addresses[0]


class PinnedTransport(httpx.HTTPTransport):
    """Connects to a checked IP while keeping the name for TLS and the Host header."""

    def __init__(self) -> None:
        # The pool knows a connection only by its IP. Reusing one for another name on the same IP
        # would skip that name's certificate check, so every request opens its own.
        super().__init__(limits=httpx.Limits(max_keepalive_connections=0))

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        address = public_address(str(request.url))
        if address is not None:
            request.extensions = {**request.extensions, "sni_hostname": request.url.host}
            request.url = request.url.copy_with(host=address)
        return super().handle_request(request)
