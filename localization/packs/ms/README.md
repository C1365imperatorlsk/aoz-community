# ms · черновик перевода

База `8deb709a800c2587255b5a2a99c741ccfb31e6ad`. Строки оболочки и выбора языка подготовлены вручную. Остальные переводы подготовлены вручную.

Верхний ключ — путь относительно корня. В указанном файле добавьте значение по якорю в словарь нового языка. Якоря scriptN:: и позиционные селекторы соответствуют scripts/localization/inventory.cjs. Сохраняйте локализуемую позицию и исходную схему, включая разделители в позиционных списках. Для идентификаторов объектов используйте поле id, для techNameRows и techEffectRows — исходное английское название в первом столбце. В тактическом индексе допишите строку в новую языковую колонку указанного массива. Для D.quiz[i].loc[j] добавьте ответ j в массив новой локали вопроса i. Для каталогов и D.names используйте отдельную таблицу подписей по ID. Параметры расчётов не входят в пакет.

Помимо 32 из 32 полей исходного объекта hubCopy подготовлены следующие записи. Знаменатель — строки, найденные для данного файла при этой проверке. Справочник не измеряет всё приложение.

| Исходник | Переведено / найдено |
|---|---:|
| `backend/aoz-command-menu/index.ts` | 1 / 1 |
| `backend/aoz-notification-pilot/index.ts` | 2 / 2 |
| `backend/aoz-notifications/index.ts` | 6 / 6 |
| `data/city-profile-locales.js` | 103 / 103 |
| `data/island-locales.js` | 0 / 6 |
| `data/island-ui.js` | 0 / 9 |
| `data/language-picker.js` | 3 / 3 |
| `data/message-editor-locales.js` | 0 / 58 |
| `data/message-editor.js` | 2 / 67 |
| `data/officer-equipment-ui.js` | 1 / 67 |
| `data/officer-learnable.js` | 0 / 135 |
| `data/officer-planner.js` | 5 / 201 |
| `data/plane-ui.js` | 1 / 151 |
| `data/technology-locales.js` | 5 / 186 |
| `data/titan-talents/empress-planner.js` | 6 / 291 |
| `data/titan-talents/empress-ui.js` | 1 / 34 |
| `index.html` | 42 / 638 |
| `privacy.html` | 14 / 14 |
| `data/board09-locales.js` | 16 / 295 |
| `backend/aoz-board-telegram/messages.mjs` | 24 / 24 |
| `data/city-profile-sync-locales.js` | 43 / 43 |
| `collections/artifacts-locales.mjs` | 27 / 27 |
| `decorations/locales.mjs` | 46 / 46 |
| `collections/artifact-progression.json` | 0 / 56 |
| `decorations/ui.mjs` | 0 / 19 |
| `biolab-preview.html` | 4 / 422 |
| `data/tactical-search-index.js` | 0 / 160 |
| `collections/artifacts.json` | 0 / 64 |
| `decorations/decorations.json` | 0 / 54 |

Остаются статическая разметка, дополнения вне инвентаризации, имена и материалы без проверенного соответствия, динамические сообщения и строки без исходного английского текста. Сверка в игре, подключение локали в Hub и доставка в Telegram не выполнены. Для проверок из корня установите зависимости командой `npm ci --prefix scripts/localization` и запустите `python3 localization/packs/ms/verify.py`. Проверяются якоря, количество покрытых записей по файлам, переменные, числовые фрагменты, переводы строк и разметка.
