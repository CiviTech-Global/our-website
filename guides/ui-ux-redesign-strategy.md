# CiviTech Global — UI/UX Re-Design Strategy ("Bagh 2.0 → Phenomenon")

Status: **Phase 2 — decisions locked, pending final approval**
Branch: `feat/phenomenon-ui-ux-redesign`
Date: 2026-12-01

This document is the Phase 0/1 output and Phase 2 proposal for the full UI/UX
re-design of the CiviTech Global platform. No implementation proceeds until the
approval gate is cleared.

## Locked decisions

- **D1 — Dashboard scope:** **Full dashboard redesign** — new layout/navigation
  language for the 36 dashboard pages, built on Noor materials. (Admin panel:
  token refresh only.)
- **D2 — Hero 3D:** **Real GLB logo centerpiece** — `public/models/rayan_logo_3d.glb`
  (2.2MB) optimized to ≤400KB (meshopt + KTX2 via `gltf-transform`), wired via
  GLTFLoader into `BaghNoorCanvas`; pool/wave/orbitals + SVG fallback stay.
- **D3 — Display font:** **Add Estedad** (OFL, variable) as display cut for
  hero/page headlines, subset; Vazirmatn remains body/UI.
- **D4 — framer-motion:** **Migrate to the `motion` package** (v12+, ex
  framer-motion) and update the 2 call sites (NavPill, InsurancePage).

---

## Phase 0 — Codebase understanding (summary)

### What the platform is

Persian-first civic technology platform (brand: RTJG / CiviTech Global):

- **Public site** — marketing + conversion surface: home, services, freelance
  marketplace (projects, talent, services v2), jobs board v2, bookshop v2,
  insurance lead-gen hub, experts/consult, blog, help centre, pricing, auth.
  ~60 public pages. Primary business surface.
- **User dashboard** — 36 pages: requests, billing, marketplace seller tools,
  freelance client/freelancer tools, jobs, messaging, notifications.
- **Admin panel** — 45 pages: moderation queues, users/roles, billing, CMS
  (showcase, social rail), analytics/scorecard, audit.
- Backend: Express API + Fastify/grammY Telegram bot + Prisma/PostgreSQL.
  Flutter mobile companion shares the i18n dictionaries.

### Frontend architecture (as-is)

- React 19.3 + Vite 8 + TypeScript + **Tailwind v4**, react-router v8,
  TanStack Query v5, hand-rolled fetch API client.
- Locale-from-URL routing (`BrowserRouter basename`), lazy per-locale
  dictionary chunks, fa (schema-complete) + en + tr/de/fr/es fallbacks.
- Full RTL discipline: logical Tailwind properties, `rtl:` variants,
  `[dir]`-scoped CSS, RTL marquee keyframes, ZWNJ-safe word splitting.
- Content: blog/help/legal markdown compiled at build time; marketing copy in
  6 large i18n dictionaries (parity-tested — copy changes ripple).

### Design system (as-is) — "Bagh" (باغ, Persian garden)

- OKLCH token ramps, WCAG 2.2 AA-checked: **firouzeh** (turquoise, primary),
  **lajvard** (lapis, links/band), **saffron** (accent), **anar**
  (pomegranate, danger), **khesht** (warm plaster neutrals).
- Vazirmatn variable font (single 111KB woff2), weight-based hierarchy.
- 8px module, radii/duration/easing tokens, full dark theme ("night garden"),
  two-intensity motion system (`expressive` public / `productive` dashboards).
- Dashboard "app material" kit (`.app-*`) — deliberately separate surface.

### Redesign progress already on this branch (4 commits)

1. **Bagh 2.0 foundation** — sanctioned GSAP entry (`lib/motion/gsap.ts`),
   Lenis `SmoothScroll` (GSAP-ticker driven, reduced-motion/dashboard/pause
   aware), Noor material CSS, `BaghNoorCanvas` (procedural 3D hero: lapis
   crystal pool + GLSL wave plane + orbital nodes, full lifecycle hygiene).
2. **Home choreography** — ScrollTrigger scrubs (ProcessTimeline,
   PainPointReveal), SpotlightCard bento, conversion-blueprint page spine.
3. **Navbar 2.0 + ⌘K command palette + footer aurora** — liquid-glass capsule
   nav, framer-motion NavPill, motion-pause control.
4. **Phase 5** — `PageHeroStage` (universal page head), `ClipPathTabs`,
   per-vertical `--spotlight-color` accents.

