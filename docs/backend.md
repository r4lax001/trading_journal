# Backend contract

## Scope

Private journal for the owner and friends. Version 1 records **closed trades** with manually supplied broker-realized P&L. There is no order execution, broker synchronization, open-position valuation, currency conversion, chart upload, sharing, or frontend in this phase.

Next.js route handlers use Supabase Auth, Postgres, and Row Level Security. Requests authenticate with `Authorization: Bearer <access_token>`. The server verifies the JWT through Supabase `getUser` before accessing data; a new SDK client is created for every request. Never configure a service-role key. The user's token is forwarded to the database so RLS also applies there.

## Connect a Supabase project

1. Create a Supabase project in your account.
2. In SQL Editor, execute `supabase/migrations/202612030001_trading_journal.sql` once. It is transactional and creates the table, grants, policies, indexes, trigger, and report RPC. Do not re-run a successfully applied migration.
3. Copy `.env.example` to `.env.local`. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` using the project URL and publishable key (legacy anon keys also work). These files are ignored by Git except `.env.example`.
4. Disable public signups in Supabase Auth settings for this private app. Create the initial users through Supabase's administrative dashboard, using email/password accounts. This backend intentionally provides no public signup endpoint. Configure Supabase Auth rate limits appropriate to your usage.
5. Restart `npm run dev`. Login through the API, then use the returned access token for data endpoints.

There are no cloud credentials in the repository and no migration has been applied to a cloud project. Creating accounts, applying the migration, and checking real Supabase connectivity remain deployment setup steps.

## Routes

All responses use `Cache-Control: no-store`. Successful payloads use `{ "data": ... }`, except health and 204 deletion. Errors use `{ "error": { "code", "message", "details"? } }`. JSON request bodies are limited to 32 KiB, with a required `application/json` content type. Unknown input fields and duplicate query parameters are rejected.

| Method | Path | Input / behavior |
| --- | --- | --- |
| GET | `/api/health` | Process liveness only; explicitly does not assert database readiness |
| POST | `/api/auth/login` | `{email,password}` → `{data:{session,user}}` |
| POST | `/api/auth/refresh` | `{refresh_token}` → `{data:{session}}`; use the rotated tokens |
| GET | `/api/auth/me` | Verified user id and email |
| POST | `/api/auth/logout` | Revokes the current session's refresh token |
| GET | `/api/trades` | `page=1&limit=25` (limit ≤ 100); optional `currency`, exact `symbol` |
| POST | `/api/trades` | Complete trade body → created record, HTTP 201 |
| GET | `/api/trades/:id` | Single owned trade |
| PUT | `/api/trades/:id` | Complete replacement of mutable fields; last write wins |
| DELETE | `/api/trades/:id` | Delete owned trade, HTTP 204 |
| GET | `/api/reports` | Required `from=YYYY-MM-DD&to=YYYY-MM-DD`; optional `currency=USD&timezone=Asia/Bangkok` |

Missing/expired authentication returns 401. Invalid inputs return 400, missing or other-user trade IDs return the same 404, unsupported content type returns 415, oversized bodies return 413, and unavailable configuration/database returns 503. Supabase Auth throttling is returned as 429. Unexpected failures return 500 without upstream messages or credentials.

`GET /api/trades` returns `{data: Trade[], pagination: {page, limit, total}}`, sorted by `closed_at DESC, id DESC`. Pagination is offset-based and may shift when records are added or removed between requests.

## Trade body example

```json
{
  "symbol": "XAUUSD",
  "side": "long",
  "opened_at": "2026-12-01T08:00:00Z",
  "closed_at": "2026-12-01T09:00:00Z",
  "entry_price": 2600.25,
  "exit_price": 2610.75,
  "quantity": 0.1,
  "quantity_unit": "lots",
  "currency": "USD",
  "gross_pnl_cents": 10500,
  "fees_cents": 500,
  "strategy": "Breakout",
  "notes": "Followed plan"
}
```

All fields above are required; strategy and notes can be empty strings. Side is `long` or `short`. Quantity unit is `units`, `lots`, or `contracts`. Timestamps require an explicit UTC offset; close cannot precede open. Prices and quantity must be positive and no greater than 1 billion. They are descriptive values, not used to infer P&L across instrument contract types.

Supported account currencies are USD, THB, EUR, and GBP, all with two decimal places. P&L and fees are **integer minor units**, e.g. `10500` means USD 105.00. Gross P&L is before fees; fees are a nonnegative expense. Net P&L is computed by the database as gross minus fees. Each gross/fee value is capped at 1 billion minor units. Do not submit an already net P&L as gross and subtract fees twice. Returned trade records add `id`, `user_id`, `net_pnl_cents`, `created_at`, and `updated_at`; callers cannot write those fields.

## Report definitions

- Inclusive local `from` and `to` dates, maximum 366 days. Timezone defaults to `Asia/Bangkok`; valid IANA zones support daylight-saving changes.
- Filter by closing time, not opening time. One currency per report, with no conversion or mixing.
- Win/loss/breakeven use **net** P&L after fees. Win rate = wins / all closed trades, including breakeven, × 100, rounded to two decimal places.
- Profit factor = positive net P&L / absolute negative net P&L, rounded to four decimals. `null` means no losses (including an empty journal); show a suitable empty/infinite label instead of zero.
- All report money totals are **integer-cent strings** to preserve Postgres aggregate precision. Convert with integer/decimal-safe operations when formatting; do not concatenate them as strings for arithmetic.
- `daily` includes zero-trade days, sorted ascending, for both the calendar and cumulative curve. Cumulative P&L starts at zero at the beginning of the selected range; it is not account balance or lifetime equity.
- SQL aggregates all matching rows under the caller's RLS, including datasets beyond Supabase's usual REST row limit.

The TypeScript response contract is in `src/types/reports.ts`.

## Sessions and security boundaries

Bearer-token API: no cookie-based authentication is implemented. The future frontend must use an appropriate session flow and clear local tokens on logout; it must not log tokens or render journal notes as raw HTML. Supabase logout invalidates refresh tokens; previously issued access tokens remain valid until their expiry. Choose the access-token expiry in Supabase to suit this private app.

RLS and column grants protect data even when a user calls Supabase REST directly. Users cannot read/write another user's records, change ownership or generated fields, or invoke the report anonymously. Deleting an Auth user cascades to their journal. Notes are plain text. Shared journals and file uploads need separate authorization design before being added.

## Verification

```sh
npm test
npm run lint
npm run typecheck
npm run build
# All of the above:
npm run check
```

- Validation tests cover input boundaries, dates, currencies, and privileged field rejection.
- API tests invoke the real route handlers and real Supabase SDK, with **mock HTTP responses** for the external Supabase service. They check authentication, token forwarding, ownership filters, CRUD, request limits, and error responses.
- Database tests run the exact migration against **PGlite (embedded PostgreSQL)**. Only Supabase's `auth.users`, `auth.uid()` and roles are provided as a test harness. RLS, SQL calculations, constraints, indexes, grants, and triggers execute for real. Tests include two-user isolation, anonymous access, timezone/DST boundaries, fees, breakeven, empty journals, and more than 1,000 trades.
- This is not a live Supabase Auth/PostgREST integration test. That final smoke test requires a configured Supabase project and test user accounts. Local tests do not require Docker or cloud credentials.

Before using real trading records, keep an independent backup. JSON/CSV import/export and automated backups are not implemented in this version.

## Update: saved strategies and private images

Run `supabase/migrations/202612030002_strategies_images.sql` once in the existing Supabase project. This creates the strategy library, backfills existing strategy names, remembers future trade strategies with a trigger, adds `image_path`, and creates the private `trade-images` bucket with per-user RLS. This migration has been tested in embedded PostgreSQL with a minimal Storage schema harness; it has NOT been applied to the live project by the agent.

New endpoints:
- `GET /api/strategies`: current user's saved names, up to 1,000, alphabetically.
- `POST /api/strategies`: `{name}` creates or returns an existing exact-name entry.
- `GET /api/trades/:id/image`: short-lived signed URL (five minutes) for the owned trade, or null.
- `POST /api/trades/:id/image`: raw PNG/JPEG/WebP bytes and matching Content-Type, max 3 MiB. One image per trade; replacement uses compare-and-set. File signature checked; no SVG/HTML.
- `DELETE /api/trades/:id/image`: detach the image and request Storage deletion.

The form uses net P&L only, submitting `fees_cents: 0`. Existing trades show their original net value on editing, preserving the result if saved unchanged. The original database/API fee fields remain for compatibility, but the UI no longer asks for fees.

Image upload runs after saving the trade. If upload fails, the form retains its saved ID and offers retry without creating a duplicate trade. Closing that form leaves the saved trade available for later image attachment. Storage removal is best-effort after database updates/deletion; service interruptions can leave unreferenced objects requiring later administrative cleanup. Signed image links are temporary bearer links; do not share them if the image is private. User-account deletion still requires separate Storage cleanup.

## Account profile

The account screen now supports a display name (1–60 characters), previewing and uploading a profile photo, removing the saved photo, and a matching header avatar. The charcoal dashboard visual system is retained; desktop uses an editor and account-details column, mobile stacks both sections. Photo selection is saved explicitly by the Save profile action. Names can be nicknames.

Apply `supabase/migrations/202612030003_profiles.sql` once in the Supabase SQL Editor before using this feature. This migration has not been applied to the live project by the agent. It creates the private profiles table and profile-images bucket, with owner-only RLS on rows and storage objects.

- GET /api/profile: own display name, avatar path, and a five-minute signed avatar URL.
- PUT /api/profile: update own display_name only; the server supplies the authenticated user ID.
- POST /api/profile/avatar: raw PNG, JPEG, or WebP, up to 3 MiB; replaces the photo with compare-and-set conflict detection.
- DELETE /api/profile/avatar: remove own avatar reference and storage object.

The client renews avatar URLs every four minutes. Photo deletion/cleanup is best effort after successful reference updates; a storage outage can leave an unreferenced object. Profile deletion cascades with the auth user, but account deletion needs separate storage cleanup, as with trade images. Signed links already issued remain usable until their expiry.

## December 8: mobile fixes and username rollout

Apply migration `202612080004_mobile_usernames.sql` AFTER migrations 001–003. Before deploying the new login UI, assign each existing account a username using `supabase/assign_username.sql`: change the two example values for each account and run as project owner. No usernames are auto-assigned. Names are 3–30 ASCII letters/digits/underscores, case-insensitive, stored lowercase and globally unique. Auth users and passwords remain unchanged. The app no longer accepts email login; Supabase email identities remain internal for password verification. Existing sessions remain valid.

Add SUPABASE_SECRET_KEY to the server's .env.local and Vercel production environment, using the project's Supabase secret key. Never use NEXT_PUBLIC_ for this key and never commit it. Restart local server/redeploy Vercel after setting it. The secret client is confined to the username resolver RPC; actual password authentication still uses the publishable client, and all data endpoints retain user JWT/RLS. Resolver execution is denied to anon/authenticated, and the username table is only owner-editable through dashboard/SQL. Ordinary users can only read their own mapping. Missing migration/key causes login to fail closed with 503. Wrong usernames/passwords return the same 401 message.

Strategy DELETE /api/strategies/[id] is owner-scoped. It deletes the library entry, not historical trade text. Unchanged strategy values on edited historical trades no longer recreate removed library entries. Explicitly reusing a strategy in a new trade can remember it again.

Mobile: ignore blur with null relatedTarget in asset picker (touch can blur before click), keep outside pointer dismissal. Signed P&L uses decimal text input plus an explicit +/- control for iOS keyboards, with existing exact-cent validation and bounds. Native button appearance and datetime sizing are normalized. Touch targets remain >=44px high. Short press/menu/success animations respect reduced-motion preference.
