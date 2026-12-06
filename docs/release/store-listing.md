# App Store listing pack (release 1.3.0)

Everything here describes only what works in the production build today, checked against the
code and the live server on 6 Dec 2026 (see `evidence/live-data.txt` and
`evidence/server-data.txt`). Features that are hidden in this build because their server key or
store product isn't set up (REV vehicle check, NSW FuelCheck prices, NSW Live Traffic incidents,
live public-transport times, ads) are **not** mentioned. Add them back when they go live.

Character counts are checked by `scripts/store-listing-check.mjs`.

## Fields

| Field | Text | Limit |
|---|---|---|
| **Name** | TrackLine: Drive & Road Alerts | 30 |
| **Subtitle** | Live traffic routes and alerts | 30 |
| **Primary category** | Navigation | |
| **Secondary category** | Travel | |
| **Keywords** | gps,traffic,speed camera,school zone,sat nav,route,driving,road alerts,speedometer,parking,australia | 100 |
| **Support URL** | ⚠ *yours — must be a real page with contact details* | |
| **Marketing URL** | optional | |
| **Privacy Policy URL** | ⚠ *yours — required; must name your business and ABN (see RELEASE_READINESS.md)* | |
| **Copyright** | © 2026 ⚠ *your business name* | |

Check the name is free in App Store Connect before you submit (names are unique per store).

### Promotional text (170)

Live traffic routes, school zones and speed cameras across Australia, with a hands-free view
made for the road. Invisible by default: Ghost mode is always on until you change it.

### Description (4000)

TrackLine gets you there with live-traffic routes and clear turn-by-turn directions, and warns
you about what's ahead: speed cameras, red-light cameras, school zones, police, crashes and
hazards reported by other drivers.

ROUTES THAT KNOW THE TRAFFIC
• Up to three routes with live drive times, tolls and the best one marked
• Turn-by-turn voice guidance with lane guidance and motorway signs
• Leave later: see how long the drive takes at different times, and plan a drive for later
• Add a stop along your route: fuel, food, coffee, parking, hotels or EV charging

KNOW WHAT'S AHEAD
• Speed limit and your speed, with an optional warning chime
• Fixed speed cameras, red-light cameras and traffic lights from OpenStreetMap
• Official NSW school zones, active only on school days and times
• Alerts from other drivers: police, crashes, hazards, traffic and road closures
• NSW live traffic cameras: tap one to see its latest picture

PRIVATE BY DEFAULT
• Ghost mode is on from the start: other drivers can't see you
• Report anonymously; choose later whether others can see your Tracky on the map
• Delete your account and everything stored with it, any time, from Settings

MADE FOR DRIVING
• A big, simple driving screen in light or dark
• Search by voice, hands-free
• Remember where you parked
• Offline maps for the area around you

DRIVE SAFELY
TrackLine is a driving aid. Always obey road rules, signs and police directions. Set your route
before you go, use voice, or let a passenger report. Typing and reporting while the car is
moving ask whether you're a passenger first.

Map data © Mapbox © OpenStreetMap contributors. Routes and places by Google. NSW school zones and
traffic cameras: Transport for NSW (CC BY 4.0).

### What's New (1.3.0)

A clearer driving screen and map, a speed gauge with the limit beside it, smaller route time
labels, add-a-stop tiles on the trip sheet, and a safety check for typing while moving.

## Age rating answers

Apple's questionnaire (2025 version). Proposed answers, based on the code:

| Question | Answer | Why |
|---|---|---|
| User-generated content | **Yes** | Road reports with comments; place photos |
| Users can report / block content and people | **Yes** | Report and Block on alert cards; moderation queue |
| Messaging / chat | No | "Waves" are fixed emoji, no free text between users |
| Location sharing with other users | **Yes, optional** | Visible mode (off by default) shows a delayed position |
| Violence, sexual content, profanity, gambling, alcohol, drugs, medical | None | |
| Unrestricted web access | No | |
| Advertising | No ads in this build | Ads stay off until real AdMob IDs are added |

Expected result: **13+** (user-generated content and location sharing). Choose what App Store
Connect gives you from these answers.

## App Review notes (paste into "Notes")

> TrackLine is a navigation app for Australian roads. No sign-in is needed: the app starts as a
> guest. Sign in with Apple and Google are in Menu › Sign in.
>
> **Location:** please test with a Sydney location (e.g. Simulator › Features › Location ›
> Custom: -33.8688, 151.2093). Background location ("Always") is used only while navigating,
> so turn-by-turn voice guidance and alerts keep working with the screen off; the app shows
> iOS's blue location indicator while it does.
>
> **Driving safety:** a safety notice shows on first launch. If the phone is moving faster
> than 10 km/h, typing a search or opening the report picker first asks "Are you a passenger?".
> Voice search works hands-free.
>
> **Account deletion:** Menu › Sign in (or Settings › Account) › Delete account deletes the
> account and all data stored with it on our server.
>
> **User-generated content:** road reports can be reported and the reporter blocked from the
> alert card; reports are moderated (automatic profanity filter plus a human queue).
>
> No in-app purchases and no ads in this version.

## Screenshots needed

The App Store needs the largest iPhone size and, because the app runs on iPad, the largest
iPad size. Apple scales these down for smaller devices.

| Size | Pixels (portrait) | Device to capture on | Count |
|---|---|---|---|
| iPhone 6.9" | 1320 × 2868 (or 1290 × 2796) | iPhone 16 Pro Max | 3–10 |
| iPhone 6.5" (optional, if you want your own) | 1284 × 2778 | iPhone 14 Plus | 3–10 |
| iPad 13" | 2064 × 2752 | iPad Pro 13-inch (M4) | 3–10 |

Suggested set (all real, from the release-screens run, in `docs/release-screens/`):

1. Driving screen with a turn, speed gauge and limit (`*-10-driving`)
2. Route choices with live times and the best route (`*-09-routes`)
3. Trip sheet: arrival, progress and Add a stop (`*-11-trip-sheet`)
4. Place page with photos (`*-08-place-page`)
5. Home map in dark (`dark-01-home`)
6. Settings › Map display (`*-04-settings-map-display`)

The simulator screenshots show a **Google test ad** banner on the home map (simulator builds
use test ads). Don't use home-map shots that show it; the store build has no ads.

Don't add device frames that look like another app, and don't show other apps' names or logos.
