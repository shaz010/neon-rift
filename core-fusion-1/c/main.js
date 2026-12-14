import { mount } from '../shared/world.js';
import { createFusion } from '../shared/fusion.js';

mount({
  id: 'c',
  title: 'CF-C',
  line: 'Pause, then drag the whole column. Lift and it falls apart.',
  duration: 64,
  setup(ctx) { return createFusion(ctx, 'column'); },
});
