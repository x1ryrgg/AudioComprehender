"""Маскирование персональных данных в тексте транскрипта.

Всё работает локально (регулярные выражения и словарь имён): текст не уходит во внешние сервисы.
Персональные данные заменяются метками: [ФИО], [ТЕЛЕФОН], [EMAIL], [НОМЕР], [АДРЕС], [ДАТА_РОЖДЕНИЯ].

ВАЖНО: это эвристики, а не гарантия. Распознанная речь приходит в нижнем регистре и без пунктуации,
поэтому редкое или неизвестное имя может остаться в тексте. Перед работой с реальными записями результат
нужно проверить на выборке и согласовать меры защиты с ответственным за персональные данные.
"""
from __future__ import annotations

import copy
import re
from collections import Counter
from dataclasses import dataclass, field
from typing import Any

from .names import AMBIGUOUS_FORMS, FIRST_NAME_FORMS, NAME_STOPWORDS

PERSON, PHONE, EMAIL, NUMBER, ADDRESS, BIRTH = "PERSON", "PHONE", "EMAIL", "NUMBER", "ADDRESS", "BIRTH"

LABELS = {
    PERSON: "[ФИО]",
    PHONE: "[ТЕЛЕФОН]",
    EMAIL: "[EMAIL]",
    NUMBER: "[НОМЕР]",
    ADDRESS: "[АДРЕС]",
    BIRTH: "[ДАТА_РОЖДЕНИЯ]",
}

# ключи словаря отчёта, значения которых не маскируем (служебные поля)
_SKIP_KEYS = {"audio_path", "analyzer_version", "role", "emotion"}


@dataclass
class RedactionResult:
    text: str
    counts: dict[str, int] = field(default_factory=dict)  # сколько фрагментов каждого типа заменено


# ---------------------------------------------------------------- токены

_TOKEN_RE = re.compile(r"\w+(?:[-']\w+)*")


def _norm(token: str) -> str:
    return token.lower().replace("ё", "е")


_LABEL_RE = re.compile(r"\[(?:ФИО|ТЕЛЕФОН|EMAIL|НОМЕР|АДРЕС|ДАТА_РОЖДЕНИЯ)\]")


def _tokenize(text: str) -> list[tuple[int, int, str]]:
    # слова внутри уже поставленных меток ([ФИО] и т.п.) пропускаем, чтобы повторная обработка ничего не меняла
    labels = [(m.start(), m.end()) for m in _LABEL_RE.finditer(text)]
    return [
        (m.start(), m.end(), _norm(m.group()))
        for m in _TOKEN_RE.finditer(text)
        if not any(start <= m.start() < end for start, end in labels)
    ]


# ---------------------------------------------------------------- email

_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_SPOKEN_EMAIL_RE = re.compile(r"(?<!\w)[\w.-]+\s+(?:собака|at)\s+[\w.-]+(?:\s+точка\s+\w+)+", re.I)


def _email_spans(text: str):
    for m in _EMAIL_RE.finditer(text):
        yield m.start(), m.end(), EMAIL
    for m in _SPOKEN_EMAIL_RE.finditer(text):
        yield m.start(), m.end(), EMAIL


# ---------------------------------------------------------------- телефоны и номера документов

# Группа цифр с разделителями (пробел, дефис, скобки). Точки не входят: даты вида 20.07.2026 не трогаем
_DIGIT_RUN_RE = re.compile(r"(?<![\w.,/])\+?\d[\d\s\-()]*\d(?!\w)")
_SHORT_PHONE_RE = re.compile(r"(?<![\w.,/-])\d{2,3}-\d{2}-\d{2}(?![\w-])")
_NUM_TRIGGER_RE = re.compile(
    r"(?:паспорт\w*|серия|серии|снилс\w*|инн|карт[аыуе]|полис\w*|номер\w*|№)\s+"
    r"(?:[^\W\d_]+\s+){0,2}(\d+(?:[\s\-]\d+){0,5})",
    re.I,
)


def _digit_kind(raw: str) -> str | None:
    digits = re.sub(r"\D", "", raw)
    n = len(digits)
    has_format = any(ch in raw for ch in "()-+")
    has_space = bool(re.search(r"\s", raw))
    if not (n >= 10 or (n >= 7 and has_format) or (n >= 8 and not has_space)):
        return None
    if raw.lstrip().startswith("+") or (n == 11 and digits[0] in "78") or (n == 10 and digits[0] == "9") or n <= 7:
        return PHONE
    return NUMBER


