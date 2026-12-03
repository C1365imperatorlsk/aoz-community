# pl · черновик перевода

База `8deb709a800c2587255b5a2a99c741ccfb31e6ad`. Строки оболочки и выбора языка подготовлены вручную. Для остальных модулей применена локальная модель перевода. Это черновые предложения для языковой вычитки. Отдельные игровые термины, имена и формулировки требуют сверки. Непроверенные названия нельзя считать официальными.

Верхний ключ — путь относительно корня. В указанном файле добавьте значение по якорю в словарь нового языка. Якоря scriptN:: и позиционные селекторы соответствуют scripts/localization/inventory.cjs. Сохраняйте локализуемую позицию и исходную схему, включая разделители в позиционных списках. Для идентификаторов объектов используйте поле id, для techNameRows и techEffectRows — исходное английское название в первом столбце. В тактическом индексе допишите строку в новую языковую колонку указанного массива. Для D.quiz[i].loc[j] добавьте ответ j в массив новой локали вопроса i. Для каталогов и D.names используйте отдельную таблицу подписей по ID. Параметры расчётов не входят в пакет.

Помимо 32 из 32 полей исходного объекта hubCopy подготовлены следующие записи. Знаменатель — строки, найденные для данного файла при этой проверке. Справочник не измеряет всё приложение.

| Исходник | Переведено / найдено |
|---|---:|
| `backend/aoz-command-menu/index.ts` | 1 / 1 |
| `backend/aoz-notification-pilot/index.ts` | 2 / 2 |
| `backend/aoz-notifications/index.ts` | 6 / 6 |
| `data/city-profile-locales.js` | 100 / 103 |
| `data/island-locales.js` | 6 / 6 |
| `data/island-ui.js` | 9 / 9 |
| `data/language-picker.js` | 3 / 3 |
| `data/message-editor-locales.js` | 57 / 58 |
| `data/message-editor.js` | 67 / 67 |
| `data/officer-equipment-ui.js` | 67 / 67 |
| `data/officer-learnable.js` | 135 / 135 |
| `data/officer-planner.js` | 201 / 201 |
| `data/plane-ui.js` | 149 / 151 |
| `data/technology-locales.js` | 186 / 186 |
| `data/titan-talents/empress-planner.js` | 291 / 291 |
| `data/titan-talents/empress-ui.js` | 34 / 34 |
| `index.html` | 638 / 638 |
| `privacy.html` | 14 / 14 |
| `data/board09-locales.js` | 293 / 295 |
| `backend/aoz-board-telegram/messages.mjs` | 24 / 24 |
| `data/city-profile-sync-locales.js` | 43 / 43 |
| `collections/artifacts-locales.mjs` | 27 / 27 |
| `decorations/locales.mjs` | 46 / 46 |
| `collections/artifact-progression.json` | 55 / 56 |
| `decorations/ui.mjs` | 19 / 19 |
| `biolab-preview.html` | 420 / 422 |
| `data/tactical-search-index.js` | 155 / 160 |
| `collections/artifacts.json` | 64 / 64 |
| `decorations/decorations.json` | 53 / 54 |

Остаются статическая разметка, дополнения вне инвентаризации, имена и материалы без проверенного соответствия, динамические сообщения и строки без исходного английского текста. Сверка в игре, подключение локали в Hub и доставка в Telegram не выполнены. Для проверок из корня установите зависимости командой `npm ci --prefix scripts/localization` и запустите `python3 localization/packs/pl/verify.py`. Проверяются якоря, количество покрытых записей по файлам, переменные, числовые фрагменты, переводы строк и разметка.
