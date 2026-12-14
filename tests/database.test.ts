import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { alice, bob, validTrade } from "./fixtures";
import type { TradeInput } from "@/lib/backend/validation";

let db: PGlite;

async function asUser(id: string, role = "authenticated") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec(`set role ${role}`);
}

async function insert(overrides: Partial<TradeInput> & { user_id?: string } = {}) {
  const data = { ...validTrade, ...overrides };
  const keys = Object.keys(data);
  const result = await db.query<{ id: string; net_pnl_cents: number; updated_at: string }>(
    `insert into public.trades (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning *`, Object.values(data),
  );
  return result.rows[0];
}

type Report = {
  summary: { total_trades: number; wins: number; losses: number; breakeven: number; net_pnl_cents: string; fees_cents: string; win_rate: number; profit_factor: number | null };
  daily: { date: string; trade_count: number; net_pnl_cents: string; cumulative_pnl_cents: string }[];
};
async function report(from = "2026-12-01", to = "2026-12-03", currency = "USD", timezone = "Asia/Bangkok") {
  const result = await db.query<{ report: Report }>("select public.journal_report($1::date, $2::date, $3, $4) as report", [from, to, currency, timezone]);
  return result.rows[0].report;
}

beforeAll(async () => {
  db = new PGlite();
  // Minimal Supabase Auth contract only; the production migration is unmodified.
  // Policies, constraints, grants, triggers and report SQL run in real Postgres.
  await db.exec(`
    create role service_role nologin bypassrls;
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users(id,email) values ('${alice}','alice@example.com'), ('${bob}','bob@example.com');
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/202612030001_trading_journal.sql", import.meta.url), "utf8"));
  await db.exec(`
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated, anon;
    grant select,insert,delete on storage.objects to authenticated;
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/202612030002_strategies_images.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/202612030003_profiles.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/202612080004_mobile_usernames.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/202612140005_leaderboard.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/202612140006_leaderboard_avatars.sql", import.meta.url), "utf8"));
});
beforeEach(async () => {
  await db.exec("reset role; truncate public.login_usernames, public.trades, public.strategies, public.profiles, storage.objects");
  await asUser(alice);
});
afterAll(async () => { await db?.close(); });

describe("database permissions and lifecycle", () => {
  it("shares only currency-specific totals with assigned members, ordered by net", async () => {
    const board = async () => (await db.query<{board: unknown}>("select journal_leaderboard('USD') as board")).rows[0].board;
    await expect(board()).rejects.toThrow();
    await db.exec(`reset role; insert into login_usernames values ('${alice}','alice'), ('${bob}','bobby')`);
    await asUser(alice);
    await db.exec(`insert into profiles(display_name,avatar_path) values ('Pat','${alice}/${bob}.jpg')`);
    await insert();
    await insert({ gross_pnl_cents: -11000, fees_cents: 100 });
    await insert({ currency: "EUR" });
    await expect(board()).resolves.toEqual([
      { name: "bobby", avatar_path: null, me: false, profit: "0", loss: "0", trades: 0 },
      { name: "Pat", avatar_path: `${alice}/${bob}.jpg`, me: true, profit: "10000", loss: "-11100", trades: 2 },
    ]);
    await asUser(bob);
    expect((await db.query("select * from trades")).rows).toHaveLength(0);
    await asUser(alice, "anon");
    await expect(board()).rejects.toThrow();
  });
  it("computes net P&L and defaults ownership", async () => {
    const row = await insert();
    expect(row.net_pnl_cents).toBe(10000);
    expect((await db.query<{ user_id: string }>("select user_id from trades")).rows[0].user_id).toBe(alice);
  });
  it("isolates SELECT, UPDATE and DELETE across users", async () => {
    const row = await insert();
    await asUser(bob);
    expect((await db.query("select * from trades")).rows).toHaveLength(0);
    expect((await db.query("update trades set notes = 'stolen' where id = $1 returning id", [row.id])).rows).toHaveLength(0);
    expect((await db.query("delete from trades where id = $1 returning id", [row.id])).rows).toHaveLength(0);
    await asUser(alice);
    expect((await db.query("select * from trades")).rows).toHaveLength(1);
  });
  it("rejects insertion under another owner", async () => {
    await expect(insert({ user_id: bob })).rejects.toThrow(/row-level security/i);
  });
  it("prevents owner, id, timestamps and generated net mutation", async () => {
    await insert();
    for (const expression of ["user_id = '" + bob + "'", "id = gen_random_uuid()", "created_at = now()", "net_pnl_cents = 999999"]) {
      await expect(db.exec(`update trades set ${expression}`)).rejects.toThrow();
    }
  });
  it("allows own update and deletion and updates timestamp", async () => {
    const row = await insert();
    const updated = await db.query<{ net_pnl_cents: number; updated_at: Date }>("update trades set gross_pnl_cents = -100, fees_cents = 50 where id = $1 returning *", [row.id]);
    expect(updated.rows[0].net_pnl_cents).toBe(-150);
    expect(new Date(updated.rows[0].updated_at).getTime()).toBeGreaterThanOrEqual(new Date(row.updated_at).getTime());
    expect((await db.query("delete from trades where id = $1 returning id", [row.id])).rows).toHaveLength(1);
  });
  it("blocks unauthenticated table and report access", async () => {
    await asUser("", "anon");
    await expect(db.exec("select * from trades")).rejects.toThrow(/permission denied/i);
    await expect(report()).rejects.toThrow(/permission denied/i);
  });
  it("blocks an authenticated role with no JWT identity", async () => {
    await asUser("");
    await expect(insert()).rejects.toThrow();
    await expect(report()).rejects.toThrow(/Authentication required/);
  });
  it("deletes journal data when auth account is deleted", async () => {
    await insert();
    await db.exec("reset role");
    await db.query("delete from auth.users where id = $1", [alice]);
    expect((await db.query("select * from trades")).rows).toHaveLength(0);
    await db.query("insert into auth.users(id,email) values ($1,'alice@example.com')", [alice]);
  });
});

describe("database constraints cannot be bypassed through Supabase REST", () => {
  it.each([
    { fees_cents: -1 }, { gross_pnl_cents: 1_000_000_001 }, { entry_price: 0 }, { quantity: -1 },
    { symbol: "lowercase" }, { currency: "JPY" }, { notes: "x".repeat(5001) },
    { closed_at: "2026-11-30T00:00:00Z" }, { closed_at: "infinity" },
  ])("enforces constraints for %j", async (change) => {
    await expect(insert(change as Partial<TradeInput>)).rejects.toThrow();
  });
});

describe("reports and calendar", () => {
  it("returns zero stats and every calendar day for an empty journal", async () => {
    const result = await report();
    expect(result.summary).toEqual({ total_trades: 0, wins: 0, losses: 0, breakeven: 0, net_pnl_cents: "0", fees_cents: "0", win_rate: 0, profit_factor: null });
    expect(result.daily).toHaveLength(3);
    expect(result.daily[2]).toEqual({ date: "2026-12-03", trade_count: 0, net_pnl_cents: "0", cumulative_pnl_cents: "0" });
  });
  it("uses net results including fees for wins, PF and cumulative P&L", async () => {
    await insert({ gross_pnl_cents: 11000, fees_cents: 1000 }); // +100
    await insert({ gross_pnl_cents: -4000, fees_cents: 1000, closed_at: "2026-12-02T09:00:00Z" }); // -50
    await insert({ gross_pnl_cents: 1000, fees_cents: 1000 }); // break even
    const result = await report();
    expect(result.summary).toEqual({ total_trades: 3, wins: 1, losses: 1, breakeven: 1, net_pnl_cents: "5000", fees_cents: "3000", win_rate: 33.33, profit_factor: 2 });
    expect(result.daily.map((d) => d.cumulative_pnl_cents)).toEqual(["10000", "5000", "5000"]);
  });
  it("does not expose another user's aggregate or mix currencies", async () => {
    await insert();
    await insert({ currency: "THB", gross_pnl_cents: 999999 });
    await asUser(bob);
    await insert({ gross_pnl_cents: 999999 });
    await asUser(alice);
    expect((await report()).summary.net_pnl_cents).toBe("10000");
    expect((await report()).summary.total_trades).toBe(1);
    expect((await report("2026-12-01", "2026-12-03", "THB")).summary.net_pnl_cents).toBe("999499");
  });
  it("uses local midnight inclusive start and exclusive following midnight", async () => {
    await insert({ opened_at: "2026-11-30T00:00:00Z", closed_at: "2026-11-30T16:59:59Z" });
    await insert({ opened_at: "2026-11-30T00:00:00Z", closed_at: "2026-11-30T17:00:00Z" });
    await insert({ closed_at: "2026-12-01T16:59:59Z" });
    await insert({ closed_at: "2026-12-01T17:00:00Z" });
    const result = await report("2026-12-01", "2026-12-01");
    expect(result.summary.total_trades).toBe(2);
    expect(result.daily[0].trade_count).toBe(2);
  });
  it("handles DST-short days by calendar date rather than 24-hour windows", async () => {
    const open = "2026-03-07T00:00:00Z";
    for (const closed of ["2026-03-08T04:59:59Z", "2026-03-08T05:00:00Z", "2026-03-09T03:59:59Z", "2026-03-09T04:00:00Z"]) {
      await insert({ opened_at: open, closed_at: closed });
    }
    expect((await report("2026-03-08", "2026-03-08", "USD", "America/New_York")).summary.total_trades).toBe(2);
  });
  it("returns null PF without losses, zero PF for losses only", async () => {
    await insert();
    expect((await report()).summary.profit_factor).toBeNull();
    await db.exec("delete from trades");
    await insert({ gross_pnl_cents: 1, fees_cents: 2 });
    expect((await report()).summary.profit_factor).toBe(0);
    expect((await report()).summary.losses).toBe(1);
  });
  it("rejects invalid RPC parameters even when bypassing API validation", async () => {
    await expect(report("2026-12-03", "2026-12-01")).rejects.toThrow();
    await expect(report("2024-01-01", "2026-12-01")).rejects.toThrow();
    await expect(report("2026-12-01", "2026-12-03", "JPY")).rejects.toThrow();
    await expect(report("2026-12-01", "2026-12-03", "USD", "Mars/Base")).rejects.toThrow();
  });
  it("aggregates beyond the typical REST row limit without truncation", async () => {
    await db.exec(`insert into trades (symbol, side, opened_at, closed_at, entry_price, exit_price, quantity, quantity_unit, currency, gross_pnl_cents, fees_cents)
      select 'BTCUSD', 'long', '2026-12-01T00:00:00Z'::timestamptz, '2026-12-01T01:00:00Z'::timestamptz, 1, 2, 1, 'units', 'USD', 1, 0
      from generate_series(1, 1501)`);
    const result = await report();
    expect(result.summary.total_trades).toBe(1501);
    expect(result.summary.net_pnl_cents).toBe("1501");
  });
});

describe('strategy history and private image policies', () => {
  it('remembers and deduplicates strategies even after deleting trades', async () => {
    await insert({ strategy: 'Breakout' }); await insert({ strategy: 'Breakout' });
    expect((await db.query('select * from strategies')).rows).toHaveLength(1);
    await db.exec('delete from trades');
    expect((await db.query('select * from strategies')).rows).toHaveLength(1);
    await asUser(bob);
    expect((await db.query('select * from strategies')).rows).toHaveLength(0);
    await expect(db.query('insert into strategies(user_id,name) values($1,$2)', [alice,'Other'])).rejects.toThrow();
  });
  it('allows precreating a strategy and rejects blank names', async () => {
    await db.query('insert into strategies(name) values($1)', ['Pullback']);
    expect((await db.query('select * from strategies')).rows).toHaveLength(1);
    await expect(db.query('insert into strategies(name) values($1)', [' '])).rejects.toThrow();
  });
  it('isolates storage objects and restricts image paths to the owner and trade', async () => {
    const row = await insert();
    const path = `${alice}/${row.id}/44444444-4444-4444-8444-444444444444.png`;
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['trade-images', path]);
    await db.query('update trades set image_path=$1 where id=$2', [path,row.id]);
    await expect(db.query('update trades set image_path=$1 where id=$2', [path.replace(alice,bob),row.id])).rejects.toThrow();
    await asUser(bob);
    expect((await db.query('select * from storage.objects')).rows).toHaveLength(0);
    expect((await db.query('delete from storage.objects returning id')).rows).toHaveLength(0);
    await expect(db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['trade-images',path])).rejects.toThrow();
    await expect(db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['trade-images',path.replace(alice,bob)])).rejects.toThrow();
    await asUser(alice);
    expect((await db.query('delete from storage.objects returning id')).rows).toHaveLength(1);
  });
});


