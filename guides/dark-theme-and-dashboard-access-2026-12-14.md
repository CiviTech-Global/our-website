# Dark theme "Night" and dashboard access: research and plan

Date: 2026-12-14. Branch: `feat/world-hero`.

## 1. Dark theme

### What the research says

- **Not pure black.** Material's dark theme uses a dark grey base (#121212)
  rather than #000. Pure black under white text causes halation (text that
  smears) and makes every raised surface jump. A near-black with a cast of
  the brand hue is the current norm (Linear, Vercel, GitHub dimmed, Raycast).
- **Elevation by lightness, not shadow.** Each step up gets a little lighter
  (roughly a 5–12 % white overlay). Shadows stay, but they carry less.
- **Few, desaturated accents.** Brand colours that work on white glow or
  vibrate on dark; the accent is lifted and desaturated.
- **Check contrast on the real surface**, not on black: raised surfaces change
  the maths.
- **Semantic tokens**, so one palette serves the whole product, and a toggle
  that respects the user's choice. Light stays the default.

### What we have now

Black canvas (#000), Flat-UI slate panels (#2C3E50 / #34495E) and a saturated
turquoise accent (#1ABC9C, black lettering). Three problems: the black canvas
(halation, a big jump to the first panel), slate panels that are a different
family from the light theme's cool greys and from the night hero, and a
turquoise that is a second brand colour the light theme never uses.

### The "Night" palette

Built from the hero's night: a blue-cast near-black ground and surfaces that
step up in lightness. One accent hue, the brand blue, lifted for dark.

| Role | Token | Value | Contrast (min across ground…surface-200) |
|---|---|---|---|
| Ground | `ground` | `#0B0F19` | — |
| Card | `surface-50` | `#121826` | — |
| Raised / hover | `surface-100` | `#182033` | — |
| Pressed / wells | `surface-200` | `#1F2940` | — |
| Hairline border | `surface-300` | `#2A3550` | decorative |
| Strong border | `surface-500` | `#6B7893` | ≥ 3.27 : 1 |
| Muted text | `surface-700` | `#9AA5BB` | ≥ 5.85 : 1 |
| Secondary text | `surface-800` | `#C3CBDB` | ≥ 8.89 : 1 |
| Primary text | `surface-950` | `#EDF1F7` | ≥ 12.78 : 1 (not pure white) |
| Accent text / fill | `accent-text`, `cta-bg` | `#8BA6FF` | ≥ 6.21 : 1; dark lettering on it 8.2 : 1 |
| Success | green | `#5FD0B2` | ≥ 7.69 : 1 |
| Warning | amber | `#F2B45A` | ≥ 7.90 : 1 |

The accent is the same hue as the light theme's lapis, so the two themes read
as one brand. CTA fills use the light accent with ground-coloured lettering,
the pattern the dark theme already used for turquoise.

## 2. Dashboard: access, navigation, verification

### The rule

Verification is asked **only when somebody puts something up for sale**:
opening a shop or listing a product, a service package, a book offer, bidding
on paid work, or selling consulting. Everything else (browsing, buying,
hiring, posting a project, posting a job vacancy, applying, messaging,
switching between panels) is free and never nags.

Changes from today:
- **Job vacancies** no longer need verification: hiring is not selling.
- **Staff** (admin, super admin) are not asked: their accounts are already
  known to the company.
- Selling screens stay **open to look at**. The verification ask appears at
  the moment of the selling action, as a card that says what it unlocks and
  which method suits this person, not as a locked page.

### Navigation by intent

Today's modules (Work, Market) mix buying and selling in the same sections.
The new structure answers "what am I here to do?":

- **Home**: overview, messages, notifications.
- **Buy and hire**: orders, book purchases, my projects (as a client), awards,
  job posts and company page. Never gated.
- **Find work**: applications, saved jobs, alerts, invites, saved projects.
  Never gated.
- **Sell**: shops, products, services and their orders, book offers, bids and
  proposals, consulting profile. Each shows the seller-verification status
  once, at the top of the section, rather than on every screen.
- **Account**: profile, verification, billing, requests.

Admins get a visible switch in the header between the admin panel, their own
account and the public site, instead of one link buried in the user menu.

### Verification that suggests the easiest method

Research (Stripe on global seller onboarding, Persona on fallback ID types,
Didit on per-country methods) agrees on three points: documents depend on the
country, a failed or impossible step needs a clear alternative, and offering
fallback document types cuts drop-off.

Today the form takes exactly one route: an Iranian national card photo, an
Iranian national code and an Iranian mobile. Many sellers cannot take that
route: people waiting for their smart card (they hold the receipt), people
whose card is lost, foreign residents (Amayesh and FIDA card holders) and
people abroad.

The new step asks two quick questions (where you live and what you have at
hand) and recommends the easiest acceptable document, with alternatives:

| Situation | Recommended | Also accepted |
|---|---|---|
| Iranian, has the smart national card | National card (front and back) | Passport, smart driving licence |
| Iranian, waiting for the card | Birth certificate + card receipt | Passport, smart driving licence |
| Iranian, card lost | Smart driving licence | Passport, birth certificate |
| Foreign national living in Iran | Residence card (Amayesh / FIDA) | Passport |
| Living outside Iran | Passport | National ID or driving licence of the country |
| Company | Registration notice + operator ID | Authority letter if not a director |

Photos can be taken straight from the phone camera.

### Phases

1. **Now (this branch):** Night palette; navigation by intent; panel switch
   for staff; server gate (vacancies free, staff exempt); new document kinds
   with the recommendation step.
2. **Next:** accept non-Iranian identities on the server (national code and
   Iranian mobile optional when the document is a passport or residence card;
   a document number field instead), which needs a schema change; a
   "continue on your phone" link for photo capture; admin review queue showing
   the method chosen.
3. **Later:** an automatic check against an authoritative source where one is
   available (for example mobile-number ownership), so most Iranian sellers
   need no upload at all.

## Sources

- Material Design, Dark theme: https://m2.material.io/design/color/dark-theme
- Apple HIG, Dark Mode: https://developer.apple.com/design/human-interface-guidelines/dark-mode
- LogRocket, Dark mode UI best practices: https://blog.logrocket.com/ux-design/dark-mode-ui-design-best-practices-and-examples/
- Toptal, Dark UI design: https://www.toptal.com/designers/ui/dark-ui-design
- Zeplin, Dark mode colour palette: https://blog.zeplin.io/dark-mode-color-palette
- Stripe, Global KYC and seller onboarding across countries: https://stripe.com/resources/more/global-kyc-and-how-platforms-manage-seller-onboarding-across-countries
- AWS Marketplace, KYC process: https://docs.aws.amazon.com/marketplace/latest/userguide/complete-kyc-process.html
- Persona, Accepted fallback ID types: https://help.withpersona.com/articles/uEtxXj2xtktMliHXUwySKs/
- Didit changelog, September 2026: https://docs.didit.me/changelog/september-2026
