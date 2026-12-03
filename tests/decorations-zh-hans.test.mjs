import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { labels } from '../decorations/locales.mjs';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const data = JSON.parse(await read('../decorations/decorations.json'));
const draft = JSON.parse(await read('../localization/drafts/zh-Hans/city-decorations.json'));
const registrySource = await read('../data/hub-locales.js');

test('decoration dictionary has every existing UI key in Simplified Chinese', () => {
  assert.deepEqual(labels['zh-hans'], draft.ui);
  assert.deepEqual(Object.keys(labels['zh-hans']).sort(), Object.keys(labels.en).sort());
  assert.equal(labels['zh-hans'].title, '城市装饰');
  assert.equal(labels.zh.title, '城市裝飾');
});

test('decoration runtime translations match the draft and cover all visible game names', async () => {
  const { decorationsZhHans: copy, decorationLanguage } = await import('../decorations/zh-hans.mjs');
  const expected = {
    itemNames: [...data.items.map(x => String(x.id)),...data.sets.flatMap(x => x.items.map(i => String(i.id)))],
    setNames: data.sets.map(s => String(s.id)),
    setBonuses: data.sets.map(s => String(s.id)),
    effectNames: data.items.flatMap(x => x.levels.flatMap(l => [...l.effects, ...l.unlocked].map(x => x.name))),
    materialNames: data.items.flatMap(x => x.levels.flatMap(l => l.materials.map(x => x.name))),
  };
  for (const [section, names] of Object.entries(expected)) {
    assert.deepEqual(copy[section], draft[section], section);
    assert.deepEqual(Object.keys(copy[section]).sort(), [...new Set(names)].sort(), section);
  }
  const registry = vm.runInNewContext(registrySource + '; HubLocales');
  const enabled = vm.runInNewContext(registrySource.replace("['zh-hans','zh-Hans','简体中文','🇨🇳',false]", "['zh-hans','zh-Hans','简体中文','🇨🇳',true]") + '; HubLocales');
  assert.equal(decorationLanguage('zh-hans', 'ru', labels, registry), 'en');
  assert.equal(decorationLanguage('zh-CN', 'zh-CN', labels), 'en');
  assert.equal(decorationLanguage(null, 'zh-CN', labels), 'en');
  assert.equal(decorationLanguage('zh-CN', 'ru', labels, enabled), 'zh-hans');
  assert.equal(decorationLanguage(null, 'zh-SG', labels, enabled), 'zh-hans');
  assert.equal(decorationLanguage('zh-TW', 'ru', labels, enabled), 'zh');
  assert.equal(decorationLanguage('ru', 'zh-CN', labels, registry), 'ru');
  assert.equal(decorationLanguage(null, 'ar-SA', labels), 'ar');
});

test('standalone page renders restored Simplified Chinese in all three tabs only when enabled', async () => {
  const [{ decorationsZhHans, decorationLanguage }, { calculate }, ui, html] = await Promise.all([
    import('../decorations/zh-hans.mjs'),
    import('../decorations/calc.mjs'),
    read('../decorations/ui.mjs'),
    read('../decorations/index.html'),
  ]);
  assert.match(html, /hub-locales\.js[\s\S]*type="module"[^>]+ui\.mjs\?v=locale-3/);
  const approved = registrySource.replace("['zh-hans','zh-Hans','简体中文','🇨🇳',false]", "['zh-hans','zh-Hans','简体中文','🇨🇳',true]");
  class Node {
    constructor(tag) { this.tag = tag; this.value = ''; this.children = []; this.attrs = {}; this.dataset = {}; this.classList = { add: () => {} }; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    get childElementCount() { return this.children.length; }
    setAttribute(key, value) { this.attrs[key] = value; }
    focus() {}
    find(fn) { if (fn(this)) return this; return this.children.map(node=>node.find(fn)).find(Boolean); }
    text() { return [this.textContent, ...this.children.map(node=>node.text())].filter(Boolean).join(' '); }
  }
  async function render(registryText, search) {
    const heading = new Node('h1'), subtitle = new Node('p'), tabs = new Node('nav'), scope = new Node('section');
    for (const key of ['learn','catalog','sets']) { const button = new Node('button'); button.dataset.tab=key; tabs.append(button); }
    const document = {
      documentElement: {}, createElement: tag=>new Node(tag),
      querySelector: sel=>({'h1':heading,'header p':subtitle,'#tabs':tabs,'#scope':scope})[sel],
    };
    const context = vm.createContext({
      document, URLSearchParams, location:{search}, navigator:{language:'ru'},
      fetch: async () => ({ok:true,json:async()=>data}), labels, calculate, decorationsZhHans, decorationLanguage,
    });
    if (registryText) vm.runInContext(registryText, context);
    await vm.runInContext('(async()=>{\n'+ui.replace(/^import[^\n]*\n/gm,'')+'\n})()', context);
    return {document, heading, tabs, scope};
  }
  for(const registryText of [registrySource, null]) {
    const locked = await render(registryText,'?lang=zh-hans');
    assert.equal(locked.document.documentElement.lang, 'en');
    assert.equal(locked.heading.textContent, 'City decorations');
  }
  const {document, heading, tabs, scope} = await render(approved,'?lang=zh-CN');
  assert.equal(document.documentElement.lang,'zh-Hans');
  assert.equal(document.documentElement.dir,'ltr');
  assert.equal(heading.textContent,'城市装饰');
  assert.deepEqual(tabs.children.map(x=>x.textContent),['升级','图鉴','套装']);
  assert.equal(tabs.attrs['aria-label'],'城市装饰');
  const picker = scope.find(x=>x.attrs['aria-controls']==='picker-body');
  assert.equal(picker.attrs['aria-label'],'选择装饰: 终极·灾厄帝王');
  assert.match(scope.text(), /终极·灾厄帝王碎片.*部队攻击 2\.5%/);
  picker.onclick();
  const search = scope.find(x=>x.type==='search');
  assert.equal(search.attrs['aria-label'],'搜索装饰');
  search.value='冈格尼尔';search.oninput();
  scope.find(x=>x.className==='row' && /冈格尼尔/.test(x.text())).onclick();
  assert.match(scope.text(),/所属外观: 终极·灾厄帝王/);
  scope.find(x=>x.attrs['aria-controls']==='picker-body').onclick();
  const phaseSearch = scope.find(x=>x.type==='search');
  phaseSearch.value='灾厄链刃';phaseSearch.oninput();
  scope.find(x=>x.className==='row' && /灾厄链刃/.test(x.text()) && !x.attrs['aria-controls']).onclick();
  assert.equal(scope.find(x=>x.tag==='img' && x.alt).alt,'外观样式 1');
  assert.match(scope.text(),/已确认国际版有此装饰，中国版尚未确认。/);
  const target = scope.find(x=>x.id==='to');target.value='999';
  scope.find(x=>x.className==='levels').oninput();
  assert.match(scope.text(),/请检查等级和材料数量。/);
  tabs.children[1].onclick();
  assert.match(scope.text(),/仅显示有激活或等级数据的装饰。/);
  assert.match(scope.text(),/终极·泡泡鲨头像/);
  tabs.children[2].onclick();
  assert.match(scope.text(),/灾厄帝王套装.*生化丧尸出征容量 \+500/);
  assert.match(scope.text(),/永恒万象套装.*跨服战出征容量 \+500/);
  const traditional=await render(approved,'?lang=zh-TW');
  assert.equal(traditional.heading.textContent,'城市裝飾');
  assert.equal(traditional.document.documentElement.lang,'zh-Hant');
});
