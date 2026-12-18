"""Public-data filters for saved Hacker News topic datasets."""
import re

EMAIL_RE = re.compile(r'(?<![\w.+-])[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}(?![\w.-])', re.I)
JOB_THREAD_RE = re.compile(r'^\s*(?:ask hn:\s*)?who (?:is hiring|wants to be hired)\b', re.I)

def redact_emails(text):
    return EMAIL_RE.sub('[email redacted]', str(text or ''))

def is_job_thread(story):
    return bool(JOB_THREAD_RE.search(str(story or '')))

def public_comments(comments):
    """Exclude monthly hiring threads and redact email addresses in comment text."""
    cleaned = []
    for comment in comments:
        if is_job_thread(comment.get('story', '')):
            continue
        item = dict(comment)
        item['text'] = redact_emails(item.get('text', ''))
        cleaned.append(item)
    return cleaned
