# What Waze users hate, and what TrackLine does about it

Method: the `replica-entrepreneur` skill (installed in `.claude/skills/`). Source: Apple's public
customer-reviews feed for Waze (app id 323229106), App Store **Australia, US and UK**, the 500
most recent reviews from each, fetched 29 Nov 2026. **1,488 reviews** after de-duplication,
dated 15 May – 28 Nov 2026, Waze versions 5.18 – 5.28. Ratings: 264 × 1★, 50 × 2★, 85 × 3★,
111 × 4★, 990 × 5★. Every quote below is copied word for word from `reviews.csv`, which keeps the
link for each one. The ranked output is `feedback.md` (`reviews.py` with `themes-navigation.json`).

Reviews only about who owns Waze (politics, Google) were left out of the fix list: they're not
something an app can fix. Themes with fewer than 3 reviews are marked **thin**.

## 1. What they hate (ranked)

| # | Theme | Reviews (≤3★ / all) | Example, verbatim |
|---|---|---|---|
| 1 | CarPlay / Android Auto broken (blank map, white map at night, icons gone, rotary dial) | 49 / 67 | "CarPlay is not working in dark mode, the map is white…and it’s awful." |
| 2 | "A recent update broke it" | 44 / 54 | "Speed cameras no long appear on the app until they are close … 0.1 to 0.3 of a mile. Which defeats the point." |
| 3 | Closures not picked up, dead ends, map errors | 38 / 66 | "the app doesn’t let you report closures unless you’re on the road." |
| 4 | Map display: clutter, icons, dark mode | 37 / 53 | "Silly icons on the map I have no idea what they are" |
| 5 | Crashes and freezes (often typing in search) | 28 / 38 | "When I open app & select the search bar, it crashes my app" |
| 6 | Hazard / police reports: missing, stale, too many, can't turn some off | 26 / 98 | "the unsafe number of pothole hazard notifications … The suggestion that different types of reports can be toggled off or on … is continually ignored" |
| 7 | Speed cameras missing, late or silent | 22 / 50 | "it shows on the phone but never beeps like it used to anymore, which leads me constantly staring at my phone" |
| 8 | Route changed without asking / at the worst moment | 11 / 24 | "It changed my directions just before I was going to get over" · "it keeps automatically changing my chosen route without asking for my permission" |
| 9 | Inaccurate ETA (incl. time zones) | 15 / 26 | "Drove 9 hours into a different state and it didn’t calculate time change on my eta." |
| 10 | Too many warnings, no "all off" | thin-ish, 5+ | "there's no "turn off all warnings" option at the top of a settings page, you have to go layers deep" |
| 11 | Icons covered by other drivers | thin (1) | "Sometimes gets blocked by other road user icons" |
| 12 | Says "offline / no internet" with full signal | 5 / 8 | "Constantly says it’s using offline maps then will not find destinations." |
| 13 | Ads on the map | 4 / 6 | "Loved Waze until I started seeing ads on my map." |
| 14 | Wrong side of the block on arrival | thin (2) | "if a house backs onto a main road, it’ll take me to the main road rather than the street the house is actually accessed from." |
| 15 | Average-speed zone progress bar removed | thin (2) | "The progress bar has been removed from average speed zones in QLD aus." |

## 2. What they ask for

Stops planned ahead (19), offline maps that work (8), truck / caravan routing (7), a louder voice
or a separate alert volume (thin), a bigger speedometer for long-sighted drivers (thin), the
distance on the Dynamic Island (thin).

## 3. What's unsolved (positioning)

People who rely on **camera and police warnings** feel Waze has quietly got worse at them over
2026, and **long-time users** feel each update removes something. TrackLine's angle: *the
warnings you can count on, and updates that never take a feature away.*

## Fix plan and status

| # | Waze problem | TrackLine before | Now | Proof |
|---|---|---|---|---|
| A | Cameras/police warned too late | max(300 m, 15 s) ≈ 450 m at 110 km/h | **max(500 m, 20 s)** ≈ 610 m | `src/nav/ahead/aheadTiming.ts`, test `wazeSweep` |
| B | Camera/police warning silent | only critical alerts chimed; Less chatty / voice off = silence | **chimes whenever the voice won't say it** | `src/nav/ahead/aheadSound.ts`, test |
| C | Route offer just before an exit | offers could pop up mid-manoeuvre (never auto-switched) | **no offer while approaching / confirming / missed** | `src/nav/routeOffer.ts`, test |
| D | ETA ignores time zones | phone clock only | **destination clock with state, "1:00 pm (QLD)"** (Australia) — driving bar, faster-route card, Plan a drive | `src/nav/arrivalTime.ts`, test |
| E | Cameras hidden under other drivers | Trackys drawn over camera/police pins | **cameras and police on a layer above the Trackys** | `pins.ts` `splitPinsByLayer`, `MapboxLayers.tsx`, test |
| F | No "all alerts off"; each type 2 screens deep | per-item pages only | **master switch on top + a switch on every row** | `ReportsSettingsScreen.tsx`, `reportCatalog.ts`, test |
| G | Ads on the map / while driving | — | already none while driving, choosing a route or on a place page | `shouldShowBanner`, test |
| H | Dark mode ignored | — | already: "On" is dark at all times | `effectiveMapTheme`, test |
| I | Can't dismiss a warning | — | already: swipe up | `AheadBanner.tsx`, test |
| J | Route switched without asking | — | already: only an offer; reroute only when off the route | test (offer never calls startRoute) |
| K | Per-type toggles (potholes, bumps…) | — | already, per item; now one tap from the list | F |
| L | Stops planned ahead | — | already: Plan a drive + up to 5 stops | `docs/WAZE_GAP_CHECK.md` #13 |
| M | Closure reporting / detail | — | already: closure direction, lanes, duration | `docs/WAZE_GAP_CHECK.md` #14 |
| N | Account lock-out | — | already: recovery flows | `AccountRecoveryScreen` |
| O | CarPlay | **not built** | BLOCKED: Apple's CarPlay navigation entitlement (request text in `docs/CARPLAY_ENTITLEMENT_REQUEST.md`) | BLOCKED.md |
| P | Wrong side of the block on arrival | routes to the place's coordinate | **to check on the phone** (needs real drives; not changed blind) | TEST_ON_PHONE |
| Q | Average-speed zone progress | not built | **built**: zones from OpenStreetMap average-speed enforcement relations (21 in Australia: QLD Warrego / Cunningham Hwys, SA, VIC, NSW, WA, ACT); a card on top of the speed pair with your real average since the zone's start, the limit (the zone's own, else the posted one), a progress bar and distance to go; "Average speed zone, 9 kilometres" spoken on entry; off with Speed camera alerts. Checked on a real Mapbox route through the Warrego Hwy westbound zone: matched (9.0 km, 100), a steady 98 km/h reads 98 throughout | `src/nav/averageSpeedZone.ts`, `AverageSpeedZoneCard.tsx`, test `wazeSweep/averageSpeedZone` |
| R | False "offline" | requests fail with real errors + retry (10 s) | to verify on the phone with weak signal | TEST_ON_PHONE |
