# Frontend verification

2026-12-03

- Lint, TypeScript, 82 unit/database/API tests, production build: passed.
- Microsoft Edge headless: login, empty journal, create, update, delete with confirmation, calendar selection, logout; 1440/390/360px no document overflow. API responses mocked for these mutations.
- Live Supabase account A: browser login HTTP 200; trades HTTP 200; reports HTTP 200. Read-only, no real trades created.
- Impeccable source detector returned zero findings. Manual render review found and corrected scroll restoration, calendar first-day placement and mobile chart label sizing.
- Independent review found stale report labels and pagination recovery; fixed before final captures.
- Keyboard names/focus and reduced-motion styling inspected in source; physical phone/touch and assistive-technology testing not performed.
- Live two-account isolation remains deferred by user. Auto design hooks remain off.

## Form update verification
- Asset dropdown: six requested instruments, category labels and colored outline icons; keyboard arrows, Escape and selection.
- Fee input removed; net amount preserved when editing legacy records.
- Saved strategy picker and independent create button; database deduplication/history and user isolation tested.
- One private image per trade, 3 MiB limit; request MIME/signature/size tests and Storage ownership policy tests.
- 88 unit/API/database tests, lint, typecheck and production build passed. Browser flow uses mocked strategy/storage responses, not live cloud uploads.
- Migration 202612030002 remains to be run in Supabase before saved strategies/images function live.

## Profile update verification

Passed lint, typecheck, production build and 95 tests. New database tests execute migration 003 and verify profile ownership, rejected foreign avatar paths, and private storage select/insert/delete restrictions. API tests verify authentication, name validation, server-controlled owner IDs and rejection of SVG uploads.

Browser tests use mocked API responses, not a live Supabase account. Verified editing the name, preview/upload, header avatar, persistence between app views, removing the photo and logout at desktop 1440px and mobile 390px/360px. Latest screenshots: `.impeccable/review/profile-{1440,390,360}.png`. White circles in test captures are the uploaded one-pixel PNG fixture, not the default UI. Live profile verification remains pending application of migration 003.

## Typography update

User-requested Prompt / Kanit / Mitr now use dedicated roles via next/font/google (Thai + Latin, self-hosted at build). Browser checks assert Prompt body, Kanit headings and Mitr brand computed styles, and repeat all interaction tests at 1440/390/360 widths. Inspected login, overview, trade form and profile captures with loaded fonts. Prompt inputs remain 16px and Thai headings have zero tracking. Mechanical type scan returned no findings.

## Calendar trade counts

Calendar day cells show the number of closed trades alongside daily P&L. The heading shows the month's count for the selected currency. Selecting a day displays its Thai date, exact count (or a no-trades message), and net P&L. A note defines one closed entry as one round, grouped by the closing date in Asia/Bangkok. Uses existing report data; no migration required.

Validated lint, typecheck, build and 95 tests; browser mocks verify the daily count and empty-day state, with no mobile horizontal overflow. Visually inspected the 360px calendar capture. Impeccable detector returned no findings.

## December 8 mobile and username verification

Passed lint, typecheck, production build and 102 automated tests. Added SQL permission tests for admin-assigned usernames, private resolver access, and strategy deletion preserving history. Added API tests for username normalization, rejected legacy email body, missing-secret fail-closed behavior, generic unknown-user error, publishable-key password verification, and strategy owner filtering.

Browser API-mocked flows passed in Edge and Playwright WebKit with touch enabled: select all six assets (WebKit option taps), enter a loss using the +/- control and assert -15000 cents saved, remove a strategy, create/edit/delete trades, upload images, profile and logout. Verified 1440/390/360 layouts and inspected WebKit mobile form. WebKit on Windows is not a physical iPhone test; native iOS keyboard and picker confirmation remains required. No live migration, secret configuration, username assignment, push or deployment was performed.

Impeccable detector returned no findings. Independent narrow review disposition: ship; real-device and live deployment limitations remain as above.
