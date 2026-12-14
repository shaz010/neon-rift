import { mount } from '../shared/world.js';
import { createFusion } from '../shared/fusion.js';

mount({
  id: 'a',
  title: 'CF-A',
  line: 'Sweep to lock. Pause, and time bends. Lift to fire.',
  duration: 64,
  setup(ctx) { return createFusion(ctx, 'sweep'); },
});
