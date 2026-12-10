# luckgage v2

luckgage v2 combines an Expo mobile app, a self-hosted TypeScript REST API, PostgreSQL, and a React
admin app. **Phase 1D local mobile scope, backend Phase 2A–2D, and mobile integration Phase 3A–3D
are complete. Admin Phases 4A–4C are complete and QA-accepted. Phases 4D–4E are implemented;
PostgreSQL integration tests pass for the current scope (11/11 on 2026-12-05). Phase 5 local
hardening is in progress; the user reports QA of the earlier mobile scope complete. The checklist
auto-refresh and packed-by features (migration `20261125010000`) are deployed to the demo VPS;
their device QA is not yet recorded. Shared trip costs and the profile screen (spec 5.16–5.17,
migration `20261210010000`) are implemented locally with 14/14 integration tests on 2026-12-10;
they are not yet deployed or device-QA'd. Receipt scanning on the expense form (on-device text
recognition via `expo-text-extractor`) needs a development or release build; Expo Go hides it.**

## Sources of truth

- [Full-stack product spec](PROJECT_SPEC_FULLSTACK_EDITION.md)
- [Classroom behavior baseline](PROJECT_SPEC_CLASSROOM_EDITION.md)
- [Migration documentation](docs/fullstack-migration/README.md)
- [Slink reference audit](docs/reference-slink-audit.md)
- [Brand system, mascot và icon](docs/BRAND_SYSTEM.md)

## Requirements

- Node.js 22.13 or newer (Expo SDK 58 requirement)
- npm 11 or a compatible npm version
- Docker-compatible runtime for local PostgreSQL

## Install and run

```bash
npm install
npm run mobile
```

From the Expo CLI, choose a supported Android or iOS target. Start the API as described below before
using authenticated app routes. Trips, checklists, packing suggestions, and weather now use the API
as their only production source of truth; preferences and packing reminders remain local.

The only mobile environment value is public. Copy `apps/mobile/.env.example` to
`apps/mobile/.env.local` and set `EXPO_PUBLIC_API_BASE_URL` to the API origin. The client normalizes
that origin to `/api/v1/`; use the development machine's LAN address for a physical device rather
than `127.0.0.1`.

The sign-in screen includes a permanent one-tap shared demo account for classroom/demo builds.
Running `npm run db:seed` creates or resets that account as an active regular user; never store
private or production data in it.

To run the independent backend foundation:

```bash
cp apps/api/.env.example apps/api/.env
npm run db:up
npm run db:migrate
npm run db:seed
npm run api
```

For the local Phase 5 checks, `npm run perf:smoke` samples authenticated read routes and
`bash scripts/verify-demo-backup.sh luckgage_integration` verifies a backup/restore on the isolated
integration database. The latter refuses the ordinary `luckgage` database. GitHub Actions runs
typecheck, lint, tests, migration, OpenAPI, API/admin builds, and the Android JS export.

To run the admin control desk after starting the API:

```bash
cp apps/admin/.env.example apps/admin/.env.local
npm run admin
```

The admin app reads only the public API origin from `VITE_API_BASE_URL`. Authentication uses the
server's HttpOnly admin cookie; the CSRF token is restored into memory and is never persisted in
browser storage. The seeded admin account is documented in `apps/api/README.md`.

The API exposes liveness at `/api/v1/health/live`, database/migration readiness at
`/api/v1/health/ready`, Swagger UI at `/openapi`, and JSON at `/openapi.json`. See
[`apps/api/README.md`](apps/api/README.md) for its commands and contracts.

## Build a release APK locally

Requires the Android SDK and JDK 17. The APK embeds `EXPO_PUBLIC_API_BASE_URL` from
`apps/mobile/.env.local` at build time, so point it at the deployed API first. `android/` is generated
and ignored by Git.

```bash
cd apps/mobile
npx expo prebuild --platform android --no-install
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK lands in `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` (about 57 MB for
arm64; drop the architecture flag for a universal ~144 MB build). It is signed with the debug keystore,
which is fine for sideloading a demo build but not for a store release.

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run api:build
npm run admin:build
npm run openapi:check
npx expo-doctor@latest apps/mobile
git diff --check
```

The root uses npm workspaces so later phases can add real apps or packages without creating empty
placeholders now. Expo/native dependencies stay in `apps/mobile/package.json`.

## Current scope

`apps/mobile` contains Expo SDK 58, Expo Router, strict TypeScript, a safe-area app shell, semantic
light/dark tokens, system/light/dark preferences, Vietnamese/English preferences, development
error logging, an error boundary, and focused Jest tests. Preferences and local reminder metadata
use the SQLite-backed key-value store. Phase 3A adds localized welcome/register/login screens,
logout cleanup, restart recovery, and a typed API client. Refresh credentials are stored only in
Expo SecureStore, access tokens stay in memory, and concurrent 401 responses share one refresh.
Development builds log sanitized API request/response/error diagnostics to the Metro console;
passwords, authorization values, and access/refresh tokens are redacted.

Trips and Settings live in a nested Tabs navigator with the branded custom bottom bar. Its center QR
action opens the join camera directly, while trip
creation, join, detail, checklist, packing, and member flows remain in the parent Stack. Tab changes
therefore avoid Stack slide transitions and retain each tab's navigation state.

The mobile brand uses the original Luki travel-tag mascot, a production app icon, and a semantic
Lucide React Native wrapper. `docs/BRAND_SYSTEM.md` is the source of truth for asset usage, palette,
icon rules, voice, reproducible prompts, and the checklist for future variants.

