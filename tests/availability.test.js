import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { normalizeOccupancy, retryDelay } from '../src/availability.js';

test('ocupação acima da capacidade é exibida como lotada', () => {
  assert.equal(normalizeOccupancy(5), 4);
  assert.equal(normalizeOccupancy(2), 2);
});

test('ocupação inválida não é exibida como disponibilidade', () => {
  for (const value of [-1, 1.5, null, '2']) {
    assert.equal(normalizeOccupancy(value), null);
  }
});

test('tentativas seguem 15, 30 e 60 segundos sem ultrapassar um minuto', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(retryDelay), [15000, 15000, 30000, 60000, 60000]);
});
