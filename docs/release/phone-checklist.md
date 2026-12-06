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
