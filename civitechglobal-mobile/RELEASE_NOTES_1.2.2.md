# CiviTech Global 1.2.2 (build 2043)

## What's fixed

- **Persian text on the home screen is readable again.** Thirteen `home.*` strings in all six dictionaries had been stored as CP437 mojibake when they were restored after the web redesign. The mission and "what we do" cards on the home screen showed garbled characters instead of Persian. All six dictionaries have been repaired and the mobile assets regenerated.
- Job and project cards show only the segment matching the reader's language (Persian or Latin) when a server title is bilingual.

## Quality

- `flutter analyze --fatal-infos`: clean.
- `flutter test`: passing, including the layout audit, locale checks and localized-label tests.
- Web locale parity tests: passing.
- Universal APK, versionCode 2043 (one higher than 1.2.1's 2042), signed with the existing upload key.
