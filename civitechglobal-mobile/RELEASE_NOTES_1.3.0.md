# CiviTech Global 1.3.0 (build 2044)

## A new look

- **Three themes, chosen in Settings → Look:** Luminous (navy and ice blue, like the website; the default), Copper (navy with copper for every action, warm graphite after dark) and Graphite (warm graphite and copper, dark first). The app opens light by default, like the website.
- **Home** opens on the company's own night city, with the headline and one "order a software project" key laid over it; then live figures, the main sections as tiles, featured listings and the company's pages.
- **Explore** has a navy header with the sections on white cards rising over it.
- **A new tab bar:** a floating capsule where every tab keeps its name, a soft pill that slides to the selected tab, and the "start" key as its own round button.
- **Request tracking** shows where an insurance request stands on a stage line: new, contacted, in progress, completed.
- Flat buttons throughout, in place of the raised ones.

## What's fixed

- Creating a company page no longer asks for identity verification (only selling does, as on the website), and the setup checklist no longer lists it.
- Forward arrows point the right way in Persian; they were turned twice.
- Screen readers say each tab and card's name once, not twice.
- Long words no longer split in the middle on narrow phones; the tab bar never overflows a 320 px screen.

## Removed

- The four garden palettes, the Glass style and its moving aurora, and the animated headlines: lighter for low-end phones.

## Quality

- `flutter analyze --fatal-infos`: clean.
- `flutter test`: all passing, including the layout audit and contrast checks for all six palettes.
- Tested on a Galaxy S21 FE (Android 16) in Persian, light and dark, all three themes.
- Universal APK, versionCode 2044 (one higher than 1.2.2's 2043), signed with the existing upload key.
