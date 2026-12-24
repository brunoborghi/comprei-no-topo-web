import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeNotes, mergeNotes} from '../src/services/accountNotes.ts';

test('edições disjuntas e cache vazio preservam notas remotas', () => {
  const before = {TEST3: 5, TEST4: 4};
  const current = {TEST3: 7, TEST4: 4};
  assert.deepEqual(mergeNotes(current, before, {...before, TEST4: 9}), {TEST3: 7, TEST4: 9});
  assert.deepEqual(mergeNotes(current, {}, {}), current);
  assert.throws(() => mergeNotes(current, before, {TEST3: 6}));
  assert.deepEqual(current, {TEST3: 7, TEST4: 4});
});

test('leitura do legado rejeita colisões e notas inválidas', () => {
  assert.deepEqual(decodeNotes({' test3 ': 5}), {TEST3: 5});
  assert.throws(() => decodeNotes({test3: 6, TEST3: 4}));
  for (const v of [0, 11, NaN, 1.5, '5']) assert.throws(() => decodeNotes({TEST3: v}));
});
