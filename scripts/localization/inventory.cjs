/* Read-only localization inventory. Never imports or evaluates the scanned application. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.AOZ_TYPESCRIPT || 'typescript');

const active = ['ru','en','es','vi','ar','zh','hr','it','pt'];
const planned = ['de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'];
const languages = new Set([...active, ...planned]);
const raw = node => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : undefined;
const token = node => !node ? undefined : ts.isIdentifier(node) || ts.isNumericLiteral(node) ? node.text : raw(node);
const join = (prefix, key) => `${prefix}${/^\d+$/.test(key) ? `[${key}]` : /^[\w$-]+$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`}`.replace(/^\./, '');
const props = node => node.properties.filter(ts.isPropertyAssignment).map(prop => [token(prop.name), prop.initializer]);
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function placeholderTokens(value) {
  return (value.match(/\{\{[a-zA-Z_]\w*\}\}|\{[a-zA-Z_]\w*\}|\{\d+\}|%(?:\d+\$)?[sdif](?![a-z])/g) || []).sort(order);
}

function inspectSource(source, file) {
  const rows = [], deferred = [];
  const html = file.endsWith('.html');
  const snippets = [];
  const occurrences = new Map();
  if (html) {
    deferred.push({ id: file, reason: 'HTML markup, external script references, and static accessibility labels are not scanned here' });
    for (const m of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      if (/\bsrc\s*=/.test(m[1])) continue;
      const scriptType = m[1].match(/\btype\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
      if (scriptType && !/^(module|(?:application|text)\/(?:java|ecma)script)$/i.test(scriptType.slice(1).find(Boolean))) continue;
      snippets.push({ input: m[2], offset: source.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1 });
    }
  } else snippets.push({ input: source, offset: 0 });
  for (const [ordinal, { input, offset }] of snippets.entries()) {
    const ast = ts.createSourceFile(html ? 'inline.js' : file, input, ts.ScriptTarget.Latest, true);
    const at = node => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1 + offset;
    const fileKey = html ? `${file}::script${ordinal + 1}` : file;
    if (ast.parseDiagnostics.length) {
      deferred.push({ id: fileKey, reason: 'unparsed script', details: ast.parseDiagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')) });
      continue;
    }
    function inspectDictionary(node, context) {
      const pairs = props(node);
      const translations = pairs.filter(([key]) => languages.has(key));
      // Existing trios anchor detections; newly authored maps can also be anchored by the English source.
      if (translations.length < 3 || !translations.some(([k]) => k === 'en' || k === 'ru')) return;
      let base = `${fileKey}::${context || '(inline)'}`;
      const n = (occurrences.get(base) || 0) + 1;
      occurrences.set(base, n);
      if (n !== 1) base += `#${n}`;
      const unresolved = (reason, suffix = '') => deferred.push({ id: base + suffix, line: at(node), reason });
      if (translations.length !== new Set(translations.map(([k]) => k)).size) unresolved('duplicate locale declarations: manual merge review required');
      if (node.properties.some(p => ts.isSpreadAssignment(p) || ts.isComputedPropertyName(p.name || node))) unresolved('spread or computed locale keys not evaluated');
      const flattened = new Map();
      const baselines = translations.filter(([key]) => key === 'en' || key === 'ru').map(([, value]) => raw(value));
      const packed = baselines.length === 2 && baselines.every(s => s && s.includes('|')) && baselines[0].split('|').length === baselines[1].split('|').length;
      if (packed) {
        for (const [key, value] of translations) {
          const current = raw(value);
          if (current !== undefined && current.split('|').length !== baselines[0].split('|').length) {
            unresolved(`packed row length differs from baseline: ${key}`);
          }
        }
      }
      function flatten(key, value, suffix) {
        const s = raw(value);
        if (s !== undefined) {
          if (!suffix && packed) { s.split('|').forEach((part,i) => put(key, part, `[${i}]`)); return; }
          put(key, s, suffix);
          return;
        }
        if (ts.isObjectLiteralExpression(value)) {
          const children = props(value);
          for (const [label, child] of children) if (label !== undefined) flatten(key, child, join('~' + suffix, label).slice(1));
          if (children.length !== value.properties.length || children.some(([label]) => label === undefined)) unresolved(`computed or spread leaves not evaluated: ${key}`, suffix);
        } else if (ts.isArrayLiteralExpression(value)) {
          // An unknown-length spread makes every subsequent position ambiguous.
          for (const [i, child] of value.elements.entries()) {
            if (ts.isSpreadElement(child)) { unresolved(`array spread obscures following positions: ${key}`, suffix); break; }
            flatten(key, child, join(suffix, String(i)));
          }
        } else if (!(ts.isNumericLiteral(value) || [ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword,ts.SyntaxKind.NullKeyword,ts.SyntaxKind.OmittedExpression].includes(value.kind))) unresolved(`nonliteral text or structure: ${key}`, suffix);
      }
      function put(key, value, suffix) {
        if (!value.trim()) return;
        if (!flattened.has(suffix)) flattened.set(suffix, new Map());
        flattened.get(suffix).set(key, value);
      }
      for (const [key, value] of translations) flatten(key, value, '');
      for (const [suffix, values] of flattened) {
        if (!values.has('en') && !values.has('ru')) {
          unresolved('no English or Russian source literal', suffix);
          continue;
        }
        // Exclude known machine tokens only, not arbitrary short UI labels.
        if ([...values.values()].every(v => /^(?:eng|rus|spa|vie|ara|chi_tra|chi_sim|hrv|ita|por|deu|nld|fra|jpn|kor|tha|tur|pol|msa|ind|ltr|rtl)$/.test(v))) continue;
        rows.push({ id: base + suffix, file, line: at(node), kind: packed ? 'pipe' : suffix.includes('[') ? 'positional' : 'keyed', values: Object.fromEntries([...values].sort(([a],[b]) => order(a,b))) });
      }
    }
    function walk(node, context = '') {
      if (ts.isVariableDeclaration(node)) context = join(context, token(node.name) || '(binding)');
      if (ts.isFunctionDeclaration(node) && node.name) context = join(context, node.name.text);
      if (ts.isPropertyAssignment(node)) context = join(context, token(node.name) || '(computed)');
      if (ts.isObjectLiteralExpression(node)) inspectDictionary(node, context);
      // Distinguish an array of object rows independently of a common binding.
      if (ts.isArrayLiteralExpression(node)) node.elements.forEach((child, i) => walk(child, join(context, String(i))));
      else ts.forEachChild(node, child => walk(child, context));
    }
    walk(ast);
  }
  return { rows, deferred };
}

function inventory(root) {
  const rows = [], deferred = [];
  const files = [];
  function visit(name) {
    const filePath = path.join(root,name);
    const stat = fs.lstatSync(filePath);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(filePath).sort(order)) visit(path.join(name,entry));
    } else if (stat.isFile() && /\.(?:js|ts|html)$/.test(name)) {
      const result = inspectSource(fs.readFileSync(filePath,'utf8'),name.split(path.sep).join('/'));
      files.push(name);
      rows.push(...result.rows);
      deferred.push(...result.deferred);
    }
  }
  for (const name of fs.readdirSync(root).sort(order)) {
    if (name.endsWith('.html') || ['data','backend'].includes(name)) visit(name);
  }
  deferred.push(...[
    'Raw HTML outside scripts, CSS-generated text, and text baked into assets',
    'Single-language inline strings and fallbacks, runtime overrides and merged or computed translation dictionaries',
    'Locale-column translation tables stored in unkeyed text matrices (for example techNameRows), split constants and server branches',
    'Online content, bot/site settings and database-managed notifications; OCR language assets, game terms and real-image validation',
    'Translation semantics and regional game terminology; AST inventories are not coverage of rendered screens or release readiness'
  ].map(reason => ({ id: '(scope)', reason })));
  rows.sort((a,b) => order(a.id,b.id));
  const missing = {}, unchangedEnglish = {}, placeholderMismatches = [];
  const all = [...active,...planned];
  for (const locale of all) {
    missing[locale] = 0;
    unchangedEnglish[locale] = 0;
  }
  for (const row of rows) {
    const baseline = row.values.en || row.values.ru;
    const expected = placeholderTokens(baseline);
    for (const locale of all) {
      const actual = row.values[locale];
      if (!actual) { missing[locale]++; continue; }
      if (locale !== 'en' && row.values.en === actual) unchangedEnglish[locale]++;
      const tokens = placeholderTokens(actual);
      if (JSON.stringify(tokens) !== JSON.stringify(expected)) placeholderMismatches.push({ id: row.id, locale, expected, actual: tokens });
    }
  }
  return {
    scope: { filesScanned: files.length, filesWithRows: new Set(rows.map(r => r.file)).size },
    totals: { rows: rows.length, deferred: deferred.length, missing, unchangedEnglish, placeholderMismatches: placeholderMismatches.length },
    rows, deferred, placeholderMismatches
  };
}

// CSV makes the identified rows accessible to translators; JSON retains exact unescaped copy.
function translatorCsv(rows, locale) {
  if (!languages.has(locale)) throw new Error(`Unknown locale: ${locale}`);
  const cell = (value = '') => {
    const text = /^[\s\uFEFF]*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const columns = ['id', 'file', 'line', 'kind', 'en', 'ru', locale === 'en' || locale === 'ru' ? 'current' : locale];
  return [columns, ...rows.map(r => [
    r.id, r.file, String(r.line), r.kind, r.values.en, r.values.ru, r.values[locale]
  ])].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

if (require.main === module) {
  const report = inventory(path.resolve(__dirname, '../..'));
  const localeArg = process.argv.find(arg => arg.startsWith('--locale='));
  if (localeArg) process.stdout.write(translatorCsv(report.rows, localeArg.slice('--locale='.length)));
  else if (process.argv.includes('--summary')) console.log(JSON.stringify({ scope: report.scope, ...report.totals },null,2));
  else console.log(JSON.stringify(report,null,2));
  if (process.argv.includes('--check-placeholders') && report.placeholderMismatches.length) process.exitCode = 1;
}
module.exports = { inspectSource, inventory, placeholderTokens, translatorCsv };
