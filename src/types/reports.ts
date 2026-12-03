/** Report amounts are integer-cent strings to preserve SQL aggregate precision. */
export interface JournalReport {
  from: string;
  to: string;
  currency: "USD" | "THB" | "EUR" | "GBP";
  timezone: string;
  summary: {
    total_trades: number;
    wins: number;
    losses: number;
    breakeven: number;
    net_pnl_cents: string;
    fees_cents: string;
    win_rate: number;
    profit_factor: number | null;
  };
  daily: {
    date: string;
    trade_count: number;
    net_pnl_cents: string;
    cumulative_pnl_cents: string;
  }[];
}
