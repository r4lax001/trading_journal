import type { TradeInput } from "@/lib/backend/validation";

export const alice = "11111111-1111-4111-8111-111111111111";
export const bob = "22222222-2222-4222-8222-222222222222";
export const tradeId = "33333333-3333-4333-8333-333333333333";
export const validTrade: TradeInput = {
  symbol: "XAUUSD", side: "long", opened_at: "2026-12-01T08:00:00Z", closed_at: "2026-12-01T09:00:00Z",
  entry_price: 2600.25, exit_price: 2610.75, quantity: 0.1, quantity_unit: "lots",
  currency: "USD", gross_pnl_cents: 10500, fees_cents: 500, strategy: "Breakout", notes: "Followed plan",
};
