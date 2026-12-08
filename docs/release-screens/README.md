# Release screenshots (simulator, real data)

From the final run on `main` (commit `5d98c34`, the TestFlight 1.3.0 (239) code), Maestro flows
`.maestro/release-screens.yml`, `ipad-screens.yml`, `release-drive.yml`. Saved at half size.
The banner on the home map / search / place page is **Google's test ad**: simulator builds use
test ads; the store build has no ads until the AdMob IDs are set.

| Folder | Device | What | Result |
|---|---|---|---|
| `phone/iphone-se/` | iPhone SE (smallest) | 11 screens × light, dark, **largest Dynamic Type** (33) | ✅ all 33, nothing cut off |
| `phone/iphone-16-drive/` | iPhone 16 | the recorded core drive (`../release/drive/core-drive.mp4`) | ✅ |
| `phone/iphone-16-pro-max/` | iPhone 16 Pro Max | first 6 light screens | ⚠️ Maestro then couldn't dismiss the keyboard (passed on the SE in the same run and on the Pro Max in the run before) |
| `ipad/ipad-air-11/` | iPad Air 11" | 11 portrait screens (card layout, 820 pt) + landscape home (side panel) | ✅ portrait; landscape beyond home: see below |
| `ipad/ipad-pro-13/` | iPad Pro 13" | first 6 portrait screens (side panel layout, 1032 pt) | ⚠️ keyboard step as above |
| `ipad/ipad-mini/` | iPad mini | first 6 portrait screens | ⚠️ Maestro's driver timed out |
| `store/iphone-6.9/` | iPhone 16 Pro Max, **full size 1320 × 2868** | App Store candidates: driving, routes, trip sheet, place page, map settings | from the previous run (same screens; only the place page's ad banner and the first-run dialog order changed since) |

**Landscape on iPad:** Maestro's taps miss on an iPad in landscape, and links opened from
outside show iOS's "Open in TrackLine?" prompt it can't tap either, so only the landscape home
screen could be captured. Every window size (iPad mini / Air / Pro both ways up, Split View 1/3,
1/2, 2/3, Slide Over, Stage Manager) is covered by `__tests__/layout/screenLayout.test.ts`.

**For the App Store:** 6.9" iPhone shots are in `store/iphone-6.9/`. The **13" iPad** set
(2064 × 2752) still needs taking — on an iPad, or ask me to re-run the iPad Pro job alone.
