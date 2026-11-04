Проверка эмоций - poetry run python -m audio_comprehender.training.train_ser

тестирование poetry run python -m audio_comprehender.tests 

полный анализ - python\AudioComprehender> python run_analysis.py "D:\crowd_data\crowd\crowd_test\dialogs\Phone_ARU_ON.wav"

& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:8080

# Audio Comprehender

Сервис оценки качества звонков консультантов приёмной комиссии. Загруженная запись проходит конвейер:
распознавание речи и разделение по ролям, оценка тона голоса (SER), LLM-анализ текста, итоговый балл.
Результаты сохраняются в БД и доступны через API для графиков и статистики.

Всё работает в Docker: `web` (Django + gunicorn), `worker` (Celery + анализатор на GPU), `beat`,
`postgres`, `redis`, `nginx`, а также `flower` при необходимости.

## Первый запуск

В корне репозитория:

Создание .env

```dotenv
# можно сгенерировать с помощью https://djecrety.ir/
SECRET_KEY=''
LOG_LEVEL='INFO'

# Версия анализатора для поля analyzer_version
ANALYZER_VERSION=21_10_2026_v1

DB_NAME=
DB_USER=
DB_PASSWORD=

# порт для проксти
HTTP_PORT=80
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,.trycloudflare.com,.lhr.life
CSRF_TRUSTED_ORIGINS=http://localhost,https://*.trycloudflare.com,https://*.lhr.life
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Туннель отдаёт сайт по HTTPS: Django должен доверять заголовку X-Forwarded-Proto
USE_X_FORWARDED_PROTO=1

# ключи для api yandex chatgpt
HF_TOKEN=
YANDEX_API_KEY=
YANDEX_FOLDER_ID=

# Сколько звонков обрабатывается одновременно. На CPU параллельные звонки делят одни и те же ядра,
# поэтому по умолчанию 1. Каждый процесс держит модели в памяти (порядка 3-4 ГБ RAM)
WORKER_CONCURRENCY=1

# Размер модели Whisper: medium точнее, small заметно быстрее на CPU.
# Если выбрать модель, которой нет в кэше, она скачается из интернета
WHISPER_MODEL_SIZE=medium

# 1 = модели берутся только из кэша (без интернета). Включай после копирования кэша Hugging Face
HF_HUB_OFFLINE=1
```

```powershell
docker compose build      # первый раз долго: скачиваются torch и библиотеки CUDA
docker compose up --no-start
   
# один раз перенести кэш моделей Hugging Face с ПК в том (около 2 ГБ);
# без этого шага модели скачаются при первом звонке
docker run --rm -v audio-comprehender_hf_cache:/dst -v "$env:USERPROFILE\.cache\huggingface:/src:ro" alpine sh -c "cp -a /src/. /dst/"
   456SRTZCXYFG NLBM \ 
   .?<;LKJHGREWQ  `
docker compose up -d
docker compose exec web python manage.py createsuperuser
```

## Адреса

| Что | Адрес |
|---|---|
| API и Swagger | http://localhost/api/v1/docs/ |
| Проверка работоспособности | http://localhost/health/ |
| Аудиофайлы | http://localhost/media/... |
| Flower (мониторинг Celery) | http://localhost:5555, запускается отдельно (см. ниже) |

Если порт 80 занят, поставь в `.env` `HTTP_PORT=8080` и добавь `http://localhost:8080` в `CSRF_TRUSTED_ORIGINS`.

## Повседневная работа

```powershell
docker compose up -d                          # запустить
docker compose stop                           # остановить (данные сохраняются)
docker compose ps                             # состояние сервисов
docker compose logs -f worker                 # ход обработки звонков (логи web: logs -f web)
docker compose up -d --build                  # применить изменения кода
docker compose --profile tools up -d flower   # запустить Flower
```

## Как пользоваться

1. Создать пользователей в админке Django.
2. Открой Swagger, получи JWT-токен, нажми Authorize и вставь токен.
3. Загрузить звонок (`multipart/form-data`, поле `audio_file`). Руководитель указывает ещё и консультанта,
   консультант загружает звонки от своего имени.
4. Статус звонка меняется `pending → processing → done` (или `failed` с текстом ошибки).
   Готовые оценки, транскрипт и статистика доступны через API.
5. curl.exe "http://localhost/api/v1/schema/?format=json" -o schema.json - получение схемы API

Пакетная загрузка папки со звонками:

```powershell
docker compose cp D:\crowd_data\crowd\crowd_test\dialogs web:/tmp/dialogs
docker compose exec web python manage.py import_calls /tmp/dialogs --consultants 2 3 --limit 3
```

Пересчитать звонки после доработки анализатора: `docker compose exec web python manage.py reprocess_calls --all`
(или `--status failed`, `--exclude-version <версия>`).

Команды для проверки анализатора:

```powershell
Проверка эмоций - poetry run python -m audio_comprehender.training.predict

полный анализ звонка - python run_analysis.py "путь к звонку"
```