def _number_spans(text: str):
    for m in _DIGIT_RUN_RE.finditer(text):
        kind = _digit_kind(m.group())
        if kind:
            yield m.start(), m.end(), kind
    for m in _SHORT_PHONE_RE.finditer(text):
        yield m.start(), m.end(), PHONE
    for m in _NUM_TRIGGER_RE.finditer(text):
        if len(re.sub(r"\D", "", m.group(1))) >= 4:
            yield m.start(1), m.end(1), NUMBER


_NUMWORDS = frozenset(
    """
ноль нуль один одна одно два две три четыре пять шесть семь восемь девять десять одиннадцать двенадцать
тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать двадцать тридцать сорок
пятьдесят шестьдесят семьдесят восемьдесят девяносто сто двести триста четыреста пятьсот шестьсот семьсот
восемьсот девятьсот плюс
""".split()
)
_PHONE_CONTEXT = frozenset("телефон телефона номер номера мобильный мобильного сотовый звоните позвоните набирайте".split())


def _spoken_number_spans(tokens):
    """Длинные последовательности чисел словами («восемь девятьсот шестнадцать ...»): номер телефона."""
    i, n = 0, len(tokens)
    while i < n:
        if tokens[i][2].isdigit() or tokens[i][2] in _NUMWORDS:
            j = i
            while j < n and (tokens[j][2].isdigit() or tokens[j][2] in _NUMWORDS):
                j += 1
            if j - i >= 6:
                context = {t[2] for t in tokens[max(0, i - 3) : i]}
                yield tokens[i][0], tokens[j - 1][1], PHONE if context & _PHONE_CONTEXT else NUMBER
            i = j
        else:
            i += 1


# ---------------------------------------------------------------- дата рождения

_MONTHS = frozenset(
    "января февраля марта апреля мая июня июля августа сентября октября ноября декабря "
    "январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь".split()
)
_ORDINALS = frozenset(
    """
первое второе третье четвертое пятое шестое седьмое восьмое девятое десятое одиннадцатое двенадцатое
тринадцатое четырнадцатое пятнадцатое шестнадцатое семнадцатое восемнадцатое девятнадцатое двадцатое тридцатое
первого второго третьего четвертого пятого шестого седьмого восьмого девятого десятого одиннадцатого
двенадцатого тринадцатого четырнадцатого пятнадцатого шестнадцатого семнадцатого восемнадцатого девятнадцатого
двадцатого тридцатого сорокового пятидесятого шестидесятого семидесятого восьмидесятого девяностого
двухтысячного тысяча тысячи тысяч года год г
""".split()
)
_DATE_TOKENS = _MONTHS | _ORDINALS | _NUMWORDS


def _birth_spans(tokens):
    for i, (_, _, t) in enumerate(tokens):
        if not (t.startswith("родил") or t.startswith("рожден")):
            continue
        j = i + 1
        while j < len(tokens) and j - i <= 8 and (tokens[j][2].isdigit() or tokens[j][2] in _DATE_TOKENS):
            j += 1
        if j > i + 1:
            yield tokens[i + 1][0], tokens[j - 1][1], BIRTH


# ---------------------------------------------------------------- адреса

_STREET_RE = re.compile(
    r"(?<!\w)(?:улиц\w*|ул\.?|проспект\w*|пр-т|переул\w*|пер\.|бульвар\w*|шоссе|набережн\w*|площад\w*)\s+"
    r"(?:[^\W\d_]+[\s-]+){0,2}?(?:дом|д\.?)\s*\d+\w?"
    r"(?:\s*,?\s*(?:корпус|к\.?|строение)\s*\d+)?"
    r"(?:\s*,?\s*(?:квартир\w*|кв\.?)\s*\d+)?",
    re.I,
)
_FLAT_RE = re.compile(r"(?<!\w)(?:квартир\w*|кв\.)\s*\d+", re.I)
_ADDRESS_TRIGGERS = (("мой", "адрес"), ("живу", "по", "адресу"), ("проживаю", "по", "адресу"), ("прописан", "по", "адресу"),
                     ("прописана", "по", "адресу"), ("адрес", "прописки"), ("адрес", "проживания"))


