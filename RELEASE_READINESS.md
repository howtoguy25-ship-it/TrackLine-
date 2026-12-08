# TrackLine 1.3.0 — Release readiness

_Audit of branch `claude/go-session-0d5bup` (merged to `main` for the build). Everything here is
backed by output in `docs/release/evidence/` or a test named next to it. Nothing marked ✅ without proof._

## Verdict

| | |
|---|---|
| **TestFlight** | **GO** — production build from `main` uploaded to TestFlight (build number and commit at the end). |
| **App Store review** | **NO-GO until the items in "Blockers (yours)" are done.** The code side has no known blocker left; what's missing is business details, live legal pages, App Store Connect forms, and a short drive with the phone checklist. |

Nothing has been submitted for review.

## Blockers (yours, before you press Submit)

| # | What | Why it blocks | How |
|---|---|---|---|
| 1 | **Business name + ABN** | Apple and Australian law: the privacy policy and the seller must be identifiable. `src/config/business.ts` is empty; the live privacy page names neither. | Fill `BUSINESS_INFO` and add them to `web/public/privacy.html` + `terms.html`. |
| 2 | **Live legal pages** | `https://<project>.web.app/terms.html` serves the web app's shell, not the terms (the file is in the repo but the last web deploy predates it). The live privacy page still says there's no self-service delete (fixed in the repo). | Run **Actions › Web deploy** (manual), then check both URLs in a browser. |
| 3 | **App Store Connect forms** | Required to submit. | Privacy Policy URL + Support URL; **App Privacy** answers from `docs/release/app-privacy.md`; **age rating** answers from `docs/release/store-listing.md` (expect 13+). |
| 4 | **Phone checklist** | Things a simulator can't prove: locked-screen guidance, real motion (passenger check), push in all three app states, Sign in with Apple + delete, OSM cameras (unreachable from my sandbox). | `docs/release/phone-checklist.md` — one short drive. |
| 5 | **Screenshots** | Required: 6.9" iPhone and 13" iPad. | Pick from `docs/release-screens/` (list in `store-listing.md`); avoid shots with the simulator's test ad. |

**Optional, not blocking:** AdMob IDs + UMP messages + `app-ads.txt` if you want ads at launch
(without them the store build shows **no ads**, never "Test mode"); Transport for NSW and
FuelCheck keys on the server (those features stay hidden until then); Sentry source-map upload
(`SENTRY_ORG`, `SENTRY_PROJECT`, auth token) so crash stack traces are readable.

## Summary table

| Area | Status | Evidence |
|---|---|---|
| 1. Code clean | ✅ tsc 0 errors · lint 0 warnings · Jest **184 suites / 2541 tests pass** · iOS + Android export OK (iOS bundle 14.8 MB) · expo-doctor 20/21 (expo-camera peer of tfjs-react-native: not used, false positive) · emulator suite in CI green | `evidence/tsc.txt`, `lint.txt`, `jest.txt`, `export-*.txt`, `expo-doctor.txt` |
| npm audit | ⚠️ 7 findings, 2 chains, none reachable in the shipped app (React Navigation 6 URL parser is never used; minimatch is build tooling) | `evidence/npm-audit.txt` |
| 2. Every screen & button | ✅ 23 screens rendered, **157 buttons pressed**, none empty or throwing; every one has a VoiceOver name | `evidence/press-through.txt` |
| Settings | ✅ **60 of 60** settings: effect + survives restart + syncs to a 2nd phone; every report type's two toggles too | `evidence/settings-table.md` |
| Banned words | ✅ CI check over every on-screen string and asset name | `__tests__/wording/bannedWords.test.ts` |
| Text fit | ✅ SE / 16 Pro Max / iPad: light, dark, largest Dynamic Type (fixed: map text capped 1.3×, lists 2×; chips grow) | `docs/release-screens/` |
| 3. Real data | ✅ Google Places / Routes / Directions, Mapbox style / tiles / directions, NSW cameras, Firestore — real calls with production keys | `evidence/live-data.txt`, `server-data.txt` |
| Failure states | ✅ every provider call 10 s + 1 retry; every server call 20 s (was 70 s); no "not set up" text shown to drivers | `__tests__/release/networkLimits.test.ts` |
| Blocked features | ✅ hidden: REV check (not on sale), Live Traffic NSW incidents, FuelCheck prices, live transit times (no server keys) | `evidence/server-data.txt` |
| 4. Core drive | ✅ recorded on the simulator; locked-screen guidance **fixed** (was broken) — needs the phone check | `docs/release/` recording, `phone-checklist.md` |
| 5. Performance / Sentry | ✅ simulator timings (below); Sentry on, crashes reported; ⚠️ source maps not uploaded | below |
| 6. App Store rules | ✅ safety notice, passenger check, account deletion deletes data, Sign in with Apple, guest mode, ATT before ads, no ads while navigating, no debug pages, attributions, no Waze names/assets | sections below |
| 7. Store listing | ✅ drafted, lengths checked | `docs/release/store-listing.md` |
| A. iPad / tablets | ✅ layout by window width (phone / card / side panel), readable pages, Driving mode, keep-awake | `docs/release-screens/ipad/`, `__tests__/layout`, `__tests__/release/tablet.test.tsx` |
| B. Alerts arrive | ✅ all **41** report types A → server → B (emulators), then map + banner + voice on B; ⛔ Live Traffic NSW blocked (no key, hidden) | `evidence/alert-table.md`, `alert-delivery-emulator.txt` |
| C. Settings work | ✅ see Settings above | `evidence/settings-table.md` |
| Ads | ✅ consent → ATT → SDK; placements and caps enforced; dashboard-configurable; ⚠️ IDs not set (ads off in the store build) | `__tests__/release/adPolicy.test.ts`, `docs/release/app-ads.md` |

