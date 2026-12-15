# Simplify the system, then redesign the mobile app — 2026-12-15

Branch `feat/simplify-and-mobile-redesign`, cut from `main` at `409f0a8`
(the live release).

The method is the five-step order — question every requirement, delete,
simplify, accelerate, automate — applied in that order, because each step
is wasted on anything a later look would have deleted: optimising a part
that should not exist is the most common mistake, and automating a process
before it is right only makes it wrong faster.

Every requirement below has an owner: the person who can be asked why it
exists. Where the answer was "nobody remembers", the requirement is a
candidate for deletion.

---

## 1. What was measured (baseline, before any change)

| Area | Measured |
|---|---|
| Mobile app | 151 Dart files, ~63,600 lines, 22 features, 28 test files |
| Mobile health on `main` | **Broken.** `flutter analyze`: 3 errors; 2 test files failed to compile |
| Mobile analyze / test | 93 s / 24 s (with the two broken files not running) |
| Mobile layout audit | 40 theme × size cases × ~160 screens; the four palettes made 16 of the 40 |
| Web: files nothing imports | 5 files, ~1,020 lines |
| Web: unused dependency | `@gsap/react` |
| Feature flags | 5; **4 are `true` in every environment** (prod, dev, CI) |
| Server route tests | 2–6 time out at 5 s under full parallel load, pass alone |
| Deploy | 11 manual steps across WSL → SSH → Ansible; CI cannot publish images |
| GitHub token | Expired 2026-11-30; `gh` returns 401 |

### Why mobile was broken

`10f4940` removed three web strings when creating a company page stopped
needing identity verification. The mobile strings are generated from the web
dictionaries, the regenerated file dropped them, and the mobile app still
read them — and still asked for verification before a company page, which
the server no longer requires. **Fixed first on this branch**: the company
page has no gate, the setup checklist no longer lists identity (it is asked
only in Sell), and the strings are regenerated.

What made it possible: CI *does* analyze the mobile app on every push and
went red on `10f4940` — but the change reached `main` by a direct push,
nothing on `main` requires a green run, and the expired GitHub token meant
nobody here could see the result. The missing piece is a gate, not another
check. See §5.

---

## 2. Question the requirements

| Requirement | Owner | Verdict |
|---|---|---|
| Mobile offers four colour palettes (Pistachio, Firouzeh, Lapis, Glass with a drifting aurora) | design, 2026-10 | **Delete.** One brand, one palette, matching the web: Luminous by day, Night after dark. Four palettes quadruple every contrast check and every screenshot, and split the brand. |
| The Glass style blurs every surface over an animated aurora | design | **Delete.** Real-time blur on every card is the single most expensive thing a low-end Android phone can be asked to draw, and the Iranian market is mostly low-end Android. |
| Jobs v2, projects v2, books v2 and TradeMaster are behind flags | product, 2026-09/10 | **Delete the flags.** All four have been on in production for weeks; the "off" path is code nobody runs and every change still has to keep working. Retire them with the old paths (one change per flag). `tradeMasterOrders` stays: it is genuinely off. |
| Verification before a company page (mobile) | — | **Deleted** (was already gone on server and web). |
| Every deploy built on the production server | ops, 2026-10 (npm unreachable then) | **Question.** It shares the box with the live site and takes 20–40 min. CI already builds and scans the images; it only cannot publish them (a one-time GHCR permission). Fix that and the server only pulls. |

---

## 3. Delete

Done on this branch (each verified by type-check, lint and tests):

- Web files nothing imports: `BaghNoorCanvas.tsx` (the 3D hero the world
  hero replaced), `HeroMotif.tsx`, `MarketplaceShowcase.tsx`,
  `NumberTicker.tsx`, the `ui/index.ts` barrel.
- The `@gsap/react` dependency.
- Mobile: the three extra palettes, the Glass style and its aurora.

Next, one change each, in this order (smallest blast radius first):
`booksV2` → `projectsV2` → `jobsV2` → `tradeMaster`.

---

## 4. Simplify — the mobile redesign

### What the samples share, and the web already does

The four samples (`E:\RTJG-archive\Sample UI Design images`) and the web's
new system agree on one language:

