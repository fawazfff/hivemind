"""Remove evidence from monthly hiring threads in already-published reports.

This is a deterministic hygiene pass over saved JSON. It does not call Savant or
rewrite the analysis; any claim whose evidence includes a hiring-thread comment
is removed as a whole so the remaining report does not overstate its support.
"""
from copy import deepcopy
from pipeline.filters import is_job_thread


def _is_hiring_quote(item):
    return isinstance(item, dict) and is_job_thread(item.get("story", ""))


def sanitize_report(report):
    clean = deepcopy(report)
    removed = 0

    if "camps" in clean:
        kept = []
        for camp in clean.get("camps", []):
            quotes = camp.get("quotes", [])
            if any(_is_hiring_quote(q) for q in quotes):
                removed += len(quotes)
            else:
                kept.append(camp)
        clean["camps"] = kept

    if "shifts" in clean:
        kept = []
        for shift in clean.get("shifts", []):
            if _is_hiring_quote(shift.get("early")) or _is_hiring_quote(shift.get("late")):
                removed += int(bool(shift.get("early"))) + int(bool(shift.get("late")))
            else:
                kept.append(shift)
        clean["shifts"] = kept

    if "problems" in clean:
        kept = []
        for problem in clean.get("problems", []):
            if _is_hiring_quote(problem):
                removed += 1
            else:
                kept.append(problem)
        clean["problems"] = kept

    for field in ("agree", "split"):
        if field in clean:
            kept = []
            for item in clean.get(field, []):
                if _is_hiring_quote(item.get("a")) or _is_hiring_quote(item.get("b")):
                    removed += int(bool(item.get("a"))) + int(bool(item.get("b")))
                else:
                    kept.append(item)
            clean[field] = kept

    for field in ("only_a", "only_b"):
        if field in clean:
            kept = []
            for item in clean.get(field, []):
                if _is_hiring_quote(item):
                    removed += 1
                else:
                    kept.append(item)
            clean[field] = kept

    if removed:
        checked = clean.setdefault("checked", {})
        checked["ok"] = max(0, int(checked.get("ok", 0)) - removed)
        checked["filtered"] = int(checked.get("filtered", 0)) + removed
    return clean
