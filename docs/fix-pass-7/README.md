# Fix pass 8 — simulator proof (recording + screenshots)

**Real app, real data.** An EAS iOS simulator build of commit `806d226` (the same code as TestFlight
build 231), driven by Maestro on an iPhone 16 Plus simulator (iOS 18.3), screen recorded.
Workflow `.eas/workflows/proof-recording.yml`, flow `.maestro/proof.yml`, run
`01a22afa-d690-7bfe-b938-d104f30deb04`: **passed, every step**. Location: Sydney CBD
(-33.8688, 151.2093) set in the simulator. Everything on screen comes from Mapbox, Google Places /
Routes and OpenStreetMap, live; nothing is faked. The simulator's clock is US Pacific, which is why
the arrival time reads "(NSW)" — the destination-clock feature from the Waze sweep doing its job.

`proof-recording.mp4` — the whole run (3 min 40 s; 540 px, 15 fps).

| Screenshot | Shows |
|---|---|
| `01-home-on-launch.png` | Home on launch: map leaning ~45°, heading-up, arrow low and centred, 320×50 ad clean (no black bands) |
| `02-search-open.png` | Where to? with the category chips |
| `03-food-results.png` | **Food** → "Food and drink" with real Google Places results (no empty gap under the chips) |
| `04-typed-pizza.png` | Typing "pizza" → real places with distances as you type |
| `05-place-page.png` | A 49 km place (McDonald's Penrith Plaza): real hours, rating, photos, "View routes" |
| `06-route-45km-fitted.png` | The 54 km route to Penrith **fully fitted** above the sheet, alternatives with time bubbles, traffic on the line |
| `07-navigating-speed-pair.png` | Driving: speedometer (64 pt) with the **40** speed sign right beside it, same baseline; arrival "6:03 pm (NSW)" |
| `08-search-along-food.png` | Search along the route › Food: real results "On your way · 740 m", one **Add stop** pill per row |
| `09-place-card.png` | Row opened: place card with [Add stop] [Go], "Back to results" |
| `10-stop-added.png` | "Add this stop to your route?" — the **whole new route through the stop** fitted on screen |

## What the recordings found (each fixed, with a regression test)

Five recordings in all; each one showed something the unit tests couldn't.

| Seen in the recording | Root cause | Fix | Test |
|---|---|---|---|
| Home map flat (0°), not 45° | The 45° tilt was a one-shot 600 ms camera move; the 100 ms heading moves and the padding re-centre (no pitch in them) cancelled it in its first frames — a cancelled Mapbox animation stays where it got to. The one-shot also counted as done even when the camera refused it | Every home follow move carries the lean; the camera starts at 45° from the first frame (`initialPitch`); the one-shot is retried if refused | `__tests__/fixPass8/homeCentre.test.ts` |
| Red strip across the top of every screen | `AlertBanner` hid by sliding a fixed 120 pt; it starts 59 pt down and is ~68 pt tall → 7 pt stayed on screen | Slides its own top + height off, then unmounts | `recordingFixes.test.tsx` |
| Black/white checker speckles at every CBD crossing | The 7 pt "road mark" drawn for road features at zoom 14–16 — the home view's zoom | Road features only as their own grey icon from street zoom | `map/roadSigns.test.tsx`, `wazeMatch/noFeatureDots.test.ts` |
| Black bands beside / above the ad | Google fills any part of its banner view the creative doesn't cover with black (inline adaptive: sides; anchored adaptive: top/bottom) | Standard 320×50 banner: the view is exactly the creative; the sheet colour either side | `presses/homeScreen.test.tsx`, `fixPass7/navLook.test.ts` |
| Big empty gap in the Food sheet | A horizontal ScrollView in a column grows to fill spare height | `flexGrow: 0, flexShrink: 0` on the chip rows | `recordingFixes.test.tsx` |
| "Add this stop?" over an empty street at close zoom | The fit's padding was added on top of the driving padding (~370 pt top + bottom bar), leaving ~100 pt for a 50 km route | Fits over the drive use only their own padding (`basePadding: false`) | `recordingFixes.test.tsx` |
| Search-along category labels cut ("Parkina") | The tile row shrank under the results list | `flexShrink: 0` | `recordingFixes.test.tsx` |
| Simulator build failed to link | Google ML Kit (`rn-mlkit-ocr`) has no Apple-silicon simulator slice | Simulator builds leave that module out (`react-native.config.js`); phone builds unchanged | — |

Still open / not shown here:
- The street-name pill under the arrow showed in two of the five runs and not in this one. Root
  cause: its name came only from a live OpenStreetMap lookup that doesn't always answer in time.
  **Fixed after this recording**: while that lookup has no name, the pill reads the nearest named
  road (within 30 m) from the map's own tiles under the arrow, every 2 s, no network
  (`src/map/roadNameFromMap.ts`, `TrackLineMap.roadNameAt`; test
  `__tests__/fixPass8/streetPillFallback.test.ts`). **Re-recorded** on a simulator build of
  `4d47792` (workflow run `01a22c45-b1d7-7a40-9c0a-d911d8f74655`): `11-street-pill-from-map.png`,
  "King St" under the arrow at launch.
- Average-speed zones (Waze sweep Q, built after this recording): not shown in a recording. The
  EAS simulator never delivered a Queensland location to the app (four runs: `simctl location set`
  reported success each time, but the app stayed on "Finding your real location", or stayed in
  Sydney when started there), so the drive through the Warrego Highway zone couldn't be simulated.
  Proven instead by tests (`__tests__/wazeSweep/averageSpeedZone.test.tsx`, real OSM relations as
  fixtures) and a check on a real Mapbox route through the zone (matched 9.0 km / 100; a steady
  98 km/h reads 98 throughout). Flow kept in `.maestro/proof-zone.yml`. To check on the phone
  (TEST_ON_PHONE §55 item 17).
- "N Trackys around you" needs the Firebase functions deployed (`FIREBASE_SERVICE_ACCOUNT`).
- The ad is Google's **test** ad (its own "Test mode" label and thin frame); real ads need the real
  AdMob IDs.
- Your reference screenshots were only in the chat, so they aren't in this folder to sit beside these.
