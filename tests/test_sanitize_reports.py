import unittest
from pipeline.sanitize_reports import sanitize_report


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


if __name__ == "__main__":
    unittest.main()
