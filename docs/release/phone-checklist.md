# Phone checklist (TestFlight build, before you submit)

The simulator can't move, lock, sign in with a real Apple ID or use the camera and microphone,
so these need a real iPhone and a short drive. Tick each one. Anything that fails is a blocker:
send me what you saw.

## Before driving (parked)

- [ ] **Fresh install:** delete TrackLine, install from TestFlight. "Drive safely" shows once,
      then the Ghost mode card, then the map at your real location.
- [ ] **Location prompt** says "While Using". There is no "Always" prompt.
- [ ] **No ads anywhere** (home map, app open, after a drive).
- [ ] **Search** "Bunnings" (or anything near you): results in a second or two, place page with
      photos, **View routes** shows up to three routes with live times.
- [ ] **Report button** (parked): the report picker opens straight away (no passenger question).
      Close it without reporting.
- [ ] **Settings › About:** version 1.3.0, the build number, and the commit from the report.
      No "Diagnostics" row (unless you're signed in as the owner).
- [ ] **Settings › Live traffic (NSW):** only "Traffic cameras" (Traffic incidents stays hidden
      until the Transport for NSW key is on the server).
- [ ] **Sign in with Apple**, then **Settings › Account › Delete account**. Then, in the owner
      dashboard (or Firebase console), that account's `users/{uid}` doc is gone within a minute.
- [ ] **Sign in with Google** works (separate test account).
- [ ] **Dark mode:** Settings › Map display › Dark. Restart the app: still dark.
- [ ] **Largest text** (iOS Settings › Accessibility › Display & Text Size › Larger Text, max):
      menu, settings, place page and the trip sheet are readable, nothing cut off mid-word.

## Driving (passenger holds the phone, or mounted and set before you go)

- [ ] **Start a drive.** iOS shows the **blue location pill** in the status bar.
- [ ] **Lock the phone** for a few turns: the **voice still calls each turn** on time.
      Unlock: the map has kept up. (This was broken before this release: guidance froze when
      the screen locked.)
- [ ] **Switch to Music/Spotify** mid-drive: voice still speaks over the music.
- [ ] **Speed gauge** matches the car within a few km/h; **limit sign** matches the posted limit.
- [ ] **Speed / red-light cameras and traffic lights** show along the way (from OpenStreetMap;
      I couldn't reach its server from my sandbox to check this end to end).
- [ ] **School zone** (NSW, school day 8–9:30 am or 2:30–4 pm): the zone shows and warns.
- [ ] **Passenger check:** while moving, tap the search box: "Are you a passenger?" appears.
      "I'm driving" closes it; "I'm a passenger" opens search and isn't asked again for 30 min.
      Same for the report button.
- [ ] **Trip sheet › Fuel:** real petrol stations along the route; adding one reroutes via it.
- [ ] **End** the drive: the blue location pill goes away within a few seconds.
- [ ] **50° tilt:** the driving view looks tilted like a real road view, not flat (the simulator
      renders it flatter than a phone).

## Hardware features (if you want them in this release)

- [ ] **Siren radar** (Settings › Vehicle & AI tools): mic permission prompt, and it hears a
      siren video played nearby.
- [ ] **Dashcam:** camera permission prompt; boxes on cars. No "REV check" button (hidden until
      the check is on sale).
- [ ] **Offline maps:** downloads the area around you; aeroplane mode, the map still shows there.
- [ ] **Voice search** (mic in the search box) understands a street name.

## Notifications (needs a real device; the simulator can't receive push)

From the owner dashboard, send yourself a test message with a button link (e.g. Inbox), and plan
a drive for 35 minutes from now:
- [ ] **App open:** the banner shows at the top; tapping it opens the right screen.
- [ ] **App in the background:** it arrives; tapping it opens the right screen.
- [ ] **App closed (swiped away):** it arrives; tapping it launches the app on the right screen.
- [ ] **Planned drive reminder** arrives ~30 min before the leave time; tapping it opens Plan a drive.

## iPad (if you have one)

- [ ] **Portrait and landscape:** the map fills the screen; search, routes and the trip sheet sit
      in a card (iPad mini / 11" portrait) or a left panel (landscape, 13").
- [ ] **Split View** with another app at 1/3, 1/2 and 2/3, and **Slide Over**: the layout
      switches with the window (phone layout when narrow); nothing overlaps or cuts off.
- [ ] **Stage Manager**: resize the window: same.
- [ ] **Settings / Menu** are a centred column, not stretched edge to edge.

## Mounted use

- [ ] **Large driving mode** (Settings › Navigation & voice): the turn and arrival time are
      clearly bigger while driving.
- [ ] **Screen stays on** for a whole drive (no auto-lock), and auto-lock works again after.

## Ads (only once the AdMob IDs are in the production environment)

- [ ] **EU/UK test** (VPN or a test device set in AdMob › Privacy & messaging): Google's consent
      form appears first, then Apple's "Allow tracking?" prompt.
- [ ] **Australia:** no consent form; the tracking prompt appears before the first ad.
- [ ] Banner on the home map, search results and place page; **none** while navigating, on the
      route choice screen, while placing a report, or while the car is moving.
- [ ] After a drive of 5+ minutes, parked: at most one full-screen ad, and not again for 45 min.
