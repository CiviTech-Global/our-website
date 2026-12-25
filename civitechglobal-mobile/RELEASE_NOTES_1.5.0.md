# CiviTech Global 1.5.0 (build 2050)

## New

- **Ask for software in one sentence:** the request is now a sentence, a name and a phone number on one screen. Everything else is optional and folded away. A member's own name and number are filled in.
- **Eight ways to grow a business:** eight systems on Home and Services, each with what the client gains. Tapping one starts the request for it.
- **How much time could be freed for growth:** a calculator on Services, from the reader's own three figures. The result travels into the request.
- **Notifications without a third party:** the phone asks our own server about every 15 minutes, and shows what is new while the app is closed. Android asks for permission once, after sign-in.
- **Payments:** a failed payment says so and can be tried again, and a paid bill has a receipt.

## Fixed

- The status bar stays readable when Home is scrolled.
- Payment pages opened from a link have a way back to Home.

## Needs the server

The short request and the notifications need the server release that ships with this version: the older server refuses a request without an email and has no check to answer.

## Quality

- `flutter analyze --fatal-infos`: clean.
- `flutter test`: all passing, including the layout audit.
- Universal APK, versionCode 2050, signed with the existing upload key.
