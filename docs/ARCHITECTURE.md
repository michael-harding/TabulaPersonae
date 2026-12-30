# TabulaPersonae Frontend Architecture

This document records the architectural decisions and rationale that underpin the rules in `CONSTITUTION.md`. Where the Constitution states what is required, this document explains why while keeping architectural details at a high level. In any conflict between the two, the Constitution rules.

---

## 1. Directory Structure

```
.
├── docs/
│   ├── CONSTITUTION.md          # Rules and requirements
│   └── ARCHITECTURE.md          # This document — decisions and rationale
├── src/
│   ├── network/                 # src/network — all network I/O, one module per service or data area
│   │   ├── firebase.ts          # Firebase app initialization
│   │   ├── firebase-auth.ts     # Firebase Auth operations
│   │   ├── firebase-storage.ts  # Firestore operations for characters and profiles
│   │   └── campaign-storage.ts  # Firestore operations for campaigns
│   ├── lib/                     # src/lib — auth, storage, contexts, types, and shared utilities
│   │   ├── auth-context.tsx     # Firebase Auth context and provider
│   │   ├── storage-manager.ts   # Local/cloud storage abstraction
│   │   ├── character-types.ts   # Shared TypeScript types (character data contract)
│   │   └── ...                  # Other utilities and helpers
│   ├── components/              # Shared, reusable UI components
│   │   └── ui/                  # Primitive UI components built on Kobalte
│   ├── hooks/                   # Shared SolidJS reactive primitives
│   ├── routes/                  # Route-level page components
│   ├── tests/                   # All tests; mirrors src/ module structure
│   │   ├── components/          # Component integration tests
│   │   │   └── ui/              # UI primitive tests
│   │   ├── lib/                 # Library/utility unit tests
│   │   ├── network/             # Network module unit tests
│   │   ├── routes/              # Route integration tests
│   │   ├── setup.tsx            # Vitest global setup; shared mocks
│   │   └── test-utils.tsx       # Shared test utilities
│   ├── App.tsx                  # Root component
│   └── index.tsx                # Entry point
└── public/                      # Static assets
```

The `src/network/` directory holds every module that performs network I/O, and nothing else does. Centralizing network calls in one directory gives a single location to audit transport concerns (credentials, error handling) and makes it straightforward to mock all external dependencies in tests. The `src/lib/` directory holds the storage abstractions, contexts, shared types and utilities built on top of it.

`src/components/ui/` houses Kobalte-based primitive components that are wrapped and styled before use in the app. This separation keeps the UI primitive layer independent from application logic and provides a consistent internal API over Kobalte's base components.

Tests are co-located under `src/tests/` and mirror the `src/` module structure so the test for any module is always predictable to find. The `src/tests/setup.tsx` file centralizes shared mocks so they are reused across integration tests rather than duplicated.

---

## 2. Component Model

Components are written as function components in TypeScript (`.tsx`). SolidJS compiles JSX to direct DOM operations; there is no runtime component class hierarchy or lifecycle method system. Each component file exports one primary component as its default export to make tree-shaking straightforward and imports unambiguous.

The `data-test` attribute on interactive and testable DOM nodes provides a stable selector for automated tests; its value is descriptive, unique within the page, and independent of CSS class names and DOM structure. `data-test` is stripped from production builds.

The `data-sem` attribute on the top-level DOM node of every component provides a human-readable, coarse-grained label for debugging and semantic labelling. Its value need not be unique across the document — multiple instances of the same component carry the same value. `data-sem` is stripped from production builds.

Business logic belongs in utilities or hooks, not in components. Components are responsible for rendering and event wiring; they delegate computation and data transformation to `src/lib/` or `hooks/`. This keeps components small, readable, and independently testable.

---

## 3. State Management

| Primitive                      | When to use                                              | Rationale                                                                                 |
| ------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `createSignal`                 | Local, per-component reactive state                      | Minimal overhead; scoped to the component that owns it                                    |
| `createStore`                  | Complex or nested reactive state within a single feature | Provides fine-grained updates on nested paths without replacing the whole object          |
| `createContext` + `useContext` | State shared across a feature subtree                    | Avoids prop drilling without introducing a global store                                   |
| `createResource`               | Async data fetching                                      | Binds async operations to the reactive graph; integrates with Suspense for loading states |

