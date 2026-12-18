import unittest
from pipeline.filters import is_job_thread, public_comments, redact_emails

class PublicCommentFilterTests(unittest.TestCase):
    def test_redacts_email_addresses(self):
        self.assertEqual(
            redact_emails("Contact me at person@example.com for details."),
            "Contact me at [email redacted] for details."
        )

    def test_identifies_hiring_threads(self):
        self.assertTrue(is_job_thread("Ask HN: Who is hiring? (December 2026)"))
        self.assertTrue(is_job_thread("Who wants to be hired? (December 2026)"))
        self.assertFalse(is_job_thread("What developers think about Kubernetes"))

    def test_public_comments_exclude_job_threads_and_redact_emails(self):
        comments = [
            {"id":"1","story":"Ask HN: Who is hiring?","text":"Role details at jobs@example.com"},
            {"id":"2","story":"Kubernetes in production","text":"Reach me at dev@example.com"}
        ]
        result = public_comments(comments)
        self.assertEqual([item["id"] for item in result], ["2"])
        self.assertNotIn("dev@example.com", result[0]["text"])
        self.assertIn("[email redacted]", result[0]["text"])

if __name__ == "__main__":
    unittest.main()
