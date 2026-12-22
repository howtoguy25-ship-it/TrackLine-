// House examples, made by the same engine customers use. Shown as examples, never as customer work.
import { compose } from './engine/compose.js'; import { priceBuild } from './engine/pricing.js';
const E = [
  ['ex-meridian', 'store', true, 'A cinematic scroll motion store called "Meridian" selling watches. Dark green and black. FAQ, wishlist, booking and newsletter.'],
  ['ex-kerb', 'store', false, 'A bold sneaker store called "Kerb" with a wishlist and FAQ.'],
  ['ex-goodstack', 'site', true, 'A scroll motion site for a burger restaurant called "Good Stack". Yellow and red. Table booking.'],
  ['ex-slowhours', 'store', false, 'A minimal candle store called "Slow Hours" with a gallery.'],
  ['ex-undertone', 'store', true, 'A cinematic motion store called "Undertone" selling headphones and speakers. White and orange. FAQ.'],
  ['ex-fade', 'site', false, 'A barber shop website called "Fade Theory" with online booking. Lilac and purple.'],
  ['ex-stacks', 'app', false, 'An iPhone app called "Stacks" to track daily habits, keep a journal and run a focus timer. Forest green.'],
  ['ex-secondpour', 'app', false, 'An iPhone app for a coffee shop called "Second Pour" with an order menu and booking. Orange and cream.'],
];
export const EXAMPLES = E.map(([id, kind, motion, brief]) => { const spec = compose(brief, { kind, motion }); return { id, kind, brief, spec, price: priceBuild(spec).total }; });
export const example = (id) => EXAMPLES.find((e) => e.id === id);
