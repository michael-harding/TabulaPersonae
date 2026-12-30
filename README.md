# TabulaPersonae

A D&D 5e/5.5e character sheet web app built with SolidJS and Firebase.

## Features

- **Character management** — create, edit, and switch between multiple characters, with recent ones in the sidebar menu
- **Full 5e sheet** — ability scores, combat stats, skills, spells, equipment/inventory (including magic items with rarity, attunement, modifiers, and granted spells), actions, features, and notes
- **Feature-driven grants** — class features, species traits, backgrounds, and feats can grant spellcasting ability and spell slots, prepared spell limits, spells cast with slots or free casts, hit dice/hit points, Ability Score Improvement levels, saving throw/skill/other proficiencies, creature type, size, movement speeds, senses, resistances/immunities, languages, carrying capacity, ability score bonuses, Max HP bonuses, and advantage/disadvantage, with level-tiered effects and tooltips naming each contributing feature
- **Action cards** — weapons, spells, features, and items as cards grouped by action type, with attack/save/damage/gain badges, feature attack bonuses and save DCs calculated from the spell attack bonus and save DC, an ability plus proficiency, or a custom value, spell slot casting and upcasting, free casts from features and items, tracking of concentration and other spells and features in effect, and a per-character card order with a collapsible "More" list
- **Advantage and disadvantage** — on attacks, initiative, saving throws, and skills, from features, items, spells and features in effect, or added by hand in combat, shown as badges with tooltips naming each source and canceling out per the 5e rules
- **Customizable tabs** — arrange sheet content into user-defined tabs, each with its own set of modules, reordered by drag and drop or keyboard-accessible move controls
- **Calculated stats with manual override** — initiative, proficiency bonus, armor class, movement speed, Max HP, passive perception/insight/investigation, spell save DC, and spell attack bonus are auto-derived from character data, each with a per-field toggle for a manual value
- **Level up** — raise a character's level with a preview of every calculated value that changes, the features gained, and the values to update by hand, with HP entry that follows the class's hit point mode
- **Short & long rest** — track HP, hit dice, spell slot recovery, Exhaustion levels, and equipment recharge (e.g. wands, charged items), feature free-cast recharge, ending spells and features the rest outlasts, and clearing advantage and disadvantage added in combat
- **Portraits and images** — link a round or square character portrait, shown in the sheet header, on home page cards, and beside the appearance notes, and a highlight image across the top of the Background & Notes card
- **Markdown notes** — character notes, description fields, and action/spell descriptions render as sanitized Markdown, and are written in a live-preview Markdown editor with a formatting toolbar and keyboard shortcuts
- **Campaigns** — shared campaign pages for a group of signed-in players, joined by invite link or QR code, with setting, links, NPC (marked Ally or Antagonist), location and group cards that list the sessions tagging them, characters linked to players' sheets, players without an account and members' contact details, an initiative tracker, session notes tagged with NPCs, locations and groups, a party inventory, a shared tab layout, recently opened campaigns in the sidebar menu, and an optional read-only public link (`/share/campaign/:id`) that leaves out the players, their contacts and the invite link; each player has an optional display name shown instead of their email, and their pronouns
- **Public character sharing** — generate a read-only `/share/:id` link and QR code that works without an account
- **Import / Export** — JSON round-trip and PDF character sheet import (D&D Beyond–style PDFs), a copyable AI chatbot prompt that turns photos of a handwritten or printed sheet into an importable JSON file, with reconciliation for conflicting or partial imports
- **Settings pages** — User Settings for a display name, pronouns and Discord name, the theme, character sheet tabs and account deletion, and a per-character Sheet Settings page for edition, colors, public sharing and export
- **Authentication** — Firebase Auth with email and password or Continue with Google, optional guest/skip mode, email verification before sharing characters or using campaigns, and self-service account deletion
- **Cloud sync** — Firestore-backed storage when signed in, localStorage fallback when offline or unauthenticated
- **Installable / offline-ready** — PWA with service worker caching
- **Dark mode and sheet colors** — Light, Dark, Warm Light, Warm Dark or System theme, plus a per-character sheet color and background color (presets or custom), with a light or dark background setting the sheet's theme while it's open
- **Accessibility** — WCAG 2.1 AA target, enforced with axe-core in component tests and axe-playwright in E2E tests, plus E2E audits of color contrast, touch target size, visible focus, and reflow at 320px
- **Automated testing** — Vitest unit/integration tests with enforced coverage thresholds, Playwright E2E tests against the Firebase Local Emulator Suite, visual regression tests (Chromium + Firefox), and Vitest benchmarks

## Tech Stack

| Layer | Library |
|---|---|
| UI framework | [SolidJS](https://solidjs.com) |
| Routing | @solidjs/router |
| Components | [Kobalte](https://kobalte.dev) |
| Styling | Tailwind CSS + tw-animate-css |
| Drag and drop | @thisbeyond/solid-dnd |
| Markdown | marked + DOMPurify, CodeMirror (editor) |
| QR codes | qrcode |
| Backend | Firebase (Auth + Firestore) |
| PDF parsing | pdfjs-dist + pdf-lib |
| PWA | vite-plugin-pwa |
| Unit/integration tests | Vitest + @solidjs/testing-library |
| E2E & visual tests | Playwright + axe-core |

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm
- Java (JDK 21) — only for the E2E tests and the campaign visual tests, which run against the Firebase Local Emulator Suite

### Install

```bash
pnpm install
```

### Configure Firebase

Copy the example env file and fill in your Firebase project credentials:

```bash
cp env.example .env.local
```

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

### Run

```bash
pnpm dev
```

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start dev server |
| `pnpm dev:e2e` | Start the dev server against the Firebase emulators (port 5174), as the E2E tests use it |
| `pnpm emulators` | Start the Firebase Auth and Firestore emulators under the `demo-tabulapersonae` project |
| `pnpm build` | Production build |
| `pnpm preview` | Preview production build |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript type check |
| `pnpm test` | Run unit/integration tests (Vitest) |
| `pnpm test:watch` | Unit tests in watch mode |
| `pnpm test:coverage` | Unit tests with coverage; fails below 80% overall or 90% for auth, storage, and core character logic |
| `pnpm test:bench` | Run Vitest benchmarks |
| `pnpm test:e2e` | Run Playwright E2E tests (functional + accessibility + performance); starts the emulators and the e2e dev server itself |
| `pnpm test:visual` | Run Playwright visual regression tests; starts the visual dev servers and, for the campaign specs, the emulators itself |
| `pnpm test:visual:update` | Update Playwright visual snapshots |
| `pnpm test:visual:chromium` | Visual tests, Chromium only |
| `pnpm test:visual:firefox` | Visual tests, Firefox only |
| `pnpm test:perf` | Run performance E2E tests only |

## License

[AGPL-3.0-or-later](LICENSE)
