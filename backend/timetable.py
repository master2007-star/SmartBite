"""Normalization and validation for per-student weekly timetables."""

import re
from typing import Any

DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
MAX_CLASSES_PER_DAY = 16
MAX_CLASS_NAME_LEN = 80
_HHMM_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def _to_minutes(hhmm: str) -> int:
    m = _HHMM_RE.match(hhmm)
    if not m:
        raise ValueError(f"Invalid time '{hhmm}'; expected HH:MM (00:00-23:59)")
    return int(m.group(1)) * 60 + int(m.group(2))


def normalize_timetable(raw: Any) -> dict[str, dict[str, Any]]:
    """Validate and normalize a weekly timetable keyed by '0'..'6'."""
    if not isinstance(raw, dict):
        raise ValueError("Timetable must be an object keyed by day 0-6")

    for k in raw.keys():
        ks = str(k).strip()
        if ks not in {"0", "1", "2", "3", "4", "5", "6"}:
            raise ValueError(f"Invalid day key '{k}'; expected 0-6")

    normalized: dict[str, dict[str, Any]] = {}
    for day_idx in range(7):
        key = str(day_idx)
        entry = raw.get(key)
        if entry is None and day_idx in raw:
            entry = raw.get(day_idx)
        if entry is None:
            normalized[key] = {"day": DAY_NAMES[day_idx], "classes": []}
            continue
        if not isinstance(entry, dict):
            raise ValueError(f"Day {key} entry must be an object")

        raw_classes = entry.get("classes", [])
        if raw_classes is None:
            raw_classes = []
        if not isinstance(raw_classes, list):
            raise ValueError(f"Day {key} classes must be a list")
        if len(raw_classes) > MAX_CLASSES_PER_DAY:
            raise ValueError(f"Day {key} exceeds maximum {MAX_CLASSES_PER_DAY} classes")

        clean_classes = []
        for idx, item in enumerate(raw_classes):
            if not isinstance(item, dict):
                raise ValueError(f"Day {key} class #{idx + 1} must be an object")
            start = str(item.get("start", "")).strip()
            end = str(item.get("end", "")).strip()
            start_mins = _to_minutes(start)
            end_mins = _to_minutes(end)
            if end_mins <= start_mins:
                raise ValueError(f"Day {key} class end time ({end}) must be after start time ({start})")
            name = str(item.get("name", "")).strip()
            if not name:
                raise ValueError(f"Day {key} class name is required")
            if len(name) > MAX_CLASS_NAME_LEN:
                name = name[:MAX_CLASS_NAME_LEN]
            cid = str(item.get("id", "")).strip() or f"d{key}-{idx + 1}"
            clean_classes.append({
                "id": cid,
                "name": name,
                "start": start,
                "end": end,
            })

        clean_classes.sort(key=lambda c: (_to_minutes(c["start"]), _to_minutes(c["end"])))
        normalized[key] = {
            "day": DAY_NAMES[day_idx],
            "classes": clean_classes,
        }
    return normalized
