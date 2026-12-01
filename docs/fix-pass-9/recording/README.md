# Fix passes 9 + 10 — simulator recording

The EAS workflow `.eas/workflows/proof-fp10.yml` builds the app for the iOS simulator (iPhone 16
Plus, iOS 18.3) and runs the Maestro flows `.maestro/proof-fp10.yml` and
`.maestro/proof-fp10-oldkent.yml`, recording the screen. Every map tile, road name and voice is
real (Mapbox, OpenStreetMap, the phone's own voices, the bundled ElevenLabs clips).

Run of commit `fea44e6`, the same code as **TestFlight build 234**
(EAS workflow 01a23083-1274-7ad5-b8b4-f11107e940a1):

| Frame | Shows | Result |
|---|---|---|
| `01-launch-default-view.jpg` | Launch: heading-up, 45° lean, the low driving-camera height (zoom 19, ~400 m of road ahead) | ✅ |
| `02-zoomed-in.jpg` | Double-tap zoom: the map moves (the frozen map of 7de64b6 is fixed: Camera zoom bounds removed) | ✅ |
| `03-after-drag-no-jump.jpg` | Drag: stays where it was dragged | ✅ |
| `04-recentred-default-view.jpg` | Re-centre: exactly the launch view (identical to 01) | ✅ |
| `06-voices-recommended.jpg` | Sound › Current voice: Default, Matilda, Aussie Footy Fan, Sarcastic Co-pilot, Dry Wit, device voices, My recorded voices, languages | ✅ |
| `10-old-kent-rd-street-pill.jpg` | Old Kent Rd, Greenacre, ~30 m from Stacey St: the pill says **Old Kent Rd** (not Stacey St) | ✅ |
| `build-234-run.mp4` | The whole run (compressed) | -- |

Found by this run and fixed after it (commit `dfa435c`, next build):
- The suburb (Punchbowl) was hidden behind the place page.
  - **Cause:** the camera moved before the page's padding applied.
  - **Fix:** the move now runs after the page renders.
- The voice rows are single accessibility elements ("Matilda, Aussie female"), so the flow now matches them by pattern.

Simulator limits:
- **Location:** only the first location an app sees reaches it, so each flow sets it before launch.
- **Gestures:** Maestro can't pinch; a double-tap and a drag stand in for it.
