# Waze-match 4: proof

**Build:** TestFlight **1.3.0 (238)**, commit `85fe8ee` (the whole pass plus the place-page pin fix).
Build 237 (`05b252b`) has the pass without the pin fix.

**Simulator run:** EAS workflow `01a239f9` on a fresh iOS simulator build of the same code, iPhone 16
Plus, real data (Google Places / Routes, Mapbox), starting on Old Kent Rd, Greenacre NSW. Both flows
**passed**: `.maestro/proof-wm4.yml` (the screens) and `.maestro/proof-wm4-buttons.yml` (the buttons).
Recording: `proof-run.mp4`. Checks output: `checks.txt` (typecheck, lint, all tests).

## The screens

| File | Section | What it shows |
|---|---|---|
| `01-home-default-camera.png` | §1, §2, §5 | The default tilted, heading-up view, arrow low; the darker map; street pill clear of the arrow and Report |
| `03-place-page.png` | §6 | z18 on the address with our red pin (white centre, shadow) on the exact point; name, distance pill, address, Save / Share / More, photos with Add photo |
| `04-place-page-services.png` | §6 | Onsite services from Google (Takeaway, Dine-in, Delivery, Wheelchair access), hours, rating |
| `05-route-preview-bubbles.png` | §3, §4 | "9 min / Best" (purple, two lines), "Same" and "+1 min" pills; suburb names with no postcode |
| `06-navigating.png` | §5, §7 | Top bar, the gauge with its tick ring and the 50 sign above-right, share / sound / voice, Report, bottom bar |
| `07-trip-sheet.png` | §8 | Gear · arrival · routes, "To ..." / "Via ...", progress line ("No events on route"), Add a stop gradient icons, Send ETA |
| `08-trip-sheet-settings.png` | §8 | The gear: Sound & voice (On), Map view (Heading-up 3D), Satellite (Off), Avoid (None), Dashcam, Report, Help |
| `09-trip-sheet-add-a-stop.png` | §8 | Best time to leave, Stop (red) / Continue (blue) |

## The buttons (`buttons/`, contact sheet `buttons/all-buttons.png`)

Each was tapped in the app and the flow checked what opened:
Menu (b01), Report (b02, the full picker), compass (b03, "North-up"), pan then Re-centre (b04-b05),
Save -> "Saved" (b06), More (b07: Set as Home / Work, planned drive, copy, report, cancel), Share (b08,
the iOS share sheet), View routes (b09), Go now (b10), Share drive (b11), Sound (b12), the trip sheet's
gear (b13), Add a stop -> Coffee (b14: real cafes along the route with Add stop), Routes (b15), back to
driving (b16), Stop -> the home map (b17).

## Found and fixed by this proof

- **Place page: no red pin.** Root cause traced to the pin being a symbol-layer icon; the fix pass 7
  recording shows the same. It is now a view marker centred on the address, and shows (03, b06-b08).

## Your Waze references

None of the images attached in this session are the Waze references, so there are no side-by-side
images yet. Put yours in `reference/` named like the screenshots (e.g. `06-navigating.png`) and run
`node scripts/wm4-compare.mjs`: it writes `compare-<name>.png` with yours on the left.

## Honest notes

- The 50° tilt is set and tested (`__tests__/wazeMatch4/cameraDefault.test.ts`), but the simulator's
  driving shot looks flatter than expected; please check it on the phone.
- At home on a 390x844 phone the arrow sits at ~72%, not 75%: lower would put it on the street pill.
