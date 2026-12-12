import assert from 'node:assert/strict';
import test from 'node:test';

import { providerIdsFor, serviceIdFor } from './services.ts';

test('provider names map to the services people tick', () => {
  assert.equal(serviceIdFor('Netflix Standard with Ads'), 'netflix');
  assert.equal(serviceIdFor('Amazon Prime Video'), 'prime');
  assert.equal(serviceIdFor('Max Amazon Channel'), 'max');
  assert.equal(serviceIdFor('YouTube TV'), 'youtubetv');
  assert.equal(serviceIdFor('YouTube Premium'), 'youtube');
  assert.equal(serviceIdFor('Disney Plus'), 'disney');
  assert.equal(serviceIdFor('Mubi'), undefined);
});

test('provider ids are those of the ticked services, once each', () => {
  const list = [
    { provider_id: 8, provider_name: 'Netflix' },
    { provider_id: 1796, provider_name: 'Netflix basic with Ads' },
    { provider_id: 337, provider_name: 'Disney Plus' },
    { provider_id: 9, provider_name: 'Amazon Prime Video' },
  ];
  assert.deepEqual(providerIdsFor(list, ['netflix', 'disney']), [8, 1796, 337]);
  assert.deepEqual(providerIdsFor(list, []), []);
});
