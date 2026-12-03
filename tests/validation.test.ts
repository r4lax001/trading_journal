import { describe, expect, it } from "vitest";
import { listSchema, reportSchema, tradeSchema } from "@/lib/backend/validation";
import { validTrade, bob } from "./fixtures";

describe("trade validation", () => {
  it("normalizes a symbol and keeps zero P&L valid", () => {
    expect(tradeSchema.parse({ ...validTrade, symbol: " eurusd ", gross_pnl_cents: 0 }).symbol).toBe("EURUSD");
  });
  it.each([
    { user_id: bob }, { net_pnl_cents: 500 }, { id: bob }, { fees_cents: -1 },
    { gross_pnl_cents: 0.1 }, { gross_pnl_cents: 1_000_000_001 }, { entry_price: 0 },
    { exit_price: Infinity }, { quantity: -1 }, { currency: "JPY" }, { side: "buy" },
    { quantity_unit: "unknown" }, { symbol: "BTC,USD" }, { notes: "a".repeat(5001) },
    { opened_at: "2026-12-03T00:00:00Z" }, { closed_at: "2026-12-01" },
    { closed_at: "2026-02-30T00:00:00Z" },
  ])("rejects invalid/privileged fields: %j", (change) => {
    expect(tradeSchema.safeParse({ ...validTrade, ...change }).success).toBe(false);
  });
  it("allows simultaneous opening and closing", () => {
    expect(tradeSchema.safeParse({ ...validTrade, closed_at: validTrade.opened_at }).success).toBe(true);
  });
});

describe("query validation", () => {
  it("sets bounded pagination defaults", () => expect(listSchema.parse({})).toEqual({ page: 1, limit: 25 }));
  it.each([{ limit: "101" }, { page: "0" }, { page: "1.2" }, { user_id: bob }])("rejects invalid list filter %j", (query) => {
    expect(listSchema.safeParse(query).success).toBe(false);
  });
  it.each([
    { from: "2026-12-31", to: "2026-12-01" },
    { from: "2024-01-01", to: "2026-12-01" },
    { from: "2026-02-30", to: "2026-03-01" },
    { from: "2026-12-01", to: "2026-12-31", timezone: "Mars/Base" },
  ])("rejects invalid report range %j", (query) => expect(reportSchema.safeParse(query).success).toBe(false));
  it("defaults to Bangkok and USD", () => {
    expect(reportSchema.parse({ from: "2026-12-01", to: "2026-12-31" })).toMatchObject({ timezone: "Asia/Bangkok", currency: "USD" });
  });
});
