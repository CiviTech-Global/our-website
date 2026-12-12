# CiviTech Global 1.2.1 (build 2042)

## What's fixed

- Job and project cards now show only the text in the reader's language. Server listings often store two names separated by `|` (Persian and English); on a Persian screen those mixed scripts made the cards look broken. Persian readers now see only the Persian title and company, while other languages see the Latin title.
- The same fix applies on the job detail screen.

## Quality

- `flutter analyze --fatal-infos`: clean.
- `flutter test`: passing, including the layout audit and new localized-label tests.
- Signed with the existing upload key; certificate fingerprint matches the website's App Links file.
- Universal APK, versionCode 2042 (one higher than 1.2.0's 2041), so the upload is incremental on Cafe Bazaar.
