import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Buffer} from 'node:buffer';

const sourceFile = 'backend/aoz-board-telegram/messages.mjs';
const source = fs.readFileSync(new URL('../../../' + sourceFile, import.meta.url), 'utf8');
for (const lang of ['tr', 'pl', 'ms', 'id']) {
  const pack = JSON.parse(fs.readFileSync(new URL('../' + lang + '/messages.json', import.meta.url), 'utf8'))[sourceFile];
  const groups = {messages: [], moderationReasons: {}, pendingMessages: []};
  for (const [anchor, value] of Object.entries(pack)) {
    const match = /^(\w+)(?:\[(\d+)\]|\.(\w+))$/.exec(anchor);
    assert.ok(match && Object.hasOwn(groups, match[1]), anchor);
    groups[match[1]][match[2] ?? match[3]] = value;
  }
  const fixture = source + Object.entries(groups).map(([name, words]) =>
    '\n' + name + '[' + JSON.stringify(lang) + '] = ' + JSON.stringify(words) + ';'
  ).join('');
  const {buildMessage} = await import('data:text/javascript;base64,' + Buffer.from(fixture).toString('base64'));
  const job = {lang, listing: '8aaa1111-2222-4333-8444-555555555555', recipient: '1234', title: '🧪 Test', reason: 'mod_missing_details'};
  for (const [kind, index] of Object.entries({approved: 0, rejected: 2, expired: 4, hidden: 6, moderation_pending: 0})) {
    const message = buildMessage({...job, kind});
    const words = kind === 'moderation_pending' ? groups.pendingMessages : groups.messages;
    assert.ok(message.text.startsWith(words[index] + '\n'), lang + ' ' + kind);
    assert.ok(message.text.includes(words[index + 1]));
    assert.equal(message.entities[0].length, words[index].length);
    assert.ok(message.text.includes(job.title));
    const expectedButton = kind === 'moderation_pending' ? words[2] : words[kind === 'approved' ? 9 : 10];
    assert.equal(message.reply_markup.inline_keyboard[0][0].text, expectedButton);
    if (kind === 'rejected' || kind === 'hidden') assert.ok(message.text.includes(groups.moderationReasons.mod_missing_details));
  }
}
console.log('Validated 20 localized board notification payloads.');
