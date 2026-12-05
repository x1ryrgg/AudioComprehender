import random
import uuid
from datetime import timedelta
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from call_recognition.models import User, Department, Call
from call_recognition.utils.processing import enqueue_processing
from call_recognition.utils.constants import ALLOWED_EXTENSIONS


class Command(BaseCommand):
    help = "Загружает все аудиофайлы из папки как звонки и ставит их на обработку"

    def add_arguments(self, parser):
        parser.add_argument("directory", help="папка с аудиофайлами")
        parser.add_argument(
            "--departments", nargs="+", type=int, required=True,
            help="id отделов; звонки распределяются между ними по кругу",
        )
        parser.add_argument("--recursive", action="store_true", help="искать и во вложенных папках")
        parser.add_argument(
            "--spread-days", type=int, default=0,
            help="проставить звонкам случайные даты за последние N дней (для наглядной аналитики)",
        )
        parser.add_argument("--limit", type=int, default=0, help="загрузить не больше N файлов")
        parser.add_argument(
            "--skip-existing", action="store_true",
            help="пропускать файлы, чьё имя уже есть среди загруженных звонков",
        )
        parser.add_argument("--uploaded-by", type=int, help="id пользователя, от имени которого загружаем")

    def handle(self, *args, **opts):
        directory = Path(opts["directory"])
        if not directory.is_dir():
            raise CommandError(f"Папка не найдена: {directory}")

        found = {d.pk: d for d in Department.objects.filter(pk__in=opts["departments"], is_active=True)}
        missing = sorted(set(opts["departments"]) - set(found))
        if missing:
            raise CommandError(f"Не найдены активные отделы с id: {missing}")
        departments = [found[pk] for pk in opts["departments"]]

        uploaded_by = None
        if opts["uploaded_by"]:
            uploaded_by = User.objects.filter(pk=opts["uploaded_by"]).first()
            if uploaded_by is None:
                raise CommandError(f"Не найден пользователь с id {opts['uploaded_by']}")

        pattern = "**/*" if opts["recursive"] else "*"
        files = sorted(
            p for p in directory.glob(pattern)
            if p.is_file() and p.suffix.lower() in ALLOWED_EXTENSIONS
        )
        if opts["skip_existing"]:
            existing = set(Call.objects.values_list("original_filename", flat=True))
            files = [p for p in files if p.name not in existing]
        if opts["limit"]:
            files = files[: opts["limit"]]
        if not files:
            self.stdout.write("Подходящих файлов не найдено")
            return

        now = timezone.now()
        spread = opts["spread_days"]
        for index, path in enumerate(files):
            called_at = now - timedelta(days=random.uniform(0, spread)) if spread else now
            call = Call(
                department=departments[index % len(departments)],
                uploaded_by=uploaded_by,
                original_filename=path.name,
                called_at=called_at,
            )
            with path.open("rb") as fh:
                # случайное имя в хранилище: в названии файла могут быть фамилии
                call.audio_file.save(f"{uuid.uuid4().hex}{path.suffix.lower()}", File(fh))
            enqueue_processing(call)
            self.stdout.write(f"[{index + 1}/{len(files)}] {path.name} -> звонок #{call.pk} ({call.department})")

        self.stdout.write(self.style.SUCCESS(
            f"Поставлено в очередь: {len(files)}. Следи за воркером Celery, обработка идёт по одному звонку."
        ))