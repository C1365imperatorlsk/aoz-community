import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../hub-app.html', import.meta.url), 'utf8');
const start = source.indexOf('const hubSupportedLanguages');
const end = source.indexOf('function hubInitialLanguage()', start);
assert.ok(start >= 0 && end > start);
const {pick, supported} = new Function(source.slice(start,end) + ';return {pick:hubPickLanguage,supported:hubSupportedLanguages}')();
assert.ok(supported.includes('pt'), 'Portuguese must be enabled');
const portuguese = 'pt';
const cases = [
  [
    "",
    "",
    "de-DE",
    [
      "ru-RU"
    ]
  ],
  [
    "",
    "",
    "pl-PL",
    [
      "es-ES"
    ]
  ],
  [
    "",
    "",
    "fr-FR",
    [
      "en-US"
    ]
  ],
  [
    "",
    "",
    "ja-JP",
    []
  ],
  [
    "",
    "",
    "en-US",
    []
  ],
  [
    "",
    "",
    "ru-RU",
    []
  ],
  [
    "",
    "",
    "ar-SA",
    []
  ],
  [
    "",
    "",
    "zh-Hant-TW",
    []
  ],
  [
    "",
    "",
    "zh-CN",
    []
  ],
  [
    "es",
    "",
    "de-DE",
    []
  ],
  [
    "",
    "it",
    "de-DE",
    []
  ],
  [
    "",
    "",
    "",
    [
      "de-DE",
      "fr-FR"
    ]
  ],
  [
    "",
    "",
    "",
    [
      "it-IT"
    ]
  ],
  [
    "",
    "",
    "",
    []
  ],
  [
    "pt",
    "",
    "de-DE",
    []
  ],
  [
    "",
    "",
    "pt-BR",
    []
  ],
  [
    "",
    "",
    "pt-PT",
    []
  ]
];
const expected = ['en','en','en','en','en','ru','ar','zh','en','es','it','en','it','en',portuguese,portuguese,portuguese];
cases.forEach((args,i)=>test('Language detection scenario '+(i+1),()=>assert.equal(pick(...args),expected[i])));
