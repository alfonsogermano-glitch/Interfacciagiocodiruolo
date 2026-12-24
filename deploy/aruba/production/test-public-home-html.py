import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "verifier", Path(__file__).with_name("verify-public-home-html.py")
)
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)


def encode(address):
    key = 81
    return bytes([key] + [byte ^ key for byte in address.encode()]).hex()


class PublicHtmlTests(unittest.TestCase):
    def test_bug_contact_preserves_subject(self):
        suffix = "?subject=Hollowgate%20-%20Segnalazione%20bug"
        expected = '<a href="mailto:bugs@hollowgate.quest' + suffix + '">Bug</a>'
        for encoded, tail in [
            (encode("bugs@hollowgate.quest" + suffix), ""),
            (encode("bugs@hollowgate.quest"), suffix),
        ]:
            edge = '<a href="/cdn-cgi/l/email-protection#' + encoded + tail + '">Bug</a>'
            self.assertEqual(verifier.normalize_email_protection(edge), expected)

    def test_decodes_only_known_contact(self):
        original = '<a href="mailto:admin@hollowgate.quest">Germanò Alfonso</a>'
        edge = '<a href="/cdn-cgi/l/email-protection#' + encode(
            "admin@hollowgate.quest"
        ) + '">Germanò Alfonso</a>'
        self.assertEqual(verifier.normalize_email_protection(edge), original)

    def test_removes_only_known_decoder(self):
        decoder = '<script data-cfasync="false" src="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js"></script>'
        self.assertEqual(verifier.normalize_email_protection("a" + decoder + "b"), "ab")
        for script in [
            '<script src="https://other.invalid/email-decode.min.js"></script>',
            '<script src="/other.js"></script>',
            '<script data-cfasync="false" src="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js">bad()</script>',
        ]:
            self.assertEqual(verifier.normalize_email_protection(script), script)

    def test_wrong_address_and_invalid_hex_are_not_accepted(self):
        for value in [encode("other@example.org"), "0", "gg"]:
            html = '<a href="/cdn-cgi/l/email-protection#' + value + '">Contact</a>'
            self.assertEqual(verifier.normalize_email_protection(html), html)

    def test_stale_content_and_extra_scripts_remain_different(self):
        expected = '<a href="mailto:admin@hollowgate.quest">Germanò Alfonso</a>'
        self.assertNotEqual(verifier.normalize_email_protection(expected.replace("Alfonso", "Stale")), expected)
        self.assertNotEqual(verifier.normalize_email_protection(expected + '<script>bad()</script>'), expected)


if __name__ == "__main__":
    unittest.main()
