from django.utils.dateparse import parse_date

from call_recognition.models import Call


def calls_for_user(user):
    """Руководитель видит все звонки, сотрудник только звонки своего отдела."""
    qs = Call.objects.select_related("department", "evaluation")
    if user.is_supervisor:
        return qs
    if user.department_id is None:
        return qs.none()
    return qs.filter(department_id=user.department_id)


def _parse_date(value):
    try:
        return parse_date(value) if value else None
    except ValueError:
        return None


def filter_calls(qs, params):
    """Общие фильтры для списка звонков и статистики:
    ?status=done&department=<id>&analyzer_version=<версия>&date_from=2026-10-01&date_to=2026-10-31"""
    if params.get("status"):
        qs = qs.filter(status=params["status"])
    department = params.get("department")
    if department and str(department).isdigit():
        qs = qs.filter(department_id=int(department))
    if params.get("analyzer_version"):
        qs = qs.filter(evaluation__analyzer_version=params["analyzer_version"])
    if d := _parse_date(params.get("date_from")):
        qs = qs.filter(called_at__date__gte=d)
    if d := _parse_date(params.get("date_to")):
        qs = qs.filter(called_at__date__lte=d)
    return qs