| Sample element | Mobile component |
|---|---|
| Large greeting, avatar, bell | `HomeHeader` |
| One navy card for *the next thing* (appointment, balance) | `HeroCard` — the next thing waiting on you: an agreed job, an unread message, a project to finish |
| Pale-blue stats strip with dividers | `StatStrip` |
| Round quick-access icons | `QuickActions` — the four tasks people come back for |
| Navy header, white sheet rising over it on rounded corners | `NightHeader` + `Sheet` for list and search screens |
| Image cards with a round arrow button | `ImageCard` |
| Sticky navy action bar ("Book · from $150") | `ActionBar` |
| Step bar (Service · Date · Details · Payment) | `StepBar` for multi-step forms |
| Floating pill tab bar; the active tab grows into a navy pill with its label | `AppShell` tab bar |

### Palette

Taken from the web tokens so both read as one brand:

| Role | Luminous (light) | Night (dark) |
|---|---|---|
| Ground | `#F3F6FB` | `#0B0F19` |
| Surface | `#FFFFFF` | `#121826` |
| Ink / ink 2 | `#0E1526` / `#4B5568` | `#EDF1F7` / `#B6BFD0` |
| Primary (navy) | `#101E3E` | `#8BA6FF` |
| Night panel (header, hero card) | `#101E3E` | `#182033` |
| Ice (figures strip) | `#DDE7F8` | `#1B2546` |
| Accent (luminous blue) | `#2447C9` | `#A6BBFF` |
| Tints | ice blue, teal, saffron, rose, green | the same, deepened |

Contrast is checked in code (`palette_test.dart`): text 4.5:1, controls 3:1.

---

## 5. Accelerate and automate

Accelerate (cycle time = commit to live):

1. **Publish images from CI** (needs one GitHub setting: Packages →
   civitechglobal-api / -web → Manage Actions access → add `our-website`
   with Write). The deploy becomes a pull, seconds instead of 20–40 minutes
   of building beside the live site.
2. **Route tests under load**: the 5 s timeout fails a different set each
   run. Give route tests their own timeout; a flaky suite trains people to
   re-run instead of read.
3. **Renew the GitHub token** as a fine-grained, repo-only token; without it
   `gh` (PRs, CI runs, secrets) is unusable from this workstation.

Automate (only now, on the simplified process):

1. **Gate `main` on green CI** (GitHub → Settings → Branches → protect
   `main`: require the `Server`, `Web` and `Mobile` checks, no direct
   pushes). The checks already exist and already caught this break; they
   just could not stop it. Every change then arrives as a pull request.
2. **Stale-flag check**: a flag `true` in every environment for 30 days
   fails CI with "retire me". Flags then die on schedule, not by archaeology.
3. **One-click deploy** from GitHub Actions once (1) above is done; the job
   exists and is `workflow_dispatch` only.

---

## 6. Where we try to beat the leaders

- **Delete-first releases**: every release note lists what was removed, not
  only what was added; the count of lines deleted is a tracked number.
- **One design source**: web tokens generate mobile tokens the way web
  strings already generate mobile strings — a colour changed once changes
  both apps, and drift becomes a CI failure.
- **Low-end first**: no real-time blur, no ambient animation; the app is
  measured on a 2 GB Android phone, which most of our users carry.

## Sources

- Musk's five steps: https://cleantechnica.com/2021/08/16/elon-musk-reveals-his-5-step-engineering-protocol/ ; https://fs.blog/elon-musk-the-algorithm/
- Flag retirement: https://launchdarkly.com/docs/guides/flags/technical-debt ; https://statsig.com/perspectives/feature-flag-retirement ; https://mixpanel.com/blog/feature-flag-cleanup/
- Delivery metrics: https://rdel.substack.com/p/rdel-115-what-are-the-2025-benchmarks ; https://redmonk.com/rstephens/?p=943
- Flutter theming: https://docs.flutter.dev/ui/design/material ; https://www.freecodecamp.org/news/theming-and-customization-in-flutter-a-handbook-for-developers/
- Tab bars and app UX: https://uxplanet.org/bottom-tab-bar-navigation-design-best-practices-48d46a3b0c36 ; https://baymard.com/research-articles/mobile-app-ux-trends
