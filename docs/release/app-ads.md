# app-ads.txt (AdMob)

AdMob checks that the website on your App Store listing says your AdMob account may sell ads
in TrackLine. Without it, ads still serve but AdMob flags the app and some buyers skip it.

## 1. Find your publisher ID

AdMob › **Settings** (gear) › **Account information** › **Publisher ID**. It looks like
`pub-1234567890123456`. (It's also the part before the `~` in your AdMob **App ID**:
`ca-app-pub-1234567890123456~...`.)

## 2. The file

Create a plain text file named exactly `app-ads.txt` with this one line, your ID in place of
the placeholder:

```
google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
```

`f08c47fec0942fa0` is Google's own certification ID: it's the same for everyone; don't change it.

## 3. Put it on your website

It must be at the **root** of the domain in your App Store listing's **Marketing URL** (or
Support URL if there's no marketing URL), over HTTPS, as plain text:

```
https://tracklinemaps.com/app-ads.txt
```

- Not in a folder (`/files/app-ads.txt` won't be found).
- If the listing uses `www.tracklinemaps.com`, the file must answer there too (or redirect).
- Check it: open the URL in a browser; you should see exactly the one line.

## 4. Tell AdMob

AdMob › **Apps** › TrackLine › **App settings** › **app-ads.txt** › *Check for updates*. It can
take up to 24 hours to show "Verified".

## Before ads go live (checklist)

- [ ] AdMob app created for iOS (and Android); **App IDs** added to the EAS production
      environment as `ADMOB_IOS_APP_ID` / `ADMOB_ANDROID_APP_ID`.
- [ ] Ad units created and added: `ADMOB_IOS_BANNER_UNIT_ID`, `ADMOB_IOS_INTERSTITIAL_UNIT_ID`,
      `ADMOB_IOS_APP_OPEN_UNIT_ID` (and the `ADMOB_ANDROID_*` ones).
- [ ] AdMob › Privacy & messaging: a **GDPR** message (EU/UK consent form) and an **IDFA
      explainer** published. The app shows Google's consent form only where it's required, then
      Apple's tracking prompt.
- [ ] `app-ads.txt` live and verified (above).
- [ ] App Privacy answers updated for advertising (see app-privacy.md, "Ads").

Until the IDs are in the production environment, the store build shows **no ads at all** (never
Google's "Test mode" ads): `src/ads/adsMode.ts`.