describe("private profiles", () => {
  it("stores a profile and prevents another user reading or updating it", async () => {
    await db.query("insert into public.profiles(display_name) values ($1)", ["Alice"]);
    await asUser(bob);
    expect((await db.query("select * from public.profiles")).rows).toHaveLength(0);
    expect((await db.query("update public.profiles set display_name='Changed' where user_id=$1 returning *", [alice])).rows).toHaveLength(0);
    await expect(db.query("insert into public.profiles(user_id,display_name) values ($1,'Forged')",[alice])).rejects.toThrow();
    await asUser(alice);
    expect((await db.query<{display_name:string}>("select display_name from public.profiles")).rows[0].display_name).toBe("Alice");
  });
  it("rejects avatar paths for another owner", async () => {
    await expect(db.query("insert into public.profiles(avatar_path) values ($1)", [`${bob}/${bob}.png`])).rejects.toThrow();
  });
  it("isolates profile storage uploads, reads and deletes", async () => {
    const path = `${alice}/${alice}.png`;
    await db.query("insert into storage.objects(bucket_id,name) values ('profile-images',$1)", [path]);
    await asUser(bob);
    expect((await db.query("select * from storage.objects where bucket_id='profile-images'")).rows).toHaveLength(0);
    expect((await db.query("delete from storage.objects where name=$1 returning *", [path])).rows).toHaveLength(0);
    await expect(db.query("insert into storage.objects(bucket_id,name) values ('profile-images',$1)",[path])).rejects.toThrow();
    await asUser(alice);
    expect((await db.query("delete from storage.objects where name=$1 returning *", [path])).rows).toHaveLength(1);
  });
});


