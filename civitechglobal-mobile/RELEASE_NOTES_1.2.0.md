# CiviTech Global 1.2.0 (build 2004)

## What's new

- **In-app payments**: buy or renew plans from the app, and pay public invoices by code. The app opens the secure Zibal page and returns into the app to confirm the result.
- **Payment history**: transactions are available from the Me area.
- **App Links** for `/pay`, `/dashboard/billing/return` and `/dashboard/transactions`, so payment links open in the app instead of a browser.
- Six languages, including new payment strings.

## Quality

- `flutter analyze --fatal-infos`: clean.
- `flutter test`: 7,386 tests passing, including the layout audit.
- Signed with the existing upload key; certificate fingerprint matches the website's App Links file.
- Version code 2041: one higher than the published 1.0.0 universal APK (2040). A single universal APK is uploaded, so Cafe Bazaar's ARM64 > ARM32 > ALL rule does not apply.
- Verified on a physical Galaxy S21 FE (Android 16): app launches, `/pricing` opens via App Link, and the Pay action is visible on paid tiers.

## Note

Payment currently runs against the gateway's test merchant until the live Zibal merchant id is configured on the server. No real money moves in test mode.
