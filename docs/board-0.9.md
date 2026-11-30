# Международная доска AOZ 0.9

Доска добавляется к стабильной 0.8.2. Прежний закрытый пилот продолжает использовать свой контракт и данные. Интерфейс 0.9 работает только с явно заданной конфигурацией и серверным доступом. Схема новой доски и бакет изображений закрыты по умолчанию. Все категории отключены при установке. Правило для Global запрещает категорию продажи аккаунтов. Категории China V1/V3 включаются после проверки правил соответствующей версии игры.

## Изолированная проверка

1. Использовать тестовый Supabase и отдельного Telegram-бота. В проекте должна существовать базовая схема 0.8.2 с закрытым пилотом и его административной записью. Для владельца тестовой среды назначить `admin_enabled` по действующему правилу 0.8.
2. Применить `backend/sql/aoz_board_v09.sql`, затем `backend/sql/aoz_board_v09_translation.sql`. Для тестов использовать вымышленные категории, продавцов и объявления.
3. Развернуть `aoz-board` и `aoz-board-translator` в тестовом проекте. У доски сохранить проверку согласованного Origin и подписи Telegram. Планировщик вызывает обработчик перевода с отдельным секретом. Системный шлюз Supabase должен пропускать этот вызов к собственной проверке обработчика.
4. Перед скриптом приложения задать `window.AOZ_BOARD09_CONFIG = { endpoint, launchUrl }` в копии HTML тестового стенда. `endpoint` — HTTPS URL тестовой `aoz-board`, `launchUrl` — ссылка открытия тестового Mini App. Значения этой конфигурации публичные. Для тестового домена задать точный HTTPS Origin без пути и завершающего слэша в `AOZ_BOARD_V09_ORIGIN`. Пилот сохраняет исходный Origin.
5. Войти владельцем, добавить проверочные Telegram ID, включить одну разрешённую категорию и ограничить режим утверждённым списком тестировщиков. Проверить с отдельного аккаунта, что список и прямая ссылка недоступны. Проверить с двух разрешённых аккаунтов создание, модерацию, визуальную выдачу, жалобу, раскрытие контакта, продление и истечение. Статусы и уведомления проверить во всех восьми языках.
6. Перевод сначала проверять подменой Azure. При недоступности переводчика сверить оригинал и чтение ранее заполненного кеша. Выключение переводчика проверять до вызова Azure и при уже существующем результате.

Планировщик должен выполнять ограниченные пакеты задач. Проверка `expires_at` ограничивает доступ к карточке, контакту и фото уже в момент истечения, независимо от задержки фонового обновления статуса. Очистка файлов повторяема. В тестовом расписании вызвать `POST /functions/v1/aoz-board/maintenance` с `Authorization: Bearer <AOZ_BOARD_MAINTENANCE_SECRET>`. Секрет очистки задаётся отдельно, длина от 32 символов. Интервал в пять минут подходит для начального прогона. Настройка расписания отделена от миграций.

## Перевод

По умолчанию доска работает на оригинале. Настройка в панели владельца отключена, провайдер выбирается в серверном окружении. Сохранённый перевод читается из кеша при отключении. При отсутствии ключа, выключенном выборе провайдера или неподтверждённом тарифе работник завершает вызов без резервирования квоты и без внешнего запроса.

Лимит проекта составляет 2 млн единиц UTF-16. Перед каждой попыткой работник резервирует фактическое число единиц текста. При 70%, 85% и 95% владелец получает отдельные уведомления. Резервирование прекращается на 1,95 млн единиц в календарном месяце или за скользящие 32 дня. Частота и квота выбранного провайдера дополнительно ограничивают доступность. Внутренний счётчик сам по себе не определяет тариф провайдера.

Для изолированного тестирования без ключа оставить `AOZ_BOARD_TRANSLATION_PROVIDER` пустым. Проверка с подменённым провайдером запускается командой `node tests/board09-translation.test.mjs`.

### Gemini

