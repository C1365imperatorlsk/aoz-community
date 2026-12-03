'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const core = read('data/message-editor-core.js');
const extras = read('data/message-editor-locales.js');
const editor = read('data/message-editor.js');
const baseDraft = JSON.parse(read('localization/drafts/zh-Hans/editor-base-and-board-notices.json')).messageEditorBase;
const extrasDraft = JSON.parse(read('localization/drafts/zh-Hans/editor-and-city-sync.json')).messageEditorExtras;

const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const tokens = text => (text.match(/\{\{\w+\}\}|\{\w+\}|%(?:\d+\$)?[sdif](?![a-z])/g) || []).sort();
function assertShape(source, target) {
  if (Array.isArray(source)) {
    assert(Array.isArray(target));
    assert.equal(source.length, target.length);
    source.forEach((value, i) => assertShape(value, target[i]));
  } else if (source && typeof source === 'object') {
    assert.deepEqual(Object.keys(target).sort(), Object.keys(source).sort());
    for (const key of Object.keys(source)) assertShape(source[key], target[key]);
  } else if (typeof source === 'string') {
    assert.equal(typeof target, 'string');
    assert.ok(target.trim());
    assert.deepEqual(tokens(source), tokens(target));
    assert.equal(source.split('\n').length, target.split('\n').length);
  } else assert.equal(target, source);
}

test('message editor base locale selection preserves ordered keys and existing fallbacks', () => {
  // Use the real accessor inside installMessageEditor, before its first DOM call.
  const pivot = 'const root=document.createElement';
  assert.equal(editor.split(pivot).length, 2);
  const isolated = editor.slice(0, editor.indexOf(pivot)) + 'return l();\n}';
  const context = vm.createContext({ lang: () => 'zh-hans' });
  vm.runInContext(core + '\n' + isolated, context);
  const select = locale => {
    context.lang = () => locale;
    return clone(vm.runInContext('installMessageEditor()', context));
  };
  const english = select('en');
  const traditional = select('zh');
  const simplified = select('zh-hans');
  assert.deepEqual(simplified, baseDraft);
  assertShape(english, simplified);
  assert.equal(simplified[0], '消息编辑器');
  assert.notDeepEqual(traditional, simplified);
  assert.deepEqual(select('unsupported'), english);
});

test('editor tools retain destination positions, placeholders, multiline templates and legacy null markers', () => {
  const context = vm.createContext({});
  vm.runInContext(extras, context);
  const words = clone(vm.runInContext('AOZEditorExtrasWords', context));
  assert.deepEqual(words['zh-hans'], extrasDraft);
  assertShape(words.en, words['zh-hans']);
  assert.equal(words['zh-hans'].destinations[0], '私聊');
  assert.equal(words['zh-hans'].templates[0][1], null);
  assert.notDeepEqual(words.zh, words['zh-hans']);
});
