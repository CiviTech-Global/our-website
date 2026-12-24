# CiviTech Global 1.4.0 (build 2045)

## New

- **Pay with crypto:** on bills and plans, beside the usual key, for people who use the app in another language than Persian or who are outside Iran. The coin, address and exact amount open on the website's payment page, and the app shows the result when you come back.
- **Getting paid** (Me → Getting paid): a Sheba number and public wallet addresses for yourself, your companies, shops and expert profile. Saving takes your password.
- **Payment pages** show their deadline and documents, and take files from the customer.
- **Programs:** courses, internships and projects, with registration and payment, and your own registrations.
- **Two-factor sign-in** can be set up in the app when an administrator requires it.

## Needs the server

Crypto needs the website and server release that adds it. Until then the app simply shows no crypto key, and "Getting paid" reports an error.

## Quality

- `flutter analyze --fatal-infos`: clean.
- `flutter test`: all passing, including the layout audit.
- Universal APK, versionCode 2045 (one higher than 1.3.0's 2044), signed with the existing upload key.
