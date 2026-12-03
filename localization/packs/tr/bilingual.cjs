'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '../../..');
const ts = createRequire(path.join(root, 'scripts/localization/inventory.cjs'))('typescript');
const locales = new Set(['ru','en','es','vi','ar','zh','hr','it','pt','zh-hans']);
const tables = {};
function visitFile(file) {
  const absolute = path.join(root, file);
  if (fs.statSync(absolute).isDirectory()) {
    for (const entry of fs.readdirSync(absolute)) visitFile(path.join(file, entry));
    return;
  }
  if (!/\.(?:ts|js|html|mjs)$/.test(file)) return;
  const content = fs.readFileSync(absolute, 'utf8');
  const scripts = file.endsWith('.html') ? Array.from(content.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))
    .filter(match => !/\bsrc\s*=|\btype=["']application\/json/.test(match[1])).map(match => match[2]) : [content];
  const counts = new Map();
  for (const [ordinal, source] of scripts.entries()) {
    const ast = ts.createSourceFile(file.endsWith('.ts') ? file : 'source.js', source, ts.ScriptTarget.Latest, true);
    function walk(node, context) {
      if (ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isPropertyAssignment(node)) {
        const name = node.name?.text;
        if (name !== undefined) context = context ? context + '.' + name : name;
      }
      if (ts.isObjectLiteralExpression(node)) {
        const props = node.properties.filter(ts.isPropertyAssignment);
        const localized = props.filter(p => locales.has(p.name?.text));
        const english = localized.find(p => p.name.text === 'en');
        if (localized.length === 2 && english && localized.some(p => p.name.text === 'ru')) {
          const key = (file.endsWith('.html') ? 'script' + (ordinal + 1) + '::' : '') + (context || '(inline)');
          const n = (counts.get(key) || 0) + 1;
          counts.set(key, n);
          function collect(value, anchor) {
            if (ts.isArrayLiteralExpression(value)) {
              for (const [i, item] of value.elements.entries()) {
                if (ts.isSpreadElement(item)) break;
                collect(item, anchor + '[' + i + ']');
              }
            } else if (ts.isObjectLiteralExpression(value)) {
              for (const p of value.properties.filter(ts.isPropertyAssignment))
                if (p.name.text !== undefined) collect(p.initializer, anchor + '.' + p.name.text);
            } else if (ts.isStringLiteralLike(value) && value.text.trim()) {
              (tables[file] ??= {})[anchor] = value.text;
            }
          }
          collect(english.initializer, 'bilingual::' + key + (n > 1 ? '#' + n : ''));
        }
      }
      if (ts.isArrayLiteralExpression(node)) {
        node.elements.forEach((item, i) => walk(item, context + '[' + i + ']'));
      } else ts.forEachChild(node, child => walk(child, context));
    }
    walk(ast, '');
  }
}
for (const file of fs.readdirSync(root)) {
  if (file.endsWith('.html') || ['data','backend','collections','decorations'].includes(file)) visitFile(file);
}
process.stdout.write(JSON.stringify(tables));