External state management libraries are not used because SolidJS's built-in primitives cover all required patterns. Adding a library would introduce a second reactivity model alongside SolidJS's own, creating the potential for subtle interaction bugs and increasing bundle size.

Shared reactive primitives in `hooks/` follow a `useX` naming convention (e.g., `useToast`, `useStorageManager`). This mirrors the broader SolidJS ecosystem convention and distinguishes composable hooks from raw SolidJS primitives such as `createSignal` and `createStore`.

Context definitions and their providers live in `src/lib/` alongside the abstractions they expose. `hooks/` contains composable reactive primitives — `useX` functions that return signals or derived values and can be called anywhere in the reactive graph.

---

## 4. Data Flow

```
Network abstractions (src/network/)
      │
      │  network boundary
      │
      ▼
createResource (in feature hooks or components)
      │
      │  reactive signal / store
      │
      ▼
Feature Components
      │
      │  props / context
      │
      ▼
Shared UI Components
```

Data flows top-down through props and context. Context providers sit above the components that consume them in the tree: feature-scoped providers wrap their subtree, while cross-feature providers are placed in `App.tsx` where they are accessible to all features. This positioning means context follows the same top-down direction as props — it is not a back-channel for upward or sideways communication. Features do not reach into each other's internal state; cross-feature communication goes through shared context or state lifted to `App.tsx`. This constraint keeps coupling explicit and makes the data flow traceable.

Mutations call the relevant network abstraction and invalidate or refetch the relevant `createResource`. This keeps the reactive graph consistent with the server state without requiring a separate client-side cache layer.

---

## 5. Network Layer

All network activity is confined to `src/network/`. No component, hook, or utility outside this directory may make network requests — whether through bare `fetch`, the Firebase SDK, or any other mechanism. Centralizing network calls in one directory gives a single location to audit transport concerns (credentials, error handling, retry logic) and makes it straightforward to mock all outbound requests in tests. HTML and CSS loading from CDNs is exempt because those requests are managed by the browser or the build tool, not by application code.

Each service or API integration must be encapsulated in its own dedicated module within `src/network/`. A large service may be split by data area (for example Firebase Auth, character storage, campaign storage) so that each module stays focused. The interface each module exposes to the rest of the application must be fully typed, and all network activity must originate exclusively from within this directory.

The directory is a separate one, rather than part of `src/lib/`, so that network I/O stays discoverable: it can be found by listing a single directory, and ESLint forbids importing the Firebase SDK (other than its types) or calling `fetch` anywhere else.

The types each network module exports are the canonical representation of that service's data contract within the frontend. Redefining or duplicating those types elsewhere would create multiple sources of truth and allow them to drift.

---

## 6. Authentication

Authentication is handled by Firebase Auth. From the frontend's perspective:

- Firebase manages authentication state and tokens internally. The frontend reads auth state through the reactive `AuthProvider` in `src/lib/auth-context.tsx`.
- Character data stored in `localStorage` during unauthenticated use is migrated to Firebase Firestore when a user signs in, then cleared from local storage to avoid duplication.
- The app supports a "skip auth" mode (persisted as `dnd-skip-auth` in `localStorage`) for offline or guest usage without a Firebase account.
- Token refresh and session management are handled entirely by the Firebase SDK; the frontend does not store or manage tokens directly.

### Sign-in methods

An account signs in with an email and password, or with Google (`GoogleSignInButton` on the sign-in page).

- **Google uses a popup**, not a redirect, so the page and anything typed in it stay as they were. Closing the window is not an error. A blocked window is explained, and the user is asked to allow pop-ups.
- **The terms come first.** The first Google sign-in on a device opens the same terms dialog as signing up, and agreeing opens Google's window. A new Google account gets the same empty profile and tab layout as a new password account. Nothing from Google is copied into its profile.
- **No linking.** An account signs in only the way it was made. An email that already has a password account gets an explanation rather than a second account. Firebase lets Google take over a password account whose address was never verified, because Google vouches for the address and the password may not be its owner's. The sign-in and reset messages point users who signed up with Google back to it.
- **The sign-in handler is on the site's own domain.** In production the Auth domain is the site's own, and Netlify passes its `/__/auth/` paths to Firebase (`netlify.toml`). Google's window then works in browsers that block third-party storage. The service worker leaves `/__/` paths alone. Development and the emulators keep Firebase's own domain.

### Verifying the email address

