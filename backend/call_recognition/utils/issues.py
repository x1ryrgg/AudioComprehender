"""Статистика для страницы «Аналитика»: плохие звонки и их ошибки.

Плохим считается звонок с итоговой оценкой ниже порога (по умолчанию 5 из 10). Рискованные формулировки и
вопросы без ответа берутся из ответа LLM по всем обработанным звонкам, чтобы замечания были видны и в звонках
с нормальным итогом.
"""
from collections import Counter

from django.db.models import Count

from call_recognition.utils.stats import CRITERIA, _criteria_avgs, _flag_type

DEFAULT_THRESHOLD = 5.0
MAX_ITEMS = 100


def _number(value, default, cast):
    try:
        return cast(value)
    except (TypeError, ValueError):
        return default



def _items(value) -> list[str]:
    """Список строк из JSON-поля (LLM иногда возвращает не список или пустые строки)."""
    if not isinstance(value, list):
        return []
    return [str(item).strip() for item in value if str(item).strip()]


def _entry(row, text: str) -> dict:
    return {
        "text": text,
        "call_id": row["id"],
        "department": row["department__name"],
        "called_at": row["called_at"],
        "final_score": row["evaluation__final_score"],
    }


def _worst_first(items: list[dict], limit: int) -> list[dict]:
    # сортировка устойчивая: среди равных оценок новые звонки остаются выше
    return sorted(items, key=lambda i: i["final_score"] if i["final_score"] is not None else 99)[:limit]


def build_issues_stats(qs, threshold: float = DEFAULT_THRESHOLD, limit: int = 30, versions_qs=None) -> dict:
    """qs: обработанные звонки (status=done) с учётом фильтров. versions_qs: те же звонки без фильтра по версии."""
    limit = max(1, min(limit, MAX_ITEMS))
    rows = qs.values(
        "id", "original_filename", "department_id", "department__name", "called_at",
        "evaluation__final_score", "evaluation__flags", "evaluation__text_analysis",
    )

    overall = {"calls": 0, "bad_calls": 0, "risky_calls": 0, "unanswered_calls": 0}
    departments: dict = {}
    flag_counter: Counter = Counter()
    bad_analyses: list = []
    risky_items: list = []
    unanswered_items: list = []
    bad_calls: list = []

    for row in rows:
        score = row["evaluation__final_score"]
        analysis = row["evaluation__text_analysis"] or {}
        flags = row["evaluation__flags"] or []
        risky = _items(analysis.get("risky_statements"))
        unanswered = _items(analysis.get("unanswered_questions"))
        is_bad = score is not None and score < threshold

        dept = departments.setdefault(
            row["department_id"],
            {
                "department_id": row["department_id"],
                "name": row["department__name"],
                "calls": 0,
                "bad_calls": 0,
                "risky_calls": 0,
                "unanswered_calls": 0,
            },
        )
        for target in (overall, dept):
            target["calls"] += 1
            target["bad_calls"] += int(is_bad)
            target["risky_calls"] += int(bool(risky))
            target["unanswered_calls"] += int(bool(unanswered))

        for flag in flags:
            flag_counter[_flag_type(str(flag))] += 1
        risky_items.extend(_entry(row, text) for text in risky)
        unanswered_items.extend(_entry(row, text) for text in unanswered)

        if is_bad:
            bad_analyses.append(analysis)
            if risky:
                top_kind, top_issue = "risky", risky[0]
            elif unanswered:
                top_kind, top_issue = "unanswered", unanswered[0]
            elif flags:
                top_kind, top_issue = "flag", str(flags[0])
            else:
                top_kind, top_issue = "", ""
            bad_calls.append(
                {
                    "id": row["id"],
                    "original_filename": row["original_filename"],
                    "department": {"id": row["department_id"], "name": row["department__name"]},
                    "called_at": row["called_at"],
                    "final_score": score,
                    "flag_types": sorted({_flag_type(str(flag)) for flag in flags}),
                    "top_kind": top_kind,
                    "top_issue": top_issue,
                }
            )

    def share(bad: int, total: int) -> float:
        return round(bad / total, 2) if total else 0.0

    overall["bad_share"] = share(overall["bad_calls"], overall["calls"])
    by_department = sorted(
        ({**d, "bad_share": share(d["bad_calls"], d["calls"])} for d in departments.values()),
        key=lambda d: (-d["bad_share"], -d["bad_calls"], d["name"]),
    )

    # слабые места: средние оценки по критериям только в плохих звонках, от самых низких
    averages = _criteria_avgs(bad_analyses)
    weak_criteria = sorted(
        ({"key": key, "label": label, "avg": averages[key]} for key, label in CRITERIA.items() if averages[key] is not None),
        key=lambda item: item["avg"],
    )

    versions = [
        {"version": row["evaluation__analyzer_version"] or "unknown", "calls": row["calls"]}
        for row in (versions_qs if versions_qs is not None else qs)
        .values("evaluation__analyzer_version")
        .annotate(calls=Count("id"))
        .order_by("-calls")
    ]

    return {
        "threshold": threshold,
        "overall": overall,
        "by_department": by_department,
        "weak_criteria": weak_criteria,
        "flag_types": [{"type": t, "count": c} for t, c in flag_counter.most_common()],
        "risky_statements": _worst_first(risky_items, limit),
        "unanswered_questions": _worst_first(unanswered_items, limit),
        "bad_calls": _worst_first([{**c} for c in bad_calls], limit * 2),
        "analyzer_versions": versions,
    }