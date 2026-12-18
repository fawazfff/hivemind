"""Remove evidence from monthly hiring threads in already-published reports.

This is a deterministic hygiene pass over saved JSON. It does not call Savant or
rewrite the analysis; any claim whose evidence includes a hiring-thread comment
is removed as a whole so the remaining report does not overstate its support.
"""
from copy import deepcopy
import json
from pathlib import Path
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


def sanitize_saved_reports(root=None):
    root = Path(root) if root else Path(__file__).resolve().parents[1]
    changed = []
    for folder in (root / "site" / "reports", root / "site" / "compare"):
        if not folder.exists():
            continue
        for path in sorted(folder.glob("*.json")):
            original = json.loads(path.read_text(encoding="utf-8"))
            cleaned = sanitize_report(original)
            if cleaned != original:
                path.write_text(json.dumps(cleaned, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
                changed.append((str(path.relative_to(root)), cleaned.get("checked", {}).get("filtered", 0)))
    return changed


if __name__ == "__main__":
    for path, count in sanitize_saved_reports():
        print(f"sanitized {path}: {count} hiring-thread citations excluded")
