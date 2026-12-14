import { mount } from '../shared/world.js';
import { createVolley } from '../shared/volley.js';

mount({
  id: 'b',
  title: 'VOLLEY',
  line: 'Catch rising mines, lock the ships, then lift to throw the mines back.',
  duration: 48,
  setup(ctx) { return createVolley(ctx, 'volley'); },
});
