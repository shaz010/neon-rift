import { mount } from '../shared/world.js';
import { createVolley } from '../shared/volley.js';

mount({
  id: 'c',
  title: 'PLUNGE',
  line: 'Drag through sky, surface, and deep. One stroke locks the whole column.',
  duration: 48,
  setup(ctx) { return createVolley(ctx, 'plunge'); },
});