**In flight (uncommitted):** hero scene mount-behavior fix, timeline RTL class
cleanup, and the new `public/models/rayan_logo_3d.glb`.

### Strengths / weaknesses

- Strengths: token discipline, RTL correctness, perf engineering (route-level
  code splitting, dictionary chunks, prerender-safe LCP), a11y testing (axe),
  graceful degradation everywhere.
- Opportunities: expressive layer only covers home + page heads; most public
  pages still "calm"; hero 3D not yet the real brand mark; framer-motion
  barely used; dashboards untouched by the new language.

---

## Phase 0b — Agent roster (review board)

263 personas / 19 divisions loaded. Review board per milestone:

| Gate | Personas |
|---|---|
| Visual & brand | UI Designer, Brand Strategist, Whimsy Injector, Storyteller |
| Persian/RTL | Persian-First UX Linguist, Accessibility & RTL Specialist (**hard gates — no UI ships without their sign-off**) |
| Conversion | Growth Optimizer (hypothesis + metric before any A/B claim), CRO persona (fold-by-fold reports) |
| Motion/3D | XR Interface Architect (3D comfort, depth cues, non-3D fallbacks), Frontend Engineer |
| QA | Testing division: Accessibility Auditor, Evidence Collector, Reality Checker (screenshot-evidenced, defaults to NEEDS WORK) |

Conventions adopted: bootstrap via `context.json`; written handoff artifacts
per milestone (what changed, why, files, lint/tsc/vitest evidence); escalation
peer → Technical Lead → Orchestrator.

---

## Phase 1 — Research digest (condensed)

### Motion & 3D stack (verified)

- **GSAP 3.x + ScrollTrigger** — fully free since Apr 2025; already integrated
  correctly (single import point, dynamic import). Keep.
- **Lenis 1.3** — wired via GSAP ticker (`autoRaf:false`, `lagSmoothing(0)`),
  documented best practice. Keep.
- **`motion` (v12+, ex framer-motion)** — migration target per D4.
- **three.js 0.185 raw** (no R3F) — smaller for a single scene; R3F v9 only if
  we grow to multiple scenes.
- **GLTF pipeline:** GLTFLoader + meshopt/Draco + KTX2 via `gltf-transform`
  CLI; target ≤400KB for the logo.
- **Shaders:** single-quad fragment shaders for ambient backgrounds.
- **Spline:** rejected — runtime dependency, weak RTL/perf control vs existing
  three setup.

### Component sources

- **shadcn/ui** (Tailwind v4 native) + **21st.dev / Kexsio / codeandchill /
  modulify / getlayers / landing.com / uberdesigner / websiteprompts /
  freewebsitetemplates** — pattern reference only; anything adopted is
  rewritten onto our tokens, logical properties, RTL.
- **emilkowalski/skills** — design-taste guidance (already reflected in
  ClipPathTabs).
