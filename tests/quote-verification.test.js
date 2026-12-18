const test = require('node:test');
const assert = require('node:assert/strict');
const { verify, verifyCompare, run, compare } = require('../api/_engine');

const comments = [{
  id: '12345',
  t: 1760000000,
  story: 'A real HN discussion',
  text: 'Exact wording from the original Hacker News comment is preserved here.'
}];

test('accepts a quote only when it matches the cited comment', () => {
  const result = verify({
    verdict: 'A verdict',
    camps: [{ name: 'Test camp', summary: 'Summary', share: 'medium', quotes: [
      { id: 'c12345', quote: 'Exact wording from the original Hacker News comment' }
    ] }],
    shifts: [],
    problems: []
  }, comments);
  assert.equal(result.checked.ok, 1);
  assert.equal(result.checked.dropped, 0);
});

test('rejects a quote attributed to the wrong comment id', () => {
  const result = verify({
    verdict: 'A verdict',
    camps: [{ name: 'Test camp', summary: 'Summary', share: 'medium', quotes: [
      { id: 'c99999', quote: 'Exact wording from the original Hacker News comment' }
    ] }],
    shifts: [],
    problems: []
  }, comments);
  assert.equal(result.checked.ok, 0);
  assert.equal(result.checked.dropped, 1);
});

test('comparison quotes must come from the correct side of the comparison', () => {
  const a = [{ id: '111', t: 1760000000, story: 'A story', text: 'The first topic has a distinctive and exact statement.' }];
  const b = [{ id: '222', t: 1760001000, story: 'B story', text: 'The second topic has a different exact statement.' }];
  const result = verifyCompare({
    verdict: 'The topics differ.',
    agree: [{ point: 'A shared point', a: { id: 'a111', quote: 'distinctive and exact statement' }, b: { id: 'b222', quote: 'different exact statement' } }],
    split: [],
    only_a: [],
    only_b: []
  }, a, b);
  assert.equal(result.checked.ok, 2);
  assert.equal(result.agree.length, 1);
});

test('comparison rejects a quote borrowed from the other topic', () => {
  const a = [{ id: '111', t: 1760000000, story: 'A story', text: 'The first topic has a distinctive and exact statement.' }];
  const b = [{ id: '222', t: 1760001000, story: 'B story', text: 'The second topic has a different exact statement.' }];
  const result = verifyCompare({
    verdict: 'The topics differ.',
    agree: [{ point: 'Unsupported', a: { id: 'a222', quote: 'different exact statement' }, b: { id: 'b222', quote: 'different exact statement' } }],
    split: [],
    only_a: [],
    only_b: []
  }, a, b);
  assert.equal(result.agree.length, 0);
  assert.equal(result.checked.dropped, 1);
});

test('single-topic analysis fails clearly when no comments are available', async () => {
  await assert.rejects(run('Rust', [], 'unused'), /No comments were available/);
});

test('topic comparison fails clearly when either side has no comments', async () => {
  const commentsA = [{ id: '1', t: 1760000000, story: 'A', text: 'A sufficiently long comment.' }];
  await assert.rejects(compare('Rust', commentsA, 'Zig', [], 'unused'), /Both topics need comments/);
});
