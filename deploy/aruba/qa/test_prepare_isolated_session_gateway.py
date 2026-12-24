import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "Caddyfile.staging-isolated").read_text(encoding="utf-8")
spec = importlib.util.spec_from_file_location(
    "isolated_session_gateway", Path(__file__).with_name("prepare-isolated-session-gateway.py")
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SessionGatewayCandidateTest(unittest.TestCase):
    def test_api_proxy_includes_signaling_without_exposing_static_assets(self):
        candidate = module.prepare(SOURCE)
        self.assertIn("basic_auth @private bcrypt", candidate)
        self.assertIn("path /vtt/*\n    not path /vtt/ /vtt/assets/*", candidate)
        self.assertLess(candidate.index("handle @vttAPI"), candidate.index("handle_path /vtt/*"))
        self.assertIn("reverse_proxy aruba-auth-staging:3000", candidate)
        self.assertEqual(candidate.count("staging.hollowgate.quest {"), 1)
        self.assertIn("img-src 'self' blob: data: https:; font-src 'self'", candidate)
        self.assertNotIn("img-src 'self'; font-src", candidate)
        self.assertIn("img-src 'self'; font-src 'self'", SOURCE)
        with self.assertRaises(ValueError):
            module.prepare(candidate)

    def test_public_or_unguarded_config_is_refused(self):
        with self.assertRaises(ValueError):
            module.prepare(SOURCE + "\nwww.hollowgate.quest {\n}\n")
        with self.assertRaises(ValueError):
            module.prepare(SOURCE.replace("basic_auth @private bcrypt", "# removed"))
        with self.assertRaises(ValueError):
            module.prepare(SOURCE.replace("img-src 'self';", "img-src *;"))


if __name__ == "__main__":
    unittest.main()