What others can see waits until the account's email address is verified: sharing a character, and creating, joining or sharing a campaign. Firebase reports a Google account as verified from the start.

- **The rules enforce it.** `firestore.rules` check the sign-in token's verified flag only where sharing starts: a character or campaign becoming public, a campaign being created, a user joining one. What was shared before verification was required stays shared and editable, and can be unshared.
- **Nothing locks the user out.** Sign-up sends the verification email. Until the address is verified, every page but the email link page shows `EmailVerificationNotice`, which can send the email again or check again. The controls that would share show the same message in their place, and the rest of the app works as before.
- **The app sees it without a reload.** After a link is used in this browser, or when the page becomes visible again while unverified, `AuthProvider` reloads the account and refreshes its token, so that the app and the rules see the new state.

### Email links

The links in Firebase's emails open `/auth/confirm` (`src/routes/AuthConfirm.tsx`), the action URL set in the Firebase console: verifying an address, resetting a password, undoing an email change and confirming a new address.

- **A click uses the link.** The page checks the code as it opens but applies it only when the user confirms. Email scanners open every link, and would otherwise use it up before the user saw it.
- **Each failure says what to do.** An expired link, one that has been used or was copied in part, and a check that failed for want of a connection each have their own message, and the last can be tried again.
- **Undoing an email change offers a password reset**, as Firebase advises, since whoever changed the address may know the password.
- **Only a path on this site** is followed after a link, so a link cannot send the user elsewhere.

### User profiles

What other users may be shown about an account is kept in a Firestore `userProfiles/{uid}` document, separate from the Firebase Auth account:

- **The email stays private.** The email address is the sign-in id and is shown only to its owner. It is never copied into a profile, so a profile can be shown to other players (for example, fellow campaign members) without exposing it. Nothing in a profile is unique or used to sign in.
- **Contents.** Every profile field is optional, trimmed and limited in length. An absent field means the user has none, and clearing one removes the field. The fields are listed in `USER_PROFILE_FIELDS` (`src/lib/user-profile-types.ts`). Some can be set at sign-up; all are changed on the User Settings page (`/settings/user`), linked from the sidebar menu. Each field's form hint says who can see it.
- **Not Firebase Auth's profile.** Other users cannot read an account's Auth profile, and keeping profile data only in Firestore leaves a single source of truth.
- **Rules.** `firestore.rules` limit reads and writes to the owner and allow only the known fields, each validated. A new profile field must be added to the rules' list of allowed fields, and to `USER_PROFILE_FIELDS` in `src/lib/user-profile-types.ts`.
- **Campaign members see a copy.** Members cannot read each other's profiles. Joining or creating a campaign copies the profile fields other members may see into the member's entry in the campaign's `members` map. Whenever they have the campaign open, their client brings that copy up to date with their profile (`useMemberProfileSync`). A cleared field the campaign requires leaves the copy as it was; a cleared optional one is removed from it. Only a profile the server has sent is copied, never one not read yet or one from this device's cache, which may be out of date and would undo a change made on another device (see §10).
- **Data flow.** `UserProfileProvider` (`src/lib/user-profile-context.tsx`) listens to the signed-in user's document rather than reading it once. That way the profile sign-up writes, which happens only after the sign-in has been reported, and changes made in other tabs or on other devices appear without a reload. Writes go through `src/network/firebase-storage.ts` and merge, so saving one field leaves the others in place.
- **Saving needs a connection.** User Settings refuses to save while offline rather than queueing the write, so the user is never left waiting on a save that cannot finish. A save writes only the fields that changed.
- **Character sheet tabs are not part of the profile either.** User Settings also shows the user's tab layout, shared by all their characters, through `CharacterTabsSection` (`src/components/character-tabs-section.tsx`). The Tab Settings page (`/settings/tabs`), opened by the gear button at the end of a character sheet's tab bar, shows the same section on its own. The layout is kept by `TabConfigProvider` (`src/lib/tab-config-context.tsx`): in Firestore for an account, in `localStorage` for a guest.

### Deleting an account

A signed-in user deletes their own account from the last section of User Settings (`DeleteAccountSection`). Its modal names the campaigns that will be deleted for every player, and asks for DELETE to be typed and, for an account with a password, for the password: the Delete Account button stays disabled until they are (an exception recorded in `ACCESSIBILITY.md` §11). `deleteAccount` (`src/lib/account-deletion.ts`) then:

