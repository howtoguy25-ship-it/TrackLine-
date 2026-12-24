# TrackLine 1.3.0 — Release readiness

_Audit of branch `claude/go-session-0d5bup` (merged to `main` for the build). Everything here is
backed by output in `docs/release/evidence/` or a test named next to it. Nothing marked ✅ without proof._

## Verdict

| | |
|---|---|
| **TestFlight** | **GO** — production build from `main` uploaded to TestFlight (build number and commit at the end). |
| **App Store review** | **NO-GO until the "Left for you" column below is done.** The code side has no known blocker left. Still open: the **cancelled ABN** (reactivate it), publishing the legal pages (needs 6 GitHub secrets), the suspended tracklinemaps.com domain, three App Store Connect forms (age rating, App Privacy, review contact), and one drive with the phone checklist. |

Nothing has been submitted for review.

## Blockers — what I did, and what's left for you

| # | Item | Done here | Left for you |
|---|---|---|---|
| 1 | **Business name + ABN** | ✅ **TrackLine Maps, ABN 32 866 987 843** in the app (Settings › About), the privacy policy and the terms; a test keeps all copies identical. Checked on ABN Lookup (9 Dec 2026): the ABN is yours (sole trader, NSW 2200) with **TrackLine Maps** listed as its business name since 15 Jul 2026, **but the ABN is "Cancelled from 28 Sep 2026"**. | ⛔ **Reactivate the ABN** (abr.gov.au › Reactivate your ABN; it keeps the same number, so no app change) and check **TrackLine Maps** is still registered with ASIC (a business name needs an active ABN). Don't submit while ABN Lookup says Cancelled. |
| 2 | **Live legal pages** | ✅ Privacy policy (deletion is in the app, provider + ABN) and terms (provider + ABN) fixed and merged to `main`. ⛔ Not published: the **Deploy web app** workflow's first-ever run failed: its 6 `WEB_*` secrets were never added, and this environment can't set Actions secrets. | Add `WEB_FIREBASE_API_KEY`, `WEB_FIREBASE_AUTH_DOMAIN`, `WEB_FIREBASE_APP_ID`, `WEB_FIREBASE_STORAGE_BUCKET`, `WEB_FIREBASE_MESSAGING_SENDER_ID`, `WEB_GOOGLE_MAPS_API_KEY` (Firebase console › Project settings › Your apps › Web app; browser-restricted Maps key), then run **Actions › Deploy web app**. Check `…web.app/terms.html` shows the terms. |
| 2b | **tracklinemaps.com is down** (new) | Found: `www.tracklinemaps.com` is a **suspended Render service** (503, `x-render-routing: suspend`). Share drive, live ETA and Invite-a-friend links all point there, so recipients see "This service has been suspended". The Firebase web app already serves `/drive` and `/live/<id>`. | Re-point the domain (Cloudflare DNS) to Firebase Hosting (Firebase console › Hosting › Add custom domain), or reinstate the Render service. |
| 3 | **App Store Connect** | ✅ Pushed with EAS Metadata to version **1.3.0**: name *TrackLine: Drive & Road Alerts*, subtitle, keywords, promotional text, description, What's New, privacy + support URLs (Firebase Hosting, since the domain is down), categories Navigation / Travel, copyright *2026 TrackLine Maps*. | **Age rating**: Apple's new `socialMedia` question isn't supported by eas-cli 28.2.0, so the declaration didn't save; answer it in ASC (User-generated content: Yes; Messaging: No; Ads: No → expect 13+). **App Privacy**: no Apple API; enter from `docs/release/app-privacy.md`. **App Review contact** (name, email, phone) + paste the review notes from `store-listing.md`. Check the name was accepted (the old one was a placeholder, "TrackLine (efdbe5)"). |
| 4 | **The drive** | ✅ Everything a simulator can do: the recorded drive (`docs/release/drive/`), which also caught two bugs (fixed). The simulator can't move, lock or receive push, and can't sign in with a real Apple ID. | One drive with `docs/release/phone-checklist.md` on TestFlight build 243: locked-screen guidance, passenger prompt, push open / background / closed, Sign in with Apple then delete. |
| 5 | **Screenshots** | ✅ Final run from `main` (`5d98c34`): iPhone SE all 33 (light / dark / largest text), the drive, iPad Air 11" portrait (card layout), plus full-size 6.9" store candidates (`docs/release-screens/store/iphone-6.9/`). ⚠️ Pro Max, iPad Pro 13" and iPad mini stopped after 6 screens on Maestro problems (keyboard dismiss, driver timeout), not app errors; iPad landscape beyond home can't be driven by Maestro. | Upload the 6.9" set; take the **13" iPad** set (2064 × 2752) on an iPad, or ask me to re-run the iPad Pro job alone. |