Для проверки ключа использовать отдельный тестовый проект и вымышленные объявления. Проверить в Google AI Studio, что выбранная модель доступна для бесплатного использования и биллинг не подключён. В секреты функции задать `AOZ_BOARD_TRANSLATION_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_TRANSLATOR_MODEL` и после сверки тарифа `AOZ_BOARD_GEMINI_FREE_CONFIRMED=true`. Задать точное имя модели из проекта без префикса `models/`. До отправки реальных объявлений отдельно проверить условия обработки данных. [Gemini API](https://ai.google.dev/gemini-api/docs) · [Тарифы Gemini](https://ai.google.dev/gemini-api/docs/pricing) · [Условия обработки данных](https://ai.google.dev/gemini-api/terms)

### Azure

При доступной регистрации можно выбрать `AOZ_BOARD_TRANSLATION_PROVIDER=azure`. В Azure Portal создать отдельный ресурс Translator со SKU **Free F0**. Если F0 недоступен, оставить перевод выключенным. Внести ключ напрямую как `AZURE_TRANSLATOR_KEY` и задать `AOZ_BOARD_TRANSLATION_F0_CONFIRMED=true` после сверки тарифа. Для регионального ресурса указать `AZURE_TRANSLATOR_REGION`. Для ресурса Global переменная региона отсутствует. [Создание Translator](https://learn.microsoft.com/en-us/azure/cognitive-services/translator/how-to-create-translator-resource) · [Тарифы Azure](https://azure.microsoft.com/en-us/pricing/details/translator/)

### Планировщик

Создать отдельный случайный секрет из 32 байтов в нижнем шестнадцатеричном формате. Хранить его как `AOZ_BOARD_TRANSLATION_WORKER_SECRET` и вызывать `aoz-board-translator` с заголовком `x-aoz-board-worker-secret` из закрытого расписания тестового проекта. Включить перевод в панели владельца и проверить запрос, сохранение перевода, повторное чтение кеша и изменение счётчика. Токены и ключи вводятся напрямую в секреты Edge Functions и планировщика.


## Локальные проверки

- `node tests/board09-edge-security.test.js` проверяет подписанную личность, закрытый доступ, роли, загрузку и выдачу фото.
- `node tests/board09-translation.test.mjs` проверяет переключение провайдера и ошибки API через заглушки.
- `AOZ_PGLITE_MODULE=<путь-к-модулю> node tests/board09-sql.test.mjs` прогоняет миграцию и жизненный цикл в одноразовой базе PostgreSQL.
- `AOZ_BOARD_TEST_PGLITE=<путь-к-модулю> node tests/board09-integration.mjs` связывает реальные Edge-обработчики, SQL и подменённого провайдера. Для браузерного сценария дополнительно задаётся `AOZ_BOARD_TEST_PLAYWRIGHT`. Все запросы перехватываются локально.
- Для сценариев Chromium запустить `python3 -m http.server 4333 --bind 127.0.0.1` из корня репозитория, затем `node tests/board09-browser.cjs` с установленным Playwright. Переменная `AOZ_BOARD_TEST_OUTPUT` задаёт каталог снимков и отчёта. Тест использует только локальный сервер и вымышленные данные.

### Cloudflare Workers AI (подготовка адаптера)

Модель Gemma 4: `@cf/google/gemma-4-26b-a4b-it`. Португальский перевод ориентирован на pt-BR. Адаптер использует только фиксированный API, модерированный текст и язык. Секреты `CLOUDFLARE_ACCOUNT_ID` и `CLOUDFLARE_API_TOKEN` вводятся в закрытых настройках проекта, не в репозиторий.
Не включать `AOZ_BOARD_TRANSLATION_PROVIDER=cloudflare` в рабочей среде до проверки реальных ответов, условий обработки данных, тарифа и отдельного дневного ограничения 9500 нейронов. Флаги `AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED` и `AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED` должны оставаться выключенными до выполнения этих условий. Существующий лимит UTF-16 не заменяет лимит нейронов.

The release adds a transactionally reserved daily Cloudflare estimate, capped at 9500 neurons UTC. The estimate budgets complete output and input bytes with margin; it is not provider-reported usage. The actual Cloudflare Free plan remains the account-level hard limit. The source locale supplied by the UI is not used to skip translation; the provider detects the text language. A feed queues up to three visible misses per load and shows the cache when ready. Detail wakes the worker directly and polls up to 60 seconds. A periodic worker is still required for unattended processing.

Internal wake now uses a domain-separated HMAC derived at runtime from the already provisioned server service key; only the proof is transmitted within Supabase. The separate 64-hex worker secret remains optional for independently scheduled calls, not needed for board-triggered processing. Invalid or absent proof is rejected before the budget or provider is contacted. No client-side credentials are introduced.
