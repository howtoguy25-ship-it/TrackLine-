| Setting | Effect | Effect verified | Persists | Syncs |
|---|---|---|---|---|
| `visibleRegions` | Which states' alerts are fetched | ✅ wiring | ✅ | ✅ |
| `alertsEnabled` | Off: no community alerts are subscribed or drawn | ✅ wiring | ✅ | ✅ |
| `visibleAlertTypes` | Report types removed from the list stop being drawn | ✅ behaviour | ✅ | ✅ |
| `autoShareDetections` | Dashcam detections become reports automatically | ✅ wiring | ✅ | ✅ |
| `sirenRadar` | Listens for sirens while driving | ✅ wiring | ✅ | ✅ |
| `liveRoadView` | Live road view panel while driving | ✅ behaviour | ✅ | ✅ |
| `tripHistory` | Trips are recorded to Trip history | ✅ wiring | ✅ | ✅ |
| `sirenSensitivity` | How sure before a siren alert | ✅ wiring | ✅ | ✅ |
| `defaultVoiceEnabled` | Voice on or off when the app starts | ✅ wiring | ✅ | ✅ |
| `largeDrivingMode` | Instruction bar and ETA text 1.3x while driving | ✅ wiring | ✅ | ✅ |
| `adsPersonalised` | Off: every ad request is non-personalised | ✅ behaviour | ✅ | ✅ |
| `showTrafficLights` | Traffic light pins + their OSM download | ✅ behaviour | ✅ | ✅ |
| `showSpeedCameras` | Speed camera pins + their OSM download | ✅ behaviour | ✅ | ✅ |
| `showLiveCameras` | NSW traffic camera pins | ✅ wiring | ✅ | ✅ |
| `showLiveTraffic` | NSW Live Traffic incidents on the map (hidden until the server key is set) | ✅ behaviour | ✅ | ✅ |
| `osmLayerRadiusKm` | How far road features are loaded | ✅ wiring | ✅ | ✅ |
| `mapTheme` | Map colours (and the sheets' light/dark) | ✅ behaviour | ✅ | ✅ |
| `roadThickness` | Road widths in the map style | ✅ wiring | ✅ | ✅ |
| `nightModePreference` | Dashcam night mode on / off / automatic | ✅ wiring | ✅ | ✅ |
| `navCardTheme` | Instruction bar / ETA bar colours | ✅ wiring | ✅ | ✅ |
| `alertExpiryMs` | How long your reports stay up | ✅ wiring | ✅ | ✅ |
| `alertIconTheme` | Report icon style | ✅ wiring | ✅ | ✅ |
| `mapMarkerStyle` | Your arrow / vehicle marker | ✅ wiring | ✅ | ✅ |
| `speedWarningChimeEnabled` | Chime when over the limit | ✅ wiring | ✅ | ✅ |
| `wakePhrase` | "Hey TrackLine" listening | ✅ wiring | ✅ | ✅ |
| `autoParking` | Saves where you parked on arrival / walking away | ✅ wiring | ✅ | ✅ |
| `speedingThresholdKmh` | Warn this many km/h over the limit | ✅ behaviour | ✅ | ✅ |
| `lastTravelMode` | Remembers drive / walk / transit for next time | ✅ wiring | ✅ | ✅ |
| `mapLabels` | Street names: local / app language / both | ✅ wiring | ✅ | ✅ |
| `schoolZonesShowOnMap` | School zones drawn on the map | ✅ behaviour | ✅ | ✅ |
| `schoolZonesAlert` | School zone warnings while driving | ✅ behaviour | ✅ | ✅ |
| `defaultMapViewStyle` | Tilted 3D or flat map | ✅ behaviour | ✅ | ✅ |
| `showCompass` | Compass button on the map | ✅ behaviour | ✅ | ✅ |
| `showAudioPlayer` | Music controls on the map | ✅ behaviour | ✅ | ✅ |
| `show3DBuildings` | Raised 3D buildings when the map is tilted | ✅ wiring | ✅ | ✅ |
| `keepNorthUp` | Map turns with the road or stays north up | ✅ behaviour | ✅ | ✅ |
| `vehicleType` | Routes for car / motorcycle / taxi | ✅ behaviour | ✅ | ✅ |
| `vehicleChosen` | First-run vehicle picker shows until a vehicle is chosen | ✅ behaviour | ✅ | ✅ |
| `mapDarkMode` | Dark map: off / on / at night / same as phone | ✅ behaviour | ✅ | ✅ |
| `navAutoRecentre` | Map re-centres itself 15 s after you move it while driving | ✅ wiring | ✅ | ✅ |
| `routeAvoid` | Avoid tolls / motorways / ferries in route requests | ✅ behaviour | ✅ | ✅ |
| `spokenDirections` | How much the voice says | ✅ behaviour | ✅ | ✅ |
| `appearance` | Settings and full screens: light / dark / automatic | ✅ behaviour | ✅ | ✅ |
| `distanceUnit` | Kilometres or miles everywhere | ✅ behaviour | ✅ | ✅ |
| `preferredFuelType` | Fuel type for nearby prices | ✅ wiring | ✅ | ✅ |
| `visibility` | Ghost mode hides you from every other driver; Visible shows your Tracky while driving | ✅ behaviour | ✅ | ✅ |
| `autoGhost` | On: back to Ghost mode after each trip and 30 min away. Off: stays as set | ✅ behaviour | ✅ | ✅ |
| `showNameOnReports` | Your name on reports you file (or anonymous) | ✅ wiring | ✅ | ✅ |
| `showTrackysOnMap` | Other drivers' Trackys on the map (and dashboard targeting) | ✅ behaviour | ✅ | ✅ |
| `reportPrefs` | Per-item Show on map / Alert me toggles | ✅ behaviour | ✅ | ✅ |
| `reportAlertsOff` | Mutes every report alert while driving (pins stay) | ✅ behaviour | ✅ | ✅ |
| `showSpeedometer` | Speed gauge on the map | ✅ wiring | ✅ | ✅ |
| `speedLimitDisplay` | Limit sign: always / when speeding / never | ✅ behaviour | ✅ | ✅ |
| `speedingThresholdPercent` | Or this % over the limit | ✅ behaviour | ✅ | ✅ |
| `showSoundButton` | Sound button on the home map | ✅ wiring | ✅ | ✅ |
| `showTrafficFlow` | Live traffic colours on roads | ✅ wiring | ✅ | ✅ |
| `shareArrivals` | Lets friends know when you arrive | ✅ behaviour | ✅ | ✅ |
| `notifyFun` | Fun / Tracky messages | ✅ behaviour | ✅ | ✅ |
| `notifyNews` | News and updates | ✅ behaviour | ✅ | ✅ |
| `notifyTraffic` | Traffic advisories | ✅ behaviour | ✅ | ✅ |
| `voice` | Sound & voice (on, volume, voice, language) synced to your other phones | ✅ wiring | ✅ | ✅ |

61 of 61 settings pass all three. Evidence: __tests__/release/everySetting.test.tsx.
