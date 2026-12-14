import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { DELETE as deleteStrategy } from "@/app/api/strategies/[id]/route";
import { GET as profileGet, PUT as profilePut } from "@/app/api/profile/route";
import { POST as avatarPost, DELETE as avatarDelete } from "@/app/api/profile/avatar/route";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as list, POST as create } from "@/app/api/trades/route";
import { GET as get, PUT as update, DELETE as remove } from "@/app/api/trades/[id]/route";
import { GET as reports } from "@/app/api/reports/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as refresh } from "@/app/api/auth/refresh/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as me } from "@/app/api/auth/me/route";
import { GET as health } from "@/app/api/health/route";
import { alice, bob, tradeId, validTrade } from "./fixtures";

const context = { params: Promise.resolve({ id: tradeId }) };
let upstream: ReturnType<typeof vi.fn>;
const user = { id: alice, email: "alice@example.com", aud: "authenticated", created_at: "2026-01-01T00:00:00Z" };
const row = { ...validTrade, id: tradeId, user_id: alice, net_pnl_cents: 10000 };
const session = { access_token: "access", refresh_token: "refresh", token_type: "bearer", expires_in: 3600, user };

function req(path: string, method = "GET", body?: unknown, token: string | null = "test-token") {
  return new Request(`http://localhost/api/${path}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
function reply(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...extra } });
}
function databaseRequest() {
  const call = upstream.mock.calls.find(([url]) => String(url).includes("/rest/v1/"));
  if (!call) throw new Error("No database request made");
  return { url: new URL(String(call[0])), init: call[1] as RequestInit };
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
  vi.stubEnv("SUPABASE_URL", "https://journal.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "public-test-key");
  upstream = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/rpc/resolve_login_username")) return reply("alice@example.com");
    if (url.includes("/auth/v1/user")) return reply(user);
    if (url.includes("/auth/v1/token")) return reply(session);
    if (url.includes("/auth/v1/logout")) return new Response(null, { status: 204 });
    if (url.includes("/rpc/journal_leaderboard")) return reply([{ name: "Pat", me: true, trades: 2, profit: "10000", loss: "-2000" }]);
    if (url.includes("/rpc/journal_report")) return reply({ summary: { total_trades: 1 }, daily: [] });
    if (init?.method === "POST" || init?.method === "PATCH" || init?.method === "DELETE") return reply([row]);
    return reply([row], 200, { "Content-Range": "0-0/1" });
  });
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("authentication and transport", () => {
  it("health does not claim database readiness", async () => expect(await (await health()).json()).toMatchObject({ database: "not_checked" }));
  it("rejects missing tokens before any upstream access", async () => {
    expect((await list(req("trades", "GET", undefined, null))).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });
  it("rejects expired tokens without querying trades", async () => {
    upstream.mockResolvedValue(reply({ message: "expired", code: "bad_jwt" }, 401));
    expect((await list(req("trades"))).status).toBe(401);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it("reports missing environment as 503", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    expect((await list(req("trades"))).status).toBe(503);
  });
  it("returns only public user identity", async () => {
    const response = await me(req("auth/me"));
    expect(await response.json()).toEqual({ data: { id: alice, email: user.email } });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("signs in and rotates refresh tokens", async () => {
    expect((await login(req("auth/login", "POST", { username: "alice", password: "example-password" }, null))).status).toBe(200);
    expect((await refresh(req("auth/refresh", "POST", { refresh_token: "old-refresh" }, null))).status).toBe(200);
    const call = upstream.mock.calls.find(([url]) => String(url).includes("grant_type=refresh_token"));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ refresh_token: "old-refresh" });
  });
  it("keeps credential errors generic", async () => {
    upstream.mockImplementation(async (input) => String(input).includes("/rpc/resolve_login_username") ? reply("alice@example.com") : reply({ msg: "user does not exist", code: "invalid_credentials" }, 400));
    const response = await login(req("auth/login", "POST", { username: "alice", password: "wrong" }));
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("does not exist");
  });
  it("preserves Supabase rate limiting", async () => {
    upstream.mockImplementation(async (input) => String(input).includes("/rpc/resolve_login_username") ? reply("alice@example.com") : reply({ msg: "rate limited" }, 429));
    expect((await login(req("auth/login", "POST", { username: "alice", password: "wrong" }))).status).toBe(429);
  });
  it("logs out the current session using the user JWT", async () => {
    expect((await logout(req("auth/logout", "POST"))).status).toBe(200);
    const call = upstream.mock.calls.find(([url]) => String(url).includes("/logout?scope=local"));
    expect(call).toBeDefined();
    expect(new Headers(call?.[1]?.headers).get("authorization")).toBe("Bearer test-token");
  });
  it("rejects non-JSON content", async () => {
    expect((await create(new Request("http://localhost/api/trades", { method: "POST", headers: { Authorization: "Bearer token" }, body: "hi" }))).status).toBe(415);
  });
  it("rejects malformed JSON", async () => {
    expect((await create(new Request("http://localhost/api/trades", { method: "POST", headers: { Authorization: "Bearer token", "Content-Type": "application/json" }, body: "{" }))).status).toBe(400);
  });
  it("enforces body limit even without Content-Length", async () => {
    expect((await create(req("trades", "POST", { ...validTrade, notes: "x".repeat(40_000) }))).status).toBe(413);
  });
});

describe("trade endpoints using the real Supabase SDK", () => {
  it("scopes list to verified owner and bounds pagination", async () => {
    const response = await list(req("trades?page=2&limit=10&currency=USD&symbol=XAUUSD"));
    expect(response.status).toBe(200);
    const { url, init } = databaseRequest();
    expect(url.searchParams.get("user_id")).toBe(`eq.${alice}`);
    expect(url.searchParams.get("currency")).toBe("eq.USD");
    expect(url.searchParams.get("offset")).toBe("10");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-token");
  });
  it("creates with the verified owner", async () => {
    const response = await create(req("trades", "POST", validTrade));
    expect(response.status).toBe(201);
    expect(JSON.parse(String(databaseRequest().init.body))).toEqual({ ...validTrade, user_id: alice });
  });
  it("rejects owner injection", async () => {
    expect((await create(req("trades", "POST", { ...validTrade, user_id: bob }))).status).toBe(400);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it("gets a single owned record", async () => {
    expect((await get(req(`trades/${tradeId}`), context)).status).toBe(200);
    expect(databaseRequest().url.searchParams.get("id")).toBe(`eq.${tradeId}`);
    expect(databaseRequest().url.searchParams.get("user_id")).toBe(`eq.${alice}`);
  });
  it("updates only mutable fields on an owned record", async () => {
    expect((await update(req(`trades/${tradeId}`, "PUT", validTrade), context)).status).toBe(200);
    const { url, init } = databaseRequest();
    expect(init.method).toBe("PATCH");
    expect(url.searchParams.get("user_id")).toBe(`eq.${alice}`);
    expect(JSON.parse(String(init.body))).not.toHaveProperty("user_id");
  });
  it("deletes only an owned record", async () => {
    expect((await remove(req(`trades/${tradeId}`, "DELETE"), context)).status).toBe(204);
    expect(databaseRequest().url.searchParams.get("user_id")).toBe(`eq.${alice}`);
  });
  it.each(["get", "update", "delete"])("returns identical 404 for missing or hidden record: %s", async (method) => {
    upstream.mockImplementation(async (url: string) => reply(url.includes("/auth/") ? user : []));
    const response = method === "get" ? await get(req("trades/x"), context)
      : method === "update" ? await update(req("trades/x", "PUT", validTrade), context)
      : await remove(req("trades/x", "DELETE"), context);
    expect(response.status).toBe(404);
  });
  it("rejects bad UUIDs", async () => {
    expect((await get(req("trades/no"), { params: Promise.resolve({ id: "no" }) })).status).toBe(400);
  });
  it("rejects duplicate query parameters", async () => expect((await list(req("trades?page=1&page=2"))).status).toBe(400));
  it("reports aggregate parameters explicitly", async () => {
    expect((await reports(req("reports?from=2026-12-01&to=2026-12-31"))).status).toBe(200);
    expect(JSON.parse(String(databaseRequest().init.body))).toEqual({ p_from: "2026-12-01", p_to: "2026-12-31", p_currency: "USD", p_timezone: "Asia/Bangkok" });
  });
  it("does not leak SQL or internal error details", async () => {
    upstream.mockImplementation(async (url: string) => reply(url.includes("/auth/") ? user : { code: "42P01", message: "secret database internals" }, url.includes("/auth/") ? 200 : 400));
    const response = await list(req("trades"));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  });
});


describe("profile API", () => {
  it("requires authentication for every profile mutation", async () => {
    for (const [handler, method] of [[profileGet,"GET"],[profilePut,"PUT"],[avatarPost,"POST"],[avatarDelete,"DELETE"]] as const) {
      expect((await handler(req("profile",method,undefined,null))).status).toBe(401);
    }
    expect(upstream).not.toHaveBeenCalled();
  });
  it("rejects an injected user ID and empty names", async () => {
    expect((await profilePut(req("profile","PUT",{display_name:"Alice",user_id:bob}))).status).toBe(400);
    expect((await profilePut(req("profile","PUT",{display_name:"  "}))).status).toBe(400);
    expect((await profilePut(req("profile","PUT",{display_name:"a".repeat(61)}))).status).toBe(400);
  });
  it("always saves the authenticated user's name", async () => {
    expect((await profilePut(req("profile","PUT",{display_name:" Alice "}))).status).toBe(200);
    const call = databaseRequest();
    expect(JSON.parse(String(call.init.body))).toEqual({user_id:alice,display_name:"Alice"});
  });
  it("rejects an SVG avatar before storage access", async () => {
    const response = await avatarPost(new Request("http://localhost/api/profile/avatar",{method:"POST",headers:{Authorization:"Bearer test-token","Content-Type":"image/svg+xml"},body:"<svg/>"}));
    expect(response.status).toBe(415);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});


describe("username login and strategy deletion", () => {
  it("normalizes usernames and verifies passwords through the regular auth client", async () => {
    expect((await login(req("auth/login","POST",{username:" Alice ",password:"test-password"},null))).status).toBe(200);
    const resolve=upstream.mock.calls.find(([url])=>String(url).includes("resolve_login_username"));
    expect(JSON.parse(String(resolve?.[1]?.body))).toEqual({p_username:"alice"});
    const signIn=upstream.mock.calls.find(([url])=>String(url).includes("/auth/v1/token"));
    expect(JSON.parse(String(signIn?.[1]?.body))).toMatchObject({email:"alice@example.com",password:"test-password"});
    expect(new Headers(signIn?.[1]?.headers).get("apikey")).toBe("public-test-key");
  });
  it("fails closed when the server secret is missing", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY","");
    expect((await login(req("auth/login","POST",{username:"alice",password:"test"},null))).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });
  it("does not accept the previous email login body", async () => {
    expect((await login(req("auth/login","POST",{email:"alice@example.com",password:"test"},null))).status).toBe(400);
  });
  it("uses generic errors for unknown usernames without disclosing the mapping", async () => {
    upstream.mockImplementation(async(input) => String(input).includes("resolve_login_username") ? reply(null) : reply({msg:"bad credentials"},400));
    const response=await login(req("auth/login","POST",{username:"missing",password:"test"},null));
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("alice@example.com");
  });
  it("strategy deletion filters by the authenticated owner", async () => {
    await deleteStrategy(req(`strategies/${tradeId}`,"DELETE"),context);
    const call=databaseRequest();
    expect(call.url.searchParams.get("user_id")).toBe(`eq.${alice}`);
    expect(call.init.method).toBe("DELETE");
  });
});

it("returns only the current net balance and member details on the leaderboard", async () => {
  const response = await leaderboard(req("leaderboard?currency=USD"));
  expect(await response.json()).toEqual({ data: [{ name: "Pat", me: true, trades: 2, net: "8000", avatar_url: null }] });
});

it("signs only current profile images and matches them by path", async () => {
  const path = `${bob}/${tradeId}.png`;
  const member = { me: false, trades: 0, profit: "0", loss: "0" };
  upstream.mockResolvedValueOnce(reply(user)).mockResolvedValueOnce(reply([
    { ...member, name: "A", avatar_path: "../other.png" },
    { ...member, name: "B", avatar_path: path },
  ])).mockResolvedValueOnce(reply([{ path, signedURL: "/object/sign/profile-images/test?token=mock", error: null }]));
  const result = await (await leaderboard(req("leaderboard"))).json();
  expect(result.data[0].avatar_url).toBeNull();
  expect(result.data[1].avatar_url).toContain("token=mock");
  expect(JSON.parse(upstream.mock.calls[2][1].body)).toMatchObject({ paths: [path], expiresIn: 300 });
});
