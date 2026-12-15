"""Read a small, bounded set of public HTTPS pages listed by the awardee."""

import http.client
import ipaddress
import re
import socket
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text = []
        self.links = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "svg", "noscript", "template"):
            self.hidden += 1
        if tag == "a" and not self.hidden:
            self.links.append(dict(attrs).get("href") or "")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "svg", "noscript", "template"):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)


def hostname(url):
    part = urlsplit(url)
    host = part.hostname or ""
    if (
        part.scheme not in ("http", "https")
        or part.port not in (None, 80, 443)
        or part.username is not None
        or not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", host)
    ):
        raise ValueError("Invalid company website")
    return host


def fetch_page(url, root):
    host = hostname(url)
    if host.removeprefix("www.") != root:
        raise ValueError("Unexpected domain")
    # Pin the connection to a public IPv4 address while verifying TLS against the original host.
    addresses = [
        ipaddress.ip_address(a[4][0])
        for a in socket.getaddrinfo(host, 443, socket.AF_INET, socket.SOCK_STREAM)
    ]
    if not addresses or any(not ip.is_global or ip.is_multicast for ip in addresses):
        raise ValueError("Nonpublic website")
    conn = http.client.HTTPSConnection(host, timeout=4)
    conn._create_connection = lambda addr, *args, **kwargs: socket.create_connection(
        (str(addresses[0]), 443), timeout=4
    )
    try:
        conn.request(
            "GET",
            urlsplit(url).path or "/",
            headers={"User-Agent": "ContractHunter/0.6", "Accept": "text/html"},
        )
        r = conn.getresponse()
        if r.status in (301, 302, 303, 307, 308):
            return None, [urljoin(url, r.getheader("Location") or "")]
        if r.status != 200 or r.headers.get_content_type() != "text/html":
            return None, []
        page = Page()
        page.feed(r.read(400000).decode("utf-8", "replace"))
        links = [
            urljoin(url, x)
            for x in page.links
            if re.search(
                "fabricat|capabilit|manufactur|service|about|products|what-we-do",
                x,
                re.I,
            )
        ]
        return " ".join(" ".join(page.text).split())[:3600], links
    finally:
        conn.close()


def research(raw, cards):
    targets = {c["target"].casefold() for c in cards}
    found = []
    seen = set()
    deadline = time.monotonic() + 12
    for p in raw.get("parties", []):
        if (
            "supplier" not in p.get("roles", [])
            or p.get("name", "").casefold() not in targets
        ):
            continue
        try:
            host = hostname((p.get("details") or {}).get("url") or "")
        except ValueError:
            continue
        root = host.removeprefix("www.")
        queue = ["https://" + host + "/"]
        while (
            queue and len(seen) < 7 and len(found) < 4 and time.monotonic() < deadline
        ):
            try:
                url = queue.pop(0)
                if hostname(url).removeprefix("www.") != root:
                    continue
                url = "https://" + hostname(url) + (urlsplit(url).path or "/")
                if url in seen:
                    continue
                seen.add(url)
                text, links = fetch_page(url, root)
                if text:
                    found.append(dict(company=p["name"], url=url, text=text))
                queue.extend(
                    sorted(
                        links,
                        key=lambda s: (
                            0 if re.search("fabricat|capabilit", s, re.I) else 1
                        ),
                    )[:12]
                )
            except (OSError, ValueError, http.client.HTTPException):
                continue
    return found
