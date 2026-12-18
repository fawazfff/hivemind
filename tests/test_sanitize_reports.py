import unittest
import json
import tempfile
from pathlib import Path
from pipeline.sanitize_reports import sanitize_report, sanitize_saved_reports


class SavedReportSanitizationTests(unittest.TestCase):
    def test_removes_entire_comparison_claim_if_either_quote_is_from_hiring_thread(self):
        report = {
            "agree": [{
                "point": "Shared point",
                "a": {"id": "1", "quote": "Valid quote from normal story", "story": "A normal story"},
                "b": {"id": "2", "quote": "Personal detail", "story": "Ask HN: Who wants to be hired? (August 2026)"}
            }],
            "checked": {"ok": 17, "dropped": 1}
        }
        clean = sanitize_report(report)
        self.assertEqual(clean["agree"], [])
        self.assertEqual(clean["checked"]["ok"], 15)
        self.assertEqual(clean["checked"]["filtered"], 2)
        self.assertEqual(clean["checked"]["dropped"], 1)
        self.assertEqual(len(report["agree"]), 1, "input object must not be mutated")

    def test_keeps_clean_evidence_unchanged(self):
        report = {
            "camps": [{"name": "Camp", "quotes": [
                {"id": "1", "story": "A normal story", "quote": "A checked quote"}
            ]}],
            "checked": {"ok": 1, "dropped": 0}
        }
        clean = sanitize_report(report)
        self.assertEqual(clean, report)

    def test_removes_a_camp_as_a_whole_if_one_quote_is_from_a_hiring_thread(self):
        report = {
            "camps": [{"name": "Camp", "quotes": [
                {"id": "1", "story": "A normal story", "quote": "Valid quote"},
                {"id": "2", "story": "Ask HN: Who is hiring? (December 2026)", "quote": "Contact details"}
            ]}],
            "checked": {"ok": 2, "dropped": 0}
        }
        clean = sanitize_report(report)
        self.assertEqual(clean["camps"], [])
        self.assertEqual(clean["checked"]["ok"], 0)
        self.assertEqual(clean["checked"]["filtered"], 2)


    def test_saved_report_writer_produces_valid_json_with_real_newline(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            reports = root / "site" / "reports"
            reports.mkdir(parents=True)
            source = {
                "camps": [{"point": "Hiring", "quotes": [
                    {"quote": "email me at person@example.com", "story": "Ask HN: Who wants to be hired? (December 2026)"}
                ]}],
                "checked": {"ok": 1, "dropped": 0}
            }
            target = reports / "sample.json"
            target.write_text(json.dumps(source), encoding="utf-8")
            changed = sanitize_saved_reports(root)
            self.assertEqual(len(changed), 1)
            written = target.read_text(encoding="utf-8")
            self.assertTrue(written.endswith(chr(10)))
            self.assertFalse(written.endswith(chr(92) + "n"))
            self.assertIsInstance(json.loads(written), dict)


if __name__ == "__main__":
    unittest.main()