1. **Confirms it's the account's owner**, so that a wrong answer deletes nothing, and because Firebase deletes only an account that signed in moments before. An account with a password confirms it (`reauthenticateWithPassword`). One that signs in only with Google chooses its Google account again in Google's window (`reauthenticateWithGoogle`); choosing another, or closing the window, deletes nothing.
2. **Deletes the account's data.** The campaigns are listed from the server, not the cache, so that none is missed. Those it owns are deleted for every member, with their sessions and public copies (`deleteOwnCampaign`); it leaves the others, removing its character cards (`leaveCampaign`). Then its characters go, and its profile and settings last, after the writes to the settings that leaving a campaign queues.
3. **Clears this device**, as signing out does: the Firestore cache, then the app's `localStorage`.
4. **Deletes the Firebase Auth account**, which signs it out and reloads the page.

- **Owned campaigns go with the account.** The rules let no owner leave their campaign, and nothing hands one to another member.
- **A failure stops it part way.** Each step reads afresh what is left, so deleting again finishes the job. Once the cache has been cleared Firestore is shut down, so after a failure the modal offers only to reload.
- **Needs a connection.** It is refused offline rather than queued, as membership changes are.
- **The rules needed no change.** The owner could already delete every one of these documents.

---

## 7. Testing Strategy

### Rationale for the testing pyramid

Unit tests cover pure functions and utility logic. They require no DOM or network. Integration tests cover component behavior with mocked dependencies and run axe-core for component-level accessibility checks. Visual regression tests cover cross-browser rendering in a real browser. E2E tests will cover full user flows against a running app and run axe-playwright for page-level accessibility checks.

The split ensures that most tests are fast (unit and integration), while the slower browser-based tests cover rendering fidelity, full user flows, and page-level accessibility.

### Mock data

All tests use mock data by default. Real network calls to Firebase introduce non-determinism (the service may be unavailable, data may change, timing may vary). Tests mock Firebase and other external dependencies via `vi.mock()`. The global setup in `src/tests/setup.tsx` provides shared, stable mocks that are reused across all integration tests.

Mock data uses the types exported from `src/lib/` and `src/network/` to ensure that mocks stay aligned with the real service contracts as those contracts evolve.

### Test selectors

Tests use `data-test` attributes as selectors when targeting specific UI elements, rather than CSS class names, element IDs, or DOM structure. This decouples test selectors from styling and layout decisions: a component can be restyled or restructured without breaking tests, as long as `data-test` values are preserved. Selector stability is a precondition for reliable automated test suites.

---

## 8. Accessibility

WCAG 2.1 AA is the target conformance level. The decision to enforce this at the component level (axe-core in integration tests) and the page level (axe-playwright in E2E tests) reflects that different classes of accessibility violation are only detectable at different levels of composition.

Kobalte is used for interactive component primitives because it provides ARIA-correct implementations of common patterns (dialogs, dropdowns, tabs, comboboxes). Wrapping Kobalte components in `src/components/ui/` provides a stable internal API and a single place to enforce project-specific accessibility conventions on top of the Kobalte base.

Semantic HTML, keyboard navigability, focus management, and the prohibition on using color as the sole conveyor of information are architectural commitments rather than style preferences. They are enforced through axe-core/axe-playwright in the test suite so that violations are caught automatically rather than relying on manual review.

---

## 9. Security

The Content Security Policy is enforced at the server or CDN layer, not by the frontend. The frontend's responsibility is to not require `unsafe-inline` or `unsafe-eval` patterns. SolidJS's reactive primitives escape dynamic content by default, which prevents accidental HTML injection. Direct DOM manipulation via `innerHTML` or equivalent is prohibited because it bypasses this escaping.

Authentication state management is handled by the Firebase SDK. The frontend reads auth state through the reactive `AuthProvider` and never stores or manages tokens directly.

UI input validation is additive to server-side validation. The server is the authority on what data is valid; UI validation provides user feedback and reduces unnecessary round-trips, but it is not a security boundary.

Frontend dependencies are audited with `pnpm audit` before each release. Third-party packages are a supply chain attack surface; auditing identifies known vulnerabilities in the dependency tree before they reach production.

---

## 10. Campaigns

A campaign is shared by up to 20 signed-in members, where a character has a single owner. Only members can read a campaign, and its current invite link is the invitation to join. The owner can also share it publicly, which publishes a read-only copy without its membership (see Public sharing).

