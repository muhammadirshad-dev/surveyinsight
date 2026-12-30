'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parseCsv, redact, readComments, parseThemes, byKeywords, byMeaning, urgent, quotes, toCsv } = require('../insight.js');
const { listModels, embed, batches, secondLook } = require('../ai.js');

test('reads quoted CSV cells and other separators', () => {
  assert.deepStrictEqual(parseCsv('a,b\r\n1,"x, ""y""\nz"\r\n\r\n'), [['a', 'b'], ['1', 'x, "y"\nz']]);
  assert.deepStrictEqual(parseCsv('\ufeffa;b\n1;2'), [['a', 'b'], ['1', '2']]);
  assert.deepStrictEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  const example = parseCsv(fs.readFileSync(path.join(__dirname, '..', 'examples', 'survey.csv'), 'utf8'));
  assert.strictEqual(example.length, 10);
  assert.ok(example.every((row) => row.length === 4));
});

test('hides common identifiers', () => {
  const out = redact('Dr. Lee and alex: my name is Sam Poe, sam@example.com, +44 7700 900123, ID S123456, @sam www.x.com/me', ['Alex']);
  assert.strictEqual(out, 'Dr [name] and [name]: my name is [name], [email], [number], ID [number], [handle] [link]');
  assert.strictEqual(redact('In 2024 we had 30 students.'), 'In 2024 we had 30 students.');
  assert.strictEqual(redact('Alexander helped', ['Alex']), 'Alexander helped');
});

test('drops empty answers and forgets the order of rows', () => {
  assert.deepStrictEqual(readComments('b comment\n\nN/A\nnone\na comment'), { comments: ['a comment', 'b comment'], skipped: 2 });
});

test('groups comments by theme words', () => {
  const comments = ['Slides were late', 'The exam was hard', 'Exams and slides', 'Parking is poor'];
  const { groups, rest } = byKeywords(comments, parseThemes('Assessment: exam\nMaterials: slides, notes\nEmpty: zebra'));
  assert.deepStrictEqual(groups.map((g) => [g.name, g.members.length]), [['Assessment', 2], ['Materials', 2]]);
  assert.deepStrictEqual(rest, [3]);
});

test('groups by meaning and leaves single comments out', () => {
  const comments = ['slow wifi', 'wifi drops', 'nice lunch'];
  const { groups, rest } = byMeaning(comments, [[1, 0], [0.9, 0.1], [0, 1]], 0.8);
  assert.deepStrictEqual(groups.map((g) => [g.name, g.members.length]), [['wifi', 2]]);
  assert.deepStrictEqual(rest, [2]);
});

test('flags comments to read first', () => {
  for (const text of ['I can’t cope any more', 'He bullies me', 'There is a gas leak', 'I want to die', 'someone brought a knife']) {
    assert.ok(urgent(text).length, text);
  }
  for (const text of ['The mock exam was useful', 'Great lectures', 'Please share the slides']) assert.deepStrictEqual(urgent(text), [], text);
});

test('hides quotes for small groups and never quotes flagged comments', () => {
  const comments = ['one', 'two', 'three'];
  assert.deepStrictEqual(quotes({ members: [0, 1] }, comments, 3, new Set()), []);
  assert.deepStrictEqual(quotes({ members: [0, 1, 2] }, comments, 3, new Set([1])), ['one', 'three']);
  assert.strictEqual(toCsv([['-1', 'ok']]), '"\'-1","ok"');
});

test('talks only to local models and checks what they return', async () => {
  const ok = (body) => ({ ok: true, json: async () => body });
  assert.deepStrictEqual(await listModels(async () => ok({ models: [{ name: 'e' }, { name: 'f:cloud' }] })), ['e']);

  let calls = 0;
  const vectors = async (url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    assert.strictEqual(body.truncate, false);
    return ok({ embeddings: body.input.map(() => [1, 2]) });
  };
  assert.strictEqual((await embed('e', Array(40).fill('x'), { fetcher: vectors })).length, 40);
  assert.strictEqual(calls, 2);
  await assert.rejects(embed('e', ['x'], { fetcher: async () => ok({ embeddings: [] }) }));

  assert.deepStrictEqual(batches(['abcdef', 'g'], 4).map((b) => b.map((c) => c.index)), [[0], [0, 1]]);
  const answer = async () => ok({ response: '{"flags":[{"number":2,"reason":"unsafe"},{"number":9,"reason":"invented"}]}', done_reason: 'stop' });
  assert.deepStrictEqual([...await secondLook('t', ['a', 'b'], { fetcher: answer })], [[1, 'unsafe']]);
});
