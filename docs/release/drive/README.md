# Core driving flow (release gate §4)

Recorded on the iPhone 16 simulator from the release simulator build (commit `6f363c6`), real
data, no mocks: `core-drive.mp4` (2 min 53 s) and the ten screens below.

1. First launch: the **Drive safely** notice
2. Home map at Greenacre NSW
3. Report picker (stopped, so no passenger question), closed without reporting
4. Search "Westfield Parramatta" (Google Places)
5. Place page with Google photos
6. Routes: 3 routes, live traffic, tolls, the quickest marked (Google Routes)
7. Driving: instruction bar, gauge + limit sign, controls
8. Trip sheet: arrival, progress, Add a stop
9. Fuel along the route (real stations, "Add stop")
10. Drive ended, back home

Two bugs this recording showed were fixed afterwards (commit `09d74e3`): the home sheet peeking
under the place page (frames 4–5), and the vehicle picker opening under the safety notice
(frame 1). The simulator can't move or lock, so locked-screen guidance and the passenger check
are on `../phone-checklist.md`.
