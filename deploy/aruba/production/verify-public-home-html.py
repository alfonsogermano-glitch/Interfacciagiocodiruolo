"""Strict HTML comparison allowing only Cloudflare's email protection rewrite."""
import re
import sys
from pathlib import Path


def normalize_email_protection(html):
    def decode(match):
        try:
            data = bytes.fromhex(match.group(1))
            if len(data) < 2:
                return match.group(0)
            address = bytes(byte ^ data[0] for byte in data[1:]).decode("utf-8")
            # Only the exact contacts used by this release may be rewritten.
            if address not in (
                "admin@hollowgate.quest",
                "bugs@hollowgate.quest",
                "bugs@hollowgate.quest?subject=Hollowgate%20-%20Segnalazione%20bug",
            ):
                return match.group(0)
            return 'href="mailto:' + address + (match.group(2) or "") + '"'
        except (ValueError, UnicodeDecodeError):
            return match.group(0)

    html = re.sub(
        r'href="/cdn-cgi/l/email-protection#([0-9a-fA-F]+)'
        r'(\?subject=Hollowgate%20-%20Segnalazione%20bug)?"', decode, html
    )
    return re.sub(
        r'<script data-cfasync="false" src="/cdn-cgi/scripts/[0-9a-fA-F]+/'
        r'cloudflare-static/email-decode\.min\.js"></script>',
        "", html,
    )


def main():
    expected = Path(sys.argv[1]).read_bytes()
    actual = Path(sys.argv[2]).read_bytes()
    if expected == actual:
        print("PUBLIC_HTML_EXACT_OK")
        return 0
    try:
        expected_text = expected.decode("utf-8")
        actual_text = actual.decode("utf-8")
    except UnicodeDecodeError:
        print("PUBLIC_HTML_INVALID_ENCODING", file=sys.stderr)
        return 1
    # Do not normalize the expected source or accept broad HTML/JS changes.
    if normalize_email_protection(actual_text) == expected_text:
        print("PUBLIC_HTML_CLOUDFLARE_EMAIL_REWRITE_ONLY_OK")
        return 0
    print("PUBLIC_HTML_UNEXPECTED_DIFFERENCE", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
