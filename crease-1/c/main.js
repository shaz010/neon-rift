import { mount } from '../shared/kit.js';
import { createCrease } from '../shared/crease.js';

mount({
  id: 'c',
  title: 'CREASE-C',
  line: 'Keep the ring. Stay off the red.',
  meter: 'lives',
  duration: 70,
  create(api) { return createCrease(api, { chain: true, danger: true }); },
});
