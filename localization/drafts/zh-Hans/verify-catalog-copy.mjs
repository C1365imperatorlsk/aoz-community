import assert from 'node:assert/strict';
import fs from 'node:fs';
import { words } from '../../../collections/artifacts-locales.mjs';
import { labels } from '../../../decorations/locales.mjs';

const read = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8'));
const a = read('../../../collections/artifacts.json');
const p = read('../../../collections/artifact-progression.json');
const d = read('../../../decorations/decorations.json');
const aZh = read('./artifacts.json');
const dZh = read('./city-decorations.json');

const ids = (rows) => rows.map(({ id }) => String(id));
const validate = (name, draft, sourceKeys) => {
  assert.deepEqual(Object.keys(draft).sort(), [...new Set(sourceKeys)].sort(), name);
  for (const [key, value] of Object.entries(draft)) {
    assert.equal(typeof value, 'string', name + ': ' + key);
    assert.match(value, /\p{Script=Han}/u, name + ': ' + key);
  }
  console.log(name + ': ' + Object.keys(draft).length);
};
const placeholders = (s) => s.match(/\{\{?\w+\}\}?|%\d*\$?[sdif]/g)?.sort() ?? [];
for (const [draft, source] of [[aZh.ui, words.zh], [dZh.ui, labels.zh]]) {
  for (const key of Object.keys(source)) assert.deepEqual(placeholders(draft[key]), placeholders(source[key]), key);
}
validate('神器界面', aZh.ui, Object.keys(words.zh));
validate('神器名称', aZh.artifactNames, ids(a.artifacts));
validate('神器套装', aZh.setNames, ids(a.sets));
validate('神器效果', aZh.effectNames, Object.keys(p.effects));
validate('装饰界面', dZh.ui, Object.keys(labels.zh));
validate('装饰名称', dZh.itemNames, ids(d.items));
validate('装饰套装', dZh.setNames, ids(d.sets));
validate('装饰套装效果', dZh.setBonuses, ids(d.sets));
const lvls = d.items.flatMap((item) => item.levels ?? []);
validate('装饰效果', dZh.effectNames, lvls.flatMap((l) => [...l.effects, ...l.unlocked].map((e) => e.name)));
validate('装饰材料', dZh.materialNames, lvls.flatMap((l) => l.materials.map((m) => m.name)));
for (const [effect, decorKey] of [[50397254,'Атака войск'],[50397255,'Здоровье войск'],[50397279,'Защита войск'],[50462870,'Бонусный лимит походных единиц'],[50462851,'Лимит отправляемых биозомби']]) {
  assert.equal(aZh.effectNames[effect], dZh.effectNames[decorKey]);
}
assert.equal(aZh.artifactNames['570425388'], '黄金步兵');
assert.equal(aZh.artifactNames['570425390'], '黄金狙击手');
assert.equal(dZh.itemNames['69206027'].replace('头像框',''), dZh.itemNames['69271563'].replace('聊天气泡',''));
assert.match(dZh.ui.aura, /18级.*6%.*22级/);