- **UI/UX Pro Max skill** — `E:\` path doesn't exist on this machine; the
  identical installed copy was used (`~/.jcode/skills/ui-ux-pro-max` + the
  `ui-ux-pro-max-cli` npm package). Adopt: priority-tiered review rubric,
  pre-delivery checklist, motion.csv GSAP recipes (stagger 30–50ms ≤8 items,
  scrub 0.5–1.5, max 1–2 pins/page, exit ≈60–70% of enter), MASTER.md +
  per-page design-system persistence. It has **zero RTL guidance** — our RTL
  expertise fills that gap.

### 2025–2026 trends to apply

Bento (have), scrubbed scroll storytelling (partial), 3D hero with real brand
mark (in flight per D2), aurora gradients (have), kinetic typography (have),
liquid glass (have), spotlight borders (have), ⌘K palette (have).
**Gaps:** horizontal scroll showcases, pinned chapter sequences, shader-grade
ambient backgrounds, page-transition choreography, Persian display type
moments (per D3).

### RTL/Persian guardrails (authoritative)

- Logical properties everywhere; GSAP x-offsets direction-aware; scroll
  progress rails start-aligned.
- Word-split (never char-split) Persian reveals — ZWNJ-safe.
- Canvas/WebGL direction-neutral; DOM overlays mirror.
- Vazirmatn body + Estedad display (D3), both subset woff2.

### Performance & a11y budgets (committed)

- Initial JS ≤ ~200KB gz before 3D chunk; three.js route-split + lazy.
- LCP < 2.5s mid-tier mobile; hero LCP remains prerender-safe SVG.
- GLB ≤400KB; DPR ≤2; pause offscreen/hidden; full dispose.
- `prefers-reduced-motion` → static everywhere; WCAG 2.2 AA; axe green.

---

## Phase 2 — Proposal

### 1. Design vision — "Phenomenon" (Noor/نور, deepened)

**One sentence:** the digital Persian garden, lit — a calm, confident civic
platform whose surfaces behave like water, tile, and light, with the real 3D
brand mark as its centerpiece.

- **Mood:** monumental calm + living light. A Persian institution with
  award-level craft. Restraint is the luxury.
- **Differentiators:** (a) real 3D rayan logo hero with shader-lit materials;
  (b) scroll storytelling tuned for RTL; (c) one Noor material language from
  marketing to dashboard; (d) Persian typography as display art.
- **Principles:** one performance per page · readable with all motion off ·
  every effect direction-aware · 60fps or it doesn't ship.

### 2. Design system — extend "Bagh 2.0"

- Tokens: keep OKLCH ramps; add `--noor-*` layer (glow, glass, spotlight
  alphas) + formal per-vertical accent registry.
- Typography: Vazirmatn body/UI + **Estedad display** for hero/page headlines.
- Motion choreography scale: micro (150–300ms), section (400–700ms scrubbed),
  page (max 1–2 pins). Exit = 60–70% of enter.
- Materials: `.liquid-glass`, `.spotlight-card`, `.holo-card`,
  `.bagh-noor-stage`, `.aurora-band` documented with usage rules.
- RTL: codify guardrails in `guides/rtl-motion-guidelines.md`.

### 3. Technology plan

| Layer | Choice | Notes |
|---|---|---|
| Smooth scroll | Lenis (have) | unchanged |
| Scroll animation | GSAP + ScrollTrigger (have) | refresh after font load |
| Micro-interaction | CSS first; `motion` pkg where layout-animated | D4 migration |
| 3D | three.js raw + GLTFLoader + gltf-transform pipeline | D2 |
| Shaders | hand-written GLSL | extend for logo materials |
| Components | own kit + shadcn/21st.dev pattern refs | tokens+RTL rewrite |
| QA | vitest + axe + design-shots + Pro Max checklist | every milestone |

### 4. Page-by-page redesign map

- **Wave A — conversion spine:** Home (GLB hero, pinned chapters, horizontal
  work showcase) · Services + ServiceCatalog · Pricing · StartProject ·
  About · Contact · Insurance hub.
- **Wave B — marketplace:** Jobs v2 + detail · Projects v2 + detail ·
  Bookshop v2 · Marketplace home/shops/products.
- **Wave C — trust & content:** Blog, Help, Team, Portfolio, Experts, JoinUs,
  auth (AuthCard), legal/track/pay.
- **Wave D — full dashboard redesign (D1):** new dashboard shell (navigation,
  layout grid, Noor materials), redesigned queues/cards/empty states across
  the 36 pages; productive motion only (no expressive scroll effects).
  Admin: token refresh only.

### 5. Implementation roadmap (phased commits on this branch)

- **M0 — Housekeeping:** commit in-flight fixes; gltf-transform optimize
  script; optimize GLB; migrate framer-motion → `motion`; Estedad subset
  pipeline + `@font-face`. Evidence: lint + tsc + vitest + build.
- **M1 — GLB hero:** GLTFLoader in `BaghNoorCanvas` (logo mesh replaces
  procedural crystal; pool/wave/orbitals + SVG fallback + guards stay).
  Review: XR Interface Architect.
- **M2 — Home phenomenon pass:** pinned chapter sequence, horizontal
  SelectedWork, Estedad display moments, page transitions.
  Review: Growth Optimizer + Reality Checker (design-shots).
- **M3 — Wave A pages.** Hard gate: Persian-First UX Linguist + RTL Specialist.
- **M4 — Wave B pages.**
- **M5 — Wave C pages + auth.**
- **M6 — Dashboard redesign (D1):** new shell + page-by-page rollout.
- **M7 — Final QA:** axe, parity tests, build+prerender, bundle budgets,
  Pro Max pre-delivery checklist, Reality Checker evidence pass.

Each milestone: lint + `tsc --noEmit` + vitest + build evidence in the commit
handoff, per roster conventions.
