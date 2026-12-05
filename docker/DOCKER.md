# Запуск в Docker

Один образ (`backend/Dockerfile`) запускается в нескольких ролях: `web` (gunicorn), `worker` (Celery + анализатор),
`beat`, `flower`. Рядом `postgres`, `redis` и `nginx`. Образ nginx собирается вместе с интерфейсом (React): сайт
открывается на http://localhost/, а `/api`, `/admin` и статика проксируются в Django, аудиофайлы nginx отдаёт сам.
Вычисления идут на CPU, CUDA-библиотеки в образ не ставятся. Для разработки интерфейса его можно запускать отдельно
(`npm run dev`, см. `frontend/README.md`).

## Структура

```
docker-compose.yml
.env.example           -> копия .env (настройки docker compose, в git не коммитится)
docker/nginx/Dockerfile       (сборка интерфейса React и nginx)
docker/nginx/default.conf     (два входа: 80 локальный, 8080 для туннеля)
docker/nginx/app-locations.conf
backend/
  Dockerfile
  .dockerignore        (training, ser_model_checkpoints, .venv, .env, media, logs не попадают в образ)
  docker/entrypoint.sh (роли: web | worker | beat | flower)
  docker/lock_to_requirements.py (poetry.lock -> зависимости для pip, torch ставится CPU-сборкой)
  scripts/check_models.py (проверка моделей внутри контейнера)
  config/settings.py   (логи в stdout, WhiteNoise, nplusone только при DEBUG)
```

## Как собирается образ

Образ строится по `backend/poetry.lock`, а не по `pyproject.toml`: скрипт `lock_to_requirements.py` берёт из lock те же
версии пакетов, что и на твоём ПК, но отбрасывает `torch`, `triton` и `nvidia-*` (они нужны только для GPU) и пакеты
только для Windows. `torch` и `torchaudio` тех же версий ставятся отдельно, CPU-сборкой с индекса PyTorch.
Поэтому `poetry.lock` должен быть актуальным (после `poetry add` его нужно коммитить). Локальный запуск на Windows
с GPU не меняется.

## 1. Один раз подготовить

1. Убедись, что в `backend/poetry.lock` есть `gunicorn` и `whitenoise` (`poetry add gunicorn whitenoise`).
2. Замени `backend/config/settings.py` присланным (если правил его после последней отправки, сравни файлы).
3. В корне репозитория: скопировать `.env.example` в `.env` и заполнить `SECRET_KEY`, `DB_PASSWORD`, `HF_TOKEN`,
   `YANDEX_API_KEY`, `YANDEX_FOLDER_ID`. Убедись, что `.env` есть в `.gitignore`.
4. Docker Desktop: для расчётов на CPU нужны ядра и память. В настройках (Resources) или в `.wslconfig` дай WSL2
   не меньше 8 ГБ RAM.

## 2. Сборка и первый запуск

```powershell
docker compose build            # первый раз долго: скачиваются библиотеки
docker compose up --no-start    # создаёт тома и контейнеры, ничего не запуская

# Один раз перенести кэш моделей Hugging Face с твоего ПК в том (около 2 ГБ)
docker run --rm -v audio-comprehender_hf_cache:/dst -v "$env:USERPROFILE\.cache\huggingface:/src:ro" alpine sh -c "cp -a /src/. /dst/"

docker compose up -d
docker compose exec web python manage.py createsuperuser
```

Если кэш не копировать, модели скачаются при первом звонке (нужны интернет и `HF_TOKEN`).
Том с кэшем при пересборке образа сохраняется, копировать заново не нужно.

## 3. Проверка

```powershell
docker compose ps                                              # все сервисы healthy / running
curl.exe http://localhost/health/                              # ответ web через nginx
docker compose run --rm worker python scripts/check_models.py  # torch, веса SER, Whisper, диаризация
docker compose logs -f worker                                  # ход обработки звонков
```