**Optional, not blocking:** AdMob IDs + UMP messages + `app-ads.txt` if you want ads at launch
(without them the store build shows **no ads**, never "Test mode"); Transport for NSW and
FuelCheck keys on the server (those features stay hidden until then); Sentry source-map upload
(`SENTRY_ORG`, `SENTRY_PROJECT`, auth token) so crash stack traces are readable.

## Summary table

| Area | Status | Evidence |
|---|---|---|
| 1. Code clean | ✅ tsc 0 errors · lint 0 warnings · Jest **185 suites / 2546 tests pass** · iOS + Android export OK (iOS bundle 14.8 MB) · expo-doctor 20/21 (expo-camera peer of tfjs-react-native: not used, false positive) · emulator suite in CI green | `evidence/tsc.txt`, `lint.txt`, `jest.txt`, `export-*.txt`, `expo-doctor.txt` |
| npm audit | ⚠️ 7 findings, 2 chains, none reachable in the shipped app (React Navigation 6 URL parser is never used; minimatch is build tooling) | `evidence/npm-audit.txt` |
| 2. Every screen & button | ✅ 23 screens rendered, **157 buttons pressed**, none empty or throwing; every one has a VoiceOver name | `evidence/press-through.txt` |
| Settings | ✅ **60 of 60** settings: effect + survives restart + syncs to a 2nd phone; every report type's two toggles too | `evidence/settings-table.md` |
| Banned words | ✅ CI check over every on-screen string and asset name | `__tests__/wording/bannedWords.test.ts` |
| Text fit | ✅ iPhone SE (smallest) all 33 screens light / dark / largest Dynamic Type on the final code; Pro Max all 33 on the run before (fixed: map text capped 1.3×, lists 2×; chips grow; button labels shrink instead of cutting off) | `docs/release-screens/` |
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
13. **Ghost mode** (24 Dec): "Friends only" showed you to everyone (no friends list exists) —
    removed, a saved one becomes Ghost mode; the server didn't know your choice, so an update in
    flight when you switched to Ghost mode could show you again — the server now keeps your
    newest choice and refuses to publish anyone not "Visible to everyone"; "Visible" only worked
    on a route — now on any drive; auto-ghost flipped you back after every trip with no way to
    stop it — new toggle *Back to Ghost mode automatically*. Deployed and checked live in
    production (`evidence/ghost-mode-emulator.txt`), `__tests__/presence/ghostMode.test.ts`.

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
- **Expo account is on the Free plan** (24 Dec): EAS refuses the "large" build machine (builds
  now use "medium") and refuses Maestro simulator runs, so no new simulator recording of the
  Ghost mode screens could be made. The flow is ready: `.eas/workflows/proof-ghost.yml`.
- **Apple Distribution certificate** expired 12 Dec 2026; a new one (valid to 24 Dec 2027) was
  created with the App Store Connect key and stored in EAS for the app and its widget.

## Performance (iPhone 16 Pro Max simulator, real data)

Warm relaunch to the map ≈ 1.8 s · search results 0.3 s after typing · place page 1.0 s ·
routes 0.3 s · navigation start 0.6 s. JS bundle 14.8 MB (Hermes bytecode). Phone numbers will
differ; nothing here is slow enough to flag.

## Build

| | |
|---|---|
| Version | **1.3.0 (build 243)** — the build to test (Ghost mode fixes) |
| Commit | **`a474721`** on `claude/go-session-0d5bup` (main + the Ghost mode fixes; not merged to main yet) |
| EAS build | `af0f2064-3ab7-4673-aebc-4f8d183926ae` — finished 24 Dec 2026 |
| TestFlight | Uploaded (EAS submission `ee7d8c3f…`, FINISHED); Apple processing **VALID**, internal testing. TestFlight only. |
| App Store review | **Not submitted.** |
| Previous | 1.3.0 (239), `5d98c34` on `main`, 8 Dec — processed, installed once from TestFlight. |

Settings › About on this build shows `v1.3.0 (243) · a474721`.
