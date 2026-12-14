import { mount } from '../shared/kit.js';
import { createCrease } from '../shared/crease.js';

mount({
  id: 'a',
  title: 'CREASE-A',
  line: 'Fold, then fold again while the ring is alive.',
  meter: 'strain',
  duration: 70,
  create(api) { return createCrease(api, { chain: true, shock: true }); },
});
