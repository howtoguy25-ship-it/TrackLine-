# App Privacy answers (App Store Connect › App Privacy)

Drafted from the code on `claude/go-session-0d5bup` (release gate §6), not from memory.
**You** submit these in App Store Connect; check each one against your own privacy policy
before you do. "Linked" means stored with the user's account ID (Firebase uid). TrackLine
has no third-party analytics SDK (no Firebase Analytics, no Mixpanel, etc.).

## Does this app collect data? — Yes

| Data type (Apple's name) | What TrackLine actually sends | Linked to user | Used for tracking | Purposes |
|---|---|---|---|---|
| **Precise Location** | Live position while the app is open or navigating: sent to Google/Mapbox for routes and place search, to the server with reports (alert location), and, only in *Visible* mode (default is Ghost), as delayed, road-snapped samples other drivers see (`presence`). | Yes | No | App Functionality |
| **Email Address** | From Sign in with Apple / Google (Apple's private relay address if the user chooses it). Guests have none. | Yes | No | App Functionality (account) |
| **Name** | Display name from Apple / Google sign-in, if given. | Yes | No | App Functionality |
| **User ID** | Firebase uid (guests get an anonymous uid). | Yes | No | App Functionality |
| **Device ID** | Expo push token (`deviceSessions`) for notifications. Advertising ID **only** if the user allows tracking in the ATT prompt *and* ads are live (see Ads below). | Yes | Ads only | App Functionality; Third-Party Advertising (ads only) |
| **Photos or Videos** | Photos a user chooses to add to a place (`placePhotos`, Storage). Dashcam video is never recorded or uploaded. | Yes | No | App Functionality |
| **Audio Data** | Only the voice clips a user chooses to record for their own turn-by-turn voice (`voiceRecordings/{uid}`). Siren radar listens on the phone and never uploads. Voice search uses Apple's speech recognition. | Yes | No | App Functionality |
| **Other User Content** | Road reports, comments on reports, place reports and fuel prices the user submits; saved places, planned drives. | Yes | No | App Functionality |
| **Purchases** | The REV vehicle check purchase (Apple IAP receipt verified on the server) and the user's check history (`users/{uid}/vehicleChecks`). *Only if the REV check is on sale at launch — it's hidden until then.* | Yes | No | App Functionality |
| **Crash Data** | Sentry crash reports and the app's own `crashReports` (message, stack, OS version, uid). | Yes (uid) | No | App Functionality / Analytics |
| **Performance Data** | Sentry performance traces (20% sample). | No | No | Analytics |
| **Other Diagnostic Data** | `deviceSessions`: platform, app version, language, country/region, last active time. | Yes | No | Analytics; App Functionality |

**Number plates (Dashcam › AI vehicle detection):** when the owner has connected Plate
Recognizer, a cropped plate image is sent to that service to read the plate. Declare under
**Other User Content** (or *Photos*) → App Functionality, and name Plate Recognizer in the
privacy policy as a processor. If you are not enabling it for launch, leave it off.

**Contacts and Calendars:** read on the phone only to show addresses and events to drive to;
nothing from them is uploaded. Apple does not require these to be declared when the data
never leaves the device. **Not declared.**

## Ads (AdMob)

- In this release, the production profile has **no AdMob app or unit IDs**, so ads are
  **off** in the store build (`src/ads/adsMode.ts`): the ad SDK is never initialised and the
  ATT prompt is never shown. In that case, **do not** declare Advertising Data / tracking.
- When you add the real AdMob IDs to the EAS production environment, ads turn on: the ATT
  prompt shows before the SDK starts, and you must then declare **Device ID**, **Advertising
  Data**, **Product Interaction**, **Coarse Location** → *Third-Party Advertising*, **Used for
  tracking: Yes** (only when the user allows it in ATT).

## Data not collected

Health, financial info (card details never touch the app — Apple handles payment), sensitive
info, browsing history, search history (recent searches stay on the phone), contacts,
calendar entries.

## Account deletion

Settings › Account › Delete account deletes the login on the phone; the `purgeDeletedUser`
Cloud Function (firebase/functions/admin/index.js) then deletes everything stored with that
account: `users/{uid}` and all its subcollections, device sessions, presence, scores, blocks,
private zones, the user's reports, place photos and comments, crash reports, and their voice
clips and photos in Storage (list: `userDataPaths` in admin/users.js, checked against the
rules by a test). Mention this in the privacy policy.