Дальше загрузи звонок через API (Swagger: http://localhost/api/v1/docs/).

## 4. Скорость и ресурсы (CPU)

| Настройка в `.env` | Что делает |
|---|---|
| `WHISPER_MODEL_SIZE` | `medium` точнее, `small` заметно быстрее на CPU. Модель, которой нет в кэше, скачается из интернета |
| `WORKER_CONCURRENCY` | число одновременно обрабатываемых звонков. По умолчанию 1: на CPU они делят одни и те же ядра, а каждый процесс держит модели в RAM (порядка 3-4 ГБ) |
| `OMP_NUM_THREADS` | потоков CPU на один процесс воркера. По умолчанию ядра делятся поровну между процессами |

Whisper в контейнере работает в режиме `int8` на CPU (`WHISPER_DEVICE=cpu` задаётся в `docker-compose.yml`).
Расход ресурсов смотри командой `docker stats`.

## 5. Версия анализатора

Внутри образа нет git, поэтому версию передаём при запуске. Закоммить изменения анализатора и выполни:

```powershell
$env:ANALYZER_VERSION = (git log -1 --format=%h -- backend/audio_comprehender)
docker compose up -d
```

## 6. Полезное

```powershell
docker compose stop                       # остановить (данные сохраняются)
docker compose down                       # удалить контейнеры (тома с БД, media и кэшем моделей остаются)
docker compose down -v                    # ВНИМАНИЕ: удалит и тома: БД, загруженные звонки, кэш моделей
docker compose --profile tools up -d flower   # мониторинг Celery на http://localhost:5555

# пакетная загрузка звонков из папки на ПК
docker compose cp D:\crowd_data\crowd\crowd_test\dialogs web:/tmp/dialogs
docker compose exec web python manage.py import_calls /tmp/dialogs --departments 1 2 --limit 3

# освободить место после пересборок
docker image prune                        # старые образы без тегов
docker builder prune                      # кэш сборки (следующая сборка скачает библиотеки заново)
docker system df                          # сколько что занимает
```

## 7. Если что-то не так

| Симптом | Что делать |
|---|---|
| Сборка падает на `apt-get` ("Unable to connect to deb.debian.org") | Обрыв сети при скачивании пакетов. Повтори `docker compose build` (готовые слои сохраняются), отключи VPN/прокси на время сборки или раскомментируй в `.env` `APT_MIRROR=mirror.yandex.ru` |
| Сборка падает на проверке `torch` ("попала CUDA-сборка") | Пришли лог сборки: значит, CPU-torch не установился |
| Сборка падает на `imports ok` | Пришли лог: не хватает какой-то библиотеки анализатора |
| Воркер перезапускается, в логах код 137 | Не хватает памяти: увеличь её для Docker Desktop, оставь `WORKER_CONCURRENCY=1` |
| В логах воркера ошибка про `cuda` | В коде анализатора где-то жёстко задано `cuda`, пришли traceback |
| Звонок обрабатывается очень долго | Поставь `WHISPER_MODEL_SIZE=small`, смотри `docker stats` |
| Порт 80 занят | В `.env` поставь `HTTP_PORT=8080` и добавь `http://localhost:8080` в `CSRF_TRUSTED_ORIGINS` |
| `DisallowedHost` | Проверь `DJANGO_ALLOWED_HOSTS` в `.env` |
| `ImportError` из `training` | Какой-то модуль анализатора импортирует `training/`, пришли traceback |
| Для защиты без интернета | Модели можно держать офлайн (`HF_HUB_OFFLINE=1`), но LLM-часть ходит во внешний Yandex API и без интернета не работает |

## 8. Публикация в интернет (туннель)

На ПК работают два входа nginx:

| Адрес | Для чего | Что доступно |
|---|---|---|
| `http://localhost/` (порт 80) | работа на этом ПК | всё: интерфейс, API, админка, регистрация |
| `127.0.0.1:8080` | вход для туннеля | интерфейс и API; админка и регистрация закрыты (403), не больше 20 запросов в секунду, 6 загрузок звонков и 10 попыток входа в минуту с одного адреса |

Порт 8080 привязан только к `127.0.0.1`, поэтому наружу его выводит только туннель. Туннелем открывай именно его.

### Какой сервис выбрать

| Сервис | Плюсы | Минусы |
|---|---|---|
| **Cloudflare Quick Tunnel** (`cloudflared`) | бесплатно, без аккаунта, без ограничения по времени | адрес случайный и меняется при каждом запуске, нет гарантий доступности, при слишком большом числе одновременных запросов отвечает 429 |
| **tuna.am** | российский сервис, `--basic-auth`, `--rate-limit` | на бесплатном тарифе только случайный адрес и 30 минут на один туннель |
| **ngrok** | популярный, хорошая документация | с российских IP-адресов закрыт (с апреля 2025); на бесплатном тарифе 1 ГБ трафика и 20 000 запросов в месяц и предупреждающая страница перед сайтом |
| **Pinggy** (через SSH) | без установки и регистрации, работает через обычный `ssh`, порт 443 | бесплатный туннель живёт 60 минут, адрес случайный и меняется |
| **localhost.run** (через SSH) | без регистрации, достаточно `ssh` | по одному из обзоров бесплатно 4 часа подключения и 500 МБ трафика в сутки, адрес случайный |
| **Cloudflare Tunnel с именем** | постоянный адрес, бесплатно | нужны аккаунт и домен, подключённый к Cloudflare |
| **VPS** | сайт работает без твоего ПК | платно, для анализа на CPU нужна мощная машина |

Для демонстрации проще всего Cloudflare Quick Tunnel. Условия бесплатных тарифов меняются, перед использованием проверь их на сайтах сервисов.

### Подготовка

1. В `.env`: `USE_X_FORWARDED_PROTO=1` и раскомментированные строки `DJANGO_ALLOWED_HOSTS=...,.trycloudflare.com`
   и `CSRF_TRUSTED_ORIGINS=...,https://*.trycloudflare.com` (так не придётся править настройки при каждой новой ссылке).
   Для другого сервиса добавь его домен.
2. `docker compose up -d --build`: nginx теперь собирается вместе с интерфейсом.
3. Создай аккаунты в админке на http://localhost/admin/.

### Запуск

```powershell
winget install --id Cloudflare.cloudflared      # один раз
cloudflared tunnel --url http://localhost:8080  # адрес появится в выводе
```

Если Cloudflare не держит соединение (в логе `no recent network activity` или `client disconnected`), используй туннель через SSH.
Он работает через встроенный в Windows `ssh`:

```powershell
ssh -p 443 -R0:127.0.0.1:8080 free@a.pinggy.io      # Pinggy: на вопрос про ключ ответь yes, пароль не нужен (Enter)
ssh -R 80:127.0.0.1:8080 localhost.run               # localhost.run
```

В выводе будет адрес `https://...`. Домен нового сервиса нужно добавить в `.env` (`.pinggy.link` для Pinggy, `.lhr.life` для
localhost.run) в `DJANGO_ALLOWED_HOSTS` и `https://*.pinggy.link` (или `https://*.lhr.life`) в `CSRF_TRUSTED_ORIGINS`,
затем выполнить `docker compose up -d`.

Для tuna.am: `tuna http 8080` (нужна регистрация и токен).

### Перед показом

- Только сгенерированные звонки: настоящие записи содержат персональные данные абитуриентов.
- Надёжные `SECRET_KEY`, `DB_PASSWORD` и пароли пользователей.
- Спящий режим ПК выключен, воркер работает (`docker compose ps`), модели прогреты (один тестовый звонок до показа).
- После показа останови туннель (Ctrl+C).

### Если не работает

| Симптом | Что делать |
|---|---|
| Cloudflare обрывается и с `--protocol http2` | Сеть (провайдер, VPN или роутер) режет соединения до Cloudflare. Проверь с другой сети (раздача с телефона) или используй туннель через SSH, см. выше |
| Туннель не поднимается или обрывается | Добавь `--protocol http2`: по умолчанию `cloudflared` использует QUIC, а он бывает заблокирован |
| `DisallowedHost` или ошибка CSRF | Домен туннеля не входит в `DJANGO_ALLOWED_HOSTS` и `CSRF_TRUSTED_ORIGINS` |
| nginx не запускается: `host not found in upstream "web"` | Исправлено в `default.conf` и `app-locations.conf`: адрес определяется при запросе. Пересобери: `docker compose up -d --build nginx` |
| Ответ 429 | Слишком много одновременных запросов: сработал лимит туннеля или публичный лимит nginx |
| Регистрация не работает по ссылке | Так задумано: публично она закрыта, создай аккаунт в админке |

## 9. Перенос на другой компьютер

В git хранится только код. Всё остальное на новом компьютере нужно подготовить вручную:

| Что | Где лежит | Как перенести |
|---|---|---|
| Файл `.env` | корень репозитория | создать из `.env.example` и заполнить секреты |
| Веса SER-модели `model.safetensors` (около 350 МБ) | `backend/audio_comprehender/models/ser_model_final/` | скопировать файл с исходного компьютера (флешка, облако). Файл `training_args.bin` не нужен. Проверить копию: `Get-FileHash <путь> -Algorithm SHA256` на обоих компьютерах, значения должны совпасть |
| Кэш Hugging Face (Whisper и диаризация, около 2 ГБ) | том Docker `audio-comprehender_hf_cache` | скачать заново (раздел 2) или перенести том через `tar` |
| База данных и загруженные звонки | тома `pgdata` и `media` | не переносятся: на новом компьютере всё начинается с пустой БД, пользователей нужно создать заново |

Порядок на новом компьютере:

1. Установить Docker Desktop, клонировать репозиторий.
2. Создать `.env`.
3. Положить `model.safetensors` в `backend/audio_comprehender/models/ser_model_final/`.
4. `docker compose build`, затем `docker compose up --no-start`.
5. Заполнить том `hf_cache` (раздел 2).
6. `docker compose up -d`, затем `docker compose exec web python manage.py createsuperuser`.

Веса SER-модели копируются в образ при сборке, поэтому после замены файла нужна пересборка: `docker compose up -d --build`.
Увидеть, какие файлы скрывает git: `git status --ignored` или `git check-ignore -v <файл>` (покажет правило из `.gitignore`).
