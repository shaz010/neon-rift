import { mount } from '../shared/world.js';
import { createFusion } from '../shared/fusion.js';

mount({
  id: 'b',
  title: 'CF-B',
  line: 'Sweep mines up, lock the ships, lift to throw.',
  duration: 64,
  setup(ctx) { return createFusion(ctx, 'volley'); },
});
