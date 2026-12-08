import { z } from "zod";

export const idSchema = z.uuid();
export const currencySchema = z.enum(["USD", "THB", "EUR", "GBP"]);
const timestamp = z.iso.datetime({ offset: true }).refine((v) => Number.isFinite(Date.parse(v)), "Invalid date");
const price = z.number().positive().max(1_000_000_000);
const cents = z.number().int().min(-1_000_000_000).max(1_000_000_000);

export const tradeSchema = z.strictObject({
  symbol: z.string().trim().toUpperCase().min(1).max(32).regex(/^[A-Z0-9][A-Z0-9._:/-]*$/),
  side: z.enum(["long", "short"]),
  opened_at: timestamp,
  closed_at: timestamp,
  entry_price: price,
  exit_price: price,
  quantity: z.number().positive().max(1_000_000_000),
  quantity_unit: z.enum(["units", "lots", "contracts"]),
  currency: currencySchema,
  gross_pnl_cents: cents,
  fees_cents: cents.nonnegative(),
  strategy: z.string().trim().max(100),
  notes: z.string().trim().max(5000),
}).refine((t) => Date.parse(t.closed_at) >= Date.parse(t.opened_at), { message: "Close must not precede open", path: ["closed_at"] });

export type TradeInput = z.infer<typeof tradeSchema>;
export type Trade = TradeInput & {
  image_path?: string | null;
  id: string;
  user_id: string;
  net_pnl_cents: number;
  created_at: string;
  updated_at: string;
};

export const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  currency: currencySchema.optional(),
  symbol: z.string().trim().toUpperCase().min(1).max(32).regex(/^[A-Z0-9][A-Z0-9._:/-]*$/).optional(),
});

export const reportSchema = z.strictObject({
  from: z.iso.date(),
  to: z.iso.date(),
  currency: currencySchema.default("USD"),
  timezone: z.string().min(1).max(100).default("Asia/Bangkok").refine((zone) => {
    try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; }
  }, "Invalid IANA timezone"),
}).refine((q) => {
  const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
  return days >= 0 && days <= 365;
}, { message: "Date range must be ordered and at most 366 days", path: ["to"] });

export const loginSchema = z.strictObject({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_]{2,29}$/), password: z.string().min(1).max(256) });
export const refreshSchema = z.strictObject({ refresh_token: z.string().min(1).max(4096) });
