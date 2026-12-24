from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parent


class CustomDiceReleaseSafety(unittest.TestCase):
    def setUp(self):
        self.release = (ROOT / "release-custom-dice.sh").read_text(encoding="utf8")
        self.qa = (ROOT / "custom-dice-candidate-qa.py").read_text(encoding="utf8")
        self.package = (ROOT / "package-custom-dice.py").read_text(encoding="utf8")

    def test_clone_candidate_precedes_source_migration_and_swap(self):
        qa = self.release.index('python3 "$ROOT/custom-dice-candidate-qa.py"')
        ddl = self.release.index('-d hollowgate -v ON_ERROR_STOP=1 < "$ROOT/custom-dice-all.sql"')
        api = self.release.index('api_changed=1\n "${compose[@]}"')
        ui = self.release.index('mv -f "$WEB/.index.$ID" "$WEB/index.html"')
        self.assertLess(qa, ddl)
        self.assertLess(ddl, api)
        self.assertLess(api, ui)

    def test_atomic_sql_envelope_and_baseline(self):
        self.assertIn('"BEGIN;", "SET LOCAL lock_timeout=', self.package)
        self.assertIn('combined += ["COMMIT;", ""]', self.package)
        self.assertIn("SQL differs from the successful operator rehearsal", self.package)
        self.assertIn("API baseline changed", self.release)
        self.assertIn("Compose environment differs from live API", self.release)

    def test_rollback_preserves_data_and_old_assets(self):
        self.assertIn("ROLLBACK_OK: previous API/index restored", self.release)
        self.assertIn('if [[ ! -e "$WEB/assets/$name" ]];then', self.release)
        self.assertNotIn("dropdb", self.release)
        self.assertNotIn("rm -rf", self.release)
        self.assertIn("unknown newer frontend", self.release)
        self.assertIn("unknown newer API", self.release)

    def test_candidate_has_no_public_port_or_root_identity(self):
        self.assertIn('"/run/secrets/"', self.qa)
        self.assertIn('"--read-only"', self.qa)
        self.assertIn('"--cap-drop=ALL"', self.qa)
        self.assertNotIn('"--publish"', self.qa)
        self.assertNotIn('"--network=host"', self.qa)
        self.assertIn('if user in ("", "root", "0", "0:0")', self.qa)

    def test_candidate_identity_and_queries_are_clone_scoped(self):
        self.assertIn('re.fullmatch(r"hg_dice_clone_', self.qa)
        self.assertIn('"-d", clone', self.qa)
        self.assertNotIn('"-d", "hollowgate"', self.qa)
        self.assertIn("@example.invalid", self.qa)
        self.assertIn("No source DB writes have occurred up to here", self.release)

    def test_existing_flags_and_immutable_copy_are_checked(self):
        self.assertIn("Existing feature flag changed", self.release)
        self.assertIn("mv -T", self.release)
        self.assertIn("chown -R root:root", self.release)
        self.assertIn("sha256sum --quiet --check", self.release)
        self.assertIn("hardlink in bundle", self.release)


if __name__ == "__main__":
    unittest.main()
