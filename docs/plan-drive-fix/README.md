# Plan a drive: times no longer vanish (phone test 2 Dec 2026)

**Bug:** on the When? screen the drive times loaded, then went back to grey bars.

**Root cause:** the list was keyed on the live GPS fix. GPS drifts by metres every second, and each
update threw away the loaded times and cancelled the requests still in flight.

**Fix (2c24aae):** "Here" is held steady (`nextPlanningOrigin` in `src/travel/plannedDrives.ts`).
The first fix is kept, kept through a moment with no fix, and only replaced after a real 1 km move.

**Tests:** `__tests__/travel/planADrive.test.tsx`: drift of 10 m and 60 m, and a lost fix, keep every
loaded time and send no new requests; a 5 km move asks again. Before the fix the test failed the
same way the phone did.

**Simulator proof:** `.maestro/proof-plan-drive.yml` on the simulator build of 2c24aae (EAS run
01a238a1, passed). It opens Plan a drive to 40 Bazentin St, Belfield, waits until no row says
"Loading drive time", moves the GPS three times (10 m, 40 m, 45 m) and asserts that every row still has its
time, then switches to Leave at.
- `20-plan-drive-loaded.png`: every time loaded.
- `21-plan-drive-after-gps-drift.png`: the same after three GPS moves.
- `22-plan-drive-leave-at.png`: Leave at.
- `plan-drive-proof.mp4`: the recording.

Shipped in TestFlight build 236 (1.3.0).
