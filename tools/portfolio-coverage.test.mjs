import test from 'node:test';
import assert from 'node:assert/strict';
import {isNewPortfolio, migrationBounds, readBounds, requireCoverage} from '../src/services/portfolioCoverage.ts';

test('ausência de perfil não apaga um livro existente', () => {
  assert.equal(isNewPortfolio(false, [0, 1, 0, 0, 0]), false);
  assert.equal(isNewPortfolio(false, [0, 0, 0, 0, 0]), true);
  assert.equal(isNewPortfolio(true, [0, 0, 0, 0, 0]), false);
});

for (const bounds of [readBounds, migrationBounds]) {
  test('aceita o limite e recusa excesso sem cortar ' + bounds.join('/'), () => {
    requireCoverage([...bounds], bounds, 'incompleto');
    for (let i = 0; i < bounds.length; i++) {
      const counts = [...bounds];
      counts[i]++;
      assert.throws(() => requireCoverage(counts, bounds, 'incompleto'), /incompleto/);
    }
  });
}
