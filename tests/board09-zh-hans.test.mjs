import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const route = async registry => {
  const scope = vm.createContext({});
  if (registry) vm.runInContext(registry, scope);
  vm.runInContext(await read('data/board09-locales.js'), scope);
  return scope.AOZBoard09Locales;
};

test('disabled simplified Chinese stays English and legacy Chinese stays Traditional', async () => {
  for (const board of [await route(), await route(await read('data/hub-locales.js'))]) {
    assert.equal(board.languages.length, 9);
    for (const tag of ['zh-hans', 'zh_CN', 'zh-SG', 'zh-Hans-TW']) {
      assert.equal(board.bcp47(tag), 'en');
      assert.equal(board.t(tag, 'board'), board.t('en', 'board'));
    }
    for (const tag of ['zh', 'zh-Hant', 'zh-TW', 'zh-Hant-CN']) {
      assert.equal(board.bcp47(tag), 'zh-Hant');
      assert.equal(board.t(tag, 'board'), '公告板');
      assert.equal(board.t(tag, 'myNotices'), '通知');
    }
    assert.equal(board.bcp47('pt-BR'), 'pt-BR');
    assert.equal(board.direction('ar'), 'rtl');
  }
});

test('enabled test candidate renders every prepared draft key and preserves parameters and aliases', async () => {
  const registry = await read('data/hub-locales.js');
  const disabled = "['zh-hans','zh-Hans','简体中文','🇨🇳',false]";
  assert.ok(registry.includes(disabled));
  const board = await route(registry.replace(disabled, disabled.replace('false', 'true')));
  const draft = JSON.parse(await read('localization/drafts/zh-Hans/board-ui.json'));
  const vars = {count: 3, version: 2, done: 2, total: 5, username: '@example'};
  assert.equal(Object.keys(draft).length, 295);
  assert.equal(board.languages.length, 10);
  for (const tag of ['zh-Hans', 'zh-CN', 'zh-SG', 'zh-Hans-TW']) {
    assert.equal(board.bcp47(tag), 'zh-Hans');
    for (const [key,text] of Object.entries(draft)) {
      assert.ok(board.has(tag, key), key);
      assert.equal(board.t(tag,key,vars), text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (_,name) => vars[name] ?? ''), key);
    }
    for (const key of board.keys) assert.ok(board.has(tag, key), key);
    assert.equal(board.t(tag, 'myNotices'), board.t(tag, 'notifications'));
    assert.equal(board.t(tag, 'submitPhotoProgress', vars), '已处理 2/5 张照片');
  }
  assert.equal(board.bcp47('zh-Hant-CN'), 'zh-Hant');
  assert.notEqual(board.t('zh-Hans', 'search'), board.t('zh-Hant', 'search'));
});
