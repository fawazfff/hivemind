const test = require('node:test');
const assert = require('node:assert/strict');
const { verify } = require('../api/_engine');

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