### Data model

- **One document per campaign**, `campaigns/{id}`, typed and parsed in `src/lib/campaign-types.ts`. Its session notes are a subcollection, `campaigns/{id}/sessions/{sessionId}`, so that the campaign document stays small while the notes grow. A session is tagged with NPCs, locations and groups by listing their ids (`npcIds`, `locationIds`, `groupIds`).
- **Collections are maps keyed by id**, each entry with an `order` number: character cards, players without an account, links, NPCs, locations, groups, party items and initiative rows. Arrays are not used, because Firestore can only replace an array whole.
- **Writes are field paths.** `updateCampaign` (`src/network/campaign-storage.ts`) takes a list of changes, each writing one path such as `npcs.<id>` or `inventory.coins.gp`. Two members editing different entries, or different fields of one, never overwrite each other. When two edit the same field, the last write wins. Lists of plain values (saved initiative names) are changed with `arrayUnion`/`arrayRemove`.
- **Limits** (20 members, 40 character cards, 20 players without an account, 10 contacts for a member, a 100-character name, a 14-day invite) are constants in `campaign-types.ts`, repeated in `firestore.rules`, which enforce them. Rules can't look inside each entry of a map or list, so a player's contacts, and the lengths of player names and contact labels and values, are limited by the form alone.
- **Tags.** Links, NPCs, locations, groups and sessions each hold a list of tags typed in by players, such as "Merchant". Tags match ignoring case, and a new tag is offered the ones the campaign already uses. The rules limit how many a session has; the form limits an entry's, and every tag's length.
- **Players and contacts.** A member's own details in the campaign, the copy of their profile and the contacts they add, are kept on their own `members` entry, so only they can change them and they leave with the member. A player without an account is an entry in `players`, which any member can add, edit or delete, with details of its own. Neither is in the public copy. A character card linked to a character shows as its player the member who added it, and otherwise the player named on the card itself, since a card typed in by hand may be for a player without an account.

### Data model versions

- **Stamped documents.** A campaign and its public copy record the version of the data model they were last brought up to, as `major.minor.patch`. A document from before versions existed counts as 0.0.0. The app's own version is `CAMPAIGN_SCHEMA_VERSION` (`src/lib/campaign-types.ts`).
- **Migrated to show.** `CampaignProvider` and the public page bring an older campaign up to date in memory (`migrateCampaign`, `src/lib/campaign-migrations.ts`), one step for each version it is behind. A step gives the same result on every device, since each member's device migrates the campaign for itself until it is saved.
- **Saved once.** The first member to open an older campaign online saves the migrated campaign (`useCampaignMigration`), and its public copy while it is shared, in a transaction that checks the server's copy, so that it never undoes what another member saved since. Read-only views never save it. A step runs only on a document stamped older than its version, never because the data looks unmigrated, so what a member changes afterwards, such as a module taken off a tab, stays changed.
- **Newer data is locked.** A campaign saved by an app with a newer major version can hold data this one can't read correctly. It opens read-only, with a notice asking for a refresh, and this app doesn't rewrite its public copy.

### Membership

- **The rules allow one kind of change per write**: a member editing content (never `ownerId`, `memberIds`, `members` or `invite`), a member replacing an expired invite, a user joining, a member leaving, the owner removing another member, or a member changing their own entry's copy of their profile (their client keeping it in step) or contacts. Only the owner deletes the campaign, and the owner cannot leave or remove themselves.
- **One invite link at a time.** The campaign's `invite` holds a random token and the server time it was made. The link is `/campaign/{id}?invite={token}`, and any member can share it from the Players module. It lasts 14 days. After that, the first member to open the campaign online replaces it (`useInviteRenewal`, called by `CampaignProvider`), including while the page stays open. The rules allow a replacement only once the current invite has expired, so when two members replace it at once only the first succeeds, and nobody can cut short a link the others have shared. The campaign's id alone no longer lets anyone join.
- **Joining is blind.** A non-member cannot read the campaign, so the client cannot check it first: `joinCampaign` adds the user to `memberIds` and `members` with `arrayUnion` and lets the rules decide. Rules cannot read a request's parameters, so the joining member's entry carries the token they were given (`inviteToken`), which must match the campaign's unexpired one. A missing campaign, an expired or old token and a full campaign look the same to the user. Without a token in the address, a non-member is told to ask for an invite link. A Firestore listener that was refused permission stops for good, so `CampaignProvider` subscribes again after a join.
- **Membership changes need a connection.** Joining, leaving, removing a member and deleting a campaign are refused offline and awaited, because a queued write would leave the user believing it had happened. Leaving or removing a member first removes their character cards (`removeMemberWithCharacters`). Deleting removes the sessions and the campaign in one batch.