def _address_spans(text: str, tokens):
    for m in _STREET_RE.finditer(text):
        yield m.start(), m.end(), ADDRESS
    for m in _FLAT_RE.finditer(text):
        yield m.start(), m.end(), ADDRESS
    # после «мой адрес ...» маскируем до 8 следующих слов
    norm = [t[2] for t in tokens]
    for trigger in _ADDRESS_TRIGGERS:
        size = len(trigger)
        for i in range(len(tokens) - size + 1):
            if tuple(norm[i : i + size]) == trigger:
                end = min(len(tokens), i + size + 8)
                if end > i + size:
                    yield tokens[i + size][0], tokens[end - 1][1], ADDRESS


# ---------------------------------------------------------------- ФИО

_STRONG_PATRONYMIC_RE = re.compile(r"^[а-я]{2,}(?:ович|евич|ьич|овна|евна|оглы|кызы)[а-я]{0,3}$")
_WEAK_PATRONYMIC_RE = re.compile(r"^[а-я]{2,}ична(?:я|ы|е|у|ой|ою)?$")
_SURNAME_RE = re.compile(
    r"^[а-я]{3,}(?:ов|ев|ин|ын|ский|цкий|ская|цкая|ова|ева|ина|ына|енко|ук|юк|ян|дзе)"
    r"(?:а|у|ым|ой|ом|е|ого|ому|ем|ы|их|ими)?$"
)
# частые слова, похожие на фамилии по окончанию
_NOT_SURNAMES = frozenset(
    "один магазин господин гражданин машина картина причина середина долина равнина мужчина "
    "часов годов слов документов рублей".split()
)
_STRONG_TRIGGERS = (("меня", "зовут"), ("моя", "фамилия"), ("мое", "имя"), ("мою", "фамилию"))


def _first_name_parts(token: str):
    return token.split("-") if "-" in token else [token]


def _is_first_name(token: str, ambiguous: bool = False) -> bool:
    parts = _first_name_parts(token)
    if all(p in FIRST_NAME_FORMS for p in parts):
        return True
    return ambiguous and all(p in FIRST_NAME_FORMS or p in AMBIGUOUS_FORMS for p in parts)


def _is_patronymic(token: str, strong_only: bool = True) -> bool:
    return bool(_STRONG_PATRONYMIC_RE.match(token) or (not strong_only and _WEAK_PATRONYMIC_RE.match(token)))


def _is_surname_like(token: str) -> bool:
    return token not in _NOT_SURNAMES and bool(_SURNAME_RE.match(token))


def _is_name_like(token: str) -> bool:
    return _is_first_name(token, ambiguous=True) or _is_patronymic(token, strong_only=False) or _is_surname_like(token)


def _person_spans(tokens):
    n = len(tokens)
    norm = [t[2] for t in tokens]
    marked = [False] * n

    def usable(idx: int) -> bool:
        return 0 <= idx < n and norm[idx].isalpha() or (0 <= idx < n and "-" in norm[idx] and not norm[idx][0].isdigit())

    # 1. сильные триггеры: «меня зовут ...», «моя фамилия ...»
    for trigger in _STRONG_TRIGGERS:
        size = len(trigger)
        for i in range(n - size + 1):
            if tuple(norm[i : i + size]) != trigger:
                continue
            j = i + size
            if j < n and usable(j) and norm[j] not in NAME_STOPWORDS:
                marked[j] = True
                j += 1
                taken = 1
                while j < n and taken < 3 and usable(j) and norm[j] not in NAME_STOPWORDS and _is_name_like(norm[j]):
                    marked[j] = True
                    j += 1
                    taken += 1

    # 2. слабый триггер «зовут» (без «меня»): маскируем только слова, похожие на имя
    for i in range(n):
        if norm[i] == "зовут" and not (i > 0 and norm[i - 1] == "меня"):
            j, taken = i + 1, 0
            while j < n and taken < 3 and usable(j) and norm[j] not in NAME_STOPWORDS and _is_name_like(norm[j]):
                marked[j] = True
                j += 1
                taken += 1

    # 3. имена из словаря и отчества: расширяем на соседние фамилии и отчества
    for i in range(n):
        if not usable(i) or norm[i] in NAME_STOPWORDS:
            continue
        is_name = _is_first_name(norm[i])
        is_patr = _is_patronymic(norm[i])
        if not (is_name or is_patr):
            continue
        marked[i] = True
        # вправо: отчество или фамилия, затем ещё одно слово
        j = i + 1
        while j < n and j <= i + 2 and usable(j) and norm[j] not in NAME_STOPWORDS and (
            _is_patronymic(norm[j], strong_only=False) or _is_surname_like(norm[j]) or _is_first_name(norm[j], ambiguous=True)
        ):
            marked[j] = True
            j += 1
        # влево: фамилия перед именем («петров иван»)
        k = i - 1
        if k >= 0 and usable(k) and norm[k] not in NAME_STOPWORDS and (_is_surname_like(norm[k]) or (is_patr and _is_first_name(norm[k], ambiguous=True))):
            marked[k] = True

    # объединяем подряд идущие помеченные слова в один фрагмент
    i = 0
    while i < n:
        if marked[i]:
            j = i
            while j + 1 < n and marked[j + 1]:
                j += 1
            yield tokens[i][0], tokens[j][1], PERSON
            i = j + 1
        else:
            i += 1


