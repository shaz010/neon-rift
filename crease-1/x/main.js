import { mount } from '../shared/kit.js';
import { createCrease } from '../shared/crease.js';

mount({
  id: 'x',
  title: 'CREASE-X',
  line: 'Chain, dodge red, and clear the flood.',
  meter: 'lives',
  duration: 70,
  create(api) { return createCrease(api, { chain: true, shock: true, danger: true, flood: true }); },
});
