# ms · черновик перевода

База `8deb709a800c2587255b5a2a99c741ccfb31e6ad`. Строки оболочки и выбора языка подготовлены вручную. Словари города, импорта, синхронизации, политики, системных сообщений и интерфейса двух каталогов подготовлены вручную. Для остальных разделов использовалась локальная модель перевода. Проверка в игре и языковая вычитка ещё нужны.

Верхний ключ — путь относительно корня. В указанном файле добавьте значение по якорю в словарь нового языка. Якоря scriptN:: и позиционные селекторы соответствуют scripts/localization/inventory.cjs. Сохраняйте локализуемую позицию и исходную схему, включая разделители в позиционных списках. Для идентификаторов объектов используйте поле id, для techNameRows и techEffectRows — исходное английское название в первом столбце. В тактическом индексе допишите строку в новую языковую колонку указанного массива. Для D.quiz[i].loc[j] добавьте ответ j в массив новой локали вопроса i. Якорь bilingual:: относится к литеральной паре ru/en в том же файле. Якорь вида CSS@aria-label обозначает атрибут элемента. Обновите его при ручной смене языка, в том числе если функция render() перезаписывает начальную разметку. В items[*].levels[*].materials сопоставляйте исходное имя материала и храните перевод отдельно от исходных расчётных полей. Для каталогов и D.names используйте отдельную таблицу подписей по ID. Параметры расчётов не входят в пакет.

Помимо 32 из 32 полей исходного объекта hubCopy подготовлены следующие записи. Знаменатель — строки, найденные для данного файла при этой проверке. Справочник не измеряет всё приложение.

| Исходник | Переведено / найдено |
|---|---:|
| `backend/aoz-command-menu/index.ts` | 1 / 1 |
| `backend/aoz-notification-pilot/index.ts` | 2 / 2 |
| `backend/aoz-notifications/index.ts` | 6 / 6 |
| `data/city-profile-locales.js` | 103 / 103 |
| `data/island-locales.js` | 5 / 6 |
| `data/island-ui.js` | 54 / 55 |
| `data/language-picker.js` | 3 / 3 |
| `data/message-editor-locales.js` | 58 / 58 |
| `data/message-editor.js` | 67 / 67 |
| `data/officer-equipment-ui.js` | 66 / 67 |
| `data/officer-learnable.js` | 130 / 135 |
| `data/officer-planner.js` | 200 / 201 |
| `data/plane-ui.js` | 151 / 151 |
| `data/technology-locales.js` | 186 / 186 |
| `data/titan-talents/empress-planner.js` | 289 / 291 |
| `data/titan-talents/empress-ui.js` | 33 / 34 |
| `index.html` | 685 / 688 |
| `privacy.html` | 15 / 15 |
| `data/board09-locales.js` | 288 / 295 |
| `backend/aoz-board-telegram/messages.mjs` | 24 / 24 |
| `data/city-profile-sync-locales.js` | 43 / 43 |
| `collections/artifacts-locales.mjs` | 27 / 27 |
| `decorations/locales.mjs` | 46 / 46 |
| `collections/artifact-progression.json` | 56 / 56 |
| `decorations/ui.mjs` | 19 / 19 |
| `biolab-preview.html` | 415 / 423 |
| `data/tactical-search-index.js` | 160 / 160 |
| `collections/artifacts.json` | 64 / 64 |
| `decorations/decorations.json` | 83 / 98 |
| `data/building-reference.js` | 27 / 27 |
| `data/technology-data.js` | 60 / 60 |
| `data/officer-equipment.js` | 66 / 66 |
| `data/island-source.js` | 144 / 144 |
| `technology-preview.html` | 1 / 1 |
| `island-preview.html` | 1 / 1 |
| `decorations/index.html` | 1 / 1 |
| `data/island-names.js` | 6 / 6 |

Остаются статическая разметка, дополнения вне инвентаризации, имена и материалы без проверенного соответствия, динамические сообщения и строки без исходного английского текста. В Chromium проверена точка входа collections/artifacts.html и открытие вкладки наборов при ширине 390 px для четырёх локалей, а также переключение языка на privacy.html. Локальный вызов buildMessage проверил 20 вариантов уведомлений, включая длину выделения и подпись кнопки. Доступ к Telegram и БД для этих тестов не требуется. Тест временно подставляет пакет в HTTP-ответ тестовой страницы. Полная интеграция, игровое устройство и доставка в Telegram не проверены. Общие тестовые извлекатели, notifications.mjs и browser.cjs находятся в соседнем пакете tr. Для проверок из корня установите зависимости командой `npm ci --prefix scripts/localization` и запустите `python3 localization/packs/ms/verify.py`. Проверяются якоря, количество покрытых записей по файлам, переменные, числовые фрагменты, переводы строк и разметка.