# ---------------------------------------------------------------- основная функция

def _collect_spans(text: str, role: str | None):
    tokens = _tokenize(text)
    spans: list[tuple[int, int, str]] = []
    spans.extend(_email_spans(text))
    spans.extend(_number_spans(text))
    spans.extend(_spoken_number_spans(tokens))
    spans.extend(_person_spans(tokens))
    if role != "manager":
        # адрес и дата рождения касаются звонящего; у консультанта это адрес вуза и сроки, их не скрываем
        spans.extend(_birth_spans(tokens))
        spans.extend(_address_spans(text, tokens))
    return spans


def _merge(spans):
    spans = sorted(spans, key=lambda s: (s[0], -(s[1] - s[0])))
    merged, last_end = [], -1
    for start, end, kind in spans:
        if start >= last_end:
            merged.append((start, end, kind))
            last_end = end
    return merged


def redact_text(text: str, role: str | None = None) -> RedactionResult:
    """Заменяет персональные данные в тексте метками. role="manager" отключает маскирование адреса и дат."""
    if not text or not isinstance(text, str):
        return RedactionResult(text or "", {})
    spans = _merge(_collect_spans(text, role))
    if not spans:
        return RedactionResult(text, {})
    counts: Counter[str] = Counter()
    out, pos = [], 0
    for start, end, kind in spans:
        out.append(text[pos:start])
        out.append(LABELS[kind])
        counts[kind] += 1
        pos = end
    out.append(text[pos:])
    return RedactionResult("".join(out), dict(counts))


# ---------------------------------------------------------------- транскрипт и отчёт

def _copy_with(obj: Any, **changes: Any) -> Any:
    """Копия объекта с заменёнными полями; работает для dataclass (в том числе frozen), namedtuple и обычных классов."""
    if isinstance(obj, tuple) and hasattr(obj, "_replace"):  # namedtuple
        return obj._replace(**changes)
    clone = copy.copy(obj)  # сохраняет все поля, включая вычисляемые
    for key, value in changes.items():
        object.__setattr__(clone, key, value)
    return clone


def redact_transcript(transcript: Any) -> tuple[Any, dict[str, int]]:
    """Возвращает копию транскрипта с замаскированными репликами и счётчик замен по типам.

    Ожидается объект с полем segments, где у каждой реплики есть text и speaker; роль консультанта определяется
    по transcript.manager_speaker (если поля нет, адреса и даты маскируются во всех репликах).
    """
    manager = getattr(transcript, "manager_speaker", None)
    total: Counter[str] = Counter()
    segments = []
    for segment in transcript.segments:
        role = "manager" if manager is not None and getattr(segment, "speaker", None) == manager else None
        result = redact_text(segment.text, role)
        total.update(result.counts)
        segments.append(_copy_with(segment, text=result.text))
    return _copy_with(transcript, segments=segments), dict(total)


def _walk(value: Any, counts: Counter, role: str | None = None):
    if isinstance(value, str):
        result = redact_text(value, role)
        counts.update(result.counts)
        return result.text
    if isinstance(value, list):
        return [_walk(item, counts, role) for item in value]
    if isinstance(value, dict):
        item_role = value.get("role") if isinstance(value.get("role"), str) else role
        return {
            key: (item if key in _SKIP_KEYS else _walk(item, counts, "manager" if item_role == "manager" else None))
            for key, item in value.items()
        }
    return value


def redact_report_dict(data: dict) -> tuple[dict, dict[str, int]]:
    """Второй рубеж защиты: маскирует все строки в готовом отчёте анализатора (транскрипт, ответ LLM, флаги)."""
    counts: Counter[str] = Counter()
    cleaned = _walk(data, counts)
    return cleaned, dict(counts)