### Public sharing

Firestore rules can only allow or refuse a whole document, so a campaign document readable by anyone would expose its invite token and its members' details and account ids. Sharing therefore publishes a separate copy instead.

- **The owner shares.** Only the owner can turn sharing on or off. Turning it on writes `publicCampaigns/{id}` in the same batch, holding only `PUBLIC_CAMPAIGN_FIELDS` (`src/lib/campaign-types.ts`): nothing about the owner, the members or the invite, and nothing on the character cards about who added them or plays them. Turning it off deletes the copy in the same batch, and deleting the campaign deletes it too.
- **Writes keep the copy in step.** While the campaign is shared, `updateCampaign` writes the same changes to the copy in one batch, leaving out member changes and who added or plays each card (`publicCopyChanges`). Every caller says whether the campaign is shared (`{ isPublic }`), as it last saw it. If the owner has just stopped sharing, the copy is gone and the batch is refused, so the change is saved to the campaign alone. A change saved just as the owner starts sharing can miss the copy until it is next edited.
- **Read by link only.** Anyone can read a copy by its id, but nobody can list them, so a campaign is found only through its link, `/share/campaign/{id}`, as a character is through `/share/{id}`. The rules accept a write to the copy only from a member of a campaign that is shared once the batch has been applied, and only with the copy's own fields. A shared campaign's session notes can be read by anyone too.
- **The public page** (`PublicCampaignSheet`) reads the copy once, and shows it through `PublicCampaignProvider`, read-only. It shows the campaign's own tabs without the modules that `CAMPAIGN_MODULE_PUBLIC_SAFE` leaves out: the Players module, which shows who is in the campaign, how to reach them, and the invite link. Character cards show no player name: a linked card's comes from the membership, and a typed-in card's is left out of the copy. Campaign modules link to their own cards through the context's `pagePath`, so the same links work on both pages.

### Offline

Firestore's cache shows a campaign that has been opened before. Offline, the whole campaign is read-only (`ReadOnlyProvider` from `canEdit()`), because edits queued on one device would stay unseen by the other members, who could make conflicting ones meanwhile. An autosave pending when the connection drops is flushed first, so no typed text is lost. A campaign that is in neither the cache nor reachable says it can't be loaded offline, rather than offering to join it.

A member removed elsewhere still has the campaign in this device's cache until they sign out, which clears it. `CampaignProvider` treats a cached campaign that no longer lists the user as one they cannot read.

### Reactivity

Each snapshot brings new objects. `CampaignProvider` and `useMyCampaigns` merge snapshots into stores with `reconcile` by id, so an entry that did not change stays the same object. Lists over campaign data then keep their elements, and the local state in them (a name being typed, a note being written), when another member changes something else.

### Linked characters

Members cannot read each other's private characters, so a character card linked to a character holds a copy of what it shows of the character, and whether the character is shared. Only the character's owner can bring the copy up to date, which their client does, writing only the fields that differ, whenever they have the campaign or the character's Campaigns module open. Links to the character's sheet and backstory are shown only while the character is shared. Deleting a character unlinks it from the owner's campaigns.

A character's shared sheet can't list campaigns, since only members can read them, so the character records the campaigns it is linked in, as `campaignIds`. The owner's client updates it at the same moments as the cards' copies, one campaign at a time with `arrayUnion`/`arrayRemove` (`setCharacterCampaignLink`). Saving the character never writes or deletes the field, so a save from an older copy can't undo it. The shared sheet's Campaigns module reads the public copy of each campaign listed, and shows those that are shared and still have a card linked to the character. The list can still hold campaigns the character has left, or private ones. Their ids let nobody read or join them.

### Search engines

Campaign pages, shared campaign pages and shared character pages carry `<meta name="robots" content="noindex, nofollow">` while open (`useNoIndex`), and the server sends the same as an `X-Robots-Tag` header for `/campaign/*` and `/share/*`.