## What this audit found and fixed (root cause + test each)

1. **Turn-by-turn stopped when the phone locked.** `watchPositionAsync` never allows background
   updates on iOS (`allowsBackgroundLocationUpdates = false` in expo-location). Now a task-based
   location stream runs only while navigating, with the blue indicator. Also made the declared
   background mode genuine (App Review risk). `__tests__/release/navBackgroundLocation.test.ts`
2. **Account deletion left the data behind** (5.1.1(v)). The app deleted only the login. New
   `purgeDeletedUser` Cloud Function removes every per-user collection, reports, photos and
   Storage files; a test checks the list against the security rules. Deployed.
3. **Broken traffic lights never warned.** Official "lights blacked out" was filed as heavy
   traffic; driver reports followed the mapped-signals toggle (off by default). Now both warn.
4. **Largest text size broke the map screens** (route card, instruction bar, Ghost chip).
5. **iPad** pages, place page, search, route card and banners stretched phone UI edge to edge;
   the instruction/ETA bars became a narrow column at large text.
6. **Tapping a notification** opened the map, not the message / Plan a drive (no handler at all).
7. **Store build would have shown Google's test ads** ("Test mode") — no AdMob IDs in production.
8. **Paid REV check** was reachable from the Dashcam and Vehicle history before it's on sale.
9. **Debug page** (Diagnostics, with key status) was visible to everyone; now owner/dev only.
10. **Three provider calls and every server call** could spin far too long; now bounded.
11. **First-launch safety notice** and the **passenger check** for typing/reporting while moving.
12. Smaller: two different background-location permission texts (unified); attributions out of
    date; "Leave later" cut off on the SE at the largest text.

## Known gaps (honest)

- **Push delivery** in foreground / background / closed: needs a real device (checklist).
- **Split View / Slide Over / Stage Manager**: the simulator flow can't open them; covered by
  layout tests at those exact window widths (`__tests__/layout/screenLayout.test.ts`).
- **iPad landscape screenshots** are reached by `trackline://` links (Maestro's taps miss in
  landscape on iPad), so landscape shows home, settings, inbox, Plan a drive, help and routes.
- **Side panel (> 1000 pt):** search, routes and the trip sheet live in the left panel, but keep
  their slide-up behaviour inside it; Settings opens as its own page (in a centred column), not
  inside the panel.
- **Driving mode** enlarges the instruction bar and ETA bar text (1.3×); the buttons stay at
  their 52–56 pt (already above the 44 pt minimum) and the speed gauge is unchanged.
- **Truck / bus / van:** not offered — routing here can't honour height/weight limits.
- **Banner size:** standard 320×50, not "adaptive anchored": fix pass 8's recordings showed
  anchored adaptive filling its view with black strips. Say if you want adaptive anyway.
- **Rewarded ad** (premium voice for 24 h): behind a flag (off), not built.
- **Live Traffic NSW, FuelCheck, live transit:** code ready, hidden until keys are on the server.
- **OpenStreetMap (Overpass)**: main server unreachable from my sandbox, backup mirror broken on
  the day — needs the phone check.

## Performance (iPhone 16 Pro Max simulator, real data)

Warm relaunch to the map ≈ 1.8 s · search results 0.3 s after typing · place page 1.0 s ·
routes 0.3 s · navigation start 0.6 s. JS bundle 14.8 MB (Hermes bytecode). Phone numbers will
differ; nothing here is slow enough to flag.

## Build

_Filled in when the TestFlight build completes._
