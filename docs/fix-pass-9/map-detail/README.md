# Fix pass 10 §2: map detail and palette, before and after

Real Mapbox Streets tiles over Surry Hills, Sydney, drawn headless with Mapbox GL JS from the
app's own shipped styles: `before` is commit 567dc0c, `after` is this change. App zoom 14–17,
which is Mapbox zoom 13–16. Flat (pitch 0) so the two compare directly.

- `compare-light.jpg` / `compare-dark.jpg`: top row before, bottom row after, z14 → z17.
- `before-*/after-*-z{14..17}.jpg`: each frame full size.

What changed:
- Ground #EEF0F3, white streets with a medium-grey #AEB6C2 edge, grey-blue arterials (primary and
  secondary roads), soft green parks, clear blue water. Dark mode gets the same structure.
- Service roads and laneways from app z15 (they were z17). Footpaths and cycleways as thin dashes
  from z17.
- Every named road is named from app z15, repeated along the road, never overlapping.
- Pedestrian and raised crossings are no longer drawn on the home map. Their warnings while
  driving are unchanged.
