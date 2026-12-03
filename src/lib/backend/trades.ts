import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./http";
import type { TradeInput } from "./validation";
import { listSchema, reportSchema } from "./validation";
import type { z } from "zod";

function check(error: { code?: string } | null) {
  if (!error) return;
  if (error.code === "23514" || error.code === "22003" || error.code === "22007") throw new ApiError(400, "INVALID_TRADE", "Trade violates database constraints");
  throw new ApiError(503, "DATABASE_ERROR", "Database request failed");
}

export async function listTrades(db: SupabaseClient, userId: string, filters: z.infer<typeof listSchema>) {
  const { page, limit, currency, symbol } = filters;
  let query = db.from("trades").select("*", { count: "exact" }).eq("user_id", userId);
  if (currency) query = query.eq("currency", currency);
  if (symbol) query = query.eq("symbol", symbol);
  const { data, error, count } = await query.order("closed_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * limit, page * limit - 1);
  check(error);
  return { data, pagination: { page, limit, total: count ?? 0 } };
}

export async function getTrade(db: SupabaseClient, userId: string, id: string) {
  const { data, error } = await db.from("trades").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  check(error);
  if (!data) throw new ApiError(404, "NOT_FOUND", "Trade not found");
  return data;
}

export async function saveTrade(db: SupabaseClient, userId: string, input: TradeInput, id?: string) {
  const query = id
    ? db.from("trades").update(input).eq("user_id", userId).eq("id", id)
    : db.from("trades").insert({ ...input, user_id: userId });
  const { data, error } = await query.select("*").maybeSingle();
  check(error);
  if (!data) throw new ApiError(404, "NOT_FOUND", "Trade not found");
  return data;
}

export async function deleteTrade(db: SupabaseClient, userId: string, id: string) {
  const { data, error } = await db.from("trades").delete().eq("user_id", userId).eq("id", id).select("*").maybeSingle();
  check(error);
  if (!data) throw new ApiError(404, "NOT_FOUND", "Trade not found");
  if (data.image_path) await db.storage.from("trade-images").remove([data.image_path]);
}

export async function report(db: SupabaseClient, filters: z.infer<typeof reportSchema>) {
  // SECURITY INVOKER RPC aggregates in Postgres under the caller's RLS.
  // No client-side row cap: every matching trade contributes to the report.
  const { data, error } = await db.rpc("journal_report", {
    p_from: filters.from, p_to: filters.to, p_currency: filters.currency, p_timezone: filters.timezone,
  });
  check(error);
  return data;
}
