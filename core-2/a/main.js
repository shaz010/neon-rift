import { mount } from '../shared/world.js';
import { createVolley } from '../shared/volley.js';

mount({
  id: 'a',
  title: 'SHEAR',
  line: 'Sweep across the waterline. A kill on one side detonates the other.',
  duration: 48,
  setup(ctx) { return createVolley(ctx, 'shear'); },
});
