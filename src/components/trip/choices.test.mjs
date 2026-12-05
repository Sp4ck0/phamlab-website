import test from 'node:test';
import assert from 'node:assert/strict';
import { withChoices } from '../../lib/tasks.ts';

const option = (id, yes, mine = null, extra = {}) => ({ key: `item:${id}`, kind: 'proposed', choiceId: 'q', votes: { yes, no: [], mine }, ...extra });
const choices = [{ id: 'q', question: 'Synthetic question?', pick: 'one' }];

test('the most-picked options lead, dropped ones aside', () => {
  const out = withChoices([option('a', ['Ann']), option('b', ['Ben']), option('c', []), option('d', ['Ann', 'Ben', 'Cy'], null, { outcome: 'dropped' })], choices, {});
  assert.deepEqual(out.map((t) => t.choice.leading), [true, true, false, false]);
});

test('a pick not yet confirmed counts, and nothing leads with no picks', () => {
  const tasks = [option('a', ['Ann'], 'yes'), option('b', [])];
  const moved = withChoices(tasks, choices, { a: null, b: 'yes' });
  assert.deepEqual(moved.map((t) => t.choice.leading), [false, true]);
  assert.deepEqual(withChoices(tasks, choices, { a: null }).map((t) => t.choice.leading), [false, false]);
});

test("otherPicks names the viewer's other open picks; items outside a question are untouched", () => {
  const loose = { key: 'item:z', kind: 'proposed' };
  const out = withChoices([option('a', ['Ann'], 'yes'), option('b', []), loose], choices, {});
  assert.deepEqual(out[0].choice.otherPicks, []);
  assert.deepEqual(out[1].choice.otherPicks, ['a']);
  assert.equal(out[2], loose);
});
