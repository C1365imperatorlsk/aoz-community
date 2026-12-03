# Матрица воспроизводимой тестовой сборки

База оболочки и реестра — `725bbd5cade609416afe10f54a5181bc8f08d580`. Генератор и проверенные западные пакеты — `0ad7d732bc4b86c37556f46bde9f608f11be5419`. Матрица охватывает 20 ID. Сейчас в локальную сборку подключены девять выпущенных языков и три западных черновика.

| ID | Источник и способ проверки |
|---|---|
| ru, en, es, vi, ar, zh, hr, it, pt | Штатный селектор исходной оболочки. zh соответствует zh-Hant. Неизвестный язык использует прежний английский fallback. |
| de, nl, fr | Пакеты из закреплённого коммита генератора. Выбор через packPreview на loopback. |
| zh-hans | Отдельный исходный черновик zh-Hans в базовой оболочке. Флаг выключен. Не передавать как пакет западного формата. |
| ja, ko, th | После подтверждения адаптера зафиксировать полный SHA источника и конвертера. Пока исключены из генерации. |
| tr, pl, ms, id | Аналогично потребуются подтверждённый адаптер, точный SHA и паритет. Пока исключены из генерации. |

Для воспроизведения проверенного поднабора выполните из репозитория. Выходной каталог и рабочее дерево должны быть новыми.

```sh
set -eu
base=725bbd5cade609416afe10f54a5181bc8f08d580
west=0ad7d732bc4b86c37556f46bde9f608f11be5419
scratch=$(mktemp -d)
git worktree add --detach "$scratch/src" "$west"
test "$(git -C "$scratch/src" rev-parse HEAD)" = "$west"
python3 -B "$scratch/src/scripts/localization/pack-preview/build.py" "$scratch/site" --languages de nl fr
git show "$base:data/hub-locales.js" > "$scratch/registry.js"
cmp "$scratch/registry.js" "$scratch/site/data/hub-locales.js"
node - "$scratch/site/data/hub-locales.js" <<'JS'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const registry = vm.runInNewContext(fs.readFileSync(process.argv[2], 'utf8') + '\nHubLocales');
assert.deepEqual(Array.from(registry.supported), ['ru','en','es','vi','ar','zh','hr','it','pt']);
assert.deepEqual(Array.from(registry.all).filter(x=>!x.released).map(x=>x.id).sort(),
  ['de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'].sort());
JS
```

После получения подтверждённых адаптеров извлечь из зафиксированных коммитов только нормализованные пакеты в отдельный каталог. Команды сборки и отказа при несовместимости приведены в README. Полную матрицу можно считать пройденной только после проверки реальных пакетов и отдельного маршрута для zh-Hans. Выход не является каталогом для публикации.
