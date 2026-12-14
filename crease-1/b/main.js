import { mount } from '../shared/kit.js';
import { createCrease } from '../shared/crease.js';

mount({
  id: 'b',
  title: 'CREASE-B',
  line: 'The dots are rising. Fold the safe pairs.',
  meter: 'lives',
  duration: 70,
  create(api) { return createCrease(api, { danger: true, flood: true }); },
});