describe("username and strategy permissions", () => {
  it("only the owner/admin can assign usernames and only service role can resolve emails", async () => {
    await db.exec("reset role");
    await db.query("insert into public.login_usernames values ($1,'alice')", [alice]);
    await asUser(alice);
    expect((await db.query("select username from public.login_usernames")).rows).toEqual([{username:"alice"}]);
    await expect(db.query("update public.login_usernames set username='changed'")).rejects.toThrow();
    await expect(db.query("select public.resolve_login_username('alice')")).rejects.toThrow();
    await asUser(bob);
    expect((await db.query("select * from public.login_usernames")).rows).toHaveLength(0);
    await asUser(bob,"anon");
    await expect(db.query("select public.resolve_login_username('alice')")).rejects.toThrow();
    await asUser(alice,"service_role");
    expect((await db.query("select public.resolve_login_username('ALICE') as email")).rows).toEqual([{email:"alice@example.com"}]);
  });
  it("deletes only own strategy and preserves history without resurrecting it on a notes edit", async () => {
    const t = await insert({strategy:"Test"});
    await asUser(bob);
    expect((await db.query("delete from public.strategies returning id")).rows).toHaveLength(0);
    await asUser(alice);
    await db.exec("delete from public.strategies");
    await db.query("update public.trades set strategy='Test',notes='updated' where id=$1",[t.id]);
    expect((await db.query("select * from public.strategies")).rows).toHaveLength(0);
    expect((await db.query("select strategy from public.trades")).rows).toEqual([{strategy:"Test"}]);
  });
});