The Trips slice includes calendar-date validation, timeline grouping, Trips Hub, three-step
create/review, edit, detail, delete, destination lookup, and loading/refresh/offline states. Its
remote repository maps the REST DTOs and preserves server versions for optimistic updates. Phase
4D adds a localized editorial suggestions list/detail flow. Opening a suggestion never creates a
trip; the explicit CTA only prefills an editable trip draft with destination metadata, duration,
and trip style.

The Checklist slice adds category/item relations with cascading deletion, progress,
search, packed/unpacked filters, category and item CRUD, per-category bulk state, inline quick-add,
item quantity/notes, undo delete, completion feedback, pull-to-refresh, and a one-tap entry from Trip
Detail. Checklist mutations go only to the API; SQLite is no longer a production write path.
Members can assign items to active trip members, filter their own items, and see progress by person.
An essential flag highlights unpacked essentials on Trip Detail. A user can preview and edit selected
items from another trip before atomically appending them, or share a plain-text checklist through the
device share sheet.

Packing suggestions keep the editable preview and explicit confirmation flow, while Phase 3B moves
both preview and transactional append-only apply to the API. Trip Detail consumes the backend's
fresh/cached/unavailable weather contract and retains the °C/°F preference. Local packing reminders
use `expo-notifications`, request permission only when enabled, and support one or three days before
departure. Notification behavior must be verified in a development build or on a physical device;
denied permission and weather failure never block trip or checklist flows.

Phase 3D removes the relational mobile schema and the temporary local trip, checklist, direct
Open-Meteo, and packing-rule implementations. `expo-sqlite` remains only behind its key-value store
for preferences and local reminder metadata; no trip or checklist data is written locally. The v2
app does not carry forward the legacy QR snapshot-copy bridge. An owner can show a QR of the current
join code; scanning it uses the same REST preview and confirmed join path as typing the code. On the
first Phase 3D launch, obsolete scheduled reminders
from the retired relational store are cleared once; users can then schedule them again normally.

`apps/api` provides the Phase 2A NestJS foundation: validated environment configuration,
PostgreSQL 17 Compose service, Prisma 7 migration/seed flow, versioned REST prefix, CORS and Helmet,
request IDs, structured request logs, stable problem responses, health/readiness, focused tests, and
a generated OpenAPI artifact. Phase 2B adds Argon2id passwords, mobile access/rotating refresh
sessions, reuse detection and revocation, current-profile endpoints, USER/ADMIN guards, rate limits,
secure admin cookie sessions with CSRF protection, and paginated admin user status management.
Phase 2C adds transactional trip ownership, member-scoped trip CRUD, hashed invite lifecycle and
idempotent join, member removal, shared checklist CRUD/bulk state, optimistic versioning, and
database-level cascade and integrity constraints.

Phase 2D adds versioned/published deterministic packing rules, read-only preview, transactional
append-only apply, localized published trip suggestions, and a normalized Open-Meteo proxy with
timeout/retry/cache/stale fallback. Weather remains optional: failures return `UNAVAILABLE` without
breaking trip or checklist flows. Rule and content administration endpoints are ready for the later
admin UI and are protected by the existing admin cookie, role, and CSRF policy.

Phase 3B replaces the production local adapters for trips, checklists, packing suggestions, and
weather with typed remote adapters and contract/component coverage. Phase 3C adds invite preview and
confirmed join, owner invite creation/revocation, member listing/removal, refetch-on-focus and
pull-to-refresh, plus explicit stale-version recovery for shared checklist and trip edits. Phase 3D
retires the old local adapters/schema and legacy QR-copy concept, leaving server data as the sole
source of truth.

`apps/admin` contains the Vite + React + strict TypeScript control desk: protected routing,
cookie-session restoration, in-memory CSRF handling, a responsive branded shell, design tokens,
and a typed API client with normalized problem/error handling. Phase 4B adds a real aggregate
dashboard plus server-paginated user search/filter/detail and confirmed suspend/reactivate flows.
Filters are URL-backed and server data is cached/invalidation-aware through TanStack Query. Phase
4C adds a revision ledger and a bilingual packing-rule workbench with validation, sample-trip
preview, confirmed publish/archive, dirty-form protection, and version-aware mobile verification.
Phase 4D replaces the remaining placeholders with a responsive editorial desk for bilingual trip
suggestions, a mobile-card preview, destination metadata lookup, confirmed publish/archive, and a
paginated trip support ledger exposing only operational aggregates rather than notes or checklist
content.
Phase 5 adds three low-effort conveniences (spec §5.12–5.14). Trip Detail opens a swipe-through
**quick check** of unpacked items (essentials and the user's own items first, haptic feedback, undo).
**Add to calendar** creates an all-day device calendar event that stays in sync when the trip changes
and is removed when the trip disappears; the link lives only on the device. **Your journeys** draws
the 34 provinces in force since 1 July 2025 (always showing the Hoàng Sa and Trường Sa archipelagos)
and highlights those containing a started trip's destination, with totals from
`GET /api/v1/me/travel-stats`. The province shapes are generated from Natural Earth (public domain)
by `apps/mobile/scripts/build-vietnam-map.py`.

Phase 4E adds a bilingual Luki guides editor with structured native sections, publish/archive,
optional Trip Suggestion linking, and a mobile guide library with account-backed bookmarks. The
guide library is entered from Trips Hub; Discover remains deferred until there are 12–20 real guides.
