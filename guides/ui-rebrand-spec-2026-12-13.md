# CiviTech Global — Rebrand Spec: "Luminous" (Blue / Biscay / White)

Status: **Approved — implementation spec**
Date: 2026-12-13
Supersedes the *Bagh* color identity (firouzeh/lapis/saffron/anar ramps). Structure,
motion and RTL engineering from `ui-ux-redesign-strategy.md` (Phenomenon) stays.
Aura reference: `E:\RTJG-archive\Sample UI Design images\*.webp` (ChronoTask-style:
airy white, floating rounded cards, soft shadows, halftone textures, pill labels,
bold two-tone headlines, vivid blue CTAs).

> **Prime directive: text visibility.** WCAG 2.2 AA minimum everywhere; body text
> targets AAA (≥7:1). No exceptions for aesthetics.

## 1. Locked palette

### 1.1 Light theme — usage ratio 55 / 25 / 15 / 5

| Share | Role | Value |
|---|---|---|
| 55% | Surfaces (page, cards, panels) | `#FFFFFF` + cool near-white tints |
| 25% | Brand: CTAs, links, focus, headline accents, deep bands | **Luminous Blue `#203C7F`** (WGSN×Coloro 2027, PANTONE 19-3952 TCX) + brighter `#2447C9` for hover/gradients |
| 15% | Secondary: success, decorative tints, positive accents | **Biscay Green `#55C6A9`** |
| 5% | Text | Near-black `#0A0A0A` |

### 1.2 Dark theme — black + 5 named values

| Value | Name | Role |
|---|---|---|
| `#000000` | Black | page base |
| `#2C3E50` | Midnight | base card / panel surface |
| `#34495E` | Wet Asphalt | raised card / hover surface |
| `#1ABC9C` | Turquoise | primary accent — CTA fills (**black text on it**), badges |
| `#16A085` | Green Sea | pressed/secondary fills |
| `#ECF0F1` | Clouds | primary text |

Semantic status colors (error red, warning amber) are **palette exceptions**: they
stay semantic (re-tuned for contrast in each theme) because the brand palette has
no red/amber. Success uses the Biscay/Turquoise family.

## 2. Ramp strategy

Keep all existing token **names** (`--color-surface-*`, `--color-brand-green-*`,
`--color-brand-lapis-*`, `--color-app-*`, `status-*`, `cta`, `band`…) so the
~1,400 usages keep compiling. Replace values only.

- `--color-surface-50…950` + `--color-ground` → **cool neutral** (hue ≈ 260, near-zero chroma). Light: 50 = `#FFFFFF`, ground ≈ `#F7F9FB`, 950 = `#0A0A0A`.
- `--color-brand-lapis-*` → **Luminous Blue ramp**, anchor `600 = #203C7F`; 500 ≈ `#334F92`; brights `#2447C9` (hover/gradient token).
- `--color-brand-green-*` → **Biscay ramp**, anchor `500 = #55C6A9` (ladder: 50 `#EFFAF7` … 950 `#0F2E28`).
- `--color-brand-amber-*`, `--color-brand-red-*` → keep semantic hues, verify contrast.
- Dark block: ground `#000000`; surfaces invert onto `#2C3E50` (base) / `#34495E` (raised); text `#ECF0F1`; accent fills `#1ABC9C` w/ black fg; pressed `#16A085`.

## 3. Hard contrast rules (test-enforced)

| Pair | Requirement |
|---|---|
| Text on white / on `#F7F9FB` | `#0A0A0A` ≈ 20:1, secondary ≈ 7.4:1, muted ≥ 4.5:1 (target `#5F6C7A` ≈ 5.4:1) |
| White on `#203C7F` / `#2447C9` | 10.4:1 / 7.4:1 → **white CTA text ✅** |
| `#203C7F` text on white | 10.4:1 ✅ AAA |
| Black on `#55C6A9` | 10.0:1 ✅ — **white on `#55C6A9` = 2.1:1 ❌ never** (black text only, up to `600`; white text only on `≥800` teal) |
| Dark: `#ECF0F1` on black / `#2C3E50` / `#34495E` | 18.3 / 9.6 / 8.1 ✅ AAA |
| Dark links (accent-text) | tinted turquoise ≈ `#2ECFB0`: ≥4.5:1 on black **and** both slate surfaces (bare `#1ABC9C` fails on `#34495E`) |
| Dark CTA | fill `#1ABC9C` + **black** label (8.7:1 ✅). White on turquoise ❌ (2.4:1) |
| Interactive boundaries (inputs, focus, icons) | ≥3:1 vs adjacent surface in **both** themes (derived slate/neutrals may be needed for `border-strong`; `#404040`-level grays are decorative only) |
| `#16A085` as text | only on black (6.4:1); never on slate cards |

## 4. M1 blast radius (outside `@theme`/`.dark`)

1. `src/index.css` — component materials: `.gradient-text`, `.neon-line` data-URI (`%23057b6e`/`%239b6403`), `.glow-*`, `.bagh-*` skins, `.aurora-band`, `GlowCard`-style glows, `.app-*` materials, shadows (keep x=0), print palette (verify neutrals OK).
2. `index.html:8-9` — `theme-color` stale `#f4f0e7` / `#12121f` → `#FFFFFF` / `#000000`.
3. Inline `oklch()` in TSX: `GlowCard.tsx`, `CommandPalette.tsx:250`, `Modal.tsx:101`, `StatCard.tsx:80`, `HeroMotif` (dead), `BaghNoorCanvas` (dead — exclude).
4. Stock classes: `text-white`/`bg-white` (keep where genuinely on dark bands), `text-red-600`/`text-amber-600`/`bg-red-500` in Billing pages → tokens.
5. Scrims `#0c111d` (`AppShell.tsx:133`, `HelpPanel.tsx:90`) → `#0A0A0A`-family.
6. `AuthCard.tsx:22` emerald/amber rgba → new tokens.
7. `ShopMap.tsx:257` `#0e8b7d` → teal token. `favicon.svg` `#057b6e` → `#203C7F`/`#55C6A9` family (brand asset — allowed, it is a color swap only).
8. Per-tile inline accents `HomePage.tsx:179-182` (`--color-brand-green-400/lapis-400/…`) — re-check reads well with new ramps.
9. Dead code (`BaghNoorCanvas`, `webgl.ts`, `HeroMotif`) — do **not** spend effort; optionally delete in a separate commit.

## 5. Aura elements (M2 preview — public site structural pass)

Halftone-dot texture on hero grounds, floating slightly-rotated cards with soft
diffuse shadows, pill section labels (hairline border), two-tone bold headlines
(black + gray line), elevated blue highlight cards (pricing), scattered 3D/clay
icon tiles, minimal capsule nav. RTL: all of it mirrors (logical properties,
`rtl:` flips, direction-aware gradients — existing discipline).

## 6. Acceptance gates (every milestone)

- `npm run lint:web` · `npx tsc -b --noEmit` · `npm run test:web` · `npm run build:web`
- New automated contrast check over token pairs (light + dark).
- `scripts/design-shots.mjs` light/dark screenshots reviewed for text visibility.
- i18n parity test green (if copy touched).
